// Interiors: every house is a real room. Its walls are lined with printed paper (wainscot, wallpaper, a
// frieze, mouldings round the windows and the door), the floor is a printed card, the roof's underside
// shows its boards and rafters, and the room is furnished with paper pop-ups. Santa's workshop, which the
// film walks into, is the richest: a fireplace with stockings, a workbench with an elf at work, shelves of
// toys, a tree, a train circling the rug and a star lantern hanging from the ridge.
//
// The rooms are hidden while their door is closed (the vellum windows hide them anyway): they appear the
// moment the door opens or a visitor is inside. None of it is printed on the template or cut from the
// sheet; it rises with the walls, out of sight.
import * as THREE from 'three';
import { card, Atlas, U } from './paper.js';
import { C, shade, base, planks, bricks, wash, vignette, wreath, bow, starPts, shingles } from './print.js';
import { rect, rng, clamp, lerp, circlePts, ellipsePts } from './util.js';
import { person, rig } from './characters.js';

const LT = 0.006, GAP = 0.002;
const NOPRINT = { print: false, ink: false, cut: false };
const HP = Math.PI / 2;

// ---------- the room kit ----------
class Room {
  constructor(world, house, at) {
    this.world = world; this.house = house; this.at = at;
    this.g = house.root.group;
    this.parts = [];   // every top-level object of the interior (shown and hidden together)
    this.obst = [];    // furniture footprints for walking, in house coordinates [x0, z0, x1, z1]
    const { w, d, h, T } = house.dims;
    Object.assign(this, { w, d, h, T });
    // the room inside the lined walls
    this.ix = w / 2 - T - GAP - LT - 0.004; this.iz = d / 2 - T - GAP - LT - 0.004;
    this.root = new THREE.Group(); this.root.name = house.name + ':room'; this.g.add(this.root); this.parts.push(this.root);
  }
  card(o) {
    const m = card(this.at, { jitter: 0.0025, t: 0.012, ...NOPRINT, ...o });
    m.userData.castWhenBuilt = false; m.castShadow = false; m.userData.interior = true;
    return m;
  }
  // a group standing on wall `name` at `u` along it (wall coordinates), its front facing into the room
  onWall(name, u, depth = 0, y = 0) {
    const W = this.house.walls[name];
    const G = new THREE.Group();
    G.position.set(u, y, -this.T - GAP - LT - 0.004 - depth);
    G.rotation.y = Math.PI;
    W.G.add(G); this.parts.push(G);
    return G;
  }
  at3(x, z, yaw = 0, parent = this.root) { const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = yaw; parent.add(G); return G; }
  block(x0, z0, x1, z1) { this.obst.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  // a wall-standing item's footprint, from wall coordinates (u along the wall, depth into the room)
  blockWall(name, u0, u1, depth) {
    const W = this.house.walls[name], v = new THREE.Vector3(), pts = [];
    for (const [u, dd] of [[u0, 0], [u1, 0], [u0, depth], [u1, depth]]) { v.set(u, 0, -this.T - dd); v.applyMatrix4(new THREE.Matrix4().compose(W.G.position, W.G.quaternion, new THREE.Vector3(1, 1, 1))); pts.push([v.x, v.z]); }
    this.block(Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])));
  }

  // ---------- lining ----------
  lineWalls(art) {
    const H = this.house, T = this.T, h = this.h;
    for (const name in H.walls) {
      const W = H.walls[name], spec = W.spec, L = W.L;
      const half = W.eave ? L / 2 - T - 0.006 : L / 2 - (GAP + LT) - 0.004;
      let out;
      if (spec.door) { const [dc, dw, dh] = spec.door; out = [[-half, 0], [dc - dw / 2 - 0.006, 0], [dc - dw / 2 - 0.006, dh + 0.006], [dc + dw / 2 + 0.006, dh + 0.006], [dc + dw / 2 + 0.006, 0], [half, 0], [half, h - 0.004], [-half, h - 0.004]]; }
      else out = rect(-half, 0, half, h - 0.004);
      const wins = (spec.windows || []).map(([cx, cy, ww, wh, arch]) => ({ cx: -cx, cy, ww, wh, arch, hw: ww / 2 + 0.1, hh: wh / 2 + 0.1 }));
      const holes = wins.map(o => rect(o.cx - o.hw, o.cy - o.hh, o.cx + o.hw, o.cy + o.hh));
      const door = spec.door ? { dc: -spec.door[0], dw: spec.door[1] + 0.012, dh: spec.door[2] + 0.006 } : null;
      const m = this.card({ outline: out.map(([x, y]) => [-x, y]), holes, t: LT, seed: 300 + name.length,
        paint: p => art.wall(p, { x0: -half, x1: half, h, wins, door, name }), paintB: '#e9dcc4' });
      m.rotation.y = Math.PI; m.position.z = -T - GAP - LT;
      W.H.add(m); this.parts.push(m);
      // seen from inside, each window shows the snowy evening outside, printed on a card set into the
      // lining's opening (it hides the back of the glowing pane)
      if (art.view) wins.forEach((wn, i) => {
        const vw = wn.hw - 0.003, vh = wn.hh - 0.003;
        const v = this.card({ outline: rect(-vw, -vh, vw, vh), t: LT, seed: 360 + i, paint: p => art.view(p, { vw, vh, ww: wn.ww, wh: wn.wh, arch: wn.arch, seed: i * 7 + name.length * 3 }), paintB: '#e9dcc4' });
        v.rotation.y = Math.PI; v.position.set(-wn.cx, wn.cy, -T - 0.016 - LT); v.name = "view"; // just inside the pane, which stands 0.015 proud of the wall
        W.H.add(v); this.parts.push(v);
      });
    }
    for (const name in H.gables) {
      const Gb = H.gables[name];
      const tri = [[-Gb.half + 0.05, 0.004], [Gb.half - 0.05, 0.004], [0, Gb.apex - 0.05]];
      const m = this.card({ outline: tri, t: LT, seed: 320, paint: p => art.gable(p, Gb.half, Gb.apex), paintB: '#e9dcc4' });
      m.rotation.y = Math.PI; m.position.z = -GAP - LT;
      Gb.GT.add(m); this.parts.push(m);
    }
    for (const R of H.roofs || []) {
      const x = R.len / 2 - 0.01, y0 = 0.1, y1 = R.rl - 0.03;
      const m = this.card({ outline: rect(-x, y0, x, y1), t: LT, seed: 330, paint: p => art.ceiling(p, -x, y0, 2 * x, y1 - y0), paintB: '#cfae82' });
      m.rotation.y = Math.PI; m.position.z = -T - GAP - LT;
      R.group.add(m); this.parts.push(m);
    }
    // the floor
    const fx = this.ix + 0.002, fz = this.iz + 0.002;
    const f = this.card({ outline: rect(-fx, -fz, fx, fz), t: 0.006, seed: 340, paint: p => art.floor(p, -fx, -fz, 2 * fx, 2 * fz), paintB: '#d8c4a0' });
    f.rotation.x = -HP; f.position.y = 0.007;
    this.root.add(f);
  }

  // ---------- furniture ----------
  // a box of cards (four sides and a top), standing on its base, front toward +z
  box(parent, { w, h, d, front, back, side, top, t = 0.014, x = 0, y = 0, z = 0, yaw = 0, noTop = false }) {
    const G = new THREE.Group(); G.position.set(x, y, z); G.rotation.y = yaw; parent.add(G);
    const paintOf = (f, x0, y0, ww, hh, key) => (typeof f === 'function' ? p => f(p, x0, y0, ww, hh, key) : p => { base(p, x0, y0, ww, hh, f || C.wood, 0.1); });
    const hh = h - (noTop ? 0 : t);
    const fr = this.card({ outline: rect(-w / 2, 0, w / 2, hh), t, paint: paintOf(front, -w / 2, 0, w, hh, 'front'), paintB: shade(typeof front === 'string' ? front : C.woodD, -0.2) });
    fr.position.z = d / 2; G.add(fr);
    const bk = this.card({ outline: rect(-w / 2, 0, w / 2, hh), t, paint: paintOf(back ?? side ?? front, -w / 2, 0, w, hh, 'back'), paintB: C.woodD });
    bk.rotation.y = Math.PI; bk.position.z = -d / 2; G.add(bk);
    const sd = d / 2 - t;
    for (const sg of [-1, 1]) {
      const sm = this.card({ outline: rect(-sd, 0, sd, hh), t, paint: paintOf(side ?? front, -sd, 0, 2 * sd, hh, 'side'), paintB: C.woodD });
      sm.rotation.y = sg * HP; sm.position.x = sg * w / 2; G.add(sm);
    }
    if (!noTop) {
      const tp = this.card({ outline: rect(-w / 2, -d / 2, w / 2, d / 2), t, paint: paintOf(top ?? front, -w / 2, -d / 2, w, d, 'top'), paintB: C.woodD });
      tp.rotation.x = -HP; tp.position.y = h; G.add(tp);
    }
    return G;
  }
  // a flat cut-out standing up (front toward +z), with a little fold-back brace behind it
  standee(parent, { outline, paint, x = 0, y = 0, z = 0, yaw = 0, t = 0.012, brace = true, paintB = 'same', holes }) {
    const G = new THREE.Group(); G.position.set(x, y, z); G.rotation.y = yaw; parent.add(G);
    const m = this.card({ outline, holes, paint, paintB, t }); G.add(m);
    if (brace) {
      let y1 = 0; for (const [, yy] of outline) y1 = Math.max(y1, yy);
      const bh = Math.min(0.3, y1 * 0.45);
      const b = this.card({ outline: [[0, 0], [bh * 0.6, 0], [0, bh]], t: 0.008, paint: p => p.rect(-1, -1, 2, 2, '#e8d9bd'), paintB: '#e8d9bd' });
      b.rotation.y = HP; b.position.z = -t; G.add(b);
    }
    return G;
  }
}

