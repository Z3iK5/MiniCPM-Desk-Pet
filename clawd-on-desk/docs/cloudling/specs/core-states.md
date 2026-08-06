# Core State Specs

### idle (eye-follow) final spec ⭐ locked 2026-04-25

**Visuals**: soft-rubber white cloud + purple-blue bean eyes (V2 final). At render time the viewBox expands to `-12 -12 48 48` (the main geometry still lives in [0,24]; the surrounding whitespace is doubled to leave room for long-distance mouse behavior).

**Motion language**: whole-SVG `transform="rotate scale"` (no discrete paths, no noise). **The eyes drive the body's response**:
- Mouse inside the canvas: the eyes follow it 1:1 at constant speed (no easing, no "huh?" beat)
- The cloud follows the eyes: a lagged rotate (eye.x drives the cloud rotate, with delay)
- **The farther the mouse is from the cloudling → the more the whole thing scales up** (it actively "leans in to look", the lively little personality)
- Mouse leaves the canvas: eyes + cloud + scale all ease back to center

**Locked parameters** (these are the defaults when you open idle-follow.svg.html):

| Parameter | Value |
|------|-----|
| Breathing scale lower / upper bound | 0.96 / 1.00 |
| Breathing period | 5.0 s |
| Cloud rotate at full eye offset | 20° |
| Cloud-follows-eye lag (lerp/frame) | 0.20 |
| Max eye offset | 0.50 units |
| Eye re-center duration | 0.45 s |
| Flowing gradient period | 5.5 s |
| Flowing gradient amplitude | 4 units |
| Blink interval | 6.0 s ±20% |
| Blink duration | 160 ms |
| Distance-scale trigger onset | 6 units |
| Distance-scale saturation distance | 20 units |
| Distance-scale max factor | 1.15× |
| Distance-scale easing | 0.50 s |
| Eye glass stroke width | 0.08 |
| Eye glass stroke color / opacity | `#ffffff` / 0.70 |
| Cloud drop-shadow opacity | 0.18 (V3 darkened it from 0.22 to balance the white stroke's brightness) |

**How it lands in clawd**: SVG + JS driven (the all-SVG route for Cloudling, decided 2026-04-26). Real-time mouse following in idle is a natural fit for SVG + JS, and this is now the standard approach for every Cloudling state.

**Personality in practice**: "lively little thing" = a slow 4–8s period + a subtle 5–10% amplitude + eye-led motion + distance-driven scale leaning in (as if attracted). Not jittery, not exaggerated — exactly the right amount of liveliness.

**Lessons from the decision history** (written down so we don't repeat them next time we polish a state):
1. **idle is not a Canvas use case** — for simple rotate + scale + eye following, SVG beats Canvas outright. CLAUDE.md already said idle goes through SVG, but the actual code picked Canvas anyway (1 wrong turn)
2. **4 wrong directions** — rubber squash / floating / path-normal noise (which 鹿鹿 called "ghostly") → the right answer is whole-object rotate + scale (matching the official codex video). Looking at the official assets before writing demos would have saved all four
3. **The right use for the STLabs canvas toolchain** — it's great as a **parameter-tuning tool** (鹿鹿 dialed in the locked numbers with a Canvas demo, then ported them to SVG). **Tuning ≠ final delivery**; that's the division of labor

### typing final spec ⭐ polish locked 2026-04-27

**Current polish-locked file (2026-04-27)**: `experiments/codex-pet/confirmed/states/typing-original-polish-v2.svg.html`.

**2026-04-27 polish conclusions + 2026-05-02 tweak**: keep the original 190° stuttering rotation, code eyes, angular-velocity coupling, and two-eye mutual exclusion. Do not redo typing as a fixed-pair-glyph / small-beat version; `typing-code-eyes-v2.svg.html` was rejected by 鹿鹿 for being too orderly and stripping out the "actually typing" liveliness. On 2026-05-02 the raw random token pick was replaced with an A/B tier pseudo-random combination: tier A can linger, tier B only appears briefly during high-speed motion segments, and the stop / near-stop intervals force a return to tier A.

**Visuals**: soft-rubber white cloud + purple-blue code-symbol eyes (stroked version, same stroke + linecap=round + gradient as happy / eye-shape-library).

**Motion language**: **stuttering rotation + angular-velocity-coupled character switching + large breathing**:
- The cloud rotates counter-clockwise through a 4-phase loop (spin out → hold at the far end → spring back → hold at home)
- The eyes follow scale but not rotate (characters stay upright)
- Character switching is coupled to the outer ring's angular velocity — **tokens only change while it's spinning fast, never during a hold** (reading as "typing paused on a stutter")

**Token library** (8): `> < _ : = + / \` (`*`, `{`, `}` rejected — see the lessons below). **Two-eye mutual exclusion + combination tiers**: the two eyes are never the same at any moment, like real typing. On a switch, candidates are filtered through the left/right eye combination pool, then the next token is chosen with a deterministic pseudo-random.

**Combination tiers**:
- Tier A, allowed to appear frequently and linger: `<>`, `<=`, `>=`, `=>`, `=<`, `>_`, `<_`, `/_`, `_\`, `=/`, `=\`.
- Tier B, only appears briefly during high-speed motion: `:>`, `:/`, `:\`, `:_`, `+_`, `/+`, `\+`.
- Tier C, removed: `:=`, `:+`, `+:`, `++`, `::`, `><`, `/\`, `\/`.

**Stop rule**: the last 20% of the spin-out, the last 25% of the spring-back, and both the far and home holds allow tier A only. If the current combination isn't tier A when entering those intervals, it switches back to A immediately with the same 90ms soften.

**Locked parameters** (these are the defaults when you open `typing-original-polish-v2.svg.html`; the original main rhythm is preserved):

| Parameter | Value |
|------|-----|
| Character size EYE_SIZE | **1.40×** (scaled uniformly around the character's center; stroke follows) |
| Stroke weight (main: > < _) | 1.25 |
| Stroke weight (multi-line: = +) | 0.9 |
| Stroke color | `url(#eye-grad)` (coupled to the flowing gradient) |
| `:` render mode | fill (round dots), radius 0.78, spacing ±1.05 |
| Total rotation angle | 190° |
| Rotation direction | -1 (counter-clockwise) |
| Spin-out duration T_SPIN | 1.40 s |
| Overshoot | 8° |
| Far-end hold T_HOLD_FAR | 0.85 s |
| Spring-back duration T_BACK | 1.00 s |
| Home hold T_HOLD_HOME | 1.20 s |
| **Total period** | **4.45 s** |
| Breathing scale lower / upper bound | 0.94 / 1.05 |
| Breathing period | 1.60 s |
| Switch threshold (left / right eye) | 96° / 96° (accumulated rotation) |
| Switch jitter | ±25 %, using a deterministic pseudo-random |
| Flowing gradient period | 3.0 s |
| Flowing gradient amplitude | 4 units |

**Lessons from the decision history** (written down so we don't repeat them next time we polish a state):
1. **v3 crashed on solid fill + inner shadow** — the characters read as emoji-like blocks, inconsistent with happy's round-capped arc-eye stroke style. **Right answer: stroke-only + linecap=round** (the same approach the eye-shape-library locked in for code symbols)
2. **`*` asterisk rejected** — the dense 4-line crossing looks busy even at stroke 0.7 and doesn't match the other clean tokens (same logic as the heart/star rejection)
3. **`{` `}` curly braces rejected** — tried adding them; 鹿鹿 said "too comical, loses the refinement". Curly braces read as more "friendly/cartoonish" than `>` `<` `=`, clashing with Cloudling's Apple-esque refinement. The single-line `/` `\` slashes don't have this problem — clean and unemotive. **Lesson: a token isn't judged only on whether the geometry draws well, but on whether its visual semantics match the overall style**
4. **Character size needs its own knob** — characters look small inside a 24×24 viewBox; 1.20× still wasn't enough, 1.40× is right. The upper bound is limited by the 6-unit eye spacing, and 1.40× is close to that limit
5. **Angular-velocity-coupled switching ≠ constant-rate switching** — switching integrates over rotation angle and doesn't fire during holds, which is what makes it read as "typing paused on a stutter". A 96°/switch threshold means 1–2 switches per rotation, a frequency that's lively without being busy
6. **Two-eye mutual-exclusion rule** — when switching a token, exclude both its own previous frame and the other eye's current token. Identical eyes look dull/symmetrical; mutual exclusion is visually livelier and reads more like "actually typing" (鹿鹿's words).
7. **Pure random combinations hit ugly pairs** — 2026-05-02 tweak: `pickToken(side, prev, otherEye, aOnly)` first finds candidates from the A/B combination pools that form a legal pair with the other eye, then picks pseudo-randomly. This preserves the original liveliness while filtering out combinations like `:=`, `:+`, `++`, `><`, `/\`, `\/`. The stop and near-stop intervals use `settleToA()` so any frozen frame only shows tier A.

**How it lands in clawd**: SVG + JS driven (the all-SVG route for Cloudling, decided 2026-04-26). The current integration should use `confirmed/states/typing-original-polish-v2.svg.html` directly; no frame export needed. typing is a looping animation with a seamless 4.45s cycle.

### thinking final spec ⭐ polish locked 2026-04-27

**Current polish-locked file (2026-04-27)**: `experiments/codex-pet/confirmed/states/thinking-lens-code-v2.svg.html`.

**Historical baseline files**: `experiments/codex-pet/wip/thinking.svg.html` / `experiments/codex-pet/confirmed/states/thinking.svg.html` (v5).

**Visuals / motion language**: the "code running inside a magnifying glass" idea is preserved, but the 2026-04-27 polish replaced the big grey ring + large tokens with a light glass lens and a code scan flowing inside it. The lens still sweeps along an arc between the two eyes; the cloud tilts slightly while the eyes stay upright. During focus, 3 rows of small glyphs / scan light appear inside the lens, and at the end it returns to the capsule and blinks twice.

**Removed on 2026-04-27**:
- The center pulse circle: it reads as an inexplicable ball / anchor point.
- The transit center curve: it reads as a lens defect.
- The pale blink cover block: inside a transparent lens it exposes a rectangular patch; replaced with a clipped capsule + closed-eye line.

**Locked parameters**: the default slider values in `thinking-lens-code-v2.svg.html` are authoritative. Key current numbers: total period 6.0s, fixate/slide ratio 3.00, rotate amplitude 7.0°, scale high/low 1.10 / 1.00, lens arc height 1.15, float 0.12 / 3.1s, code scan 0.78s, acceleration strength 1.65, capsule blink 0.22s ×2.

**Status record**: 鹿鹿 signed off on the thinking concept on 2026-04-26, and on 2026-04-27 confirmed `thinking-lens-code-v2` looks better. Do not remove the magnifier/code flow later — only keep polishing within this visual language.

### notification final spec ⭐ polish locked 2026-04-27

**Current polish-locked file (2026-04-27)**: `experiments/codex-pet/confirmed/states/notification-alert-polish-v2.svg.html`.

**Historical baseline files**: `experiments/codex-pet/wip/notification-pulse-explore.svg.html` / `experiments/codex-pet/confirmed/states/notification-pulse-explore.svg.html`. Old backup: `experiments/codex-pet/wip/notification-pulse-v1-rings-backup.svg.html`.

**Core semantics**: notification means "a task arrived and the little cloud got jolted by the alert sound" — not a radar bullseye / magic circle / head decoration. 鹿鹿 confirmed notification must be a strong, clearly visible alert; the problem was never "too noisy" but that the visual language must not look like an external UI bubble or a radar broadcast.

**Locked rhythm**:
- Total period `2600ms`, A/B/C = `0.22 / 0.50 / 0.28`.
- Segment A: warm-color pre-alert. Segment B: 7Hz hard shake + a double-ping shattered impact arc. Segment C: afterglow settling.
- Do not weaken this strong alert and shake. Only minor tweaks to visual intensity and local parameters are allowed from here.

**Locked visuals**:
- The pulse changed from broadcast-style long left/right arcs to a **warm shattered impact arc** (`path` arc, round linecap, soft glow). The body must remain the primary visual; the warm color is only responsible for alert intensity.
- No notification badge / exclamation bubble / small ball above the head. 鹿鹿 explicitly gave the feedback that "a bubble over its head looks bad"; the pet's own shake + warm impact is already eye-catching enough.
- In segment B the eyes stay Cloudling's capsule bean eyes — clearly widened, but not switched to `><`.
- Keep the cloud's `rim flash`; it reads more like Cloudling itself being hit by the notification than a badge does.

**Current default key parameters**:

| Parameter | Value |
|------|-----|
| Total period | 2600 ms |
| A / B share | 0.22 / 0.50 |
| Shake amplitude / frequency | 14deg / 7Hz |
| Micro-hop / squash | 0.46 / 0.040 |
| micro / macro scale | 0.034 / 0.060 |
| A / B arc lifetime | 760ms / 520ms |
| Arc final scale | 1.54 |
| Arc stroke / glow | 0.76 / 0.36 |
| Arc birth radius | 8.9 |
| Eye widening | 0.22 |

**Process lessons captured this round**:
1. "The rhythm is right" doesn't mean the visuals are right. Keeping the timeline and redoing only the visual grammar is the cheapest way to iterate.
2. The semantics of notification hold up through Cloudling's own shake + warm impact; no badge over the head is needed. Don't casually stick small objects onto Cloudling's silhouette.
3. Library eyes like `><` are not a universal excitement symbol; inside notification they look like a button/character and steal Cloudling's own refinement.

### carrying (eating clouds) final spec ⭐ locked 2026-04-28

**Current locked file (2026-04-28)**: `experiments/codex-pet/confirmed/states/carrying-eat-cloud-v5.svg.html`.

**Core semantics**: Cloudling has no mouth, so "eating a cloud" cannot be expressed with mouth lines / biting / suction lines. The right answer is soft-body edge absorption: a small food cloud attaches to the side, Cloudling's side bulges outward into a temporary puff that wraps around it, the food cloud assimilates into the body color, and after the bulge releases it smiles and springs back with a *duang*.

**Motion language**:
- A mirrored two-bite loop with a total period of `4.5s`: the right food cloud enters from the upper right first, then the left food cloud enters from the lower left.
- The food clouds differ in size: right cloud factor `1.08`, left cloud factor `0.82`. Both use the white-blue food-cloud gradient to avoid v3's greyish hard-block look.
- Before contact the food cloud is on the background layer; after contact it switches to the body surface layer so it stays visible.
- The body does not dent inward to hide the small cloud — the contact side bulges outward and wraps it. The wrap window must be short: v5 `T_SWALLOW_END = 1.24`, wrapped at about 1.08s, visibly merging from 1.16s, merge complete at 1.24s and the smile begins, spring starts at 1.30s.
- The spring must happen after full absorption, never at the instant of contact — otherwise it reads as "bumped into something".

**Locked parameters**:

| Parameter | Value |
|------|-----|
| Total period `T_CYCLE` | 4.5 s |
| Food entrance / launch / contact / merged / re-center | 0.00 / 0.55 / 1.00 / 1.24 / 1.95 s |
| spring amp / freq / damping / duration | 0.16 / 4.0Hz / 5.0 / 0.65s |
| Food start X / edge X / Y | 24 / 13.5 / 12 |
| Right / left cloud factor | 1.08 / 0.82 |
| Wrap strength | 0.90 |
| Bulge distance / assimilation closeness | 1.55 / 1.2 |
| Assimilation horizontal squeeze / vertical bulge | 0.64 / 1.16 |
| Intercept X / diagonal Y coupling | 5.0 / on |

**Lessons from the decision history**:
1. **Denting inward = hiding, not eating** — v2's logic dented the edge inward and shrank the small cloud into the hole, which read as hiding. The primary visual for "wrap-and-eat" must be the side bulging outward into a temporary puff.
2. **The food cloud must not disappear behind the body after contact** — v1 put the food cloud behind the body, so keyframes 0.95–1.08s were simply covered up, leaving only an abrupt smile/spring. After contact it must switch to the surface layer.
3. **The color must be close to the body but still distinguishable** — a greyish food cloud looks like a foreign object; too white and it vanishes entirely. The v4/v5 white-blue gradient + faint rim is the current balance.
4. **The wrapped pause must be short** — holding it too long reads as stuck. v5 moved "merge complete" from 1.34s up to 1.24s, keeping the readable moment while avoiding drag.
