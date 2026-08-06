"use strict";

// Persona-trainer orchestration tests (pure pieces only — the spawn path
// needs the 2 GB runtime). Regression matters: a wrong trigger decision
// trains during active coding sessions or never trains at all; a wrong
// rotation plan deletes the generation the user is currently running.

const { describe, it } = require("node:test");
const assert = require("node:assert");

const {
  CORPUS_TURNS_MIN,
  shouldTrain,
  generationNumbers,
  nextGenerationNumber,
  genFileName,
  rotationPlan,
  parseProgressLine,
} = require("../src/persona-trainer");

const NOW = 1_800_000_000_000;
const DAY = 24 * 3600 * 1000;

describe("shouldTrain", () => {
  const ready = {
    installed: true,
    enabled: true,
    idle: true,
    corpusTurns: CORPUS_TURNS_MIN,
    lastAttemptAt: NOW - 2 * DAY,
    backoffUntil: 0,
    now: NOW,
  };

  it("fires only when every gate holds", () => {
    assert.strictEqual(shouldTrain(ready), true);
  });

  it("each gate vetoes independently", () => {
    assert.strictEqual(shouldTrain({ ...ready, installed: false }), false);
    assert.strictEqual(shouldTrain({ ...ready, enabled: false }), false);
    assert.strictEqual(shouldTrain({ ...ready, idle: false }), false);
    assert.strictEqual(shouldTrain({ ...ready, corpusTurns: CORPUS_TURNS_MIN - 1 }), false);
    assert.strictEqual(shouldTrain({ ...ready, lastAttemptAt: NOW - DAY / 2 }), false);
    assert.strictEqual(shouldTrain({ ...ready, backoffUntil: NOW + 1 }), false);
  });

  it("never-attempted counts as long ago", () => {
    assert.strictEqual(shouldTrain({ ...ready, lastAttemptAt: undefined }), true);
  });
});

describe("generation numbering", () => {
  it("parses and orders adapter_gen_NNN.gguf names", () => {
    const files = ["adapter_gen_003.gguf", "candidate.gguf", "adapter_gen_001.gguf", "peft_gen_003", "junk.txt"];
    assert.deepStrictEqual(generationNumbers(files), [1, 3]);
    assert.strictEqual(nextGenerationNumber(files), 4);
    assert.strictEqual(nextGenerationNumber([]), 1);
    assert.strictEqual(genFileName(4), "adapter_gen_004.gguf");
  });
});

describe("rotationPlan", () => {
  it("keeps the newest 2 generations, deletes older gguf+peft pairs", () => {
    const files = ["adapter_gen_001.gguf", "adapter_gen_002.gguf", "adapter_gen_003.gguf"];
    const plan = rotationPlan(files, 3);
    assert.deepStrictEqual(plan, [{ gguf: "adapter_gen_001.gguf", peft: "peft_gen_001" }]);
  });

  it("never deletes the newly promoted generation or its predecessor", () => {
    const plan = rotationPlan(["adapter_gen_001.gguf", "adapter_gen_002.gguf"], 2);
    assert.deepStrictEqual(plan, []);
  });
});

describe("parseProgressLine", () => {
  it("parses trainer JSON lines and ignores noise", () => {
    assert.deepStrictEqual(
      parseProgressLine('{"stage":"train","step":25,"total":100,"loss":2.1}'),
      { stage: "train", step: 25, total: 100, loss: 2.1 },
    );
    assert.strictEqual(parseProgressLine("Downloading model shards..."), null);
    assert.strictEqual(parseProgressLine('{"no_stage": true}'), null);
    assert.strictEqual(parseProgressLine("{broken json"), null);
  });
});

// ── Regressions from the 0.12.0 review ────────────────────────────────
describe("rotation never deletes the generation the user rolled back to", () => {
  it("pins the active generation out of the drop list", () => {
    // Gens 1 and 2 exist, user rolled back to 1, then a run promotes 3.
    // Unpinned, rotationPlan drops gen 1 — the adapter that is loaded at
    // that moment and the only one the user approved. Pinning vetoes that
    // drop, so the run keeps one extra generation rather than deleting it.
    const files = ["adapter_gen_001.gguf", "adapter_gen_002.gguf"];
    assert.deepStrictEqual(rotationPlan(files, 3, 2, 1), []);
  });

  it("without a rollback, rotation is unchanged", () => {
    const files = ["adapter_gen_001.gguf", "adapter_gen_002.gguf"];
    assert.deepStrictEqual(
      rotationPlan(files, 3, 2, 3),
      [{ gguf: "adapter_gen_001.gguf", peft: "peft_gen_001" }],
    );
  });
});
