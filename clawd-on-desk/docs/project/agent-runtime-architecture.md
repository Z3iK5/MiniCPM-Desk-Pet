# Agent Runtime Architecture

This document holds the deeper runtime and integration notes that were previously in the root `AGENTS.md`.

## Data Flow

```text
Claude Code state sync (command hook, non-blocking):
  Claude Code fires an event
    → hooks/clawd-hook.js (zero-dependency Node script; reads JSON from stdin for session_id + source_pid)
    → HTTP POST 127.0.0.1:23333/state { state, session_id, event, source_pid, cwd }
    → src/server.js routing → src/state.js state machine (multi-session tracking + priority + minimum display duration + sleep sequence)
    → IPC state-change event
    → src/renderer.js (<object> SVG preload + fade transition + eye tracking)

Copilot CLI state sync (command hook, non-blocking):
  Copilot fires an event
    → hooks/copilot-hook.js (camelCase event name → agents/copilot-cli.js mapping → HTTP POST)
    → same state machine as above

Cursor Agent state sync (command hook, stdin JSON, non-blocking):
  Cursor IDE fires an event
    → hooks/cursor-hook.js (hook_event_name → mapped to a PascalCase event + HTTP POST; stdout returns allow/continue to satisfy hooks like preToolUse)
    → same state machine as above (agent_id: cursor-agent)

Codex CLI state sync (official hooks primary + JSONL fallback):
  Codex fires SessionStart / UserPromptSubmit / PreToolUse / PostToolUse / Stop
    → hooks/codex-hook.js (stdin JSON; session_id is preferentially aligned with the rollout UUID in transcript_path)
    → HTTP POST 127.0.0.1:23333/state { state, session_id, event, turn_id, hook_source }
    → same state machine as above (agent_id: codex)
  Codex writes ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl
    → agents/codex-log-monitor.js (fallback: events hooks don't cover, hooks disabled/unavailable, backward compatibility)
    → the main.js wrapper applies event-level suppression for hook-active sessions to avoid duplicate states / duplicate bubbles

Gemini CLI state sync (hook-only, stdin JSON + stdout JSON):
  Gemini CLI fires SessionStart / BeforeAgent / BeforeTool / AfterTool / AfterAgent / SessionEnd and similar events
    → hooks/gemini-hook.js (hook_event_name or argv event name → agents/gemini-cli.js mapping)
    → HTTP POST 127.0.0.1:23333/state
    → same state machine as above (agent_id: gemini-cli)

Antigravity CLI (agy) state sync (hook-only, stdin JSON + stdout JSON):
  agy fires PreInvocation / PostToolUse / PostInvocation / Stop
    → hooks/antigravity-hook.js (camelCase payload + argv event name → agents/antigravity-cli.js mapping)
    → HTTP POST 127.0.0.1:23333/state (state)
    → same state machine as above (agent_id: antigravity-cli)
  Hooks are registered into the clawd hook group in ~/.gemini/config/hooks.json, for **state events only**. PreToolUse is **deliberately not registered**: permissions are left entirely to agy's own 5-option native menu (in agy 1.0.1 the LLM calls the built-in ask_permission tool itself, including "Persist to settings.json" for durable rules). Stop returns JSON on stdout allowing the stop.

Kiro CLI state sync (per-agent hook, stdin JSON):
  Kiro CLI fires an event
    → hooks/kiro-hook.js (camelCase event → agents/kiro-cli.js mapping → HTTP POST)
    → same state machine as above (agent_id: kiro-cli)
  Note: Kiro has no global hooks. hooks/kiro-install.js injects the hook into every
  custom agent config under ~/.kiro/agents/ and additionally maintains a "clawd" agent
  (inheriting kiro_default, re-synced from kiro_default at startup to avoid behavior
  drift). The built-in kiro_default has no editable JSON, so users must run
  `kiro-cli --agent clawd` or `/agent swap clawd` to enable hooks.

CodeBuddy state sync (Claude Code-compatible hook, command):
  CodeBuddy fires an event
    → hooks/codebuddy-hook.js (PascalCase event → agents/codebuddy.js mapping → HTTP POST)
    → same state machine as above (agent_id: codebuddy)
  Hooks are registered into ~/.codebuddy/settings.json in a format fully compatible with Claude Code.

Kimi Code CLI (Kimi-CLI) state sync (hook-only, config.toml):
  Kimi Code CLI (Kimi-CLI) fires an event
    → hooks/kimi-hook.js (hook event → agents/kimi-cli.js mapping → HTTP POST)
    → same state machine as above (agent_id: kimi-cli)
  Hooks are registered as [[hooks]] entries in ~/.kimi/config.toml; Clawd syncs these entries automatically at startup.

opencode state sync (in-process plugin, ~0ms latency):
  opencode fires an event (session.created / session.status / message.part.updated etc.)
    → hooks/opencode-plugin/index.mjs (Bun runtime; the plugin runs inside the opencode.exe process)
    → translateEvent mapping (opencode v2 event name → PascalCase Clawd event name)
    → event.properties.info.parentID on session.created is recorded as a child → parent mapping, and child state reports carry headless: true
    → fire-and-forget HTTP POST 127.0.0.1:23333/state
    → same state machine as above (agent_id: opencode)

Pi state sync (global extension, state-only):
  Pi fires session_start / before_agent_start / tool_call / tool_result / agent_end and similar events
    → ~/.pi/agent/extensions/clawd-on-desk/index.ts (Pi extension runtime)
    → hooks/pi-extension-core.js maps them to PascalCase Clawd event names
    → HTTP POST 127.0.0.1:23333/state
    → same state machine as above (agent_id: pi)

OpenClaw state sync (in-process plugin, state-only):
  OpenClaw fires session_start / model_call_started / before_tool_call / after_tool_call / model_call_ended and similar events
    → hooks/openclaw-plugin/index.js (plain ESM default object, recognized directly by the OpenClaw plugin loader)
    → mapped to PascalCase Clawd event names; the POST body only sends allowlisted fields
    → fire-and-forget HTTP POST 127.0.0.1:23333/state
    → same state machine as above (agent_id: openclaw)

Hermes Agent state sync (Python plugin, Hermes SDK):
  Hermes fires on_session_start / pre_llm_call / post_llm_call / pre_tool_call / post_tool_call / on_session_end / on_session_finalize / on_session_reset
    → hooks/hermes-plugin/__init__.py (the plugin runs inside the Hermes worker process)
    → mapped to a Clawd event + a synchronous HTTP POST to 127.0.0.1:23333/state
    → same state machine as above (agent_id: hermes)
  Terminal-focus metadata is resolved from the process tree asynchronously on a daemon thread at plugin registration; the first hook may arrive without source_pid.

opencode permission bubble (event hook + reverse bridge, non-blocking):
  opencode requests permission → the event hook receives permission.asked
    → the plugin POSTs /permission (with bridge_url + bridge_token) → Clawd immediately 200 ACKs (no held connection)
    → Clawd creates the bubble window → user picks Allow/Always/Deny
    → Clawd POSTs the plugin's reverse bridge → the bridge uses ctx.client._client.post() to call opencode's built-in Hono route /permission/:id/reply
    → opencode performs the corresponding action (once/always/reject)

Remote SSH state sync (reverse port forwarding):
  Claude Code / Codex CLI on a remote server
    → hooks POST through the SSH tunnel to the local 127.0.0.1:23333
    → same state machine as above (CLAWD_REMOTE=1 mode skips PID collection)

Permission decision flow (Claude Code HTTP hook, blocking):
  Claude Code PermissionRequest
    → HTTP POST 127.0.0.1:23333/permission { tool_name, tool_input, session_id, permission_suggestions }
    → main.js creates the bubble window (bubble.html) showing the permission card
    → user clicks Allow / Deny / a suggestion → HTTP response { behavior }
    → Claude Code performs the corresponding action
    → requests raised inside a sub-agent (Task) carry agent_id (instance uuid) / agent_type; server-agent-id.js
      normalizes them to claude-code and marks the subagent origin. When
      `agents["claude-code"].subagentPermissionsEnabled=false` (the #451 sub-switch), the connection is
      dropped so CC falls back to the terminal prompt (ExitPlanMode / AskUserQuestion are exempt)

Permission decision flow (Codex official PermissionRequest command hook, blocking):
  Codex PermissionRequest
    → hooks/codex-hook.js POSTs /permission { tool_name, tool_input, tool_input_description, session_id, turn_id }
    → default intercept mode: main.js creates a normal Allow / Deny bubble; once the user clicks, codex-hook.js writes the official JSON decision to stdout
    → explicit native mode: the server records a notification and immediately returns no-decision, letting Codex AutoReview / native approval continue
    → on DND / disabled / bubble hidden / Clawd unavailable, stdout is "{}" and Codex falls back to its native approval prompt
```

