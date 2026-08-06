"use strict";

// ── Auto-evolving persona LoRA orchestrator ──
//
// Drives the opt-in minicpm-trainer/ pipeline from the Electron main
// process: an hourly trigger check (idle + enough new corpus + not
// attempted recently), a fixed-argv no-shell spawn, generation
// rotation (keep last 2), and one-click revert.
//
// Double opt-in: the trainer runtime must be present AND `trainer_enabled`
// must be flipped on. Default off. The all-in-one build ships the runtime
// inside the app, so there the first half is already satisfied; a standard
// build installs it on demand ("Install persona trainer", ~700 MB).
//
// Fail-closed by construction: the Python side restores the previous
// adapter and deletes the candidate on any failure, so this module only
// ever promotes a candidate that passed the eval gate.

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const CORPUS_TURNS_MIN = 200;
const ATTEMPT_GAP_MS = 24 * 3600 * 1000;
const FAIL_BACKOFF_MS = 48 * 3600 * 1000;
const KEEP_GENERATIONS = 2;
const GEN_RE = /^adapter_gen_(\d{3})\.gguf$/;

// ── pure helpers ───────────────────────────────────────────────────────

function shouldTrain({ installed, enabled, idle, corpusTurns, lastAttemptAt, backoffUntil, now } = {}) {
  if (!installed || !enabled || !idle) return false;
  if ((Number(corpusTurns) || 0) < CORPUS_TURNS_MIN) return false;
  if (now < (Number(backoffUntil) || 0)) return false;
  return now - (Number(lastAttemptAt) || 0) >= ATTEMPT_GAP_MS;
}

function generationNumbers(fileNames) {
  return (fileNames || [])
    .map((n) => { const m = GEN_RE.exec(n); return m ? parseInt(m[1], 10) : null; })
    .filter((n) => n !== null)
    .sort((a, b) => a - b);
}

function nextGenerationNumber(fileNames) {
  const nums = generationNumbers(fileNames);
  return nums.length ? nums[nums.length - 1] + 1 : 1;
}

function genFileName(n) {
  return `adapter_gen_${String(n).padStart(3, "0")}.gguf`;
}

function peftDirName(n) {
  return `peft_gen_${String(n).padStart(3, "0")}`;
}

// Which generation files to delete after promoting `newest`.
//
// `pinned` is the generation the user is actually running — after a rollback
// that is NOT the highest number on disk, and rotating it away would delete
// the loaded adapter and silently undo the rollback.
function rotationPlan(fileNames, newest, keep = KEEP_GENERATIONS, pinned = 0) {
  const nums = generationNumbers(fileNames).filter((n) => n !== newest);
  nums.push(newest);
  const uniq = Array.from(new Set(nums)).sort((a, b) => a - b);
  const drop = uniq.slice(0, Math.max(0, uniq.length - keep)).filter((n) => n !== pinned);
  return drop.map((n) => ({ gguf: genFileName(n), peft: peftDirName(n) }));
}

function parseProgressLine(line) {
  const s = String(line || "").trim();
  if (!s.startsWith("{")) return null;
  try {
    const obj = JSON.parse(s);
    return obj && typeof obj === "object" && typeof obj.stage === "string" ? obj : null;
  } catch { return null; }
}

// ── factory ────────────────────────────────────────────────────────────
//
// ctx: {
//   trainerDir, runtimeDir, llamaCppDir,   // resolved by the caller, which
//   repoRoot,                              // owns the app.isPackaged branch
//   adapterDir, corpusPath, log,
//   getPrefs(), mergePrefs(partial),
//   isIdle(), getActivePersonaKey(), getRestoreAdapterPath(),
//   getBaseModelPath(),                    // the .gguf to train against
//   authToken(), gatewayUrl(),
//   loadAdapter(pathOrNull) → Promise, upsertManifest(entry),
//   setActiveAdapterId(id), notify(text),
// }

