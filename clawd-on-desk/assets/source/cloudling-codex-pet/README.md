# Cloudling Experiments Directory

Implementation route: **all-SVG + JS driven** (locked 2026-04-26; see the integration section of the root `CLAUDE.md`). The existing demos become production code after fine-tuning.

## Latest Confirmed Content In `confirmed/`

`confirmed/` is the current clean delivery surface: confirmed states all live in `confirmed/states/`, shared assets in `confirmed/library/`. The root, `wip/`, and `library/` directories keep the original polishing locations and historical context and are not the sole entry point.

Confirmed on 2026-04-27 (polish):

- **`confirmed/states/thinking-lens-code-v2.svg.html`** — the polished thinking. Keeps "code running inside a magnifying glass" but switches to a light glass lens + a code scan flowing inside it; removes the center pulse circle, the transit curve, and the blink rectangle patch.
- **`confirmed/states/typing-original-polish-v2.svg.html`** — the polished typing. Keeps the original 190° stuttering rotation, random code eyes, and angular-velocity coupling; only fine-tunes the glyph line weight/proportions, token weights, and the 90ms soften.
- **`confirmed/states/notification-alert-polish-v2.svg.html`** — the polished notification. Keeps the strong alert and shake but switches to a warm shattered impact arc + rim flash; removes the overhead badge / exclamation bubble.

Confirmed on 2026-04-28 (transitions):

- **`confirmed/states/idle-to-sleeping-v1.svg.html`** — the confirmed idle → sleeping transition. After the day/night toggle fades in, a Mario bump triggers, and the cloud baby progressively flattens and rebounds from the 1.39s contact point; it uses the original `CLOUD_D` outline sampling for the soft-body morph, drops the pull-cord triangle and the collision line, and ends by putting on the cap and eye mask to enter sleeping.
- **`confirmed/states/carrying-eat-cloud-v5.svg.html`** — the confirmed carrying / eating-clouds. Differently sized food clouds enter along the edge, Cloudling's side bulges outward to wrap and quickly assimilate them, and once merged it smiles and springs back with a *duang*.
- **`confirmed/states/happy-burst-white-rainbow-ring-v6.svg.html`** — the confirmed polished happy burst. A white runner / soft rainbow energy ring, keeping Cloudling's body as the primary visual.
- **`confirmed/states/happy-burst-rainbow-ring-v5.svg.html`** — the confirmed colored rainbow-ring happy burst, kept as a comparison against V6's more restrained direction.

Confirmed on 2026-04-29 (states):

- **`confirmed/states/conducting-task-sparks-v5.svg.html`** — the confirmed conducting. 4 fairy-tale four-pointed task sparks are called out one by one by the cloud baby's gaze, brightened, and moved into place; V5 is the final version — V6's converging/ballification direction is not the final draft.
- **`confirmed/states/building-shapeshift-loop-v1.svg.html`** — the confirmed building. Cloud baby → terminal → module blocks → monitor → colorful M envelope → smiling cloud baby, on a loop; each change begins with a blink, the shape swaps while the eyes are closed, then they open and settle.
- **`confirmed/states/sweeping-context-cards-orbit-loop-v1.svg.html`** — the confirmed sweeping. Transparent context cards enter from the left, pass horizontally in front of the cloud baby, then cut behind it and stack neatly; after three cards the stack compresses and fades out, while the cloud baby keeps breathing and eye tracking.
- **`confirmed/states/idle-to-dozing-soft-slump-v1.svg.html`** — the confirmed idle → dozing transition. Normal idle capsule eyes → two half-closed nods with the eyes reopening → a natural closed-eye thin-slit transition → a soft slump downward into a nap; default rhythm 9.03s, with light breathing and timing/body tuning sliders.

Confirmed on 2026-04-30 (transitions):

- **`confirmed/states/dozing-to-sleeping-v1.svg.html`** — the confirmed dozing → sleeping transition. A slow inhale back to round during the nap hold, the sleep cap settles gently, the eye mask slides down and takes over eye closure, and the final frame aligns with the first frame of `sleeping-loop-v1`.
- **`confirmed/states/sleeping-to-idle-v1.svg.html`** — the confirmed sleeping → idle transition. The day/night toggle switches gently from night back to day, with short scattered lines hinting at waking; the eye mask slides off to the upper right and the sleep cap to the upper left, revealing closed eyes (referencing dozing) that then open into idle capsule eyes, with the final frame aligned to `idle-follow`.
- **`confirmed/states/dozing-loop-v1.svg.html`** — the confirmed dozing / nap loop. A soft-slumped closed-eye hold + a clear breathing round-out/slump-back + a low-frequency deep-sleep nod; no hat, eye mask, or Z's.

