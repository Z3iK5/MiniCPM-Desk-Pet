# Cloudling Confirmed

This is Cloudling's current clean delivery surface. Confirmed states live in `states/` and shared assets in `library/`; the original exploration files remain in `../`, `../wip/`, and `../library/` so the decision process stays traceable.

## Polish Confirmed 2026-04-27

These three files are the preferred versions to integrate right now:

| State | Recommended file | Notes |
|---|---|---|
| typing | `states/typing-original-polish-v2.svg.html` | Keeps the original code eyes, 190deg stuttering rotation, and angular-velocity coupling; the code eyes switch to A/B-tier pseudo-random combinations, showing only tier A during stops and near-stops. |
| thinking | `states/thinking-lens-code-v2.svg.html` | Keeps the "code running in a magnifier" idea but switches to a light glass lens + a code scan flow; removes the center pulse circle, the transit curve, and the blink rectangle patch. |
| notification | `states/notification-alert-polish-v2.svg.html` | Keeps the strong alert shake but switches to a warm shattered impact arc + rim flash; removes the badge / exclamation bubble. |

## First Long-Idle Easter Egg, 2026-04-28

| State | Recommended file | Notes |
|---|---|---|
| long-idle (cloud bush peek) | `states/long-idle-cloud-bush-peek-v1.svg.html` | Two warm cloud layers drift in from the left and hide the cloud baby → it whooshes out at the upper left with a question mark overhead → ducks back → whooshes out again at the upper right, scanning and blinking → ducks back → the warm clouds part to reveal it → idle. A 9-beat narrative of 6.2s + a 1.0s gap. This is the first Cloudling state to introduce a "scene element" (the warm cloud barrier), and the cartoon-style alternating peeks are the core joke. |

## Sleeping Parts Library, 2026-04-28 (before the animation)

sleeping follows "outfit route A" (pure outfit, no particles). The 4 parts were polished before the animation; the main parts library is `../wip/sleeping-parts-explore.svg.html`, and standalone reusable static assets live in `library/`.