// ---------- printed art ----------
// wall lining: wainscot below a rail, wallpaper above, a frieze under the ceiling, mouldings round openings
function wallArt(o) {
  return (p, { x0, x1, h, wins, door }) => {
    const W = x1 - x0, dado = o.dado ?? 0.7;
    // wallpaper
    base(p, x0, 0, W, h, o.paper, 0.06);
    p.tex(g => o.pattern(g, x0, dado, W, h - dado));
    // wainscot
    if (o.logs) { /* log walls run full height */ }
    else {
      planks(p, x0, 0, W, dado, o.wains, { n: Math.max(4, Math.round(W / 0.16)), vertical: true, seed: 41 });
      p.rect(x0, dado - 0.012, W, 0.05, o.rail, { ink: false });
      p.rect(x0, dado + 0.03, W, 0.012, shade(o.rail, -0.2), { ink: false });
      p.rect(x0, 0, W, 0.1, shade(o.wains, -0.25), { ink: false }); // skirting
      p.rect(x0, 0.1, W, 0.012, shade(o.wains, 0.25), { ink: false });
    }
    // frieze under the ceiling
    if (o.frieze) o.frieze(p, x0, h - 0.16, W, 0.16);
    // mouldings round the windows (a sill below) and the door
    for (const wn of wins) {
      const fx0 = wn.cx - wn.hw, fy0 = wn.cy - wn.hh, fw = wn.hw * 2, fh = wn.hh * 2, b = 0.07;
      p.rect(fx0 - b, fy0 - b, fw + 2 * b, fh + 2 * b, o.trim, { ink: false });
      p.rect(fx0 - b, fy0 - b, fw + 2 * b, 0.025, shade(o.trim, -0.18), { ink: false });
      p.rect(fx0 - b - 0.05, fy0 - b - 0.06, fw + 2 * b + 0.1, 0.07, shade(o.trim, -0.08), { ink: false });
      if (o.curtain) {
        // tied-back curtains either side
        for (const sg of [-1, 1]) {
          const cx = wn.cx + sg * (wn.hw + b * 0.6);
          p.path(g => { g.moveTo(cx - 0.11, fy0 + fh + b); g.lineTo(cx + 0.11, fy0 + fh + b); g.quadraticCurveTo(cx - sg * 0.02, fy0 + fh * 0.45, cx + sg * 0.06, fy0 - 0.02); g.lineTo(cx - sg * 0.05, fy0 - 0.02); g.quadraticCurveTo(cx - sg * 0.12, fy0 + fh * 0.45, cx - 0.11, fy0 + fh + b); g.closePath(); }, o.curtain, { ink: false });
          p.tex(g => { g.strokeStyle = shade(o.curtain, -0.22); g.lineWidth = 0.008; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx + k * 0.05, fy0 + fh + b); g.quadraticCurveTo(cx + k * 0.03, fy0 + fh * 0.5, cx + sg * 0.01, fy0); g.stroke(); } });
          p.circle(cx + sg * 0.005, fy0 + fh * 0.42, 0.022, o.tie || C.gold, { ink: false });
        }
        p.rect(fx0 - b - 0.08, fy0 + fh + b, fw + 2 * b + 0.16, 0.035, C.woodD, { ink: false }); // the rod
      }
    }
    if (door) {
      const b = 0.08, dx0 = door.dc - door.dw / 2;
      p.rect(dx0 - b, 0, b, door.dh + b, o.trim, { ink: false });
      p.rect(dx0 + door.dw, 0, b, door.dh + b, o.trim, { ink: false });
      p.rect(dx0 - b - 0.02, door.dh, door.dw + 2 * b + 0.04, b, o.trim, { ink: false });
      p.rect(dx0 - b - 0.02, door.dh + b - 0.02, door.dw + 2 * b + 0.04, 0.02, shade(o.trim, -0.15), { ink: false });
      if (o.doorDeco) o.doorDeco(p, door.dc, door.dh + b);
    }
    // the light falls off into the corners and up to the ceiling
    p.tex(g => {
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, 'rgba(60,35,20,0.16)'); gr.addColorStop(0.12, 'rgba(60,35,20,0)'); gr.addColorStop(0.88, 'rgba(60,35,20,0)'); gr.addColorStop(1, 'rgba(60,35,20,0.16)');
      g.fillStyle = gr; g.fillRect(x0, 0, W, h);
      const gv = g.createLinearGradient(0, 0, 0, h); gv.addColorStop(0, 'rgba(60,35,20,0.1)'); gv.addColorStop(0.2, 'rgba(60,35,20,0)'); gv.addColorStop(0.85, 'rgba(60,35,20,0)'); gv.addColorStop(1, 'rgba(60,35,20,0.12)');
      g.fillStyle = gv; g.fillRect(x0, 0, W, h);
    });
    p.grain(x0, 0, W, h, 0.07);
  };
}
// the view through a window from inside: a snowy evening, blue sky fading to a peach horizon, stars,
// drifts and pines, a far cottage with a lit window, glazing bars, frost in the corners
function viewArt(o) {
  return (p, { vw, vh, ww, wh, arch, seed }) => {
    const r = rng(77 + seed), x0 = -ww / 2, y0 = -wh / 2;
    const rc = rng(91 + seed), ccx = x0 + ww * (0.25 + rc() * 0.5), ccy = y0 + wh * 0.27;
    const clip = g => { g.beginPath(); if (arch) { g.moveTo(x0, y0); g.lineTo(x0 + ww, y0); g.lineTo(x0 + ww, y0 + wh - ww / 2); g.arc(0, y0 + wh - ww / 2, ww / 2, 0, Math.PI); g.closePath(); } else g.rect(x0, y0, ww, wh); };
    // the reveal: the wall's thickness round the opening, a shade darker than the moulding
    p.rect(-vw, -vh, 2 * vw, 2 * vh, shade(o.trim, -0.16), { ink: false });
    p.tex(g => {
      g.save(); clip(g); g.clip();
      const sky = g.createLinearGradient(0, y0 + wh, 0, y0);
      sky.addColorStop(0, '#1d2650'); sky.addColorStop(0.45, '#3d4f8a'); sky.addColorStop(0.78, '#a98aa6'); sky.addColorStop(1, '#f0b98f');
      g.fillStyle = sky; g.fillRect(x0, y0, ww, wh);
      g.fillStyle = '#fff6e0';
      for (let i = 0; i < 14; i++) { const sx = x0 + r() * ww, sy = y0 + wh * (0.5 + r() * 0.5); g.globalAlpha = 0.4 + r() * 0.5; g.beginPath(); g.arc(sx, sy, 0.004 + r() * 0.005, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      // far hills, a row of pines, near drifts
      const hill = (yb, amp, col, ph) => { g.fillStyle = col; g.beginPath(); g.moveTo(x0, y0); for (let x = x0; x <= x0 + ww + 0.01; x += 0.02) g.lineTo(x, yb + amp * Math.sin(x * 5.1 + ph) + amp * 0.5 * Math.sin(x * 11.3 + ph * 2)); g.lineTo(x0 + ww, y0); g.closePath(); g.fill(); };
      hill(y0 + wh * 0.34, 0.035, '#9fa9cc', seed);
      for (let i = 0; i < 7; i++) { const px = x0 + r() * ww, py = y0 + wh * (0.3 + r() * 0.06), ph = 0.08 + r() * 0.1, pw = ph * 0.42; g.fillStyle = i % 2 ? '#2b3a56' : '#33465f'; g.beginPath(); g.moveTo(px, py + ph); g.lineTo(px + pw, py); g.lineTo(px - pw, py); g.closePath(); g.fill(); }
      // a far cottage with a lit window
      const cx = ccx, cy = ccy, cw = 0.09;
      g.fillStyle = '#4a4560'; g.fillRect(cx - cw / 2, cy, cw, cw * 0.6); g.fillStyle = '#e8ecf5'; g.beginPath(); g.moveTo(cx - cw * 0.62, cy + cw * 0.6); g.lineTo(cx, cy + cw * 1.05); g.lineTo(cx + cw * 0.62, cy + cw * 0.6); g.closePath(); g.fill();
      g.fillStyle = '#ffc86a'; g.fillRect(cx - cw * 0.12, cy + cw * 0.14, cw * 0.24, cw * 0.24);
      hill(y0 + wh * 0.2, 0.03, '#cdd4ea', seed + 2);
      hill(y0 + wh * 0.1, 0.025, '#eef1f8', seed + 4);
      // snow falling past the glass
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 26; i++) { g.globalAlpha = 0.5 + r() * 0.5; g.beginPath(); g.arc(x0 + r() * ww, y0 + r() * wh, 0.004 + r() * 0.007, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      // frost creeping in from the corners, a soft reflection across the glass
      for (const [fx, fy] of [[x0, y0], [x0 + ww, y0], [x0, y0 + wh], [x0 + ww, y0 + wh]]) { const fr = g.createRadialGradient(fx, fy, 0, fx, fy, Math.min(ww, wh) * 0.32); fr.addColorStop(0, 'rgba(240,246,255,0.75)'); fr.addColorStop(1, 'rgba(240,246,255,0)'); g.fillStyle = fr; g.fillRect(x0, y0, ww, wh); }
      const gl = g.createLinearGradient(x0, y0, x0 + ww, y0 + wh);
      gl.addColorStop(0.3, 'rgba(255,255,255,0)'); gl.addColorStop(0.45, 'rgba(255,255,255,0.12)'); gl.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fillRect(x0, y0, ww, wh);
      g.restore();
    });
    p.glow(g => { g.fillStyle = '#fff'; g.globalAlpha = 0.6; g.fillRect(ccx - 0.0108, ccy + 0.0126, 0.0216, 0.0216); g.globalAlpha = 1; });
    // glazing bars and the frame's inner edge
    const [nx, ny] = arch ? [2, 3] : [2, 2], bar = 0.026;
    for (let i = 1; i < nx; i++) p.rect(x0 + (ww * i) / nx - bar / 2, y0, bar, wh, o.trim, { ink: false });
    for (let j = 1; j < ny; j++) p.rect(x0, y0 + (wh * j) / ny - bar / 2, ww, bar, o.trim, { ink: false });
    p.path(g => { clip(g); }, 'rgba(0,0,0,0)', { stroke: o.trim, lw: 0.03, ink: false });
    p.rect(x0 - 0.02, y0 - 0.03, ww + 0.04, 0.035, shade(o.trim, -0.06), { ink: false });
    p.path(g => { g.moveTo(x0, y0 + 0.002); g.quadraticCurveTo(0, y0 + 0.05, x0 + ww, y0 + 0.002); g.closePath(); }, '#f6f8fc', { ink: false });
    p.grain(-vw, -vh, 2 * vw, 2 * vh, 0.06);
  };
}
const PATTERNS = {
  // little gold and red stars on cream, in a half-drop
  stars: (a = C.goldD, b = C.red) => (g, x0, y0, w, h) => {
    const s = 0.22;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const x = x0 + i * s + (j % 2 ? s / 2 : 0), y = y0 + j * s + 0.08;
      g.fillStyle = (i + j) % 3 ? a : b; g.globalAlpha = 0.55;
      g.beginPath(); starPts(x, y, 0.035, 0.015).forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fill();
      g.globalAlpha = 1;
    }
    g.strokeStyle = 'rgba(160,120,70,0.18)'; g.lineWidth = 0.006;
    for (let x = x0; x < x0 + w; x += s) { g.beginPath(); g.moveTo(x + s / 2, y0); g.lineTo(x + s / 2, y0 + h); g.stroke(); }
  },
  // two-tone stripes with a fine pin line
  stripes: (a, b) => (g, x0, y0, w, h) => {
    const s = 0.16;
    for (let x = x0, i = 0; x < x0 + w; x += s, i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(x, y0, s, h); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + s * 0.48, y0, s * 0.04, h); }
  },
  // gingham check
  check: (a) => (g, x0, y0, w, h) => {
    const s = 0.12; g.globalAlpha = 0.28; g.fillStyle = a;
    for (let x = x0; x < x0 + w; x += s * 2) g.fillRect(x, y0, s, h);
    for (let y = y0; y < y0 + h; y += s * 2) g.fillRect(x0, y, w, s);
    g.globalAlpha = 1;
  },
  // small damask-like sprigs
  sprig: (a, b) => (g, x0, y0, w, h) => {
    const s = 0.26;
    for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) {
      const x = x0 + i * s + (j % 2 ? s / 2 : 0), y = y0 + j * s + 0.1;
      g.fillStyle = a; g.globalAlpha = 0.5;
      for (const r of [0, 2.1, 4.2]) { g.beginPath(); g.ellipse(x + Math.cos(r) * 0.03, y + Math.sin(r) * 0.03, 0.03, 0.013, r, 0, 7); g.fill(); }
      g.fillStyle = b; g.beginPath(); g.arc(x, y, 0.012, 0, 7); g.fill(); g.globalAlpha = 1;
    }
  },
  logs: (c) => (g, x0, y0, w, h) => {},
};
// a garland frieze: green swags with red berries and gold bows
function hollyFrieze(p, x0, y, w, hh) {
  p.rect(x0, y, w, hh, shade(C.cream, -0.04), { ink: false });
  p.tex(g => {
    const n = Math.max(2, Math.round(w / 0.6)), s = w / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * s, b = a + s;
      g.strokeStyle = C.pine; g.lineWidth = 0.045; g.lineCap = 'round';
      g.beginPath(); g.moveTo(a, y + hh * 0.75); g.quadraticCurveTo((a + b) / 2, y + hh * 0.05, b, y + hh * 0.75); g.stroke();
      g.strokeStyle = C.pineL; g.lineWidth = 0.015; g.stroke();
      for (let k = 1; k < 5; k++) { const u = k / 5, xx = lerp(a, b, u), yy = y + hh * 0.75 - Math.sin(u * Math.PI) * hh * 0.55; g.fillStyle = C.berry; g.beginPath(); g.arc(xx, yy - 0.02, 0.013, 0, 7); g.fill(); }
    }
  });
  for (let i = 0; i <= Math.max(2, Math.round(w / 0.6)); i++) bow(p, x0 + (i * w) / Math.max(2, Math.round(w / 0.6)), y + hh * 0.72, 0.035, C.red);
}
function ceilingArt(wood, beam) {
  return (p, x, y, w, h) => {
    planks(p, x, y, w, h, wood, { n: Math.max(4, Math.round(h / 0.2)), seed: 51 });
    for (let bx = x + 0.25; bx < x + w; bx += 0.55) {
      p.rect(bx - 0.05, y, 0.1, h, beam, { ink: false });
      p.rect(bx - 0.05, y, 0.025, h, shade(beam, -0.25), { ink: false });
      p.rect(bx + 0.025, y, 0.012, h, shade(beam, 0.2), { ink: false });
    }
    wash(p, x, y, w, h, 'rgba(40,25,15,0.25)', 'rgba(40,25,15,0.0)');
  };
}
function floorArt(wood, rugless = false) {
  return (p, x, y, w, h) => {
    planks(p, x, y, w, h, wood, { n: Math.max(6, Math.round(h / 0.17)), seed: 61 });
    // board ends, staggered
    const r = rng(62), n = Math.max(6, Math.round(h / 0.17)), k = h / n;
    p.tex(g => { g.strokeStyle = shade(wood, -0.35); g.lineWidth = 0.008; for (let i = 0; i < n; i++) for (let xx = x + r() * 0.8; xx < x + w; xx += 0.9 + r() * 0.6) { g.beginPath(); g.moveTo(xx, y + i * k); g.lineTo(xx, y + (i + 1) * k); g.stroke(); } });
    vignette(p, x, y, w, h, 'rgba(50,30,15,0.35)', 0.55);
  };
}
function tileFloor(a, b) {
  return (p, x, y, w, h) => {
    base(p, x, y, w, h, a, 0.06);
    p.tex(g => { const s = 0.2; g.fillStyle = b; for (let j = 0; j * s < h; j++) for (let i = 0; i * s < w; i++) if ((i + j) % 2) g.fillRect(x + i * s, y + j * s, s, s); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 0.006; for (let i = 0; i * s < w; i++) { g.beginPath(); g.moveTo(x + i * s, y); g.lineTo(x + i * s, y + h); g.stroke(); } for (let j = 0; j * s < h; j++) { g.beginPath(); g.moveTo(x, y + j * s); g.lineTo(x + w, y + j * s); g.stroke(); } });
    vignette(p, x, y, w, h, 'rgba(50,30,15,0.3)', 0.55);
  };
}
function gableArt(o) {
  return (p, half, apex) => { base(p, -half, 0, half * 2, apex, o.paper, 0.06); p.tex(g => o.pattern(g, -half, 0, half * 2, apex)); vignette(p, -half, 0, half * 2, apex, 'rgba(50,30,15,0.25)', 0.3); };
}

