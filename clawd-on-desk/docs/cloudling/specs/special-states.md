# Special / Long-Idle State Specs

### 404 error final spec ⭐ locked 2026-04-26 (bold easter-egg slot 1 / error state)

**Current locked file**: `experiments/codex-pet/confirmed/states/error-thundercloud-loop-v9-tuned.svg.html` (originally WIP: `experiments/codex-pet/wip/error-thundercloud-loop-v9-tuned.svg.html`). Key reference files: `error-thundercloud-no-bolt-v5-rain.svg` (static direction), `error-thundercloud-loop-v6-rain-smooth.svg.html` (rain-line smoothing), `error-thundercloud-loop-v8-stable-color.svg.html` (frozen material, used to diagnose flicker).

**Core semantics**: the little cloud isn't struck by lightning — it "breaks down into rain". The loop rhythm is: normal drizzle → squeezed flat like wringing a towel → the rain gets squeezed out and pours → the cloud slowly springs back → the rain eases off → next round. This is the state loop for error / heavy-error / 404, not a one-shot lightning-strike shot.

**Locked visuals**:
- The storm cloud is a **stable diffuse material**, not a glossy specular ball. There can be slight internal gradient flow, but only positional displacement — no color/opacity jumps.
- Lightning was removed in the end. The early v2/v4 lightning stole focus from the body and clashed with Cloudling's refined style.
- The eyes use the version-C soft X / breakdown eyes, keeping the purple-blue gradient and glow — don't draw them as empty eyeless sockets.
- Rain lines use the v6 double-copy smoothing approach, not the v7 rain-curtain approach. Currently `RAIN_COPIES = 2`: 8 rain lines produce 16 paths, using offset phases and a wide fade to reduce flicker.

**Default locked parameters** (the defaults when you open `error-thundercloud-loop-v9-tuned.svg.html`):

| Parameter | Value |
|------|-----|
| Total period | 4.0 s |
| Wring start position | 0.53 |
| Wring + spring-back duration | 0.66 |
| Share of time spent flattening | 0.60 |
| Flatten curve hardness | 0.95 |
| Breathing amount / speed | 0.070 / 1.00 |
| Towel-wring flatten amplitude | 0.088 |
| Flatten lateral expansion | 0.058 |
| Flatten sink | 0.30 |
| Spring-back overshoot / decay | 0.018 / 0.78 |
| Rain offset from the wring | 0.05 |
| Rain-follows-wring duration | 0.66 |
| Rain-peak curve hardness | 1.00 |
| Light / dark diffuse flow | 0.56 / 0.48 |
| Diffuse flow-band strength | 0.28 |
| Flow displacement / speed / softening | 4.1 / 1.25 / 0.50 |
| Flow acceleration feel during the wring | 0.55 (affects positional speed only, never color/opacity) |
| Rain-line count | 8 |
| Normal rain opacity / speed / length | 0.58 / 0.62 / 1.30 |
| Squeeze-out brightening / speed-up / lengthening | 0.34 / 0.82 / 1.60 |
| Rain-line slant | 0.40 |
| Eye darkening during the wring | 0.08 |

**Implementation notes**:
- `squeezeAt(phase)` is the main driver; `rainBurstAt(phase)` follows the same timeline and only uses `rainDelay` for a slight offset. Never let the heavy rain and the squeeze come apart.
- `flow = t / period * flowSpeed * (1 + squeeze * twistFlowBoost)`, but flow only drives small changes to `cx/cy/r/transform`. `core-stop-a/b`, `hard-shadow`, `blue-glow`, and `flowLight/flowDark/flowBand opacity` stay fixed to avoid screen flicker during the heavy-rain segment.
- The cloud's breathing is preserved, but the narrowing vertical distance during the towel-wring phase is the primary visual. The spring-back must be slower than the flatten, with the rain tapering off along with it.
- The `statusbar` + sliders are kept for further fine-tuning; if 鹿鹿 sends another set of screenshot values, edit `DEFAULTS` directly.