## Multi-Agent Registry

Each agent is defined as a config module exporting its event mapping, process names, and capability declarations (`capabilities` includes `httpHook` / `permissionApproval` / `sessionEnd` / `subagent`):

- `agents/claude-code.js` — Claude Code event mapping + capabilities (hooks, permission, terminal focus)
- `agents/codex.js` — Codex CLI official hook event mapping + JSONL fallback polling config
- `agents/copilot-cli.js` — Copilot CLI camelCase event mapping
- `agents/cursor-agent.js` — Cursor Agent (hooks.json) event mapping
- `agents/gemini-cli.js` — Gemini CLI hook event mapping
- `agents/antigravity-cli.js` — Antigravity CLI (agy) hook event mapping (state-only, no permission bubble)
- `agents/kimi-cli.js` — Kimi Code CLI (Kimi-CLI) hook event mapping + permission classification policy
- `agents/kiro-cli.js` — Kiro CLI event mapping (camelCase); no HTTP hook, no permissions, no subagents
- `agents/codebuddy.js` — CodeBuddy event mapping (PascalCase, Claude Code-compatible), supports permissions
- `agents/opencode.js` — opencode event mapping + capabilities (plugin, permission, terminal focus)
- `agents/pi.js` — Pi extension event mapping + capabilities (extension, state-only, does not take over permissions)
- `agents/openclaw.js` — OpenClaw plugin event mapping + capabilities (state-only; local terminal focus not yet supported)
- `agents/hermes.js` — Hermes Agent plugin event mapping + capabilities (session, SessionEnd, terminal focus; no permission/subagent)
- `agents/registry.js` — the agent registry: look up an agent config by ID or process name
- `agents/codex-log-monitor.js` — Codex JSONL fallback incremental poller (file watching + incremental reads + approval heuristic)
- `agents/gemini-log-monitor.js` — legacy Gemini session JSON poller; not started on the current hook-only path

