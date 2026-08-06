# PermissionRequest HTTP hook fail-deny

> **Status**: identified as an upstream Claude Code bug, tracked at [anthropics/claude-code#46193](https://github.com/anthropics/claude-code/issues/46193).
> **Impact**: when the pet isn't running, Claude Code's calls to permission-gated tools like Edit/Write/Bash are auto-denied and the user sees "tool use was rejected".
> **Clawd-side action**: **no workaround**, wait for the upstream fix. Temporary solution = start the pet.

## TL;DR

- CC 2.1.100 sends a `PermissionRequest` hook for every permission-gated tool, including Edit/Write/Bash (evidenced by `tool=Write` in `permission-debug.log`)
- CC's official docs promise that an HTTP hook connection failure → non-blocking → execution continues (verified via WebFetch against the original text)
- Actual behavior: pet not running → port ECONNREFUSED → CC silently denies the tool call → the user sees "tool use was rejected"
- **The actual behavior contradicts CC's own documentation** → this is a CC bug, not something Clawd should paper over

## Symptom

When the pet's Electron main process is **not running**, Claude Code calling a permission-gated tool (Edit / Write / Bash) in any working directory is immediately auto-rejected with:

> The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file).

The user did **not** click deny. Claude Code treated "hook failed" as "user rejected".

## Root Cause

CC 2.1.100 now sends the `PermissionRequest` hook for every permission-gated tool including Edit/Write/Bash (the matcher is shared with `PreToolUse` and covers all tool names). When the hook is configured as the HTTP type and nothing is listening on the port, CC receives `ECONNREFUSED` and silently denies the tool call instead of falling through to the built-in chat prompt as the documented non-blocking behavior promises.

This contradicts CC's own hook documentation (see "Evidence chain" below). Clawd is not at fault.

## Evidence Chain

### 1. CC sends PermissionRequest for Edit/Write (empirical)

`%APPDATA%/clawd-on-desk/permission-debug.log`, line at `2026-04-10T10:56:59.529Z`:

```
[2026-04-10T10:56:59.529Z] showing bubble: tool=Write session=807e3e37-...
```

`tool=Write` went through the `/permission` HTTP endpoint → proving CC really does send `PermissionRequest` for Write now (not just for Bash).

### 2. CC's docs promise HTTP hook failures are non-blocking

Source: https://code.claude.com/docs/en/hooks (verified via WebFetch, 2026-04-10)

> Error handling differs from command hooks: non-2xx responses, connection failures, and timeouts all produce non-blocking errors that allow execution to continue. To block a tool call or deny a permission, return a 2xx response with a JSON body containing `decision: "block"` or a `hookSpecificOutput` with `permissionDecision: "deny"`.

And the HTTP response handling table states explicitly:

> **Connection failure or timeout**: non-blocking error, execution continues

PermissionRequest matcher coverage (same document):

> Matches on tool name, same values as PreToolUse.

The PreToolUse matcher accepts any tool name: `Bash`, `Edit|Write`, `mcp__.*`, and so on.

### 3. The contradiction: actual behavior is a fail-closed deny

Pet not running → port 23333 ECONNREFUSED → CC rejects the tool call. This contradicts (2).

## Ruled-Out Directions (to save future investigation time)

| Direction | Why it was ruled out |
|------|----------|
| `hooks/install.js` writes a wrong url/timeout | No regression commit in the history; the hook works perfectly while the pet is running |
| The timeout unit changed from seconds to milliseconds | The docs clearly say seconds; a unit problem would also fail with the pet running, yet the logs show plenty of normal acks |
| A `settings.json` JSON schema parsing error | The JSON is valid and every other hook section works fine |
| A regression from `80a1670` (the DND fail-deny fix) | That fix changed the code path for when the pet **is running and in DND**; with the pet closed that code is never reached |
| A regression from `091bb59` (removing the PreToolUse HTTP hook for Edit/Write) | 091bb59 was correct for the older CC version; CC later expanded PermissionRequest to cover Edit/Write |

## Reproduction

1. Quit the pet (menu quit / kill the electron process)
2. Confirm nothing is listening on `127.0.0.1:23333`: `netstat -ano | grep 23333`
3. Open a Claude Code session in any working directory
4. Have Claude call the Edit / Write / Bash tool
5. Observe: immediately denied

Recovery: start the pet → 23333 listens again → the hook works → the bubble appears → the user decides.

## Temporary Workarounds (in order of preference)

1. **Start the pet** (verified) — 鹿鹿 keeps it running anyway, so this is the simplest
2. **Temporarily disable the hook**: rename the `PermissionRequest` section in `~/.claude/settings.json` to `_PermissionRequest` (renaming the key hides it from CC) and fall back to the default Y/N prompt. **You must change it back afterwards**, or the pet's permission bubbles stop working entirely

## Context (closed)

Originally found by 鹿鹿 on 2026-04-10: the pet wasn't running and Edit calls kept getting auto-denied, which initially looked like a Clawd bug. The diagnostic process:
- Claude used `permission-debug.log` to prove CC sends PermissionRequest for Write
- Codex found the non-blocking promise in CC's docs during review
- Claude verified the original doc text via WebFetch (the two quotes above)
- 18 related search terms were tried against anthropics/claude-code, confirming nobody had reported it
- 鹿鹿 decided to file the issue (#46193) rather than add a Clawd-side workaround

## Future Work (once CC is fixed)

- [ ] Monitor the status of anthropics/claude-code#46193
- [ ] Once CC ships the fix:
  - Remove the corresponding row from the Known Limitations tables in `README.md` / `README.zh-CN.md`
  - Archive this document (move it to `docs/archive/` or add RESOLVED to the title)
  - While you're at it, update the stale comment at `hooks/install.js:248-250` ("Edit/Write permissions are handled by Claude Code's own permission mode — not our hook") to spell out the history

## What Not To Do

Do not add a Clawd-side workaround for the hook fail-deny:
- ❌ A command-hook wrapper (a script that probes the port first)
- ❌ Unregister on quit + register on start (the crash path leaks)
- ❌ Forcing an auto-start hook to launch Electron (bad UX + cold-start race)

These all amount to cleaning up after CC. Once CC is fixed they become dead code and maintenance debt.
