# 🎄 The Christmas Paper World

A blank sheet of paper slides onto a table. It prints its own cut-and-fold template, cuts its pieces free and folds itself up into a snowy Christmas village at golden dusk. Then it's yours to explore: orbit it, click everything, walk the streets and step inside the houses.

It runs in real time in the browser with [Three.js](https://threejs.org). **Everything is made in code.** There are no image, model or audio files: every texture is painted at load and every sound is synthesised.

**▶️ [Live demo](https://souranyp-stack.github.io/paper-world/)** · desktop and mobile · sound is off until you turn it on
&nbsp;·&nbsp; ⭐ **If you like it, star the repo.** It helps other people find it.

![The Christmas Paper World: the 28-second build, from blank sheet to lit village](demo.gif)

<sub>Recorded in the browser, shown at 3× speed. ▲ The whole build, from a blank sheet to the lit village. ▼ Inside Santa's workshop: every house is a furnished paper room you can walk into.</sub>

![Inside Santa's workshop](screenshot.jpg)

## Features

- **A real paper build.** In 28 seconds a pen-plotter prints the template, the pieces are cut free, colour floods out from the tree, and everything folds up on spring-driven creases. Nothing scales or fades in: every part only rotates about a fold, like real cardstock.
- **Paper you can almost feel.** The fibre, the tooth and the pale cut edges are procedural, and lamps glow through the walls.
- **A whole village.** Santa's workshop, a log cabin, a toy shop, a gingerbread bakery and a hot chocolate shop. There is also an accordion-fold Christmas tree, fan-folded pines, a river with a bridge, an ice rink, lanterns, market stalls, a snowman, gifts and falling snow.
- **Paper people.** Jointed paper-doll children, elves, skaters, robins, reindeer and Santa with his sleigh, all moving in their own plane like real cut-outs.
- **Five rooms to walk into.** Each house has its own furnished interior: wallpaper, a fireplace, rugs and a tree. The workshop also has a hammering elf, toy shelves and a train circling the rug.
- **Interactive.** Click a house to open its door and step in. Click the tree to change its lights, the sleigh to fly a loop round the village, or the people to make them jump, spin and wave.
- **Day, golden hour and night**, with lamps, windows and tree lights that come on in order.
- **Fold it back up.** Replay rewinds the whole build, and Blank sheet folds the village back into a clean sheet.
- **A photographed-miniature look.** Tilt-shift depth of field, soft ambient occlusion, bloom on the lamps, and a filmic grade with grain.
- **A procedural soundtrack.** An original music-box piece plus paper rustles, snips, chimes and sleigh bells, all synthesised with the Web Audio API. It is off by default.

## Controls

| Control | What it does |
|---|---|
| Drag · scroll / pinch | Look around · zoom |
| Click (or tap) | Open doors and step inside, change the tree lights, fly the sleigh, make people react |
| **Replay** | Fold it back up and build it again |
| **Blank sheet** | Fold everything back into a blank sheet. Press **Build** or click the paper to build it again |
| **Night / Day / Dusk** | Change the time of day |
| **Walk** | Walk through the village in first person |
| **Sound** | Turn the music and sound effects on or off |

**Walk mode:** use `W` `A` `S` `D` or the arrow keys to walk and turn, and drag to look. On a phone, press and hold to walk. Walk up to a door to go in, and press `Esc` to leave.

**URL options:** `?mute` (no sound at all), `?t=12` (jump to any second of the build), `?t=12&pause` (hold the build still at that second), `?fmt=9x16` or `?fmt=16x9` (force the portrait or landscape composition), `?hq` (sharper on high-DPI screens).

## Run it locally

There's no build step. Serve the folder with any static server:

```bash
git clone https://github.com/souranyp-stack/paper-world.git
cd paper-world
python3 -m http.server 8765
# then open http://localhost:8765
```

## How it's made

The page is plain ES modules (`src/`, about 6,000 lines) on Three.js 0.170 and GSAP, loaded from a CDN. Everything you see is built when the page loads. There are no `.png`, `.glb` or `.mp3` files anywhere:

- **Cards, not meshes.** Every piece is a flat 2D outline cut out with a hand-cut wobble and extruded to a real card thickness. Each one is hinged on its creases and driven by a damped spring on the build clock.
- **The template is the real art.** The line drawing printed on the sheet is traced from each card's own painted design, and it stays glued to the card while it folds up.
- **Paper texture and prints** are painted into canvases at load: fibre, wood planks, bricks, shingles, gingerbread, wallpaper and the ground.
- **The whole build is a pure function of time**, so it can be seeked with `?t=` and played backwards.
- **Lighting and the miniature look** come from custom shaders: paper relief and translucency, GTAO, a tilt-shift bokeh pass, bloom and an ACES grade.
- **Sound** is synthesised with the Web Audio API. Nothing plays until you press Sound.

## The prompt

This was built by directing [Claude](https://claude.ai) in rounds: describe, run, screenshot, compare, fix, repeat. The [`prompt/`](prompt/) folder has the prompts:

- [`prompt/one-shot-prompt.md`](prompt/one-shot-prompt.md) is the full specification of the final build: every layout position, timing, colour, spring, camera key and shader setting, taken from the finished code. Paste it into a fresh session of a coding agent (Claude Code works well) to rebuild it from scratch. Compare your screenshots with the live demo at the same moment as you go, for example [`?t=8&pause&mute`](https://souranyp-stack.github.io/paper-world/?t=8&pause&mute).
- [`prompt/edit-existing-files.md`](prompt/edit-existing-files.md) is a short prompt for changing this project without rewriting it.

An honest note: no AI model writes the same code twice, so a rebuild from the prompt won't be pixel-identical to this one. I tested it twice. Each time a fresh Claude Code session rebuilt the village from the prompt alone, without seeing this code.

- **The first rebuild** got the camera, layout, build timing and overall look very close. It missed the hero tree's shape and the market stalls, and it skipped the house interiors. The prompt now spells those parts out exactly (section 9).
- **The second rebuild**, from that tightened prompt, matched stills of this demo closely at every moment I compared, the tree and stalls included. It also built all five rooms and the sound. What still differed was small: the order the template prints its pieces at 4.5 s, the table's wood grain (a formula slip in the prompt), and some furniture and props. The prompt now spells out those first two exactly.

![Left: this demo. Right: the second rebuild from the prompt alone. Top: 14 s into the build. Bottom: the finished village at 28 s.](prompt/rebuild-test.jpg)

<sub>Left: this demo. Right: the second rebuild, made from the prompt alone. Top: 14 s into the build. Bottom: the finished village at 28 s.</sub>

If you want *exactly* this result, clone the repo; that's the real thing, and the edit prompt is the way to change it.

## Tech

- [Three.js](https://threejs.org) 0.170 (WebGL) and [GSAP](https://gsap.com) 3.12
- Custom GLSL, canvas-painted textures and the Web Audio API
- Instrument Serif and Inter from Google Fonts
- No build step, no framework, no assets

## Show your support

If this made you smile, please **⭐ star the repo** and share it. It really helps more people find it. Built something with the [prompt](prompt/)? I'd love to see it.

## License

[MIT](LICENSE) © 2026 Sourany Phomhome. You can use, change and share it freely, including commercially; just keep the copyright notice. A mention or a star is always appreciated. ⭐

*Built with [Claude](https://claude.ai).*
