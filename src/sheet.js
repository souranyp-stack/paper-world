// The sheet: one ivory cardstock sheet on the table, its printed template (ink + reveal-time maps),
// its colour print (the ground: snow, cobbles, river bed, ice), and the bake that ties every flat card
// to the spot it occupies on the sheet.
import * as THREE from 'three';
import { SHEET, U, paperMat, Painter, TEXQ } from './paper.js';
import { springResp } from './fold.js';
import { clamp, lerp, smooth, rng, noise2, bounds } from './util.js';

const { W, D } = SHEET;
export const INK_W = 3072 * TEXQ, INK_H = Math.round(INK_W * D / W);
const REV0 = 2.9, REVSPAN = 4.0;
const INK_K = 1.55 * TEXQ; // plotted line weight (in pixels, so it scales with the print resolution) (the template has to read clearly from the overhead camera)
U.uRev.value.set(REV0, REVSPAN);
const sx = INK_W / W, sz = INK_H / D;
export const toPx = (x, z) => [(x + W / 2) * sx, (z + D / 2) * sz];
const tByte = t => Math.round(clamp((t - REV0) / REVSPAN) * 254);

function canvas(w, h, bg) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); return [c, g]; }

// ---------- template drawing ----------
// Four ink layers (R: outlines, G: details, B: fold guides, A: cut lines), each with a reveal-time map.
export class Blueprint {
  constructor() {
    [this.inkC, this.ink] = canvas(INK_W, INK_H, '#000');
    [this.cutC, this.cut] = canvas(INK_W, INK_H, '#000');
    [this.revC, this.rev] = canvas(INK_W, INK_H, '#fff');
    [this.rev2C, this.rev2] = canvas(INK_W, INK_H, '#fff');
    for (const g of [this.ink, this.cut]) { g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round'; }
    for (const g of [this.rev, this.rev2]) { g.globalCompositeOperation = 'darken'; g.lineCap = 'round'; g.lineJoin = 'round'; }
  }
  // world (x, z) polyline as a plotted stroke: drawn progressively from t0 to t1
  stroke(pts, { ch = 'r', t0 = 3.2, t1 = 4.0, w = 1.4, closed = false, dash = null } = {}) {
    const P = pts.map(([x, z]) => toPx(x, z));
    if (closed) P.push(P[0]);
    const inkG = ch === 'a' ? this.cut : this.ink, revG = ch === 'a' ? this.rev2 : this.rev;
    const col = { r: '#ff0000', g: '#00ff00', b: '#0000ff', a: '#ff0000' }[ch];
    inkG.strokeStyle = col; inkG.lineWidth = w * INK_K;
    if (dash) inkG.setLineDash(dash.map(v => v * INK_K));
    inkG.beginPath(); P.forEach((p, i) => (i ? inkG.lineTo(...p) : inkG.moveTo(...p))); inkG.stroke();
    inkG.setLineDash([]);
    // reveal: walk the polyline, stamping its time into the channel (wider than the ink line)
    let L = 0; const seg = [];
    for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(l); L += l; }
    revG.lineWidth = w * INK_K + 5 * TEXQ;
    let acc = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = seg[i - 1];
      const n = Math.max(1, Math.ceil(l / (6 * TEXQ)));
      for (let s = 0; s < n; s++) {
        const u0 = (acc + (l * s) / n) / (L || 1), u1 = (acc + (l * (s + 1)) / n) / (L || 1);
        const v = tByte(lerp(t0, t1, (u0 + u1) / 2));
        revG.strokeStyle = ch === 'r' || ch === 'a' ? `rgb(${v},255,255)` : ch === 'g' ? `rgb(255,${v},255)` : `rgb(255,255,${v})`;
        revG.beginPath();
        revG.moveTo(a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n);
        revG.lineTo(a[0] + ((b[0] - a[0]) * (s + 1)) / n, a[1] + ((b[1] - a[1]) * (s + 1)) / n);
        revG.stroke();
      }
      acc += l;
    }
  }
  // a region whose detail lines appear in a sweep (like a print head passing over it)
  sweep(polyWorld, t0, t1, dir = [0, 1]) {
    const P = polyWorld.map(([x, z]) => toPx(x, z));
    const b = bounds(P);
    const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], half = Math.hypot(b.w, b.h) / 2;
    const dl = Math.hypot(dir[0], dir[1]) || 1, dx = dir[0] / dl, dz = dir[1] / dl;
    const gr = this.rev.createLinearGradient(c[0] - dx * half, c[1] - dz * half, c[0] + dx * half, c[1] + dz * half);
    gr.addColorStop(0, `rgb(255,${tByte(t0)},255)`); gr.addColorStop(1, `rgb(255,${tByte(t1)},255)`);
    this.rev.fillStyle = gr; this.rev.lineWidth = 6 * TEXQ; this.rev.strokeStyle = gr;
    this.rev.beginPath(); P.forEach((p, i) => (i ? this.rev.lineTo(...p) : this.rev.moveTo(...p))); this.rev.closePath(); this.rev.fill(); this.rev.stroke();
  }
  // an upper card covers whatever was printed under it
  cover(polyWorld) {
    const P = polyWorld.map(([x, z]) => toPx(x, z));
    const fill = (g, color) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = color; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); g.restore(); };
    fill(this.ink, '#000'); fill(this.cut, '#000'); fill(this.rev, '#fff'); fill(this.rev2, '#fff');
  }
  // run a card painter in ink mode, mapped onto the sheet with a 2D affine (card units → world xz)
  paintCard(paint, aff, clipPoly) {
    const g = this.ink;
    g.save();
    g.setTransform(aff[0] * sx, aff[1] * sz, aff[2] * sx, aff[3] * sz, (aff[4] + W / 2) * sx, (aff[5] + D / 2) * sz);
    if (clipPoly) { g.beginPath(); clipPoly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip(); }
    const unitPx = Math.hypot(aff[0] * sx, aff[1] * sz);
    const p = new Painter(new InkProxy(g), 'ink', unitPx);
    paint(p);
    g.restore();
  }
  // world-space painter (for ground features), in ink mode
  worldPainter() {
    const g = this.ink; g.setTransform(sx, 0, 0, sz, (W / 2) * sx, (D / 2) * sz);
    return new Painter(new InkProxy(g), 'ink', sx);
  }
  textures() {
    const a = this.ink.getImageData(0, 0, INK_W, INK_H).data, b = this.cut.getImageData(0, 0, INK_W, INK_H).data;
    const ra = this.rev.getImageData(0, 0, INK_W, INK_H).data, rb = this.rev2.getImageData(0, 0, INK_W, INK_H).data;
    const ink = new Uint8Array(INK_W * INK_H * 4), rev = new Uint8Array(INK_W * INK_H * 4);
    for (let i = 0; i < INK_W * INK_H; i++) {
      const k = i * 4;
      ink[k] = a[k]; ink[k + 1] = a[k + 1]; ink[k + 2] = a[k + 2]; ink[k + 3] = b[k];
      rev[k] = ra[k]; rev[k + 1] = ra[k + 1]; rev[k + 2] = ra[k + 2]; rev[k + 3] = rb[k];
    }
    const mk = (data, filter) => {
      const t = new THREE.DataTexture(data, INK_W, INK_H, THREE.RGBAFormat);
      t.flipY = false; t.magFilter = filter; t.minFilter = filter === THREE.NearestFilter ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = filter !== THREE.NearestFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
    };
    // reveal times must not be blended across stroke edges: sample them with nearest filtering
    U.uSheetInk.value = mk(ink, THREE.LinearFilter);
    U.uSheetRev.value = mk(rev, THREE.NearestFilter);
    // free the canvases
    for (const c of [this.inkC, this.cutC, this.revC, this.rev2C]) { c.width = c.height = 1; }
  }
}

