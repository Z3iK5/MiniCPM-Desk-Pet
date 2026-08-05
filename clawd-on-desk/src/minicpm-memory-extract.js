"use strict";

// ── Memory extraction + consolidation + evolving persona.md ──
//
// The evolving-personality prompt layer. After a chat goes quiet, a
// cheap base-model call distills durable facts about the user into
// `memory.md` lines; a gated (24h AND 5-exchange) consolidation pass
// merges/dedupes them and may rewrite persona.md's mutable section.
//
// The line-format regex is the safety filter: a 1B model WILL ramble,
// and anything that doesn't match the exact `- [type] text` shape is
// dropped on the floor — bad extractions become cheap noise, never
// prompt injection into the system context.
//
// ponytail: single memory.md, regex-validated; typed per-category files
// + embedding dedupe only if the 40-line cap proves too small.

const MEMORY_LINE_RE = /^- \[(pref|fact|project|likes)\] .{1,120}$/;
const PERSONA_LINE_RE = /^- .{1,120}$/;
const MEMORY_CAP = 40;
const CONSOLIDATED_CAP = 30;
const PERSONA_LEARNED_CAP = 15;
const PERSONA_MARKER = "<!-- learned -->";

const CONSOLIDATE_MIN_AGE_MS = 24 * 3600 * 1000;
const CONSOLIDATE_MIN_EXCHANGES = 5;

// LLM reply → the subset of lines that match the exact memory format.
function validateMemoryLines(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => MEMORY_LINE_RE.test(l));
}

// Append new lines to the existing file, dropping exact duplicates and
// the oldest lines beyond the cap.
function mergeMemoryLines(existingMd, additions, cap = MEMORY_CAP) {
  const existing = String(existingMd || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => MEMORY_LINE_RE.test(l));
  const seen = new Set(existing);
  for (const line of additions || []) {
    if (!MEMORY_LINE_RE.test(line) || seen.has(line)) continue;
    existing.push(line);
    seen.add(line);
  }
  const capped = existing.length > cap ? existing.slice(-cap) : existing;
  return capped.join("\n") + (capped.length ? "\n" : "");
}

// Both gates must hold — time alone would consolidate stale nothing,
// volume alone would burn cycles during a chatty hour.
function shouldConsolidate({ lastAt, exchangesSince, now } = {}) {
  if (!Number.isFinite(now)) return false;
  if ((Number(exchangesSince) || 0) < CONSOLIDATE_MIN_EXCHANGES) return false;
  return now - (Number(lastAt) || 0) >= CONSOLIDATE_MIN_AGE_MS;
}

// persona.md = immutable identity block above the marker + mutable
// learned lines below it. Consolidation may ONLY touch the learned part.
function splitPersona(personaMd) {
  const md = String(personaMd || "");
  const idx = md.indexOf(PERSONA_MARKER);
  if (idx < 0) return { identity: md, learned: "" };
  return {
    identity: md.slice(0, idx),
    learned: md.slice(idx + PERSONA_MARKER.length),
  };
}

function applyLearned(personaMd, lines) {
  const { identity } = splitPersona(personaMd);
  const valid = (lines || [])
    .map((l) => String(l).trim())
    .filter((l) => PERSONA_LINE_RE.test(l))
    .slice(0, PERSONA_LEARNED_CAP);
  return identity.trimEnd() + "\n\n" + PERSONA_MARKER + "\n" + valid.join("\n") + (valid.length ? "\n" : "");
}

// Consolidation reply → { memory: string|null, personaLearned: string[]|null }.
// Strict: a section is accepted only when EVERY line validates — one
// stray sentence and the old file stays untouched (fail-closed).
function parseConsolidation(reply) {
  const text = String(reply || "");
  const markerMatch = text.match(/^PERSONA:\s*$/m);
  const memPart = markerMatch ? text.slice(0, markerMatch.index) : text;
  const personaPart = markerMatch
    ? text.slice(markerMatch.index + markerMatch[0].length)
    : "";

  let memory = null;
  const memLines = memPart.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (
    memLines.length >= 1 &&
    memLines.length <= CONSOLIDATED_CAP &&
    memLines.every((l) => MEMORY_LINE_RE.test(l))
  ) {
    memory = memLines.join("\n") + "\n";
  }

  let personaLearned = null;
  const pLines = personaPart.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (pLines.length >= 1 && pLines.length <= 3 && pLines.every((l) => PERSONA_LINE_RE.test(l))) {
    personaLearned = pLines;
  }

  return { memory, personaLearned };
}

// ── prompts ────────────────────────────────────────────────────────────
// English instructions; the 1B base model handles the conversation's own
// language fine, and a stable format beats per-language prompt drift.

function buildExtractionPrompt(turns) {
  const transcript = (turns || [])
    .map((m) => (m.role === "user" ? "User: " : "Pet: ") + String(m.content || "").slice(0, 300))
    .join("\n");
  return {
    system:
      "You watch a chat between a user and their desk pet. Extract at most 3 durable facts " +
      "about the USER worth remembering long-term: preferences, ongoing projects, or things " +
      "they reacted positively to. Output ONLY lines in exactly this format, one per line:\n" +
      "- [pref] ...\n- [fact] ...\n- [project] ...\n- [likes] ...\n" +
      "Each line under 120 characters, in the conversation's language. " +
      "If nothing is worth remembering, output exactly: NONE",
    user: transcript,
  };
}

function buildConsolidationPrompt(memoryMd, personaLearned) {
  return {
    system:
      "You maintain a desk pet's memory file. Merge and dedupe the memory lines below: " +
      "combine near-duplicates, drop trivia, prefer fewer higher-level lines. Keep at most " +
      CONSOLIDATED_CAP + " lines, each in exactly the format `- [pref|fact|project|likes] text` " +
      "(under 120 chars). After the memory lines, output a line that is exactly `PERSONA:` " +
      "followed by at most 3 short lines (each starting with `- `) describing how the pet's " +
      "personality should adapt, based mainly on [likes] signals. Output nothing else.",
    user:
      "MEMORY:\n" + String(memoryMd || "").trim() +
      "\n\nCURRENT PERSONA NOTES:\n" + String(personaLearned || "").trim(),
  };
}

module.exports = {
  MEMORY_LINE_RE,
  MEMORY_CAP,
  PERSONA_MARKER,
  CONSOLIDATE_MIN_AGE_MS,
  CONSOLIDATE_MIN_EXCHANGES,
  validateMemoryLines,
  mergeMemoryLines,
  shouldConsolidate,
  splitPersona,
  applyLearned,
  parseConsolidation,
  buildExtractionPrompt,
  buildConsolidationPrompt,
};
