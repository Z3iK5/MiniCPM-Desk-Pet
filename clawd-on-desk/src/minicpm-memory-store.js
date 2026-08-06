"use strict";

// ── MiniCPM persistent chat memory store ──
//
// Owns the three on-disk artifacts that give the pet memory across
// restarts (all under <userData>, never inside the repo):
//
//   minicpm-chat-history.json  per-persona chat history, capped
//   minicpm-corpus.jsonl       append-only exchange log — the training
//                              corpus for the evolving persona LoRA
//   persona.md / memory.md     system-prompt context (persona profile
//                              first, memory index last)
//
// History persistence is unconditional; corpus writes and system-context
// injection are gated by the `memory_enabled` pref (owned by
// minicpm-chat.js). Pure helpers are exported for tests; the factory
// wraps them with fs.

const fs = require("fs");
const path = require("path");
// minicpm-memory-extract is a pure module with no requires of its own, so
// this cannot cycle back into here.
const { PERSONA_MARKER } = require("./minicpm-memory-extract");

// Per-persona history cap. Mirrors MAX_HISTORY_TURNS in
// minicpm-chat-context.js — the renderer already prunes to this, we
// enforce it again at the trust boundary.
const MAX_TURNS = 40;
const MAX_CONTENT_CHARS = 8 * 1024;
// Hard cap on the injected system context. The 1B model has a 4096-token
// window every injected char competes for; persona anchors, memory trails.
const MAX_PERSONA_CHARS = 900;
const MAX_MEMORY_CHARS = 600;

// Adapter ids look like "preset:nekoqa" / "upload:1723...". Anything that
// doesn't match the safe shape collapses to "base" so a hostile IPC
// payload can't turn into a weird object key or path fragment.
function personaKeyFrom(adapterId) {
  if (typeof adapterId === "string" && /^[\w.:-]{1,64}$/.test(adapterId)) {
    return adapterId;
  }
  return "base";
}

// Trust-boundary sanitizer for renderer-supplied history arrays.
function sanitizeHistory(input, maxTurns = MAX_TURNS) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const m of input) {
    if (!m || typeof m !== "object") continue;
    if (m.role !== "user" && m.role !== "assistant") continue;
    if (typeof m.content !== "string") continue;
    out.push({ role: m.role, content: m.content.slice(0, MAX_CONTENT_CHARS) });
  }
  return out.length > maxTurns ? out.slice(-maxTurns) : out;
}

// Trim to a char budget on line boundaries. A raw slice() cut the last line
// mid-word and fed the model a dangling fragment.
//   fromEnd=true  keep the NEWEST lines (memory.md is append-ordered, so a
//                 head slice froze the pet's knowledge at the oldest facts)
//   fromEnd=false keep the leading lines (persona.md leads with the identity
//                 block, which must survive ahead of the learned section)
function capWholeLines(text, budget, { fromEnd = false } = {}) {
  const trimmed = String(text || "").trim();
  if (!trimmed || trimmed.length <= budget) return trimmed;
  const lines = trimmed.split("\n");
  const kept = [];
  let used = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = fromEnd ? lines[lines.length - 1 - i] : lines[i];
    const cost = line.length + (kept.length ? 1 : 0); // +1 for the newline
    if (used + cost > budget) break;
    used += cost;
    if (fromEnd) kept.unshift(line); else kept.push(line);
  }
  // A single line longer than the whole budget would keep nothing; fall back
  // to a hard slice so we never silently drop the only content there is.
  return kept.length ? kept.join("\n") : trimmed.slice(0, budget);
}

// Persona profile FIRST (identity anchors the prompt), memory index LAST,
// each hard-capped so the pair can never crowd out the conversation.
function buildSystemContext({ personaMd, memoryMd } = {}) {
  const persona = typeof personaMd === "string" ? capWholeLines(personaMd, MAX_PERSONA_CHARS) : "";
  const memory = typeof memoryMd === "string" ? capWholeLines(memoryMd, MAX_MEMORY_CHARS, { fromEnd: true }) : "";
  if (persona && memory) return persona + "\n\n" + memory;
  return persona || memory || "";
}

function parseHistoryFile(text) {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== "object" || !raw.personas || typeof raw.personas !== "object") {
      return { version: 1, personas: {} };
    }
    return { version: 1, personas: raw.personas };
  } catch {
    return { version: 1, personas: {} };
  }
}

