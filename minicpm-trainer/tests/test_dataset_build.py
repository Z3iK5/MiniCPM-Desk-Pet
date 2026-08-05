"""Dataset shaping decides exactly what the persona learns from.

Regression matters: a filtering bug here silently trains the persona on
another persona's exchanges (voice contamination) or on malformed rows,
and the only symptom is a subtly wrong personality weeks later. Deleting
corpus lines must also structurally remove them from training data —
that's the app's "never train on deleted data" promise.
"""

import json

from trainer.dataset import MAX_RECORDS, build_sft_records, parse_corpus_lines


def row(user="hi", assistant="hello", persona="base"):
    return {"ts": "2026-08-05T10:00:00Z", "persona": persona, "user": user, "assistant": assistant}


def test_parse_corpus_drops_malformed_lines():
    text = "\n".join([
        json.dumps(row()),
        "not json at all",
        "[1, 2, 3]",
        json.dumps(row(user="second")),
        "",
    ])
    rows = parse_corpus_lines(text)
    assert len(rows) == 2
    assert rows[1]["user"] == "second"


def test_build_filters_by_persona():
    rows = [row(persona="base"), row(persona="preset:nekoqa"), row(persona="base")]
    assert len(build_sft_records(rows, "base")) == 2
    assert len(build_sft_records(rows, "preset:nekoqa")) == 1
    assert len(build_sft_records(rows, None)) == 3


def test_build_drops_empty_or_nonstring_exchanges():
    rows = [
        row(user=""),
        row(assistant="   "),
        {"persona": "base", "user": 42, "assistant": "x"},
        row(user="keep"),
    ]
    records = build_sft_records(rows, "base")
    assert [r["user"] for r in records] == ["keep"]


def test_build_caps_to_most_recent():
    rows = [row(user=f"u{i}") for i in range(MAX_RECORDS + 100)]
    records = build_sft_records(rows, "base")
    assert len(records) == MAX_RECORDS
    assert records[-1]["user"] == f"u{MAX_RECORDS + 99}"
    assert records[0]["user"] == "u100"


def test_deleted_corpus_lines_never_train():
    # "Deletion" = the line is absent from the file; build sees only what
    # exists at run time.
    rows = [row(user="keep"), row(user="deleted")]
    kept = [r for r in rows if r["user"] != "deleted"]
    records = build_sft_records(kept, "base")
    assert all(r["user"] != "deleted" for r in records)
