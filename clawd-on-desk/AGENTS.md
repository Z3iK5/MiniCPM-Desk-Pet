# AGENTS.md

This file is the entry point for coding agents working in this repository. Keep it short and operational. Deep background lives in `docs/project/`.

## Project Overview

Clawd is an Electron desk pet: it senses what AI coding agents are doing via hooks, log polling, plugins, and extensions, and plays pixel-art animations in response. Currently supported: Claude Code, Codex CLI, Copilot CLI, Gemini CLI, Antigravity CLI (agy), Cursor Agent, CodeBuddy, Kiro CLI, Kimi Code CLI (Kimi-CLI), Qwen Code, CodeWhale, opencode, Pi, OpenClaw, Hermes Agent, Qoder, Reasonix. It ships three built-in themes (Clawd / Calico / Cloudling) plus user themes, runs on Windows, macOS, and Linux, and the UI is available in en / zh / ko / ja.

## Common Commands

```bash
npm start
npm run build
npm run build:win:x64
npm run build:win:arm64
npm run build:win:all
npm run build:mac
npm run build:linux
npm run build:all
npm install
npm test
npm run create-theme

npm run install:claude-hooks
npm run uninstall:claude-hooks
npm run install:cursor-hooks
npm run install:gemini-hooks
npm run install:antigravity-hooks
npm run install:kiro-hooks
npm run install:kimi-hooks
npm run install:qwen-hooks
npm run install:codewhale-hooks
npm run uninstall:codewhale-hooks
npm run install:pi-extension
npm run uninstall:pi-extension
npm run install:openclaw-plugin
npm run uninstall:openclaw-plugin
npm run install:hermes-plugin
npm run uninstall:hermes-plugin
npm run install:qoder-hooks
npm run uninstall:qoder-hooks
npm run install:reasonix-hooks
npm run uninstall:reasonix-hooks
npm run install:codex-hooks
npm run uninstall:codex-hooks
npm run install:codex-debug-hooks
npm run uninstall:codex-debug-hooks
node hooks/codebuddy-install.js
node hooks/opencode-install.js

bash scripts/remote-deploy.sh user@host
bash test-demo.sh [seconds]
bash test-mini.sh [seconds]
bash test-macos.sh
bash test-oneshot-gate.sh [state] [seconds]
```

A fresh install marks only Claude Code and Codex as installed and enabled; every other agent starts uninstalled and disabled. On a normal launch, Clawd only auto-syncs Claude / Codex / Copilot / Gemini / Antigravity / Cursor / CodeBuddy / Kiro / Kimi / Qwen / CodeWhale / Qoder / Reasonix hooks, the opencode / OpenClaw / Hermes plugins, and the Pi extension for agents with `integrationInstalled=true` and `enabled=true`. Install on the Settings → Agent page installs and enables that integration; Uninstall removes the hook/plugin/extension Clawd manages and simultaneously marks that agent as uninstalled and disabled. Turning `enabled` off on its own only skips the startup sync and shuts off the event/permission entry points — it does not remove the user's existing hooks / plugins / extensions; re-enabling an uninstalled agent only opens the event entry point and does not write any local integration files. The manual install commands are mainly for debugging, reinstalling, or remote deployment.

Copilot CLI syncs through `<COPILOT_HOME or ~/.copilot>/hooks/hooks.json`. The marker-based incremental merge only takes over entries carrying the `copilot-hook.js` marker; the user's other entries and other `hooks/*.json` files are left untouched. When `disableAllHooks: true` is set at the top level of hooks.json or `settings.json`, doctor reports a warning (with no Fix button). See `docs/guides/copilot-setup.md` for details.

## Read These Docs

