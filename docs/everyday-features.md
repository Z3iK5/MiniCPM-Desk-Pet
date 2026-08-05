# Everyday Features & the Evolving Persona — User Guide

New in **v0.12.0**: your desk pet learned four things — reminders, a
persistent memory, a daily coding recap, and a personality that evolves
from your conversations (optionally all the way down to its LoRA
weights, trained on your own Mac).

Everything runs 100% on-device. Nothing ever leaves your machine.

---

## 1. Reminders & timers ⏰

Just tell the pet, in the chat bubble (click the pet to open it):

| You say | What happens |
|---|---|
| `remind me in 20 min to stretch` | ⏰ fires in 20 minutes |
| `in 2 hours remind me to check the oven` | same, other word order |
| `remind me at 3pm to ship` | clock times work too (past times roll to tomorrow) |
| `20分钟后提醒我喝水` / `提醒我20分钟后喝水` | 中文 works |
| `20분 후에 스트레칭 알려줘` · `20分後にストレッチを教えて` | 한국어 / 日本語 too |
| `show my reminders` | lists what's pending |
| `cancel reminders` | clears them all |

Fuzzy phrasings ("remind me in a bit to…", "半小时后叫我") also work —
the local model figures out the time.

**When a reminder fires** the pet plays its notification animation,
shows a ⏰ bubble, and sends a **native macOS notification** (so you see
it even in a fullscreen app).

- Reminders survive app restarts and Mac sleep.
- If one came due while the app was closed, it fires on next launch
  marked "(missed)" — unless it's more than 6 hours stale, then it's
  quietly dropped.