// ---------- props ----------
const shadeG = (p, x, y, w, h, a = 0.22) => wash(p, x, y, w, h, 'rgba(255,240,220,0.08)', `rgba(40,25,15,${a})`);

// flames: an always-lit material (they make their own light), three layers that flicker
let fireMat = null;
function fireMaterial(at) {
  if (!fireMat) fireMat = new THREE.MeshBasicMaterial({ map: at.tex, color: new THREE.Color(2.6, 2.3, 2.0), toneMapped: false });
  return fireMat;
}
function flameOutline(w, h, seed) {
  const r = rng(seed), o = [[-w / 2, 0]];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = lerp(-w / 2, w / 2, u);
    const tip = h * (0.55 + 0.45 * Math.sin(u * Math.PI)) * (0.75 + r() * 0.35);
    if (i > 0) o.push([lerp(-w / 2, w / 2, (i - 0.5) / n), tip * 0.45]);
    o.push([x + (r() - 0.5) * 0.02, tip]);
  }
  o.push([w / 2, 0]);
  return o;
}
function fire(R, fireAt, parent, { w = 0.42, h = 0.36, x = 0, z = 0 }) {
  const G = new THREE.Group(); G.position.set(x, 0.02, z); parent.add(G);
  // logs
  for (const [lx, lz, rot] of [[-0.06, 0.02, 0.25], [0.07, -0.02, -0.3]]) {
    const l = R.card({ outline: rect(-w * 0.45, -0.03, w * 0.45, 0.03), t: 0.05, paint: p => { base(p, -1, -1, 2, 2, C.woodD, 0.2); p.tex(g => { g.strokeStyle = C.choc; g.lineWidth = 0.008; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(-1, i * 0.012); g.lineTo(1, i * 0.012); g.stroke(); } }); }, paintB: C.woodD });
    l.rotation.set(-HP, 0, rot); l.position.set(lx, 0.03, lz); G.add(l);
  }
  const layers = [];
  [[1.0, '#ff9b3d', '#ffd36b', 0], [0.72, '#ffc04f', '#fff0b0', 0.02], [0.45, '#fff2c0', '#ffffff', 0.04]].forEach(([k, c0, c1, dz], i) => {
    const ol = flameOutline(w * k, h * k, 70 + i);
    const m = card(fireAt, { outline: ol, t: 0.004, jitter: 0, ...NOPRINT,
      paint: p => p.tex(g => { const gr = g.createLinearGradient(0, 0, 0, h * k); gr.addColorStop(0, c1); gr.addColorStop(0.35, c0); gr.addColorStop(1, shade(c0, -0.15)); g.fillStyle = gr; g.fillRect(-1, -0.1, 2, 2); }),
      material: fireMaterial(fireAt) });
    m.userData.castWhenBuilt = false; m.castShadow = false; m.userData.interior = true;
    const FG = new THREE.Group(); FG.position.set(0, 0.04, 0.02 + dz); FG.add(m); G.add(FG);
    layers.push(FG);
  });
  return { G, layers };
}

