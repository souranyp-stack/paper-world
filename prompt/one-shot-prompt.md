# One-shot prompt: The Christmas Paper World

Build **The Christmas Paper World**, an interactive 3D papercraft Christmas village that runs in the browser with three.js and no build step.

A blank sheet of paper slides onto an oak table. It prints its own cut-and-fold template like a pen plotter, colour floods across it, the pieces are cut free, and in 28 seconds it folds itself up, piece by piece, into a snowy village at golden dusk. Then you can orbit it, click everything, take Santa's sleigh for a flight, walk through the streets in first person, step inside five furnished paper houses, switch between day, dusk and night, and fold the whole thing back into a blank sheet.

Everything is made in code. There are no image, model or audio files: every texture is painted on a canvas at load and every sound is synthesised with Web Audio. The only external loads are three.js 0.170 and GSAP 3.12.5 from jsDelivr, and two Google Fonts.

The reference build is live at https://souranyp-stack.github.io/paper-world/. Open it with `?t=N&pause&mute` to hold any moment of the build still (for example `?t=8&pause&mute`), and compare your screenshots with it at the same moment. Give your build the same `?t`, `?pause` and `?mute` options so the stills line up exactly. Every number below comes from that build. Use them as given. Section 9 spells out, exactly, the pieces where a test rebuild drifted (the hero tree, stalls, signposts, chimneys and the template at 4.5 s).

This is a big build (the reference is about 6,000 lines). Work through every round; do not skip the interiors or the sound.

**Work in rounds.** After every round, run the page in a browser (muted), take screenshots at fixed times with `?t=N&pause`, compare them with the reference, fix what is off, and commit to git with an imperative subject and a body that says what changed and why. Do not stop at "it renders". A good order of rounds:

1. Shell, table, sheet, post-processing grade and the build camera (check `?t=0`, `?t=3`).
2. Paper material, cards, the printed template and one house folding (`?t=4.5`, `?t=7`).
3. All five houses, the layout, the ground print and the colour wash (`?t=10`).
4. Landscape and the hero tree (`?t=14`).
5. Characters, snow, lamps and the moods (`?t=19`, `?t=23`).
6. Orbit, UI, picking, doors, the sleigh flight, Walk mode, rewind (`?t=28`, then click through).
7. Interiors.
8. Sound.

**The rules that make it read as real paper:**
- Every piece is a card: a flat 2D outline extruded to a real thickness, with a pale cut edge. Nothing is a primitive box or sphere pretending to be paper.
- Parts only rotate about creases (hinges on a card edge). Nothing scales up, fades in or slides into place, except the sheet itself sliding onto the table.
- Every crease is driven by a damped spring on build time, with a slight overshoot that latches.
- The template printed on the sheet is the line drawing of the actual cards, and it stays glued to each card while it folds up.
- The whole build is a pure function of time T, so it can be seeked with `?t=` and rewound.
- Things that are round, such as trees, lanterns and the snowman, are fans of half-profile cards. People and animals are flat jointed paper dolls that move only in their own plane.
- The look is a photographed miniature: warm cream paper with real fibre, soft contact shadows, a tilt-shift depth of field, bloom only on lamps, a gentle filmic grade with grain.

## 1. Files, boot, clocks and the 28-second timeline

### Files
- `index.html`, `style.css` and ES modules in `src/`: `main.js` (boot, clocks, timeline, moods, UI; top-level await), `util.js`, `paper.js` (fibre texture, paper material, cards, atlases, painter), `print.js` (the template), `sheet.js` (sheet and table), `fold.js` (springs and drivers), `world.js` (registry, lift, bake), `village.js` (layout), `ground.js`, `buildings.js`, `interior.js`, `nature.js`, `characters.js`, `snow.js`, `post.js`, `camera.js`, `interact.js`, `audio.js`. The reference build is about 6,000 lines. No build step: serve the folder with any static server.
- Importmap:
  - `three` → `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`
  - `three/addons/` → `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/`
  - `gsap` → `https://cdn.jsdelivr.net/npm/gsap@3.12.5/index.js`
- Google Fonts with preconnects: Instrument Serif (italic 0 and 1) and Inter (400, 500, 600).
- No image, model or audio files. Every texture is painted on a canvas at load and every sound is synthesised.
- Body: `<canvas id="gl" tabindex="0">` with an aria-label that says what the scene is and how to use it; `#loading` (a `.sheet` div and the line "Printing the template…"); `header.top`; `nav#dock`; `#hint`; `#toast` (role=status, aria-live=polite).

### Query options

| Option | Effect |
|---|---|
| `?mute` | Never create the sound engine. Disable the Sound button and set its title to "Sound is switched off for this page". |
| `?t=N` | Clamp N to 0–28 and seek the build there, then keep playing from N. At 28 or more go straight to exploring. |
| `?pause` | With `?t`, hold the build still at N (the timeline stays paused). Used to compare stills. |
| `?fmt=9x16` / `?fmt=16x9` | Force a composition. Without it use 9:16 when `innerHeight > innerWidth`. Decide once at load; do not switch on resize. |
| `?hq` | Cap the pixel ratio at 2 instead of 1.5. |

On phones and tablets (`pointer: coarse` and the short screen side under 900) use pixel ratio 1.25 and a 2048 shadow map.

### Boot order
1. Renderer, scene, lights, table, background bokeh (section 4).
2. Fibre texture, world registry, then `await buildVillage`.
3. Blueprint bake, then the sheet.
4. Snow: 520 flakes in 16:9, 420 in 9:16, starting at 18.4.
5. Score events, then sound (unless `?mute`).
6. Post-processing, then the camera director.
7. Clocks and timeline, then resize.
8. `tl.seek(t0)`, then set T = A = L = t0, then run `frame(t0)` once, so the camera is placed before the orbit controls exist. **Order matters:** a GSAP `to` tween records its start value the first time it renders, so clock.T must still be 0 when the timeline is first seeked. Set T = A = L = t0 only after the seek.
9. Create the explorer; the timeline's onComplete switches to exploring.
10. Play the timeline, start the requestAnimationFrame loop, add `#gl.ready` (opacity fade over 1.4 s) and fade `#loading` out (0.9 s).

Every frame: dt = min(0.05, elapsed); `explorer.tick(dt)`; `frame(T, A, L)` sets the uniforms uT and uTime, animates the sheet, updates the lift, runs `build.forward(T)`, calls every ambient function with (A, T, L), applies the mood, updates the camera director and updates the snow with visibility smooth(18.3, 19.0, T); then `post.render(A)`.

### Three clocks
- **T**, build time, 0→28.
- **A**, ambient time. It never jumps; it drives flicker, sway and idles.
- **L**, life time; it drives walkers, skaters and birds.
- During the build A += max(0, ΔT) and L = T. During a rewind or on the blank sheet A += dt and L = T. Otherwise A and L both += dt.
- **Every piece of build state is a closed-form function of T.** Never accumulate build state from frame to frame, or seeking and rewinding break.

### Master timeline
`gsap.timeline({paused: true})` with two tweens: `to(clock, {T: 28, duration: 28, ease: 'none'}, 0)` and `to(mood, {day: 0, dusk: 1, duration: 3.2, ease: 'sine.inOut'}, 18.0)`. The objects start as clock = {T: 0, A: 0, L: 0} and mood = {day: 1, dusk: 0, night: 0}.

| T (s) | Event |
|---|---|
| 0.15–2.9 | The blank sheet slides in from (7.5, 9.5) with yaw −0.2 on an air cushion, then settles from 1.75 with a damped corner tap. |
| 2.95–5.4 | The template prints itself like a pen plotter: border, registration marks, title block, plaza, paths, river, rink, compass, snowflakes, then every card's outline and design. |
| 3.2–3.9 | House outlines ink: cabin 3.25, workshop 3.45, toy shop 3.6, cocoa 3.75, bakery 3.9. |
| 4.1–4.7 | Red dashed fold guides. |
| 5.05–5.9 | Cut lines; pieces are cut free (houses 0.15 s apart). |
| 5.9–10.5 | Colour floods out across the sheet from the tree. |
| 6.0–9.8 | The houses fold up, 0.45 s apart. |
| 10–14 | Landscape: river, bridge, pines, tree, fence, lanterns, rink, snowman, gifts. |
| 14–18 | Puppets, sleigh, reindeer, elves; gift toss from 16.05; walkers and skaters set off. |
| 18.0–21.2 | Day turns to golden dusk. |
| 18.3–19.0 | Snow fades in. |
| 18.7–20.0 | Each house's windows light (18.7, 19.1, 19.4, 19.7, 20.0); lanterns light at their own times. |
| 20.2–22.7 | The tree lights climb; the tree's own light at 20.6. |
| 23.0 | The star lights. |
| 25.2–28 | Orbit reveal. At 28 exploring starts and the header and dock appear. |

