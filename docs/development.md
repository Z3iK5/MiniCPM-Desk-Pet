# Developer Guide

> End users should just download the dmg installer (see [README.md](../README.md)) and follow the Onboarding wizard on first launch. This document is only for developers who need to change code, debug, or produce builds.

---

## Contents

- [Quick Start (dev mode)](#quick-start-dev-mode)
- [Repository Structure](#repository-structure)
- [Packaging: From Source To dmg](#packaging-from-source-to-dmg)
- [Onboarding Development Notes](#onboarding-development-notes)
- [Common Debugging Techniques](#common-debugging-techniques)

---

## Quick Start (dev mode)

```bash
git clone git@github.com:OpenBMB/MiniCPM-Desk-Pet.git
cd MiniCPM-Desk-Pet

# Bring in a model (~2 GB). Unlike production users, dev mode still uses <repo>/models/
mkdir -p models
ln -s /absolute/path/to/your/minicpm5-0.9b models/minicpm5-0.9b
# or cp -r

./go.sh                  # install dependencies automatically + start
```

`./go.sh doctor` checks the environment on its own; `./go.sh setup` installs dependencies without starting.

### Skipping Onboarding (developer privilege)

The first launch pops the Onboarding wizard. If you've already placed a model, you can click straight through (the environment check passes automatically, and the model-download step recognizes the local path and shows "already present").

To bypass the wizard for a particular launch (for example while debugging a settings tab):

```bash
# The Onboarding sentinel is written under userData
rm "$HOME/Library/Application Support/Clawd on Desk/minicpm-onboarding.json"

# Or the reverse: force it to show again
MINICPM_FORCE_ONBOARDING=1 ./go.sh start
```

---

## Repository Structure

```
MiniCPM-Desk-Pet/
├── clawd-on-desk/              ← Electron desk pet (vendored fork of clawd-on-desk@5b1f003)
│                                  + the MiniCPM integration layer: chat bubble / Onboarding / Settings
├── minicpm-sidecar/            ← llama.cpp inference service + a thin FastAPI gateway
├── adapters/                   ← LoRA adapters (.gguf + safetensors source)
├── skills/deploy-minicpm-pet/  ← Cursor Agent Skill (dev deployment guide)
├── docs/                       ← developer documentation
├── models/                     ← GGUF model files (gitignored)
├── go.sh                       ← developer convenience script
└── README.md                   ← user-facing (dmg install + onboarding)
```

> The two v0.7-era PyTorch sidecars (`minicpm-pet-bridge/` and `minicpm-pet-bridge-uv/`) and the PyInstaller `build/sidecar.spec` were deleted in v0.9. [`minicpm-sidecar/README.md`](../minicpm-sidecar/README.md) is the source of truth for the current sidecar structure and build process.

---

## Packaging: From Source To dmg

The dmg an end user receives contains:
- The Electron main program (clawd-on-desk)
- The PyInstaller-built sidecar binary (users don't need Python)
- LoRA adapters (adapters/)
- The sidecar source (as a spare / for debugging)

Model weights are **not** in the dmg — on first launch, Onboarding guides the user through downloading them into `<userData>/models/`.

### One-step build

```bash
./go.sh build
```

Which is equivalent to:

```bash
# 1. Download llama-server from the official llama.cpp release + build the gateway with PyInstaller
cd minicpm-sidecar && ./scripts/build-all.sh && cd ..

# 2. electron-builder produces the dmg
cd clawd-on-desk
npx electron-builder --mac --arm64 -c.mac.target=dmg
```

Artifact location: `clawd-on-desk/dist/*.dmg`.

### Repacking the dmg only (without re-running PyInstaller)

After changing Electron-side code / package.json, the sidecar binary doesn't need rebuilding:

```bash
cd clawd-on-desk && npm run build:mac:repack
```

### Current packaging limits (MVP)

- **mac arm64 only**; Intel / Windows / Linux are not supported yet
- If the dev machine's keychain holds an Apple Developer ID certificate, electron-builder signs the .app automatically (`codesign --display` on the artifact shows the Developer ID Authority); otherwise it stays unsigned
- Even when the .app is signed, **the dmg itself is unsigned and un-notarized**: Gatekeeper will still show "cannot verify the developer" on first launch
  - User workaround: right-click → Open → confirm; or run `xattr -cr /Applications/Clawd\ on\ Desk.app` in a terminal
- `electron-updater` auto-update is not wired up
- Hugging Face is the only model download source (a ModelScope mirror is still to be built)

### Notes for building on networks in mainland China

GitHub Release assets (the electron binary, the dmg-builder bundle) time out easily from mainland China. Two ways to speed it up:

**1. npm mirror** — install dependencies through the Taobao registry:

```bash
cd clawd-on-desk
npm install --no-audit --no-fund \
  --registry=https://registry.npmmirror.com \
  --electron_mirror=https://registry.npmmirror.com/-/binary/electron/
```

**2. A proxy** — electron-builder has no official mirror configuration for the GitHub Release asset `dmg-builder@1.2.0/dmgbuild-bundle-arm64-*.tar.gz`, so the whole build has to run behind a proxy:

```bash
# .zshrc defines a proxy function (http://127.0.0.1:10808)
proxy
cd clawd-on-desk && npx electron-builder --mac --arm64 -c.mac.target=dmg
```

Or inline:

```bash
cd clawd-on-desk && \
  https_proxy=http://127.0.0.1:10808 http_proxy=http://127.0.0.1:10808 \
  npx electron-builder --mac --arm64 -c.mac.target=dmg
```

If the proxy is also unreliable, download the dmg-builder bundle into the cache manually first:

```bash
CACHE="$HOME/Library/Caches/electron-builder/dmg-builder@1.2.0"
mkdir -p "$CACHE"
https_proxy=http://127.0.0.1:10808 curl -L --retry 5 -o "$CACHE/dmgbuild-bundle-arm64-75c8a6c.tar.gz" \
  "https://github.com/electron-userland/electron-builder-binaries/releases/download/dmg-builder@1.2.0/dmgbuild-bundle-arm64-75c8a6c.tar.gz"
```

Then run the build. Once electron-builder sees the target archive in the cache, it skips the download.

---

## Onboarding Development Notes

Onboarding is a 5-step state machine, with main-process and renderer code split as follows:

| File | Responsibility |
|------|------|
| [`clawd-on-desk/src/minicpm-onboarding.js`](../clawd-on-desk/src/minicpm-onboarding.js) | Main process: BrowserWindow management + IPC handlers + sentinel file read/write |
| [`clawd-on-desk/src/minicpm-onboarding.html`](../clawd-on-desk/src/minicpm-onboarding.html) | Static structure for the 5 panels |
| [`clawd-on-desk/src/minicpm-onboarding.css`](../clawd-on-desk/src/minicpm-onboarding.css) | Dark / light theme styles |
| [`clawd-on-desk/src/minicpm-onboarding-renderer.js`](../clawd-on-desk/src/minicpm-onboarding-renderer.js) | Renderer: step switching, progress bar, SSE consumption |
| [`clawd-on-desk/src/preload-minicpm-onboarding.js`](../clawd-on-desk/src/preload-minicpm-onboarding.js) | contextBridge → `window.onboarding` |

Main-process integration point: [the middle of `app.whenReady()` in `src/main.js`](../clawd-on-desk/src/main.js) — `_minicpmOnboarding.shouldShow()` decides whether to show the wizard first or go straight to the pet.

### Completion marker (sentinel)

Writing `{complete: true, version: 1, completedAt: <iso>, device: <picked>}` to `<userData>/minicpm-onboarding.json` marks it complete. Deleting that file forces the wizard to reappear (it can also be triggered from Settings → 🐾 MiniCPM → Advanced / Developer).

### Debugging a single step

```js
// Call directly from devtools in the onboarding window; no need to run the whole flow
await window.onboarding.listDevices()
await window.onboarding.checkDisk()
await window.onboarding.warmup()
```

---

## Common Debugging Techniques

### Watching live sidecar logs

```bash
# dev mode: Electron's stdout already forwards lines prefixed with [sidecar]
./go.sh start

# packaged mode: sidecar stderr goes into the Electron main-process log
tail -f "$HOME/Library/Application Support/Clawd on Desk/logs/"main.log
```

### curling the sidecar directly

```bash
curl -s http://127.0.0.1:18765/api/health | python3 -m json.tool
curl -s http://127.0.0.1:18765/api/devices | python3 -m json.tool
curl -s http://127.0.0.1:18765/api/onboarding | python3 -m json.tool
curl -X POST http://127.0.0.1:18765/api/set-device -H 'content-type: application/json' -d '{"device":"cpu"}'
```

### Port conflicts

```bash
lsof -ti:18765 | xargs -r kill -9   # sidecar
lsof -ti:23333 | xargs -r kill -9  # clawd HTTP server
```

### Completely resetting user data (careful — this loses models and chat history)

```bash
rm -rf "$HOME/Library/Application Support/Clawd on Desk/"
```