- `docs/project/project-introduction.md`: a 5-minute tour of the project's purpose, state mapping, and directory structure
- `docs/project/agent-runtime-architecture.md`: integration methods, data flow, multi-agent, permission bubble, opencode, terminal focus, auto-sync
- `docs/project/project-architecture.md`: fuller module boundaries and the startup/runtime layering
- `docs/project/theme-state-ui.md`: state machine, theme system, settings, mini mode, asset rules, platform limits, pending UI decisions
- `docs/project/release-process.md`: release checklist, release-note review, tag-triggered GitHub packaging and asset verification
- `docs/guides/copilot-setup.md`: Copilot CLI auto-sync notes, `COPILOT_HOME` compatibility, manual-config fallback templates
- `docs/guides/state-mapping.md`: the authoritative state → animation table
- `docs/guides/guide-theme-creation.md`: theme author's guide
- `docs/guides/setup-guide.md`: installation, remote SSH, per-agent integration
- `docs/guides/known-limitations.md`: user-facing known limitations
- `docs/guides/codex-wsl-clarification.md`: Codex / WSL path and Node notes

## Runtime Summary

- Main event path: hook / log monitor → `src/server.js` → `src/state.js` → IPC → `src/renderer.js`
- The desk pet uses a dual-window model: the render window only displays; the input window handles pointer events and dragging
- Main multi-session UI path: `src/state.js` produces a session snapshot → Dashboard / Session HUD. The HUD sits next to the pet and shows the current live session; the Dashboard handles details, aliases, and jumping to the terminal
- After starting, `src/server.js` asynchronously syncs missing hooks / plugins for agents that are installed and enabled. Codex official hooks are primary; JSONL polling is kept as a fallback
- `src/server.js` only watches `~/.claude/settings.json` when Claude Code is installed, enabled, and `manageClaudeHooksAutomatically` is on — and reinstalls the hook automatically if it gets wiped
- `src/agent-gate.js` controls each agent's install intent, enabled state, permission-bubble switch, and the wait-for-input notification sub-switch
- The settings system's main chain is `src/prefs.js` → `src/settings-controller.js` → `src/settings-store.js`, with write side effects concentrated in `src/settings-actions.js`
- Startup also tries to auto-install the VS Code / Cursor terminal-focus extension and initializes the updater
- Remote scenarios rely on the Settings Remote SSH runtime / deploy paths, the `scripts/remote-deploy.sh` CLI fallback, and SSH reverse port forwarding

## Core Files

For deeper background see `docs/project/agent-runtime-architecture.md` and `docs/project/theme-state-ui.md`.

