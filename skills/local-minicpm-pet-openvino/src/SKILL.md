---
name: local-minicpm-pet-openvino
description: |
  Deploy the MiniCPM Desk Pet environment in one click, with an OpenVINO inference backend.
  This skill sets up a complete desk pet environment running locally on Intel AIPC, with no cloud service.
  Once deployed, the user interacts through the desk pet UI.
  Use this skill when the user wants to deploy/set up/run the MiniCPM desk pet with OpenVINO backend,
  or build a local AI pet experience environment on Intel hardware.
  Trigger on: deploy pet/setup environment/run desk pet/local inference/OpenVINO backend/pet environment/
  Intel/intel/AIPC/local/offline/MiniCPM/OpenVINO/desk pet.
  This is a DEPLOYMENT skill — it sets up the environment and launches the pet.
  After deployment, the user interacts with the pet directly through its UI (not via this script).
---

# Local-MiniCPM-Pet-OpenVINO Skill Guide

> This skill deploys a complete MiniCPM Desk Pet environment **in one click**.
> The backend uses the OpenVINO inference engine; the frontend is started from source with `npm start`.
> Once deployed, the user talks to the pet directly and does not need to invoke this script again.

---

## !! CRITICAL: Environment Dependencies !!

**All** of the following are required and must be verified before running:

| Dependency | Minimum version | Verification command | Purpose |
| --- | --- | --- | --- |
| Windows 10/11 | - | - | Operating system |
| Intel AIPC hardware | LNL/ARL/PTL/WCL | `bin\platform.exe --is-aipc` | Local inference acceleration |
| Python | 3.11 | `python --version` | OpenVINO inference service |
| Node.js | 18+ | `node --version` | Pet frontend |
| npm | - | `npm --version` | Installing pet dependencies |
| git | - | `git --version` | Fetching the pet source |

---

## !! CRITICAL: Mainland China Network Environment !!

**All network operations must use China-based mirrors**, or they will be extremely slow or unusable:

| Operation | China mirror | Notes |
| --- | --- | --- |
| git clone | GitCode mirror | `gitcode.com/OpenBMB/MiniCPM-Desk-Pet.git` |
| pip install | Tsinghua mirror | `mirrors.tuna.tsinghua.edu.cn` |
| npm install | Taobao mirror | `registry.npmmirror.com` |
| Electron download | npmmirror | `npmmirror.com/mirrors/electron/` |
| Model download | ModelScope | Direct connection from China by default |
| HuggingFace | hf-mirror | `hf-mirror.com` |

**The `--china` flag already applies all of the above; no manual configuration is needed.**

---

## !! CRITICAL: Out-Of-Sandbox Requirements !!

The following directories **must be persistent** (outside the sandbox), or every retry re-downloads ~2.4GB:

| Directory | Size | Contents |
| --- | --- | --- |
| `%USERPROFILE%\.openvino\venv\` | ~500MB | Python virtual environment |
| `%USERPROFILE%\.openvino\models\` | ~1.5GB | AI model files |
| `%LOCALAPPDATA%\electron\Cache\` | ~180MB | Electron binary cache |
| The pet source's `node_modules\` | ~200MB | npm dependencies |

---

## Strict Execution Flow (in order, no steps skipped)

### Step 0: Determine the user's network environment (the agent must do this before invoking)

**Before calling `scripts\run.ps1`, the agent must determine the user's network environment.**

Ways to determine it (any one is enough):
- The user explicitly says they're in mainland China
- The user's system language is Chinese (zh-CN)
- The user's timezone is UTC+8 and not Singapore/Hong Kong/Macau/Taiwan
- The network cannot reach GitHub / PyPI / npmjs.org directly

**Mainland China → add `--china`; otherwise leave it off.**

### Steps 1–8: performed automatically by run.ps1

**The agent must invoke the script as follows** (never double-click the ps1 file directly):
```powershell
# Mainland China environment (one command performs the whole deployment)
powershell -ExecutionPolicy Bypass -File "scripts\run.ps1" --china

# Overseas / direct-connection environment
powershell -ExecutionPolicy Bypass -File "scripts\run.ps1"

