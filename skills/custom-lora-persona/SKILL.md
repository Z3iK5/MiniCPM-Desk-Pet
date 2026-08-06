---
name: custom-lora-persona
description: >-
  Help the user build a custom persona / skin for the MiniCPM-Desk-Pet: fine-tune a LoRA,
  convert it to GGUF, then upload and switch to it in the app. Covers the full
  "train → convert to GGUF → upload → enable" chain.
  Use when the user wants a custom desktop-pet persona, asks to
  "make my own pet persona / character", "train / upload a custom LoRA",
  "use my LoRA on the desk pet", "convert LoRA to GGUF for the pet",
  or hits errors uploading a .gguf adapter in Settings.
---

# Building A Custom LoRA Persona For The Desk Pet

MiniCPM-Desk-Pet lets you upload your own **LoRA adapter** to give the pet a different speaking style / persona (the built-in 猫娘 "catgirl" persona was made this way). This skill ties the whole chain together:

```
  Fine-tune a LoRA        Convert to GGUF            In the app
  (any framework)  ──►  (llama.cpp conversion)  ──►  upload + enable
  PEFT adapter          adapter.gguf                Settings → MiniCPM
```

> **Key thing to understand**: the app's backend is `llama-server`, which only accepts
> **LoRA adapters in GGUF format** (loaded via `--lora`).
> Most fine-tuning frameworks emit PEFT format (`adapter_model.safetensors`), which
> **cannot be uploaded directly** — a `safetensors → GGUF` conversion must happen in between.
> This is where people get stuck most often.

## Prerequisite: You Must Train Against MiniCPM5-1B

The pet runs MiniCPM5-1B (GGUF). Your LoRA **must be trained on the same base model**, or applying the adapter produces gibberish.

- Base model: `openbmb/MiniCPM5-1B` (the fp16 HF version, used for training).
- Training data: messages-format JSONL, e.g.
  `[{"messages":[{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}]`.

## Full Steps

### 1. Train a LoRA (in the OpenBMB/MiniCPM repo)

The training-related skills all live under `skills/` in the upstream [`OpenBMB/MiniCPM`](https://github.com/OpenBMB/MiniCPM) repo — **not in this repo**. Pick one based on your hardware:

| Your situation | Which skill |
| --- | --- |
| First fine-tune, want the easiest path | `minicpm5-finetune-llamafactory` |
| A single consumer GPU / tight VRAM (≤24GB) | `minicpm5-finetune-unsloth` (`load_in_4bit=True` for QLoRA) |
| Undecided / want to see all the options | `minicpm5-finetune` (routing overview) |

The output is a directory containing `adapter_config.json` + `adapter_model.safetensors`.

### 2. Convert to a GGUF adapter (this is the format the pet accepts)

Also upstream, there's a dedicated skill for this: **`minicpm5-finetune-gguf-lora`**. The core command:

```bash
# From inside the llama.cpp repo directory
python convert_lora_to_gguf.py /path/to/your/adapter-directory \
    --base openbmb/MiniCPM5-1B \
    --outtype f16 \
    --outfile ~/my-pet-persona.gguf
```

> 🔑 **The biggest trap**: the `base_model_name_or_path` recorded in `adapter_config.json` is
> usually an **absolute path on the training machine**, which doesn't exist on yours.
> So you **must pass `--base openbmb/MiniCPM5-1B` explicitly** (or
> `--base-model-id openbmb/MiniCPM5-1B`) to override it. `--base` only needs the base model's
> config, not its full weights.

The resulting `.gguf` is small (an r=16 adapter is a few tens of MB) — that's the file you upload.

> The bundled 猫娘 adapter under this repo's `adapters/` has an `adapter_model.f16.gguf` next to it
> that was produced from `adapter_model.safetensors` exactly this way — use it as a reference.

### 3. Upload it in the app

1. Open **Settings → 🐾 MiniCPM** and find the "Adapters (LoRA)" section.
2. Click **Upload** and select your `.gguf` file. The app copies it into `<userData>/adapters/uploads/` and registers it.
3. Fill in a **display name** and **aliases** (comma-separated). Aliases are used for voice / chat switching — for example, set the alias "little fox" and you can later tell the pet "switch to little fox".
4. **Select** it in the adapter list to enable it — the sidecar restarts `llama-server` with your `--lora`.

The app's validation (uploads that fail it are rejected):

- **A single `.gguf` file only** (the one from step 2 — not a `.safetensors`, and not a merged full model).
- The adapter runs on top of the app's bundled MiniCPM5-1B GGUF base, so it **must be trained against MiniCPM5-1B**.

### 4. Verify

After switching to your adapter, chat with the pet a bit and see whether the persona / tone changed.

- **It changed** → success.
- **Identical to before** → the adapter isn't really active: most likely `--base` didn't match in step 2 (base mismatch), or you uploaded the wrong file.
- To confirm the GGUF is a valid LoRA: `python -c "import gguf; r=gguf.GGUFReader('~/my-pet-persona.gguf'); print(len(r.tensors),'tensors')"` — the tensor count should be greater than 0.

## FAQ

### Upload says "must be a .gguf file"
You picked a `.safetensors` (the raw PEFT output). Go back to step 2 and convert it to GGUF first.

### Upload succeeded but the pet doesn't react / acts as if nothing is installed
- A LoRA only applies a **style bias**; when it's too weak the effect is subtle. Increase the training data / epochs, or raise `lora_alpha`.
- The built-in personas (like 猫娘) also come with a **system prompt** on top of the LoRA; custom uploads currently rely on the LoRA's own style. For a stronger persona, feed plenty of the target tone and catchphrases into the training data.

### Conversion reports `can't load base model config` / `FileNotFoundError`
That's the trap from step 2: the base path in `adapter_config.json` doesn't exist on your machine. Override it with `--base openbmb/MiniCPM5-1B`.

### I want to delete an uploaded adapter
Delete it from the same adapter list (you can only delete your own uploads; built-in presets can't be removed). If you delete the one currently in use, the app unloads it on the sidecar side first, then deletes the file.

### Where did my adapter go / where are the files
Uploads live in `<userData>/adapters/uploads/` (in dev mode, the repo's `adapters/`). The sidecar scans that directory for `*.gguf` at startup.

## What This Skill Doesn't Cover

- **How to train** (data preparation, hyperparameters, running the training) → the upstream `minicpm5-finetune*` family.
- **Every detail of the conversion command** → upstream `minicpm5-finetune-gguf-lora`.
- **Deploying the pet from source** → this repo's `deploy-minicpm-pet`.

This skill strings those together into a single user-facing path for "give the desk pet a persona".

## References

- Upstream training / conversion skills: the [`OpenBMB/MiniCPM`](https://github.com/OpenBMB/MiniCPM) repo's `skills/` (`minicpm5-finetune`, `minicpm5-finetune-gguf-lora`).
- In-app entry point: **Settings → 🐾 MiniCPM → Adapters (LoRA)**.
- The README's Persona Adapters section also gives a brief summary.