Confirmed on 2026-04-30 (Mini Mode):

- **`confirmed/states/mini-crabwalk-soft-scoot-v1.svg.html`** — the confirmed mini-crabwalk. Not the final mini standby state, but the soft-bouncy travel animation as the window moves toward the screen edge when entering Mini Mode from the right-click menu. Inside the SVG the body only does a small scoot / hop / squash + a light roll angle; the three small dust clouds behind it keep the V1 character and have been fixed for light-mode readability.
- **`confirmed/states/mini-idle-follow-b-v1.svg.html`** — the confirmed mini-idle. Option B: a visible center pull-in + forward-facing eyes, with the motion reusing normal idle's tracking / breathing / blinking / eye-color flow / distance scale. The final file keeps the complete Cloudling with no built-in crop lines or ghost.
- **`confirmed/states/mini-enter-roll-in-v1.svg.html`** — the confirmed mini-enter. A simple roll in from beyond the screen edge + a soft-bounce settle + eyes opening into mini-idle B; the start point shows nothing at all in the WIP crop simulation, and the final file keeps the complete Cloudling.

Confirmed on 2026-05-01 (Mini Mode):

- **`confirmed/states/mini-happy-full-ring-v1.svg.html`** — the confirmed mini-happy. Back to the V1 complete full-ring completion feedback: white-core runner + rainbow ring + a few sparkles, with locked parameters duration 3.6s / ringPower 1.25 / edgeBias 0.30 / bounce 0.040. The final file keeps the complete Cloudling with no built-in crop lines or ghost.
- **`confirmed/states/mini-alert-notification-v1.svg.html`** — the confirmed mini-alert. The punchy WIP tier was chosen, keeping the strong shake + warm shattered impact arc + rim flash; locked parameters duration 2.6s / shakeAngle 16deg / shakeFreqHz 7Hz / jumpY 0.52 / squash 0.046 / pulseScaleEnd 1.62 / rimPower 1.12. The final file keeps the complete Cloudling with no built-in crop lines or ghost.
- **`confirmed/states/mini-peek-hover-pose-v1.svg.html`** — the confirmed mini-peek. The runtime handles the 25px / 200ms window peek-out; the SVG morphs the eyes on hover from the mini-idle baseline (2.20×4.65, centers 7.75/12.15) to the normal idle-follow baseline (2.60×5.00, centers 9/15) plus a decaying *duangduang* body rebound. Locked parameters eyeReturnDur 0.24s / idleEyeMax 0.50 / settleTx -0.22 / settleScale 1.012 / duangPower 1.16 / duangDur 1.12s / rimPower 1.30. The final file keeps the complete Cloudling with no built-in crop lines or ghost.
- **`confirmed/states/mini-enter-sleep-closed-in-v1.svg.html`** — the confirmed mini-enter-sleep. A closed-eye entrance under DND, reusing mini-enter's fully-hidden start point and duration probe but switching to a light slide-in + a small drowsy settle. Locked parameters duration 1.45s / startX 15.8 / rollDeg 8deg / overshoot 0.55 / squash 0.035 / eyeDrop 0.12. The final file keeps the complete Cloudling.
- **`confirmed/states/mini-sleep-closed-breath-v1.svg.html`** — the confirmed mini-sleep. The DND mini sleep loop, picking up from mini-enter-sleep's final frame; low-frequency breathing + deep-sleep nodding + a zzz lifecycle on the left, with locked parameters period 6.4s / breath 0.050 / nodDepth 0.40 / zSize 1.90 / zStart 1.40,9.25 / zInterval 2.05s. The final file keeps the complete Cloudling.
- **`confirmed/states/mini-typing-thinking-left-eye-v1.svg.html`** — the confirmed optional mini-working / mini-typing state. It reuses thinking's magnifier code flow, with the lens fixed on the left eye and enlarged to 1.14, the right squinting eye moved to the lens edge, continuous pure-code changes inside the lens, and an occasional light blink of the lower eye. The final file keeps the complete Cloudling with no built-in crop lines or ghost.

## Locked States (the confirmed integration list)

Open them in a browser to see the locked values. Detailed final specs are in `docs/cloudling/specs/`; overall progress is in `docs/cloudling/state-progress.md`.

