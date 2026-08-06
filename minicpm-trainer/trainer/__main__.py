"""Evolving-persona training pipeline entry point.

Spawned by the Electron main process (fixed argv, no shell) when the pet
has been idle and enough new chat corpus has accumulated. Emits one JSON
object per line on stdout so the spawner can stream progress; the final
line always has {"stage": "done", "ok": bool, ...}.

Pipeline: dataset → train (PEFT/MPS) → convert (GGUF) → eval gate via
the running gateway. Fail-closed: on ANY failure the previous adapter is
restored and the candidate deleted — the worst outcome is "no update",
never "broken persona".
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys

from . import dataset as ds
from . import evaluate as ev


def emit(stage: str, **kw) -> None:
    print(json.dumps({"stage": stage, **kw}, ensure_ascii=False), flush=True)


def read_jsonl(path: str) -> list[dict]:
    # errors="replace": the corpus is an append-only file the app writes to
    # forever. A strict decode makes one bad byte anywhere in it fail every
    # future run, throwing away the per-line tolerance parse_corpus_lines
    # exists to provide.
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return ds.parse_corpus_lines(f.read())


def main() -> int:
    ap = argparse.ArgumentParser(prog="minicpm-trainer")
    ap.add_argument("--corpus", required=True)
    ap.add_argument("--persona", default=None, help="corpus persona key to train on (default: all)")
    ap.add_argument("--base-model", default="openbmb/MiniCPM5-1B",
                    help="HF repo id, local HF directory, or a local .gguf file "
                         "(the app passes the .gguf it already downloaded)")
    ap.add_argument("--out-dir", required=True, help="<adapterDir>/generations")
    ap.add_argument("--adapter-init", default=None, help="previous generation's PEFT dir")
    ap.add_argument("--fresh", action="store_true",
                    help="ignore --adapter-init and start a new persona lineage from the base model")
    ap.add_argument("--llama-cpp", required=True, help="path to the llama.cpp checkout")
    ap.add_argument("--gateway", default="http://127.0.0.1:18765")
    ap.add_argument("--restore-adapter", default=None,
                    help="adapter path to restore after eval (empty = base)")
    ap.add_argument("--min-records", type=int, default=50)
    args = ap.parse_args()

    token = os.environ.get("MINICPM_AUTH_TOKEN", "")
    eval_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "eval")
    os.makedirs(args.out_dir, exist_ok=True)
    peft_dir = os.path.join(args.out_dir, "peft_candidate")
    candidate = os.path.join(args.out_dir, "candidate.gguf")
    base_spec = os.path.join(args.out_dir, "base_spec")

    def cleanup_candidate():
        shutil.rmtree(peft_dir, ignore_errors=True)
        shutil.rmtree(base_spec, ignore_errors=True)
        try:
            os.remove(candidate)
        except OSError:
            pass

    try:
        # 1) dataset
        rows = read_jsonl(args.corpus)
        records = ds.build_sft_records(rows, args.persona)
        emit("dataset", records=len(records))
        if len(records) < args.min_records:
            emit("done", ok=False, reason=f"corpus too small ({len(records)} < {args.min_records})")
            return 0

        # 2) train
        from .train import run_training
        shutil.rmtree(peft_dir, ignore_errors=True)
        run_training(
            records, args.base_model, peft_dir,
            init_adapter=None if args.fresh else (args.adapter_init or None),
            base_spec_dir=base_spec,
            progress=lambda step, total, loss: emit("train", step=step, total=total, loss=round(loss, 4)),
        )
        emit("trained", peft_dir=peft_dir)

        # 3) convert
        from .convert import convert
        convert(peft_dir, args.llama_cpp, args.base_model, candidate, base_spec_dir=base_spec)
        emit("converted", candidate=candidate)

        # 4) eval gate (load candidate into the live gateway)
        cap_rows = read_jsonl(os.path.join(eval_dir, "capability.jsonl"))
        persona_rows = read_jsonl(os.path.join(eval_dir, "persona.jsonl"))
        ev.load_adapter(args.gateway, token, candidate)
        try:
            verdict = ev.run_gate(
                args.gateway, token, cap_rows, persona_rows,
                progress=lambda stage, i, n: emit(stage, done=i, total=n),
            )
        finally:
            # Always restore what was active before, pass or fail — the
            # spawner promotes the candidate explicitly on success.
            try:
                ev.load_adapter(args.gateway, token, args.restore_adapter or None)
            except Exception as restore_err:  # noqa: BLE001
                emit("warn", message=f"restore failed: {restore_err}")

        if not verdict["ok"]:
            cleanup_candidate()
            emit("done", ok=False, reason="eval gate failed", verdict=verdict)
            return 0

        emit("done", ok=True, candidate=candidate, peft_dir=peft_dir, verdict=verdict)
        return 0
    except Exception as err:  # noqa: BLE001 — one honest catch-all at the boundary
        cleanup_candidate()
        emit("done", ok=False, reason=str(err)[:2000])
        return 1


if __name__ == "__main__":
    sys.exit(main())
