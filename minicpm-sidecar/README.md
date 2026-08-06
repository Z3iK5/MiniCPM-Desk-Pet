# minicpm-sidecar

The on-device inference sidecar for the MiniCPM desk pet. GGUF inference is provided by [llama.cpp](https://github.com/ggml-org/llama.cpp)'s `llama-server`, wrapped in a lightweight Python gateway (FastAPI) so the existing HTTP/SSE contract with Electron stays unchanged.

> This directory replaces the old `minicpm-pet-bridge/` and `minicpm-pet-bridge-uv/`. Those are marked deprecated and kept only for historical reference.

## Design

```
Electron (clawd-on-desk)
   │ HTTP/SSE :18765
   ▼
gateway (FastAPI, no torch)             ← this directory's gateway/
   │ HTTP :18766 OpenAI-compat (stream)
   ▼
llama-server (native C++)               ← from the official llama.cpp release
   │
   ▼
*.gguf  in <userData>/models/
```

Why split it in two:

- `llama-server` is already a mature upstream OpenAI-compatible server, but its protocol is OpenAI SSE (`event: data\n` style, `choices[].delta.content`), which is incompatible with the Electron UI's existing custom `event: start|delta|think|end|error` SSE.
- The gateway handles protocol translation, `<think>` block splitting, desk-pet state pushes, the `/api/update-apply` flow, model/adapter directory management, and the other endpoints the Electron side already depends on.

After packaging, both binaries live in `clawd-on-desk`'s `resources/sidecar-bin/`:

```
sidecar-bin/
  minicpm-sidecar(.exe)   ← the gateway, produced by PyInstaller
  llama-server(.exe)      ← from the official llama.cpp release
  <runtime libs ...>
```

Electron only spawns `minicpm-sidecar`; the gateway forks `llama-server` itself.

## Directory Layout

```
<repo-root>/
  llama.cpp/                  # git submodule (ggml-org/llama.cpp @ b9371, for source tracking / manual fallback)

minicpm-sidecar/
  gateway/                  # FastAPI gateway source
    __main__.py             # entry point: python -m gateway --model ... --port ...
    server.py               # FastAPI app + /api/* routes
    llama_client.py         # llama-server subprocess management + OpenAI streaming
    think_filter.py         # <think>...</think> block splitting (ported from the old bridge)
    clawd_state.py          # desk-pet state pushes (ported from the old bridge)
    updater.py              # GGUF model download/verification
    log_setup.py            # cross-platform log directory resolution
  scripts/
    fetch-llama-release.sh  # download the official llama.cpp release (mac/linux)
    fetch-llama-release.ps1 # download the official llama.cpp release (windows)
    build-llama.sh          # manual fallback: build llama-server locally with cmake (mac/linux)
    build-llama.ps1         # manual fallback: build llama-server locally with cmake (windows)
    build-gateway.sh        # PyInstaller single-file gateway build
    build-gateway.ps1       # Windows PyInstaller single-file gateway build
    build-all.sh            # one-shot: download the official llama-server + build the gateway
    run-dev.sh              # local development: start the gateway, which pulls up llama-server
  build/
    gateway.spec            # PyInstaller spec (for the gateway)
  pyproject.toml            # uv project — only fastapi/uvicorn/httpx/huggingface_hub
  .python-version
```

## Starting In Dev Mode

```bash
# 1) First time: download llama-server from the official llama.cpp release
./scripts/fetch-llama-release.sh

# 2) Install the gateway dependencies (small, a few tens of MB)
uv sync

# 3) Start the gateway (it launches llama-server automatically)
./scripts/run-dev.sh --model /path/to/minicpm5.gguf
```

Or just use `./go.sh` at the repo root (already updated for the new flow).

## Production Build

```bash
./scripts/build-all.sh
# Artifacts:
#   bin/<os>-<arch>/minicpm-sidecar(.exe)
#   bin/<os>-<arch>/llama-server(.exe)
# clawd-on-desk/package.json's extraResources then pulls them into the installer automatically
```

## Official llama.cpp Release

CI and the default local build no longer compile `llama.cpp`; they download the
`llama-server` binary from the official
[`ggml-org/llama.cpp` b9371 release](https://github.com/ggml-org/llama.cpp/releases/tag/b9371)
instead. MiniCPM5 tokenizer support has already landed upstream via
[PR #23384](https://github.com/ggml-org/llama.cpp/pull/23384).

`llama.cpp` remains a top-level git submodule pinned to the same release, for source
tracking and a manual local fallback in extreme cases; it is no longer part of the CI
packaging path.

When upgrading to a new official release:

1. Update the `LLAMA_CPP_RELEASE` default (in `fetch-llama-release.*`) and confirm the official release asset naming.
2. `cd llama.cpp && git fetch origin <tag> && git checkout <tag>`, then `git add llama.cpp` at the repo root.
3. Run `./scripts/build-all.sh` once.
4. Compare tokens and Chinese output against a golden prompt to confirm alignment with the old HF model.

## API

The gateway exposes these endpoints to Electron (fully compatible with the old bridge):

| Type | Status | Description |
|------|------|------|
| `GET /api/health` | ok | Wraps llama-server health + reports the backend |
| `POST /api/chat` (SSE) | ok | OpenAI stream → custom SSE + ThinkBlockFilter |
| `POST /api/warmup` | ok | A 1-token completion to warm up mmap/KV cache |
| `GET /api/models` | ok | Scans `<MODEL_ROOT>/**/*.gguf` |
| `POST /api/load-model` | ok | Restarts the llama-server subprocess pointed at a new gguf |
| `GET /api/devices`, `POST /api/set-device` | ok | Reports the metal/cuda/cpu backend |
| `GET /api/onboarding` | ok | model_present / stage_hint |
| `GET /api/update-check`, `POST /api/update-apply` | ok | Incremental GGUF download |
| `POST /api/state` | ok | Manual desk-pet state push |
| `GET /api/adapters` | ok | Scans `<MINICPM_ADAPTER_DIR>/**/*.gguf`, returns `{items, current, current_name, adapter_dir}` |
| `POST /api/load-adapter` | ok | Switches the globally active LoRA (`{path}`, `null` unloads); a new file triggers a llama-server subprocess restart |
| `POST /api/classify` | stub | Returns 501 in v1 |

See [`gateway/server.py`](gateway/server.py) for field-level details.

### LoRA Adapter Protocol

- The gateway does not preload LoRAs; only the currently active adapter is started with `llama-server --lora`.
- "Active" is a single in-memory value in the gateway, `current_adapter`, and every request explicitly selects the adapter scale via the `lora` field.
- On each `POST /api/chat`, the OpenAI request body's `lora: [...]` field is injected based on the currently active adapter plus the request's `disable_adapter` (PR #10994):

| `disable_adapter` | Active adapter | `lora` injected into llama-server |
|------|------|------|
| `false` (default) | none | `[]` (explicitly disables all adapters, uses base) |
| `false` | `lora_neko.gguf` | `[{"id": 0, "scale": 1.0}]` |
| `true` | any | `[]` (explicitly disables all adapters for this request; used by pet narration) |

This lets the main conversation and narration run concurrently without persona contamination from a global scale switch.

- When the user switches to a `.gguf` LoRA, the gateway restarts llama-server (~2–4s) and loads only that adapter; switching back to Base also restarts once, to release the LoRA's memory.
- The persistent adapter weight format must be GGUF. The conversion script and examples for PEFT safetensors are in [`adapters/README.md`](../adapters/README.md).

## The thinking Protocol With llama-server

MiniCPM5's chat template prefills `<think>\n` by default so the model reasons first.
This gateway passes the client's `thinking` flag through to llama-server via the
OpenAI request body's `chat_template_kwargs.enable_thinking` field:

| Client `thinking` | llama-server | gateway output |
|------|------|------|
| `true`  | Uses the `<think>` template; reasoning lands in `delta.reasoning_content` | `event: think` frames + `event: delta` frames |
| `false` | Skips the `<think>` template; every token lands in `delta.content` | `event: delta` frames only |

This is the semantic equivalent of the v0.7 PyTorch sidecar's `enable_thinking`, and the
old UI behavior is fully preserved. ThinkBlockFilter still sits on the `content` stream
path as a safety net, in case a future switch to a non-MiniCPM5 model leaks `<think>`
tags into content.

## Measured Performance (M4 Pro / 18 GB / Metal)

- Q4_K_M (657 MB) load-to-ready: ~4 seconds
- Inference speed: ~198 tok/s
- `/api/warmup` round trip: ~20 ms (prompt cache hit)
- `/api/load-model` hot swap (Q4_K_M → Q8_0): ~3 seconds, including shutting down the old server, starting the new one, and health polling