| File | Responsibility |
|------|------|
| `src/main.js` | Electron main-process glue: windows, IPC, lifecycle, context assembly |
| `src/server.js` | `/state`, `/permission`, port discovery, on-demand auto-sync of hooks/plugins per agent gate |
| `src/state.js` | State machine, multi-session merging, priority, auto-fallback, sleep/DND |
| `src/renderer.js` | Animation switching, SVG preloading, eye-tracking rendering |
| `src/permission.js` | Permission-bubble creation, stacking, decision responses |
| `src/update-bubble.js` | Update-bubble creation, height measurement, follows the pet, avoids the HUD / permission stack |
| `src/dashboard.js` + `src/dashboard-renderer.js` | Sessions Dashboard window, session list, alias editing, terminal jump |
| `src/session-hud.js` + `src/session-hud-renderer.js` | Lightweight session HUD beside the pet, collapsed rows, click-to-jump |
| `src/session-alias.js` | Session alias key normalization, TTL pruning, Kiro cwd scope |
| `src/theme-loader.js` | Theme loading, capability validation, variant merge, SVG sanitization |
| `src/prefs.js` | Preference schema, load/save/migrate/validate — the settings persistence entry point |
| `src/settings-actions.js` | Settings validators / commands / effects; entry point for agent flags and system side effects |
| `src/settings-controller.js` | The settings system's sole writer |
| `src/settings-store.js` | Immutable snapshot store |
| `src/settings-renderer.js` | Settings UI main logic |
| `src/menu.js` | Tray / right-click menu, tying together settings, Dashboard, language, mini mode, update entry points |
| `src/mini.js` | Mini-mode entry, sliding, peek, state mapping |
| `src/tick.js` | Main loop, mouse polling, eye tracking, idle/sleep logic |
| `src/drag-position.js` | Drag drop-point normalization and cross-display clamping |
| `src/visible-margins.js` | Visible-character margins and edge-pinning rules |
| `src/updater.js` | Dual-path update logic: git mode / `electron-updater` |
| `src/focus.js` | Terminal focus |
| `src/hit-renderer.js` + `src/hit-geometry.js` | Input-window hit testing, dragging, multi-click reactions |
| `src/remote-ssh-runtime.js` | Remote SSH connection state machine, SSH / health probe, retries, Codex monitor lifecycle |
| `src/remote-ssh-deploy.js` | The Remote SSH Deploy / Repair Hooks flow in Settings, kept equivalent to the CLI script |
| `src/remote-ssh-node.js` | Remote Node detection, caching, validation, and remote `node -e` command construction |
| `src/remote-ssh-profile.js` | Remote SSH profile schema, validation, defaults, and persistence normalization |
| `src/remote-ssh-ipc.js` | IPC handlers for Remote SSH runtime / deploy plus state / progress broadcasts |
| `src/remote-ssh-quote.js` | Remote SSH terminal commands and cross-platform shell quoting helpers |
| `agents/registry.js` | Agent registry |
| `agents/codex-log-monitor.js` | Codex JSONL fallback polling |
| `agents/gemini-log-monitor.js` | Legacy Gemini session JSON poller; not started on the current hook-only Gemini path |
| `hooks/clawd-hook.js` + `hooks/copilot-hook.js` | Claude Code / Copilot CLI state-reporting scripts |
| `hooks/install.js` | Claude hook registration / removal |
| `hooks/auto-start.js` | Claude `SessionStart` hook that auto-launches Clawd |
| `hooks/codex-hook.js` / `hooks/codex-install.js` | Codex official hooks for state and permission approval, install / uninstall |
| `hooks/cursor-install.js` / `gemini-install.js` / `antigravity-install.js` / `kiro-install.js` / `kimi-install.js` / `qwen-code-install.js` / `codewhale-install.js` / `codebuddy-install.js` / `opencode-install.js` / `pi-install.js` / `openclaw-install.js` / `hermes-install.js` / `qoder-install.js` / `reasonix-install.js` | Per-agent integration install logic |
| `hooks/qoder-hook.js` | Qoder state-only reporting script (Phase 1, stdout is always `{}`) |
| `hooks/codex-remote-monitor.js` | Polls remote Codex JSONL and reports back over the SSH tunnel |
| `extensions/vscode/extension.js` | VS Code / Cursor terminal-tab focus helper extension |

## Constraints