- **`confirmed/states/idle-follow.svg.html`** — idle (eye-follow), mouse tracking + distance scale + flowing gradient. ✅ Locked 2026-04-25, V3 stroke upgrade 2026-04-26
- **`confirmed/states/long-idle-cloud-bush-peek-v1.svg.html`** — idle-reading / long-idle, a two-layer warm cloud barrier + alternating peeks + a question mark. ✅ Locked 2026-04-28
- **`confirmed/states/typing-original-polish-v2.svg.html`** — typing, a low-intrusion polish of the original code eyes: 190° stuttering rotation + 8 stroked code-symbol tokens + two-eye mutual exclusion. ✅ Polish locked 2026-04-27
- **`confirmed/states/thinking-lens-code-v2.svg.html`** — thinking, a light glass magnifier + a code scan flowing inside the lens + a left-right eye cycle. ✅ Polish locked 2026-04-27
- **`confirmed/states/notification-alert-polish-v2.svg.html`** — notification, a warm shattered impact arc + a hard shake + rim flash, with no badge / exclamation bubble. ✅ Polish locked 2026-04-27
- **`confirmed/states/carrying-eat-cloud-v5.svg.html`** — carrying / eating clouds, a side bulge that wraps + fast assimilation + a *duang* rebound. ✅ Locked 2026-04-28
- **`confirmed/states/happy-burst-white-rainbow-ring-v6.svg.html`** — happy burst / attention, a white runner / soft rainbow energy ring + a closing smile. ✅ Polish locked 2026-04-28
- **`confirmed/states/conducting-task-sparks-v5.svg.html`** — conducting, 4 task sparks called into place by the gaze + body breathing/light sway/soft morph. ✅ Locked 2026-04-29
- **`confirmed/states/building-shapeshift-loop-v1.svg.html`** — building, the cloud baby transforms continuously into a terminal/module/monitor/colorful M envelope, using a blink to bridge each shape change. ✅ Locked 2026-04-29
- **`confirmed/states/sweeping-context-cards-orbit-loop-v1.svg.html`** — sweeping / PreCompact, horizontal context cards pass in front of the cloud baby and stack behind it; after 3 cards the stack compresses and fades out. ✅ Locked 2026-04-29
- **`confirmed/states/cloud-plane-orbit-explore.svg.html`** — juggling / bold easter-egg slot 2, a paper plane orbiting like an asteroid. ✅ Locked 2026-04-26, reused as juggling on 2026-04-29
- **`confirmed/states/error-thundercloud-loop-v9-tuned.svg.html`** — error / 404, a stable diffuse storm cloud + C eyes + towel-wring flattening + synchronized rain. ✅ Locked 2026-04-26
- **`confirmed/states/sleeping-loop-v1.svg.html`** — sleeping, cap + eye mask + a three-layer loop of breathing / cap sway / Z's. ✅ Locked 2026-04-28
- **`confirmed/states/idle-to-sleeping-v1.svg.html`** — the idle → sleeping transition, a day/night toggle Mario bump + original-outline soft-body flatten and rebound + the sleeping outfit as a finale. ✅ Locked 2026-04-28
- **`confirmed/states/idle-to-dozing-soft-slump-v1.svg.html`** — idle → dozing, two half-close/reopen cycles simulating a real person nodding off, then a natural eye close followed by a soft downward slump, with light breathing preserving the sense of life. ✅ Locked 2026-04-29
- **`confirmed/states/dozing-loop-v1.svg.html`** — dozing / nap loop, where the cloud outline, overall scale/sink, closed-eye arcs, and halo all share the work of conveying breathing. ✅ Locked 2026-04-30
- **`confirmed/states/dozing-to-sleeping-v1.svg.html`** — dozing → sleeping, a slow inhale back to round during the nap hold, then the sleep cap/eye mask settle naturally, with the final frame joining the sleeping loop. ✅ Locked 2026-04-30
- **`confirmed/states/sleeping-to-idle-v1.svg.html`** — sleeping → idle, the day/night switch returns to day, the eye mask/sleep cap slide away, and the body's closed eyes are revealed and open into idle capsule eyes. ✅ Locked 2026-04-30
- **`confirmed/states/mini-crabwalk-soft-scoot-v1.svg.html`** — mini-crabwalk / soft-bouncy edge scooting, accompanying the shell's horizontal move to the screen edge when entering Mini Mode from the right-click menu; V1's three dust clouds + the same wide-eye variation as long-idle. ✅ Locked 2026-04-30
- **`confirmed/states/mini-idle-follow-b-v1.svg.html`** — mini-idle / edge standby, option B's forward-facing pulled-in eyes + eyeMax 1.85 / maxRotDeg 13 / distMaxScale 1.09 / flowAmp 4.0 / recenter 0.15s; cropping is the runtime window layer's job. ✅ Locked 2026-04-30
- **`confirmed/states/mini-enter-roll-in-v1.svg.html`** — mini-enter / edge entrance, from fully hidden to a roll-in settle, duration 1.25s / startX 15.8 / rollDeg 28 / overshoot 1.2 / squash 0.07 / eyeOpen 0.64. ✅ Locked 2026-04-30
- **`confirmed/states/mini-peek-hover-pose-v1.svg.html`** — mini-peek / hover peek-out reaction. The runtime does the 25px / 200ms peek-out; the SVG morphs the eyes over 0.24s from the mini-idle baseline to normal idle-follow eye shape/spacing plus a 1.12s *duangduang* body rebound: mini eye 2.20×4.65 centers 7.75/12.15 -> idle eye 2.60×5.00 centers 9/15, settleScale 1.012 / duangPower 1.16. ✅ Locked 2026-05-01
- **`confirmed/states/mini-enter-sleep-closed-in-v1.svg.html`** — mini-enter-sleep / DND closed-eye entrance, from fully hidden to a light closed-eye slide-in, duration 1.45s / rollDeg 8deg / overshoot 0.55 / squash 0.035. ✅ Locked 2026-05-01
- **`confirmed/states/mini-sleep-closed-breath-v1.svg.html`** — mini-sleep / DND edge sleep loop, whose first frame joins mini-enter-sleep's last, breath 0.050 / nodDepth 0.40 / zzz lifecycle on the left. ✅ Locked 2026-05-01
- **`confirmed/states/mini-happy-full-ring-v1.svg.html`** — mini-happy / completion feedback, the complete full-ring V1 + duration 3.6s / ringPower 1.25 / edgeBias 0.30 / bounce 0.040; cropping is the runtime window layer's job. ✅ Locked 2026-05-01
- **`confirmed/states/mini-alert-notification-v1.svg.html`** — mini-alert / notification, a punchy hard shake + warm shattered impact arc + rim flash, duration 2.6s / shakeAngle 16deg / jumpY 0.52 / squash 0.046. ✅ Locked 2026-05-01
- **`confirmed/states/mini-typing-thinking-left-eye-v1.svg.html`** — the optional mini-working / mini-typing state, thinking's magnifier fixed on the left eye + a pure code flow + a light blink of the lower eye, lensScale 1.14 / rightEyeX 14.85 / sweep 1.72s / codeSteps 9. ✅ Locked 2026-05-01
- **`confirmed/states/drag-react-v3.svg.html`** — drag reaction, a center spin wobble + breathing + ＞＜ eyes. ✅ Locked 2026-04-29

