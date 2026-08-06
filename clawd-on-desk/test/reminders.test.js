"use strict";

// Reminder scheduling regression tests. Parsing is the trust boundary
// for the "remind me in 20 min" chat command in all 5 UI languages —
// each language's regex must normalize to the same named groups, and
// boot-time recovery must never replay stale reminders from weeks ago.

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  MISSED_GRACE_MS,
  unitToMs,
  parseReminder,
  missedPolicy,
  sanitizeReminders,
  createReminders,
} = require("../src/reminders");
const i18n = require("../src/minicpm-i18n");

const NOW = new Date("2026-08-05T10:00:00").getTime();

// Run `text` through a language's remind/remind2/remindAt patterns the
// same way the renderer's matchByRegex does.
function matchGroups(lang, text) {
  const rgx = i18n.getCommandPatterns(lang);
  for (const key of ["remind", "remind2", "remindAt"]) {
    const m = rgx[key] && text.match(rgx[key]);
    if (m && m.groups) return m.groups;
  }
  return null;
}

describe("unitToMs", () => {
  it("maps hour/minute/second words across languages", () => {
    for (const u of ["h", "hr", "hours", "小时", "小時", "時間", "시간"]) {
      assert.strictEqual(unitToMs(u), 3600 * 1000, u);
    }
    for (const u of ["m", "min", "minutes", "分钟", "分鐘", "分", "분"]) {
      assert.strictEqual(unitToMs(u), 60 * 1000, u);
    }
    for (const u of ["s", "secs", "秒", "초"]) {
      assert.strictEqual(unitToMs(u), 1000, u);
    }
    assert.strictEqual(unitToMs("fortnight"), 0);
  });
});

describe("language regex → parseReminder fixtures", () => {
  const cases = [
    ["en", "remind me in 20 min to stretch", 20 * 60000, "stretch"],
    ["en", "in 2 hours remind me to check the oven", 2 * 3600000, "check the oven"],
    ["zh", "提醒我20分钟后喝水", 20 * 60000, "喝水"],
    ["zh", "20分钟后提醒我喝水", 20 * 60000, "喝水"],
    ["zh-TW", "20分鐘後提醒我喝水", 20 * 60000, "喝水"],
    ["ko", "20분 후에 스트레칭 알려줘", 20 * 60000, "스트레칭"],
    ["ja", "20分後にストレッチを教えて", 20 * 60000, "ストレッチ"],
  ];
  for (const [lang, text, deltaMs, expectText] of cases) {
    it(`${lang}: "${text}"`, () => {
      const groups = matchGroups(lang, text);
      assert.ok(groups, "regex should match");
      const parsed = parseReminder(groups, NOW);
      assert.ok(parsed, "should parse");
      assert.strictEqual(parsed.dueAt, NOW + deltaMs);
      assert.strictEqual(parsed.text, expectText);
    });
  }

  it("en absolute: remind me at 3pm to ship", () => {
    const groups = matchGroups("en", "remind me at 3pm to ship");
    const parsed = parseReminder(groups, NOW);
    // NOW is 10:00 local → 15:00 same day.
    const expect = new Date(NOW); expect.setHours(15, 0, 0, 0);
    assert.strictEqual(parsed.dueAt, expect.getTime());
    assert.strictEqual(parsed.text, "ship");
  });

  it("absolute times already past roll to tomorrow", () => {
    const parsed = parseReminder({ hh: "9", mm: "00", text: "standup" }, NOW);
    const expect = new Date(NOW); expect.setHours(9, 0, 0, 0);
    assert.strictEqual(parsed.dueAt, expect.getTime() + 24 * 3600000);
  });

  it("list/clear phrases don't match set-reminder patterns first", () => {
    // matchByRegex order guards this in the renderer; here we assert the
    // list/clear regexes at least hit their phrasings.
    const rgxEn = i18n.getCommandPatterns("en");
    assert.ok(rgxEn.remlist.test("show my reminders"));
    assert.ok(rgxEn.remclear.test("cancel all reminders"));
    const rgxZh = i18n.getCommandPatterns("zh");
    assert.ok(rgxZh.remlist.test("看看有什么提醒"));
    assert.ok(rgxZh.remclear.test("清空提醒"));
  });
});

