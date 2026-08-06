# minicpm-trainer

On-device LoRA trainer for the MiniCPM Desk Pet **evolving persona**.

How it reaches a user's machine depends on which build they installed:

- **All-in-one release** (`0.12.5`+) — the Python runtime, torch/transformers/peft
  and llama.cpp's conversion scripts ship inside the app under
  `Resources/trainer-runtime/`. Nothing to install; only the `Auto-evolve`
  toggle stands between the user and a training run.
- **Standard release** — not bundled. "Install persona trainer" in the chat
  bubble's context menu runs `uv sync` here (~700 MB with torch) and checks out
  the repo's `llama.cpp` submodule for `convert_lora_to_gguf.py`.

## What it does

```
<userData>/minicpm-corpus.jsonl        (chat exchanges logged by the app)
        │ dataset.py    filter persona · last ≤2000 · assistant-only loss
        ▼
trainer/train.py                        PEFT LoRA r=8 α=16, 1 epoch, bf16, MPS
        │                               init from previous generation (continuity)
        │                               writes base_spec/ (config.json + tokenizer)
        ▼
trainer/convert.py                      convert_lora_to_gguf.py --base base_spec/
        │                                                       → candidate.gguf
        ▼
trainer/evaluate.py                     eval gate on the LIVE gateway, pass^3:
        │                                 capability ≥11/12 (regression floor)
        │                                 persona    ≥8/10  (marker heuristics)
        ▼
{"stage":"done","ok":true,...}          Electron promotes candidate → adapter_gen_NNN.gguf
```

Fail-closed: any failure restores the previous adapter and deletes the
candidate. The worst outcome is "no update", never "broken persona".

## Which weights it trains on

`--base-model` takes any of three forms:

| Form | Example | Network? |
|---|---|---|
| local `.gguf` | `~/…/models/MiniCPM5-1B-Q8_0.gguf` | none |
| local HF directory | `/models/MiniCPM5-1B` | none |
| HF repo id | `openbmb/MiniCPM5-1B` | downloads ~2.2 GB |

The app passes the `.gguf` it already downloaded to chat with, so a training
run needs no second copy of the weights and no network at all. transformers
dequantizes the GGUF on load — that works because MiniCPM5 is plain
`LlamaForCausalLM`; a GGUF whose architecture is absent from transformers'
`GGUF_CONFIG_MAPPING` fails there with an explicit message.

Training writes `base_spec/` (the base `config.json` plus tokenizer) next to
the adapter, and the convert step passes it as `--base`. Without it,
`convert_lora_to_gguf.py` re-fetches that config from the hub.

Pass `--fresh` to ignore `--adapter-init` and start a new persona lineage from
the base model instead of continuing the previous generation.

## Run manually

```bash
cd minicpm-trainer && uv sync
uv run python -m trainer \
  --corpus "~/Library/Application Support/Clawd on Desk/minicpm-corpus.jsonl" \
  --persona base \
  --base-model "~/Library/Application Support/Clawd on Desk/models/MiniCPM5-1B-Q8_0.gguf" \
  --out-dir "~/Library/Application Support/Clawd on Desk/adapters/generations" \
  --llama-cpp ../llama.cpp \
  --restore-adapter ""            # what to re-load after eval; empty = base
# MINICPM_AUTH_TOKEN must match the running gateway's token.
```

## Building the bundled runtime

```bash
scripts/build-runtime-bundle.sh    # → runtime/<os>-<arch>/{python,lib,llama-cpp}
```

Produces a relocatable python-build-standalone interpreter plus a flat
`--target` dependency tree — no venv, so the app bundle works wherever the
user drags it. electron-builder copies `runtime/` in as `trainer-runtime/`.
It is gitignored; a standard build ships the directory empty.

## Tests

```bash
uv run pytest -q     # dataset shaping, base resolution, eval scoring; no torch needed
```

## Tuning

- `eval/persona.jsonl` markers default to the bundled neko persona's
  verbal tics — edit them to match whatever persona you're evolving.
- After the first successful run, pin the exact `transformers` version in
  `pyproject.toml` (`==`) — `trust_remote_code` drift is the #1 breakage.
