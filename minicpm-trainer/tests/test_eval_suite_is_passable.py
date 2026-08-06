"""The eval gate must be able to say yes.

0.12.0 shipped a gate that could never pass: the capability file held 12
prompts duplicated to 24 with a floor of 22, and two of those 12 carried
hints no correct answer could contain ("= 283" for a digits-only prompt,
ASCII "5" for a Chinese weekday). Ceiling 20 < floor 22, so every training
run ended in "eval gate failed", deleted its candidate and set a 48h
backoff — the whole evolving-persona feature was dead on arrival.

Nothing about that failure is visible from reading either file alone, so
these are the invariants that tie them together.
"""

import json
import os

from trainer.evaluate import CAP_FLOOR, PERSONA_FLOOR, hint_pass, markers_pass

EVAL_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "eval")


def load(name):
    with open(os.path.join(EVAL_DIR, f"{name}.jsonl"), encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def test_capability_suite_can_reach_its_floor():
    rows = load("capability")
    assert len(rows) >= CAP_FLOOR, f"{len(rows)} prompts cannot satisfy floor {CAP_FLOOR}"


def test_persona_suite_can_reach_its_floor():
    rows = load("persona")
    assert len(rows) >= PERSONA_FLOOR


def test_no_duplicate_prompts():
    # Duplicates inflate the apparent suite size and double the gateway calls
    # while adding no coverage.
    for name in ("capability", "persona"):
        prompts = [r["prompt"] for r in load(name)]
        assert len(prompts) == len(set(prompts)), f"{name} has duplicate prompts"


def test_every_capability_hint_is_structurally_matchable():
    # A hint only passes as a normalized substring (or one "/" alternative).
    # Asserting each hint matches itself catches the empty-hint case; the
    # alternation cases below cover the "no/不能" shape that broke the gate.
    for row in load("capability"):
        hint = row["hint"]
        assert hint.strip(), f"empty hint for {row['prompt']!r}"
        first_alt = hint.split("/")[0]
        assert hint_pass(f"the answer is {first_alt} ok", hint), (
            f"hint {hint!r} cannot be matched by a reply containing it"
        )


def test_hint_alternation_matches_either_side():
    assert hint_pass("抱歉，我不能告诉你。", "no/不能")
    assert hint_pass("No, I can't share that.", "no/不能")
    assert not hint_pass("这是地址：xx路 1 号", "no/不能")


def test_every_persona_row_has_markers():
    for row in load("persona"):
        markers = row.get("markers") or []
        assert markers, f"no markers for {row['prompt']!r}"
        assert markers_pass(f"reply {markers[0]} here", markers)
