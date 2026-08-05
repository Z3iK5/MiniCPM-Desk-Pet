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