## `library/` — Cross-State Shared Assets

**Look here first** when polishing a new state; don't reinvent things.

- **`eye-shape-library.svg.html`** — 14 eye shapes (6 emotional: capsule/smile/laugh/closed-eye line/dot/X · 8 code symbols: `> < _ : = + / \`). Rejected: hearts/stars (too emoji).
- **`cloud-morph-explore.svg.html`** — cloud ballification morph exploration, with the **t=70% sweet spot locked in** (paired with easter-egg slot 2). Cross-state visual principle: a 70–90% morph near-shape is more refined than a 100% perfect shape.
- **`draft-rubber-white.svg`** — the static reference for the final V2 visual (no animation, soft-rubber white + purple-blue bean eyes).

## `wip/` — In Progress / Historical Backups

- **`cloud-plane-orbit-explore.svg.html`** — the cloud ballification + paper-plane asteroid orbit tuning demo. A pure orbit loop; 鹿鹿's parameters: rx 17.8 / ry 4.9 / tilt -13 / start 0 / rotOffset 123 / clear blue-purple. A short trail hints at the orbit, the left/right endpoints relax into cloud shape while the front/back passes ballify, the paper plane does a pseudo-3D flip, and the idle eye flow + blinking are preserved.
- **`notification-pulse-explore.svg.html`** — the 2026-04-26 notification version. Keeps the original ABC rhythm: A slow diffusion, B 6Hz shake + dense short arcs, C settle. Superseded on 2026-04-27 by the polished `confirmed/states/notification-alert-polish-v2.svg.html`.
- **`error-thundercloud-loop-v9-tuned.svg.html`** — the source / tuning backup for the locked 404 error. The integrated file has been promoted to `confirmed/states/error-thundercloud-loop-v9-tuned.svg.html`. Defaults come from 鹿鹿's screenshots: 4.0s loop, wring starting at 0.53, flatten time share 0.60, breathing amplitude 0.070, 8 rain lines, rain-line slant 0.40. It keeps v8's stable material so the storm cloud's color/opacity doesn't flicker during heavy rain.
- **`error-thundercloud-loop-v1~v8*.svg.html` / `error-thundercloud-*.svg`** — the 404 storm cloud exploration process: static breakdown cloud, the no-lightning direction, the towel-wring loop, v6 smoothed rain lines, the v7 rain-curtain comparison, and v8's frozen material for diagnosing flicker.
- **`paper-plane-face-debug.svg.html`** — a standalone page for debugging the paper plane's faces. Vertices A–F / faces P1–P5 are labeled with checkbox/solo controls; P3 (backFace) was judged redundant and is off by default.
- **`thinking.svg.html`** — the temporary home of the locked thinking v5; to be promoted to root during a future cleanup.
- **`thinking-magnifier-static.svg.html` / `thinking-v3-clip-backup.svg.html` / `thinking.svg.v4-lid-blink.html`** — static drafts and historical backups from the thinking lens direction, used to trace the v5 decision.
- **`sleeping-decoration-explore.svg.html`** — sleeping (outfit route A: cap + pillow variants, pure outfit with no particles; signed off by 鹿鹿 on 2026-04-26).

## `_archive/` — Historical Archive

| Subdirectory | Contents | Value |
|---|---|---|
| **early-static/** | Drafts from before the V2 visual was final (flat-white / cloud-explorer / preview screenshot) | The visual decision history |
| **exploration/** | idle's wrong turns (the eye "huh?" reaction / a 4-cell body breathing / the path-normal-noise "ghost") | Lessons learned — see why those directions were rejected |
| **canvas-prototype/** | The idle Canvas tuning version (rotate+scale Canvas) | The "tuning ≠ final delivery" division-of-labor lesson |
| **svg-iteration/** | Early SVG versions (idle V1/V2, typing V1/V2/V3) | State iteration records (wrong turns archived rather than deleted) |
| **happy/** | The 4 explorations from polishing happy (arc-eye lock-in / spaces B/D / the 4-color pick / cumulative rhythm vs. ripple) | happy's decision history; all 4 comparison demos still run |

## Key Decision History (cross-state meta-lessons)

Meta-lessons distilled after locking several states, applicable to polishing any state:

1. **Describing rhythm abstractly is useless — you have to see it move** — after 鹿鹿 said "I can't picture it", we immediately built moving comparison demos. Rhythm can only be watched, not described (a happy meta-lesson)
2. **A rushed feel comes from structure, not total duration** — V1 (4 beats, 2.2s) felt too fast because the ending crammed in 3 things; V4 (7 beats, 2.0s) is the same length and perfect. Duration is coupled to structure — don't start by adjusting duration (a happy meta-lesson)
3. **Lively ≠ jittery** — a slow 4–8s period + a subtle 5–10% amplitude + eye-led body response. The soft-rubber white material is especially unforgiving of high-frequency jitter: anything at 1Hz+ looks manic (an idle / arc-eye meta-lesson)
4. **Tuning ≠ final delivery** — the STLabs Canvas toolchain is great as a **tuning tool** (to dial in the locked numbers); once tuned, port to SVG. That's the division of labor (an idle meta-lesson)
5. **Token / visual element selection must consider visual semantics, not just geometry** — `{ }` was rejected as "too comical", clashing with the Apple-esque refinement; `*` was rejected because "4 dense lines look busy". Consistent with the Apple-refinement principle (a typing / eye-shape-library meta-lesson)
6. **A 70–90% morph near-shape is more refined than a 100% perfect shape** — validated by ballification at t=70%. Any future morph-type motion (topological squeeze / 404 / yawn) should try 70–90% first rather than defaulting to 100% (a cross-state principle, already written into the CLAUDE.md constitution's §2 footnote)
7. **Debug material animation and motion animation separately** — the 404 heavy-rain flicker wasn't purely a rain-line problem; synchronized jumps in the storm cloud's color/opacity/filter also cause screen flicker. Freeze the material first, keep only the deformation and rain intensity, then decide whether to restore the color changes.
8. **When the rhythm is right, don't rewrite the timeline** — notification's original ABC rhythm held up; the failure was in the visual language. Keeping the strong alert and shake while polishing the visuals from "broadcast waves / badge" into a warm shattered impact arc + rim flash was far safer than redoing the animation.
9. **鹿鹿's preference: polish over rework** — the rejected `typing-code-eyes-v2` proved that over-regularizing strips the original's personality. The right answer is to keep the interesting premise (code eyes / code running in a magnifier / a strong alert) and fix line weights, materials, weights, and superfluous decoration inside it.