describe("parseReminder bounds", () => {
  it("rejects zero / negative / unitless / giant delays", () => {
    assert.strictEqual(parseReminder({ amt: "0", unit: "m", text: "x" }, NOW), null);
    assert.strictEqual(parseReminder({ amt: "5", unit: "lightyears", text: "x" }, NOW), null);
    assert.strictEqual(parseReminder({ amt: "9999", unit: "h", text: "x" }, NOW), null);
    assert.strictEqual(parseReminder(null, NOW), null);
    assert.strictEqual(parseReminder({ text: "no time" }, NOW), null);
  });

  it("rejects invalid clock values", () => {
    assert.strictEqual(parseReminder({ hh: "25", text: "x" }, NOW), null);
    assert.strictEqual(parseReminder({ hh: "10", mm: "75", text: "x" }, NOW), null);
  });

  it("caps reminder text length", () => {
    const parsed = parseReminder({ amt: "5", unit: "m", text: "y".repeat(500) }, NOW);
    assert.ok(parsed.text.length <= 200);
  });
});

describe("missedPolicy", () => {
  it("keeps future, fires recent-past, drops stale", () => {
    assert.strictEqual(missedPolicy(NOW + 1000, NOW), "keep");
    assert.strictEqual(missedPolicy(NOW - 1000, NOW), "fire-missed");
    assert.strictEqual(missedPolicy(NOW - MISSED_GRACE_MS - 1, NOW), "drop");
    assert.strictEqual(missedPolicy(NaN, NOW), "drop");
  });
});

describe("sanitizeReminders", () => {
  it("drops malformed rows and caps the list", () => {
    const rows = [
      null,
      { id: "", dueAt: NOW },
      { id: "ok", dueAt: NOW + 1, text: "fine" },
      { id: "bad-due", dueAt: "soon" },
    ];
    const out = sanitizeReminders(rows);
    assert.strictEqual(out.length, 1);
    assert.strictEqual(out[0].id, "ok");
    const many = Array.from({ length: 100 }, (_, i) => ({ id: "r" + i, dueAt: NOW + i }));
    assert.strictEqual(sanitizeReminders(many).length, 50);
  });
});

describe("createReminders", () => {
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "minicpm-rem-"));
  });

  it("add → list → clearAll round-trips through disk", () => {
    const r1 = createReminders({ userDataDir: dir, now: () => NOW, onFire: () => {} });
    const added = r1.add({ dueAt: NOW + 60000, text: "stretch" });
    assert.ok(added && added.id);
    // A second instance reading the same file sees it.
    const r2 = createReminders({ userDataDir: dir, now: () => NOW, onFire: () => {} });
    r2.boot();
    const items = r2.list();
    assert.strictEqual(items.length, 1);
    assert.strictEqual(items[0].text, "stretch");
    assert.strictEqual(r2.clearAll(), 1);
    const r3 = createReminders({ userDataDir: dir, now: () => NOW, onFire: () => {} });
    r3.boot();
    assert.strictEqual(r3.list().length, 0);
    r1.shutdown(); r2.shutdown(); r3.shutdown();
  });

  it("boot fires recent-past reminders as missed and drops stale ones", () => {
    const seed = createReminders({ userDataDir: dir, now: () => NOW - 3600000, onFire: () => {} });
    seed.add({ dueAt: NOW - 60000, text: "recent" });     // 1 min overdue at boot
    seed.shutdown();
    // Manually append a stale one (add() refuses past dueAt by design).
    const raw = JSON.parse(fs.readFileSync(seed.storePath, "utf-8"));
    raw.reminders.push({ id: "stale", text: "old", dueAt: NOW - MISSED_GRACE_MS - 60000, createdAt: 0 });
    fs.writeFileSync(seed.storePath, JSON.stringify(raw), "utf-8");

    const fired = [];
    const r = createReminders({
      userDataDir: dir,
      now: () => NOW,
      onFire: (rem, meta) => fired.push({ text: rem.text, missed: meta.missed }),
    });
    r.boot();
    assert.deepStrictEqual(fired, [{ text: "recent", missed: true }]);
    assert.strictEqual(r.list().length, 0);
    r.shutdown();
  });

  it("add rejects past, far-future, and overflow beyond the cap", () => {
    const r = createReminders({ userDataDir: dir, now: () => NOW, onFire: () => {} });
    assert.strictEqual(r.add({ dueAt: NOW - 1, text: "past" }), null);
    assert.strictEqual(r.add({ dueAt: NOW + 400 * 24 * 3600000, text: "far" }), null);
    for (let i = 0; i < 50; i++) r.add({ dueAt: NOW + 60000 + i, text: "r" + i });
    assert.strictEqual(r.add({ dueAt: NOW + 999999, text: "overflow" }), null);
    r.shutdown();
  });

  it("fires a due reminder via its timer", async () => {
    const fired = [];
    const r = createReminders({
      userDataDir: dir,
      onFire: (rem, meta) => fired.push({ text: rem.text, missed: meta.missed }),
    });
    r.add({ dueAt: Date.now() + 30, text: "soon" });
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.deepStrictEqual(fired, [{ text: "soon", missed: false }]);
    assert.strictEqual(r.list().length, 0);
    r.shutdown();
  });
});