function stocking(color, cuff, seed) {
  const o = [[-0.05, 0.2], [0.05, 0.2], [0.05, 0.04], [0.1, 0.0], [0.11, -0.05], [0.06, -0.07], [-0.02, -0.05], [-0.05, 0.0]];
  return { outline: o, paint: p => { p.poly(o, color); p.rect(-0.06, 0.13, 0.13, 0.08, cuff, { r: 0.015 }); p.tex(g => { g.fillStyle = shade(color, -0.2); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-0.02 + (i % 2) * 0.04, 0.09 - i * 0.035, 0.01, 0, 7); g.fill(); } }); p.grain(-0.1, -0.1, 0.25, 0.35, 0.1); } };
}

// a small pine for indoors: four crossed fins round a stem, hung with baubles, a star on top
function roomTree(R, parent, { x, z, h = 1.4, glowT = 19.5 }) {
  const G = R.at3(x, z, 0.3, parent);
  const w = h * 0.36, tiers = 5;
  const prof = [[0, h]];
  for (let i = 0; i < tiers; i++) { const u0 = i / tiers, u1 = (i + 1) / tiers; const y1 = h * (1 - u1) + 0.12, ww = w * (0.25 + 0.75 * u1); prof.push([ww, y1 + h * 0.05], [ww * 0.55, y1 + h * 0.1]); }
  prof.push([0.05, 0.12], [0.05, 0]);
  const half = [[0, 0], ...prof.slice().reverse()];
  const full = [...prof.map(([a, b]) => [-a, b]).reverse(), ...prof.slice(1)];
  const art = p => {
    p.poly(full, C.pineD);
    p.tex(g => {
      const r = rng(81);
      for (let i = 0; i < 40; i++) { const yy = r() * h * 0.9 + 0.12, ww = w * (1 - (yy / h)) * 0.9; g.fillStyle = r() < 0.5 ? C.pine : C.pineL; g.beginPath(); g.ellipse((r() - 0.5) * ww * 1.6, yy, 0.05, 0.016, (r() - 0.5) * 0.6, 0, 7); g.fill(); }
      // a garland of gold beads
      g.strokeStyle = C.goldL; g.lineWidth = 0.012; g.setLineDash([0.018, 0.014]);
      for (let k = 0; k < 4; k++) { const yy = h * (0.2 + k * 0.17); g.beginPath(); g.moveTo(-w * (1 - yy / h), yy); g.quadraticCurveTo(0, yy - 0.08, w * (1 - yy / h), yy + 0.05); g.stroke(); }
      g.setLineDash([]);
    });
    const r = rng(82);
    for (let i = 0; i < 14; i++) { const yy = 0.22 + r() * h * 0.66, ww = w * (1 - yy / h) * 0.8; const bx = (r() - 0.5) * 2 * ww; p.circle(bx, yy, 0.028, [C.red, C.gold, C.blue, C.redL][i % 4]); p.circle(bx - 0.008, yy + 0.008, 0.008, 'rgba(255,255,255,0.7)'); p.glow(g => { g.fillStyle = '#fff'; g.globalAlpha = 0.35; g.beginPath(); g.arc(bx, yy, 0.02, 0, 7); g.fill(); g.globalAlpha = 1; }); }
    p.rect(-0.05, 0, 0.1, 0.13, C.woodD);
  };
  for (let i = 0; i < 2; i++) {
    const m = R.card({ outline: full, t: 0.01, paint: art, key: 'roomtree' + h, glowT });
    m.rotation.y = i * HP; G.add(m);
  }
  // a pot
  R.box(G, { w: 0.24, h: 0.16, d: 0.24, front: (p, x0, y0, ww, hh) => { base(p, x0, y0, ww, hh, C.red, 0.12); p.rect(x0, y0 + hh * 0.7, ww, hh * 0.12, C.gold, { ink: false }); }, top: (p, x0, y0, ww, hh) => base(p, x0, y0, ww, hh, C.choc, 0.2) });
  const st = R.card({ outline: starPts(0, 0, 0.09, 0.04), t: 0.01, paint: p => { p.poly(starPts(0, 0, 0.09, 0.04), C.goldL); p.glow(g => { g.fillStyle = '#fff'; g.beginPath(); starPts(0, 0, 0.08, 0.035).forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.fill(); }); }, glowT });
  st.position.set(0, h + 0.05, 0); G.add(st);
  return G;
}

function giftPile(R, parent, list) {
  for (const [x, z, s, col, rib, yaw] of list) {
    const G = R.box(parent, { w: s, h: s * 0.8, d: s, x, z, yaw,
      front: (p, x0, y0, ww, hh) => { base(p, x0, y0, ww, hh, col, 0.1); p.rect(-0.012, y0, 0.024, hh, rib, { ink: false }); },
      side: (p, x0, y0, ww, hh) => { base(p, x0, y0, ww, hh, shade(col, -0.08), 0.1); p.rect(-0.012, y0, 0.024, hh, rib, { ink: false }); },
      top: (p, x0, y0, ww, hh) => { base(p, x0, y0, ww, hh, shade(col, 0.08), 0.1); p.rect(-0.012, y0, 0.024, hh, rib, { ink: false }); p.rect(x0, -0.012, ww, 0.024, rib, { ink: false }); } });
    const b = R.card({ outline: [[-s * 0.3, 0], [s * 0.3, 0], [s * 0.32, s * 0.22], [0, s * 0.08], [-s * 0.32, s * 0.22]], t: 0.008, paint: p => { p.poly([[-s * 0.3, 0], [s * 0.3, 0], [s * 0.32, s * 0.22], [0, s * 0.08], [-s * 0.32, s * 0.22]], rib); p.circle(0, 0.01, s * 0.05, shade(rib, -0.2)); } });
    b.position.y = s * 0.8; G.add(b);
  }
}

// a toy drawn at another scale (the canvas is scaled round its own drawing, then restored)
function scaled(toy, k) { return { outline: toy.outline.map(([a, b]) => [a * k, b * k]), paint: p => { p.g.save(); p.g.scale(k, k); toy.paint(p); p.g.restore(); } }; }

// simple printed toys for the shelves (drawn within roughly 0.18 x 0.24)
const SHELF_TOYS = [
  // a drum
  { outline: rect(-0.08, 0, 0.08, 0.12), paint: p => { p.rect(-0.08, 0, 0.16, 0.12, C.red); p.rect(-0.08, 0, 0.16, 0.022, C.cream); p.rect(-0.08, 0.098, 0.16, 0.022, C.cream); p.line([[-0.08, 0.02], [-0.04, 0.1], [0, 0.02], [0.04, 0.1], [0.08, 0.02]], C.goldL, 0.008); p.grain(-0.08, 0, 0.16, 0.12, 0.1); } },
  // a toy soldier
  { outline: [[-0.03, 0], [0.03, 0], [0.03, 0.12], [0.04, 0.17], [0.03, 0.2], [0.028, 0.27], [-0.028, 0.27], [-0.03, 0.2], [-0.04, 0.17], [-0.03, 0.12]], paint: p => { p.rect(-0.05, 0, 0.1, 0.12, C.navy); p.rect(-0.05, 0.12, 0.1, 0.08, C.red); p.rect(-0.05, 0.155, 0.1, 0.01, C.goldL); p.circle(0, 0.215, 0.022, C.skin); p.rect(-0.03, 0.225, 0.06, 0.05, '#2f2a28'); p.circle(-0.007, 0.215, 0.004, C.ink); p.circle(0.007, 0.215, 0.004, C.ink); p.circle(-0.014, 0.205, 0.006, C.cheek); p.circle(0.014, 0.205, 0.006, C.cheek); } },
  // a sailboat
  { outline: [[-0.1, 0.03], [0.1, 0.03], [0.07, 0], [-0.07, 0], [-0.1, 0.03], [-0.005, 0.03], [-0.005, 0.2], [0.07, 0.05], [0.005, 0.05], [0.005, 0.03]], paint: p => { p.poly([[-0.1, 0.03], [0.1, 0.03], [0.07, 0], [-0.07, 0]], C.blueD); p.rect(-0.005, 0.03, 0.01, 0.17, C.woodD); p.poly([[0.005, 0.05], [0.07, 0.05], [0.005, 0.2]], C.cream); p.rect(-0.1, 0.018, 0.2, 0.008, C.cream); } },
  // stacked letter blocks
  { outline: [[-0.09, 0], [0.09, 0], [0.09, 0.08], [0.04, 0.08], [0.04, 0.16], [-0.04, 0.16], [-0.04, 0.08], [-0.09, 0.08]], paint: p => { [[-0.09, 0, C.red, 'A'], [0.0, 0, C.blue, 'B'], [-0.04, 0.08, C.gold, 'C']].forEach(([x, y, c, l]) => { p.rect(x, y, 0.08, 0.08, c); p.rect(x + 0.008, y + 0.008, 0.064, 0.064, shade(c, 0.25)); p.text(l, x + 0.04, y + 0.04, 0.055, shade(c, -0.35), { font: 'Inter, sans-serif', weight: 600 }); }); } },
  // a ball
  { outline: circlePts(0, 0.07, 0.07, 28), paint: p => { p.circle(0, 0.07, 0.07, C.red); p.path(g => { g.moveTo(-0.07, 0.07); g.quadraticCurveTo(0, 0.12, 0.07, 0.07); g.lineTo(0.07, 0.06); g.quadraticCurveTo(0, 0.1, -0.07, 0.06); g.closePath(); }, C.cream); p.circle(-0.025, 0.1, 0.012, 'rgba(255,255,255,0.6)'); } },
  // a doll
  { outline: [[-0.05, 0], [0.05, 0], [0.025, 0.12], [0.035, 0.12], [0.04, 0.17], [0.03, 0.22], [0, 0.235], [-0.03, 0.22], [-0.04, 0.17], [-0.035, 0.12], [-0.025, 0.12]], paint: p => { p.poly([[-0.05, 0], [0.05, 0], [0.025, 0.13], [-0.025, 0.13]], C.pink); p.rect(-0.05, 0.02, 0.1, 0.012, C.cream); p.circle(0, 0.175, 0.035, C.skin); p.path(g => { g.arc(0, 0.18, 0.042, 0.1, Math.PI - 0.1); }, C.hairL); p.circle(-0.012, 0.172, 0.005, C.ink); p.circle(0.012, 0.172, 0.005, C.ink); p.circle(-0.02, 0.16, 0.007, C.cheek); p.circle(0.02, 0.16, 0.007, C.cheek); } },
  // a rocking horse
  { outline: [[-0.12, 0.0], [0.12, 0.0], [0.1, 0.03], [0.06, 0.04], [0.06, 0.1], [0.09, 0.13], [0.1, 0.17], [0.07, 0.18], [0.04, 0.14], [-0.06, 0.14], [-0.09, 0.16], [-0.08, 0.1], [-0.06, 0.04], [-0.1, 0.03]], paint: p => { p.path(g => { g.moveTo(-0.12, 0.0); g.quadraticCurveTo(0, 0.05, 0.12, 0.0); g.lineTo(0.1, 0.03); g.quadraticCurveTo(0, 0.07, -0.1, 0.03); g.closePath(); }, C.red); p.poly([[-0.06, 0.04], [0.06, 0.04], [0.06, 0.1], [0.09, 0.13], [0.1, 0.17], [0.07, 0.18], [0.04, 0.14], [-0.06, 0.14], [-0.09, 0.16], [-0.08, 0.1]], C.cream); p.rect(-0.03, 0.12, 0.05, 0.025, C.red); p.circle(0.075, 0.16, 0.006, C.ink); p.line([[0.04, 0.17], [0.02, 0.12]], C.woodD, 0.012); } },
];

