// The village: layout, ground print, and every structure with its place in the timeline.
import * as THREE from 'three';
import { Atlas, SHEET } from './paper.js';
import { C, shade, base, planks, logs, bricks, shingles, stripes, snowEdge, windowArt, wreath, bow, wash, vignette, starPts } from './print.js';
import { house } from './buildings.js';
import { paintGround, groundInk } from './ground.js';
import { buildNature } from './nature.js';
import { buildCharacters } from './characters.js';
import { buildInteriors } from './interior.js';
import { rng, rect, lerp } from './util.js';

const { W, D } = SHEET;

// ---------- building art ----------
const interior = (tone = '#e9c48f') => (p, L, h) => {
  base(p, -L / 2, 0, L, h, tone, 0.08);
  p.tex(g => { g.strokeStyle = shade(tone, -0.12); g.lineWidth = 0.04; for (let x = -L / 2; x < L / 2; x += 0.22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } });
  wash(p, -L / 2, 0, L, h, 'rgba(255,220,160,0.35)', 'rgba(120,70,30,0.25)');
};
const cornerPosts = (p, L, h, color) => { p.rect(-L / 2, 0, 0.14, h, color); p.rect(L / 2 - 0.14, 0, 0.14, h, color); };
const lintels = (p, spec, color) => {
  for (const [cx, cy, ww, wh] of spec.windows || []) p.rect(cx - ww / 2 - 0.14, cy + wh / 2 + 0.06, ww + 0.28, 0.1, color, { ink: false });
};
const roofShingles = (color, rows = 9) => (p, len, r) => { shingles(p, -len / 2, 0, len, r, color, { rows, per: Math.round(len / 0.3), seed: 21 }); vignette(p, -len / 2, 0, len, r, 'rgba(40,30,20,0.18)', 0.6); };