**Process lessons captured this round**:
1. "Bold" for the 404 doesn't have to mean lightning. What holds up better for Cloudling is the character breaking down itself, not an external effect stealing the scene.
2. A storm cloud must not have a glossy specular highlight — it reads as a ball. Use a stable diffuse material and express emotion through deformation and rain intensity.
3. Heavy-rain flicker is usually not just the rain lines; it can also come from synchronized changes to the cloud's color / opacity / filter. Build a frozen-material comparison version before continuing to tune parameters.
4. Loop animations need to be understood as story rhythm: normal rain → wring → downpour → slow spring-back. Don't drag out the drizzle segment.
5. The tuning page must be able to emit its default values. Once 鹿鹿 confirms via screenshot, freeze `DEFAULTS` immediately — don't keep parameters in your head.

### cloud-plane orbit final spec ⭐ locked 2026-04-26 (bold easter-egg slot 2 + reused as the juggling main state 2026-04-29)

**Current locked file**: `experiments/codex-pet/confirmed/states/cloud-plane-orbit-explore.svg.html` (it was in wip/ at commit `d0c4ff3` and has since moved into confirmed/states/). Supporting files: `experiments/codex-pet/confirmed/library/paper-plane-v9-cloudling.svg.html` + `experiments/codex-pet/wip/paper-plane-face-debug.svg.html`.

**Dual mapping** (signed off by 鹿鹿 on 2026-04-29):
- **Bold easter-egg slot 2** — a rarely triggered visual easter egg on long idle (its original role).
- **juggling main state** — corresponding to clawd's SubagentStart(1) event: 1 subagent working. A paper plane in orbit = 1 independent object circling Cloudling, which maps directly to "juggling 1 ball". It contrasts with conducting (V5, 4 task sparks) as a **1 vs 4+ event-magnitude pair**: 1 subagent → 1 object (the paper plane) in orbit, 2+ subagents → multiple task sparks being called into place. The same SVG file serves both mappings rather than starting a new one (the same reuse pattern as happy burst V6 doubling as attention).

**Core semantics**: the paper plane orbits Cloudling like a small asteroid. This is not a "plane flies in from the lower right → circles once → exits upper right" shot, but a seamlessly loopable orbiting easter egg. The plane's pivot always rides a tilted elliptical orbit, and Cloudling curiously contracts/relaxes according to the plane's orbital phase: **at the far left/right it looks more like a full cloud; when the plane passes close in front of or behind it, it looks more like a ball**.

**Default locked parameters** (the defaults when you open `cloud-plane-orbit-explore.svg.html`):

| Parameter | Value |
|------|-----|
| Total period | 5.2 s |
| Orbit rx / ry | 17.8 / 4.9 |
| Orbit tilt | -13deg |
| Start angle | 0deg |
| Paper-plane palette | `bluePractical` (shown as Blue in the UI) |
| Paper-plane size | 0.20 |
| Paper-plane global X / Y | 0.0 / 0.0 |
| Paper-plane direction correction | 123deg |
| Paper-plane pivot X / Y | 19.0 / 19.0 |
| Back-face scale / opacity | 0.71 / 0.65 |
| Flip compression | 0.85 |
| Far-side / near-side ballification | 8% / 60% |
| Target R | 7.0 |
| Eye tracking | 1.20 |

**Paper-plane geometry source of truth**:
- Reference file: `archive/stlabs-2026-04/deliverables/ticket-state-created.canvas.html` — not the colors and missing faces of the old `airplane-cheat` visual draft.
- Vertex names: `N(3,6)`, `TR(34,15.7)`, `MR(24,23)`, `C(20.6,29.5)`, `ML(20.1,25.6)`, `TL(6.7,32.2)`.
- Only 4 faces are kept: `bodyRight N-MR-C`, `bodyLeft N-ML-C`, `leftWing N-ML-TL`, `rightWing N-TR-MR`.
- **P3 / backFace `ML-C-TL` was judged redundant by 鹿鹿 — do not add it back.** If the plane looks "AI-generated" again or the face count looks off, open `paper-plane-face-debug.svg.html` to line up the numbered faces rather than guessing inside the animation.