// ---------- the rooms ----------
const STYLE = {
  workshop: { paper: '#f2e3c6', pattern: PATTERNS.stars(), wains: C.sageD, rail: C.cream, trim: C.cream, curtain: C.red, tie: C.goldL, frieze: hollyFrieze, ceil: ceilingArt('#c9a170', '#8a6240'), floor: floorArt('#b98a5b') },
  cabin: { paper: '#e7c99b', pattern: PATTERNS.sprig(C.redD, C.pineD), wains: C.woodD, rail: C.woodL, trim: C.woodL, curtain: C.redL, ceil: ceilingArt('#b98e62', '#6e4a30'), floor: floorArt('#a87a50') },
  toyshop: { paper: '#f3e6cf', pattern: PATTERNS.stripes('#f3e6cf', '#e9c9b4'), wains: C.sage, rail: C.cream, trim: C.cream, curtain: C.sageD, frieze: hollyFrieze, ceil: ceilingArt('#d1b085', '#93704c'), floor: floorArt('#c09264') },
  bakery: { paper: '#f6e2dc', pattern: PATTERNS.check(C.red), wains: C.ginger, rail: C.icing, trim: C.icing, curtain: C.pink, ceil: ceilingArt('#d6b48a', '#9a7450'), floor: tileFloor('#f3ead9', '#c98f7d') },
  cocoa: { paper: '#e4ebf0', pattern: PATTERNS.sprig(C.blueD, C.red), wains: C.chocL, rail: C.cream, trim: C.cream, curtain: C.blueD, ceil: ceilingArt('#c9a57a', '#7d5a3c'), floor: floorArt('#9c7048') },
};

export function buildInteriors(world, village, { folkAtlas }) {
  const H = village.houses;
  // the workshop, which the film walks into, is printed at the exterior's detail: one sheet for its lining,
  // one for its furniture; the other rooms share one sheet at the usual detail
  const big = new Atlas('workshop-in', { size: 4096, ppu: 300, glow: true });
  const bigProps = new Atlas('workshop-props', { size: 4096, ppu: 300, glow: true });
  const rooms = new Atlas('rooms', { size: 4096, ppu: 150, glow: true, fixed: true });
  const fireAt = new Atlas('fire', { size: 1024, ppu: 300, glow: false, fixed: true, bg: '#ff9b3d' });
  const out = {};
  for (const name in H) {
    const house = H[name];
    const R = new Room(world, house, name === 'workshop' ? big : rooms);
    const st = STYLE[name];
    R.lineWalls({ wall: wallArt(st), gable: gableArt(st), ceiling: st.ceil, floor: st.floor, view: viewArt(st) });
    if (name === 'workshop') R.at = bigProps;
    if (name === 'workshop') furnishWorkshop(R, world, fireAt, folkAtlas, house);
    else furnishRoom(R, world, fireAt, house, name);
    // shown while the door is open or someone is inside, once the walls stand
    const state = { on: null };
    world.ambient.push((A, T) => {
      const on = T > house.t0 + 2.6 && ((house.door && house.door.v > 0.002) || world.inside === name);
      if (on !== state.on) { state.on = on; for (const o of R.parts) o.visible = on; }
      R.on = on;
      if (R.tick) R.tick(A, T, on);
    });
    out[name] = R;
  }
  return out;
}

