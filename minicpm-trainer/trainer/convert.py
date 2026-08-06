"""PEFT adapter dir → GGUF via llama.cpp's convert_lora_to_gguf.py.

The script (and the convert_hf_to_gguf.py + gguf-py it imports) come
from the repo's llama.cpp submodule, checked out by
minicpm-sidecar/scripts/clone-llama.sh at the pinned gitlink revision —
the same pin the bundled llama-server release matches.
"""

from __future__ import annotations

import os
import subprocess
import sys


def convert(peft_dir: str, llama_cpp_dir: str, base_model: str, outfile: str,
            base_spec_dir: str | None = None) -> str:
    script = os.path.join(llama_cpp_dir, "convert_lora_to_gguf.py")
    if not os.path.isfile(script):
        raise FileNotFoundError(
            f"convert_lora_to_gguf.py not found at {script} — run "
            "minicpm-sidecar/scripts/clone-llama.sh first",
        )
    # --base takes a local directory holding just config.json; --base-model-id
    # takes a hub id and re-downloads that config. Prefer the local spec the
    # training step wrote so a train run needs no network at all.
    if base_spec_dir and os.path.isfile(os.path.join(base_spec_dir, "config.json")):
        base_args = ["--base", base_spec_dir]
    else:
        base_args = ["--base-model-id", base_model]
    cmd = [
        sys.executable, script, peft_dir,
        *base_args,
        "--outfile", outfile,
        "--outtype", "f16",
    ]
    proc = subprocess.run(cmd, cwd=llama_cpp_dir, capture_output=True, text=True, timeout=1800)
    if proc.returncode != 0:
        raise RuntimeError(f"convert failed (rc={proc.returncode}): {proc.stderr[-2000:]}")
    if not os.path.isfile(outfile):
        raise RuntimeError("convert reported success but outfile is missing")
    return outfile