- Blocking permission approval for Claude Code / CodeBuddy goes through the `POST /permission` HTTP hook; ordinary state events go through the command hook
- Blocking permission approval for Codex goes through the official `PermissionRequest` command hook: the hook script holds a long-lived `POST /permission` connection, may only return a sanitized `behavior/message` on stdout, and must omit `updatedInput` / `updatedPermissions` / `interrupt`
- Hook scripts may only depend on Node built-in modules plus `server-config.js`, `shared-process.js`, `json-utils.js`, and `codex-subagent-fields.js` in the same directory
- When a hook script needs a stable terminal PID, it must go through `getStablePid()` process-tree resolution; do not substitute `process.ppid` as a shortcut
- opencode permissions do not use the `permission.ask` hook — they go through an event hook + reverse bridge
- Pi pushes state via the global extension at `~/.pi/agent/extensions/clawd-on-desk`. Clawd is **state-only** for Pi: it does not take over permissions, does not raise permission bubbles, and does not turn Pi's default YOLO flow into manual confirmation
- OpenClaw does a state-only integration via the plugin path in `~/.openclaw/openclaw.json`. Phase 1 has no permission bubble / terminal focus and mainly supports local `openclaw tui --local`
- Antigravity CLI (agy) does a **state-only** hook integration through `~/.gemini/config/hooks.json` (PreInvocation / PostToolUse / PostInvocation / Stop) and **does not register PreToolUse**. The agy LLM calls its built-in `ask_permission` tool itself, which triggers agy's own 5-option native menu (including "Persist to settings.json" for a durable allowlist); Clawd stays out of the permission decision and adds no second confirmation layer. In `agents/antigravity-cli.js`, both `capabilities.permissionApproval` and `interactiveBubble` are false.
- Qwen Code does a hook-only integration through `~/.qwen/settings.json` (SessionStart / SessionEnd / UserPromptSubmit / PreToolUse / PostToolUse / Stop / Notification / PermissionRequest), supporting both state and blocking `PermissionRequest` permission bubbles. Registered entries do not fire when `disableAllHooks: true`.
- Qoder does a **state-only** hook integration through `~/.qoder/settings.json` (Phase 1: SessionStart / UserPromptSubmit / PreToolUse / PostToolUse / PostToolUseFailure / Stop / Notification / PermissionRequest / PermissionDenied / SessionEnd). Clawd only observes `PermissionRequest` / `PermissionDenied` as notifications and **does not make permission decisions on Qoder's behalf**: hook stdout is always `{}` and Qoder's native permission flow takes over. In `agents/qoder.js`, both `capabilities.permissionApproval` and `interactiveBubble` are false. Windows commands are wrapped in PowerShell `-EncodedCommand` (the same cmd quote-stripping workaround used for Qwen / Antigravity). The session id namespace is `qoder:<raw>`; startup recovery only recognizes the CLI processes `qodercli` / `qoder-cli`, not the IDE process `qoder.exe`. A real Qoder CLI/IDE smoke test has not been done yet.
- The HTTP server port range is fixed at `127.0.0.1:23333-23337`; the runtime port is written to `~/.clawd/runtime.json`
- Remote SSH's remote Node detection requires Node >= 14. `scripts/remote-deploy.sh` and `src/remote-ssh-node.js` must keep their probe order, candidate paths, version checks, and output fields behaviorally aligned
- When registering a Claude Code hook you may only append — never overwrite the user's existing hook arrays
- Copilot CLI hooks use on-demand auto-sync: `hooks/copilot-install.js` is called at local startup only when Copilot CLI is installed and enabled; `scripts/remote-deploy.sh --remote` still calls it on the remote deploy path. Path resolution respects the `COPILOT_HOME` env var (only when trimmed and non-empty, otherwise it falls back to `~/.copilot`); the session-state resolver in `hooks/copilot-hook.js` uses the same env var
- Disabling an agent must not uninstall hooks / plugins / extensions: it only stops the corresponding monitor, cleans up sessions / bubbles, and lets the HTTP hook entry point fall back quickly. Re-enabling an uninstalled agent does not trigger a local integration sync. Removing an integration must go through Uninstall on the Settings → Agent page or the matching uninstall command, which also clears `integrationInstalled`
- Kiro reuses `sessionId="default"`, so session alias keys must be scoped by cwd while keeping the old `local|kiro-cli|default` read-only fallback
- Windows NSIS releases must produce architecture-specific x64 / ARM64 installers: keep `${arch}` in `win.artifactName` and keep `nsis.buildUniversalInstaller` at `false`
- Always build resource paths with `path.join(__dirname, ...)`
- To edit release assets, copy them into `assets/source/` first — never edit working assets of unknown provenance directly
- `assets/source/cloudling-pointer-bridge/` is the retained source directory for the Cloudling pointer-bridge assets. The runtime logic is already inlined into the theme SVG; do not clean this source directory up as if it were temporary
- Details on theme states, sleep/DND, mini mode, and state mapping live in `docs/project/theme-state-ui.md`
- In the settings system the store is the single source of truth and the controller is the only writer; do not bypass `settings-controller.js`

