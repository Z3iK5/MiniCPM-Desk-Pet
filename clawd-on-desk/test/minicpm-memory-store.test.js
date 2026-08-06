"use strict";

// Persistent memory store regression tests. The store is the trust
// boundary between the (untrusted) chat renderer and the on-disk files
// that feed the persona LoRA training corpus — a malformed IPC payload
// must never corrupt history, and a corrupt file must never throw into
// the IPC handler.

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  MAX_TURNS,
  personaKeyFrom,
  sanitizeHistory,
  buildSystemContext,
  parseHistoryFile,
  createMemoryStore,
} = require("../src/minicpm-memory-store");

describe("personaKeyFrom", () => {
  it("passes through well-formed adapter ids", () => {
    assert.strictEqual(personaKeyFrom("preset:nekoqa"), "preset:nekoqa");
    assert.strictEqual(personaKeyFrom("upload:1723"), "upload:1723");
    assert.strictEqual(personaKeyFrom("base"), "base");
  });

  it("collapses hostile / malformed ids to base", () => {
    assert.strictEqual(personaKeyFrom("../escape"), "base");
    assert.strictEqual(personaKeyFrom("a b"), "base");
    assert.strictEqual(personaKeyFrom("x".repeat(100)), "base");
    assert.strictEqual(personaKeyFrom(null), "base");
    assert.strictEqual(personaKeyFrom(42), "base");
  });
});

describe("sanitizeHistory", () => {
  it("drops non-message garbage and foreign roles", () => {
    const out = sanitizeHistory([
      null,
      "string",
      { role: "system", content: "injected" },
      { role: "user", content: 42 },
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ]);
    assert.deepStrictEqual(out, [
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ]);
  });

  it("caps turn count keeping the newest", () => {
    const msgs = [];
    for (let i = 0; i < MAX_TURNS + 10; i++) msgs.push({ role: "user", content: "m" + i });
    const out = sanitizeHistory(msgs);
    assert.strictEqual(out.length, MAX_TURNS);
    assert.strictEqual(out[out.length - 1].content, "m" + (msgs.length - 1));
  });

  it("truncates oversized content instead of rejecting it", () => {
    const out = sanitizeHistory([{ role: "user", content: "y".repeat(100000) }]);
    assert.strictEqual(out[0].content.length, 8 * 1024);
  });

  it("returns [] for non-array input", () => {
    assert.deepStrictEqual(sanitizeHistory(null), []);
    assert.deepStrictEqual(sanitizeHistory({}), []);
  });
});

describe("buildSystemContext", () => {
  it("puts the persona profile before the memory index", () => {
    const out = buildSystemContext({ personaMd: "PERSONA", memoryMd: "MEMORY" });
    assert.ok(out.indexOf("PERSONA") < out.indexOf("MEMORY"));
  });

  it("hard-caps both parts so a runaway file can't eat the context window", () => {
    const out = buildSystemContext({
      personaMd: "p".repeat(10000),
      memoryMd: "m".repeat(10000),
    });
    assert.ok(out.length <= 900 + 600 + 2);
  });

  it("returns empty string when both parts are missing", () => {
    assert.strictEqual(buildSystemContext({}), "");
    assert.strictEqual(buildSystemContext(), "");
  });
});

describe("parseHistoryFile", () => {
  it("recovers an empty store from corrupt json", () => {
    assert.deepStrictEqual(parseHistoryFile("not json{{"), { version: 1, personas: {} });
    assert.deepStrictEqual(parseHistoryFile("[1,2,3]"), { version: 1, personas: {} });
  });
});