At runtime, each agent's install intent / enabled state / permission-bubble switch is read by `src/agent-gate.js` from `prefs.agents[id].integrationInstalled` / `.enabled` / `.permissionsEnabled`. `enabled` still only means "should we process this agent's events": turning it off makes `state.js` / `server.js` stop processing events and clean up sessions / bubbles. `integrationInstalled` is what indicates whether the local hook/plugin/extension is maintained by Clawd. When a field is missing from the snapshot, the gate conservatively defaults to true for backward compatibility; a fresh install's schema explicitly marks Claude Code / Codex as installed and enabled and every other agent as uninstalled and disabled. Claude Code additionally has a `.subagentPermissionsEnabled` sub-switch (#451; only the default claude-code entry carries this flag) controlling whether PermissionRequests raised by Task sub-agents pop a bubble.

## Hook And Plugin Sync

The startup path only fills in missing integrations for agents with `integrationInstalled=true` and `enabled=true`:

- After starting, `server.js` asynchronously syncs the installed and enabled Claude / Codex / Gemini / Antigravity / Cursor / CodeBuddy / Kiro / Kimi / Qwen / Qoder hooks, the opencode / OpenClaw / Hermes plugins, and the Pi extension. The Hermes sync first runs a side-effect-free install probe and does not create `~/.hermes` when Hermes is not installed
- The Claude hook sync also scans `DEPRECATED_CORE_HOOKS` (currently `WorktreeCreate`) to clear stale clawd hook entries left by older versions. Only the entry whose command points at `clawd-hook.js` is removed; the user's own hooks for the same event are left alone

Install on the Settings → Agent page runs the corresponding sync and commits `integrationInstalled=true, enabled=true` together. Uninstall calls the marker-scoped uninstaller and commits `integrationInstalled=false, enabled=false` together. Re-enabling an uninstalled agent on its own only opens the event entry point and writes no local config. The manual install commands are mainly for debugging, reinstalling, or deploying to remote machines.

## Permission Bubble

