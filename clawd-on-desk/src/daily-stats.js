"use strict";

// ── Daily coding stats: recap + wellness nudge ──
//
// The pet already sees every coding-agent hook event (session ids,
// agents, Stop/StopFailure) but never uses them. This module logs a
// compact JSONL under <userData> and turns it into:
//   • an on-demand "recap" chat command (deterministic template, no LLM)
//   • an optional end-of-day recap bubble (default OFF, idle-gated)
//   • a "you've been at it ~3h" nudge with decaying frequency
//
// ponytail: session durations are lastSeen−firstSeen from the event log,
// not true wall-clock work; good enough for a recap line. Upgrade path:
// read state.js session snapshots if precision ever matters.

const fs = require("fs");
const path = require("path");

const KEEP_DAYS = 7;
// Per-session write throttle: chatty events (PreToolUse etc.) only land
// once a minute; terminal events always land. Bounds file growth.
const SESSION_WRITE_GAP_MS = 60 * 1000;
// Comfortably past minicpm-chat.js's EVENT_MERGE_MS (700ms) sibling window, so
// two hooks reporting the same event for one session log a single line.
const SIBLING_MERGE_MS = 2000;
const ALWAYS_LOG_EVENTS = new Set(["Stop", "StopFailure", "Notification", "SessionEnd"]);

const NUDGE_ACTIVE_MS = 3 * 3600 * 1000;   // nudge after ~3h active
const NUDGE_BASE_GAP_MS = 2 * 3600 * 1000; // first re-nudge gap; doubles per nudge
const RECAP_MIN_SESSIONS = 3;
const RECAP_HOUR = 18;                      // end-of-day recap after 18:00 local