// ── Regressions from the 0.12.0 review ────────────────────────────────
describe("task text placed before the time clause (0.12.0 regression)", () => {
  // The English patterns led with `.*?` and only captured text AFTER the
  // time clause, so the most natural phrasing scheduled a reminder whose
  // body was empty and fired as a bare "time's up!".
  const cases = [
    ["remind me to take the pizza out in 12 min", 12 * 60000, "take the pizza out"],
    ["remind me to call mom in 1 hour", 3600000, "call mom"],
    ["remind me in 20 min to stretch", 20 * 60000, "stretch"],
  ];
  for (const [text, deltaMs, expectText] of cases) {
    it(`en: "${text}"`, () => {
      const parsed = parseReminder(matchGroups("en", text), NOW);
      assert.ok(parsed, "should parse");
      assert.strictEqual(parsed.dueAt, NOW + deltaMs);
      assert.strictEqual(parsed.text, expectText);
    });
  }

  it("en absolute with the task first keeps the task", () => {
    const parsed = parseReminder(matchGroups("en", "remind me to ship the build at 3pm"), NOW);
    const expect = new Date(NOW); expect.setHours(15, 0, 0, 0);
    assert.strictEqual(parsed.dueAt, expect.getTime());
    assert.strictEqual(parsed.text, "ship the build");
  });
});

describe("absolute-time rollover uses calendar days, not +24h", () => {
  // A fixed 86_400_000 lands an hour off the requested wall clock whenever
  // the rollover crosses a DST boundary.
  it("keeps the requested wall-clock hour across a DST transition", () => {
    const prevTz = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      // 22:00 the night before US fall-back; "at 9pm" must roll to 21:00 the
      // next day, which is 25 real hours later, not 24.
      const base = new Date("2026-10-31T22:00:00").getTime();
      const parsed = parseReminder({ hh: "9", ampm: "pm", text: "call mom" }, base);
      const due = new Date(parsed.dueAt);
      assert.strictEqual(due.getHours(), 21, "should still be 9pm local");
      assert.strictEqual(due.getDate(), 1, "should be the next calendar day");
    } finally {
      if (prevTz === undefined) delete process.env.TZ; else process.env.TZ = prevTz;
    }
  });
});

describe("clear-all only fires on unqualified phrases (0.12.0 regression)", () => {
  // clearAll() deletes every reminder with no undo. The remclear slop window
  // also absorbed a qualifier naming ONE reminder, so "cancel my 3pm
  // reminder" wiped the lot.
  const cases = [
    ["en", "cancel all reminders", true],
    ["en", "clear my reminders", true],
    ["en", "delete reminders", true],
    ["en", "please clear all my reminders", true],
    ["en", "cancel my 3pm reminder", false],
    ["en", "delete the pizza timer", false],
    ["en", "remove the standup reminder", false],
    ["zh", "取消所有提醒", true],
    ["zh", "取消提醒", true],
    ["zh", "取消喝水的提醒", false],
    ["zh-TW", "清空所有提醒", true],
    ["zh-TW", "取消喝水的提醒", false],
    // ko/ja put the qualifier BEFORE the noun, outside the matched span.
    ["ko", "알림 전부 취소", true],
    ["ko", "3시 알림 취소해줘", false],
    ["ja", "リマインド全部消して", true],
    ["ja", "ピザのリマインド削除", false],
  ];
  for (const [lang, text, expectClearAll] of cases) {
    it(`${lang}: "${text}" → ${expectClearAll ? "clear all" : "ask which"}`, () => {
      const m = text.match(i18n.getCommandPatterns(lang).remclear);
      assert.ok(m, "remclear should still match the phrase");
      assert.strictEqual(i18n.clearIsUnqualified(text, m), expectClearAll);
    });
  }
});