## Testing

- Automated tests use the Node built-in test runner: `npm test`
- The current `test/*.test.js` files cover pure-logic modules: hooks/installers, agent registry, server state/permission routes, state, theme-loader / overrides, settings, menu, tick, Dashboard, session HUD, session alias, update bubble, updater, remote-deploy, remote-ssh runtime / deploy / profile / node / IPC, work-area / visible margins, and more
- The current dev environment is Windows-first; macOS-specific paths cannot be manually QA'd here, so changes to mac logic should take a code-review-first approach that spells out the behavior change and the residual risk
- Changes touching Claude Code hook payloads (especially `/permission`, `permission_suggestions`, `updatedPermissions`, and elicitation input) must be verified at least once against a real Claude Code — hand-written `curl` payloads are not enough
- Electron behaviors such as transparent windows, the tray, real dragging, and cross-platform foreground focus are still mostly verified manually

## High-Risk Gotchas

- `hitWin.focusable = true` is the key fix for a Windows drag bug — don't casually revert it
- During `miniTransitioning`, every window-positioning path must check the guard flag first, or concurrent `setPosition()` calls can crash
- DND suppresses hook events and holds back bubbles, but **must not make permission decisions for the user**: opencode does a silent drop back to the TUI prompt, Claude Code / CodeBuddy disconnect back to the built-in chat/terminal confirmation, and the Codex official hook returns a no-decision `{}` back to the native approval prompt. Pi is state-only and never enters the permission-approval path
- Hiding the pet (petHidden) ≠ Do Not Disturb: hiding only puts away the pet / HUD / update bubble / permission bubbles pending at that moment. **Permission requests that arrive while hidden still raise bubbles as usual — this is intentional, do not "fix" it as a bug.** To silence permission bubbles, use DND (see above). See the State Machine section of `docs/project/theme-state-ui.md`
- The Session HUD shows every non-headless, non-sleeping live session, including idle sessions with badge=Done. Do not filter by `state !== "idle"` again, or finished Claude Code sessions will vanish from the HUD
- While following the pet, the update bubble must avoid both the Session HUD and the permission stack; adding/removing a permission bubble, re-measuring height, and deny-and-focus must all trigger an update-bubble relayout
- `mini-working` is an optional theme capability and must degrade gracefully when absent
- `contextMenuOwner` must keep `parent: win`; combined with `closable:false` this is what keeps the quit flow from deadlocking
- The Windows foreground-window lock relies on the ALT trick + `koffi` FFI; regressions here are usually not single-point logic bugs
- The hook-recovery watcher for `~/.claude/settings.json` must watch the directory, not the file — atomic replacement silently breaks file-level watches on Windows
- The Claude watcher must be guarded by `manageClaudeHooksAutomatically`, `claude-code.integrationInstalled`, and `claude-code.enabled` together; never let the watcher write hooks back after Claude Code is uninstalled or disabled
- opencode's `permission.ask` hook is currently unusable, so permissions must go through the event hook + bridge
- Codex CLI official hooks are wired up; JSONL polling remains a fallback for when hooks are unavailable, for events hooks don't cover (WebSearch / compaction / abort), and for backward compatibility. Windows commands must use the PowerShell `& "node" ...` form — a bare `"node" "hook.js"` exits 1
- Kiro has no global hooks, so injection must go into `~/.kiro/agents/*.json`
- The `?_t=` cache-bust query appended to `<img>` SVGs in `src/renderer.js` must not be removed; Chromium reuses the animation timeline for an SVG at the same URL, which leaves one-shot animations stuck on their final frame

## Do Not Revisit

The bottom-truncated Language submenu is a low-level compatibility issue between Electron transparent windows and Windows DWM. Do not try to fix it again by toggling `alwaysOnTop`, changing the transparent-window strategy, or reworking the JS menu layout.
