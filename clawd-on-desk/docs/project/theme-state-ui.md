# Theme, State, And UI Notes

This document holds the state machine, theme system, UI runtime, and platform caveats that were previously embedded in the root `AGENTS.md`.

## Dual-Window Model

The desk pet uses two independent top-level windows:

- Render window (`win`): a large transparent window, permanently `setIgnoreMouseEvents(true)`, responsible only for displaying SVG animations and eye tracking
- Input window (`hitWin`): a small rectangular window, `transparent: true` + `setShape` covering the hitbox area, `focusable: true`, permanently `setIgnoreMouseEvents(false)`, receiving all pointer events

Input event flow: `hitWin renderer → IPC → main → renderWin renderer`

This architecture fixes the broken-drag bug on Windows: the combination of `WS_EX_NOACTIVATE` + a layered window + a Chromium child HWND walks into a dead activation path after a z-order change. Separating them lets the input window stay `focusable: true`, sidestepping the problem.

## State Machine

- Multi-session tracking: the `sessions` Map records state per `session_id` independently, and `resolveDisplayState()` picks the highest priority
- State priority: `error(8) > notification(7) > sweeping(6) > attention(5) > carrying/juggling(4) > working(3) > thinking(2) > idle(1) > sleeping(0)`
- Minimum display duration, to prevent rapid flicker (`error=5s`, `attention/notification=4s`, `carrying=3s`, `sweeping=2s`, `working/thinking=1s`)
- One-shot states: `attention/error/sweeping/notification/carrying` auto-revert after display (`AUTO_RETURN_MS`)
- Sleep sequence: 20s of mouse inactivity → idle-look → 60s → yawning(3s) → dozing → 10min → collapsing(0.8s) → sleeping; mouse movement triggers waking(1.5s) → restore
- DND mode: skips dozing and goes straight yawning → collapsing → sleeping, while also suppressing hook events
- Hiding the pet (petHidden; entry points: tray / right-click menu / hotkey) means "the pet is not visible", not Do Not Disturb. Hiding puts away the pet, Session HUD, update bubble, and any permission bubbles pending at that moment (they come back when shown again), but permission requests arriving while hidden still pop bubbles as usual — this is intentional, do not "fix" it as a bug. Silencing permission bubbles too is DND's job (it has a fall-back-to-terminal confirmation path). petHidden is not persisted; a restart brings the pet back
- working sub-animations: in the Clawd theme, 1 session → typing, 2 → headphones groove, 3+ → building; Calico / Cloudling still use typing / juggling / building
- juggling sub-animations: 1 subagent → juggling, 2+ → conducting

## Theme System

Clawd is a themed desk pet: animation assets, timings, hitbox, and eye-tracking parameters all come from the theme config.

- Built-in theme directories: `themes/clawd/`, `themes/calico/`, `themes/cloudling/`; `themes/template/` is the scaffolding template
- User theme directory: `<userData>/themes/<id>/theme.json`
- Required states in `theme.json`: `idle`, `working`, `thinking`
- If `eyeTracking.enabled` is on, the idle asset must be an SVG containing `#eyes-js`
- If `sleepSequence.mode` is `full` (the default), `yawning / dozing / collapsing / waking` must be provided; `direct` can go straight to `sleeping`
- If `miniMode.supported` is true, the 8 base mini states must be provided; `mini-working` is an optional enhancement, gracefully skipped when absent
- Missing capabilities fall back through the `VISUAL_FALLBACK_STATES` chain
- Defaults are centralized in the `DEFAULT_*` constants at the top of `theme-loader.js`
- Variants are an allowlisted deep-merge; arrays and certain fields are replaced wholesale
- Animation overrides are per-slot user overrides, orthogonal to the author-defined variants
- SVGs go through allowlist sanitization that blocks scripts, event attributes, external resources, `javascript:`, and path traversal
- `trustedRuntime.scriptedSvgFiles` only takes effect for themes the loader considers built-in; external themes declaring that field are ignored
- SVG / GIF / APNG / WebP / PNG / JPG are supported; animation cycles are probed by `src/animation-cycle.js`
- Update visuals follow the theme binding: `checking` may optionally use `theme.updateVisuals.checking`, falling back to the current theme's `thinking` when not declared; discovering a new version enters `available -> notification`; `downloading / success / error` continue to use `carrying / attention / error` respectively