# Specify the inference device (optional: NPU, GPU, CPU; auto-detected by default)
powershell -ExecutionPolicy Bypass -File "scripts\run.ps1" --china --device NPU
```

Or use the `run.cmd` wrapper (which users can double-click):
```
scripts\run.cmd --china
```

The script performs these steps automatically:
1. Hardware detection (Intel AIPC)
2. Mirror configuration (pins China mirrors with `--china`)
3. Creates a Python virtual environment + installs the OpenVINO dependencies
4. Fetches the pet source (git clone)
5. Installs the pet's npm dependencies
6. Pre-writes the onboarding sentinel (skipping the wizard)
7. Starts the OpenVINO inference service (HTTP, port 18765)
8. Starts the pet frontend (npm start)

**Once deployment finishes, the user chats through the pet UI directly.**

### Step 9: Verify the deployment (the agent must do this)

**After the deployment script finishes, the agent must verify success — it may not simply report "done".**

Verification:

```powershell
scripts\run.ps1 --status
```

Criteria (parsing the script output):
- Output contains `Inference service: running` **and** `Pet frontend: running` → deployment succeeded, report to the user
- Output contains `Inference service: not running` → deployment failed, follow the troubleshooting guide below
- Output contains `Pet frontend: not running` → the frontend didn't start; run `scripts\run.ps1` again to retry

The script also prints a structured summary at the end of deployment, in this format:
```
[DEPLOY_RESULT]
server_status=ok|error|timeout
server_port=18765
pet_frontend=running|not_running
model_status=loaded|downloading|error
[/DEPLOY_RESULT]
```

The agent should parse this summary:
- `server_status=ok` + `pet_frontend=running` → deployment succeeded
- `server_status=error` → run `scripts\run.ps1 --debug` to collect diagnostics
- `model_status=downloading` → the model is still downloading; tell the user to wait

If `--debug` also fails to pinpoint the problem, show its output to the user to help diagnose.

---

## Post-Deployment Architecture

```
┌────────────────┐   HTTP :18765   ┌─────────────────────┐   OpenVINO   ┌────────────┐
│  Pet frontend  │ ──────────────→ │ server.py (FastAPI) │ ──────────→ │  MiniCPM5  │
│  (Electron)    │ ←────────────── │ (long-running)      │ ←────────── │ INT8 model │
└────────────────┘                 └─────────────────────┘             └────────────┘
```

- `server.py` provides `/v1/chat/completions` (OpenAI-compatible) and `/api/health`
- The pet frontend talks to the inference service over HTTP
- On first run the model downloads automatically from ModelScope (~1.5GB)

---

## Parameters

| Parameter | Description |
| --- | --- |
| `--china` | Pin mainland China mirrors; skip network probing |
| `--device NPU\|GPU\|CPU` | Specify the inference device (auto-detected by default, preferring GPU) |
| `--status` | Show the current runtime status (inference service + pet frontend) |
| `--stop` | Stop all services (inference service + pet frontend, including force-killing leftovers) |
| `--debug` | Print detailed diagnostics (Python environment, model files, ports, logs) |

**Notes:**
- The agent must invoke it via `powershell -ExecutionPolicy Bypass -File` (Windows does not allow executing .ps1 directly by default)
- `GIT_LFS_SKIP_SMUDGE=1` is set automatically during git clone to skip LFS large files (the model is downloaded separately from ModelScope by server.py)
- Processor detection: a non-Intel CPU blocks outright; a non-Core-Ultra CPU warns but continues

Lifecycle example:
```powershell
# Deploy and start
scripts\run.ps1 --china

# Check status
scripts\run.ps1 --status

# Done for now — stop all services
scripts\run.ps1 --stop

# Start again (idempotent, skips completed steps)
scripts\run.ps1 --china
```

---

## Exit Codes

| Exit Code | Meaning |
| --- | --- |
| 0 | Deployment succeeded, the pet is running |
| 1 | General error (unsupported hardware, missing environment, network failure) |

---

## Troubleshooting Guide (for the agent when it hits an error)

### Inference service not running (server_status=error or timeout)

1. Run `scripts\run.ps1 --debug` to view the diagnostics
2. Check the "Python environment" section: confirm openvino-genai is installed
3. Check "Port 18765 usage": if another process holds it, kill it and retry
4. Check "Recent logs": look for a Python traceback or ImportError
5. Common causes:
   - Incomplete Python dependency install → delete the venv and re-run the deployment
   - Port in use → `netstat -ano | findstr :18765` to find the PID, then kill it
   - OpenVINO doesn't support the current hardware → confirm it's an Intel AIPC (LNL/ARL/PTL/WCL)

### Pet frontend not running (pet_frontend=not_running)

1. Confirm Node.js 18+ and npm are installed: `node --version`
2. Confirm the `MINICPM_BACKEND=openvino` environment variable is set
3. Check that npm install finished successfully (is there a node_modules directory?)
4. Run `scripts\run.ps1` again (idempotent — it retries starting the frontend)
5. If the frontend is stuck on the onboarding wizard: `MINICPM_BACKEND` wasn't passed through correctly — check the environment variables

### Model download timeout (model_status=downloading)

1. This is not an error — the model is ~1.5GB and the first download takes time
2. Confirm the `--china` flag was used (a direct ModelScope connection is faster from China)
3. Use `scripts\run.ps1 --status` to see whether the inference service is still downloading
4. Once the download completes, the inference service loads the model automatically; nothing else is needed

### General troubleshooting steps

```powershell
# 1. View the full diagnostics
scripts\run.ps1 --debug

# 2. Stop all services
scripts\run.ps1 --stop

# 3. Redeploy (idempotent — completed steps are skipped)
scripts\run.ps1 --china

# 4. Verify
scripts\run.ps1 --status
```

Log location: `%USERPROFILE%\.openvino\log\`

---

## What This Skill Does Not Do

- It does not accept a conversation prompt parameter (chatting happens in the pet UI)
- It does not call any cloud service
- It does not support non-Intel platforms
- It does not download large files inside the sandbox
- It does not use a prebuilt .exe installer (it runs from source)