- Claude Code / CodeBuddy PermissionRequests use the HTTP hook (blocking); other events use the command hook (non-blocking)
- Codex's PermissionRequest is an official command hook: the hook script suspends waiting on `/permission`, then writes the sanitized allow/deny JSON to stdout
- `POST /permission` receives `{ tool_name, tool_input, session_id, permission_suggestions }`; Codex additionally sends `turn_id`, `tool_input_description`, and `tool_input_fingerprint`
- Every permission request creates its own `BrowserWindow`; multiple bubbles stack upward from the bottom-right
- Bubbles report their real height back over IPC `bubble-height`, and the main process relayouts accordingly
- Allow / Deny / suggestion decisions are supported, as are the `addRules` / `setMode` suggestion types
- DND is only responsible for "don't pop a bubble" — it never decides permissions for the user: the opencode branch does a silent drop so the TUI's built-in permission prompt takes over; the Claude Code branch calls `res.destroy()` so CC falls back to its built-in chat/terminal confirmation; the Codex branch returns a no-decision `{}` so Codex's native approval takes over
- Codex JSONL approval notification bubbles are reserved for fallback sessions where the official hook is unavailable; the old passive notify for hook-active sessions is suppressed by the main.js wrapper
- Changes touching Claude Code permission payloads (`permission_suggestions`, `updatedPermissions`, elicitation input, etc.) must be verified at least once against a real Claude Code; hand-written `curl` requests have historically masked field-structure bugs

### Codex official hook notes

Actual payload boundaries sampled during the P0 spike (2026-04-26, Windows native Codex CLI):

- `session_id` matches the rollout UUID in the `transcript_path` filename; `codex-hook.js` still prefers extracting the UUID from `transcript_path` as a defensive measure.
- `permission_mode` was present in every sampled SessionStart / UserPromptSubmit / PreToolUse / PermissionRequest / PostToolUse / Stop, with the value `default`.
- `SessionStart.source` was sampled as `startup`; other events carry no `source`.
- `Stop.stop_hook_active` was sampled as `false`; when it is `true` the hook no-ops outright to avoid jitter around Codex's stop continuation boundary.
- Ordinary `PreToolUse` / `PostToolUse` `tool_input` is not guaranteed to have a `description`; Bash and `apply_patch` samples only had `command`.
- `PermissionRequest.tool_input.description` was present in real approval samples and is preferred for the bubble copy; when missing, the formatted `tool_input` is used instead.
- Codex PermissionRequest output must omit `updatedInput` / `updatedPermissions` / `interrupt` — writing `null` is not allowed; those fields fail closed today.

## Plugin Notes

opencode, OpenClaw, and Hermes are integrated as plugins; OpenClaw Phase 1 only reports state. The other agents are mostly hook scripts.

- The process-tree walk starts at `process.pid`, not `ppid`
- The `task` tool creates a brand-new session rather than emitting a subtask part; only sessions whose `session.created` explicitly carries `event.properties.info.parentID` are treated as children
- opencode child sessions are treated as background headless work owned by the root: they don't take part in HUD / focus / multi-session fanout, their `session.idle` degrades to `sleeping/SessionEnd`, and only the root session's `session.idle` maps to `attention/Stop`
- Because the `permission.ask` hook is never called on opencode 1.3.13, permissions must go through the event hook + reverse bridge
- POSTs issued inside the plugin must be fire-and-forget so they don't slow down the TUI
- After packaging, `app.asar/` must be rewritten to `app.asar.unpacked/`
- The Hermes plugin uses a synchronous POST to avoid losing events before a short-lived `hermes -z` process exits. When Clawd isn't running there's a short cooldown to avoid repeatedly scanning ports
- Hermes's `agent_pid` is currently the plugin worker process PID; `source_pid` comes from asynchronous process-tree resolution and is used for terminal focus
- Hermes config.yaml is user-owned YAML and is never edited line-by-line; installing only copies the managed plugin files and calls `hermes plugins enable clawd-on-desk`

## Pi Notes