### Replay and Blank sheet (a real rewind)
- In Walk mode, leave the walk first.
- Rewind with `tl.tweenTo(2.9, {duration: clamp((T − 2.9)/3.4, 2.5, 7.5), ease: 'sine.inOut'})` (7.4 s from 28), so everything folds back down, un-prints and lies flat again. Blend the mood to dusk over 1 s with a mood tween made with `overwrite: false` (the timeline's own day→dusk tween drives the same values; played backwards it takes the light back to day between 21.2 and 18). Clear the characters' click actions and give each looping mover an offset that shrinks to nothing, the short way round its loop, before it folds.
- The camera does not retrace the build keys during a rewind. It blends straight from where it is to `director.sample(2.9)` with e = smoother(0, 0.9, t/dur): every channel lerps by e, and the azimuth takes the short way round (wrap the difference to ±180°).
- Snow: a flake's age is u = A − snow.start, with start 18.4, so A equals T through an uninterrupted build. During a rewind A keeps running forward; only the snow's visibility, smooth(18.3, 19.0, T), fades it out.
- Toast "Folding everything back into the sheet" (Blank sheet) or "Folding it back up to build it again" (Replay). Disable the buttons and the orbit controls while it runs.
- When the rewind ends, Replay builds again at once. Blank sheet sets state 'blank', renames Replay to "Build" and enables it, and shows the hint "A blank sheet again · press Build or click the paper to fold the village back up" (touch: "…tap Build to fold the village back up"). In 'blank', a click on the canvas also builds.
- A build sets `snow.start = A + (18.4 − T)`, sets the camera to intro, disables the buttons, renames the button back to "Replay", restarts the sound score at T if sound is on, and plays the timeline from 2.9, not from 0.

## 2. Paper, sheet, printing and folding

### Units and conventions
- Y up. SHEET = {W: 30, D: 21.2} world units (√2, A-series proportions), centred on the origin with its top face at y = 0: x ∈ [−15, 15], z ∈ [−10.6, 10.6]. +z is the front (river, camera side), −z the back (the workshop is at z −6.9). The plaza and tree centre is at (0, −0.4).
- Think of about 2 cm per unit. Reference sizes: house walls 1.95–2.3 high with footprints 3–4.6 × 2.4–3; a kid puppet about 0.95 tall with its hat (Santa ×1.22). Card thickness 0.04 by default; walls 0.05, puppets 0.014, window vellum 0.012, roof snow 0.07, the sheet 0.06.
- Sheet UV, which is also every card's `uv1`: u = x/30 + 0.5, v = z/21.2 + 0.5.
- Card space: a 2D outline in (x, y) with y up. The front face is at z = 0 facing +z, extruded to z = −t. Every hinge edge lies on local y = 0.
- The build clock T runs 0→28 s. Make everything a pure function of T so it can be seeked and played backwards.
- One shared uniform object U is spliced into every paper material:

  | Uniform | Value |
  | --- | --- |
  | uT, uTime | 0, 0 |
  | uGlow | 0 day, 1.0 dusk, 1.35 night |
  | uInkOn | 1 |
  | uRev | (2.9, 4.0) |
  | uPaper | #f2ebdd |
  | uEdge | #f6f0e4 |
  | uGroundWash | (5.9, 4.6, 17, 0) |
  | uTrans | 0.16 |
  | uRelief | (0.0024, 0.0007) |

  Also uSheetInk, uSheetRev, uFiber and uTree.

### Utilities
- rng(seed), a mulberry32 variant: start a = (seed·2654435761)>>>0; each call a = (a + 0x6D2B79F5)|0; t = imul(a^(a>>>15), 1|a); t = (t + imul(t^(t>>>7), 61|t))^t; return ((t^(t>>>14))>>>0)/2³². Seed every random choice so the build is identical on every run.
- hash1(n) = fract(sin(n·127.1 + 311.7)·43758.5453). noise1(x, seed): smoothstep-interpolated value noise in [−1, 1] (seed offset 57.3); noise2 the same in 2D (seed·17.17).
- Also: smooth (smoothstep), smoother (quintic), eases in2/out2/out3/inOut2/inOut3/sine, catmull(pts, n), roundPoly (quadratic corner arcs, r ≤ 0.45·edge), circlePts, ellipsePts, rect, bounds, polyArea (its sign gives the winding).

### Paper fibre texture (one tileable 2048² canvas, rng(11))
Draw every mark with wrap-around copies so it tiles.
- R, relief, on #808080: 900 soft black or white blobs (radius 0.4–1.6 % of the size, α 0.05–0.13) under blur(size/220); then 26 000 felted strands. Length size·(0.008 + r²·0.05), 6 segments each turning bend·0.25 ± 0.075 rad (bend ±0.7), width 0.6 + r²·2.6 px, round caps. 60 % white (α 0.07–0.19, raised), 40 % black (α 0.05–0.17).
- G, formation: radial-gradient clouds, half white, half black: 60 at radius 8–20 % (α 0.1·[0.5, 1.5]), 260 at 2.5–8 % (α 0.09·…), 900 at 0.8–2.5 % (α 0.07·…).
- B, tooth: per-pixel noise 128 ± 75, blurred by size/1400 px.
- One RGB texture: RepeatWrapping, NoColorSpace, anisotropy 8, trilinear mipmaps.

### Paper material (paperMat)
MeshStandardMaterial (white, roughness 0.9, 0.92 for the sheet, metalness 0, FrontSide) patched in onBeforeCompile.

Vertex attributes: `uv1` (sheet coordinate), `aFace` (0 = printed face, 1 = the face that lay upward on the sheet, 2 = cut edge), `aWash` (wash time), `aGlow` (light-up time).

Per-face colour:
- Edge (face 2): mix(art·1.08, uEdge, 0.62), the pale cut core.
- Face 1: mix(sheetLook(uv1), art, wash). sheetLook starts from uPaper and mixes in the inks (linear colours):

  | Channel | Ink | Linear colour | Mix | ≈ sRGB |
  | --- | --- | --- | --- | --- |
  | R | outlines | (0.09, 0.13, 0.24) | ×0.94 | #556586 |
  | G | detail lines | (0.18, 0.23, 0.36) | ×0.72 | #7684a2 |
  | B | fold guides | (0.62, 0.14, 0.09) | ×0.9 | #ce6955 |
  | A | cut lines | (0.05, 0.045, 0.045) | ×0.8 | #3f3f3c |

- Ink switch-on: smoothstep(tt, tt + 0.07, uT) with tt = 2.9 + rev·4.0 (0 where rev ≥ 0.995).

Colour wash:
- Cards: wash = smoothstep(0, 0.42, uT − aWash + 0.35·(fib − 0.5)), fib = R sampled at uv1·(7, 5). The fibres give the wash a ragged edge.
- Sheet: wt = 5.9 + 4.6·pow(clamp(|xz − (0, −0.4)|/17, 0, 1.4), 0.85); wash = smoothstep(0, 0.55, uT − wt + 0.5·(fib − 0.5)). It spreads out from the tree between 5.9 s and about 10.5 s.

Surface, on all faces:
- fibre coords pFu = uv1·(30, 21.2)/1.6: the card's baked flat-pose sheet position, never its live world xz, so the fibres stay glued to the card while it folds. Cards that already stand in the flat pose (interiors) use uv1 = (ox + x/30, oz + y/21.2) from their own outline, with ox = frac(id·0.6180339) and oz = frac(id·0.3819660); tooth pFu2 = rot(0.8, 0.6)·pFu·3.1 + (0.37, 0.71); mottle = G at pFu·0.23 + (0.31, 0.57).
- inkA = clamp(1 − 1.15·luma); peak = smoothstep(0.5, 0.78, fib)·0.65 + smoothstep(0.55, 0.8, tooth)·0.35. On faces 0 and 1: c = mix(c, mix(c, uPaper, 0.4), inkA·peak·0.32), so bare fibres show through dark ink.
- c ×= 1 + (mot − 0.5)(0.07 + 0.1·inkA) + (fib − 0.5)·0.06 + (tooth − 0.5)·0.04.

Relief: perturb the normal by the true slope of a height field in world units, fib·0.0024 + tooth·0.0007, with central differences (e = 1/2048) chained through dFdx/dFdy of pFu (rotate the tooth gradient back and scale it by 3.1): n' = normalize(n − (dHdx·(dpdy×n) + dHdy·(n×dpdx)) / dot(dpdx, dpdy×n)). **Subtle:** keep the heights in world units, not texels, so the grain reads the same at any resolution and distance. Larger heights look like sandpaper.

Roughness ×(1.06 − 0.12·fib), clamped 0.05–1 (pressed fibres slightly glossier). Translucency: after the Lambert term in lights_physical_pars_fragment add saturate(−dot(geometryNormal, L))·lightColour·BRDF_Lambert(diffuse)·0.16, so lamps inside the houses glow through the walls.

Emission: the atlas glow mask × #ffb062 × 2.4 × uGlow × smoothstep(aGlow, aGlow + 0.45, uT) × (1 + 0.07·sin(uTime·7.3 + g·91)·sin(uTime·11.7 + g·13)), never on edges. The tree variant (glowT < 22.95) multiplies by the light pattern in section 4.

### Cards, atlases, print helpers
cardGeo(outline, {t 0.04, step 0.14, jitter 0.006, seed, keep, holes}):
- Resample the outline to at most `step` spacing, drop near-duplicates, make it CCW (holes CW).
- Hand-cut wobble: move each point along its averaged normal by jitter·(0.75·noise1(6s, seed) + 0.25·noise1(31s, seed + 3)), s = arc length. Skip it where keep(x, y) is true (hinge edges, y < 0.02) so creases stay straight.
- Triangulate with ShapeUtils.triangulateShape. Front cap at z 0 with uv; back cap at z −t with uvB and reversed winding. One side quad per segment (aFace 2), normals averaged with the neighbour when their dot > 0.8 (smooth curves), crisp corners otherwise.
- Until the bake: uv1 = 0, aWash = −50, aGlow = 1e4.

Atlas: a square canvas, bg #efe6d6; 2048 at 170 px/unit by default. The atlases (size/px per unit): cabin, toyshop, cocoa, bakery 2048/150 with glow; workshop 4096/300 with glow; nature 4096/120 with glow; tree 2048/150 with glow; folk (puppets) 4096/230, no glow; workshop-in and workshop-props 4096/300 with glow; rooms 4096/150 with glow; fire 1024/300, no glow, background #ff9b3d. Shelf-pack regions with a 2 px border, 3 px gaps and a 0.06-unit margin. Map card units y-up with setTransform(s, 0, 0, −s, …) and clip to the region. sRGB, flipY false, anisotropy 8. Optional half-size glow canvas: black, white under windows. A `key` shares one print between cards; the back face can be 'same' (mirrored), a solid colour or its own paint.

Painter (draws in card units): art mode fills colour (default stroke 1.25 px); ink mode strokes every shape in white at 3.4 px × inkW and skips shapes marked ink:false. grain() overlays a 256² noise (128 ± 80) in overlay mode at α 0.12. text() lays out at 64× and scales down; default font 600 Instrument Serif.

Palette:

| Group | Colours |
| --- | --- |
| Paper | cream f3ead9, ivory f6f0e4, paper efe6d4 |
| Greens | sage 8fa98a / D 6b8a6c / L b2c4a8; pine 5d7c62 / D 486650 / L 7f9c7c |
| Reds | red b9473d / D 933631 / L cf6a5c; berry a73a37 |
| Blues | blue 7b93aa / D 55708a / L a9bccd; navy 3d5068; ice cfdde6 |
| Golds | gold d7a94f / L ecc97f / D a97f34 |
| Woods | wood a77b54 / D 7e5a3e / L c49b72; log 9a6f4b |
| Bakery | ginger b9773f / D 8f5a2e; icing fbf6ee; pink e3a3a0 |
| Masonry | brick b25a46 / D 8d4335; stone c9bfb2 / D a99d90 |
| Snow, glass, cocoa | snow fbf8f2, snowS dfe5ec, glass f1c27a / D d9954a, choc 6e4430 / L 8e5d42 |
| People | skin f1cfb2, cheek e79a8e, hair 6b4630 / L a3714b, ink 3a3530 |
| Paths | path b6b0c2 / D 9d96ad / L cbc6d4 |

Print helpers: shade(hex, k) (k ≥ 0 lerps to white, k < 0 multiplies by 1 + k); planks (board tone ±0.08, seams −0.32, three wavy grain lines per board at −0.12, α 0.6); logs (rounded bands); bricks (running bond, mortar #eadfd0, gap 14 % of the course); shingles (hanging scallops, gradient +0.1 → −0.18, outline −0.32); stripes; snowEdge (drips, line rgba(150,170,195,.35)); windowArt (frame 12 % of the shorter side, pane radial #ffe3a6 → #d9954a, glow mask = pane, snow on the sill); wreath (26 leaves, 7 berries, a bow); door (panel grooves, gold knob, lit top pane, wreath).

### Sheet and table
- Sheet mesh: a 120×85 grid on top (aFace 1, y 0) and underneath (aFace 0, y −0.06) plus 4 rim strips (aFace 2); uv = uv1 = sheet UV; paperMat with the ground colour print; casts and receives shadows.
- Slide-in, T 0–3.2: start offset x +7.5, z +9.5, yaw −0.2 rad, 0.9 of air. s = clamp(springResp(T − 0.15, 0.42 Hz, ζ 0.9), 0, 1.02); position and yaw lerp to 0 by s; air = 0.9(1 − s)^1.4. Settle tap: settle = springResp(T − 1.75, 1.6, 0.35), tap = 0.12(1 − settle)·sin(9(T − 1.75))·e^(−2.2(T − 1.75)). curl = 0.55(1 − s)^1.1 + max(0, tap). Per vertex: cx = |x|/15, cz = |z|/10.6, corner = (cx·cz)^3.2, lead = 1 + 0.6·clamp(0.5 + 0.5(x/15 + z/10.6)), y += air + curl·(1.6·corner·lead + 0.04(cx² + cz²)). Rims follow; recompute normals each frame; at T ≥ 3.2 snap once to the flat geometry.
- Table: one 260² plane at y = −0.062, procedural oiled oak on world xz w, no texture. Exact steps:
  - h(p) = fract(sin(dot(p, (127.1, 311.7)))·43758.5453); vn = smooth value noise from h; fbm = 5 octaves of vn, p → p·2.03 + (17.1, 9.3), amplitude halving.
  - Boards 7.4 wide and 64 long: row = floor(w.y/7.4); sx = w.x + h(row, 3.1)·97; seg = floor(sx/64); id = h(row, seg + 0.5); id2 = h(seg, row + 7.7); lp = (sx − 64·seg, w.y − 7.4·row).
  - Figure: fig = fbm(0.03·lp.x + 7id, 0.16·lp.y + 3id).
  - Cathedral rings: dy = lp.y − 7.4(0.25 + 0.5·id2) + 1.4(fig − 0.5); depth = 3 + 9id + (lp.x − 32)(0.05 + 0.08·id2) + 1.2·fbm(0.012·lp.x, 9id); rf = 5 + 3id; rc = √(dy² + depth²)·rf; ring = fract(rc + 0.15·vn(0.4·lp.x, 3·lp.y)).
  - fw = max(length(fwidth(w)), 1e-5): the world size of one pixel, taken from the world xz w, **not** fwidth(rc). Every fade below (late, pore, streak, seam) compares against this; with fwidth(rc) instead, the rings and pores alias into rows of small chevrons.
  - late = smoothstep(0.7, 0.93, ring)·(1 − smoothstep(0.93, 1, ring))·(1 − smoothstep(0.12, 0.35, fw·rf)).
  - pore = smoothstep(0.7, 0.97, vn(2.2·lp.x + 13id, 70·lp.y + 31id))·(1 − smoothstep(0.0015, 0.006, fw)); streak = vn(0.25·lp.x + 5id, 14·lp.y)·(1 − smoothstep(0.01, 0.04, fw)); seam = 1 − smoothstep(0.012, 0.06 + fw, distance to the nearest board edge).
  - band = fbm(0.05·lp.x, 0.18·rc + 4id). **Subtle:** this separate slow band, not the rings, carries most of the light/dark variation; driving the colour from the rings alone gives zebra stripes.
  - Colour: mix early (0.45, 0.305, 0.2) and late (0.29, 0.185, 0.11) by clamp(0.42·late + 0.7(band − 0.5) + 0.25(fig − 0.5) + 0.12); ×(0.86 + 0.24·id + 0.08(streak − 0.5)); mix toward col·(1.04, 0.97, 0.9) by id2; ×(1 − 0.18·pore); ×(1 − 0.6·seam); then pow 2.2 to linear.
  - Roughness 0.5·(0.9 + 0.25·pore + 0.5·seam). Bump from −0.02·seam − 0.0004·pore + 0.0012·late.

### Printing the template (Blueprint)
- Four canvases, each 3072 × round(3072·21.2/30) (102.4 px per unit): ink (black, 'lighter'; R outlines, G details, B fold guides), cut (black, 'lighter'; becomes A), and two reveal-time maps (white, 'darken'). Reveal byte = round(clamp((t − 2.9)/4)·254); 255 means never.
- stroke(worldPts, {ch, t0, t1, w, dash}): draw the ink line at w·1.55 px with round caps, then walk the line in pieces of ≤ 6 px stamping lerp(t0, t1, arc fraction) into that channel's reveal map with a line 5 px wider than the ink. Each line then draws itself like a pen plotter.
- sweep(poly, t0, t1, dir): fill the polygon (plus a 6 px stroke) in the G reveal map with a gradient t0→t1 along dir: a print-head pass.
- cover(poly): clear ink and reveal inside a card's footprint before drawing it, so upper cards hide what is under them.
- paintCard: run the card's own paint() in ink mode through a proxy context that forces every stroke to #00ff00 and ignores fills, gradients, patterns and alpha, mapped with the card→world affine and clipped to the outline. The template is then the line drawing of the real art.
- Pack into two DataTextures: ink RGB + cut A with linear filtering and mipmaps; reveal RGB + cut-reveal A with **NEAREST filtering and no mipmaps** (critical: blended reveal times speckle).
- Bake once with every fold driver at 0 (flat): each vertex's uv1 = its flat sheet UV (cards that stand even when flat use their own outline plus a per-id offset); the cap whose normal has |y| > 0.92 facing up becomes aFace 1; aWash = wash time + 0.45 × position along washDir (default riseT − 0.55; t0 + 1.2 for walls, t0 + 1.4 for gables); aGlow = glowT. Because uv1 rides on the vertices, the template stays glued to each card while it folds.
- Drawing order: (1) ground lines 2.95–5.4 s: sheet border inset 0.55 with corner registration marks; a title block in the lower right with stroked lettering "The Christmas Paper World" (Instrument Serif) and "VILLAGE TEMPLATE · SHEET 1 OF 1 · CUT, FOLD AND WATCH" (Inter 600); plaza rings; path edges (3.2 + i·0.08); river banks (3.35–4.4); rink; compass; 70 asterisk snowflakes. (2) Cards, lowest flat layer first. **Exact order:** collect, from all roots together, every printed card whose printed face looks straight up or down in the flat pose (|normal.y| > 0.92), and give each the height h = the highest y of that face in the flat pose. Sort the whole list by h (a stable sort, so equal heights keep their creation order) and walk it once; n counts each root's cards as they come up in that walk, starting at 1. Do not use a card's creation index or its origin's y: this order decides which pieces of a house appear first. For each card: cover, outline (R, w 3.4) from root.inkT + n·0.06 lasting clamp(0.35 + 0.045·perimeter, 0.4, 1.3), design (G) swept from t0 + 0.25 over 1.1·dur, cut line (A, w 2.4) at cutT lasting clamp(0.03·perimeter, 0.25, 0.7). (3) Fold guides: every crease becomes a dashed B line (w 2.8, dash 14/10) drawn from t0 to t0 + 0.35; the wall creases draw the building footprints.
- Typical times: house inkT 3.25–3.9 (cabin first, bakery last), tree 3.4, puppets 4.45–4.8, creases 4.1–4.7, cutT 5.05–5.9.
- Cutting free: each structure starts sunk (stack height + 0.004) below the sheet top, hidden until T 2.85, and rises by springResp(T − cutT − 0.35, 3.2 Hz, ζ 0.7); shadows on at cutT + 0.2. Its up face shows the same ink, so the cut is seamless.

### Folding
- springResp(t, hz, ζ): 0 for t ≤ 0; ω = 2π·hz; if ζ ≥ 0.999: 1 − e^(−ωt)(1 + ωt); else 1 − e^(−ζωt)(cos ωd·t + (ζω/ωd)·sin ωd·t), ωd = ω√(1 − ζ²).
- Driver: v = springResp(T − t0); overshoot above 1 becomes 1 + (v − 1)·latch, so the card latches at its crease. Weights as in section 4 (wall, roof, panel, flap, tiny, limb, slow; default 1.6 Hz, ζ 0.6, latch 1). Aim for 8–15 % overshoot on small pieces, less on heavy ones, settled in about 1 s, with 0.05–0.1 s stagger inside a piece.
- A Build object holds the drivers and updater closures; forward(T) evaluates every driver, then applies the updaters. hinge(obj, axis, from, to, d) sets rotation = from + (to − from)·v.
- Pivot rules: parts only rotate about creases; each crease is a Group on the hinge line with the card's hinge edge at local y = 0; stacked layers are offset by t + 0.002–0.004; "flat" is π/2 − 0.012 so stacks never z-fight; a piece lying on flaps folded under it is lifted by under·clamp(1 − 1.8v); a wall resting on its folded roof lies at flat = π/2 − asin(min(0.5, (stack + 0.004)/h)).
- House: wall hinged at the footprint's outer bottom edge, rotation.x = flat·(1 − v). Gable hinge at (0, h, −T) on the end wall, with the gable mesh at z +T inside the hinge group, so when up it fills the wall's thickness; rotation.x = −π(1 − v) + 0.004. Folded, it lies on the wall's inner face, printed face up, 0.004 rad open; then it flips up. Roof at (0, h + 0.004, 0) on the eave wall: hang = π + δ(1 − vWall) − 0.03·vWall with δ = asin(min(0.5, (stack + 0.004)/h)) = π/2 − flat, rotation = hang + (−(π/2 − pitch) − hang)·vRoof. In the flat pose (every driver 0) this puts the roof level, printed face up, about stack + 0.004 above the sheet, reaching back from the wall's top edge over the wall's inside: it is not under the wall. It rides up with the wall, then lands on the ridge from above.
- House stagger from its t0 (houses start at 6.0, 6.45, 6.9, 7.35, 7.8): walls +0 (eave) / +0.22 (end) + k·0.07; gables +0.95 + k·0.06; roofs +1.3 and +1.44 (latch 0.06); awning +2.0; shutters +2.15; sign +2.4.

## 3. Village layout, buildings, interiors and ground

Angles are in radians and use the three.js rotation.y sign.

### Plan

| Item | Position (x, z) | Rotation / size |
|---|---|---|
| Hero tree, plaza centre | (0, −0.4) | cobbled plaza disc, r 4.3 |
| Santa's workshop | (0, −6.9) | w 4.6 × d 2.5, walls h 2.2, faces +z |
| Log cabin | (−9.5, −6.0) | 3.4 × 2.4 × 1.95, faces +z |
| Toy shop | (9.6, −5.7) | 3.1 × 3.0 × 2.3, faces +z |
| Gingerbread bakery | (−11.0, 1.5) | 3.0 × 2.4 × 2.0, rot +π/2 (faces +x, toward the plaza) |
| Hot chocolate shop | (11.0, 1.9) | 3.0 × 2.4 × 2.0, rot −π/2 (faces −x) |
| Ice rink | (5.9, 6.6) | ellipse rx 2.3, rz 1.25; 22 board segments, 0.34 tall, red/cream; segments 15–16 left out as the gate |
| Bridge | (−7.15, 8.45) | rot π/2 − atan2(1.75, 5.8) |
| Tree fence | ring r 3.0 round the tree | panels at a = i·2π/10 + 0.31 (i = 0..9, skip 2: the gate faces the camera); yaw −a − π/2; h 0.5 |
| Gifts round the tree | r 2.35 at a = 0.35, 0.95, 2.15, 2.75, 3.4, 5.95 | sizes 0.27–0.32 |
| Lanterns (h 2.15) | 6 on ring r 3.88 at a = 0.45, 1.15, 1.98, 2.75, 4.0, 5.42; plus (6.6, 1.95), (−6.4, −2.0), (6.2, −1.9) | pennants alternate sageD / red |
| Bench | (5.9, 9.4) | yaw 0 |
| Fence | (8.9, 5.2) | yaw π/2 + 0.2, length 1.4, h 0.55, woodL |
| Signposts | (0, 6.7) yaw −0.3: "Ice rink / Workshop / North Pole"; (−5.6, 6.2) yaw 0.7: "Bridge / Bakery" | |
| Snowman | (9.7, 6.3) | yaw −0.25 |
| Market stalls | (−5.2, 2.9) yaw 1.15, red/cream, cookies; (−2.8, 6.7) yaw 0.25, sageD/cream, ornaments | |
| Spruces | (−4.4, 0.9), (5.4, 1.0), (−6.9, 4.6), (−3.4, −4.4), (3.4, −4.4) | h 1.25–1.55 |

Paths: Catmull-Rom centrelines (10 samples per segment), round caps:
- workshop: (0, −4.4) → (0, −5.55), width 1.4
- cabin: (−3.2, −2.6), (−5.6, −3.2), (−8.0, −3.6), (−9.75, −4.4), width 1.15
- toy shop: (3.2, −2.6), (5.8, −3.0), (8.0, −3.0), (9.6, −3.9), width 1.15
- bakery: (−4.0, 0.2), (−6.6, 0.8), (−8.6, 1.0), (−9.6, 0.8), width 1.15
- hot chocolate: (4.0, 0.6), (6.6, 1.0), (8.6, 1.2), (9.6, 1.2), width 1.15
- bridge: (−2.6, 3.0), (−4.4, 5.0), (−6.2, 6.8), (−6.9, 8.4), (−7.4, 9.9), width 1.15
- rink: (2.8, 3.0), (4.2, 4.6), (5.2, 5.4), width 1.05

The two side-shop paths end in front of the shop windows, not the doors. Keep it that way.

River centreline (−16.5, 6.2), (−13, 6.6), (−10, 7.5), (−7.2, 8.45), (−4.2, 9.25), (−1.6, 10.0), (0.6, 11.4), width 1.75; it runs off the left and front edges of the sheet.

Door centres in world space: workshop (0, −5.65), cabin (−10.05, −4.8), toy shop (10.22, −4.2), bakery (−9.8, 2.2), hot chocolate (9.8, 2.65).

### Buildings

The net:
- Each house is a root group at (x, 0, z, rot) with four walls: front +z, right +x, back −z, left −x. Each wall is a card of thickness T = 0.05 hinged at its outer bottom edge.
- The door is a notch cut into the wall outline. Windows are holes; arched windows have a semicircular top.
- Eave walls carry the roof. With ridge "x" these are front and back; with ridge "z" (the toy shop only) they are left and right, so the toy shop's front is a gable end. End walls are shortened by 2T + 0.004 so they fit between the eave walls.
- Gable triangle height gH = (span/2)·tan(pitch), apex lowered by T/cos(pitch) + 0.012. Roof panels are (L + 0.4) long (0.2 overhang each end) and rLen = (span/2)/cos(pitch) up the slope; the second panel is 0.012 shorter.

| House | ridge | pitch | gH | rLen | ridge height | t0 | inkT | cutT | glowT | chimney (panel, x along eave, y up slope, colour, H) |
|---|---|---|---|---|---|---|---|---|---|---|
| cabin | x | 44° | 1.16 | 1.67 | 3.11 | 6.0 | 3.25 | 5.05 | 18.7 | back, 0.9, 0.55, brick, 1.05 |
| workshop | x | 46° | 1.29 | 1.80 | 3.49 | 6.45 | 3.45 | 5.2 | 19.1 | back, −1.4, 0.55, brickD, 1.15 (0.5 × 0.42) |
| toy shop | z | 41° | 1.35 | 2.05 | 3.65 | 6.9 | 3.6 | 5.35 | 19.4 | right, 0.7, 0.5, brick, 1.05 |
| hot chocolate | x | 46° | 1.24 | 1.73 | 3.24 | 7.35 | 3.75 | 5.5 | 19.7 | back, −0.6, 0.5, stoneD, 0.95 |
| bakery | x | 48° | 1.33 | 1.79 | 3.33 | 7.8 | 3.9 | 5.65 | 20.0 | back, 0.7, 0.5, gingerD, 0.95 |

**Subtle:** wall-local coordinates are mirrored on some walls. On the back wall house x = −u; on the left wall house z = +u; on the right wall house z = −u. Openings, chimneys and wall-mounted furniture below are in wall coordinates u unless marked "house".

Flat pose: walls lie outward on the sheet, lifted by asin((stack + 0.004)/h) so nothing folded under them intersects; stack = T + 0.075 for eave walls (+0.09 if the wall carries the chimney) plus the deepest relief on that wall (frames 0.03, shutters 0.08, awning 0.07, sign 0.05, glued relief 0.04). Roof panels are not under their eave wall: each lies level, printed face up, about stack + 0.004 above the sheet, reaching back from the raised top edge of its wall over the wall's inside (the hang formula in section 2 gives exactly this). Gables lie folded back flat (−π + 0.004) onto the inner face of their end wall, printed face up; the gable hinge is at (0, h, −T) with the gable mesh at z +T inside it, so a standing gable fills the wall's thickness.

Fold order (after the house's t0, each part a spring driver):
- Walls stand front, back, left, right (k = 0..3) at +k·0.07; end walls another +0.22 later.
- Gables flip up at +0.95 + k·0.06.
- Roof: while the wall rises its panel hangs down outside it. At +1.3 (second panel +0.14) it swings out, over the top and down to −(π/2 − pitch) with almost no overshoot. Because it comes from above, it never cuts through the gables.
- Awning +2.0: tilts out to −1.08 rad while its scalloped valance counter-rotates +1.08 so it hangs plumb.
- Shutters +2.15 + i·0.12 (the right one +0.06 later): start closed over the window and fold back flat against the wall.
- Chimney stands at +2.25; its parallelogram tube opens at +2.6, the snow lid closes at +2.95, and 4 smoke puffs unfurl at +3.15 + i·0.14 (section 4).
- Glued relief unfolds at +2.3. Projecting sign swings out −π/2 at +2.4. The door is clickable from +4.5.

Colour wash: walls colour in at +1.2 and gables at +1.4, bottom to top. Crease guides print at 4.1 + k·0.05 s (walls) and 4.5 + k·0.05 s (gables). Print the workshop at double detail (4096 atlas at 300 px/unit) because the camera walks into it.

Shared details:
- Windows: behind each hole glue a vellum pane (t 0.012, 0.08 larger than the hole, 0.003 behind the wall) printed with a frame, glass #f1c27a as a radial gradient #ffe3a6 → #d9954a, 2×2 mullions (2×3 for arched), curtain bands over the lower 45 %, and the glass on the glow layer, lit at glowT + i·0.09 + k·0.05. In front of the hole add a 0.025 frame card: border 0.07, bottom 0.112, curved snow sill.
- Doors: a separate card (0.9·T thick) in the notch, hinged on its left edge seen from outside. Front: door colour, three vertical grooves, a goldL knob at 0.82·w, a small glowing window at the top (0.28–0.72 w, 0.76–0.89 h), a wreath (r 0.25·w) with a red bow at mid-height. Back: #d9b98c with two fielded panels and a gold latch. Opening sets rotation.y = −1.8·v, swinging outward about 103°.
- Roof snow: a 0.07 card on each panel raised 0.072, from 0.18 up the slope to past the ridge, overhanging the eave with lumpy drips up to 0.13 deep (35 % of segments), shaded rgba(170,190,215,0.5) toward the eave.
- Undersides: roof back #cfae82, wall insides #e6c290, gable backs #e2c294.
- Projecting signs: a goldD arm, the board printed on both faces (back mirrored so it reads).
- Lamp in each house: PointLight #ffad5c, distance 7.5, decay 1.6, at (0, 0.55·h, 0), power 7 (workshop 9). Intensity = max(nightGlow, min)·power·smoothstep(glowT, glowT + 0.5)·flicker (±5 %)·(1 + 0.9·doorOpen); min = 0.85 while the door is open or someone is inside, so rooms are lit by day too.

Openings and looks (door = [centre, width, height], window = [cx, cy, w, h]):
- **Cabin:** 8 courses of horizontal logs, woodD corner posts 0.14 wide, woodD lintels (window width + 0.28, 0.1 tall). Gable: vertical woodD planks with a round glowing oculus (r 0.2, cream ring) at 0.42·gH. Roof: sageD scalloped shingles, 9 rows, about 0.3 wide. Door red [−0.55, 0.62, 1.28]. Front window [0.75, 1.0, 0.62, 0.62] with redD plank shutters; left and right [0, 1.05, 0.5, 0.55]; back [−0.6, 1.05, 0.5, 0.5]. Frames cream, curtains redL.
- **Workshop:** walls #c45e4d with vertical planks #bd5645 0.2 wide; a 0.42 stone plinth (2 rows, mortar #e9e1d6); cream corner posts, a cream 0.12 top band, cream lintels. Gable: cream planks with a gold disc (r 0.26) and a goldL star. Roof #7c9a80 shingles, 10 rows. Door sageD [0, 0.95, 1.5]. Arched front windows [±1.6, 1.15, 0.72, 0.82]; back [−0.1, 1.15, 0.6, 0.6] and [1.2, 1.15, 0.6, 0.6] (room for the fireplace inside); sides [0, 1.1, 0.55, 0.6]. Curtains sageL. A "Santa's Workshop" banner: glued relief board 2.0 × 0.46 at y 1.62–2.08, cream with red Instrument Serif text, starting folded down at −0.98π.
- **Toy shop:** brick walls (15 rows of about 0.36 bricks); the upper 30 % a sageL band with 3 planks #9fb79a; a cream band 0.08 tall at 0.68·h. Gable sageD shingles 6 × 12; roof sageD, 10 rows. Door sageD [0.62, 0.62, 1.32]; shop window [−0.62, 0.95, 0.95, 0.8]. Awning red/cream stripes at y 1.62, width 2.9, depth 0.55. Sign: a rocking horse 0.66 × 0.52 at (−1.5, 2.0). Sides two windows each [±0.6, 1.0, 0.5, 0.6]; back [0, 1, 0.6, 0.6].
- **Hot chocolate:** horizontal blueL planks about 0.2 tall over a 0.36 chocL skirting. Gable cream planks; roof redD shingles, 9 rows. Door choc [0.75, 0.6, 1.25]; window [−0.55, 0.95, 0.9, 0.72]. Awning blueD/cream at y 1.55, width 2.6, depth 0.5. Sign: a red mug with steam, 0.62 × 0.5 at (−1.45, 1.55).
- **Bakery:** ginger walls with 120 dark specks, wavy icing trims at y 0.28 and h − 0.18, candy dots (red or sage) every 0.34 at h − 0.3. Gable gingerbread with scalloped icing and a peppermint disc (icing r 0.22, red r 0.15). Roof plain icing with 40 sprinkles (red, sage, gold, pink, r 0.05) instead of shingles. Door red [−0.7, 0.6, 1.25]; window [0.6, 0.95, 0.95, 0.72]. Awning red/icing at y 1.55. Sign: a "Bakery" banner 0.7 × 0.42 at (1.45, 1.6).
- Both side shops: sides [0, 1, 0.5, 0.55], back [0, 1, 0.6, 0.6].

### Interiors (every house is a furnished paper room)
- Rooms are not printed on the template, not cut, and cast no shadows. Parent them to the wall, gable and roof hinge groups so they rise unseen with the walls. Show a room only when T > t0 + 2.6 and (door open > 0.002 or someone is inside). Room half-extents ix = w/2 − 0.062, iz = d/2 − 0.062 (workshop 2.238 × 1.188).
- Lining: line every wall with a 0.006 card 0.002 inside it, facing inward. **Subtle:** the lining is turned π, so mirror the opening positions (u → −u). Window holes 0.1 larger than the window on every side. Print: wallpaper above; a vertical-plank wainscot below a dado at 0.7 with a 0.05 rail and a 0.1 skirting; an optional 0.16 holly frieze (pine swags, berries, red bows about every 0.6); 0.07 mouldings round the windows with a sill, tied-back curtains and a rod; a 0.08 door casing; shading that darkens into the corners and up to the ceiling. Gables lined with the wallpaper. Roof undersides show ceiling boards with rafters every 0.55 (0.1 wide). Floor card at y 0.007.
- Window view card in each lining opening, just inside the glowing pane (it hides the pane's back), printed as a snowy evening: sky #1d2650 at the top through #3d4f8a and #a98aa6 to #f0b98f at the horizon, 14 stars, a far hill #9fa9cc, 7 pines #2b3a56 / #33465f, a far cottage #4a4560 with a glowing #ffc86a window, drifts #cdd4ea and #eef1f8, 26 snowflakes, frost in the corners, glazing bars in the trim colour.

| Room | wallpaper | pattern | wainscot | trim | curtains | frieze | ceiling boards / beams | floor |
|---|---|---|---|---|---|---|---|---|
| workshop | #f2e3c6 | gold/red stars, 0.22 half-drop | sageD | cream | red, goldL ties | holly | #c9a170 / #8a6240 | boards #b98a5b |
| cabin | #e7c99b | redD/pineD sprigs | woodD | woodL | redL | none | #b98e62 / #6e4a30 | #a87a50 |
| toy shop | #f3e6cf | stripes #f3e6cf/#e9c9b4, 0.16 | sage | cream | sageD | holly | #d1b085 / #93704c | #c09264 |
| bakery | #f6e2dc | red gingham, 0.12 at 28 % | ginger | icing | pink | none | #d6b48a / #9a7450 | checker tiles #f3ead9 / #c98f7d, 0.2 |
| hot chocolate | #e4ebf0 | blueD/red sprigs | chocL | cream | blueD | none | #c9a57a / #7d5a3c | #9c7048 |

Workshop furniture (house coordinates):
- Fireplace on the back wall at house x +1.3, under the chimney: stone surround #b9ab9a (mortar #ded3c3) 1.05 wide × 1.0 tall × 0.36 deep with a flattened arched opening 0.52 × 0.5; sooty firebox #4a3a33; brick hearth #9d4b3b projecting 0.22; mantel 1.27 × 0.07 × 0.48 woodD; a stone chimney breast 0.76 wide up to the frieze with a wreath (r 0.17); a pine garland along the mantel; three stockings 0.27 below the shelf at house x 0.98 (red), 1.3 (sageD), 1.62 (red) with cream cuffs; three icing candles (0.18, 0.13, 0.16) with glowing flames.
- Fire: two crossed logs; three flame cards (w 0.4, h 0.34; layer scales 1, 0.72, 0.45; #ff9b3d→#ffd36b, #ffc04f→#fff0b0, #fff2c0→white), MeshBasicMaterial colour (2.6, 2.3, 2.0) with toneMapped false so the flames bloom; flicker each layer's scale and rotation. Fire light: PointLight #ff8a3a, distance 4.2, decay 1.8, 0.5 in front at y 0.3, intensity 2.6 + 0.6·sin(9.1t)·sin(5.3t) + 0.3·sin(17t).
- Workbench on the left wall centred at house z +0.25: 1.4 × 0.5, top at 0.5, A-frame legs, low shelf at 0.14; pegboard 1.24 × 0.5 above from y 0.66 with painted tool silhouettes (hammer, red-handled saw, chisel, 5 coloured pencils); on the bench a rocking horse (house z 0.63), a soldier (−0.2) and three 0.07 paint pots (red, blue, gold).
- Elf: a paper-doll rig at (−1.408, 0.19), yaw 0.5, scale 0.86, mirrored (scale.x = −1) to face the bench; red coat with gold trim, sageD trousers with cream stripes, brown boots, sageD mitts and pointed hat with a gold tip, pointed ears, holding a mallet. Rises at t0 + 3.0. Hammering: arm rotation z = 0.9 + max(0, sin 4.2t)^0.6.
- Two toy shelves on the right wall flanking its window at house z ±0.82: 0.66 wide × 1.62 tall × 0.3 deep, back #d9b98f, sides #b07a4c with a sloped top corner, boards #c08c5c at y 0.08, 0.5, 0.92, 1.34; three standee toys (×1.15) on each of the lower three boards from: drum, soldier, sailboat, ABC blocks, ball, doll.
- Tree in the back-left corner at (−1.818, −0.768), h 1.45: two crossed cards, 5 tiers, gold bead garlands, 14 glowing baubles (red, gold, blue, redL), a red pot with a gold band, a glowing star, three gifts at its foot.
- Braided rug: 9 concentric ellipses (0.95 × 0.62) in red, cream, sageD, cream at (0.25, 0.15), with a printed track (rails #7d8590 at 0.53 and 0.59, 48 woodD sleepers). Train: a red engine with a navy cab, then sageD and blue cars carrying parcels, on the ellipse 0.56 × 0.386 at 0.55 rad/s, cars 0.42 rad apart.
- Star lantern: two crossed 6-point stars (r 0.17 / 0.08, #ffe9b8 with a #fff6dc centre) at (0.1, 1.55, 0.05) on a cord to the ridge; move the house lamp there. Bunting: two strings across the room at z −0.55 and +0.45, top y = h − 0.12, sag 0.22, each with 14 pennants (0.12 × 0.13) cycling red, cream, sageD, gold.
- Nice List: a parchment scroll 0.34 × 0.64 on the front wall at house x −0.85, y 0.95, beside the door: "Nice List" in red, 9 ink lines each ticked in sageD. Clock on the back wall at house x −0.55, y 1.8.

The other four rooms:
- Hearth on the chimney's wall at the chimney's u (cabin house x −0.9, toy shop house z −0.7, hot chocolate house x +0.6, bakery house x −0.7): 0.8 × 0.78 × 0.3, opening 0.4 × 0.38, stone (cabin #a9998a, bakery #c98a6e, others #b5aa9c), a mantel, a fire 0.3 × 0.26 with flicker but no point light.
- Rug 1.2 × 0.84 with three nested borders and 7 stars (cabin red/cream, toy shop sageD/cream, bakery pink/icing, hot chocolate blueD/cream).
- Table at (0.05, −0.05), yaw 0.1: top 0.6 × 0.42 at y 0.4 with a runner in redL (hot chocolate blueL); two stools at ±0.45 with redD seats at 0.24; on the table a candle and the house's trade item (cabin sailboat, toy shop rocking horse, bakery pink cake with a cherry, hot chocolate two red mugs).
- Tree h 1.15 at (ix − 0.38, −iz + 0.38) with 2 gifts.
- Register every furniture footprint as a collision box.

### Ground
- One ground canvas 4096 × 2895 (round(4096·21.2/30)) mapped onto the sheet (flipY false, sRGB, anisotropy 8).
- Snow base #f7f3ec with 260 soft radial blobs, radius 40–280 px (60 % blue rgba(175,190,215,0.16), the rest warm rgba(255,250,240,0.35)), and 160 curved drift strokes in rgba(160,178,205,0.28).
- Plaza and paths: a mask of the plaza disc plus every path stroked at its width. Cobbles inside it: base #ece8f0, staggered rows on a 0.36 grid (row pitch 0.86·step), rounded stones 0.86 × 0.72 of the step with ±9 % jitter, toned #b6b0c2, #9d96ad or #cbc6d4, each with a soft highlight. Under the cobbles a soft shadow (the mask blurred 10 px at 16 %). Snow strokes (0.12–0.24 wide) along both path edges.
- River bed: a #d6dde6 bank stroke 2.25 wide, a #7393b2 water stroke 1.75 wide, three dashed flow lines (offsets −0.35, 0, 0.35).
- Rink: a #c9d9e4 ellipse with a white sheen and 40 white skate-scratch arcs.
- Finish: ±5 noise grain over everything, then 2600 white sparkles.
- Template lines during the build: plaza ring r 4.3 (3.0–3.9) plus a dashed inner ring r 4.05 (3.1–4.0); path edges (path i from 3.2 + 0.08i to 3.9 + 0.08i); river banks (3.35–4.4); flow marks, which are plain G dashes, not arrows: sample the river with catmull(RIVER, 12) and for i = 1, 8, 15, … 64 stroke rv[i] → rv[i + 2] from 3.9 + 0.01i over 0.2 s (w 2.2); rink oval (3.5–4.2); 70 snowflake attempts at random spots within the sheet less 1 unit at each side, skipped when within 4.8 of the tree (plaza r 4.3 + 0.5), each 3 G strokes of half-length 0.12–0.22 at angles k·π/3 + 0–0.2, all three from t0 = 3.6 + 1.6r over 0.15 s; sheet border inset 0.55 (2.95–3.8); corner registration crosses and circles (2.95–3.1); title block: frame x 8.1–14.15, z 8.25–9.75 in R (3.05–3.5) and a divider at z 9.2 in G (3.4–3.6). The lettering is stroked (not filled) into G straight onto the ink canvas in pixels (102.4 px per unit), left-aligned, textBaseline middle, with no fitting: `63px "Instrument Serif"`, lineWidth 2.6, "The Christmas Paper World" at (8.4, 8.75); `600 20px Inter`, lineWidth 1.8, "VILLAGE TEMPLATE  ·  SHEET 1 OF 1  ·  CUT, FOLD AND WATCH" (two spaces each side of the middots) at (8.42, 9.45). One G sweep reveals the whole block from 3.5 to 4.4 along +x; compass rose at (−13, 8.7): circle r 0.7 plus N–S and E–W diamonds.
- The ground's colour floods out from the tree: wash time 5.9 + 4.6·(d/17)^0.85, faded in over 0.55 s and jittered ±0.25 s by the paper fibre (centre at 5.9 s, far corners about 10.5 s).

## 4. Landscape, characters, snow, renderer and post

Palette names below come from the shared print palette: red #b9473d, redD #933631, redL #cf6a5c, gold #d7a94f, goldL #ecc97f, goldD #a97f34, sage #8fa98a, sageD #6b8a6c, pine #5d7c62, blue #7b93aa, navy #3d5068, cream #f3ead9, snow #fbf8f2, wood #a77b54, woodD #7e5a3e, woodL #c49b72, stone #c9bfb2, glass #f1c27a, glassD #d9954a.

### Shared mechanisms
- Drive every hinge with an analytic damped-spring driver: v goes from 0 (flat) to 1 (built) starting at t0. Overshoot above 1 is multiplied by `latch`. Presets as (Hz, ζ, latch):

  | preset | Hz | ζ | latch |
  |---|---|---|---|
  | wall | 1.05 | .64 | .35 |
  | roof | .95 | .6 | .5 |
  | panel | 1.5 | .58 | .6 |
  | flap | 2.2 | .52 | .8 |
  | tiny | 3.0 | .5 | .9 |
  | limb | 2.6 | .55 | .9 |
  | slow | .7 | .8 | .3 |

- Lying angle `LIE = π/2 − 0.012`. Stop a whisker short of flat so stacked cards never z-fight.
- **Stander:** a group hinged on its base line. `rotation.x = LIE·(1−v)`, so the piece lies on its back toward +z, printed face down. While flat, lift the hinge by `under·clamp(1−1.8v)`, where `under` is the thickness of the fins folded beneath it.
- **Fan:** one full main card (t = 0.026 default) plus half-profile fins (thickness 0.8t, `cut:false`, so only the main outline is plotted and cut). Fins hinge on the spine (local y).
  - Fins with |deg| ≤ 90 start folded at 0. Fins with |deg| > 90 start folded at ±π, lying on the other face.
  - Group the fins by side and half. Within each group, assign layers by increasing travel. Stack each fin at z = side·(t/2 + (layer+0.5)·ft + 0.002) and ease that offset to 0 by `smooth(0, 0.45, v)`.
  - The outermost layer opens first, with `gap` seconds between fins (flap preset).
  - A fan of fins reads round from every side.

### Pines
- **Profile:** height h, width w = h·slim. Tiers: 5 if h > 3.1, else 4. Trunk is 0.1h tall and 0.08w wide. tierH = (h − trunkH)/(tiers − 0.35). Tier k sits at base trunkH + 0.92·k·tierH with half-width w(0.38 + 0.62(1 − k/tiers))(0.95 + rnd·0.07) and an inner notch at 0.42 of that. Give each hem 3 soft scallops.
- **Paint:** vertical gradient per tier using one of three tone triples: [#486650, #5d7c62, #7f9c7c], [#55755f, #6f8f72, #8fac8c], [#4a6a5a, #668a74, #88a892]. Add 29 needle strokes per tier at 50% opacity, snow lying on each tier's shoulders, a woodD trunk and grain at 0.12.
- **Unfold:** fins at ±45, ±90 and ±135°, opening from t0 + 0.42 with gap 0.07. Use the wall preset if h > 3.1, otherwise panel. Print a dashed fold guide along the spine at inkT + 0.4.
- **Sway:** ramp in from t0 + 2 over 2 s. z = 0.6°·sin(0.55A + ph), x = 0.35°·sin(0.43A + 1.3ph), with ph = 1.7·seed (A = animation time).
- **Layout:** 14 pines as [x, z, h, lie°, slim]:
  - (−14.07, −9.9, 3.2, 0, .28), (−14.07, −3, 2.6, 180, .28), (14.24, −9.9, 3.1, 0, .24), (14.24, −2.4, 2.5, 180, .26)
  - (−5.18, −6.4, 2.7, 180, .24), (5.12, −6.6, 2.7, 180, .22), (−7.4, −0.6, 2.1, 90, .36), (7.2, −0.9, 2.0, 90, .36)
  - (−14.8, 9.3, 3, 90, .36), (−11.5, 9.8, 2.2, 90, .36), (14, 5.8, 3, 0, .32), (12.4, 9.7, 2.4, −90, .36)
  - (9.6, 9.8, 2, −90, .36), (1.6, 9.6, 2.3, 90, .36)
- **Pine timing:** order = (atan2 about the tree + 1.25π) mod 2π / 2π.
  - t0 = 10.1 + 2.6·order + rnd·0.2
  - inkT = 3.7 + 1.1·order
  - cutT = 5.3 + 0.6·order
  - lie angle gets ±0.06 rad jitter
- **Spruces:** 5 small pines (h = 1.25 + 0.15·(i%3), slim 0.42, t0 = 12.0 + 0.1i) at (−4.4, 0.9), (5.4, 1.0), (−6.9, 4.6), (−3.4, −4.4), (3.4, −4.4).

### Hero tree (accordion)
Place it at (0, −0.4) with t0 = 10.9, inkT 3.4, cutT 5.15. The exact construction, with the finished silhouette to check against, is in section 9.

- **Tiers:** 7 tiers with R = [1.85, 1.58, 1.32, 1.08, 0.86, 0.66, 0.46] and y = 4.3 − 1.3R. Each tier is 18 wedge panels (α = π/9).
  - Wedge outline: 7-step arc, scalloped by 1 − 0.06·sin(sπ). Odd panels use R·0.985.
  - Thickness 0.024. Flat stacking height 0.034 + 0.024 + 0.05k.
  - Greens, bottom to top: #4f7058, #5a7d62, #66896c, #729476, #7f9f80, #8cab8a, #9ab796. Each panel gets a radial gradient, 6 needle strokes, a snow rim band (0.84–1.02R), 5 gold dots at 0.62R and one bulb at 0.72R: #fff3d0 with a glow disc in #ffd27a / #ff9a74 / #ffe6a8 / #a9d4ff / #ffc25a.
- **Rigid pleats (subtle):** mountain creases dip φm and valley creases dip φv = atan2(B, A) + acos(cos α / hypot(A, B)), with A = cos φm·cos α and B = sin φm. This keeps every panel a flat rigid card.
  - Final φm = 0.7.
  - Orient each panel from its two crease directions, d(az, φ) = (cos az·cos φ, −sin φ, sin az·cos φ), at azimuths −iα and −(i+1)α. Build the basis (a, n×a, n).
  - If a tier would droop into the tier beneath it, binary-search φm (14 iterations).
- **Lift:** pull the top tier up with a slow driver (0.55 Hz, ζ 0.74). Every lower tier hangs from the one above it. Its own spring (0.75 Hz, ζ 0.7, t0 + 0.55 + 0.1·(5−k)) only takes over once it is caught up.
  - y = max(own, above − 0.036 − spacerMax, flat).
  - Cone open driver: t0 + 0.15 + 0.11(6−k), 1.0 Hz, ζ 0.66, latch 0.4.
- **Spacers:** between tiers, two crossed Z-folded ribbons, each folding at 55°. Ribbon width 0.22 woodD for the trunk, 0.14 #6f5a44 above it; thickness 0.01.
- **Star:** two gold cards (5 points, outer 0.44, inner 0.2, centre y 0.42, t 0.035, radial gradient goldL→goldD, glow #ffd890, glowT 23.0). There is no slot and no stem. The star group sits at the top tier's live y + 0.018 with rotation.x = LIE·(1 − v), v on a flap driver at t0 + 1.2, so it lies on the top tier and then stands. The second card's hinge turns (π/2)·clamp(v2, 0, 1.08) about y (v2 from t0 + 3.0) with z offset −0.036·(1 − smooth(0, 0.4, v2)), so the two cards end up crossed at 90°, simply passing through each other.
- **Baubles:** 24 in total (tiers 0–5, 5,5,4,4,3,3 per tier). Each is two crossed discs (r 0.11, t 0.016) in red, gold, blue, redL or goldL, folded under the rim. They swing down at t0 + 2.3 + 0.12k + 0.05i. After 19.5 s they turn on their threads: 0.75·sin(A(0.55 + 0.12(i%3)) + 1.9i).
- **Bows:** 9 bows on the three lower rings, flipping up at t0 + 2.05 onwards.
- **Tree lights:** clicking the tree cycles four modes, crossfading over 0.9 s:
  - steady: 1
  - twinkle: 0.2 + pow(0.5 + 0.5·sin(A(1.8 + 3.6·fract(37.13g)) + 211g), 2)
  - chase upward: 0.15 + 1.25·pow(0.5 + 0.5·sin(4.2A − 9(g − 20.2)), 5)
  - breathe: 0.4 + 0.8(0.5 + 0.5·sin 1.7A)

  Here g is the bulb's glowT, and the result is ×1.2. Bulb glowT = 20.2 + 0.42k + 0.06(i%3), so the lights climb the tree.
- **Inner light:** a PointLight #ffc477 (range 8.5, decay 1.7) at y 2.2, power 4.2, glowT 20.6, modulated by the mode's average.

### Other landscape pieces
- **Fence ring:** radius 3.0 round the tree at angles i/10·2π + 0.31. Skip i = 2 so the gate faces the camera.
  - Height 0.5, cream, t0 = 11.4 + 0.07i. Pieces 6–8 lie inward, the rest outward.
  - Shape: pickets 0.13 wide with 0.08 gaps, pointed tops (0.84h → h), rail holes from 0.16h to 0.48h, snow caps, thickness 0.03.
  - One extra fence at (8.9, 5.2), length 1.4, h 0.55, woodL, t0 11.8.
- **Gift boxes:** a cross net (4 sides at 0.07 s stagger) folds into a box. The lid closes at +0.45 and a bow tab cut from the lid pops up 83° at +0.78. 6 round the tree at r 2.35, angles [0.35, 0.95, 2.15, 2.75, 3.4, 5.95], sizes 0.27–0.32, t0 = 13.4 + 0.12i.
- **Lanterns:** a navy post (h 2.15) with a lamp head, as a fan with ±90° fins (t 0.03).
  - Glass pane: radial gradient #fff1c4→glassD, with a white glow mask.
  - Pennant 0.42 × 0.4, red or sageD, folded behind the post. It swings out at t0 + 0.95 and then waves 0.12·sin(1.3A + x).
  - PointLight #ffb35e (range 5.5, decay 1.7, power 2.2) at (0, h − 0.2, 0.25).
  - 9 lanterns: on r 3.88 at angles 0.45, 1.15, 1.98, 2.75, 4.0, 5.42, plus (6.6, 1.95), (−6.4, −2), (6.2, −1.9). t0 = 11.6 + 0.13i; glowT = 19.0 + 0.22i.
- **River:** wave strips every 0.46 along the Catmull-Rom curve through [(−16.5, 6.2), (−13, 6.6), (−10, 7.5), (−7.2, 8.45), (−4.2, 9.25), (−1.6, 10), (0.6, 11.4)].
  - Width 1.61. Height 0.17 + 0.035(k%3). Crest 0.72 + 0.28·sin(1.9q + k%3).
  - Tones #8eaecb, #7d9fbf, #a4c0d8, with a foam band.
  - Each strip rises from LIE to 1.05 rad at 10.2 + 0.045k, then rocks 0.12·sin(1.7A − 0.55k) as a travelling wave.
  - Leave out strips within 2.1 of the bridge.
- **Bridge:** at (−7.15, 8.45). 14 stone/snow slats (deck width 1.05, arc length 3.6) bend from flat to a 1.42 rad arc along a circle of radius L/θ (slow, 0.72 Hz, ζ 0.78, t0 10.7). Stone-brick parapets follow the arch (+0.42) and stand at +0.95.
- **Rink:** ellipse centred (5.9, 6.6), rx 2.3, rz 1.25. 22 boards (skip 15 and 16 for the gate), 0.34 tall, alternating red and cream with a snow band. They stand at 11.9 + 0.9·i/22.
- **Snowman:** at (9.7, 6.3), t0 12.9.
  - Balls (y, r): (0.42, 0.44), (1.05, 0.33), (1.55, 0.25), white→#d6deea.
  - Hat #2f2f36 with a red band; red scarf.
  - The face goes on the main card only. Fins at ±60 and ±120 are blank.
  - Stick arms swing out from behind at +1.05.
- **Other pieces:**
  - Bench at (5.9, 9.4), t0 12.4: back, then ends, then the seat drops level.
  - Two signposts: arrows fold out behind the post. Labels are Inter 600: "Ice rink / Workshop / North Pole" at (0, 6.7) and "Bridge / Bakery" at (−5.6, 6.2).
  - Two market stalls at (−5.2, 2.9), t0 8.35 and (−2.8, 6.7), t0 8.75. The canopy swings from folded over the back to 90° + 0.42 tilt; the valance drops and the posts stand. They are hinged 3D stalls, not flat panels: see section 9 for the signposts and stalls, exactly.

### Characters
Use one atlas, "folk" (4096 px at 230 px/unit). Card thickness is 0.014 and layer gap 0.018. Print both faces.

- **Cutting:** draw each part as a union of capsules, circles and splines into a canvas at 0.0035 units per pixel. Trace the outline with marching squares and simplify it with RDP (ε 0.6 px). Enclosed gaps over 40 px become holes (the sleigh needs them).
- **Rig:** S (stand hinge at the feet) → SC (scale) → body → parts on pivots.
  - Joints only rotate about z, in the card's own plane.
  - Layer each part in z so limbs pass in front of or behind the body, never through it: armF −3, legF −2, legN −1, torso 0, head +1, armN +2 (in gaps). The hat is a child of the head at z 0.024.
  - Pivots carry printed brass brads.
- **Person** (kid scale about 0.95 tall, profile facing +x):
  - hip 0.34 (0.37 on skates); shoulder (0, 0.555)
  - head pivot (0, 0.6): head circle r 0.115 plus a nose
  - hat hinged at the brim (y 0.205): beanie with pom, a pointed elf hat with a gold bell, or a Santa hat with trim
  - far limbs shaded −0.14
- **Unfold:** stand on the panel preset. Arms follow at +0.42 (limb), the head lifts from −0.38 rad at +0.5, and the hat flips from π at +0.66.
- **Kids:** 3 kids on a ring of r 3.45 round the tree, starting at angles 1.38, 1.6 and 1.82. t0 = 15.15 + 0.22i.
  - Card plane tangent to the ring (`rot.y = π/2 − a`).
  - They walk clockwise from 16.9 + 0.12i at 0.3 units/s, with a 0.9 s speed ramp: the ring angle decreases, a = a0 − dist/3.45.
  - Gait phase = dist/0.55·2π. Legs ±0.42, arms ∓0.36, hip drop 0.34(cos(0.42·sin) − 1).
  - Kid 0 carries a gift, arms held at 1.15 and 1.05.
- **Sleigh:** at (4.75, 3.95). Both side panels are red bodies on gold scrollwork, with runners and holes, t 0.022, at z ±0.33.
  - Order: far side 14.0 (wall), back rest at x −0.9 at 14.22, Santa at 14.32, near side 14.62. The sleigh has no floor.
  - Santa is a person puppet at scale 1.22 (about 1.16 tall), STANDING in the sleigh with his feet on the sheet at sleigh x −0.12, facing +x, arms at rest 1.2 (near) and 0.9 (far). Red coat and trousers, white trim, belly, beard and belt, black boots and mitts, Santa hat. While flat he lies across the near panel (under = side thickness + 0.006), so he must rise before it.
- **Reindeer:** two, at +1.5 and +2.6 in x, scale 0.85. Fur #9a6a48 and belly #dcc09a. The lead deer has a red nose #c4473d; the other #3a2a22. Harness straps run back along the flanks.
  - t0 = 14.55 + 0.28i. Legs untuck at +0.4 and antlers flip up at +0.75.
  - Idle: head nod 0.08·sin(0.9A); a paw lift of 0.55·max(0, sin(0.7A))⁶.
- **Elves:** at (3.15, 4.7) and (3.3, 2.72), scale 0.8, with striped stockings, ears and a zigzag hem. Root yaw 0, inkT 4.55 + 0.05i, cutT 5.75, t0 = 14.45 + 0.2i. Coats sageD and pine, hats red and #c99a3e. Rest arms 0.35 (near) and −0.25 (far).
- **Sleigh gifts:** three gift boxes, t0 = 14.15 + 0.16i, inkT 4.5, cutT 5.7 (positions in section 9).
- **Gift toss:** gifts sit at (2.2, 3.95), (2.3, 5.0) and (1.4, 4.7). Each toss starts at 16.05 + 0.5i and lasts 0.8 s with smootherstep.
  - Arc height 1.15·sin(πu); one tumble of −2π about z.
  - They land in sleigh slots (−0.66, 0, ±0.15); the third stacks at y 0.26.
  - The elf winds up 0.35 s before: sin over 0.9 s, armN +2.1, armF +1.6, lean 0.12.
- **Skaters:** two, opposite ends of the rink (θ0 = π and 0). Root yaw −π/2 for θ0 = 0, else +π/2; inkT 4.6, cutT 5.8; t0 = 15.0 + 0.25i. Rest arms 0.5 and −0.4.
  - Position: x = 5.9 + 1.55·cos θ, z = 6.6 + 0.72·sin θ.
  - θ = θ0 + 0.42 rad/s, ramping over 1.5 s, starting at 16.4 + 0.1i.
  - Face the tangent (−1.55·sin θ, 0.72·cos θ).
  - Stroke = sin(2.1A + θ0). Arms out at 1.25 and −1.0. Lean −0.1, and tilt SC.x 0.13 into the curve.
- **Birds:** two robins, wings folded down, perched at (−5.5, −4.2) and (5.3, −4.6) with flight phases 0 and 0.95π, scale 1.3, root yaw 0, inkT 4.8, cutT 5.9, t0 = 15.6 + 0.3i (flap preset), wings unfold at t0 + 0.4. They take off at 18.4 + 0.5i and circle the tree at R 4.7 + 0.6i, y 4.3 − 0.35i, 0.36 − 0.05i rad/s. Flap sin(15A) with glides.
- **Click reactions** (2.2 s each, and only the clicked character reacts): kid jumps 0.22 and waves; elf jumps and spins 2π; skater double spin; Santa waves; deer rears up.
- **Edge-on (subtle):** a puppet is a 0.014 card, so seen edge-on it shrinks to a thin line and nearly disappears. Orient every puppet and path so the main camera sees it broadside. All their motion stays in their own plane, so it reads in profile. Only the fans (pines, lanterns, snowman) read from every angle. The spin reactions pass through edge-on on purpose, so they read as paper flipping.

### Snow and smoke
- **Snow:** an InstancedMesh of 520 flakes (420 in 9:16). Dynamic usage, no frustum culling, no shadows.
  - Flake: a six-armed outline with barbs, as a card at t 0.08 × size.
  - Material: MeshStandardMaterial #fbf8f2, roughness 0.92, DoubleSide, emissive #b8b2a8 at 0.32, so the paper never goes dark on its shadow side.
  - Per flake, from hashes: fall 0.36–0.64 u/s, first appearance after 0–3.5 s at a height of 0.5–8 (as if it had already been snowing), size 0.075–0.135, sway 0.25–0.6 at 0.6–1.5 Hz, spin ±2.5 rad/s about a random axis.
  - Near the ground, slerp each flake to lying flat (smooth(0.8, 0, y)). It rests on the ground for 2.4 s, fades over the last 0.7 s, then respawns at a new spot from y 8.
  - Flakes fade on roofs and within 0.4–1.3 of the camera.
  - Start at 18.4 s. Overall visibility is smooth(18.3, 19, T).
  - Make each flake a pure function of time, so the snow can be seeked.
- **Smoke** (on chimneys): a hinged chain of 4 lobed cardstock puffs, size 0.3 + 0.09i, #f6f3ee with a blue-grey base gradient. The chain's base is at (0, H + 0.06, wz/2) on the chimney. Each puff unfurls with rotation.x = −(π/2)(1 − v), v on a tiny driver at chimney t0 + 3.15 + 0.14i. The idle starts only once the last puff is 90 % open: k = clamp((T − t0 − 4.17)/2), and per puff rotation.z = k(0.1 + 0.07·sin(0.6A + 0.8i)), rotation.y = 0.35k·sin(0.25A + 1.3i), rotation.x = unfurl + 0.05k·sin(0.45A + i). The rotations add up along the chain, so the plume curls.

### World registry (how every structure appears)
- **Lift:** each structure starts sunk by its flat stack height + 0.004. Raise it with spring(T − cutT − 0.35, 3.2 Hz, ζ 0.7). Show it from T 2.85 and let it cast shadows from cutT + 0.2.
- **Bake:** lay the whole world flat once. Each card's UV1 is its sheet position. Tag the upward face as the template face.
  - Wash time = riseT − 0.55, spread 0.45 along the card.
  - Plot the outline over clamp(0.35 + 0.045·perimeter, 0.4, 1.3) s, offset 0.06 s per card. The colour sweep starts 0.25 s later.
  - Cut stroke at cutT. Dashed red fold guides draw over 0.35 s.
  - Print lowest cards first, so upper cards cover lower ones.

### Renderer, lights and moods
- **Renderer:** antialias off (MSAA happens in the render target). Pixel ratio min(dpr, 1.5), or 2 with `?hq`; on small touch screens 1.25 and a 2048 shadow map. PCFShadowMap. sRGB output. Tone mapping off, because ACES is done in the grade pass.
- **Scene:** background and fog #4a4240, Fog 60–190. Environment is RoomEnvironment through PMREM (σ 0.04). Camera fov 30, near 0.2, far 320.
- **Key light:** directional, 4096² shadow map. Shadow box ±20 × ±15, near/far 1–90, bias −0.00025, normalBias 0.018, radius 3.5. Place it at distance 40 from the mood's elevation and azimuth.
- **Other lights:** hemisphere light. Rim light #b8c8ff at (10, 12, −30) with intensity 0.6 × night.
- **Moods:** blend by normalised weights.

  | mood | key colour | key I | el° | az° | hemi sky | hemi ground | hemi I | env | bg/fog | exposure | glow |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | day | #ffe6c4 | 2.5 | 50 | −40 | #d9e0f0 | #9c8670 | .55 | .2 | #3c3331 | .92 | 0 |
  | dusk | #ffc68c | 2.35 | 27 | −48 | #c4bfd6 | #8c6a50 | .56 | .17 | #3a2a24 | .97 | 1.0 |
  | night | #9fb3e8 | 0.5 | 40 | 30 | #3a4a80 | #2a2231 | .32 | .05 | #12172a | 1.05 | 1.35 |

  The intro tweens day→dusk from 18.0 s over 3.2 s (sine.inOut). The mood button cycles dusk → night → day over 2.4 s.
- **Glow:** emissive = glow mask × #ffb062 × 2.4 × uGlow × smooth(glowT, glowT + 0.45, T) × (1 + 0.07·sin·sin flicker). Cut edges never glow.
- **Point lights:** intensity = uGlow × power × smooth(glowT, +0.5) × candle flicker.
- **Order the lights come on:** house windows from 18.7 (cabin), 19.1, 19.4, 19.7 to 20.0, each window +0.09; house lamps #ffad5c, power 7 (9 for the workshop). Then lanterns 19.0–20.76, tree bulbs 20.2 → 22.8 climbing the tiers, and the star at 23.0.

### Post-processing (the "photographed miniature")
Pass order: scene → GTAO → depth of field → bloom (in place) → grade to the screen.

1. **Scene target:** HalfFloat, linear, 4× MSAA, float depth texture.
2. **GTAO:** `new GTAOPass(scene, camera, 4, 4)` with no depth or normal textures supplied, so it renders its own G-buffer (geometry normals, not the paper relief). Radius 0.9, distanceExponent 1.6, thickness 1.2, 16 samples, world-space radius. Denoise with lumaPhi 10, depthPhi 2, normalPhi 3, radius 6, 2 rings, 16 samples. Blend 1.0. It gives contact shadows where the cards meet the sheet.
3. **Tilt-shift depth of field:** a single-pass gather.
   - CoC = min(maxR, aperture·|z − focus|/z) in pixels, from linearised depth.
   - Samples follow a golden-angle spiral (2.39996 rad), r += radScale/r, until maxR.
   - Rotate the spiral per pixel with interleaved gradient noise, so bright edges turn into grain instead of stripes.
   - Samples behind the centre pixel get their CoC clamped to 2·r0.
   - Weight = smoothstep(r − 0.5, r + 0.5, CoC). A rejected sample adds the running mean.
   - Scale aperture and maxR (14) by height/1080. radScale = max(1.1, 1.45·√k)/quality.
   - The camera sets focus and aperture: 0 while top-down, up to 46 close in. In orbit, aperture = clamp(lerp(46, 14, (dist − 7)/30)).
4. **Bloom:** UnrealBloom, strength 0.5, radius 0.62, threshold 2.4 in linear HDR. Only lamps, windows, bulbs and the background bokeh spheres bloom (46 spheres, #ffb867/#ffd9a0 at ×6–12, at r 70–100). Run it after the depth of field, so the bokeh discs glow.
5. **Grade:** colour × exposure × tint (1.02, 1, 0.97).
   - ACES fit (2.51, 0.03, 2.43, 0.59, 0.14).
   - Saturation 0.96 (Rec.709 luma), contrast 1.04 about 0.5, shadow lift (0.018, 0.012, 0.03)·(1 − c).
   - Vignette 0.32·smoothstep(0.25, 1.05, r), aspect-corrected.
   - Encode to sRGB by hand. Add grain ±0.009 after encoding, reseeded every frame. Do not let three.js encode as well, or the image is encoded twice.

## 5. Camera

### Build camera: one continuous move with no holds
- Interpolate every channel on its own with a monotone cubic Hermite (Fritsch–Carlson). Tangents are 0 at both ends and wherever the slope changes sign, so the move eases in at 0, eases out at 28 and never overshoots.
- Position = target + dist·(sin az·cos el, sin el, cos az·cos el), el clamped to −10…89.999.
- **Subtle:** orient with `Euler(−el, az, 0, 'YXZ')`, not lookAt. lookAt loses the azimuth in the straight-down opening, and in 9:16 that azimuth (90°) is what makes the sheet run up the screen.
- Post focus = distance from the camera to the focus point along the view axis (min 0.5); with no focus point use the target. `ap` is the tilt-shift aperture. Near plane 0.2.

TREE = (0, 3.0, −0.4).

16:9 keys (fov 30):

| t | target | az° | el° | dist | focus | ap |
|---|---|---|---|---|---|---|
| 0 | 0,0,0 | 0 | 90 | 47 | – | 0 |
| 3.0 | 0,0,0 | 0 | 90 | 44.5 | – | 0 |
| 5.6 | 0,0,0.3 | 0 | 88.5 | 40.5 | – | 0 |
| 8.0 | 0,0.4,−1.2 | −4 | 62 | 32 | 0,1.2,−5 | 10 |
| 10.4 | 0,0.9,−1.4 | −12 | 43 | 27.5 | −1,1.2,−5 | 22 |
| 12.6 | 0.4,1.4,−0.8 | 2 | 35 | 22.5 | TREE | 30 |
| 14.8 | 3.4,1.0,1.6 | 24 | 29 | 18.5 | 4.8,0.8,3 | 36 |
| 16.8 | 5.0,0.9,2.8 | 36 | 21 | 14.5 | 6.4,0.8,3 | 42 |
| 18.8 | 5.6,1.1,3.8 | 46 | 15.5 | 12.8 | 6.2,0.8,5.6 | 46 |
| 20.8 | 2.4,1.5,4.6 | 20 | 13.5 | 13.0 | 1.6,0.9,5.4 | 46 |
| 21.6 | 1.2,1.6,4.4 | 10 | 13.5 | 13.4 | TREE | 44 |
| 23.2 | −2.6,1.7,3.6 | −14 | 15 | 14.8 | TREE | 42 |
| 25.2 | −1.4,1.6,0.2 | −24 | 24 | 21.5 | TREE | 34 |
| 28.0 | 0,0.5,0.5 | −8 | 38 | 37.5 | TREE | 16 |

9:16 keys (fov 40):

| t | target | az° | el° | dist | focus | ap |
|---|---|---|---|---|---|---|
| 0 | 0,0,0 | 90 | 90 | 58 | – | 0 |
| 3.0 | 0,0,0 | 90 | 90 | 54 | – | 0 |
| 5.6 | 0,0,0 | 90 | 88.5 | 50 | – | 0 |
| 8.0 | 0,0.4,−1.0 | 66 | 64 | 41 | 0,1.2,−5 | 8 |
| 10.4 | 0,0.9,−1.2 | 38 | 46 | 34 | −1,1.2,−5 | 18 |
| 12.6 | 0,1.6,−0.6 | 18 | 34 | 27 | TREE | 24 |
| 14.8 | 3.6,1,1.8 | 28 | 28 | 22 | 4.8,0.8,3 | 30 |
| 16.8 | 5.2,1,2.8 | 40 | 20 | 17.5 | 6.4,0.8,3 | 36 |
| 18.8 | 5.6,1.2,3.8 | 48 | 15.5 | 15.5 | 6.2,0.8,5.6 | 40 |
| 20.8 | 2.4,1.6,4.6 | 22 | 13.5 | 15.5 | 1.6,0.9,5.4 | 40 |
| 21.6 | 1.2,1.8,4.4 | 12 | 13.5 | 16 | TREE | 38 |
| 23.2 | −2.2,1.9,3.6 | −12 | 15 | 17.5 | TREE | 36 |
| 25.2 | −1,1.8,0.2 | −20 | 24 | 25 | TREE | 30 |
| 28 | 0,1.6,−0.9 | −4 | 32 | 37 | TREE | 24 |

### Explore camera
OrbitControls, created once and started from the last build pose: damping 0.07, rotateSpeed 0.55, zoomSpeed 0.7, panSpeed 0.6, screenSpacePanning false; distance 6–52; polar angle 4°–81° (never under the table). On every change clamp the target to x ±11, z ±8, y 0–3. Focus = distance to the target; aperture = clamp(lerp(46, 14, (dist − 7)/30), 14, 46). Canvas cursors: `.grab`, `.grabbing` while dragging, `.pointer` on hover.

### Camera blends (into and out of Walk mode and the sleigh chase)
Position, target, fov, aperture and focus all blend. Blends that go down into the village travel across first, then come down (horizontal smoother(0, 0.82), vertical smoother(0.18, 1)); blends back up rise first, then travel. Target, fov, aperture and focus use smoother(0, 1).

## 6. Interaction

### Picking
- Raycast against every root group; the first visible hit decides, so a piece in front blocks what is behind it. Each mesh carries `userData.click = {fn, label}`.
- A click is a pointerup within 450 ms and 6 px of its pointerdown.
- Hover runs only on devices with hover and only while no button is pressed; it shows the hint "Name · verb":

| Label | Name · verb |
|---|---|
| cabin, workshop, toyshop, cocoa, bakery | The log cabin / Santa's workshop / The toy shop / Hot chocolate / The gingerbread bakery · open the door (· step inside once the door is open) |
| tree | The tree · change the lights |
| sleigh, gifts in it | Santa's sleigh · take it for a spin |
| kid / elf / skater / santa / deer | Children · a jump for joy / An elf · a hop and a spin / A skater · a twirl / Santa · a wave / A reindeer · it rears up |

### Houses and doors
- Clicking a closed door opens it; clicking a house whose door is open (v > 0.5) steps inside.
- Door angle = −1.8·v; opens on a spring at 1.1 Hz ζ 0.5, closes at 1.5 Hz ζ 0.62. An open door closes by itself 7 s after it opened unless someone holds it; a held door closes 2.5 s after it is let go. Doors cannot open before the house's fold t0 + 4.5.

### Tree, characters, sleigh
- Tree clicks cycle Steady glow → Twinkling lights → Chasing lights → Slow breathing lights (0.9 s crossfade), shown as a toast.
- Character clicks start a 2.2 s action: kid jumps 0.22 over 0.6 s with arms up; elf hops 0.18 and spins once in 0.7 s; skater turns twice in 1.4 s with arms up; Santa waves for 2 s; reindeer rears 0.32 rad over 1.1 s.
- **Sleigh flight** (from explore only): reparent the sleigh, Santa, the gifts and both reindeer into one flight frame (identity at rest). Fly a centripetal Catmull-Rom through (4.72,0,3.95), (6.2,0,3.96), (7.9,.55,4.05), (10.2,2.1,4.7), (12.4,3.5,6.7), (13,4.6,9.6), (9.5,5.4,12.6), (0,5.8,13.4), (−8.5,5.8,12.8), (−14,5.9,9.6), (−15,6,6.6), (−12.2,5.9,4.6), (−7,3.3,4.12), (−1.5,1.45,4.08), (2.2,.35,4) and back to (4.72,0,3.95). Cruise at 7.2 units/s, easing in over 2.2 s and out over 2.8 s; tabulate the distance (N = 600) and normalise it so the sleigh lands exactly. Heading yaw = atan2(−tan.z, tan.x), eased in over the first 0.6 s and out over the last 1.2 s (smoother). Pitch = clamp(atan2(tan.y, horizontal length), ±0.4), then clamped again to [−asin(min(1, y/3.4)), asin(min(1, (y + 0.02)/1.1))] so a runner or an antler never digs in. Bank = clamp(−2.2·Δyaw/ds, ±0.45)·smoother(0, 1, y), damped at rate 4. Set the flight frame's rotation as `rotation.set(roll, yaw, pitch, 'YZX')`. The reindeer gallop while airborne. The chase camera stands at the WORLD position (0.35·x, 9.5, 23) (x of the sleigh), high in front of the village, never among the roofs. It aims 1.1 ahead along the heading (horizontal tangent smoothed at rate 1.4) and 0.7 up; fov clamp(2·atan(5.2/dist), 20°, 34°), aperture 30. The view's position follows at rate 2, its target at rate 6 and its fov at rate 2 (lerp by 1 − e^(−rate·dt)); blend in over 2 s, and 0.5 s after landing blend back to orbit over 2.2 s. Toast "Santa takes the sleigh round the village".

### Walk mode (Walk button; its label becomes "Leave", aria-pressed)
- Start at (0, 5.2), yaw 0 (facing −z), pitch 0.08; blend in over 2 s. Eye height 0.82; head bob 0.012·sin(ph)·min(1, |speed|) with ph += |speed|·7·dt; look target 3 ahead.
- Outdoors fov 50, aperture 12, focus 3.2. Indoors fov 58 (eased at rate 3), aperture 7, focus 1.6. Near plane 0.04.
- Controls: W/↑ forward, S/↓ back; A/← and D/→ turn at 1.4 rad/s (no strafing). Drag to look: yaw += dx·0.0045, pitch += dy·0.0035, pitch clamped −0.55…0.6. Holding the pointer still for 280 ms walks forward. Scroll adds a push of −deltaY·0.012 (clamped ±3, decaying e^−3t). Arrow keys preventDefault; window blur clears the keys; Escape leaves. Speed approaches clamp(input, −1, 1.6)·1.5 at rate 5.
- Collision: stay within |x| ≤ 14.4 and |z| ≤ 10 (0.6 inside the sheet edge). Capture the boxes once when the walk starts: one world Box3 per root group whose top is above 0.15, padded 0.3. Skip kids, skaters, birds, the river waves and the houses (houses get their own boxes, below). Each fence panel and each rink board is its own root, so the gaps between them stay walkable; the bridge is one box and blocks. Houses are four thin wall boxes plus furniture boxes, padded 0.16; the doorway is passable while the door is open more than 0.6. When blocked, slide: full move, else x only, else z only, else stop.
- Doors open when you come within 1.15 of a doorway, stay held while you are near or inside, and are released beyond 1.7. You are inside while within a house's inner walls; rooms are drawn only while the door is open or someone is inside.
- Clicking a house from orbit: open and hold its door, enter the walk 1.35 outside the door facing in, and auto-walk front (0.45 out) → sill → in (as far as is free, up to about 1.05, at least 0.4). Auto-walk steers yaw at rate 5 with steps of 0.3–0.75 and reaches a waypoint within 0.06; any key cancels it, and it gives up when stuck for 1.2 s. Clicking a house while walking auto-walks in if you are within 4 of the door, otherwise shows "Walk up to the door to go in".
- Leaving from inside (Esc or Leave): auto-walk out through the door first, then blend back to the saved orbit pose over 1.7 s, rising first, so the camera never passes through a roof. The sleigh does not fly in walk mode.

### Day and night
After the build the mood is dusk and the button reads "Night" with a moon icon. The cycle is dusk → night → day, with toasts "Night falls", "Daylight", "Golden hour" and labels Day (sun), Dusk (horizon), Night (moon). Each change is a 2.4 s sine.inOut tween that kills the previous mood tween. The mood table is in section 4.

### Hints (each shown once, after the build)
- Desktop: "Drag to look around · scroll to zoom · click the houses, the tree, the sleigh and the people" (9 s). Touch: "Drag to look around · pinch to zoom · tap the houses, the tree, the sleigh and the people".
- Walk, desktop: "W A S D or the arrow keys to walk · drag to look · walk up to a door to go in · Esc to leave" (7 s). Touch: "Drag to look · press and hold to walk · walk up to a door to go in".
- Entering a room: "<Name> · drag to look round · Esc to leave" (touch: "· hold to walk").

## 7. Page UI
- Page: background #2b2426, ink #f7efe2, dim text rgba(247,239,226,.7), gold #e9c27a. Glass rgba(34,28,30,.42) with border rgba(247,239,226,.16). No text selection; the canvas has `touch-action: none`.
- Loading: an 84×60 px paper card (#f3ecdf, radius 2, soft shadow) breathing on a 1.6 s loop (−4 px, −1.5°), over the line "Printing the template…" in Instrument Serif italic 20 px, dim.
- Header (top left, padding max(18 px, safe-area-top) and max(24 px, safe-area sides)), hidden until exploring, then fading in over 1.2 s from −6 px. h1 "The Christmas *Paper* World" in Instrument Serif 400, 30 px / 1.05, letter-spacing −.005em, soft text shadow; "Paper" is an italic `<em>` in gold. Subtitle "From a single sheet of paper to a living miniature village" in Inter 500 12.5 px, dim, letter-spacing .02em.
- Dock (bottom centre, offset max(22 px, safe-area-bottom)): radius 26, padding 5, gap 2, glass with `backdrop-filter: blur(16px) saturate(1.2)` and shadow `0 18px 50px −22px rgba(0,0,0,.7)`. It rises 12 px over 0.9 s (cubic-bezier(.2,.8,.2,1)) 1.2 s after load; during the build only Sound is enabled. Buttons in order: Replay · Blank sheet · a 1×22 px divider · Night · Walk · Sound off. Each button 38 px tall, padding 0 13 px, radius 19, Inter 500 13 px, gap 7, with an 18 px line icon (stroke 1.7, round caps): a circular arrow, a sheet with lines, moon/sun/horizon, a walking figure, a speaker whose waves drop to opacity .25 when sound is off. Hover rgba(255,255,255,.09); pressed rgba(233,194,122,.18) with text #fff3dc; disabled opacity .4; focus-visible a 2 px gold outline.
- Hint pill 62 px above the dock: glass, blur 14, padding 10/16, radius 20, Inter 500 13 px. Toast 64 px below the top safe area: Instrument Serif italic 19 px, padding 10/18, shown 2.6 s. Both hide with opacity 0 and a 6 px drop over 0.6 s.
- Narrow screens (≤ 680 px): h1 24 px, no subtitle, icon-only dock with button padding 0 11 px.

## 8. Sound (Web Audio only, no files, off by default)
- Create the AudioContext (`latencyHint: 'playback'`) only inside the Sound button's click. Nothing plays before that, and with `?mute` it is never created.
- Turning on: ramp the master gain 0.0001 → 0.9 over 0.8 s, build a fresh bus and kit (fade any old bus out over 0.4 s), start the wind, and run a scheduler every 200 ms that schedules 1.2 s ahead, mapping score time to context time. Score events play only if sound was turned on while the build is playing, and only from that moment on. The music loops its 8 bars for ever. Turning off: ramp to silence over 0.5 s, then suspend the context. Label "Sound on" / "Sound off" with aria-pressed to match.
- Kit: all output through a 38 Hz high-pass (Q 0.6). Reverb: a convolver with a 2.6 s stereo noise impulse decaying as (1−x)^3.2 with a 12 ms fade-in, send 0.32. Every voice has dry and wet paths. A 2 s seeded noise buffer. **Every VCA starts at gain 0**, or a fresh GainNode clicks. Envelope: hold at 0.0001, linear ramp to the peak over the attack, exponential ramp back to 0.0001 over the decay. Randomness seeded by event time for score events and by `performance.now` for clicks.

| Voice | Synthesis |
|---|---|
| slide | Looped band-pass noise, Q .7, sweeping 700→2200→900 Hz; gain swells to .05 at 35 % of its length. |
| scratch (pen) | Looped band-pass noise at 4.8 kHz, Q 1.6; gain jitters every 70 ms around .018. |
| snip | High-pass noise ticks at 5.2 kHz and 6 kHz, 45 ms apart, plus a 3.15–3.55 kHz sine ping. |
| rustle (fold) | 3–5 band-pass ticks at 1.8–4.4 kHz within 0.12 s, plus a 900→2600 Hz swish over 0.22 s. |
| land | Low-pass noise at 420 Hz for 90 ms plus a 150 Hz sine for 120 ms. |
| bell / jingle | Bell partials ×1, 2.76, 5.4, 8.9 with gains 1, .5, .28, .14 and decays .5, .25, .14, .08 s. A jingle is 7 bells at 2.4–4.2 kHz within 0.22 s. |
| chime | A sine decaying over 2.2 s plus a ×4.01 partial decaying over 0.6 s. |
| music box | A sine decaying over 1.6 s plus ×2.003 (0.5 s) and ×3.01 (0.25 s). |
| celesta (melody) | A sine decaying over max(1.4, 1.2 × note length) plus a triangle decaying over 0.8 s. |
| pad | Two triangles per note, an octave down and detuned ±5 cents, through a 900 Hz low-pass; attack 1 s, release 1.2 s. |
| bass | A sine plus its octave, attack 30 ms, decays 2 s and 1.2 s. |
| whoosh | Band-pass noise sweeping 500→2400 Hz, attack 0.12 s, decay 0.4 s. |
| pop | A triangle note for 0.18 s plus a 3 kHz tick. |
| wind | Looped noise → 160 Hz high-pass → 700 Hz low-pass; an LFO at 0.06 Hz moves the cutoff ±260 Hz; gain .009 with a 0.045 Hz swell and a 3 s fade-in. |

Music: an original music-box piece in F major at 72 bpm, 8 eighth-note music-box notes per bar, starting at 0.6 s.

| Bar | Arpeggio (MIDI) | Melody (MIDI, beats) | Bass |
|---|---|---|---|
| 1 | 65 69 72 77 81 77 72 69 | 81(2) 84(1) 81(1) | 41 |
| 2 | 62 65 69 74 77 74 69 65 | 77(3) 74(1) | 38 |
| 3 | 58 62 65 70 74 70 65 62 | 74 77 79 77 | 46 |
| 4 | 60 64 67 72 76 72 67 64 | 76(2) 72(2) | 48 |
| 5 | 65 69 72 77 81 77 72 69 | 77 81 84(2) | 41 |
| 6 | 57 60 64 69 72 69 64 60 | 84(2) 81 76 | 45 |
| 7 | 58 62 65 70 60 64 67 72 | 77(2) 79(2) | 46, then 48 at half bar |
| 8 | 65 69 72 77 81 84 81 77 | 77(4) | 41 |

Pad chords on each downbeat: F, Dm, B♭, C, F, Am, B♭, F. Layer levels over score time: music box .55 → 1 between 5 and 11 s; melody 0 → 1 between 6 and 10 s; bass 0 → 1 between 9 and 13 s; pad .35 → 1 between 17.5 and 21.5 s. Arpeggio gain .85 × the music-box level, ×1.1 on the downbeat and ×0.9 otherwise.

Score events during the build: slide at 0.25 (2.3 s), lands at 2.62 (.9) and 2.78 (.35); scratches at 3.0 (2 s) and 3.6 (1.3 s, .6); one snip per cut piece, binned to 0.1 s, gain min(1.3, .55 + .18√n); a rustle for each hinge that starts between 5.8 and 40 s, binned to 0.08 s; a land at the first peak of each slow hinge (≤ 1.1 Hz); each lamp's glowT plays a pentatonic chime from 72 74 77 79 81 84 86 89 in lighting order at .45; tree lights chime 77 79 81 84 86 89 91 from 20.2 every 0.42 s; the star plays chime 96 at 23.0, a jingle at 23.05 and chime 101 at 23.2; reindeer jingle as they unfold; gifts whoosh at each toss and land 0.8 s later.

Click effects: door rustle .8 then land .5 at +0.32 s; kid pop 84 then 88; elf jingle .5 and pop 91; skater whoosh then chime 89; Santa jingle and chimes 77, 81; reindeer jingle; tree chimes 77 81 84 89 93, 90 ms apart; sleigh two jingles and a whoosh, then a reindeer jingle every 2.6 s in flight; mood chimes 72→79 for night, 79→84 otherwise; fold rustle 1.2.

## 9. Exact details (where rebuilds drift)

A test rebuild from this prompt matched the camera, layout, timing and look closely, but drifted on the pieces below. Build them exactly as written here.

### Hero tree, exactly
- N = 9, α = π/9: each tier is 2N = 18 wedge panels; panel i spans azimuth −iα to −(i+1)α. The wedge outline is the hinge point (0, 0) plus 8 arc points (s = 0…7) at radius R·(1 − 0.06·sin(sπ/7)); odd panels use R·0.985.
- Mountain creases (ridges) are at world azimuth −2jα. For even i the panel's first crease is a mountain (dip φm) and its second a valley (dip φv); for odd i the other way round. Orient each panel with basis (a, normalize(n × a), n), where a = d(−iα, first dip), b = d(−(i+1)α, second dip), n = normalize(a × b) and d(az, φ) = (cos az·cos φ, −sin φ, sin az·cos φ).
- Each tier is an umbrella hanging from its centre point at height ys[k]: the panels droop down and out from it. It is not a cone around a trunk.
- Heights: flatY(k) = 0.058 + 0.05k (top face while flat). Going from the top tier down, ys[k] = max(lerp(flatY(k), 4.3 − 1.3R_k, vLift_k), ys[k+1] − 0.036 − spacerMax[k+1], flatY(k)), so each tier hangs from the one above until its own spring catches up.
- Dips: φm = 0.7·clamp(vCone_k, 0, 1.06); φv = atan2(B, A) + acos(clamp(cos α / hypot(A, B))) with A = cos φm·cos α, B = sin φm. A tier may only droop as far as the tier below allows: maxDip = ys[k] − ys[k−1] + R_k·sin(φv of tier k−1) − 0.012 (R_k is this tier's own radius) (tier 0: ys[0] − 0.035). If R·sin φv > maxDip, bisect φm (14 steps) until valleyFor(φm) ≤ asin(maxDip/R).
- Spacers between tier j−1 (or the ground, j = 0) and tier j: dd = Y_j − 0.024 − Y_{j−1} − 0.012 from the final centre heights Y = 4.3 − 1.3R (Y_{−1} = 0), ell = dd/(2·sin 55°), spacerMax = 2·ell·0.985. Two ribbons, crossed, at rotation.y = s·π/2 + 0.6j; each is two cards of length ell (width 0.22 woodD for j = 0, else 0.14 #6f5a44; t 0.01), the first rising at angle ψ from (0, yb, 0), the second starting at (ell·cos ψ, yb + ell·sin ψ, 0) and folding back at π − ψ, with ψ = asin(clamp((yt − yb)/(2·ell), 0, 0.999)), using the live heights: yb = ys[j−1] + 0.006 (0.006 for j = 0) and yt = ys[j] − 0.024 − 0.006.
- Silhouette at T 28 (φm 0.700, φv 0.961), per tier: R, centre y, mountain tip (r, y), valley tip (r, y):

  | k | R | centre y | mountain tip | valley tip |
  |---|---|---|---|---|
  | 0 | 1.85 | 1.895 | 1.415, 0.703 | 1.059, 0.378 |
  | 1 | 1.58 | 2.246 | 1.208, 1.228 | 0.905, 0.951 |
  | 2 | 1.32 | 2.584 | 1.010, 1.734 | 0.756, 1.502 |
  | 3 | 1.08 | 2.896 | 0.826, 2.200 | 0.618, 2.011 |
  | 4 | 0.86 | 3.182 | 0.658, 2.628 | 0.492, 2.477 |
  | 5 | 0.66 | 3.442 | 0.505, 3.017 | 0.378, 2.901 |
  | 6 | 0.46 | 3.702 | 0.352, 3.406 | 0.263, 3.325 |

  So the tree reads as steep, overlapping pleated skirts, each tier's rim hanging well below the next tier's centre. The star's top is at about 4.58.
- Drivers: top tier lift (slow, 0.55 Hz, ζ 0.74) at t0; the others (slow, 0.75 Hz, ζ 0.7) at t0 + 0.55 + 0.1·(5 − k); cone open k (panel, 1.0 Hz, ζ 0.66, latch 0.4) at t0 + 0.15 + 0.11·(6 − k).
- Bulbs: a #fff3d0 dot r 0.046 at 0.72R on the panel's mid-angle; the glow mask under it is a disc r 0.058 in one of 5 colours, bulbs[(i + k) % 5]. The emissive multiplies the mask by #ffb062, so every bulb glows warm whatever its mask colour.
- Baubles: on tier k (0–5), count = 5 − floor(k/2); bauble i sits at ridge azimuth −2α·(round(i·9/count + 1.3k) mod 9), hanging from the ridge tip at 0.97R: position (cos az·0.97R·cos φm, y − 0.97R·sin φm − 0.01, sin az·0.97R·cos φm). Hinge rotation.x = (π/2)(1 − v) (folded up under the rim), second disc opens (π/2)·v about y; tiny driver at t0 + 2.3 + 0.12k + 0.05i. From 19.5 they turn on their threads, ramping in over 3 s.
- Bows: 9, on tiers k = 0–2, i = 0–2, at ridge azimuth −2α·((3i + 2k + 1) mod 9) and radius ρ = R_{k+1} + 0.03 (on the ring of tier k that tier k+1 leaves exposed), position (cos az·ρ·cos φm, y − ρ·sin φm, sin az·ρ·cos φm), tilted with the pleat (rotation.x = φm), then flipping up: LIE·(1 − v) − 0.1v, tiny driver at t0 + 2.05 + 0.1k + 0.08i.

### Fans, exactly
- Each fin has side = deg > 0 ? −1 : +1 and half = |deg| ≤ 90 ? 0 : 1. Within each (side, half) group, sort by travel (|deg| for half 0, 180 − |deg| for half 1) to give layers 0, 1, … Open order: sort fins by layer descending, then by their index in the angle list; fin j starts at t0 + j·gap. With the pine's list [45, 90, 135, −45, −90, −135] that gives 90, −90, 45, 135, −45, −135.
- In pines, w = h·slim is a HALF-width.
- Stander: rotation.x = LIE·(1 − v), so the top falls toward the root's +z (the root is turned by the pine's lie°) and the printed face lies down.

### Market stalls, exactly
Half-width W = 1.0, depth D = 0.9, height H = 1.75, counter 0.8, canopy tilt 0.42.
- Back panel at z −0.45, lies backward: rotation.x = −LIE·(1 − v), wall driver at t0.
- Canopy hinge CG at (0, 1.75, 0.04) on the back panel; canopy card rect x ±1.12, y 0–1.25, turned π about y, striped (9 stripes) with a scalloped snow edge. CG.rotation.x = π + (π/2 + 0.42 − π)·v, roof driver latch 0.3 at t0 + 0.7: it starts folded down over the back panel's face and swings up and out.
- Valance hinge VG at (0, 1.25, −0.003) on the canopy's front edge; a zigzag card 2.24 wide with 9 teeth (tips alternately 0.14 and 0.24), turned π about y. VG.rotation.x = −π + (2π − (π/2 + 0.42))·clamp(v, 0, 1.05), tiny driver at t0 + 1.2, so it ends hanging plumb.
- Posts at (±0.98, 0, 0.55), 0.09 wide, postH = 1.75 − 0.96·tan 0.42 − 0.05, lying forward (rotation.x = LIE·(1 − v)), panel driver at t0 + 1.3.
- Counter front at z +0.45, rect x ±0.9, y 0–0.8, lying forward, panel driver at t0 + 0.25.

### Signposts, exactly
- A stander (panel driver at t0). The post is a card from (±0.06, 0) up to (±0.06, 1.75) with a point at (0, 1.85), t 0.04.
- Arrow i hinges at (0, 1.45 − 0.36i, −(0.037 + 0.033i)), behind the post. dir = i odd ? −1 : 1. Outline (for dir +1): (0, −0.12), (0.8, −0.12), (0.95, 0), (0.8, 0.12), (0, 0.12); mirrored for dir −1. Colour red when i is odd, else sageD, with a snow strip on top and the label in Inter 600, 0.15 tall, cream.
- Arrow hinge rotation.y = dir·π·(1 − v) + 0.3·dir·v, tiny driver at t0 + 0.5 + 0.12i: folded back behind the post, it swings round to point out, angled 0.3.
- sign0 t0 12.9, sign1 t0 13.1.

### Chimney, exactly
- Tube cards 0.022 thick. β = lerp(0.05, π/2, clamp(vOpen, 0, 1.03)); the left and right hinges turn −β about y and the front hinge +β: a parallelogram tube collapsing sideways when flat.
- Lid: a snow-cap outline card 0.045 thick, LidH.rotation.x = (π/2)·vLid.
- The chimney's x is in the eave wall's u (on the back wall house x = −u). Base positions in house coordinates: cabin (−0.9, 2.386, −0.853), workshop (1.4, 2.648, −0.918), toyshop (1.219, 2.685, −0.7), cocoa (0.6, 2.412, −0.903), bakery (−0.7, 2.422, −0.917).

### Roof snow, exactly
Top edge at y = rLen + 0.03, bottom edge at 0.18 up the slope; the corners reach ±(Lr/2 + 0.04) at the top and ±(Lr/2 + 0.06) at y 0.23; n = max(6, round(Lr/0.22)) drip lumps along the eave; the card sits at z 0.072 on the panel.

### Snow fading on roofs
For each house, keep {x, z, rot, w, d, h, T, pitch, ridgeX, gH, rLen, overhang 0.2}. A flake over a roof footprint has roof height ry = h + gH·(1 − |across|/(span/2)) + 0.03, and its visibility is multiplied by smooth(ry − 0.02, ry + 0.07, y), so it vanishes as it reaches the roof.

### Gifts, exactly
- The cross net: the base in the middle, four sides round it, and the lid beyond the −z side (hinged on the top edge of that side). Print order on the template: base 4.36, sides 4.42–4.60, bow 4.66, lid 4.72.
- In the sleigh: slots (x, y, z, yaw) (−0.66, 0, −0.15, 0.1), (−0.66, 0, 0.15, −0.15), (−0.64, 0.26, 0, 0.5). The gifts wait at (2.2, 3.95) size 0.26, (2.3, 5.0) size 0.24 and (1.4, 4.7) size 0.22. Elf 0 at (3.15, 4.7) throws gift 1; elf 1 at (3.3, 2.72) throws gifts 0 and 2. Both elves face +x.

### The template at ?t=4.5, exactly
- Reveal bytes cover 2.9–6.9 s, and byte 254 counts as never (rev ≥ 0.995), so any ink scheduled later than about 6.89 s never appears. Card outlines start at root.inkT + n·0.06 for the n-th card of a root in the height-sorted print order of section 2 (not its creation order), so on the hero tree (inkT 3.4) tiers 3–6, the star, the tier-2 bows and the last third of tier 2 never get an outline or a printed design; they only get their cut line at 5.15. At 4.5 the inside of the tier-1 rim is still blank paper and only the tier-0 ring is partly drawn. Keep this: it is how the reference looks.
- Tree fence at 4.5: panels i = 6–8 are 0.3 shorter (8 pickets) and lie inward; the others are 0.1 shorter (9 pickets) and lie outward. Panel outlines start at 3.66 + 0.03i.

## 10. Done when

Compare each of these with the reference at the same `?t=N&pause&mute`:

- `?t=0`: seen from straight above, a blank cream sheet with a curled corner is sliding in from the lower right onto a dark oak table.
- `?t=4.5`: the sheet lies flat and square in frame, covered in a blue-grey line drawing: house nets, trees, puppets, paths, the river, a title block in the lower right and a compass in the lower left. Red dashed fold guides are appearing.
- `?t=8`: the camera has started to tilt. Colour is spreading out from the centre, and the first houses are folding up with their roofs swinging over.
- `?t=14`: in daylight, every house stands. Pines open like fans, the accordion tree has risen, the river waves stand up and the bridge arches.
- `?t=19`: the light is turning golden. People, the sleigh, reindeer and skaters are moving, windows are lighting and snow is starting.
- `?t=23.5`: close on the tree at dusk with its lights climbing and the star lit, and a strong tilt-shift blur.
- `?t=28`: a wide three-quarter view of the whole village. The header and dock fade in.
- Clicks work: doors open and lead inside; the tree cycles four light modes; people jump, spin and wave; the sleigh flies a loop round the village and lands exactly where it stood.
- Walk mode: you can walk the streets and into the workshop, with its fireplace, hammering elf, train on the rug, toy shelves and tree.
- Replay folds everything back down and builds it again. Blank sheet leaves a clean sheet with a Build button.
- 9:16 on a phone (portrait) uses the 9:16 camera keys, and the sheet runs up the screen at the start.
- No console errors. Nothing makes a sound until Sound is pressed, and with `?mute` no AudioContext is ever created.
- Smooth on a recent laptop at pixel ratio 1.5.
