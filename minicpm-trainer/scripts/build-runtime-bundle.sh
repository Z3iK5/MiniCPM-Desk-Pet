#!/usr/bin/env bash
# Build the relocatable Python runtime that the all-in-one release ships
# inside the app, so "Install persona trainer" has nothing left to install.
#
# Output:
#   ../runtime/<os>-<arch>/python/      uv-managed standalone CPython (relocatable)
#   ../runtime/<os>-<arch>/lib/         torch + transformers + peft + gguf
#   ../runtime/<os>-<arch>/llama-cpp/   convert_lora_to_gguf.py + what it imports
#
# The Electron host spawns runtime/<triple>/python/bin/python3 with
# PYTHONPATH=runtime/<triple>/lib. python-build-standalone interpreters
# derive sys.prefix from argv[0], so copying the tree anywhere works —
# no venv, no path rewriting, no post-install step on the user's machine.

set -euo pipefail

PY_VERSION="${TRAINER_PY_VERSION:-3.11}"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
REPO_ROOT="$(cd "$ROOT/.." && pwd)"
LLAMA_SRC="$REPO_ROOT/llama.cpp"

cyan()  { printf "\033[36m%s\033[0m\n" "$*"; }
red()   { printf "\033[31m%s\033[0m\n" "$*" >&2; }
green() { printf "\033[32m%s\033[0m\n" "$*"; }

# Triple names match electron-builder's `${os}-${arch}` expansion, the same
# convention minicpm-sidecar/scripts/build-gateway.sh uses.
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)  TARGET="mac-arm64" ;;
  Darwin-x86_64) TARGET="mac-x64" ;;
  Linux-x86_64)  TARGET="linux-x64" ;;
  Linux-aarch64) TARGET="linux-arm64" ;;
  *)
    red "Unsupported host: $(uname -s) $(uname -m). Build the Windows bundle inside WSL or on a Windows runner."
    exit 1
    ;;
esac

OUT="$ROOT/runtime/$TARGET"
cyan "==> Trainer runtime target: $TARGET -> $OUT"

if ! command -v uv >/dev/null 2>&1; then
  red "uv is not installed. Run: curl -LsSf https://astral.sh/uv/install.sh | sh"
  exit 1
fi

# ── 1. relocatable interpreter ────────────────────────────────────────────
cyan "==> Installing uv-managed CPython $PY_VERSION..."
uv python install "$PY_VERSION" >/dev/null

MANAGED="$(uv python find "$PY_VERSION" --managed-python)"
if [[ -z "$MANAGED" || ! -x "$MANAGED" ]]; then
  red "Could not locate a uv-managed CPython $PY_VERSION."
  exit 1
fi
# .../cpython-3.11.15-macos-aarch64-none/bin/python3.11 -> the distribution root.
# -P resolves the unversioned `cpython-3.11-<platform>` symlink uv also keeps,
# so we copy the real tree rather than a link that will not exist on the
# user's machine.
MANAGED_ROOT="$(cd -P "$(dirname "$MANAGED")/.." && pwd)"
cyan "==> Interpreter: $MANAGED_ROOT"

# Rename-then-delete rather than a straight `rm -rf`: on an iCloud-synced
# checkout the file provider stamps xattrs mid-walk and recursive delete
# fails with "Directory not empty". A rename always succeeds, and the
# leftover is best-effort — the build only needs $OUT to be empty.
if [[ -e "$OUT" ]]; then
  STALE="$OUT.stale.$$"
  mv "$OUT" "$STALE"
  rm -rf "$STALE" 2>/dev/null || cyan "    (left $STALE behind; delete it later)"
fi
mkdir -p "$OUT"
cp -R "$MANAGED_ROOT/" "$OUT/python/"

PYBIN="$OUT/python/bin/python$PY_VERSION"
[[ -x "$PYBIN" ]] || PYBIN="$OUT/python/bin/python3"
if ! "$PYBIN" -c "import sys; sys.exit(0)"; then
  red "The copied interpreter does not run — it is not relocatable."
  exit 1
fi

# ── 2. dependencies, as a flat --target tree ──────────────────────────────
# --target (not a venv) keeps the tree position-independent: nothing records
# an absolute path, so the app bundle can live anywhere the user drags it.
cyan "==> Installing trainer dependencies (this pulls ~700 MB)..."
uv pip install --python "$PYBIN" --target "$OUT/lib" -r "$ROOT/pyproject.toml"

# ── 3. llama.cpp conversion scripts ───────────────────────────────────────
# convert_lora_to_gguf.py imports convert_hf_to_gguf.py and the gguf-py
# package; nothing else from the checkout is needed at runtime.
if [[ ! -f "$LLAMA_SRC/convert_lora_to_gguf.py" ]]; then
  cyan "==> llama.cpp checkout missing, initializing the submodule..."
  "$REPO_ROOT/minicpm-sidecar/scripts/clone-llama.sh"
fi
cyan "==> Vendoring llama.cpp conversion scripts..."
mkdir -p "$OUT/llama-cpp"
cp "$LLAMA_SRC/convert_lora_to_gguf.py" "$OUT/llama-cpp/"
cp "$LLAMA_SRC/convert_hf_to_gguf.py" "$OUT/llama-cpp/"
cp "$LLAMA_SRC/convert_hf_to_gguf_update.py" "$OUT/llama-cpp/" 2>/dev/null || true
cp -R "$LLAMA_SRC/gguf-py" "$OUT/llama-cpp/gguf-py"

# ── 4. prune ──────────────────────────────────────────────────────────────
# torch/include is 61 MB of C++ headers, needed only to compile extensions —
# LoRA training never reaches them. If a future change needs torch.compile or
# cpp_extension, stop pruning it; inductor reads those headers at runtime.
# torch/bin looks equally droppable and is NOT: torch/__init__.py resolves
# torch_shm_manager there during import, so removing it breaks `import torch`.
cyan "==> Pruning build-only artifacts..."
rm -rf "$OUT/lib/torch/include"
find "$OUT" -name '__pycache__' -type d -prune -exec rm -rf {} + 2>/dev/null || true
find "$OUT" -name '*.pyc' -delete 2>/dev/null || true

# ── 5. verify ─────────────────────────────────────────────────────────────
cyan "==> Verifying the bundle..."
PYTHONPATH="$OUT/lib" "$PYBIN" - <<'PY'
import sys
import torch, transformers, peft, gguf  # noqa: F401
from transformers.integrations.ggml import GGUF_CONFIG_MAPPING
assert "llama" in GGUF_CONFIG_MAPPING, "transformers cannot dequantize llama GGUF"
print(f"    python      {sys.version.split()[0]}")
print(f"    torch       {torch.__version__} (mps={torch.backends.mps.is_available()})")
print(f"    transformers {transformers.__version__}")
print(f"    peft        {peft.__version__}")
PY

green "==> OK -> $OUT ($(du -sh "$OUT" | cut -f1))"
