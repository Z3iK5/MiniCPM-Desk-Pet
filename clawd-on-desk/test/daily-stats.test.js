"use strict";

// Daily-stats regression tests. The recap line and the wellness nudge
// are computed from an append-only event log — mis-merged intervals
// would double-count parallel agent sessions ("you've been at it 9h"
// after a 3h afternoon), and a broken decay would nag the user into
// turning the whole surface off permanently.

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  NUDGE_ACTIVE_MS,
  dayKey,
  unionSpanMs,
  aggregateDay,
  nudgeDecision,
  recapDecision,
  formatSpan,
  createDailyStats,
} = require("../src/daily-stats");

const DAY = "2026-08-05";
const T0 = new Date("2026-08-05T09:00:00").getTime();
const H = 3600 * 1000;

function line(sid, event, ts, agent = "claude-code") {
  return { ts, day: dayKey(ts), sid, agent, event, cwd: "proj" };
}

describe("unionSpanMs", () => {
  it("merges overlapping intervals so parallel sessions don't double-count", () => {
    const span = unionSpanMs([
      { start: T0, end: T0 + 2 * H },
      { start: T0 + H, end: T0 + 3 * H }, // overlaps the first
      { start: T0 + 5 * H, end: T0 + 6 * H },
    ]);
    assert.strictEqual(span, 4 * H);
  });

  it("handles empty and malformed input", () => {
    assert.strictEqual(unionSpanMs([]), 0);
    assert.strictEqual(unionSpanMs([{ start: NaN, end: 5 }]), 0);
  });
});

describe("aggregateDay", () => {
  it("counts sessions, agents, completions, failures for the day only", () => {
    const lines = [
      line("s1", "UserPromptSubmit", T0),
      line("s1", "Stop", T0 + H),
      line("s2", "UserPromptSubmit", T0 + H, "codex"),
      line("s2", "StopFailure", T0 + 2 * H, "codex"),
      // Different day — excluded.
      line("s3", "Stop", T0 - 24 * H),
    ];
    const agg = aggregateDay(lines, DAY);
    assert.strictEqual(agg.sessions, 2);
    assert.strictEqual(agg.completions, 1);
    assert.strictEqual(agg.failures, 1);
    assert.deepStrictEqual(Object.keys(agg.agents).sort(), ["claude-code", "codex"]);
    assert.strictEqual(agg.activeSpanMs, 2 * H);
  });

  it("reads nudge/recap bookkeeping from marker lines", () => {
    const lines = [
      line("s1", "Stop", T0),
      { ts: T0 + H, day: DAY, event: "_nudge" },
      { ts: T0 + 2 * H, day: DAY, event: "_nudge" },
      { ts: T0, day: "2026-08-04", event: "_recap" },
    ];
    const agg = aggregateDay(lines, DAY);
    assert.strictEqual(agg.nudgeCount, 2);
    assert.strictEqual(agg.lastNudgeAt, T0 + 2 * H);
    assert.strictEqual(agg.lastRecapDay, "2026-08-04");
  });
});

describe("nudgeDecision", () => {
  const base = {
    activeSpanMs: NUDGE_ACTIVE_MS + 1,
    lastNudgeAt: 0,
    nudgeCount: 0,
    now: T0 + 8 * H,
    isIdle: true,
  };

  it("fires when active long enough, idle, and past the gap", () => {
    assert.strictEqual(nudgeDecision(base), true);
  });

  it("never fires during an active session", () => {
    assert.strictEqual(nudgeDecision({ ...base, isIdle: false }), false);
  });

  it("respects the activity threshold", () => {
    assert.strictEqual(nudgeDecision({ ...base, activeSpanMs: H }), false);
  });

  it("gap doubles with each nudge already sent today (decay)", () => {
    // 1 nudge sent 3h ago: gap is 2h*2 = 4h → suppressed.
    assert.strictEqual(
      nudgeDecision({ ...base, nudgeCount: 1, lastNudgeAt: base.now - 3 * H }),
      false,
    );
    // Same history but 5h ago → allowed.
    assert.strictEqual(
      nudgeDecision({ ...base, nudgeCount: 1, lastNudgeAt: base.now - 5 * H }),
      true,
    );
  });
});

describe("recapDecision", () => {
  const evening = new Date("2026-08-05T19:00:00").getTime();
  const morning = new Date("2026-08-05T10:00:00").getTime();

  it("fires once per substantial day, evenings, idle only", () => {
    assert.strictEqual(recapDecision({ sessions: 4, lastRecapDay: null, now: evening, isIdle: true }), true);
    assert.strictEqual(recapDecision({ sessions: 4, lastRecapDay: DAY, now: evening, isIdle: true }), false);
    assert.strictEqual(recapDecision({ sessions: 4, lastRecapDay: null, now: morning, isIdle: true }), false);
    assert.strictEqual(recapDecision({ sessions: 1, lastRecapDay: null, now: evening, isIdle: true }), false);
    assert.strictEqual(recapDecision({ sessions: 4, lastRecapDay: null, now: evening, isIdle: false }), false);
  });
});