function dayKey(ts) {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// Merged-interval union across sessions so two parallel agents don't
// count the same hour twice.
function unionSpanMs(intervals) {
  const sorted = intervals
    .filter((iv) => Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end >= iv.start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let curStart = null;
  let curEnd = null;
  for (const iv of sorted) {
    if (curStart === null) { curStart = iv.start; curEnd = iv.end; continue; }
    if (iv.start <= curEnd) { curEnd = Math.max(curEnd, iv.end); continue; }
    total += curEnd - curStart;
    curStart = iv.start; curEnd = iv.end;
  }
  if (curStart !== null) total += curEnd - curStart;
  return total;
}

// lines → aggregate for one day. Internal marker lines (event beginning
// with "_") carry nudge/recap bookkeeping and are excluded from counts.
function aggregateDay(lines, day) {
  const out = {
    day,
    sessions: 0,
    agents: {},
    completions: 0,
    failures: 0,
    activeSpanMs: 0,
    lastNudgeAt: 0,
    nudgeCount: 0,
    lastRecapDay: null,
  };
  const bySid = new Map();
  for (const l of lines) {
    if (!l || typeof l !== "object") continue;
    if (l.event === "_nudge") {
      if (l.day === day) {
        out.nudgeCount++;
        if (l.ts > out.lastNudgeAt) out.lastNudgeAt = l.ts;
      }
      continue;
    }
    if (l.event === "_recap") {
      if (!out.lastRecapDay || l.day > out.lastRecapDay) out.lastRecapDay = l.day;
      continue;
    }
    if (l.day !== day) continue;
    if (!l.sid) continue;
    const s = bySid.get(l.sid) || { first: l.ts, last: l.ts, agent: l.agent };
    if (l.ts < s.first) s.first = l.ts;
    if (l.ts > s.last) s.last = l.ts;
    bySid.set(l.sid, s);
    if (l.agent) out.agents[l.agent] = (out.agents[l.agent] || 0) + (l.event === "Stop" ? 1 : 0);
    if (l.event === "Stop") out.completions++;
    if (l.event === "StopFailure") out.failures++;
  }
  out.sessions = bySid.size;
  out.activeSpanMs = unionSpanMs(
    Array.from(bySid.values()).map((s) => ({ start: s.first, end: s.last })),
  );
  return out;
}

// Should the wellness nudge fire? Decaying frequency: gap doubles with
// each nudge already sent today.
function nudgeDecision({ activeSpanMs, lastNudgeAt, nudgeCount, now, isIdle }) {
  if (!isIdle) return false;
  if (activeSpanMs < NUDGE_ACTIVE_MS) return false;
  const gap = NUDGE_BASE_GAP_MS * Math.pow(2, nudgeCount || 0);
  if (lastNudgeAt && now - lastNudgeAt < gap) return false;
  return true;
}

// Should the end-of-day auto-recap fire? Once per day, evenings only,
// only when the day was substantial, only when the pet is idle.
function recapDecision({ sessions, lastRecapDay, now, isIdle }) {
  if (!isIdle) return false;
  if (sessions < RECAP_MIN_SESSIONS) return false;
  const d = new Date(now);
  if (d.getHours() < RECAP_HOUR) return false;
  return lastRecapDay !== dayKey(now);
}

function formatSpan(ms) {
  const totalMin = Math.round(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0) return `${m}m`;
  return `${h}h${String(m).padStart(2, "0")}m`;
}

function createDailyStats({ userDataDir, fsImpl = fs, log = () => {}, now = Date.now } = {}) {
  const statsPath = path.join(userDataDir, "minicpm-daily-stats.jsonl");
  const lastWriteBySid = new Map();
  // Weak so replayed event objects can still be garbage collected.
  const recorded = new WeakSet();

  function readLines() {
    try {
      if (!fsImpl.existsSync(statsPath)) return [];
      return fsImpl
        .readFileSync(statsPath, "utf-8")
        .split("\n")
        .filter(Boolean)
        .map((l) => { try { return JSON.parse(l); } catch { return null; } })
        .filter(Boolean);
    } catch (err) {
      log(`[daily-stats] read failed: ${err && err.message}`);
      return [];
    }
  }

  function append(line) {
    try {
      fsImpl.mkdirSync(path.dirname(statsPath), { recursive: true });
      fsImpl.appendFileSync(statsPath, JSON.stringify(line) + "\n", "utf-8");
    } catch (err) {
      log(`[daily-stats] append failed: ${err && err.message}`);
    }
  }

  // Truncate the file when its head has aged out — keeps it a small
  // rolling window without a log-rotation dependency.
  function rotateIfStale() {
    const lines = readLines();
    if (!lines.length) return;
    const cutoff = dayKey(now() - KEEP_DAYS * 24 * 3600 * 1000);
    if (lines[0].day >= cutoff) return;
    const kept = lines.filter((l) => l.day >= cutoff);
    try {
      const tmp = statsPath + ".tmp";
      fsImpl.writeFileSync(tmp, kept.map((l) => JSON.stringify(l)).join("\n") + (kept.length ? "\n" : ""), "utf-8");
      fsImpl.renameSync(tmp, statsPath);
    } catch (err) {
      log(`[daily-stats] rotate failed: ${err && err.message}`);
    }
  }

  return {
    statsPath,
    rotateIfStale,

    // Called for every hook event the pet sees.
    record(data) {
      if (!data || typeof data !== "object") return;
      // The narration replay queue re-enters onStateEvent with the SAME object
      // reference, so identity alone rejects every replay deterministically.
      if (recorded.has(data)) return;
      recorded.add(data);
      const sid = String(data.session_id || "");
      const event = String(data.event || "");
      if (!sid || !event) return;
      const t = now();
      if (!ALWAYS_LOG_EVENTS.has(event)) {
        const last = lastWriteBySid.get(sid) || 0;
        if (t - last < SESSION_WRITE_GAP_MS) return;
      }
      // Sibling hooks (e.g. Cursor's claude-code companion) report the same
      // session_id + event as distinct objects a moment apart; collapse those
      // too, keyed per event so a Stop never masks a following Notification.
      const sidEvent = sid + " " + event;
      const lastSame = lastWriteBySid.get(sidEvent) || 0;
      if (t - lastSame < SIBLING_MERGE_MS) return;
      lastWriteBySid.set(sidEvent, t);
      lastWriteBySid.set(sid, t);
      const cwd = String(data.cwd || "");
      const parts = cwd.split("/").filter(Boolean);
      append({
        ts: t,
        day: dayKey(t),
        sid,
        agent: String(data.agent_id || ""),
        event,
        cwd: parts.length ? parts[parts.length - 1] : "",
      });
    },

    aggregateToday() {
      return aggregateDay(readLines(), dayKey(now()));
    },

    markNudged() {
      const t = now();
      append({ ts: t, day: dayKey(t), event: "_nudge" });
    },

    markRecapped() {
      const t = now();
      append({ ts: t, day: dayKey(t), event: "_recap" });
    },
  };
}

module.exports = {
  KEEP_DAYS,
  NUDGE_ACTIVE_MS,
  dayKey,
  unionSpanMs,
  aggregateDay,
  nudgeDecision,
  recapDecision,
  formatSpan,
  createDailyStats,
};
