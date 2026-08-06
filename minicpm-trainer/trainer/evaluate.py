"""Eval gate for a candidate persona adapter.

Two suites, two floors, pass^k trials (a 1B model is variance-prone, so
one lucky completion proves nothing):

  capability — 12 prompts with expected-answer hints; the candidate must
               keep >= CAP_FLOOR of them across ALL trials. Regression
               suite: this is the "did the fine-tune break the model" gate.
  persona    — ~10 prompts with persona-marker lists; >= PERSONA_FLOOR
               must show at least one marker in ALL trials.

The capability file previously held each of those 12 prompts twice and the
floor was 22/24 — identical coverage, double the gateway calls, and an
even-numbered score space. Deduplicated to 12 with a floor of 11.

ponytail: substring-hint + marker heuristics, no LLM judge; swap the
persona check for a rubric call if markers prove gameable.

Scoring helpers are pure (tested without a gateway); the driver talks to
the sidecar gateway over stdlib urllib — no extra HTTP dependency.
"""

from __future__ import annotations

import json
import re
import urllib.request

TRIALS = 3
CAP_FLOOR = 11   # of 12
PERSONA_FLOOR = 8  # of 10


def normalize(s: str) -> str:
    return re.sub(r"\s+", "", str(s or "")).lower()


def hint_pass(reply: str, hint: str) -> bool:
    """True if the reply contains any "/"-separated alternative of the hint.

    Hints were written as alternations ("no/不能") but matched as one literal
    substring, so those rows could never pass and the gate's ceiling sat below
    its own floor — every candidate was rejected regardless of quality.
    """
    n_reply = normalize(reply)
    alts = [normalize(a) for a in str(hint or "").split("/")]
    return any(a and a in n_reply for a in alts)


def markers_pass(reply: str, markers: list[str]) -> bool:
    r = str(reply or "")
    return any(m and m in r for m in (markers or []))


def suite_verdict(per_prompt_trials: list[list[bool]], floor: int) -> tuple[int, bool]:
    """pass^k: a prompt passes only if EVERY trial passed."""
    passed = sum(1 for trials in per_prompt_trials if trials and all(trials))
    return passed, passed >= floor


# ── gateway driver ─────────────────────────────────────────────────────

def _post(gateway: str, route: str, body: dict, token: str, timeout: float = 120.0) -> dict:
    req = urllib.request.Request(
        gateway.rstrip("/") + route,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "content-type": "application/json",
            "x-minicpm-token": token or "",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_adapter(gateway: str, token: str, path: str | None) -> dict:
    return _post(gateway, "/api/load-adapter", {"path": path}, token, timeout=180.0)


def chat(gateway: str, token: str, prompt: str, *, disable_adapter: bool = False) -> str:
    d = _post(gateway, "/api/chat", {
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "max_new_tokens": 160,
        "thinking": False,
        "temperature": 0.2,
        "top_p": 0.9,
        "repetition_penalty": 1.05,
        "silent": True,
        "disable_adapter": disable_adapter,
    }, token)
    return str(d.get("content") or "")


def run_gate(gateway: str, token: str, cap_rows: list[dict], persona_rows: list[dict],
             trials: int = TRIALS, progress=lambda *_: None) -> dict:
    """Assumes the CANDIDATE adapter is already the active one."""
    cap_trials: list[list[bool]] = []
    for i, row in enumerate(cap_rows):
        results = [hint_pass(chat(gateway, token, row["prompt"]), row["hint"]) for _ in range(trials)]
        cap_trials.append(results)
        progress("eval-capability", i + 1, len(cap_rows))
    cap_passed, cap_ok = suite_verdict(cap_trials, CAP_FLOOR)

    persona_trials: list[list[bool]] = []
    for i, row in enumerate(persona_rows):
        results = [markers_pass(chat(gateway, token, row["prompt"]), row.get("markers") or []) for _ in range(trials)]
        persona_trials.append(results)
        progress("eval-persona", i + 1, len(persona_rows))
    persona_passed, persona_ok = suite_verdict(persona_trials, PERSONA_FLOOR)

    return {
        "ok": cap_ok and persona_ok,
        "capability": {"passed": cap_passed, "total": len(cap_rows), "floor": CAP_FLOOR},
        "persona": {"passed": persona_passed, "total": len(persona_rows), "floor": PERSONA_FLOOR},
    }