**Orbit / deformation drivers**:
- `orbitDepth = sin(theta)` represents front/back depth; `orbitProximity = smoothstep(abs(orbitDepth))` represents whether the plane is passing close by.
- `morph = lerp(morphMin, morphMax, orbitProximity)`, currently `morphMin=8%`, `morphMax=60%`.
- At the far left/right (`abs(sin(theta)) ≈ 0`) the cloud is looser and more cloud-like; when the plane passes close in front or behind (`abs(sin(theta)) ≈ 1`) the cloud contracts and looks more like a ball.
- Do not drive ballification with `frontness`; `frontness` is only responsible for front/back layering, opacity, and trail visibility. The wrong turn this round was reading "near/far" as "front/back" — what 鹿鹿 actually wanted was "far left/right vs. beside the cloud's body".

**Paper-plane orientation / flipping**:
- The plane's **center pivot** rides the orbit, its nose points along the orbit tangent, plus a `direction correction = 123deg`. Don't just adjust the plane's bounding-box position, or the fuselage's center point will drift off the orbit.
- A pseudo-3D flip is required — rotating a single SVG isn't enough. The current approach cross-fades between top / under symbol sets driven by `orbitDepth`, and compresses local scaleY with `rollMinScale=0.85` at the flip boundary.
- The default palette is `bluePractical`: a blue-purple body with darker fold faces, more restrained than contrasting / Happy palettes and more consistent with Cloudling's main look.

**Orbit-line treatment**:
- Showing the full orbit line the whole time looks bad; showing nothing makes the orbiting unreadable.
- The final approach replaces the full orbit with a **short trail**: the trail sits behind the plane and swaps front/back layering with `frontness`, so viewers read the orbit without dirtying the frame.

**Eye requirements**:
- The eyes must strictly track the paper plane: tracking uses the vector from Cloudling's center to the plane's pivot directly, never weakened by quantities like `sidePass`.
- Keep the sense of life the eyes have in idle: the capsule blink compresses height / y / rx / ry rather than being a simple opacity change, and `eye-grad` keeps its y1/y2 flow at a 5.5s period with amplitude 4.
- Missing any one of eye tracking, blinking, or gradient flow makes the whole frame look dead — 鹿鹿 pointed this out explicitly before sign-off.

**Process lessons captured this round**:
1. The source geometry has to be right first. The paper plane was initially drawn from `airplane-cheat`, and both too few and too many faces went wrong; the right answer came from `ticket-state-created.canvas.html`.
2. For complex small objects, open a dedicated debug file with numbered faces first. 鹿鹿 could then simply say "P3 is redundant", which is far faster than guessing inside the full animation.
3. Visual semantics beat naive math. Ballification isn't "the closer to the front, the rounder" — it's "rounder when the plane is close beside the cloud's body".
4. Asteroid-style orbiting needs the pivot, tangent direction, front/back layering, and flipping to all work together; adjusting the rotate angle alone isn't enough.
5. Cloudling's eyes are the character's lifeline. Tracking, blinking, and gradient flow are infrastructure, not optional polish.

### long-idle cloud bush peek final spec ⭐ locked 2026-04-28 (long-idle easter egg / idle-reading candidate)

**Current locked file**: `experiments/codex-pet/confirmed/states/long-idle-cloud-bush-peek-v1.svg.html`. Historical exploration: `wip/long-idle-cloud-bush-peek-v1.backup-before-v2.svg.html` (before the script rewrite) + `wip/long-idle-cloud-bush-peek-v2-before-script-rewrite.svg.html` (the last version before the rewrite).

**Trigger scenario**: an easter egg for long periods of inactivity. It corresponds to the idle-reading slot in clawd's main mapping ("Idle (random) → Reading / patrol"), but Cloudling reinterprets it as a desk-pet comedy bit — "peeking out from behind a cloud" — rather than a reading / patrol routine. It's a looping animation: a 6.2s narrative cycle + a 1.0s gap = 7.2s per round, seamlessly loopable.