- Don't want OS notifications? Set `"reminder_os_notification": false`
  in `minicpm-prefs.json` (see [file locations](#file-locations)).

## 2. Persistent memory 🧠

The pet now remembers across restarts:

- **Chat history persists** — quit, relaunch, and your conversation is
  still there. History is kept **per persona**, so switching to 猫娘 and
  back doesn't lose either thread.
- **It learns facts about you** — after a chat winds down, the pet
  quietly distills durable facts ("prefers short answers", "building a
  desk pet app") into a memory file that's fed back into every chat.
- Your chats are also logged to a local **corpus file** — the training
  data for the evolving persona (feature 4).

Controls (right-click the chat bubble):

- **记忆 (跨会话记住对话和你)** — master toggle for memory (on by
  default). Turning it off stops fact-learning and corpus logging;
  history still persists.
- **清空对话历史** — wipes the current persona's saved thread.
- **重置人格档案 (persona.md)** — resets the pet's personality profile
  to the factory template.

Everything is a plain text file you can read and edit — see
[file locations](#file-locations). Deleting lines from the corpus file
permanently removes them from all future training.

## 3. Daily coding recap 📊

The pet already watches your coding agents (Claude Code, Codex, Cursor,
…). Now it can tell you about your day:

- Type **`recap`** (or 「今天干了什么」) in the chat any time:

  > Today: 6 sessions · 2 agents · 5 done / 1 failed · ~3h12m active

  Parallel sessions don't double-count — "active" is real wall-clock
  coverage.

- **Optional** (off by default): right-click the bubble → check
  **每日回顾 + 久坐提醒 (空闲时)** to also get:
  - an automatic evening recap (after 18:00, only on days with 3+
    sessions), and
  - a gentle "you've been at it ~3h — stretch?" nudge. It only ever
    appears while the pet is idle (never mid-session), and each nudge
    doubles the wait before the next one.

## 4. The evolving persona ✨

Your pet's personality now grows in two layers:

### Layer A — always on (with memory enabled)

`persona.md` is the pet's personality profile. The top block (its core
identity) never changes; below the `<!-- learned -->` marker the pet
periodically rewrites a few lines based on what you respond well to.
Consolidation runs at most once a day and only after real conversations
(5+ exchanges). Every line is strictly validated before it's saved — a
confused model can never corrupt the profile.

Edit `persona.md` yourself any time; your identity block is yours.
(Make it a Tachikoma. We know you want to.)

### Layer B — the self-building LoRA (opt-in, Apple Silicon)

This actually **fine-tunes the model's weights on your own chats**, on
your Mac, and hot-swaps the result in — with a safety gate so a bad
train can never make your pet worse.

**Install (one time, ~2 GB):**

1. Prereqs: [`uv`](https://docs.astral.sh/uv/) installed, this repo
   cloned (dev install), and the pet running.
2. Right-click the chat bubble → **人格进化 (自动 LoRA)** →
   **安装人格训练器 (~2GB)**. This creates a Python venv with PyTorch in
   `minicpm-trainer/` and checks out the `llama.cpp` submodule. The
   first training run also downloads the HF base model
   (`openbmb/MiniCPM5-1B`, ~2 GB, cached).

**Enable:** same submenu → check **自动进化 (空闲时训练)**.

**What happens next (all automatic):**

1. When you've chatted enough (≥200 new exchanges) and the pet has been
   idle ≥24h since the last attempt, training starts in the background.
   It's killed instantly if you start a coding session.
2. Pipeline: your corpus → LoRA fine-tune (minutes for a 1B model on
   M-series, each generation continues from the last) → GGUF convert →
   **eval gate** on the live model:
   - capability check: 24 regression prompts, must pass ≥22 (×3 trials
     each) — "did the fine-tune make it dumber?"
   - persona check: 10 prompts, must show persona voice in ≥8 (×3
     trials) — "did it actually learn the personality?"
3. **Pass** → saved as `adapter_gen_NNN.gguf`, loaded, and the pet
   announces "✨ 人格进化完成（第 N 代）". **Fail** → the candidate is
   deleted, your previous persona stays, retry backs off 48h. The worst
   possible outcome is *no change*.

**Controls:** the same submenu has **立即训练一次** (train right now, for
the impatient) and **回退人格** (one-click revert to the previous
generation — the last 2 are always kept).

**Tuning:**
- `minicpm-trainer/eval/persona.jsonl` — the persona "voice markers" the
  gate checks for. Defaults match the bundled 猫娘 persona; edit them to
  match whatever personality you're growing.
- After your first successful train, pin the exact `transformers`
  version in `minicpm-trainer/pyproject.toml` (change `>=` to `==`) so
  future updates can't break the pipeline.

## File locations

Everything lives in the app data dir —
**macOS:** `~/Library/Application Support/Clawd on Desk/` (packaged) or
the repo dirs in dev mode:

| File | What it is |
|---|---|
| `minicpm-chat-history.json` | per-persona chat history |
| `minicpm-corpus.jsonl` | training corpus (delete lines = never trained on) |
| `persona.md` | personality profile (identity + learned section) |
| `memory.md` | learned facts, `- [pref/fact/project/likes] …` lines |
| `minicpm-reminders.json` | pending reminders |
| `minicpm-daily-stats.jsonl` | 7-day rolling coding-session log |
| `minicpm-prefs.json` | all the toggles |
| `adapters/generations/` | evolved LoRA generations (`adapter_gen_NNN.gguf`) |

## Troubleshooting

- **Reminder didn't fire after sleep** — it fires on wake; if the Mac
  was asleep past the due time you'll get it immediately on wake.
- **No OS notification** — check System Settings → Notifications for
  the app, and `reminder_os_notification` in `minicpm-prefs.json`.
- **Recap says "No coding sessions today"** — stats only accumulate
  while the pet is running; check your agents are enabled in Settings.
- **Trainer install fails** — you need `uv` on PATH and a dev (repo)
  install; check `Settings → 打开日志目录` → look for `[trainer-install]`
  lines in the logs.
- **Training keeps failing the eval gate** — that's the gate doing its
  job (your corpus may still be too small/off-voice). Keep chatting; it
  retries after 48h. Logs show the exact verdict (`[trainer]` lines).
- **Persona went weird** — right-click → 回退人格 (previous generation),
  or 重置人格档案 for the prompt layer.

## Running the tests

```bash
cd clawd-on-desk && npm test                      # Electron host
cd minicpm-sidecar && .venv/bin/python -m pytest  # gateway (unchanged)
cd minicpm-trainer && uv run pytest -q            # trainer (no torch needed)
```
