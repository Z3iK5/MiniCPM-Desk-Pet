"""Corpus JSONL → SFT records.

Pure functions (no torch import) so the dataset shaping that decides
what the persona learns from is unit-testable without the 2 GB runtime.
"""

from __future__ import annotations

import json

MAX_RECORDS = 2000
MAX_CHARS = 4000


def parse_corpus_lines(text: str) -> list[dict]:
    """Tolerant JSONL parse: malformed lines are dropped, not fatal."""
    rows = []
    for line in (text or "").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(row, dict):
            rows.append(row)
    return rows


def build_sft_records(rows: list[dict], persona: str | None, max_records: int = MAX_RECORDS) -> list[dict]:
    """Keep well-formed exchanges for `persona` (None = all), newest last,
    capped to the most recent `max_records`.

    Deleting lines from the corpus file removes them from every future
    run by construction — the "never train on deleted data" guarantee.
    """
    out = []
    for row in rows:
        user = row.get("user")
        assistant = row.get("assistant")
        if not isinstance(user, str) or not isinstance(assistant, str):
            continue
        if not user.strip() or not assistant.strip():
            continue
        if persona and row.get("persona") != persona:
            continue
        out.append({
            "user": user[:MAX_CHARS],
            "assistant": assistant[:MAX_CHARS],
        })
    return out[-max_records:]