const ART = {
  cabin: {
    wall: (p, L, h, side, spec) => { logs(p, -L / 2, 0, L, h, C.log, { n: Math.round(h / 0.24), seed: 3 }); cornerPosts(p, L, h, C.woodD); lintels(p, spec, C.woodD); wash(p, -L / 2, 0, L, h, 'rgba(0,0,0,0)', 'rgba(70,40,20,0.18)'); },
    gable: (p, L, gh) => { planks(p, -L / 2, 0, L, gh, C.woodD, { n: Math.round(L / 0.22), vertical: true, seed: 4 }); p.circle(0, gh * 0.42, 0.2, C.glass); p.glow(g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, gh * 0.42, 0.17, 0, 7); g.fill(); }); p.circle(0, gh * 0.42, 0.2, 'rgba(0,0,0,0)', { stroke: C.cream, lw: 0.05 }); },
    roof: roofShingles(C.sageD), door: C.red, frame: C.cream, curtain: C.redL, interior: interior(),
  },
  workshop: {
    wall: (p, L, h, side, spec) => {
      base(p, -L / 2, 0, L, h, '#c45e4d', 0.1);
      planks(p, -L / 2, 0, L, h, '#bd5645', { n: Math.round(L / 0.2), vertical: true, seed: 6 });
      p.rect(-L / 2, 0, L, 0.42, C.stone); bricks(p, -L / 2, 0, L, 0.42, C.stone, { rows: 2, cols: Math.round(L / 0.35), mortar: '#e9e1d6', seed: 7 });
      cornerPosts(p, L, h, C.cream); p.rect(-L / 2, h - 0.12, L, 0.12, C.cream);
      lintels(p, spec, C.cream);
      wash(p, -L / 2, 0, L, h, 'rgba(0,0,0,0)', 'rgba(70,20,20,0.15)');
    },
    gable: (p, L, gh) => { planks(p, -L / 2, 0, L, gh, C.cream, { n: Math.round(L / 0.2), vertical: true, seed: 8 }); p.circle(0, gh * 0.4, 0.26, C.gold); p.poly(starPts(0, gh * 0.4, 0.2, 0.08), C.goldL); },
    roof: roofShingles('#7c9a80', 10), door: C.sageD, frame: C.cream, curtain: C.sageL, interior: interior('#efc58c'),
  },
  toyshop: {
    wall: (p, L, h, side, spec) => {
      bricks(p, -L / 2, 0, L, h, C.brick, { rows: Math.round(h / 0.15), cols: Math.round(L / 0.36), seed: 11 });
      p.rect(-L / 2, h * 0.7, L, h * 0.3, C.sageL, { ink: false }); planks(p, -L / 2, h * 0.7, L, h * 0.3, '#9fb79a', { n: 3, seed: 12 });
      p.rect(-L / 2, h * 0.68, L, 0.08, C.cream);
      cornerPosts(p, L, h, C.cream); lintels(p, spec, C.cream);
      wash(p, -L / 2, 0, L, h, 'rgba(0,0,0,0)', 'rgba(80,30,20,0.15)');
    },
    gable: (p, L, gh) => { shingles(p, -L / 2, 0, L, gh, C.sageD, { rows: 6, per: 12, seed: 13 }); },
    roof: roofShingles(C.sageD, 10), door: C.sageD, frame: C.cream, curtain: C.redL, interior: interior('#f1c993'),
  },
  bakery: {
    wall: (p, L, h, side, spec) => {
      base(p, -L / 2, 0, L, h, C.ginger, 0.18);
      p.tex(g => { g.fillStyle = shade(C.ginger, -0.12); const r = rng(3); for (let i = 0; i < 120; i++) { g.beginPath(); g.arc(-L / 2 + r() * L, r() * h, 0.018, 0, 7); g.fill(); } });
      // icing: wavy trims and candy dots
      for (const yy of [0.28, h - 0.18]) p.path(g => { g.moveTo(-L / 2, yy + 0.07); for (let x = -L / 2; x <= L / 2 + 0.01; x += 0.12) g.quadraticCurveTo(x + 0.06, yy - 0.08, x + 0.12, yy + 0.07); g.lineTo(L / 2, yy + 0.12); g.lineTo(-L / 2, yy + 0.12); g.closePath(); }, C.icing);
      const r = rng(4); for (let x = -L / 2 + 0.2; x < L / 2; x += 0.34) p.circle(x, h - 0.3, 0.045, r() < 0.5 ? C.red : C.sage);
      cornerPosts(p, L, h, C.icing); lintels(p, spec, C.icing);
    },
    gable: (p, L, gh) => { base(p, -L / 2, 0, L, gh, C.ginger, 0.18); p.path(g => { g.moveTo(-L / 2, 0.12); for (let x = -L / 2; x <= L / 2; x += 0.14) g.quadraticCurveTo(x + 0.07, 0.24, x + 0.14, 0.12); g.lineTo(L / 2, 0); g.lineTo(-L / 2, 0); g.closePath(); }, C.icing); p.circle(0, gh * 0.4, 0.22, C.icing); p.circle(0, gh * 0.4, 0.15, C.red); },
    roof: (p, len, r) => { base(p, -len / 2, 0, len, r, C.icing, 0.05); p.tex(g => { const rr = rng(5); for (let i = 0; i < 40; i++) { g.fillStyle = [C.red, C.sage, C.gold, C.pink][i % 4]; g.beginPath(); g.arc(-len / 2 + rr() * len, rr() * r, 0.05, 0, 7); g.fill(); } }); },
    door: C.red, frame: C.icing, curtain: C.pink, interior: interior('#f3cf98'),
  },
  cocoa: {
    wall: (p, L, h, side, spec) => {
      planks(p, -L / 2, 0, L, h, C.blueL, { n: Math.round(h / 0.2), seed: 15 });
      p.rect(-L / 2, 0, L, 0.36, C.chocL, { ink: false }); planks(p, -L / 2, 0, L, 0.36, C.chocL, { n: 2, seed: 16 });
      cornerPosts(p, L, h, C.cream); lintels(p, spec, C.cream);
      wash(p, -L / 2, 0, L, h, 'rgba(0,0,0,0)', 'rgba(20,30,60,0.15)');
    },
    gable: (p, L, gh) => { planks(p, -L / 2, 0, L, gh, C.cream, { n: Math.round(L / 0.18), vertical: true, seed: 17 }); },
    roof: roofShingles(C.redD, 9), door: C.choc, frame: C.cream, curtain: C.redL, interior: interior('#efc38d'),
  },
};