// Painter wants a 2D context; in ink mode every stroke must add into the green (detail) channel.
class InkProxy {
  constructor(g) { this.g = g; }
  set lineWidth(v) { this.g.lineWidth = v; } get lineWidth() { return this.g.lineWidth; }
  set strokeStyle(v) { this.g.strokeStyle = '#00ff00'; }
  set fillStyle(v) {}
  set lineCap(v) { this.g.lineCap = v; } set lineJoin(v) { this.g.lineJoin = v; }
  set globalAlpha(v) {} set font(v) { this.g.font = v; } set textAlign(v) { this.g.textAlign = v; } set textBaseline(v) { this.g.textBaseline = v; }
  set globalCompositeOperation(v) {}
  setLineDash(d) { this.g.setLineDash(d); }
  beginPath() { this.g.beginPath(); } closePath() { this.g.closePath(); }
  moveTo(...a) { this.g.moveTo(...a); } lineTo(...a) { this.g.lineTo(...a); }
  arc(...a) { this.g.arc(...a); } ellipse(...a) { this.g.ellipse(...a); } rect(...a) { this.g.rect(...a); }
  roundRect(...a) { this.g.roundRect(...a); } quadraticCurveTo(...a) { this.g.quadraticCurveTo(...a); } bezierCurveTo(...a) { this.g.bezierCurveTo(...a); }
  stroke() { this.g.stroke(); } fill() {} clip() { this.g.clip(); }
  save() { this.g.save(); } restore() { this.g.restore(); }
  translate(...a) { this.g.translate(...a); } scale(...a) { this.g.scale(...a); } rotate(...a) { this.g.rotate(...a); }
  strokeText(...a) { this.g.strokeText(...a); } fillText() {}
  fillRect() {} createPattern() { return null; } createLinearGradient() { return { addColorStop() {} }; } createRadialGradient() { return { addColorStop() {} }; }
}