// ---------- Santa's workshop ----------
function furnishWorkshop(R, world, fireAt, folkAtlas, house) {
  const { ix, iz } = R;
  // the fireplace, on the back wall right under the chimney
  const FP = R.onWall('back', -1.3, 0);
  const fw = 1.05, fh = 1.0, fd = 0.36, ow = 0.52, oh = 0.5;
  const arch = [];
  for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; arch.push([Math.cos(a) * ow / 2, oh - ow / 2 + Math.sin(a) * ow / 2 * 0.7]); }
  const frontOl = [[-fw / 2, 0], [-ow / 2, 0], ...arch, [ow / 2, 0], [fw / 2, 0], [fw / 2, fh], [-fw / 2, fh]];
  const stone = (p, x0, y0, w, h) => { bricks(p, x0, y0, w, h, '#b9ab9a', { rows: Math.max(3, Math.round(h / 0.11)), cols: Math.max(2, Math.round(w / 0.2)), mortar: '#ded3c3', seed: 91 }); shadeG(p, x0, y0, w, h, 0.18); };
  const surround = R.card({ outline: frontOl, t: 0.03, paint: p => { stone(p, -fw / 2, 0, fw, fh); p.rect(-0.07, oh - 0.05, 0.14, 0.12, '#cfc3b2', { ink: false }); p.tex(g => { g.fillStyle = 'rgba(30,20,15,0.45)'; g.beginPath(); g.ellipse(0, oh * 0.95, ow * 0.55, 0.1, 0, Math.PI, 0); g.fill(); }); }, paintB: '#8a7d70' });
  surround.position.z = fd; FP.add(surround);
  // the firebox: sooty back and sides, a brick hearth
  const soot = (p, x0, y0, w, h) => { bricks(p, x0, y0, w, h, '#4a3a33', { rows: 5, cols: 4, mortar: '#2c2420', seed: 92 }); wash(p, x0, y0, w, h, 'rgba(10,5,5,0.7)', 'rgba(60,30,10,0.2)'); };
  R.box(FP, { w: fw, h: fh, d: fd, z: fd / 2 - 0.0, front: (p, x0, y0, w, h) => soot(p, x0, y0, w, h), side: (p, x0, y0, w, h) => stone(p, x0, y0, w, h), noTop: true, t: 0.02 }).children[0].visible = false; // its front is the surround
  const back = R.card({ outline: rect(-ow / 2 - 0.02, 0, ow / 2 + 0.02, oh + 0.02), t: 0.02, paint: p => soot(p, -ow / 2, 0, ow, oh + 0.05), paintB: '#2c2420' });
  back.position.z = 0.03; FP.add(back);
  for (const sx of [-1, 1]) { const sd = R.card({ outline: rect(0, 0, fd - 0.03, oh + 0.02), t: 0.015, paint: p => soot(p, -0.1, 0, 0.6, oh + 0.05), paintB: '#2c2420' }); sd.rotation.y = -HP; sd.position.set(sx * (ow / 2 + 0.012), 0, 0.03); FP.add(sd); }
  const top = R.card({ outline: rect(-ow / 2 - 0.02, -(fd - 0.03), ow / 2 + 0.02, 0), t: 0.015, paint: p => base(p, -1, -1, 2, 2, '#241c18', 0.2), paintB: '#241c18' });
  top.rotation.x = HP; top.position.set(0, oh + 0.02, 0.03); FP.add(top);
  const hearth = R.card({ outline: rect(-fw / 2 - 0.08, -(fd + 0.22), fw / 2 + 0.08, 0), t: 0.03, paint: p => { bricks(p, -fw / 2 - 0.1, -(fd + 0.25), fw + 0.2, fd + 0.3, '#9d4b3b', { rows: 4, cols: 9, mortar: '#cbb9a6', seed: 93 }); }, paintB: '#6a3a2e' });
  hearth.rotation.x = -HP; hearth.position.y = 0.03; FP.add(hearth);
  const mantel = R.box(FP, { w: fw + 0.22, h: 0.07, d: fd + 0.12, y: fh, z: fd / 2 + 0.04, front: (p, x0, y0, w, h) => base(p, x0, y0, w, h, C.woodD, 0.14), top: (p, x0, y0, w, h) => planks(p, x0, y0, w, h, C.wood, { n: 2, seed: 94 }) });
  // chimney breast up to the frieze, with a wreath
  const breastH = R.h - fh - 0.07 - 0.18;
  const breast = R.card({ outline: rect(-0.38, 0, 0.38, breastH), t: 0.02, paint: p => { stone(p, -0.38, 0, 0.76, breastH); wreath(p, 0, breastH * 0.5, 0.17); }, paintB: '#8a7d70' });
  breast.position.set(0, fh + 0.07, 0.02); FP.add(breast);
  // garland along the mantel, stockings hung from it, candles on top
  const gar = R.card({ outline: [[-fw / 2 - 0.1, 0], [fw / 2 + 0.1, 0], [fw / 2 + 0.1, -0.05], ...Array.from({ length: 21 }, (_, i) => { const u = i / 20; return [lerp(fw / 2 + 0.1, -fw / 2 - 0.1, u), -0.05 - 0.07 * Math.abs(Math.sin(u * Math.PI * 3))]; }), [-fw / 2 - 0.1, -0.05]], t: 0.012,
    paint: p => { p.rect(-1, -0.2, 2, 0.25, C.pineD); p.tex(g => { const r = rng(95); for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? C.pine : C.pineL; g.beginPath(); g.ellipse((r() - 0.5) * 1.3, -0.06 * r() - 0.01, 0.03, 0.01, r() * 3, 0, 7); g.fill(); } for (let i = 0; i < 14; i++) { g.fillStyle = C.berry; g.beginPath(); g.arc((r() - 0.5) * 1.2, -0.03 - r() * 0.06, 0.011, 0, 7); g.fill(); } }); } });
  gar.position.set(0, fh + 0.005, fd + 0.105); FP.add(gar);
  [[-0.32, C.red, C.cream], [0, C.sageD, C.cream], [0.32, C.red, '#f6f2ea']].forEach(([sx, col, cuff], i) => {
    const s = stocking(col, cuff, i);
    const m = R.card({ outline: s.outline, paint: s.paint, t: 0.01 });
    m.position.set(sx, fh - 0.27, fd + 0.11); m.rotation.z = (i - 1) * 0.04; FP.add(m);
  });
  for (const [cx, ch] of [[-0.5, 0.18], [-0.42, 0.13], [0.46, 0.16]]) {
    const c = R.card({ outline: [[-0.018, 0], [0.018, 0], [0.018, ch], [0.006, ch], [0.0, ch + 0.05], [-0.006, ch]], t: 0.008, paint: p => { p.rect(-0.02, 0, 0.04, ch, C.icing); p.path(g => { g.moveTo(-0.008, ch); g.quadraticCurveTo(0, ch + 0.07, 0.008, ch); g.closePath(); }, '#ffd27a'); p.glow(g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, ch + 0.02, 0.01, 0.025, 0, 0, 7); g.fill(); }); }, glowT: 18.9 });
    c.position.set(cx, fh + 0.07, fd / 2 + 0.04); FP.add(c);
  }
  const F = fire(R, fireAt, FP, { w: 0.4, h: 0.34, z: 0.08 });
  const fireLight = new THREE.PointLight('#ff8a3a', 0, 4.2, 1.8); fireLight.position.set(0, 0.3, 0.5); FP.add(fireLight);
  R.blockWall('back', -1.3 - fw / 2 - 0.1, -1.3 + fw / 2 + 0.1, fd + 0.3);

  // the workbench along the left wall, the elf at work, the tool board behind
  const WB = R.onWall('left', 0.25, 0);
  const bw = 1.4, bd = 0.5, bh = 0.5;
  R.box(WB, { w: bw, h: 0.05, d: bd, y: bh - 0.05, z: bd / 2, front: (p, x0, y0, w, h) => base(p, x0, y0, w, h, C.woodD, 0.14), top: (p, x0, y0, w, h) => { planks(p, x0, y0, w, h, C.woodL, { n: 3, seed: 96 }); p.tex(g => { g.fillStyle = 'rgba(80,50,30,0.25)'; g.beginPath(); g.arc(x0 + w * 0.3, y0 + h * 0.4, 0.05, 0, 7); g.fill(); g.fillRect(x0 + w * 0.6, y0 + h * 0.3, 0.15, 0.01); }); } });
  for (const sx of [-bw / 2 + 0.1, bw / 2 - 0.1]) {
    const leg = R.card({ outline: [[-0.2, 0], [-0.14, 0], [0, bh - 0.09], [0.14, 0], [0.2, 0], [0.05, bh - 0.05], [-0.05, bh - 0.05]], t: 0.025, paint: p => base(p, -1, -1, 2, 2, C.wood, 0.14), paintB: C.woodD });
    leg.rotation.y = HP; leg.position.set(sx, 0, bd / 2); WB.add(leg);
  }
  const shelf = R.card({ outline: rect(-bw / 2 + 0.1, -bd / 2 + 0.06, bw / 2 - 0.1, bd / 2 - 0.06), t: 0.02, paint: p => planks(p, -1, -1, 2, 2, C.wood, { n: 4, seed: 97 }), paintB: C.woodD });
  shelf.rotation.x = -HP; shelf.position.set(0, 0.14, bd / 2); WB.add(shelf);
  const board = R.card({ outline: rect(-0.62, 0, 0.62, 0.5), t: 0.02, paint: p => {
    planks(p, -0.62, 0, 1.24, 0.5, '#c9a374', { n: 5, seed: 98 });
    const tool = (pts, c) => p.poly(pts, c);
    // tool silhouettes painted on the board with the tools hanging over them
    tool([[-0.5, 0.08], [-0.46, 0.08], [-0.46, 0.34], [-0.42, 0.36], [-0.42, 0.42], [-0.54, 0.42], [-0.54, 0.36], [-0.5, 0.34]], C.woodD);
    tool([[-0.3, 0.1], [-0.12, 0.1], [-0.12, 0.38], [-0.3, 0.38]], '#9aa3ad'); p.rect(-0.3, 0.33, 0.18, 0.06, C.red);
    tool([[0.05, 0.1], [0.08, 0.1], [0.12, 0.35], [0.01, 0.35]], '#9aa3ad'); tool([[0.0, 0.35], [0.13, 0.35], [0.13, 0.42], [0.0, 0.42]], C.woodD);
    for (let i = 0; i < 5; i++) p.rect(0.25 + i * 0.065, 0.12, 0.022, 0.24, [C.red, C.blue, C.gold, C.sageD, C.redL][i]);
    p.rect(-0.62, 0.46, 1.24, 0.04, C.woodD, { ink: false });
  }, paintB: C.woodD });
  board.position.set(0, bh + 0.16, 0.02); WB.add(board);
  // things on the bench: a half-painted rocking horse, paint pots, a wooden soldier, a little sawn plank
  const onTop = (toy, x, z, s = 1.25, yaw = 0) => R.standee(WB, { ...scaled(toy, s), x, y: bh, z, yaw, brace: true });
  onTop(SHELF_TOYS[6], -0.38, bd * 0.55, 1.5);
  onTop(SHELF_TOYS[1], 0.45, bd * 0.45, 1.3);
  for (const [px, c] of [[0.1, C.red], [0.2, C.blue], [0.15, C.gold]]) R.box(WB, { w: 0.07, h: 0.07, d: 0.07, x: px, y: bh, z: bd * 0.3 + (px - 0.15) * 0.6, front: (p, x0, y0, w, h) => { base(p, x0, y0, w, h, '#d8d8d8', 0.06); p.rect(x0, y0 + h * 0.3, w, h * 0.5, c, { ink: false }); }, top: (p, x0, y0, w, h) => base(p, x0, y0, w, h, c, 0.05) });
  R.blockWall('left', 0.25 - bw / 2, 0.25 + bw / 2, bd + 0.35);
  // the elf, in profile, hammering at the bench (he faces the wall)
  const elfParts = person('wsElf', { coat: C.red, trim: C.gold, pants: C.sageD, stripes: '#f6f2ea', boots: '#5e3b2a', mitts: C.sageD, hat: 'elf', hatC: C.sageD, hatT: C.gold, ears: true, elf: true, belt: '#3a2a22', hair: C.hairL }).parts;
  // a mallet in his near hand
  elfParts.push({ name: 'mallet', parent: 'armN', at: [0.01, -0.22], z: 0.02, outline: [[-0.012, -0.02], [0.012, -0.02], [0.012, 0.12], [0.05, 0.12], [0.05, 0.2], [-0.05, 0.2], [-0.05, 0.12], [-0.012, 0.12]], paint: p => { p.rect(-0.012, -0.02, 0.024, 0.14, C.woodL); p.rect(-0.05, 0.12, 0.1, 0.08, C.woodD); p.rect(-0.05, 0.12, 0.1, 0.012, shade(C.woodD, 0.25)); }, key: 'wsElfMallet' });
  const elfG = R.at3(-R.ix + bd + 0.33, -0.06 + 0.25, 0.5); // turned a little toward the room, so he reads from the door
  const J = rig(world, folkAtlas, elfG, { name: 'wsElf', t0: house.t0 + 3.0, s: 0.86, parts: elfParts, cardOpts: { ...NOPRINT } });
  J.S.scale.x = -1; // mirrored to face -x, toward the bench (his near side still toward the room)
  J.S.traverse(m => { if (m.isMesh) { m.userData.castWhenBuilt = false; m.castShadow = false; m.userData.interior = true; } });
  R.block(-R.ix + bd + 0.1, -0.1, -R.ix + bd + 0.55, 0.4);

  // two toy shelves flanking the right-hand window
  for (const u of [-0.82, 0.82]) {
    const SH = R.onWall('right', u, 0);
    const sw = 0.66, shh = 1.62, sd = 0.3;
    const sideArt = (p, x0, y0, w, h) => base(p, x0, y0, w, h, '#b07a4c', 0.12);
    const backP = R.card({ outline: rect(-sw / 2, 0, sw / 2, shh), t: 0.012, paint: p => { base(p, -sw / 2, 0, sw, shh, '#d9b98f', 0.08); p.tex(g => { g.strokeStyle = 'rgba(120,80,40,0.2)'; g.lineWidth = 0.006; for (let x = -sw / 2; x < sw / 2; x += 0.09) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, shh); g.stroke(); } }); shadeG(p, -sw / 2, 0, sw, shh, 0.3); }, paintB: '#a07040' });
    backP.position.z = 0.012; SH.add(backP);
    for (const sx of [-1, 1]) { const sdm = R.card({ outline: [[0, 0], [sd, 0], [sd, shh - 0.08], [sd * 0.6, shh], [0, shh]], t: 0.02, paint: p => sideArt(p, -0.1, -0.1, 1, 2), paintB: '#a07040' }); sdm.rotation.y = -HP; sdm.position.set(sx * sw / 2, 0, 0.0); SH.add(sdm); }
    const levels = [0.08, 0.5, 0.92, 1.34];
    const rr = rng(u > 0 ? 7 : 8);
    levels.forEach((ly, li) => {
      const b = R.card({ outline: rect(-sw / 2 + 0.01, 0, sw / 2 - 0.01, sd - 0.01), t: 0.022, paint: p => planks(p, -1, -1, 2, 2, '#c08c5c', { n: 2, seed: 99 + li }), paintB: '#a07040' });
      b.rotation.x = -HP; b.position.set(0, ly, 0.0); b.rotation.x = -HP; b.position.z = 0.0;
      // shelf card lies from z = 0 to sd: rotate about x puts its y along -z, so mirror it round
      b.rotation.set(HP, Math.PI, 0); b.position.set(0, ly, 0); SH.add(b);
      if (li === 3) return;
      // two or three toys per shelf
      const picks = [0, 1, 2, 3, 4, 5].sort(() => rr() - 0.5).slice(0, 3);
      picks.forEach((k, j) => {
        R.standee(SH, { ...scaled(SHELF_TOYS[k], 1.15), x: -sw / 2 + 0.14 + j * 0.2, y: ly + 0.022, z: sd * 0.45, yaw: (rr() - 0.5) * 0.3 });
      });
    });
    R.blockWall('right', u - sw / 2, u + sw / 2, sd + 0.25);
  }

  // a tree in the back-left corner, presents under it
  roomTree(R, R.root, { x: -R.ix + 0.42, z: -R.iz + 0.42, h: 1.45 });
  giftPile(R, R.root, [[-R.ix + 0.78, -R.iz + 0.3, 0.2, C.red, C.gold, 0.3], [-R.ix + 0.72, -R.iz + 0.62, 0.16, C.blue, C.cream, -0.2], [-R.ix + 0.35, -R.iz + 0.85, 0.18, C.gold, C.redD, 0.5]]);
  R.block(-R.ix, -R.iz, -R.ix + 0.95, -R.iz + 1.0);

  // a braided rug, a toy train going round its track on it
  const rug = R.card({ outline: ellipsePts(0, 0, 0.95, 0.62, 64), t: 0.006, paint: p => {
    for (let i = 0; i < 9; i++) { const k = 1 - i / 9; p.ellipse(0, 0, 0.95 * k, 0.62 * k, [C.red, C.cream, C.sageD, C.cream][i % 4]); }
    p.tex(g => { g.strokeStyle = 'rgba(60,30,20,0.25)'; g.lineWidth = 0.006; for (let i = 0; i < 18; i++) { const k = 1 - i / 18; g.beginPath(); g.ellipse(0, 0, 0.95 * k, 0.62 * k, 0, 0, 7); g.stroke(); } });
    // the track: two rails and sleepers
    p.tex(g => { g.strokeStyle = C.woodD; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; g.lineWidth = 0.02; g.beginPath(); g.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.33); g.lineTo(Math.cos(a) * 0.62, Math.sin(a) * 0.43); g.stroke(); } g.strokeStyle = '#7d8590'; g.lineWidth = 0.012; for (const k of [0.53, 0.59]) { g.beginPath(); g.ellipse(0, 0, k, k * 0.69, 0, 0, 7); g.stroke(); } });
    p.grain(-1, -0.7, 2, 1.4, 0.12);
  }, paintB: C.redD });
  rug.rotation.x = -HP; rug.position.set(0.25, 0.012, 0.15); R.root.add(rug);
  const train = new THREE.Group(); train.position.set(0.25, 0.018, 0.15); R.root.add(train);
  const cars = [];
  const engine = new THREE.Group(); train.add(engine);
  R.box(engine, { w: 0.2, h: 0.09, d: 0.1, y: 0.03, front: C.red, side: (p, x0, y0, w, h) => { base(p, x0, y0, w, h, C.red, 0.1); p.circle(x0 + w * 0.25, y0 + 0.0, 0.03, '#2f2a28'); p.circle(x0 + w * 0.72, y0 + 0.0, 0.03, '#2f2a28'); p.rect(x0, y0 + h - 0.02, w, 0.02, C.goldL, { ink: false }); }, top: C.redD });
  R.box(engine, { w: 0.08, h: 0.08, d: 0.1, x: -0.06, y: 0.12, front: C.navy, top: C.ink });
  R.box(engine, { w: 0.03, h: 0.07, d: 0.03, x: 0.06, y: 0.12, front: '#2f2a28', top: '#2f2a28' });
  cars.push(engine);
  for (let i = 0; i < 2; i++) {
    const car = new THREE.Group(); train.add(car);
    R.box(car, { w: 0.17, h: 0.07, d: 0.1, y: 0.03, front: i ? C.blue : C.sageD, side: (p, x0, y0, w, h) => { base(p, x0, y0, w, h, i ? C.blue : C.sageD, 0.1); p.circle(x0 + w * 0.25, y0, 0.026, '#2f2a28'); p.circle(x0 + w * 0.75, y0, 0.026, '#2f2a28'); }, top: shade(i ? C.blue : C.sageD, -0.2) });
    R.box(car, { w: 0.08, h: 0.06, d: 0.07, x: (i ? 0.02 : -0.02), y: 0.1, front: (p, x0, y0, w, h) => { base(p, x0, y0, w, h, i ? C.gold : C.red, 0.1); p.rect(-0.008, y0, 0.016, h, C.cream, { ink: false }); }, top: (p, x0, y0, w, h) => { base(p, x0, y0, w, h, i ? C.gold : C.red, 0.1); p.rect(-0.008, y0, 0.016, h, C.cream, { ink: false }); } });
    cars.push(car);
  }
  R.block(0.25 - 0.62, 0.15 - 0.44, 0.25 + 0.62, 0.15 + 0.44);

  // a star lantern hanging from the ridge, and bunting strung across the room
  const lamp = house.lights[0].light; lamp.position.set(0.1, 1.55, 0.05);
  const SL = new THREE.Group(); SL.position.set(0.1, 1.55, 0.05); R.root.add(SL);
  const starOl = starPts(0, 0, 0.17, 0.08, 6);
  for (let i = 0; i < 2; i++) {
    const s = R.card({ outline: starOl, t: 0.008, paint: p => { p.poly(starOl, '#ffe9b8'); p.poly(starPts(0, 0, 0.1, 0.05, 6), '#fff6dc'); p.glow(g => { g.fillStyle = '#fff'; g.beginPath(); starOl.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.fill(); }); }, glowT: 18.9 });
    s.rotation.y = i * HP; SL.add(s);
  }
  const ridgeY = R.h + house.dims.gH - 0.12;
  const cord = R.card({ outline: rect(-0.004, 0.15, 0.004, ridgeY - 1.55), t: 0.004, paint: p => p.rect(-1, -1, 2, 9, '#5a4a3a') });
  SL.add(cord);
  const flags = [C.red, C.cream, C.sageD, C.gold];
  for (const zz of [-0.55, 0.45]) {
    const x0 = -R.ix + 0.02, x1 = R.ix - 0.02, yTop = R.h - 0.12, sag = 0.22, n = 15;
    const line = []; for (let i = 0; i <= 30; i++) { const u = i / 30; line.push([lerp(x0, x1, u), yTop - sag * Math.sin(u * Math.PI)]); }
    const str = R.card({ outline: [...line.map(([x, y]) => [x, y + 0.004]), ...line.slice().reverse().map(([x, y]) => [x, y - 0.004])], t: 0.003, paint: p => p.rect(-9, -9, 18, 18, '#8a7a66') });
    str.position.z = zz; R.root.add(str);
    for (let i = 1; i < n; i++) {
      const u = i / n, fx = lerp(x0, x1, u), fy = yTop - sag * Math.sin(u * Math.PI);
      const f = R.card({ outline: [[-0.06, 0], [0.06, 0], [0, -0.13]], t: 0.005, paint: p => { p.rect(-1, -1, 2, 2, flags[i % 4]); p.grain(-0.1, -0.2, 0.2, 0.3, 0.1); }, key: 'flag' + (i % 4) });
      f.position.set(fx, fy, zz); f.rotation.z = Math.atan2(-sag * Math.PI * Math.cos(u * Math.PI), x1 - x0) * 0.8; R.root.add(f);
    }
  }
  // a "Nice List" scroll pinned by the door, a clock on the back wall
  const NL = R.onWall('front', -0.85, 0, 0.95);
  const scroll = R.card({ outline: rect(-0.17, -0.32, 0.17, 0.32), t: 0.006, paint: p => {
    base(p, -0.18, -0.32, 0.36, 0.64, '#f6ecd6', 0.1);
    p.rect(-0.18, 0.28, 0.36, 0.05, '#e4d2b0'); p.rect(-0.18, -0.33, 0.36, 0.05, '#e4d2b0');
    p.text('Nice List', 0, 0.2, 0.065, C.red, { weight: 400 });
    for (let i = 0; i < 9; i++) { const y = 0.1 - i * 0.045; p.line([[-0.13, y], [0.07 - (i % 3) * 0.04, y]], '#6b5a4a', 0.008); p.path(g => { g.moveTo(0.09, y); g.lineTo(0.105, y - 0.012); g.lineTo(0.13, y + 0.015); }, 'rgba(0,0,0,0)', { stroke: C.sageD, lw: 0.008 }); }
  } });
  NL.add(scroll);
  const CK = R.onWall('back', 0.55, 0, 1.8);
  const clock = R.card({ outline: circlePts(0, 0, 0.13, 32), t: 0.012, paint: p => { p.circle(0, 0, 0.13, C.woodD); p.circle(0, 0, 0.105, C.icing); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.circle(Math.sin(a) * 0.085, Math.cos(a) * 0.085, 0.007, C.ink); } p.line([[0, 0], [0.0, 0.07]], C.ink, 0.008); p.line([[0, 0], [0.05, -0.02]], C.ink, 0.008); p.circle(0, 0, 0.01, C.red); } });
  CK.add(clock);

  // life: the fire flickers and lights the room, the elf hammers, the train goes round
  const trainR = [0.56, 0.386];
  R.tick = (A, T, on) => {
    fireLight.intensity = on ? (2.6 + 0.6 * Math.sin(A * 9.1) * Math.sin(A * 5.3) + 0.3 * Math.sin(A * 17.0)) : 0;
    F.layers.forEach((L, i) => { L.scale.set(1 + 0.05 * Math.sin(A * (6 + i * 3) + i), 1 + 0.12 * Math.sin(A * (7.3 + i * 2.1) + i * 2) * Math.sin(A * 3.1 + i), 1); L.rotation.z = 0.04 * Math.sin(A * (5 + i) + i); });
    if (!on) return;
    const hit = Math.max(0, Math.sin(A * 4.2));
    J.armN.rotation.z = 0.9 + 1.0 * Math.pow(hit, 0.6);
    J.armF.rotation.z = 0.5;
    J.head.rotation.z = -0.12 + 0.03 * hit;
    J.body.rotation.z = -0.04 * hit;
    const speed = 0.55;
    cars.forEach((c, i) => {
      const a = A * speed - i * 0.42;
      const x = Math.cos(a) * trainR[0], z = Math.sin(a) * trainR[1];
      const tx = -Math.sin(a) * trainR[0], tz = Math.cos(a) * trainR[1];
      c.position.set(x, 0, z); c.rotation.y = Math.atan2(-tz, tx);
      c.position.y = 0.004 * Math.abs(Math.sin(A * 14 + i));
    });
  };
}