| Part | Recommended file | Notes |
|---|---|---|
| Sleep cap v2-d | `../wip/sleeping-parts-explore.svg.html` (part 1) | A bend (bend=0.4) + a yellow rounded five-pointed star on top. The fuzzy cuff uses 18 circles arranged on an elliptical track (reusing the "bulge geometry" DNA of Cloudling's body), not radial spikes. |
| Moon v2 (crescent) | `../wip/sleeping-parts-explore.svg.html` (part 2) | Warm moon colors (`#FFF4D6→#FFD360→#E89F30`) + a mask-based crescent + 4 craters + a white highlight on top. This overturned the first crescent-pillow version (clashing colors + messy lines). |
| day-night toggle | `../wip/sleeping-parts-explore.svg.html` (part 3) | An Apple-style lamp switch. light = a pale blue capsule + a white full moon; dark = a deep purple-blue capsule + a mirrored crescent + 5 stars. Both states carry a moon to reinforce the sleeping theme. The pull cord comes later. |
| Sleep mask | `library/sleep-mask.svg` | A real eye-mask path 鹿鹿 pulled from svgrepo.com (flat on top, curved below — not a hand-built gourd/capsule) + flat silk deep-blue `#22305A` + a black stroke + closed-eye ⌣ arcs + 3 downward lash strands, mirrored left/right with a ±5° droop. Its viewBox `0 0 24 24` matches Cloudling's body coordinate system, so it can be `<use>`d centered over the cloud baby's eyes directly. |

## idle → sleeping Transition Confirmed, 2026-04-28

| State | Recommended file | Notes |
|---|---|---|
| idle → sleeping transition | `states/idle-to-sleeping-v1.svg.html` | The day/night toggle fades in → the cloud baby sees it and crouches to build up → a Mario bump hits the switch → a progressive soft-body flatten/rebound based on the original `CLOUD_D` outline → satisfied smiling eyes → cap and eye mask go on, entering sleeping. Compression starts at the 1.39s visual contact point; the pull-cord triangle and collision line are removed; the default appearance returns to the original Cloudling. |

## conducting Confirmed, 2026-04-29

| State | Recommended file | Notes |
|---|---|---|
| conducting | `states/conducting-task-sparks-v5.svg.html` | 4 fairy-tale four-pointed task sparks around the cloud baby are called out A/B/C/D by its gaze, brightening, moving, and settling into place in turn; the cloud baby keeps breathing, a light sway, a lean toward whichever spark it's addressing, and a soft morph, staying readable on light backgrounds. V5 is the final version; V6's abrupt convergence / 60% ballification direction is not the final draft. |

## building Confirmed, 2026-04-29

| State | Recommended file | Notes |
|---|---|---|
| building | `states/building-shapeshift-loop-v1.svg.html` | The cloud baby transforms on a loop: `cloud baby → terminal → module blocks → monitor → colorful M envelope → smiling cloud baby`. Each change starts with a blink, the shape swaps while the eyes are closed, then they open and settle; Cloudling's soft-body breathing, slight rebound, purple-blue glow, and eye-led sense of life are preserved. The chip and folder directions didn't make the final draft. |

## sweeping Confirmed, 2026-04-29

| State | Recommended file | Notes |
|---|---|---|
| sweeping | `states/sweeping-context-cards-orbit-loop-v1.svg.html` | The confirmed PreCompact / context cleanup. Transparent context cards enter horizontally from the left, hold 0deg as they pass in front of the cloud baby, then cut behind it and stack neatly; after three cards the stack compresses in place, flashes lightly, and fades out. The horizontal track line and the large background ellipse were removed; the cloud baby keeps 3.2s breathing, eye tracking, and a slight turn. |

## juggling Confirmed, 2026-04-29 (reused mapping)

| State | Recommended file | Notes |
|---|---|---|
| juggling | `states/cloud-plane-orbit-explore.svg.html` | Reuses bold easter-egg slot 2's paper-plane orbit. It maps to SubagentStart(1) — while 1 subagent works, the paper plane orbits like an asteroid, contrasting with conducting V5's 4 task sparks as a 1 vs 4+ event-magnitude pair. The same SVG file serves both roles (the same reuse pattern as happy burst V6 doubling as attention). |

## drag reaction Confirmed, 2026-04-29

| State | Recommended file | Notes |
|---|---|---|
| drag (being-dragged reaction) | `states/drag-react-v3.svg.html` | The implementation for clawd's `reactions.drag.file` slot. A center spin wobble of ±11° / 0.9s alternate ease-in-out + the same breathing as idle at 0.96–1.0 / 5s, with both pivot layers at the body center (12,12); the eyes switch to the library `><` token (cx=9/15, cy=12, purple-blue gradient stroke 1.25); the cloud silhouette is unchanged and there's no shadow lift (Cloudling floats). Pure CSS @keyframes, self-driven with no JS rAF. During integration, the window following the cursor is handled by the shell's `move-window-by` — the SVG doesn't duplicate it. |

## idle → dozing Transition Confirmed, 2026-04-29

| State | Recommended file | Notes |
|---|---|---|
| idle → dozing transition | `states/idle-to-dozing-soft-slump-v1.svg.html` | The confirmed dozing / nap version. The first frame aligns strictly with `idle-follow`'s capsule eyes (x=7.7/13.7, y=9.5, w=2.6, h=5); two "half-close → reopen" cycles simulate a real person nodding off, and the final eye close first squeezes into a thin slit before joining the closed-eye arc, after which the body and silhouette soft-slump downward into the dozing hold. Default timing 9.03s (`0.35/1.00/0.30/0.80/1.59/0.55/1.00/1.32/1.88/0.24`), with light breathing (1.8% / 3.8s) and timing/body tuning sliders preserved. |

## dozing → sleeping Transition Confirmed, 2026-04-30

| State | Recommended file | Notes |
|---|---|---|
| dozing → sleeping transition | `states/dozing-to-sleeping-v1.svg.html` | Nap hold → a slow inhale back to round → the sleep cap settles gently → the eye mask slides down and takes over eye closure → aligns with `sleeping-loop-v1`'s first frame. The final frame uses the original Cloudling path, bodyTilt -6, breath scale 1.02, and locked hat/mask placement; the Z's are generated by the sleeping loop. |

## dozing / Nap Loop Confirmed, 2026-04-30

| State | Recommended file | Notes |
|---|---|---|
| dozing loop | `states/dozing-loop-v1.svg.html` | The nap loop. It holds `idle-to-dozing`'s final soft-slumped closed-eye pose and adds no hat, eye mask, or Z's; breathing is conveyed jointly by the body outline rounding out/slumping back, the whole shape rising/sinking, slight changes in the closed-eye arcs, and halo diffusion. Default 5.8s per round, with one deeper sleep nod later in the cycle. |

## sleeping → idle Transition Confirmed, 2026-04-30

| State | Recommended file | Notes |
|---|---|---|
| sleeping → idle transition | `states/sleeping-to-idle-v1.svg.html` | The day/night toggle switches gently from night back to day, using short scattered lines rather than an elliptical light blob to signal waking; the eye mask slides off to the upper right and the sleep cap to the upper left, revealing Cloudling's closed eyes (referencing dozing), which then open into `idle-follow`'s capsule eyes. The final frame uses the original Cloudling path, bodyTilt 0, scale 1.0, and no hat / mask / Z's. |

## mini-crabwalk Confirmed, 2026-04-30

| State | Recommended file | Notes |
|---|---|---|
| mini-crabwalk | `states/mini-crabwalk-soft-scoot-v1.svg.html` | The confirmed edge-scooting step before entering Mini Mode from the right-click menu. At runtime clawd's `animateWindowX` moves the window to the screen edge, while the SVG only runs an in-place soft-bouncy travel loop: the cloud baby does a small scoot / hop / squash + a light roll angle, the eyes use the same normal-capsule ↔ slightly-wider `widenFactor` as long-idle, and the three dust clouds behind it carry a pale blue stroke/fill in light mode to stay readable. |

## mini-idle Confirmed, 2026-04-30

| State | Recommended file | Notes |
|---|---|---|
| mini-idle | `states/mini-idle-follow-b-v1.svg.html` | The confirmed Mini Mode edge standby. Option B: a visible center pull-in + forward-facing eyes, no side-eye; the motion follows normal idle-follow, keeping eye tracking, blinking, eye-color gradient flow, breathing, edge-distance-driven scale, and a slight cloud rotation. The final file keeps the complete Cloudling with no built-in crop lines/ghost; the runtime window edge handles the occlusion. Locked parameters: eyeMax 1.85, maxRotDeg 13, distMaxScale 1.09, flowAmp 4.0, recenter 0.15s. |

## mini-enter Confirmed, 2026-04-30

| State | Recommended file | Notes |
|---|---|---|
| mini-enter | `states/mini-enter-roll-in-v1.svg.html` | The confirmed Mini Mode entrance. Not a continuation of mini-crabwalk, but a one-shot roll-in before landing on `mini-idle-follow-b-v1`: nothing shows at the start, it rolls in from beyond the screen edge, soft-bounces to a settle, and the eyes open from a brief close into mini-idle B. The final file keeps the complete Cloudling with no built-in crop lines/ghost; the WIP uses `cropX=14.1` to verify 0% visibility. Locked parameters: duration 1.25s, startX 15.8, rollDeg 28deg, overshoot 1.2, squash 0.07, eyeOpen 0.64. |

## mini-happy Confirmed, 2026-05-01

| State | Recommended file | Notes |
|---|---|---|
| mini-happy | `states/mini-happy-full-ring-v1.svg.html` | The confirmed Mini Mode completion feedback. Back to V1's complete full-ring celebration: a white-core runner + rainbow ring + a few sparkles, returning to mini-idle B's eye pose after the happy hold. The final file keeps the complete Cloudling with no built-in crop lines/ghost; edge occlusion is left to the runtime window position. Locked parameters: duration 3.6s, ringPower 1.25, edgeBias 0.30, bounce 0.040, WIP cropX 14.1; includes a hidden duration probe. |

## mini-alert Confirmed, 2026-05-01

| State | Recommended file | Notes |
|---|---|---|
| mini-alert | `states/mini-alert-notification-v1.svg.html` | The confirmed Mini Mode notification. The WIP's punchy tier: a hard shake + warm shattered impact arc + rim flash, with no badge / exclamation mark / rainbow ring, ending on mini-idle B's capsule eyes. The final file keeps the complete Cloudling with no built-in crop lines/ghost; edge occlusion is left to the runtime window position. Locked parameters: duration 2.6s, shakeAngle 16deg, shakeFreqHz 7Hz, jumpY 0.52, squash 0.046, pulseScaleEnd 1.62, rimPower 1.12; includes a hidden duration probe. |

## mini-peek Confirmed, 2026-05-01

| State | Recommended file | Notes |
|---|---|---|
| mini-peek | `states/mini-peek-hover-pose-v1.svg.html` | The confirmed Mini Mode hover peek. The runtime handles the 25px / 200ms window peek-out; the SVG handles morphing the eyes on hover from the mini-idle baseline (2.20×4.65, centers 7.75/12.15, gap 4.4) to the normal idle-follow baseline (2.60×5.00, centers 9/15, gap 6), followed by a decaying *duangduang* body rebound. The final file keeps the complete Cloudling with no built-in crop lines/ghost; edge occlusion is left to the runtime window position. Locked parameters: eyeReturnDur 0.24s, idleEyeMax 0.50, idleRecenter 0.45s, settleTx -0.22, settleScale 1.012, settleRot -0.65deg, duangPower 1.16, duangDur 1.12s, duangCycles 4.80, rimPower 1.30. |

## mini-enter-sleep Confirmed, 2026-05-01

| State | Recommended file | Notes |
|---|---|---|
| mini-enter-sleep | `states/mini-enter-sleep-closed-in-v1.svg.html` | The confirmed DND Mini Mode entrance. It reuses `mini-enter-roll-in-v1`'s fully-hidden start point and duration probe but switches to a gentle closed-eye slide in from beyond the edge + a small drowsy settle; no lively roll-in and no eye opening. The final file keeps the complete Cloudling; edge occlusion is left to the runtime window position. Locked parameters: duration 1.45s, startX 15.8, rollDeg 8deg, overshoot 0.55, squash 0.035, eyeDrop 0.12. |

## mini-sleep Confirmed, 2026-05-01

| State | Recommended file | Notes |
|---|---|---|
| mini-sleep | `states/mini-sleep-closed-breath-v1.svg.html` | The confirmed DND Mini Mode sleep loop. It picks up from `mini-enter-sleep-closed-in-v1`'s final frame, with the first frame aligned at tx 0 / rot 0 / scale 1 / matching closed-eye arcs; low-frequency breathing + one deep-sleep nod + a zzz lifecycle on the left, with no sleep cap / eye mask / scene elements. The final file keeps the complete Cloudling; edge occlusion is left to the runtime window position. Locked parameters: period 6.4s, breath 0.050, nodDepth 0.40, nodRot -0.55deg, eyeDrop 0.12, eyeSoft 0.10, zSize 1.90, zOpacity 0.68, zStart 1.40/9.25, zInterval 2.05s. |

## mini-working / mini-typing Confirmed, 2026-05-01

| State | Recommended file | Notes |
|---|---|---|
| mini-working / mini-typing | `states/mini-typing-thinking-left-eye-v1.svg.html` | The confirmed optional Mini Mode working state. It reuses `thinking-lens-code-v2`'s light glass magnifier and code flow, but the lens stays fixed on the left eye instead of alternating; the lens is enlarged to 1.14, the right squinting eye moves to the lens edge at x=14.85, pure code keeps changing inside the lens, and the lower eye blinks lightly for 0.16s every 3.6s without interrupting the code. The final file keeps the complete Cloudling with no built-in crop lines/ghost; this state does not count toward the required mini mode. |

## States

| State | File | Source |
|---|---|---|
| idle | `states/idle-follow.svg.html` | `../idle-follow.svg.html` |
| typing baseline | `states/typing.svg.html` | `../typing.svg.html` |
| typing polish | `states/typing-original-polish-v2.svg.html` | `states/typing.svg.html` |
| thinking baseline | `states/thinking.svg.html` | `../wip/thinking.svg.html` |
| thinking polish | `states/thinking-lens-code-v2.svg.html` | `states/thinking.svg.html` |
| notification baseline | `states/notification-pulse-explore.svg.html` | `../wip/notification-pulse-explore.svg.html` |
| notification polish | `states/notification-alert-polish-v2.svg.html` | `states/notification-pulse-explore.svg.html` |
| happy burst | `states/happy-burst-script.svg.html` | `../happy-burst-script.svg.html` |
| 404 error | `states/error-thundercloud-loop-v9-tuned.svg.html` | `../wip/error-thundercloud-loop-v9-tuned.svg.html` |
| cloud-plane orbit | `states/cloud-plane-orbit-explore.svg.html` | `../wip/cloud-plane-orbit-explore.svg.html` |
| long-idle cloud bush peek | `states/long-idle-cloud-bush-peek-v1.svg.html` | `../wip/long-idle-cloud-bush-peek-v2-before-script-rewrite.svg.html` |
| idle → sleeping transition | `states/idle-to-sleeping-v1.svg.html` | `../wip/idle-to-sleeping-v8-preserve-shape-no-line.svg.html` |
| conducting | `states/conducting-task-sparks-v5.svg.html` | `../wip/conducting-task-sparks-v5.svg.html` |
| building | `states/building-shapeshift-loop-v1.svg.html` | `../wip/building-shapeshift-v2/building-shapeshift-building-loop-v1.svg.html` |
| sweeping | `states/sweeping-context-cards-orbit-loop-v1.svg.html` | `../wip/sweeping-context-cards-orbit-loop-v1.svg.html` |
| idle → dozing transition | `states/idle-to-dozing-soft-slump-v1.svg.html` | `../wip/idle-to-dozing-soft-slump-v1.svg.html` |
| dozing loop | `states/dozing-loop-v1.svg.html` | `../wip/dozing-loop-v1.svg.html` |
| dozing → sleeping transition | `states/dozing-to-sleeping-v1.svg.html` | `../wip/dozing-to-sleeping-v1.svg.html` |
| sleeping → idle transition | `states/sleeping-to-idle-v1.svg.html` | `../wip/sleeping-to-idle-v1.svg.html` |
| mini-crabwalk | `states/mini-crabwalk-soft-scoot-v1.svg.html` | `../wip/mini-crabwalk-soft-scoot-v1-lightfix.svg.html` |
| mini-idle | `states/mini-idle-follow-b-v1.svg.html` | `../wip/mini-idle-follow-b-v3.svg.html` |
| mini-enter | `states/mini-enter-roll-in-v1.svg.html` | `../wip/mini-enter-roll-in-v1.svg.html` |
| mini-peek | `states/mini-peek-hover-pose-v1.svg.html` | `../wip/mini-peek-hover-pose-v1.svg.html` |
| mini-enter-sleep | `states/mini-enter-sleep-closed-in-v1.svg.html` | `../wip/mini-enter-sleep-closed-in-v1.svg.html` |
| mini-sleep | `states/mini-sleep-closed-breath-v1.svg.html` | `../wip/mini-sleep-closed-breath-v1.svg.html` |
| mini-happy | `states/mini-happy-full-ring-v1.svg.html` | `../wip/mini-happy-full-ring-v1.svg.html` |
| mini-alert | `states/mini-alert-notification-v1.svg.html` | `../wip/mini-alert-notification-v1.svg.html` |
| mini-working / mini-typing | `states/mini-typing-thinking-left-eye-v1.svg.html` | `../wip/mini-typing-thinking-left-eye-v1.svg.html` |

## Shared Assets

| Asset | File | Source |
|---|---|---|
| V2 soft-rubber-white static reference | `library/draft-rubber-white.svg` | `../library/draft-rubber-white.svg` |
| Eye shape library | `library/eye-shape-library.svg.html` | `../library/eye-shape-library.svg.html` |
| Cloud ballification reference | `library/cloud-morph-explore.svg.html` | `../library/cloud-morph-explore.svg.html` |
| Paper plane reference | `library/paper-plane-v9-cloudling.svg.html` | `../library/paper-plane-v9-cloudling.svg.html` |
| Sleep mask (a sleeping part) | `library/sleep-mask.svg` | `../library/sleep-mask.svg` |

## Notes

- The white Cloudling states already include the light-background edge adaptation system.
- The 404 error state deliberately keeps the storm cloud material and does not wrap the white Cloudling body.
- Recorded preference: keep the strong original concept, then polish inside it. Don't replace the code eyes, the magnifier code flow, or notification's strong energy with generic minimal motion.
- `states/typing-code-eyes-v2.svg.html` is a rejected direction: too much redesign, over-regularized, weakening the original typing's personality.