describe("formatSpan", () => {
  it("renders minutes and h:mm forms", () => {
    assert.strictEqual(formatSpan(25 * 60000), "25m");
    assert.strictEqual(formatSpan(3 * H + 12 * 60000), "3h12m");
  });
});

describe("createDailyStats", () => {
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "minicpm-stats-"));
  });

  it("records terminal events always, throttles chatty ones per session", () => {
    let t = T0;
    const stats = createDailyStats({ userDataDir: dir, now: () => t });
    stats.record({ session_id: "s1", event: "PreToolUse", agent_id: "claude-code", cwd: "/a/proj" });
    t += 1000; // within throttle window
    stats.record({ session_id: "s1", event: "PreToolUse", agent_id: "claude-code", cwd: "/a/proj" });
    t += 1000;
    stats.record({ session_id: "s1", event: "Stop", agent_id: "claude-code", cwd: "/a/proj" });
    const lines = fs.readFileSync(stats.statsPath, "utf-8").trim().split("\n");
    assert.strictEqual(lines.length, 2); // throttled middle event dropped
    const agg = stats.aggregateToday();
    assert.strictEqual(agg.sessions, 1);
    assert.strictEqual(agg.completions, 1);
  });

  it("ignores garbage events", () => {
    const stats = createDailyStats({ userDataDir: dir, now: () => T0 });
    stats.record(null);
    stats.record({ event: "Stop" });       // no session id
    stats.record({ session_id: "x" });      // no event
    assert.strictEqual(fs.existsSync(stats.statsPath), false);
  });

  it("rotateIfStale drops lines older than the keep window", () => {
    const stats = createDailyStats({ userDataDir: dir, now: () => T0 });
    const old = T0 - 30 * 24 * H;
    fs.writeFileSync(
      stats.statsPath,
      JSON.stringify(line("old", "Stop", old)) + "\n" + JSON.stringify(line("new", "Stop", T0)) + "\n",
      "utf-8",
    );
    stats.rotateIfStale();
    const kept = fs.readFileSync(stats.statsPath, "utf-8").trim().split("\n").map(JSON.parse);
    assert.strictEqual(kept.length, 1);
    assert.strictEqual(kept[0].sid, "new");
  });

  it("markNudged / markRecapped feed back into aggregateToday", () => {
    const stats = createDailyStats({ userDataDir: dir, now: () => T0 });
    stats.record({ session_id: "s1", event: "Stop", agent_id: "claude-code", cwd: "/p" });
    stats.markNudged();
    stats.markRecapped();
    const agg = stats.aggregateToday();
    assert.strictEqual(agg.nudgeCount, 1);
    assert.strictEqual(agg.lastRecapDay, dayKey(T0));
  });
});

// ── Regressions from the 0.12.0 review ────────────────────────────────
describe("record() double-counting (0.12.0 regression)", () => {
  it("ignores a replayed event object", () => {
    // The narration queue re-enters onStateEvent with the SAME object, so
    // every deferred event was logged twice and inflated the recap.
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "dstats-replay-"));
    const stats = createDailyStats({ userDataDir: dir2, now: () => T0 });
    const evt = { session_id: "s1", event: "Stop", agent_id: "claude-code", cwd: "/p" };
    stats.record(evt);
    stats.record(evt);   // dispatchNarration replay
    stats.record(evt);   // flushQueuedEventIfStale replay
    assert.strictEqual(stats.aggregateToday().completions, 1);
  });

  it("collapses sibling hooks reporting the same session event", () => {
    // Distinct objects, same session+event moments apart (Cursor ships a
    // claude-code companion hook that mirrors the event).
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "dstats-sibling-"));
    let t = T0;
    const stats = createDailyStats({ userDataDir: dir2, now: () => t });
    stats.record({ session_id: "s1", event: "Stop", agent_id: "claude-code", cwd: "/p" });
    t += 500;
    stats.record({ session_id: "s1", event: "Stop", agent_id: "cursor", cwd: "/p" });
    assert.strictEqual(stats.aggregateToday().completions, 1);
  });

  it("still records a genuinely later completion", () => {
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "dstats-later-"));
    let t = T0;
    const stats = createDailyStats({ userDataDir: dir2, now: () => t });
    stats.record({ session_id: "s1", event: "Stop", agent_id: "claude-code", cwd: "/p" });
    t += 60_000;
    stats.record({ session_id: "s1", event: "Stop", agent_id: "claude-code", cwd: "/p" });
    assert.strictEqual(stats.aggregateToday().completions, 2);
  });
});