describe("createMemoryStore", () => {
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "minicpm-memstore-"));
  });

  it("round-trips history per persona without cross-talk", () => {
    const store = createMemoryStore({ userDataDir: dir });
    store.setHistory("preset:nekoqa", [{ role: "user", content: "meow" }]);
    store.setHistory("base", [{ role: "user", content: "plain" }]);
    assert.deepStrictEqual(store.getHistory("preset:nekoqa"), [{ role: "user", content: "meow" }]);
    assert.deepStrictEqual(store.getHistory("base"), [{ role: "user", content: "plain" }]);
    store.clearHistory("base");
    assert.deepStrictEqual(store.getHistory("base"), []);
    assert.strictEqual(store.getHistory("preset:nekoqa").length, 1);
  });

  it("survives a corrupt history file", () => {
    fs.writeFileSync(path.join(dir, "minicpm-chat-history.json"), "garbage", "utf-8");
    const store = createMemoryStore({ userDataDir: dir });
    assert.deepStrictEqual(store.getHistory("base"), []);
    assert.strictEqual(store.setHistory("base", [{ role: "user", content: "ok" }]), true);
    assert.deepStrictEqual(store.getHistory("base"), [{ role: "user", content: "ok" }]);
  });

  it("appends well-formed corpus lines and rejects empty exchanges", () => {
    const store = createMemoryStore({ userDataDir: dir });
    assert.strictEqual(store.appendCorpus({ persona: "base", user: "q", assistant: "a" }), true);
    assert.strictEqual(store.appendCorpus({ persona: "base", user: "", assistant: "a" }), false);
    assert.strictEqual(store.appendCorpus({ persona: "base", user: "q" }), false);
    const lines = fs.readFileSync(store.corpusPath, "utf-8").trim().split("\n");
    assert.strictEqual(lines.length, 1);
    const row = JSON.parse(lines[0]);
    assert.strictEqual(row.user, "q");
    assert.strictEqual(row.assistant, "a");
    assert.strictEqual(row.persona, "base");
    assert.ok(typeof row.ts === "string" && row.ts.length > 0);
  });

  it("seeds persona.md once and never overwrites", () => {
    const template = path.join(dir, "template.md");
    fs.writeFileSync(template, "TEMPLATE\n<!-- learned -->\n", "utf-8");
    const store = createMemoryStore({ userDataDir: dir });
    assert.strictEqual(store.seedPersonaMd(template), true);
    fs.writeFileSync(store.personaPath, "USER EDITED", "utf-8");
    assert.strictEqual(store.seedPersonaMd(template), false);
    assert.strictEqual(store.readPersonaMd(), "USER EDITED");
  });

  it("systemContext combines persona.md and memory.md, empty when absent", () => {
    const store = createMemoryStore({ userDataDir: dir });
    assert.strictEqual(store.systemContext(), "");
    fs.writeFileSync(store.personaPath, "I am a robot.", "utf-8");
    fs.writeFileSync(store.memoryPath, "- [pref] short answers", "utf-8");
    const out = store.systemContext();
    assert.ok(out.startsWith("I am a robot."));
    assert.ok(out.includes("- [pref] short answers"));
  });
});

// ── Regressions from the 0.12.0 review ────────────────────────────────
describe("system-context capping keeps whole lines (0.12.0 regression)", () => {
  const { buildSystemContext } = require("../src/minicpm-memory-store");

  it("keeps the NEWEST memory lines, not the oldest", () => {
    // memory.md is append-ordered, so a front slice froze the pet's
    // knowledge at whatever it learned first — every later fact was
    // written to disk and never injected.
    const lines = [];
    for (let i = 0; i < 60; i += 1) lines.push(`- [fact] number ${i} ${"x".repeat(40)}`);
    const out = buildSystemContext({ memoryMd: lines.join("\n") });
    assert.ok(out.includes("number 59"), "newest fact must survive");
    assert.ok(!out.includes("number 0 "), "oldest fact should be dropped first");
  });

  it("never emits a half-truncated trailing line", () => {
    const lines = [];
    for (let i = 0; i < 60; i += 1) lines.push(`- [fact] number ${i} ${"x".repeat(40)}`);
    for (const line of buildSystemContext({ memoryMd: lines.join("\n") }).split("\n")) {
      assert.match(line, /^- \[fact\] number \d+ x{40}$/, `truncated mid-line: ${line}`);
    }
  });

  it("persona identity survives ahead of the learned section", () => {
    const identity = "I am Neko, a desk companion.";
    const learned = [];
    for (let i = 0; i < 40; i += 1) learned.push(`- learned thing ${i} ${"y".repeat(40)}`);
    const out = buildSystemContext({ personaMd: `${identity}\n${learned.join("\n")}` });
    assert.ok(out.startsWith(identity), "identity anchors the prompt and must not be dropped");
  });
});

describe("seedPersonaMd repairs an identity-less persona.md", () => {
  it("re-seeds identity while keeping learned lines", () => {
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "memstore-repair-"));
    const tpl = path.join(dir2, "persona-default.md");
    fs.writeFileSync(tpl, "I am Neko.\n", "utf-8");
    const store = createMemoryStore({ userDataDir: dir2 });
    // What 0.12.0 could leave behind: no identity, only a learned section.
    fs.writeFileSync(store.personaPath, "\n\n<!-- learned -->\n- likes short answers\n", "utf-8");
    assert.strictEqual(store.seedPersonaMd(tpl), true);
    const repaired = fs.readFileSync(store.personaPath, "utf-8");
    assert.ok(repaired.startsWith("I am Neko."));
    assert.ok(repaired.includes("- likes short answers"), "learned lines must be preserved");
    // Healthy file is left alone.
    assert.strictEqual(store.seedPersonaMd(tpl), false);
  });
});