- Pi uses the global extension directory `~/.pi/agent/extensions/clawd-on-desk`; the installer copies `pi-extension.ts` and the self-contained `pi-extension-core.js`
- The extension's runtime directory is outside the Clawd repo and cannot depend on `hooks/shared-process.js`; the process-tree and HTTP logic it needs stays inside the extension files
- State is only reported when `ctx.hasUI === true` or in interactive TTY mode, so print/RPC modes don't pollute the pet's state
- Pi is state-only: `tool_call` only reports the `PreToolUse` state — it does not wait on Clawd's `/permission`, does not pop a permission bubble, and does not call `ctx.ui.confirm()`
- If an older managed extension inside an already-running Pi process still sends requests to `/permission`, the server returns allow to preserve Pi's default YOLO behavior rather than turning the fallback into manual confirmation
- The `tool_call` handler must catch at the top level and return `undefined`; Pi's `emitToolCall()` does not catch extension exceptions, and an uncaught one can turn into a generic `Extension failed, blocking execution`
- `tool_result` is split into `PostToolUse` / `PostToolUseFailure` based on `isError`
- The Pi permission subgate is off by default: `prefs` defaults `agents.pi.permissionsEnabled` to `false`, and the v4 migration resets an old `true` back to `false`

## OpenClaw Notes

- Phase 1 supports state animations only; it does not hook into OpenClaw's `requireApproval` / permission bubble.
- Phase 1 explicitly targets local single-process usage like `openclaw tui --local`. Gateway / daemon / messaging deployments have no stable terminal-window anchor and will be designed later.
- The plugin directory is `hooks/openclaw-plugin/`, and the manifest must include `activation.onStartup` and an empty `configSchema` object.
- By default the installer only writes directly to an existing `~/.openclaw/openclaw.json` (or `OPENCLAW_CONFIG_PATH`) that parses with `JSON.parse`. If it finds JSON5/comments/$include it skips the startup sync; only a manual `npm run install:openclaw-plugin` goes through the OpenClaw CLI fallback.
- The startup sync never creates `~/.openclaw/openclaw.json` itself. If OpenClaw isn't installed or hasn't been initialized, it returns skip rather than pre-emptively writing an incomplete config.
- On Windows, OpenClaw usually appears as `node.exe ... openclaw.mjs`, so `agents/openclaw.js` declares no process names. OpenClaw's install scanner rejects plugins that use `child_process`, so the Phase 1 plugin does no process-tree walk and only sends `agent_pid` — terminal focus from the Sessions Dashboard is therefore unavailable for OpenClaw.
- After a successful `model_call_ended`, `Stop` is sent with a 1500ms debounce, cancelled by any new model/tool/compaction activity in the meantime. `failureKind=aborted|terminated` is also treated as a non-error `Stop`; only failures like timeout/connection send `StopFailure`.
- `session_end` only maps to `SessionEnd/sleeping` for `idle|daily|deleted|unknown`; `new|reset|compaction` must not put the pet to sleep.
- The OpenClaw POST body is an allowlist: `agent_id`, `session_id`, `state`, `event`, `cwd`, `agent_pid`, `tool_name`, `tool_use_id`, `hook_source`, `openclaw_*`, `error_present`, etc. Passing through `params` / `result` / `error` strings / `messages` is forbidden.

## Terminal Focus And Remote

- Hook scripts walk the process tree via `getStablePid()` to locate the terminal application's PID (Windows Terminal, VS Code, iTerm2, etc.)
- Do not use `process.ppid` as a lightweight substitute: in the Claude Code / hook process chain it is usually just a transient shell PID — unstable and not persistable
- `source_pid` rides along with state updates to `main.js`, where it is used for the Sessions menu focus action
- Clicking an entry in the right-click Sessions submenu makes `focusTerminalWindow()` focus the terminal via PowerShell (Windows) or `osascript` (macOS)
- Remote scenarios use `scripts/remote-deploy.sh` + SSH reverse port forwarding to send remote hook events back to the local Clawd

## Context Menu Owner Window

- `contextMenuOwner` must keep `parent: win`; without a parent, combining it with `closable: false` prevents `app.quit()` from finishing cleanly
- The quit path relies on `requestAppQuit()` setting `isQuitting = true` first so that `window-all-closed` actually reaches the quit branch; do not bypass these guards

## Updating

- Git mode (unpackaged, mostly running from source on macOS/Linux) runs `git fetch` and compares HEAD; if there's an update it runs `git pull` + `npm install` when needed, then `app.relaunch()`
- Windows NSIS packaged mode goes through `electron-updater`
- "Check for Updates" in the tray menu triggers it manually

## i18n

- Supports en / zh / ko
- Copy is centralized in `src/i18n.js`
- The language preference is persisted to `clawd-prefs.json` and fed into the controller via `hydrate()` at startup