// ---------- the other rooms: a hearth under the chimney, a rug, a table, a little tree, their own trade ----------
function furnishRoom(R, world, fireAt, house, name) {
  const s = house.spec, ch = s.chimney;
  // the hearth goes on the wall under the chimney's roof panel, at the chimney's place along it
  const side = ch.side, u = ch.x;
  const W = house.walls[side];
  const fw = 0.8, fh = 0.78, fd = 0.3, ow = 0.4, oh = 0.38;
  const FP = R.onWall(side, u, 0);
  const arch = []; for (let i = 0; i <= 10; i++) { const a = Math.PI - (i / 10) * Math.PI; arch.push([Math.cos(a) * ow / 2, oh - ow / 2 + Math.sin(a) * ow / 2 * 0.7]); }
  const stoneC = name === 'cabin' ? '#a9998a' : name === 'bakery' ? '#c98a6e' : '#b5aa9c';
  const sur = R.card({ outline: [[-fw / 2, 0], [-ow / 2, 0], ...arch, [ow / 2, 0], [fw / 2, 0], [fw / 2, fh], [-fw / 2, fh]], t: 0.025, paint: p => { bricks(p, -fw / 2, 0, fw, fh, stoneC, { rows: 7, cols: 4, mortar: '#e2d6c6', seed: 101 }); }, paintB: '#7a6d60' });
  sur.position.z = fd; FP.add(sur);
  const bk = R.card({ outline: rect(-ow / 2 - 0.02, 0, ow / 2 + 0.02, oh + 0.02), t: 0.02, paint: p => { bricks(p, -0.3, 0, 0.6, 0.5, '#4a3a33', { rows: 4, cols: 3, mortar: '#2c2420', seed: 102 }); wash(p, -0.3, 0, 0.6, 0.5, 'rgba(10,5,5,0.7)', 'rgba(60,30,10,0.2)'); } });
  bk.position.z = 0.03; FP.add(bk);
  for (const sx of [-1, 1]) { const sd = R.card({ outline: rect(0, 0, fd, oh), t: 0.015, paint: p => base(p, -1, -1, 3, 3, '#3a2e28', 0.2) }); sd.rotation.y = -HP; sd.position.set(sx * (ow / 2 + 0.01), 0, 0.03); FP.add(sd); }
  R.box(FP, { w: fw + 0.16, h: 0.06, d: fd + 0.1, y: fh, z: fd / 2 + 0.03, front: C.woodD, top: (p, x0, y0, w, h) => planks(p, x0, y0, w, h, C.wood, { n: 2, seed: 103 }) });
  const F = fire(R, fireAt, FP, { w: 0.3, h: 0.26, z: 0.08 });
  R.blockWall(side, u - fw / 2 - 0.05, u + fw / 2 + 0.05, fd + 0.25);
  // a rug and a table with two stools in the middle
  const rugC = { cabin: [C.red, C.cream], toyshop: [C.sageD, C.cream], bakery: [C.pink, C.icing], cocoa: [C.blueD, C.cream] }[name];
  const rug = R.card({ outline: rect(-0.6, -0.42, 0.6, 0.42), t: 0.006, paint: p => { p.rect(-0.6, -0.42, 1.2, 0.84, rugC[0]); p.rect(-0.52, -0.34, 1.04, 0.68, rugC[1]); p.rect(-0.44, -0.26, 0.88, 0.52, rugC[0]); p.tex(g => { g.fillStyle = rugC[1]; for (let i = 0; i < 7; i++) { g.beginPath(); starPts(-0.3 + i * 0.1, 0, 0.035, 0.015).forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.fill(); } }); p.grain(-0.6, -0.42, 1.2, 0.84, 0.14); } });
  rug.rotation.x = -HP; rug.position.set(0, 0.012, 0); R.root.add(rug);
  const tbl = R.at3(0.05, -0.05, 0.1);
  R.box(tbl, { w: 0.6, h: 0.04, d: 0.42, y: 0.4, front: C.woodD, top: (p, x0, y0, w, h) => { planks(p, x0, y0, w, h, C.wood, { n: 3, seed: 104 }); p.rect(x0 + w * 0.15, y0 + h * 0.2, w * 0.7, h * 0.6, name === 'cocoa' ? C.blueL : C.redL, { ink: false }); } });
  for (const [lx, lz] of [[-0.25, -0.17], [0.25, -0.17], [-0.25, 0.17], [0.25, 0.17]]) R.box(tbl, { w: 0.04, h: 0.4, d: 0.04, x: lx, z: lz, front: C.woodD });
  for (const sx of [-0.45, 0.45]) { const st = R.at3(sx, 0, 0, tbl); R.box(st, { w: 0.2, h: 0.03, d: 0.2, y: 0.24, front: C.woodD, top: C.redD }); for (const [lx, lz] of [[-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]]) R.box(st, { w: 0.03, h: 0.24, d: 0.03, x: lx, z: lz, front: C.woodD }); }
  R.block(-0.6, -0.35, 0.7, 0.3);
  // on the table: a candle and something of the house's trade
  const candle = R.card({ outline: [[-0.02, 0], [0.02, 0], [0.02, 0.12], [0, 0.17], [-0.02, 0.12]], t: 0.008, paint: p => { p.rect(-0.02, 0, 0.04, 0.12, C.icing); p.path(g => { g.moveTo(-0.01, 0.12); g.quadraticCurveTo(0, 0.19, 0.01, 0.12); g.closePath(); }, '#ffd27a'); p.glow(g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0.14, 0.012, 0.03, 0, 0, 7); g.fill(); }); }, glowT: 19 });
  candle.position.set(0.15, 0.44, 0); tbl.add(candle);
  const trade = { cabin: 2, toyshop: 6, bakery: 0, cocoa: 4 }[name];
  if (name === 'bakery') {
    const cake = R.card({ outline: [[-0.1, 0], [0.1, 0], [0.1, 0.1], [0.06, 0.12], [0, 0.16], [-0.06, 0.12], [-0.1, 0.1]], t: 0.01, paint: p => { p.rect(-0.1, 0, 0.2, 0.1, C.pink); p.rect(-0.1, 0.05, 0.2, 0.012, C.icing); p.path(g => { g.moveTo(-0.1, 0.1); g.quadraticCurveTo(0, 0.14, 0.1, 0.1); g.lineTo(0.1, 0.09); g.lineTo(-0.1, 0.09); g.closePath(); }, C.icing); p.circle(0, 0.13, 0.022, C.red); } });
    cake.position.set(-0.1, 0.44, 0); tbl.add(cake);
  } else if (name === 'cocoa') {
    for (const mx of [-0.15, -0.02]) { const mug = R.card({ outline: [[-0.04, 0], [0.04, 0], [0.04, 0.09], [0.07, 0.08], [0.07, 0.03], [0.04, 0.02], [0.04, 0.09], [-0.04, 0.09]], t: 0.012, paint: p => { p.rect(-0.04, 0, 0.08, 0.09, C.red); p.rect(-0.04, 0.075, 0.08, 0.015, C.icing); p.path(g => { g.arc(0.045, 0.055, 0.025, -1.3, 1.3); }, 'rgba(0,0,0,0)', { stroke: C.red, lw: 0.012 }); } }); mug.position.set(mx, 0.44, 0.02); tbl.add(mug); }
  } else {
    R.standee(tbl, { ...scaled(SHELF_TOYS[trade], 1.1), x: -0.1, y: 0.44, z: 0.02, brace: false });
  }
  // a small tree in the corner opposite the hearth, with presents
  const cx = R.ix - 0.38, cz = -R.iz + 0.38;
  roomTree(R, R.root, { x: cx, z: cz, h: 1.15, glowT: 19.6 });
  giftPile(R, R.root, [[cx - 0.32, cz + 0.12, 0.16, C.red, C.gold, 0.4], [cx - 0.05, cz + 0.36, 0.14, C.sageD, C.cream, -0.3]]);
  R.block(cx - 0.45, cz - 0.4, cx + 0.4, cz + 0.45);
  // the trade itself: shelves of goods along a wall without windows next to the hearth? keep the walls clear;
  // a counter for the shops by the side wall opposite the hearth
  R.tick = (A, T, on) => { F.layers.forEach((L, i) => { L.scale.set(1 + 0.05 * Math.sin(A * (6 + i * 3) + i + u), 1 + 0.12 * Math.sin(A * (7.3 + i * 2.1) + i * 2) * Math.sin(A * 3.1 + i), 1); }); };
}