function mugSign(p, x, y, w, h) {
  p.rect(x, y, w, h, C.cream, { r: 0.06 }); p.grain(x, y, w, h, 0.1);
  p.rect(x + w * 0.3, y + h * 0.2, w * 0.36, h * 0.48, C.red, { r: 0.04 });
  p.path(g => { g.arc(x + w * 0.7, y + h * 0.44, h * 0.13, -Math.PI / 2, Math.PI / 2); }, 'rgba(0,0,0,0)', { stroke: C.red, lw: 0.04 });
  for (let i = 0; i < 3; i++) p.line([[x + w * (0.38 + i * 0.1), y + h * 0.72], [x + w * (0.41 + i * 0.1), y + h * 0.88]], '#9a8a7a', 0.025);
}
function horseSign(p, x, y, w, h) {
  p.rect(x, y, w, h, C.cream, { r: 0.08 }); p.grain(x, y, w, h, 0.1);
  const cx = x + w / 2, cy = y + h / 2;
  p.path(g => { g.moveTo(cx - w * 0.36, cy - h * 0.25); g.quadraticCurveTo(cx, cy - h * 0.5, cx + w * 0.36, cy - h * 0.25); g.quadraticCurveTo(cx, cy - h * 0.38, cx - w * 0.36, cy - h * 0.25); }, C.woodD);
  p.path(g => { g.moveTo(cx - w * 0.22, cy - h * 0.2); g.lineTo(cx - w * 0.2, cy + h * 0.05); g.quadraticCurveTo(cx, cy + h * 0.12, cx + w * 0.16, cy + h * 0.04); g.lineTo(cx + w * 0.24, cy + h * 0.3); g.lineTo(cx + w * 0.3, cy + h * 0.22); g.lineTo(cx + w * 0.22, cy - h * 0.02); g.lineTo(cx + w * 0.16, cy - h * 0.2); g.closePath(); }, C.woodL, { stroke: C.woodD, lw: 0.02 });
  p.circle(cx + w * 0.26, cy + h * 0.2, 0.02, C.ink);
}
function bannerText(str, color = C.red) {
  return (p, x, y, w, h) => { p.rect(x, y, w, h, C.cream, { r: 0.05 }); p.grain(x, y, w, h, 0.1); p.text(str, x + w / 2, y + h / 2, h * 0.62, color, { font: 'Instrument Serif, Georgia, serif', weight: 400 }); };
}