**Core semantics**: a two-layer warm cloud drifts in from the left and hides the cloud baby → the baby ducks behind it → it *whooshes* half its face out at the upper left while a question mark slowly rises in the empty space above its head → it ducks back → it *whooshes* out again at the upper right, scanning left, right, up and down and blinking twice → it ducks back → the warm clouds part left and right revealing the whole cloud baby → back to idle. The joke rests entirely on the cartoon-style alternating peeks + the question mark overhead, and **not** on ballification / bouncing / particles (deliberately distinct from the grammar of the other states).

**New visual asset — the two-layer warm cloud barrier**:
- Back layer: linear gradient `#FFE3CE → #FFD3B3 → #FFB89A` (warm orange), stroke `#E69E78` at 0.55w, soft glow + warm-shadow
- Front layer: linear gradient `#FFF1CE → #FCE3B0 → #F5C374` (warm gold, brighter and yellower than the back layer), stroke `#D9A04F` at 0.55w
- Each carries a highlight ellipse + a warm-hi radial gradient. The warm-cloud path is its own `warm-cloud-path`, completely different from the cloudling body's cloud-shape
- Barrier resting positions: back layer `(12 - barrierGap, barrierY)`, front layer `(12 + barrierGap, barrierY)`; defaults barrierGap=3.0 / barrierY=16.5 (below the cloud baby)
- Entrance start points: back layer `(3, barrierY)`, front layer `(4, barrierY)`. The start points stay inside the canvas to avoid a hard edge where the pet window is clipped; the back layer starts moving 0.18s before the front layer follows

**9-beat narrative timeline** (6.2s, at default values):

| # | Beat | Range | Duration | Main action |
|---|------|------|------|---------|
| 1 | warm-enter | 0.00 – 1.10s | 1.10s | The two warm cloud layers drift in from the left and close up; the cloudling's eyes track them from left to center, sinking slightly (hideTy) at the end |
| 2 | crouch-left | 1.10 – 1.45s | 0.35s | Squash-and-anticipation before the left peek (sx 1.085 / sy 0.885 / rot -1.5°) |
| 3 | peek-left | 1.45 – 2.35s | 0.90s | Whooshes out at the upper left (tx -8.5 / ty -4.5 / rot -12.5° + jitter) + curious wide eyes + a left-right scan + a question mark rising overhead |
| 4 | retract-1 | 2.35 – 2.75s | 0.40s | Ducks back, easeIn accelerating late (0–0.65 fast retract, 0.65–1 fully hidden) |
| 5 | crouch-right | 2.75 – 3.10s | 0.35s | Anticipation before the right peek, slightly softer than the left one |
| 6 | peek-right | 3.10 – 4.65s | 1.55s | Peeks out at the upper right and holds a beat longer: left → up → right → 2 blinks, with a subtle bodyCheck sway |
| 7 | retract-2 | 4.65 – 5.05s | 0.40s | Ducks back, same rhythm as retract-1 |
| 8 | cloud-fade | 5.05 – 5.85s | 0.80s | The warm clouds fade first, then the back layer drifts left and the front layer right (driftDistance 42, drift starts at q=0.18, fade q=0.08–0.48), revealing the cloudling |
| 9 | recover | 5.85 – 6.20s | 0.35s | A light eye sweep (left → right → center) back to idle, picking up breathing |

**Default locked parameters — DEFAULTS** (these are the out-of-the-box values):

