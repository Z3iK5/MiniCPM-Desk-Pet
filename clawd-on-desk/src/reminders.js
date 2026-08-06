"use strict";

// ── Reminders & timers ──
//
// Main-process reminder scheduler behind the chat's natural-language
// "remind me in 20 min to X" commands. Lives in main (not the renderer)
// because reminders must fire with the bubble closed, and firing needs
// setState / the proactive bubble / OS notifications — all main-side.
//
// Persistence: <userData>/minicpm-reminders.json. Scheduling is plain
// setTimeout re-armed from disk on boot and on system resume (macOS
// timers don't tick through sleep).
//
// ponytail: one-shot reminders only; add {repeatMs} when someone asks
// for pomodoro cycles — the fire path already re-arms from disk so it's
// a small upgrade.

const fs = require("fs");
const path = require("path");

const MAX_REMINDERS = 50;
const MAX_TEXT_CHARS = 200;
const MAX_FUTURE_MS = 365 * 24 * 3600 * 1000; // 1 year
const MAX_TIMEOUT_MS = 2 ** 31 - 1;           // setTimeout clamp
// A reminder that came due while the app was closed still fires (marked
// "missed") if it's less than this late; anything older is silently
// dropped — a 3-day-old "stretch" ping is noise, not help.
const MISSED_GRACE_MS = 6 * 3600 * 1000;

// ── parsing ────────────────────────────────────────────────────────────
// Language regexes (minicpm-i18n.js) normalize to NAMED groups:
//   relative:  {amt, unit, text}
//   absolute:  {hh, mm?, ampm?, text}
// so this parser is language-agnostic.

function unitToMs(unitRaw) {
  const u = String(unitRaw || "").toLowerCase();
  if (/^(h|hr|hrs|hour|hours|小时|小時|時間|시간)/.test(u)) return 3600 * 1000;
  if (/^(m|min|mins|minute|minutes|分钟|分鐘|分|분)/.test(u)) return 60 * 1000;
  if (/^(s|sec|secs|second|seconds|秒|초)/.test(u)) return 1000;
  return 0;
}

function cleanText(raw) {
  return String(raw || "")
    .trim()
    .replace(/^[,，.。:：]+/, "")
    .replace(/[。．.!！?？\s]+$/, "")
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

// groups → { dueAt, text } | null
function parseReminder(groups, now) {
  if (!groups || typeof groups !== "object") return null;
  // `text2` holds the task when the phrasing puts it before the time clause
  // ("remind me to X in 20 min"). Languages that only define `text` are
  // unaffected — the fallback is undefined there.
  const text = cleanText(groups.text) || cleanText(groups.text2);

  if (groups.amt !== undefined && groups.amt !== null && groups.amt !== "") {
    const n = parseInt(groups.amt, 10);
    const ms = unitToMs(groups.unit);
    if (!Number.isFinite(n) || n <= 0 || !ms) return null;
    const delta = n * ms;
    if (delta > MAX_FUTURE_MS) return null;
    return { dueAt: now + delta, text };
  }

  if (groups.hh !== undefined && groups.hh !== null && groups.hh !== "") {
    let hh = parseInt(groups.hh, 10);
    const mm = groups.mm ? parseInt(groups.mm, 10) : 0;
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    if (mm < 0 || mm > 59) return null;
    const ampm = String(groups.ampm || "").toLowerCase();
    if (ampm === "pm" && hh < 12) hh += 12;
    if (ampm === "am" && hh === 12) hh = 0;
    if (hh < 0 || hh > 23) return null;
    const d = new Date(now);
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() <= now) {
      // Roll to the next calendar day, not +24h of epoch time: across a DST
      // boundary a fixed 86_400_000 lands an hour off the requested wall clock.
      d.setDate(d.getDate() + 1);
      d.setHours(hh, mm, 0, 0);
    }
    return { dueAt: d.getTime(), text };
  }

  return null;
}

// What to do with a reminder found overdue at boot.
function missedPolicy(dueAt, now, graceMs = MISSED_GRACE_MS) {
  if (!Number.isFinite(dueAt)) return "drop";
  if (dueAt > now) return "keep";
  return now - dueAt <= graceMs ? "fire-missed" : "drop";
}

function sanitizeReminders(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    if (typeof r.id !== "string" || !r.id) continue;
    if (!Number.isFinite(r.dueAt)) continue;
    out.push({
      id: r.id,
      text: typeof r.text === "string" ? r.text.slice(0, MAX_TEXT_CHARS) : "",
      dueAt: r.dueAt,
      createdAt: Number.isFinite(r.createdAt) ? r.createdAt : 0,
    });
    if (out.length >= MAX_REMINDERS) break;
  }
  return out;
}