function createPersonaTrainer(ctx) {
  // Paths are injected rather than derived from a repo root: in a packaged
  // app there is no repo, and `path.resolve(appRoot, "..")` lands in
  // Contents/Resources. minicpm-chat.js owns the app.isPackaged branch, the
  // same way it does for the sidecar.
  const trainerDir = ctx.trainerDir || path.join(ctx.repoRoot, "minicpm-trainer");
  const runtimeDir = ctx.runtimeDir || path.join(trainerDir, "runtime");
  const generationsDir = path.join(ctx.adapterDir, "generations");
  const log = ctx.log || (() => {});
  const isWin = process.platform === "win32";
  let running = null;   // child process while a run is live
  let installing = false;

  // The all-in-one build ships a relocatable interpreter + deps; the standard
  // build has neither until the user opts in and `uv sync` builds a venv.
  function bundledPython() {
    const p = isWin
      ? path.join(runtimeDir, "python", "python.exe")
      : path.join(runtimeDir, "python", "bin", "python3.11");
    return fs.existsSync(p) ? p : null;
  }

  function venvPython() {
    const p = isWin
      ? path.join(trainerDir, ".venv", "Scripts", "python.exe")
      : path.join(trainerDir, ".venv", "bin", "python");
    return fs.existsSync(p) ? p : null;
  }

  function trainerPython() {
    return bundledPython() || venvPython();
  }

  // convert_lora_to_gguf.py comes from the bundle when there is one, and from
  // the repo's llama.cpp submodule otherwise.
  function llamaCppDir() {
    const bundled = path.join(runtimeDir, "llama-cpp");
    if (fs.existsSync(path.join(bundled, "convert_lora_to_gguf.py"))) return bundled;
    return ctx.llamaCppDir || path.join(ctx.repoRoot || "", "llama.cpp");
  }

  function isBundled() { return !!bundledPython(); }

  function isInstalled() {
    return !!trainerPython() && fs.existsSync(path.join(llamaCppDir(), "convert_lora_to_gguf.py"));
  }

  function listGenerationFiles() {
    try { return fs.readdirSync(generationsDir); } catch { return []; }
  }

  // The generation the user is actually on. After "Roll back persona" that is
  // NOT the newest file on disk, and treating it as such re-trains from the
  // rejected weights and then rotates away the one the user chose.
  function currentGeneration() {
    const onDisk = generationNumbers(listGenerationFiles());
    if (!onDisk.length) return 0;
    let pref = 0;
    try { pref = Number(ctx.getPrefs().trainer_generation) || 0; } catch {}
    return onDisk.includes(pref) ? pref : onDisk[onDisk.length - 1];
  }

  // ── install (opt-in #1) ──────────────────────────────────────────────
  async function install() {
    // The all-in-one build ships the runtime — nothing to download.
    if (isBundled()) return { ok: true, bundled: true };
    if (installing) return { ok: false, error: "already installing" };
    installing = true;
    ctx.notify("⬇️ Installing the persona trainer (~700MB, includes PyTorch)…");
    try {
      await run("uv", ["sync"], trainerDir);
      const cloneScript = path.join(ctx.repoRoot, "minicpm-sidecar", "scripts", "clone-llama.sh");
      if (!fs.existsSync(path.join(llamaCppDir(), "convert_lora_to_gguf.py"))) {
        await run("bash", [cloneScript], ctx.repoRoot);
      }
      ctx.notify("✅ Persona trainer installed. Enable it via \"Auto-evolve\" in the right-click menu.");
      return { ok: true };
    } catch (err) {
      const msg = String((err && err.message) || err);
      ctx.notify(`❌ Trainer install failed: ${msg.slice(0, 120)}`);
      return { ok: false, error: msg };
    } finally {
      installing = false;
    }
  }

  function run(cmd, args, cwd) {
    return new Promise((resolve, reject) => {
      const child = spawn(cmd, args, { cwd, env: { ...process.env } });
      let tail = "";
      child.stdout.on("data", (b) => { log(`[trainer-install] ${String(b).trimEnd()}`); });
      child.stderr.on("data", (b) => {
        tail = (tail + String(b)).slice(-2000);
        log(`[trainer-install!] ${String(b).trimEnd()}`);
      });
      child.on("error", reject);
      child.on("exit", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`${cmd} exited ${code}: ${tail}`));
      });
    });
  }

  // ── training run ─────────────────────────────────────────────────────
  function startRun({ manual = false, fresh = false } = {}) {
    if (running) return { ok: false, error: "already running" };
    const python = trainerPython();
    if (!python || !isInstalled()) return { ok: false, error: "trainer not installed" };
    const now = Date.now();
    ctx.mergePrefs({ trainer_last_attempt: now });

    const genN = currentGeneration();
    const initPeft = genN ? path.join(generationsDir, peftDirName(genN)) : null;
    const argv = [
      "-m", "trainer",
      "--corpus", ctx.corpusPath,
      "--persona", ctx.getActivePersonaKey(),
      "--out-dir", generationsDir,
      "--llama-cpp", llamaCppDir(),
      "--gateway", ctx.gatewayUrl(),
      "--restore-adapter", ctx.getRestoreAdapterPath() || "",
    ];
    // Train against the .gguf the app already downloaded rather than pulling
    // a second, 2.2 GB copy of the weights from the hub.
    const baseModel = (() => {
      try { return ctx.getBaseModelPath && ctx.getBaseModelPath(); } catch { return null; }
    })();
    if (baseModel) argv.push("--base-model", baseModel);
    if (fresh) argv.push("--fresh");
    else if (initPeft && fs.existsSync(initPeft)) argv.push("--adapter-init", initPeft);

    log(`[trainer] spawn ${python} ${argv.join(" ")}`);
    if (manual) ctx.notify("🧠 Persona training started (running in the background)…");
    const env = { ...process.env, MINICPM_AUTH_TOKEN: ctx.authToken() || "", PYTHONUNBUFFERED: "1" };
    if (isBundled()) {
      // Flat --target tree, no venv — the interpreter finds the deps only via
      // PYTHONPATH. trainerDir carries the `trainer` package itself.
      env.PYTHONPATH = [path.join(runtimeDir, "lib"), trainerDir]
        .concat(env.PYTHONPATH ? [env.PYTHONPATH] : [])
        .join(path.delimiter);
      // Nothing here should ever reach the network; a stray hub call would
      // hang the run behind a download instead of failing fast.
      env.HF_HUB_OFFLINE = baseModel ? "1" : env.HF_HUB_OFFLINE || "";
    }
    const child = spawn(python, argv, { cwd: trainerDir, env });
    running = child;

    // spawn() reports EACCES/ENOEXEC/EAGAIN via 'error', and 'exit' does NOT
    // fire in that case. Without this listener Node rethrows it as an uncaught
    // exception and takes the whole pet down; without resetting `running`
    // here, the feature would stay wedged until restart.
    child.on("error", (err) => {
      running = null;
      log(`[trainer] spawn failed: ${err && err.message}`);
      ctx.mergePrefs({ trainer_backoff_until: Date.now() + FAIL_BACKOFF_MS });
    });

    let doneLine = null;
    let buf = "";
    child.stdout.on("data", (b) => {
      buf += String(b);
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 1);
        const ev = parseProgressLine(line);
        if (!ev) continue;
        log(`[trainer] ${line.trim()}`);
        if (ev.stage === "done") doneLine = ev;
      }
    });
    child.stderr.on("data", (b) => log(`[trainer!] ${String(b).trimEnd()}`));
    child.on("exit", (code) => {
      running = null;
      try { onRunFinished(doneLine, code); }
      catch (err) { log(`[trainer] finalize failed: ${err && err.message}`); }
    });
    return { ok: true };
  }

  function killIfBusyStateStarted() {
    // A coding session started — training must never compete for the GPU.
    if (running) {
      log("[trainer] killing run: pet left idle state");
      try { running.kill("SIGTERM"); } catch {}
    }
  }

  async function onRunFinished(done, exitCode) {
    if (!done || !done.ok) {
      const reason = done ? done.reason : `exit code ${exitCode}`;
      log(`[trainer] run failed: ${reason}`);
      ctx.mergePrefs({ trainer_backoff_until: Date.now() + FAIL_BACKOFF_MS });
      // A killed run (SIGTERM mid-eval) skips the Python-side restore —
      // re-load the user's adapter here so the candidate can't linger.
      try { await ctx.loadAdapter(ctx.getRestoreAdapterPath() || null); } catch {}
      return;
    }
    // Promote candidate → next generation, rotate, hot-load.
    // Capture the user's current generation BEFORE the prefs below move it,
    // so rotation can't delete the adapter a rollback selected.
    const pinnedGen = currentGeneration();
    const files = listGenerationFiles();
    const n = nextGenerationNumber(files);
    const genPath = path.join(generationsDir, genFileName(n));
    const peftPath = path.join(generationsDir, peftDirName(n));
    try {
      fs.renameSync(path.join(generationsDir, "candidate.gguf"), genPath);
      fs.renameSync(path.join(generationsDir, "peft_candidate"), peftPath);
    } catch (err) {
      log(`[trainer] promote failed: ${err && err.message}`);
      return;
    }
    ctx.upsertManifest({
      id: "auto-persona",
      path: genPath,
      displayName: "Evolved persona",
      aliases: ["evolved", "进化", "auto"],
      persona: "custom",
      source: "auto-trained",
    });
    for (const drop of rotationPlan(listGenerationFiles(), n, KEEP_GENERATIONS, pinnedGen)) {
      try { fs.rmSync(path.join(generationsDir, drop.gguf), { force: true }); } catch {}
      try { fs.rmSync(path.join(generationsDir, drop.peft), { recursive: true, force: true }); } catch {}
    }
    try {
      await ctx.loadAdapter(genPath);
      ctx.setActiveAdapterId("auto-persona");
    } catch (err) {
      log(`[trainer] load new generation failed: ${err && err.message}`);
    }
    ctx.mergePrefs({
      trainer_generation: n,
      corpus_turns_since_train: 0,
      trainer_backoff_until: 0,
    });
    ctx.notify(`✨ Persona evolution complete (generation ${n}). Undo via "Roll back persona" in the right-click menu.`);
  }

  async function revertGeneration() {
    // A live run restores --restore-adapter after its eval, which would
    // silently undo the rollback the user just asked for.
    if (running) return { ok: false, error: "training in progress" };
    const nums = generationNumbers(listGenerationFiles());
    if (nums.length < 2) return { ok: false, error: "no previous generation" };
    const prev = nums[nums.length - 2];
    const prevPath = path.join(generationsDir, genFileName(prev));
    ctx.upsertManifest({ id: "auto-persona", path: prevPath });
    try {
      await ctx.loadAdapter(prevPath);
      ctx.setActiveAdapterId("auto-persona");
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
    ctx.mergePrefs({ trainer_generation: prev });
    ctx.notify(`↩️ Rolled back to persona generation ${prev}.`);
    return { ok: true, generation: prev };
  }

  // ── hourly trigger ───────────────────────────────────────────────────
  const timer = setInterval(() => {
    try {
      const prefs = ctx.getPrefs();
      if (!shouldTrain({
        installed: isInstalled(),
        enabled: prefs.trainer_enabled === true,
        idle: ctx.isIdle(),
        corpusTurns: prefs.corpus_turns_since_train,
        lastAttemptAt: prefs.trainer_last_attempt,
        backoffUntil: prefs.trainer_backoff_until,
        now: Date.now(),
      })) return;
      startRun();
    } catch (err) {
      log(`[trainer] trigger check failed: ${err && err.message}`);
    }
  }, 3600 * 1000);
  if (timer.unref) timer.unref();

  return {
    isInstalled,
    isBundled,
    isRunning: () => !!running,
    install,
    startRun,
    revertGeneration,
    killIfBusyStateStarted,
    currentGeneration,
    shutdown() {
      clearInterval(timer);
      if (running) { try { running.kill("SIGTERM"); } catch {} }
    },
  };
}

module.exports = {
  CORPUS_TURNS_MIN,
  shouldTrain,
  generationNumbers,
  nextGenerationNumber,
  genFileName,
  peftDirName,
  rotationPlan,
  parseProgressLine,
  createPersonaTrainer,
};
