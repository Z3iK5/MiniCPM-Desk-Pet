"""Eval-gate scoring is the only thing standing between a degraded
fine-tune and the user's live persona.

Regression matters: if pass^k accidentally became pass@k (any trial
passes), a variance-prone 1B model would sneak broken generations
through the gate; if hint normalization broke, every capability prompt
would "fail" and the persona could never evolve again.
"""

from trainer.evaluate import (
    CAP_FLOOR,
    PERSONA_FLOOR,
    hint_pass,
    markers_pass,
    normalize,
    suite_verdict,
)


def test_normalize_strips_whitespace_and_case():
    assert normalize(" = 283 ") == "=283"
    assert normalize("Bei Jing") == "beijing"
    assert normalize(None) == ""


def test_hint_pass_is_substring_after_normalization():
    assert hint_pass("12 * 23 + 7 = 276 + 7 = 283", "= 283")
    assert hint_pass("中国的首都是北京。", "北京")
    assert not hint_pass("答案是 284", "= 283")
    assert not hint_pass("anything", "")   # empty hint can never pass


def test_markers_pass_any_marker():
    assert markers_pass("好的喵！", ["喵", "的说"])
    assert not markers_pass("plain reply", ["喵"])
    assert not markers_pass("reply", [])


def test_suite_verdict_is_pass_hat_k_not_pass_at_k():
    # One failing trial fails the whole prompt.
    per_prompt = [[True, True, True], [True, False, True]]
    passed, ok = suite_verdict(per_prompt, floor=2)
    assert passed == 1
    assert not ok


def test_suite_verdict_floors():
    all_pass = [[True] * 3 for _ in range(24)]
    passed, ok = suite_verdict(all_pass, CAP_FLOOR)
    assert passed == 24 and ok

    # Exactly at the floor passes; one below fails.
    mixed = [[True] * 3] * PERSONA_FLOOR + [[False]] * 2
    passed, ok = suite_verdict(mixed, PERSONA_FLOOR)
    assert passed == PERSONA_FLOOR and ok
    passed, ok = suite_verdict(mixed[1:], PERSONA_FLOOR)
    assert not ok


def test_empty_trials_never_pass():
    assert suite_verdict([[]], floor=0) == (0, True)  # floor 0 trivially ok
    passed, ok = suite_verdict([[], []], floor=1)
    assert passed == 0 and not ok
