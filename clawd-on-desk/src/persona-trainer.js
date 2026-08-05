"use strict";

// ── Auto-evolving persona LoRA orchestrator ──
//
// Drives the opt-in minicpm-trainer/ pipeline from the Electron main
// process: an hourly trigger check (idle + enough new corpus + not
// attempted recently), a fixed-argv no-shell spawn, generation
// rotation (keep last 2), and one-click revert.
//
// Double opt-in: the trainer runtime must be installed ("Install persona
// trainer", ~2 GB) AND `trainer_enabled` must be flipped on. Default off.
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
function rotationPlan(fileNames, newest, keep = KEEP_GENERATIONS) {
  const nums = generationNumbers(fileNames).filter((n) => n !== newest);
  nums.push(newest);
  const uniq = Array.from(new Set(nums)).sort((a, b) => a - b);
  const drop = uniq.slice(0, Math.max(0, uniq.length - keep));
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
//   repoRoot, adapterDir, corpusPath, log,
//   getPrefs(), mergePrefs(partial),
//   isIdle(), getActivePersonaKey(), getRestoreAdapterPath(),
//   authToken(), gatewayUrl(),
//   loadAdapter(pathOrNull) → Promise, upsertManifest(entry),
//   setActiveAdapterId(id), notify(text),
// }

function createPersonaTrainer(ctx) {
  const trainerDir = path.join(ctx.repoRoot, "minicpm-trainer");
  const llamaCppDir = path.join(ctx.repoRoot, "llama.cpp");
  const generationsDir = path.join(ctx.adapterDir, "generations");
  const log = ctx.log || (() => {});
  let running = null;   // child process while a run is live
  let installing = false;

  function trainerPython() {
    const p = path.join(trainerDir, ".venv", "bin", "python");
    return fs.existsSync(p) ? p : null;
  }

  function isInstalled() {
    return !!trainerPython() && fs.existsSync(path.join(llamaCppDir, "convert_lora_to_gguf.py"));
  }

  function listGenerationFiles() {
    try { return fs.readdirSync(generationsDir); } catch { return []; }
  }

  function currentGeneration() {
    const nums = generationNumbers(listGenerationFiles());
    return nums.length ? nums[nums.length - 1] : 0;
  }

  // ── install (opt-in #1) ──────────────────────────────────────────────
  async function install() {
    if (installing) return { ok: false, error: "already installing" };
    installing = true;
    ctx.notify("⬇️ 正在安装人格训练器（约 2GB，含 PyTorch）…");
    try {
      await run("uv", ["sync"], trainerDir);
      const cloneScript = path.join(ctx.repoRoot, "minicpm-sidecar", "scripts", "clone-llama.sh");
      if (!fs.existsSync(path.join(llamaCppDir, "convert_lora_to_gguf.py"))) {
        await run("bash", [cloneScript], ctx.repoRoot);
      }
      ctx.notify("✅ 人格训练器安装完成。右键菜单勾选「自动进化」即可开启。");
      return { ok: true };
    } catch (err) {
      const msg = String((err && err.message) || err);
      ctx.notify(`❌ 训练器安装失败：${msg.slice(0, 120)}`);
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
  function startRun({ manual = false } = {}) {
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
      "--llama-cpp", llamaCppDir,
      "--gateway", ctx.gatewayUrl(),
      "--restore-adapter", ctx.getRestoreAdapterPath() || "",
    ];
    if (initPeft && fs.existsSync(initPeft)) argv.push("--adapter-init", initPeft);

    log(`[trainer] spawn ${python} ${argv.join(" ")}`);
    if (manual) ctx.notify("🧠 人格训练开始（后台运行）…");
    const child = spawn(python, argv, {
      cwd: trainerDir,
      env: { ...process.env, MINICPM_AUTH_TOKEN: ctx.authToken() || "", PYTHONUNBUFFERED: "1" },
    });
    running = child;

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
      displayName: "进化人格",
      aliases: ["evolved", "进化", "auto"],
      persona: "custom",
      source: "auto-trained",
    });
    for (const drop of rotationPlan(listGenerationFiles(), n)) {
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
    ctx.notify(`✨ 人格进化完成（第 ${n} 代）。可在右键菜单「回退人格」撤销。`);
  }

  async function revertGeneration() {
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
    ctx.notify(`↩️ 已回退到第 ${prev} 代人格。`);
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