| Parameter | Value | Notes |
|------|----|----|
| Total duration | 6.2 s | The 9 narrative beats, excluding the gap |
| Loop gap | 1.0 s | Returns to the idle state during the gap (static + micro-breathing) |
| Body breathing amplitude bodyBreath | 0.030 | Slightly larger than idle, more visible during a long idle |
| Outline slight rotation rimRotate | 1.5° | A very light sway of the whole cloudShape |
| Warm-cloud entrance speed warmSpeed | 1.00 | Time-scaling factor for the warm-enter beat |
| Warm-cloud peak opacity warmOp | 0.95 | Kept under 1.0 to retain a hint of transparency |
| Cloud-barrier horizontal offset barrierGap | 3.0 | Left/right offset between the front and back layers |
| Cloud-barrier vertical position barrierY | 16.5 | viewBox center is 12, so 16.5 puts it below the cloud baby |
| Sink-back center offset hideTy | 1.0 | How far the cloudling sinks while hidden |
| Peek rise peekTy | -4.5 | Upward offset while peeking |
| Peek horizontal offset peekTx | 8.5 | Left peek -8.5 / right peek +8.5 |
| Peek outline lean peekLean | 12.5° | Body tilt direction while peeking |
| Peek outline contraction peekScaleDip | 0.075 | Slight overall shrink while peeking |
| Curious widening eyeWiden | 0.19 | Eye-width multiplier once peeked out |
| Right-peek eye shift rightEyeOffsetX | 1.40 | Extra rightward eye offset on the right peek (reinforcing the curious look) |
| Right-peek eye lift rightEyeLift | 0.30 | Same, slightly upward |
| Question-mark size qSize | 1.00 | Scale of the overhead question mark |
| Question-mark horizontal offset qOffsetX | -6.0 | On the left peek the question mark sits upper-left (cloudling center + offset) |
| Question-mark overhead distance qOffsetY | -10.0 | Further above the head than you'd expect, to leave breathing room |

**Question-mark implementation notes**:
- Path `M -1.4 -1.6 Q -1.4 -3.0 0 -3.0 Q 1.4 -3.0 1.4 -1.6 Q 1.4 -0.6 0.4 0.0 Q -0.1 0.35 -0.1 1.3` + a bottom dot `circle r=0.44`
- The stroke uses the `eye-grad` purple-blue gradient (same color as the eyes), with a q-glow filter for soft light
- **Shown during the peek-left beat only** — the right peek no longer raises a question mark (the curiosity already reads, and repeating it kills the joke)
- No bouncing; it eases smoothly in and out (qOp eases from 0.22 up to 0.68, then fades out over 0.78–0.98) and drifts 1.05 → -0.55 (a light rise from below)

**Lessons from the decision history** (written down so we don't repeat them next time we polish a similar state):

1. **First introduction of a scene element** — the warm cloud is not a particle / costume / prop, it's an "independent scene element". The change-grammar table in CLAUDE.md §2 had no such category before; this is its first use. Future states of the "surrounded by some scenery / crawling through a hole / climbing a fence" type can follow this pattern: its own symbol + its own transform + a defined z relationship to the body
2. **Only two offset layers give the "bush" feeling** — a single warm cloud layer can't produce the sense of being hidden behind something. Two layers sandwich the cloudling between front and back z-index, so when it peeks the viewer reads "it came out from behind the cloud" rather than "it passed through the cloud"
3. **The left/right peek rhythm must not be symmetric** — peek-left 0.90s vs peek-right 1.55s: the second must be longer than the first. Symmetry kills the joke (it reads as mechanical repetition); asymmetry reads as "a first tentative look, then a second confirming one". 鹿鹿 confirmed this rhythm during tuning
4. **The question mark may only appear once** — the first one is "huh?"; a second one becomes "???" and tips from cute into over-confused. Restrict it to the peek-left beat and let the right peek express curiosity purely through scanning and blinking
5. **The gap is mandatory** — 7.2s per round is a long loop, and the 1.0s gap returns the frame to pure idle so viewers don't feel "this cloud never stops performing". The gap is what makes a long-idle easter egg work, and is what distinguishes it from continuously running loops like idle / typing
6. **bodyCheck is the core micro-motion of peek-right** — the extra 1.55s hold on the right peek can't be purely static. `bodyCheck = sin × wave × 0.16` adds a very subtle left-right body sway (the accompanying motion a real desk pet would have while looking around); without it, it looks dull

**How it lands in clawd**: SVG + JS driven (the all-SVG route for Cloudling, decided 2026-04-26). long-idle is a looping animation: 6.2s + a 1.0s gap = a seamless 7.2s round. When integrating into clawd, wrap it in the long-idle trigger condition (鹿鹿 to decide later whether it fires randomly after 60s or only after 30min).
