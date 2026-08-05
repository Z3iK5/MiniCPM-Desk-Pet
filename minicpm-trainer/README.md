# minicpm-trainer

Opt-in on-device LoRA trainer for the MiniCPM Desk Pet **evolving
persona**. Not bundled with the app — the Electron host installs it on
demand ("Install persona trainer" in the chat bubble's context menu),
which runs `uv sync` here (~2 GB with torch) and checks out the repo's
`llama.cpp` submodule for `convert_lora_to_gguf.py`.

## What it does

```
<userData>/minicpm-corpus.jsonl        (chat exchanges logged by the app)
        │ dataset.py    filter persona · last ≤2000 · assistant-only loss
        ▼
trainer/train.py                        PEFT LoRA r=8 α=16, 1 epoch, bf16, MPS
        │                               init from previous generation (continuity)
        ▼
trainer/convert.py                      llama.cpp convert_lora_to_gguf.py → candidate.gguf
        │
        ▼
trainer/evaluate.py                     eval gate on the LIVE gateway, pass^3:
        │                                 capability ≥22/24 (regression floor)
        │                                 persona    ≥8/10  (marker heuristics)
        ▼
{"stage":"done","ok":true,...}          Electron promotes candidate → adapter_gen_NNN.gguf
```

Fail-closed: any failure restores the previous adapter and deletes the
candidate. The worst outcome is "no update", never "broken persona".

## Run manually

```bash
cd minicpm-trainer && uv sync
uv run python -m trainer \
  --corpus "~/Library/Application Support/Clawd on Desk/minicpm-corpus.jsonl" \
  --persona base \
  --out-dir "~/Library/Application Support/Clawd on Desk/adapters/generations" \
  --llama-cpp ../llama.cpp \
  --restore-adapter ""            # what to re-load after eval; empty = base
# MINICPM_AUTH_TOKEN must match the running gateway's token.
```

## Tests

```bash
uv run pytest -q     # dataset shaping + eval scoring only; no torch needed
```

## Tuning

- `eval/persona.jsonl` markers default to the bundled neko persona's
  verbal tics — edit them to match whatever persona you're evolving.
- After the first successful run, pin the exact `transformers` version in
  `pyproject.toml` (`==`) — `trust_remote_code` drift is the #1 breakage.
