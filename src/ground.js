// The ground print: what the colour wash leaves on the sheet (snowfields, lilac cobble paths, the plaza,
// the river bed, the ice rink), and the template lines drawn for them in the blueprint.
import * as THREE from 'three';
import { SHEET, TEXQ } from './paper.js';
import { C, shade } from './print.js';
import { rng, catmull, lerp, noise2, ellipsePts, circlePts } from './util.js';
import { toPx } from './sheet.js';

const { W, D } = SHEET;
const GW = 4096, GH = Math.round(4096 * D / W);
const gx = GW / W, gz = GH / D;

export const RIVER = [[-16.5, 6.2], [-13, 6.6], [-10, 7.5], [-7.2, 8.45], [-4.2, 9.25], [-1.6, 10.0], [0.6, 11.4]];
export const RIVER_W = 1.75;
export const RINK = { x: 5.9, z: 6.6, rx: 2.3, rz: 1.25 };
export const PLAZA_R = 4.3;

// paths: centre lines (world x, z) and widths
export function pathList(L) {
  return [
    { pts: [[0, -0.4 - PLAZA_R + 0.3], [0, L.workshop.z + L.workshop.d / 2 + 0.1]], w: 1.4 }, // to the workshop door
    { pts: [[-3.2, -2.6], [-5.6, -3.2], [-8.0, -3.6], [-9.75, -4.4]], w: 1.15 },              // to the cabin
    { pts: [[3.2, -2.6], [5.8, -3.0], [8.0, -3.0], [9.6, -3.9]], w: 1.15 },                   // to the toy shop
    { pts: [[-4.0, 0.2], [-6.6, 0.8], [-8.6, 1.0], [-9.6, 0.8]], w: 1.15 },                   // to the bakery
    { pts: [[4.0, 0.6], [6.6, 1.0], [8.6, 1.2], [9.6, 1.2]], w: 1.15 },                       // to the hot chocolate shop
    { pts: [[-2.6, 3.0], [-4.4, 5.0], [-6.2, 6.8], [-6.9, 8.4], [-7.4, 9.9]], w: 1.15 },      // down to the bridge
    { pts: [[2.8, 3.0], [4.2, 4.6], [5.2, 5.4]], w: 1.05 },                                   // to the rink
  ];
}

function polyPath(g, pts) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); }
const P = (x, z) => [(x + W / 2) * gx, (z + D / 2) * gz];

// a canvas drawn in the print's own GW x GH units, backed by TEXQ times as many pixels
function printCanvas() {
  const c = document.createElement('canvas'); c.width = GW * TEXQ; c.height = GH * TEXQ;
  const g = c.getContext('2d'); g.setTransform(TEXQ, 0, 0, TEXQ, 0, 0);
  return [c, g];
}