See `docs/guides/guide-theme-creation.md` for the theme creation workflow.

## Settings Panel

Settings is a standalone `BrowserWindow` with a 4-layer structure:

| Layer | File | Responsibility |
|---|---|---|
| Schema / persistence | `src/prefs.js` | `SCHEMA` definition; `load/save/migrate/validate`; corrupt files auto-`.bak` + fallback |
| In-memory store | `src/settings-store.js` | `createStore()` returns `{ getSnapshot, subscribe, _commit }`; `_commit` is closure-private |
| Controller | `src/settings-controller.js` | The only writer; `applyUpdate` / `applyBulk` / `applyCommand` / `hydrate`; pre-commit effect gate |
| UI | `src/settings-renderer.js` + `settings.html` + `preload-settings.js` | Theme cards, animation overrides, agent switches, diagnostics; only calls the controller over IPC |

Key trade-offs:

- `applyUpdate` and `applyBulk` are isomorphic across synchronous and asynchronous effects
- `hydrate()` is the only entry point that skips effects
- The only settings write path is `controller → store → subscribers`
- The About tab uses inline SVG rather than `<object>`, because `settings.html`'s CSP is `default-src 'none'`

## Mini Mode

The character hides against the right edge of the screen with half the window pushed off-screen, naturally occluded by the screen edge.

Entry methods:

- Drag to the right edge (`SNAP_TOLERANCE=30px`) → quick slide-in + `mini-enter`
- Right-click menu "Mini Mode" → crab-walk to the edge → parabolic jump in → peek entrance

Core mechanisms:

- `miniMode` intercepts regular states, mapping notification / attention to their mini equivalents
- `miniTransitioning` suppresses hook events and peek during the entrance
- `checkMiniModeSnap()` checks the right edge of every display
- `miniIdleNow` is independent of `idleNow` and only drives eye tracking, not the sleep sequence
- `animateWindowX()` + `animateWindowParabola()` handle the slide and parabola animations
- `savePrefs()` persists `miniMode/preMiniX/preMiniY`

Mini state mapping:

| State | SVG | Purpose |
|------|-----|------|
| `mini-idle` | `clawd-mini-idle.svg` | Standby: breathing, blinking, arm sway, eye tracking |
| `mini-enter` | `clawd-mini-enter.svg` | One-shot slide-in bounce |
| `mini-peek` | `clawd-mini-peek.svg` | Hover peek |
| `mini-alert` | `clawd-mini-alert.svg` | Notification |
| `mini-happy` | `clawd-mini-happy.svg` | Completed |
| `mini-crabwalk` | `clawd-mini-crabwalk.svg` | Crab walk when entering from the right-click menu |
| `mini-enter-sleep` | `clawd-mini-enter-sleep.svg` | Entrance under DND |
| `mini-sleep` | `clawd-mini-sleep.svg` | DND sleep |
| `mini-working` | Optional per theme | 1-session mini typing; silently skipped when absent |

## State To Animation Mapping

The authoritative table lives in `docs/guides/state-mapping.md`. Only implementation-level additions are kept here:

- working sub-animations: in the Clawd theme, 1 session → typing, 2 → headphones groove, 3+ → building; Calico / Cloudling still use typing / juggling / building
- juggling sub-animations: 1 subagent → juggling, 2+ → conducting
- mini states have their own animation slots; `mini-working` is an optional capability
- The sleep sequence and DND behavior are described under State Machine above
- `attention / error / sweeping / notification / carrying` are one-shot states that revert per `autoReturn` after display

## Assets

- Assets are organized per theme: each theme directory carries its own `assets/`
- `assets/svg/` and `assets/gif/` are the shared root paths used by the default Clawd theme
- Documentation preview GIFs live in `assets/gif/` and are not read at runtime
- Source assets that need editing must be copied into `assets/source/` first
- SVGs use `<object type="image/svg+xml">` at runtime; other bitmap formats use `<img>`
- Default internal SVG IDs: `#eyes-js`, `#body-js`, `#shadow-js`, `#eyes-doze`