function createMemoryStore({ userDataDir, fsImpl = fs, log = () => {} } = {}) {
  const historyPath = path.join(userDataDir, "minicpm-chat-history.json");
  const corpusPath = path.join(userDataDir, "minicpm-corpus.jsonl");
  const personaPath = path.join(userDataDir, "persona.md");
  const memoryPath = path.join(userDataDir, "memory.md");

  function readHistoryFile() {
    try {
      if (!fsImpl.existsSync(historyPath)) return { version: 1, personas: {} };
      return parseHistoryFile(fsImpl.readFileSync(historyPath, "utf-8"));
    } catch (err) {
      log(`[memory] history read failed: ${err && err.message}`);
      return { version: 1, personas: {} };
    }
  }

  function writeAtomic(filePath, content) {
    const tmp = filePath + ".tmp";
    fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
    fsImpl.writeFileSync(tmp, content, "utf-8");
    fsImpl.renameSync(tmp, filePath);
  }

  function writeHistoryFile(obj) {
    try {
      writeAtomic(historyPath, JSON.stringify(obj, null, 2));
      return true;
    } catch (err) {
      log(`[memory] history write failed: ${err && err.message}`);
      return false;
    }
  }

  return {
    historyPath,
    corpusPath,
    personaPath,
    memoryPath,

    getHistory(personaId) {
      const key = personaKeyFrom(personaId);
      return sanitizeHistory(readHistoryFile().personas[key]);
    },

    setHistory(personaId, history) {
      const key = personaKeyFrom(personaId);
      const file = readHistoryFile();
      file.personas[key] = sanitizeHistory(history);
      return writeHistoryFile(file);
    },

    clearHistory(personaId) {
      const key = personaKeyFrom(personaId);
      const file = readHistoryFile();
      delete file.personas[key];
      return writeHistoryFile(file);
    },

    appendCorpus({ persona, user, assistant } = {}) {
      if (typeof user !== "string" || typeof assistant !== "string") return false;
      if (!user.trim() || !assistant.trim()) return false;
      const line = JSON.stringify({
        ts: new Date().toISOString(),
        persona: personaKeyFrom(persona),
        user: user.slice(0, MAX_CONTENT_CHARS),
        assistant: assistant.slice(0, MAX_CONTENT_CHARS),
      });
      try {
        fsImpl.mkdirSync(path.dirname(corpusPath), { recursive: true });
        fsImpl.appendFileSync(corpusPath, line + "\n", "utf-8");
        return true;
      } catch (err) {
        log(`[memory] corpus append failed: ${err && err.message}`);
        return false;
      }
    },

    readPersonaMd() {
      try { return fsImpl.readFileSync(personaPath, "utf-8"); } catch { return ""; }
    },

    readMemoryMd() {
      try { return fsImpl.readFileSync(memoryPath, "utf-8"); } catch { return ""; }
    },

    writeMemoryMd(text) {
      try { writeAtomic(memoryPath, String(text || "")); return true; }
      catch (err) { log(`[memory] memory.md write failed: ${err && err.message}`); return false; }
    },

    writePersonaMd(text) {
      try { writeAtomic(personaPath, String(text || "")); return true; }
      catch (err) { log(`[memory] persona.md write failed: ${err && err.message}`); return false; }
    },

    // "Reset persona profile": force-overwrite from the template.
    resetPersonaMd(templatePath) {
      try {
        const template = fsImpl.readFileSync(templatePath, "utf-8");
        writeAtomic(personaPath, template);
        return true;
      } catch (err) {
        log(`[memory] persona reset failed: ${err && err.message}`);
        return false;
      }
    },

    // First-run: copy the git-tracked template into <userData>/persona.md.
    // Idempotent — never overwrites the user's (or the trainer's) copy.
    //
    // Also repairs the identity-less file 0.12.0 could leave behind: that
    // build shipped without assets/persona-default.md in the asar, so seeding
    // failed, and the first extraction then wrote a persona.md that was
    // nothing but a learned section. Existence-gating alone would strand
    // those installs forever, so re-seed the identity while keeping whatever
    // was learned.
    seedPersonaMd(templatePath) {
      try {
        const exists = fsImpl.existsSync(personaPath);
        let learned = "";
        if (exists) {
          const current = fsImpl.readFileSync(personaPath, "utf-8");
          const idx = current.indexOf(PERSONA_MARKER);
          const identity = (idx < 0 ? current : current.slice(0, idx)).trim();
          if (identity) return false;            // healthy file — leave it alone
          learned = idx < 0 ? "" : current.slice(idx);
        }
        const template = fsImpl.readFileSync(templatePath, "utf-8");
        writeAtomic(personaPath, learned ? `${template.trim()}\n\n${learned.trim()}\n` : template);
        if (exists) log("[memory] repaired persona.md that had no identity section");
        return true;
      } catch (err) {
        log(`[memory] persona seed failed: ${err && err.message}`);
        return false;
      }
    },

    systemContext() {
      return buildSystemContext({
        personaMd: this.readPersonaMd(),
        memoryMd: this.readMemoryMd(),
      });
    },
  };
}

module.exports = {
  MAX_TURNS,
  personaKeyFrom,
  sanitizeHistory,
  buildSystemContext,
  parseHistoryFile,
  createMemoryStore,
};