export function paintGround(L, nature) {
  const [c, g] = printCanvas();
  const r = rng(77);
  // snowfield: warm white with soft blue drifts and sparkle
  g.fillStyle = '#f7f3ec'; g.fillRect(0, 0, GW, GH);
  for (let i = 0; i < 260; i++) {
    const x = r() * GW, y = r() * GH, rad = 40 + r() * 240;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const blue = r() < 0.6;
    gr.addColorStop(0, blue ? 'rgba(175,190,215,0.16)' : 'rgba(255,250,240,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // drift lines (printed snow pattern)
  g.strokeStyle = 'rgba(160,178,205,0.28)'; g.lineWidth = 2.2; g.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = r() * GW, y = r() * GH, len = 30 + r() * 90;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - 10 - r() * 12, x + len, y); g.stroke();
  }
  // the plaza and paths: lilac-grey cobbles with white seams
  const paths = pathList(L);
  const [pathMask, m] = printCanvas();
  m.fillStyle = '#000'; m.strokeStyle = '#000'; m.lineCap = 'round'; m.lineJoin = 'round';
  m.beginPath(); m.arc(...P(L.tree[0], L.tree[1]), PLAZA_R * gx, 0, Math.PI * 2); m.fill();
  for (const p of paths) { m.lineWidth = p.w * gx; polyPath(m, catmull(p.pts, 10).map(([x, z]) => P(x, z))); m.stroke(); }
  // cobbles inside the mask
  const [cob, cg] = printCanvas();
  cg.fillStyle = '#ece8f0'; cg.fillRect(0, 0, GW, GH);
  const step = 0.36 * gx;
  for (let y = 0; y < GH + step; y += step * 0.86) {
    const row = Math.round(y / (step * 0.86));
    for (let x = (row % 2) * step * 0.5; x < GW + step; x += step) {
      const jx = (r() - 0.5) * step * 0.18, jy = (r() - 0.5) * step * 0.18;
      const tone = r();
      cg.fillStyle = tone < 0.33 ? C.path : tone < 0.66 ? C.pathD : C.pathL;
      cg.beginPath(); cg.roundRect(x + jx - step * 0.43, y + jy - step * 0.36, step * 0.86, step * 0.72, step * 0.22); cg.fill();
      cg.fillStyle = 'rgba(255,255,255,0.18)'; cg.beginPath(); cg.roundRect(x + jx - step * 0.36, y + jy - step * 0.3, step * 0.6, step * 0.25, step * 0.12); cg.fill();
    }
  }
  cg.globalCompositeOperation = 'destination-in'; cg.drawImage(pathMask, 0, 0, GW, GH);
  g.save(); g.filter = `blur(${10 * TEXQ}px)`; g.globalAlpha = 0.16; g.drawImage(pathMask, 0, 0, GW, GH); g.restore();
  g.drawImage(cob, 0, 0, GW, GH);
  // snow lying on the path edges
  g.save(); g.strokeStyle = 'rgba(250,248,244,0.95)'; g.lineCap = 'round';
  for (const p of paths) {
    const pts = catmull(p.pts, 10);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const nx = -(z1 - z0), nz = x1 - x0, l = Math.hypot(nx, nz) || 1;
      for (const s of [-1, 1]) {
        const o = (p.w / 2) * s;
        g.lineWidth = (0.12 + r() * 0.12) * gx;
        g.beginPath(); g.moveTo(...P(x0 + (nx / l) * o, z0 + (nz / l) * o)); g.lineTo(...P(x1 + (nx / l) * o, z1 + (nz / l) * o)); g.stroke();
      }
    }
  }
  g.restore();
  // river bed (dusty blue; paper water cards sit on it)
  const rv = catmull(RIVER, 12);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#d6dde6'; g.lineWidth = (RIVER_W + 0.5) * gx; polyPath(g, rv.map(([x, z]) => P(x, z))); g.stroke();
  g.strokeStyle = '#7393b2'; g.lineWidth = RIVER_W * gx; polyPath(g, rv.map(([x, z]) => P(x, z))); g.stroke();
  g.strokeStyle = 'rgba(150,180,210,0.5)'; g.lineWidth = 3; g.setLineDash([22, 30]);
  for (const o of [-0.35, 0, 0.35]) { polyPath(g, rv.map(([x, z], i) => { const q = rv[Math.min(i + 1, rv.length - 1)], pp = rv[Math.max(i - 1, 0)]; const nx = -(q[1] - pp[1]), nz = q[0] - pp[0], l = Math.hypot(nx, nz) || 1; return P(x + (nx / l) * o, z + (nz / l) * o); })); g.stroke(); }
  g.restore();
  // ice rink
  g.save();
  g.fillStyle = '#c9d9e4'; g.beginPath(); g.ellipse(...P(RINK.x, RINK.z), RINK.rx * gx, RINK.rz * gz, 0, 0, Math.PI * 2); g.fill();
  const ig = g.createRadialGradient(...P(RINK.x - 0.6, RINK.z - 0.3), 0, ...P(RINK.x, RINK.z), RINK.rx * gx);
  ig.addColorStop(0, 'rgba(255,255,255,0.75)'); ig.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = ig; g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.6;
  for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, rr = r() * 0.8; const cx = RINK.x + Math.cos(a) * RINK.rx * rr, cz = RINK.z + Math.sin(a) * RINK.rz * rr; g.beginPath(); g.ellipse(...P(cx, cz), (0.3 + r() * 0.8) * gx, (0.15 + r() * 0.4) * gz, r() * 3, 0, 1 + r() * 2); g.stroke(); }
  g.restore();
  // fine printed grain over everything
  const id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
  // sparkle
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 2600; i++) { g.beginPath(); g.arc(r() * GW, r() * GH, 0.6 + r() * 1.3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  return t;
}

// blueprint lines for the ground: path edges, river banks, the rink, footprints, title block, marks
export function groundInk(bp, L, nature, world) {
  const r = rng(9);
  const paths = pathList(L);
  // plaza ring
  bp.stroke(circlePts(L.tree[0], L.tree[1], PLAZA_R, 96), { ch: 'r', t0: 3.0, t1: 3.9, closed: true, w: 3.0 });
  bp.stroke(circlePts(L.tree[0], L.tree[1], PLAZA_R - 0.25, 96), { ch: 'g', t0: 3.1, t1: 4.0, closed: true, w: 2.2, dash: [16, 12] });
  paths.forEach((p, i) => {
    const pts = catmull(p.pts, 10);
    for (const s of [-1, 1]) {
      const edge = pts.map(([x, z], k) => { const q = pts[Math.min(k + 1, pts.length - 1)], pp = pts[Math.max(k - 1, 0)]; const nx = -(q[1] - pp[1]), nz = q[0] - pp[0], l = Math.hypot(nx, nz) || 1; return [x + (nx / l) * (p.w / 2) * s, z + (nz / l) * (p.w / 2) * s]; });
      bp.stroke(edge, { ch: 'r', t0: 3.2 + i * 0.08, t1: 3.9 + i * 0.08, w: 2.8 });
    }
  });
  // river banks
  const rv = catmull(RIVER, 12);
  for (const s of [-1, 1]) {
    const edge = rv.map(([x, z], k) => { const q = rv[Math.min(k + 1, rv.length - 1)], pp = rv[Math.max(k - 1, 0)]; const nx = -(q[1] - pp[1]), nz = q[0] - pp[0], l = Math.hypot(nx, nz) || 1; return [x + (nx / l) * (RIVER_W / 2) * s, z + (nz / l) * (RIVER_W / 2) * s]; });
    bp.stroke(edge, { ch: 'r', t0: 3.35, t1: 4.4, w: 3.2 });
  }
  // flow arrows in the river
  for (let i = 1; i < rv.length - 6; i += 7) {
    const [x, z] = rv[i], [x2, z2] = rv[i + 2];
    bp.stroke([[x, z], [x2, z2]], { ch: 'g', t0: 3.9 + i * 0.01, t1: 4.1 + i * 0.01, w: 2.2 });
  }
  // rink
  bp.stroke(ellipsePts(RINK.x, RINK.z, RINK.rx, RINK.rz, 72), { ch: 'r', t0: 3.5, t1: 4.2, closed: true, w: 3.0 });
  // building footprints (dashed) are drawn by the fold guides; scatter little snowflake marks
  for (let i = 0; i < 70; i++) {
    const x = (r() - 0.5) * (W - 2), z = (r() - 0.5) * (D - 2);
    if (Math.hypot(x - L.tree[0], z - L.tree[1]) < PLAZA_R + 0.5) continue;
    const s = 0.12 + r() * 0.1, t0 = 3.6 + r() * 1.6;
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI + r() * 0.2; bp.stroke([[x - Math.cos(a) * s, z - Math.sin(a) * s], [x + Math.cos(a) * s, z + Math.sin(a) * s]], { ch: 'g', t0, t1: t0 + 0.15, w: 2.2 }); }
  }
  // sheet border, registration marks, title block
  const m = 0.55;
  bp.stroke([[-W / 2 + m, -D / 2 + m], [W / 2 - m, -D / 2 + m], [W / 2 - m, D / 2 - m], [-W / 2 + m, D / 2 - m]], { ch: 'r', t0: 2.95, t1: 3.8, closed: true, w: 2.6 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const cx = sx * (W / 2 - 0.3), cz = sz * (D / 2 - 0.3);
    bp.stroke([[cx - 0.2, cz], [cx + 0.2, cz]], { ch: 'r', t0: 2.95, t1: 3.05, w: 2.2 });
    bp.stroke([[cx, cz - 0.2], [cx, cz + 0.2]], { ch: 'r', t0: 2.95, t1: 3.05, w: 2.2 });
    bp.stroke(circlePts(cx, cz, 0.12, 24), { ch: 'r', t0: 3.0, t1: 3.1, closed: true, w: 2.2 });
  }
  // title block, lower right corner
  const tb = { x0: W / 2 - 6.9, z0: D / 2 - 2.35, x1: W / 2 - 0.85, z1: D / 2 - 0.85 };
  bp.stroke([[tb.x0, tb.z0], [tb.x1, tb.z0], [tb.x1, tb.z1], [tb.x0, tb.z1]], { ch: 'r', t0: 3.05, t1: 3.5, closed: true, w: 2.6 });
  bp.stroke([[tb.x0, tb.z0 + 0.95], [tb.x1, tb.z0 + 0.95]], { ch: 'g', t0: 3.4, t1: 3.6, w: 2.2 });
  // title text, stroked as outline lettering (pixel space)
  const gg = bp.ink;
  gg.save(); gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalCompositeOperation = 'lighter'; gg.strokeStyle = '#00ff00'; gg.textBaseline = 'middle';
  const [tx, tz] = toPx(tb.x0 + 0.3, tb.z0 + 0.5), [sx2] = toPx(W / 2 - 1, 0), k = toPx(1, 0)[0] - toPx(0, 0)[0];
  gg.font = `${Math.round(0.62 * k)}px "Instrument Serif"`; gg.lineWidth = 2.6 * TEXQ; gg.strokeText('The Christmas Paper World', tx, tz);
  const [ux, uz] = toPx(tb.x0 + 0.32, tb.z0 + 1.2);
  gg.font = `600 ${Math.round(0.2 * k)}px Inter`; gg.lineWidth = 1.8 * TEXQ; gg.strokeText('VILLAGE TEMPLATE  ·  SHEET 1 OF 1  ·  CUT, FOLD AND WATCH', ux, uz);
  gg.restore();
  bp.sweep([[tb.x0, tb.z0], [tb.x1, tb.z0], [tb.x1, tb.z1], [tb.x0, tb.z1]], 3.5, 4.4, [1, 0]);
  // a compass rose, lower left
  const cx = -W / 2 + 2.0, cz = D / 2 - 1.9;
  bp.stroke(circlePts(cx, cz, 0.7, 48), { ch: 'r', t0: 3.2, t1: 3.6, closed: true, w: 2.4 });
  bp.stroke([[cx, cz + 0.95], [cx + 0.18, cz], [cx, cz - 0.95], [cx - 0.18, cz]], { ch: 'r', t0: 3.5, t1: 3.9, closed: true, w: 2.4 });
  bp.stroke([[cx + 0.95, cz], [cx, cz + 0.18], [cx - 0.95, cz], [cx, cz - 0.18]], { ch: 'g', t0: 3.6, t1: 4.0, closed: true, w: 2.2 });
}