## Runtime UI Systems

### Sound

- `app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required")` must be set before any window is created
- `playSound(name)` in `main.js` checks `soundMuted`, `doNotDisturb`, and a cooldown
- `renderer.js` caches `Audio` objects in `_audioCache`
- `attention/mini-happy` plays complete; `notification/mini-alert` plays confirm

### Eye Tracking

- `tick.js` polls the mouse every 50ms
- Eye displacement is quantized to a 0.5px pixel grid
- Sends are deduped and skipped when the mouse hasn't moved
- Returning from `idle-look` to `idle-follow` requires `forceEyeResend`
- The current implementation **deliberately avoids** a cross-process "renderer ready" handshake; the main process keeps sending `eye-move`, and recovery relies on a delayed `forceEyeResend` plus renderer-side self-check remounting
- Any `!moved` / dedup optimization must preserve the `forceEyeResend` bypass, or the eye repositioning after idle-look ends gets swallowed

### Animated SVG Through `<img>`

- The `?_t=` cache-bust query appended to `<img>` SVGs in `renderer.js` is required
- The reason is not HTTP caching but that Chromium reuses the document and CSS animation timeline for an SVG at the same URL; a one-shot `forwards` animation loaded a second time stops on its final frame immediately
- The related dedup logic must compare normalized filenames, not the final URL with its query string

### Click Reactions

- Double-click → left/right poke reaction
- 4 clicks → two-handed clap reaction
- Drag → continuous drag reaction
- Eye tracking is temporarily detached during reaction animations

## Electron And Platform Notes

- `win.setFocusable(false)`: the render window never steals focus
- `hitWin.focusable: true`: the input window is allowed to activate — this is the key to the drag-bug fix
- `win.showInactive()`: showing the window doesn't interrupt the user's typing
- Both the render and input windows rely on `backgroundThrottling: false`; unfocused throttling amplifies timing problems with eye tracking and input recovery
- Always build paths with `path.join(__dirname, ...)`
- Transparent frameless floating window: `frame: false`, `transparent: true`, `alwaysOnTop: true`
- Uses a single-instance lock: `app.requestSingleInstanceLock()`
- Position is persisted to `clawd-prefs.json`
- Multi-display clamping goes through `clampToScreen()` + `getNearestWorkArea()`

## Known Limits

- Clicking `hitWin` briefly steals focus; this is the currently accepted cost
- The current dev environment has no macOS machine for hands-on testing; all macOS-specific paths can only get code review + best-effort reasoning, and real behavior changes need extra manual verification
- Startup recovery relies on `detectRunningClaudeProcesses()` plus subsequent hook events
- The Windows foreground-window lock is bypassed via the ALT trick + `koffi` FFI and can still fail in edge cases
- Hook scripts depend on Node.js
- Terminal focus depends on `koffi` on Windows and `osascript` on macOS
- Codex CLI is driven primarily by official hooks with JSONL polling as a fallback; events hooks don't cover (WebSearch / compaction / abort) can still have polling latency
- Copilot CLI auto-syncs `<COPILOT_HOME or ~/.copilot>/hooks/hooks.json`; when `disableAllHooks: true`, doctor reports a warning with no Fix button
- Gemini has no permission bubble unless a compatible blocking approval protocol appears in the future; Cursor permissions go through stdout; Kiro has no global hooks; opencode permissions can only go through the event hook + bridge
- opencode child / subtask sessions are only marked headless when `session.created` explicitly carries `event.properties.info.parentID`; such background children don't enter HUD / focus / multi-session fanout
- Process-liveness detection relies on process-name matching, so non-standard process names may be missed

## Do Not Fix This Again

The bottom-truncated Language submenu is a low-level compatibility issue between Electron transparent windows and Windows DWM. Do not try to fix it again by adjusting `alwaysOnTop` or the transparent-window strategy in pure JS.