// ---------- the sheet mesh ----------
export function makeSheet(groundTex) {
  const NX = 120, NZ = 85, TH = 0.06;
  const P = [], N = [], UV = [], F = [], idx = [];
  const push = (x, y, z, nx, ny, nz, f) => { P.push(x, y, z); N.push(nx, ny, nz); UV.push(x / W + 0.5, z / D + 0.5); F.push(f); };
  // top
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) push(-W / 2 + (W * i) / NX, 0, -D / 2 + (D * j) / NZ, 0, 1, 0, 1);
  const row = NX + 1;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, c, b, b, c, d); }
  const topCount = P.length / 3;
  // bottom (coarse is fine but keep same grid so it follows the curl)
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) push(-W / 2 + (W * i) / NX, -TH, -D / 2 + (D * j) / NZ, 0, -1, 0, 0);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = topCount + j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, c, b, d, c); }
  // edges: four strips joining top and bottom rims
  const rim = [];
  for (let i = 0; i <= NX; i++) rim.push([i, 0, 0, -1]);
  for (let j = 0; j <= NZ; j++) rim.push([NX, j, 1, 0]);
  for (let i = NX; i >= 0; i--) rim.push([i, NZ, 0, 1]);
  for (let j = NZ; j >= 0; j--) rim.push([0, j, -1, 0]);
  const edgeMap = [];
  for (const [i, j, nx, nz] of rim) {
    const x = -W / 2 + (W * i) / NX, z = -D / 2 + (D * j) / NZ;
    const base = P.length / 3;
    push(x, 0, z, nx, 0, nz, 2); push(x, -TH, z, nx, 0, nz, 2);
    edgeMap.push([base, j * row + i]);
  }
  for (let k = 0; k < rim.length - 1; k++) {
    const a = edgeMap[k][0], b = edgeMap[k + 1][0];
    if (rim[k][2] !== rim[k + 1][2] || rim[k][3] !== rim[k + 1][3]) continue;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(UV.slice(), 2));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(F, 1));
  g.setAttribute('aWash', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(5), 1));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(1e4), 1));
  g.setIndex(idx);
  const mat = paperMat({ map: groundTex, sheet: true, roughness: 0.92, bump: 0.5 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; mesh.castShadow = true;
  const base = Float32Array.from(P);
  const edgePairs = edgeMap;
  const group = new THREE.Group(); group.add(mesh);
  // slide in and settle (0–2.9 s): translate + yaw, an air cushion under it, the corners curling
  const START = { x: 7.5, z: 9.5, yaw: -0.2, lift: 0.9 };
  let flatDone = false;
  group.userData.animate = (T) => {
    if (T >= 3.2) {
      if (flatDone) return;
      flatDone = true;
      group.position.set(0, 0, 0); group.rotation.y = 0;
      g.attributes.position.array.set(base); g.attributes.position.needsUpdate = true; g.computeVertexNormals();
      return;
    }
    flatDone = false;
    const s = clamp(springResp(T - 0.15, 0.42, 0.9), 0, 1.02);
    const settle = springResp(T - 1.75, 1.6, 0.35);
    group.position.set(lerp(START.x, 0, s), 0, lerp(START.z, 0, s));
    group.rotation.y = lerp(START.yaw, 0, s);
    const air = START.lift * Math.pow(1 - clamp(s), 1.4);
    const tap = 0.12 * (1 - clamp(settle, 0, 1)) * Math.sin(clamp(T - 1.75, 0, 3) * 9.0) * Math.exp(-clamp(T - 1.75, 0, 9) * 2.2);
    const pos = g.attributes.position.array;
    const curl = 0.55 * Math.pow(1 - clamp(s), 1.1) + Math.max(0, tap);
    const lead = [Math.sign(START.x), Math.sign(START.z)];
    for (let v = 0; v < topCount * 2; v++) {
      const x = base[v * 3], z = base[v * 3 + 2];
      // corners lift (stiff card bows up at the corners when it slides), leading edge a little more
      const cx = Math.abs(x) / (W / 2), cz = Math.abs(z) / (D / 2);
      const corner = Math.pow(Math.max(0, cx * cz), 3.2);
      const leadW = 1 + 0.6 * clamp((x * lead[0] / (W / 2) + z * lead[1] / (D / 2)) * 0.5 + 0.5);
      const bow = 0.08 * (cx * cx + cz * cz);
      pos[v * 3 + 1] = base[v * 3 + 1] + air + curl * (corner * 1.6 * leadW + bow * 0.5);
    }
    for (const [e, top] of edgePairs) { pos[e * 3 + 1] = pos[top * 3 + 1]; pos[(e + 1) * 3 + 1] = pos[top * 3 + 1] - TH; }
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  };
  return group;
}