// ── factory ────────────────────────────────────────────────────────────

function createReminders({ userDataDir, fsImpl = fs, log = () => {}, onFire, now = Date.now } = {}) {
  const storePath = path.join(userDataDir, "minicpm-reminders.json");
  let reminders = [];
  const timers = new Map(); // id → timeout handle

  function load() {
    try {
      if (!fsImpl.existsSync(storePath)) return [];
      const raw = JSON.parse(fsImpl.readFileSync(storePath, "utf-8"));
      return sanitizeReminders(raw && raw.reminders);
    } catch (err) {
      log(`[reminders] load failed: ${err && err.message}`);
      return [];
    }
  }

  function save() {
    try {
      const tmp = storePath + ".tmp";
      fsImpl.mkdirSync(path.dirname(storePath), { recursive: true });
      fsImpl.writeFileSync(tmp, JSON.stringify({ version: 1, reminders }, null, 2), "utf-8");
      fsImpl.renameSync(tmp, storePath);
    } catch (err) {
      log(`[reminders] save failed: ${err && err.message}`);
    }
  }

  function cancelTimer(id) {
    const t = timers.get(id);
    if (t) { clearTimeout(t); timers.delete(id); }
  }

  function fire(id, { missed = false } = {}) {
    cancelTimer(id);
    const idx = reminders.findIndex((r) => r.id === id);
    if (idx < 0) return;
    const [r] = reminders.splice(idx, 1);
    save();
    try { onFire && onFire(r, { missed }); }
    catch (err) { log(`[reminders] onFire threw: ${err && err.message}`); }
  }

  function arm(r) {
    cancelTimer(r.id);
    const delay = r.dueAt - now();
    if (delay <= 0) { fire(r.id); return; }
    if (delay > MAX_TIMEOUT_MS) {
      // Beyond setTimeout's 32-bit range: sleep a chunk, then re-arm.
      const t = setTimeout(() => arm(r), MAX_TIMEOUT_MS);
      if (t.unref) t.unref();
      timers.set(r.id, t);
      return;
    }
    const t = setTimeout(() => fire(r.id), delay);
    if (t.unref) t.unref();
    timers.set(r.id, t);
  }

  return {
    storePath,

    // Restore from disk. Overdue-within-grace fire immediately (marked
    // missed); older ones are dropped; the rest get timers.
    boot() {
      reminders = load();
      const t = now();
      const missed = [];
      reminders = reminders.filter((r) => {
        const policy = missedPolicy(r.dueAt, t);
        if (policy === "fire-missed") { missed.push(r); return false; }
        return policy === "keep";
      });
      save();
      for (const r of missed) {
        try { onFire && onFire(r, { missed: true }); }
        catch (err) { log(`[reminders] onFire threw: ${err && err.message}`); }
      }
      // Iterate a copy: arm() fires anything already due, and fire() splices
      // the entry out of `reminders`, which would make a live iterator skip
      // the next one.
      for (const r of reminders.slice()) arm(r);
    },

    // System resume: recompute every delay (timers didn't tick in sleep).
    rescheduleAll() {
      for (const r of reminders.slice()) arm(r);
    },

    add({ dueAt, text } = {}) {
      const t = now();
      if (!Number.isFinite(dueAt) || dueAt <= t || dueAt > t + MAX_FUTURE_MS) return null;
      if (reminders.length >= MAX_REMINDERS) return null;
      const r = {
        id: "r_" + t.toString(36) + Math.random().toString(36).slice(2, 6),
        text: typeof text === "string" ? text.slice(0, MAX_TEXT_CHARS) : "",
        dueAt,
        createdAt: t,
      };
      reminders.push(r);
      save();
      arm(r);
      return { ...r };
    },

    list() {
      return reminders.slice().sort((a, b) => a.dueAt - b.dueAt).map((r) => ({ ...r }));
    },

    clearAll() {
      const count = reminders.length;
      for (const r of reminders) cancelTimer(r.id);
      reminders = [];
      save();
      return count;
    },

    shutdown() {
      for (const [, t] of timers) clearTimeout(t);
      timers.clear();
    },
  };
}

module.exports = {
  MAX_REMINDERS,
  MISSED_GRACE_MS,
  unitToMs,
  parseReminder,
  missedPolicy,
  sanitizeReminders,
  createReminders,
};
