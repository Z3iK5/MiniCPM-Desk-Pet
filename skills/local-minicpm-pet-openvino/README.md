# Local-MiniCPM-Pet-OpenVINO

One-click deployment of the MiniCPM desk pet environment, with an OpenVINO inference backend running entirely locally on Intel AIPC.

## What This Is

A skill for Intel AIPC developers that quickly stands up the complete MiniCPM desk pet environment:

- **Frontend**: MiniCPM Desk Pet (the Electron desk pet app, started from source with `npm start`)
- **Backend**: an OpenVINO inference service (a FastAPI HTTP service replacing the default llama-server)
- **Model**: MiniCPM5-1B INT8 quantized (downloaded automatically from ModelScope)

The entire inference pipeline runs on local Intel hardware with no cloud service. Once deployed, users chat directly through the desk pet UI.

## Directory Structure

```
local-minicpm-pet-openvino/
├── README.md                 ← this file
└── src/
    ├── SKILL.md              ← skill metadata + agent execution guide
    ├── info.json             ← runtime config (venv name, Python version, memory requirement, model location)
    ├── meta.json             ← app-store listing info (name, description, use-case tags)
    ├── requirements.txt      ← Python dependency list (openvino-genai, fastapi, uvicorn, …)
    └── scripts/
        ├── run.ps1           ← deployment entry point: environment check → dependency install → start inference service → start the pet
        └── server.py         ← OpenVINO inference HTTP service (FastAPI, port 18765)
```

## How It Works

```
┌────────────────┐   HTTP :18765   ┌─────────────────────┐   OpenVINO   ┌────────────┐
│  Pet frontend  │ ──────────────→ │ server.py (FastAPI) │ ──────────→ │  MiniCPM5  │
│  (Electron)    │ ←────────────── │ (long-running)      │ ←────────── │ INT8 model │
└────────────────┘                 └─────────────────────┘             └────────────┘
```

1. `run.ps1` is the deployment entry point, performing in order: hardware detection → environment configuration → dependency install → service startup → frontend startup
2. `server.py` stays resident as an HTTP inference service, exposing the OpenAI-compatible `/v1/chat/completions` API
3. The pet frontend talks to the inference service over HTTP, and the user chats directly in the pet UI

## Usage

This skill is used through an AI assistant (agent): the user only ever has a natural-language conversation and never has to type commands manually.

### Step 1: Install the skill

Put the whole `local-minicpm-pet-openvino` directory into your AI assistant's skills install directory, or find and install it through the marketplace.

### Step 2: Talk to the assistant

Once installed, just tell the assistant what you want, for example:

- "Deploy the MiniCPM desk pet for me"
- "Set up a local AI desk pet environment"
- "Run an OpenVINO desk pet on this Intel machine"

Once the assistant recognizes the intent, it invokes this skill and starts deploying.

### Step 3: Wait for deployment, then use it

The assistant handles all of the following automatically (no manual intervention needed):

1. Determines your network environment (mainland China automatically uses mirrors)
2. Detects the Intel AIPC hardware
3. Installs the Python / npm dependencies
4. Downloads the AI model (~1.5GB, first run only)
5. Starts the OpenVINO inference service
6. Launches the desk pet frontend window

Once deployment finishes, the pet window appears on your desktop and you can chat with it directly.

### Day-to-day management

After deployment you can also tell the assistant at any time:

- "Stop the pet" / "Shut down the pet environment" → the assistant stops the inference service and the frontend
- "Is the pet still running?" / "Check the pet's status" → the assistant checks and reports the runtime status
- "Restart the pet" → the assistant deploys again (idempotent: it skips completed steps and starts in seconds)

## Requirements

- Windows 10/11 + Intel AIPC hardware (LNL/ARL/PTL/WCL)
- Python 3.11+
- Node.js 18+ / npm
- git

## API Endpoints (available after deployment)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | GET | Health check (returns the model load status) |
| `/v1/chat/completions` | POST | OpenAI-compatible chat inference |
| `/api/shutdown` | POST | Gracefully shut down the inference service |

---

## Developer / Troubleshooting Reference

> The following is only for developers debugging or diagnosing problems by hand; end users don't need it.

Invoking the deployment script manually:

```powershell
# Deploy and start (mainland China environment)
scripts\run.ps1 --china

# Deploy and start (overseas / direct-connection environment)
scripts\run.ps1

# Check the runtime status
scripts\run.ps1 --status

# Stop all services
scripts\run.ps1 --stop

# Print diagnostics (for troubleshooting)
scripts\run.ps1 --debug
```

Script parameters:

| Parameter | Description |
| --- | --- |
| `--china` | Pin mainland China mirrors (GitCode / Tsinghua pip / Taobao npm / npmmirror Electron) |
| `--status` | Show the runtime status of the inference service and the pet frontend |
| `--stop` | Stop the inference service + close the pet frontend |
| `--debug` | Print detailed diagnostics (see below) |

What `--debug` prints:

| Category | Information |
| --- | --- |
| System | Windows version, CPU architecture |
| Python environment | Whether the venv exists, Python version, versions of openvino/fastapi and other packages |
| Model | Whether the model directory exists, file list and sizes |
| Inference service | The /api/health response, port 18765 usage (netstat) |
| Pet frontend | Electron-related process names and PIDs |
| Environment variables | MINICPM_BACKEND, PIP_INDEX_URL, ELECTRON_MIRROR, … |
| Recent logs | The last 20 lines of the newest log file |

Health check:

```powershell
curl http://127.0.0.1:18765/api/health
```

Log location: `%USERPROFILE%\.openvino\log\`