export async function buildVillage(world, { renderer }) {
  try { await Promise.all([document.fonts.load('400 40px "Instrument Serif"'), document.fonts.load('600 40px Inter')]); } catch {}
  // the film walks up to the workshop and in through its door, so its prints are made at twice the detail
  const atlas = n => new Atlas(n, n === 'workshop' ? { size: 4096, ppu: 300, glow: true } : { size: 2048, ppu: 150, glow: true });

  // ---------- layout ----------
  const L = {
    tree: [0, -0.4],
    workshop: { x: 0, z: -6.9, w: 4.6, d: 2.5, h: 2.2 },
    cabin: { x: -9.5, z: -6.0, w: 3.4, d: 2.4, h: 1.95 },
    toyshop: { x: 9.6, z: -5.7, w: 3.1, d: 3.0, h: 2.3 },
    bakery: { x: -11.0, z: 1.5, w: 3.0, d: 2.4, h: 2.0 },
    cocoa: { x: 11.0, z: 1.9, w: 3.0, d: 2.4, h: 2.0 },
  };
  const out = { L, houses: {} };

  // the order the village rises in: a chain reaction sweeping across the sheet
  const H = {};
  H.cabin = house(world, {
    name: 'cabin', ...L.cabin, ridge: 'x', pitch: 44, atlas: atlas('cabin'), art: ART.cabin,
    t0: 6.0, inkT: 3.25, cutT: 5.05, glowT: 18.7,
    chimney: { side: 'back', x: 0.9, y: 0.55, color: C.brick, H: 1.05 },
    sides: {
      front: { door: [-0.55, 0.62, 1.28], windows: [[0.75, 1.0, 0.62, 0.62]], shutters: C.redD },
      left: { windows: [[0, 1.05, 0.5, 0.55]] }, right: { windows: [[0, 1.05, 0.5, 0.55]] },
      back: { windows: [[-0.6, 1.05, 0.5, 0.5]] },
    },
  });
  H.workshop = house(world, {
    name: 'workshop', ...L.workshop, ridge: 'x', pitch: 46, atlas: atlas('workshop'), art: ART.workshop,
    t0: 6.45, inkT: 3.45, cutT: 5.2, glowT: 19.1, lampPower: 9,
    chimney: { side: 'back', x: -1.4, y: 0.55, color: C.brickD, H: 1.15, wx: 0.5, wz: 0.42 },
    sides: {
      front: { door: [0, 0.95, 1.5], windows: [[-1.6, 1.15, 0.72, 0.82, true], [1.6, 1.15, 0.72, 0.82, true]],
        sign: null,
        relief: [{ outline: rect(-1.0, 1.62, 1.0, 2.08), y0: 1.62, unfold: -Math.PI * 0.98, paint: p => bannerText("Santa's Workshop")(p, -1.0, 1.62, 2.0, 0.46) }] },
      // the back windows leave room inside for the fireplace under the chimney
      back: { windows: [[-0.1, 1.15, 0.6, 0.6], [1.2, 1.15, 0.6, 0.6]] },
      left: { windows: [[0, 1.1, 0.55, 0.6]] }, right: { windows: [[0, 1.1, 0.55, 0.6]] },
    },
    filmDoor: 34.4, // the film walks in: the door swings open as the camera comes down the path
  });
  H.toyshop = house(world, {
    name: 'toyshop', ...L.toyshop, ridge: 'z', pitch: 41, atlas: atlas('toyshop'), art: ART.toyshop,
    t0: 6.9, inkT: 3.6, cutT: 5.35, glowT: 19.4,
    chimney: { side: 'right', x: 0.7, y: 0.5, color: C.brick, H: 1.05 },
    sides: {
      front: { door: [0.62, 0.62, 1.32], windows: [[-0.62, 0.95, 0.95, 0.8]], awning: { y: 1.62, w: 2.9, d: 0.55, colors: [C.red, C.cream] },
        sign: { x: -1.5, y: 2.0, w: 0.66, h: 0.52, paint: horseSign }, gableRel: null },
      left: { windows: [[-0.6, 1.0, 0.5, 0.6], [0.6, 1.0, 0.5, 0.6]] },
      right: { windows: [[-0.6, 1.0, 0.5, 0.6], [0.6, 1.0, 0.5, 0.6]] },
      back: { windows: [[0, 1.0, 0.6, 0.6]] },
    },
  });
  H.cocoa = house(world, {
    name: 'cocoa', ...L.cocoa, rot: -Math.PI / 2, ridge: 'x', pitch: 46, atlas: atlas('cocoa'), art: ART.cocoa,
    t0: 7.35, inkT: 3.75, cutT: 5.5, glowT: 19.7,
    chimney: { side: 'back', x: -0.6, y: 0.5, color: C.stoneD, H: 0.95 },
    sides: {
      front: { door: [0.75, 0.6, 1.25], windows: [[-0.55, 0.95, 0.9, 0.72]], awning: { y: 1.55, w: 2.6, d: 0.5, colors: [C.blueD, C.cream] },
        sign: { x: -1.45, y: 1.55, w: 0.62, h: 0.5, paint: mugSign } },
      back: { windows: [[0, 1.0, 0.6, 0.6]] },
      left: { windows: [[0, 1.0, 0.5, 0.55]] }, right: { windows: [[0, 1.0, 0.5, 0.55]] },
    },
  });
  H.bakery = house(world, {
    name: 'bakery', ...L.bakery, rot: Math.PI / 2, ridge: 'x', pitch: 48, atlas: atlas('bakery'), art: ART.bakery,
    t0: 7.8, inkT: 3.9, cutT: 5.65, glowT: 20.0,
    chimney: { side: 'back', x: 0.7, y: 0.5, color: C.gingerD, H: 0.95 },
    sides: {
      front: { door: [-0.7, 0.6, 1.25], windows: [[0.6, 0.95, 0.95, 0.72]], awning: { y: 1.55, w: 2.6, d: 0.5, colors: [C.red, C.icing] },
        sign: { x: 1.45, y: 1.6, w: 0.7, h: 0.42, paint: bannerText('Bakery') } },
      back: { windows: [[0, 1.0, 0.6, 0.6]] },
      left: { windows: [[0, 1.0, 0.5, 0.55]] }, right: { windows: [[0, 1.0, 0.5, 0.55]] },
    },
  });
  out.houses = H;
  for (const n in H) H[n].root.group.userData.kind = 'house';

  // ---------- landscape, characters ----------
  const nature = buildNature(world, { L, atlas });
  out.nature = nature;
  const chars = buildCharacters(world, { L, atlas, nature });
  out.chars = chars;
  // ---------- the rooms inside ----------
  out.rooms = buildInteriors(world, out, { folkAtlas: chars.atlas });

  // ---------- ground print ----------
  out.groundTex = paintGround(L, nature);
  world.groundInk.push(bp => groundInk(bp, L, nature, world));
  return out;
}
