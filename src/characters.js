// Characters (14–19 s): jointed paper puppets pinned with brass brads, a sleigh that assembles round
// Santa, two reindeer, elves who toss the gifts in, skaters on the rink and two birds.
// Every figure lies on the sheet where it was printed, stands up on a hinge at its feet and flips its
// folded hat (antlers, wings) up. Joints only ever turn in the card's own plane, and every part sits on
// its own layer, so limbs pass in front of or behind the body and never through it.
import * as THREE from 'three';
import { card, Atlas } from './paper.js';
import { C, shade } from './print.js';
import { rng, catmull, lerp, clamp, smooth, smoother } from './util.js';
import { giftBox } from './nature.js';
import { RINK } from './ground.js';

const HP = Math.PI / 2, LIE = HP - 0.012, TAU = Math.PI * 2;
const TH = 0.014;            // puppet card thickness
const GAP = TH + 0.004;      // layer spacing

// ---------- cut outlines traced from drawn shapes ----------
// Shapes are drawn filled into a small canvas; the outer contour (and any enclosed gaps) are traced with
// marching squares and simplified. This gives clean single outlines for unions (a head with a nose, a
// boot on a leg, antler tines, a sleigh with runners).
const circ = (x, y, r) => g => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };
const ell = (x, y, rx, ry, rot = 0) => g => { g.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
const pg = pts => g => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const spg = (pts, n = 6) => pg(catmull(pts, n, true));
function capsule(x0, y0, x1, y1, r0, r1 = r0, n = 10) {
  const a = Math.atan2(y1 - y0, x1 - x0), pts = [];
  for (let i = 0; i <= n; i++) { const t = a - HP + (i / n) * Math.PI; pts.push([x1 + Math.cos(t) * r1, y1 + Math.sin(t) * r1]); }
  for (let i = 0; i <= n; i++) { const t = a + HP + (i / n) * Math.PI; pts.push([x0 + Math.cos(t) * r0, y0 + Math.sin(t) * r0]); }
  return pts;
}
const cap = (x0, y0, x1, y1, r0, r1) => pg(capsule(x0, y0, x1, y1, r0, r1));
// thick polyline (antlers, scrolls)
const strokeShape = (pts, w) => g => { g.save(); g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = '#fff'; g.stroke(); g.restore(); g.beginPath(); };

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  let dm = 0, k = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > dm) { dm = d; k = i; } }
  if (dm <= eps) return [a, b];
  return [...rdp(pts.slice(0, k + 1), eps).slice(0, -1), ...rdp(pts.slice(k), eps)];
}
function rdpRing(ring, eps) {
  let k = 0, dm = 0;
  for (let i = 1; i < ring.length; i++) { const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]); if (d > dm) { dm = d; k = i; } }
  const A = rdp(ring.slice(0, k + 1), eps), Bp = rdp([...ring.slice(k), ring[0]], eps);
  return [...A.slice(0, -1), ...Bp.slice(0, -1)];
}
// marching-squares walk round the boundary of `on` (solid kept on the right in screen space)
function walk(on, sx, sy) {
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], pts = [];
  let x = sx, y = sy, dir = 0, guard = 0;
  do {
    const s = (on(x - 1, y - 1) ? 1 : 0) | (on(x, y - 1) ? 2 : 0) | (on(x - 1, y) ? 4 : 0) | (on(x, y) ? 8 : 0);
    let nd;
    switch (s) {
      case 1: case 3: case 11: nd = 2; break;
      case 2: case 10: case 14: nd = 3; break;
      case 4: case 5: case 7: nd = 1; break;
      case 8: case 12: case 13: nd = 0; break;
      case 6: nd = dir === 0 ? 1 : 3; break;
      case 9: nd = dir === 1 ? 2 : 0; break;
      default: nd = dir;
    }
    if (nd !== dir || !pts.length) pts.push([x, y]);
    dir = nd; x += DX[dir]; y += DY[dir];
  } while ((x !== sx || y !== sy) && ++guard < 400000);
  return pts;
}
function traceCut(draw, [x0, y0, x1, y1], { px = 0.0035, holes = false } = {}) {
  const W = Math.ceil((x1 - x0) / px) + 4, H = Math.ceil((y1 - y0) / px) + 4;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.setTransform(1 / px, 0, 0, -1 / px, 2 - x0 / px, H - 2 + y0 / px);
  g.fillStyle = '#fff';
  draw(g);
  const d = g.getImageData(0, 0, W, H).data;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  const toW = ([X, Y]) => [x0 + (X - 2) * px, y0 + (H - 2 - Y) * px];
  const clean = ring => {
    const mid = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; });
    return rdpRing(mid, 0.6).map(toW);
  };
  const on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && solid[j * W + i] === 1;
  let sx = -1, sy = -1;
  find: for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (solid[j * W + i]) { sx = i; sy = j; break find; }
  const outline = clean(walk(on, sx, sy));
  if (!holes) return outline;
  // enclosed gaps: empty pixels the outside cannot reach
  const lab = new Int32Array(W * H);  // 1 = outside, ≥2 = hole id
  const stack = [0]; lab[0] = 1;
  while (stack.length) { const k = stack.pop(), i = k % W, j = (k / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= W || v >= H) continue; const q = v * W + u; if (!solid[q] && !lab[q]) { lab[q] = 1; stack.push(q); } } }
  const out = [];
  let id = 2;
  for (let k = 0; k < W * H; k++) {
    if (solid[k] || lab[k]) continue;
    const st = [k]; lab[k] = id; let n = 0;
    while (st.length) { const q = st.pop(); n++; const i = q % W, j = (q / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; const r = v * W + u; if (!solid[r] && !lab[r]) { lab[r] = id; st.push(r); } } }
    if (n > 40) {
      const me = id, inH = (i, j) => i >= 0 && j >= 0 && i < W && j < H && lab[j * W + i] === me;
      out.push(clean(walk(inH, k % W, (k / W) | 0)));
    }
    id++;
  }
  return { outline, holes: out };
}

// ---------- paper puppets ----------
// The rig: S (stand hinge at the feet) → SC (scale) → body (bob, lean) → parts on their pivots.
export function rig(world, at, parent, { name, t0, s = 1, parts, w = 'panel', under = 0, cardOpts = {} }) {
  const B = world.build;
  const S = new THREE.Group(); S.name = name; parent.add(S);
  const SC = new THREE.Group(); SC.scale.setScalar(s); S.add(SC);
  const body = new THREE.Group(); SC.add(body);
  const J = { S, SC, body, s };
  let zmax = 0;
  for (const p of parts) {
    const G = new THREE.Group(); G.name = name + ':' + p.name;
    G.position.set(p.at[0], p.at[1], p.z);
    (p.parent ? J[p.parent] : body).add(G);
    const m = card(at, { outline: p.outline, holes: p.holes, paint: p.paint, paintB: 'same', key: p.key, t: p.t ?? TH, jitter: p.jitter ?? 0.0015, seed: p.seed ?? 3, step: 0.05, keep: p.keep, ...cardOpts });
    G.add(m);
    J[p.name] = G;
    zmax = Math.max(zmax, p.zTop ?? p.z);
  }
  const d = B.driver({ t0, w });
  const lift = under + (zmax + 0.006) * s;
  B.on(() => { S.rotation.x = LIE * (1 - d.v); S.position.y = lift * clamp(1 - d.v * 1.8, 0, 1); });
  J.d = d;
  return J;
}

const brad = (p, x = 0, y = 0, r = 0.013) => { p.circle(x, y, r, C.goldD, { ink: false }); p.circle(x - r * 0.25, y + r * 0.25, r * 0.55, C.goldL, { ink: false }); };
const BOX = { leg: [-0.08, -0.42, 0.16, 0.08], arm: [-0.07, -0.3, 0.08, 0.06], torso: [-0.16, 0.2, 0.22, 0.66], head: [-0.2, -0.16, 0.2, 0.32], hat: [-0.3, -0.06, 0.2, 0.36] };

// A standing figure in profile, facing +x, feet at y = 0 (kid scale: about 0.95 tall with a hat).
export function person(key, o) {
  const st = { coat: C.red, trim: C.cream, pants: C.navy, boots: C.woodD, mitts: C.cream, skin: C.skin, hair: C.hair, hat: 'beanie', hatC: C.sage, hatT: C.cream, pom: C.cream, scarf: null, belt: null, ...o };
  const hip = st.skates ? 0.37 : 0.34, foot = -hip;
  const parts = [];
  // legs (both behind the coat; the near one in front of the far one)
  const legCut = g => {
    const f = [cap(0, 0.03, 0, foot + 0.09, 0.042, 0.034)];
    if (st.elf) f.push(spg([[-0.045, foot + 0.005], [0.07, foot + 0.005], [0.14, foot + 0.045], [0.13, foot + 0.075], [0.09, foot + 0.04], [0.04, foot + 0.075], [-0.045, foot + 0.09]], 4));
    else if (st.skates) f.push(spg([[-0.045, foot + 0.03], [0.09, foot + 0.03], [0.1, foot + 0.065], [0.06, foot + 0.1], [-0.045, foot + 0.11]], 4), pg([[-0.06, foot], [0.13, foot], [0.14, foot + 0.012], [-0.06, foot + 0.012]]), pg([[-0.03, foot + 0.01], [-0.015, foot + 0.01], [-0.015, foot + 0.035], [-0.03, foot + 0.035]]), pg([[0.05, foot + 0.01], [0.065, foot + 0.01], [0.065, foot + 0.035], [0.05, foot + 0.035]]));
    else f.push(spg([[-0.045, foot], [0.1, foot], [0.108, foot + 0.035], [0.066, foot + 0.078], [-0.045, foot + 0.088]], 4));
    f.forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  };
  const legOutline = traceCut(legCut, BOX.leg.map((v, i) => (i === 1 ? foot - 0.03 : v)));
  const legPaint = far => p => {
    const k = far ? -0.14 : 0;
    p.rect(-0.1, foot, 0.3, hip + 0.2, shade(st.pants, k), { ink: false });
    if (st.stripes) for (let y = foot + 0.08; y < 0.05; y += 0.045) p.rect(-0.1, y, 0.3, 0.022, shade(st.stripes, k), { ink: false });
    const bootTop = st.elf ? foot + 0.09 : st.skates ? foot + 0.115 : foot + 0.092;
    p.path(g => { g.rect(-0.1, foot - 0.05, 0.3, bootTop - foot + 0.05); }, shade(st.boots, k), { ink: false });
    if (st.skates) p.rect(-0.1, foot - 0.02, 0.3, 0.04, '#c8ccd2', { ink: false });
    else p.rect(-0.1, foot - 0.02, 0.3, 0.025, shade(st.boots, k - 0.25), { ink: false });
    if (!far) brad(p);
    p.grain(-0.1, foot - 0.05, 0.3, hip + 0.2, 0.08);
  };
  parts.push({ name: 'legF', at: [-0.01, hip], z: -2 * GAP, outline: legOutline, paint: legPaint(true), key: key + 'legF' });
  parts.push({ name: 'legN', at: [0.01, hip], z: -GAP, outline: legOutline, paint: legPaint(false), key: key + 'legN' });
  // arms
  const armCut = g => [cap(0, 0.02, 0, -0.19, 0.034, 0.03), circ(0.004, -0.225, 0.04), circ(0.033, -0.203, 0.017)].forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  const armOutline = traceCut(armCut, BOX.arm);
  const armPaint = far => p => {
    const k = far ? -0.14 : 0;
    p.rect(-0.08, -0.3, 0.2, 0.4, shade(st.coat, k), { ink: false });
    p.path(cap(-0.02, -0.02, -0.02, -0.17, 0.008, 0.006), shade(st.coat, k - 0.1), { ink: false, alpha: 0.35 });
    p.rect(-0.08, -0.195, 0.2, 0.03, shade(st.trim, k), { ink: false });
    p.path(g => { g.arc(0.004, -0.225, 0.04, 0, TAU); g.moveTo(0.05, -0.203); g.arc(0.033, -0.203, 0.017, 0, TAU); }, shade(st.mitts, k), { ink: false });
    if (!far) brad(p);
    p.grain(-0.08, -0.3, 0.2, 0.4, 0.08);
  };
  parts.push({ name: 'armF', at: [0, 0.555], z: -3 * GAP, outline: armOutline, paint: armPaint(true), key: key + 'armF' });
  // coat / torso
  let hem = [[-0.1, 0.27], [0.12, 0.27]];
  if (st.elf) { hem = []; for (let i = 0; i <= 6; i++) hem.push([lerp(-0.105, 0.125, i / 6), i % 2 ? 0.3 : 0.255]); }
  const coatPts = st.belly
    ? [[-0.11, 0.27], [0.13, 0.27], [0.175, 0.33], [0.185, 0.42], [0.16, 0.5], [0.1, 0.575], [0.0, 0.615], [-0.065, 0.6], [-0.095, 0.53], [-0.11, 0.4]]
    : [...hem, [0.105, 0.4], [0.085, 0.52], [0.055, 0.59], [0.0, 0.615], [-0.06, 0.6], [-0.08, 0.52], [-0.097, 0.4]];
  const torsoCut = g => {
    g.beginPath(); (st.elf ? pg(coatPts) : spg(coatPts, 5))(g); g.fill();
    if (st.scarf) { g.beginPath(); spg([[-0.06, 0.6], [-0.03, 0.59], [-0.085, 0.42], [-0.12, 0.43]], 4)(g); g.fill(); }
  };
  const torsoPaint = p => {
    p.rect(-0.2, 0.2, 0.45, 0.5, st.coat, { ink: false });
    p.tex(g => { const gr = g.createLinearGradient(-0.12, 0, 0.18, 0); gr.addColorStop(0, 'rgba(60,30,20,0.18)'); gr.addColorStop(0.45, 'rgba(60,30,20,0)'); g.fillStyle = gr; g.fillRect(-0.2, 0.2, 0.45, 0.5); });
    if (st.elf) p.path(g => { g.moveTo(-0.2, 0.2); for (let i = 0; i <= 6; i++) g.lineTo(lerp(-0.105, 0.125, i / 6), i % 2 ? 0.335 : 0.29); g.lineTo(0.25, 0.2); g.closePath(); }, st.trim, { ink: false });
    else p.rect(-0.2, 0.2, 0.45, st.belly ? 0.115 : 0.1, st.trim, { ink: false });
    if (st.belly) p.rect(0.03, 0.31, 0.045, 0.3, st.trim, { ink: false });
    else for (const y of [0.36, 0.43, 0.5]) p.circle(0.075, y, 0.011, shade(st.coat, -0.35), { ink: false });
    if (st.belt) { p.rect(-0.2, 0.37, 0.45, 0.04, st.belt, { ink: false }); p.rect(0.07, 0.36, 0.05, 0.06, C.gold, { ink: false }); p.rect(0.083, 0.372, 0.024, 0.036, st.belt, { ink: false }); }
    if (st.scarf) {
      p.path(spg([[-0.07, 0.555], [0.07, 0.56], [0.06, 0.61], [-0.07, 0.61]], 3), st.scarf[0], { ink: false });
      p.path(spg([[-0.06, 0.6], [-0.03, 0.59], [-0.085, 0.42], [-0.12, 0.43]], 4), st.scarf[0], { ink: false });
      for (let i = 0; i < 3; i++) p.rect(-0.13, 0.46 + i * 0.045, 0.1, 0.016, st.scarf[1], { ink: false, alpha: 0.9 });
    }
    brad(p, 0, hip - 0.0);
    p.grain(-0.2, 0.2, 0.45, 0.5, 0.08);
  };
  parts.push({ name: 'torso', at: [0, 0], z: 0, outline: traceCut(torsoCut, BOX.torso), paint: torsoPaint, key: key + 'torso' });
  // head (pivot at the neck)
  const HX = 0.01, HY = 0.14, HR = 0.115;
  const headCut = g => {
    const f = [circ(HX, HY, HR), circ(0.122, 0.125, 0.028), cap(0, -0.015, 0, 0.06, 0.036)];
    if (st.ears) f.push(spg([[-0.045, 0.1], [-0.015, 0.18], [-0.13, 0.26], [-0.1, 0.17]], 3));
    if (st.beard) f.push(spg([[0.125, 0.11], [0.13, 0.04], [0.09, -0.07], [0.01, -0.12], [-0.05, -0.05], [-0.04, 0.07]], 5));
    f.forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  };
  const headPaint = p => {
    p.rect(-0.2, -0.2, 0.45, 0.5, st.skin, { ink: false });
    p.tex(g => { g.save(); g.beginPath(); g.arc(HX, HY, HR, 0, TAU); g.clip();
      g.fillStyle = st.hair; g.beginPath(); g.ellipse(HX - 0.055, HY + 0.035, 0.085, 0.1, -0.3, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(HX + 0.02, HY + 0.1, 0.09, 0.04, 0.2, 0, TAU); g.fill(); g.restore(); });
    if (st.ears) p.path(spg([[-0.045, 0.1], [-0.015, 0.18], [-0.13, 0.26], [-0.1, 0.17]], 3), shade(st.skin, -0.06), { ink: false });
    p.circle(-0.005, 0.12, 0.024, shade(st.skin, -0.1), { ink: false });
    p.circle(0.122, 0.125, 0.028, shade(st.skin, -0.03), { ink: false });
    p.circle(0.072, 0.155, 0.012, C.ink, { ink: false }); p.circle(0.068, 0.159, 0.004, '#fff', { ink: false });
    p.line([[0.055, 0.183], [0.09, 0.185]], shade(st.hair, -0.2), 0.008, { ink: false });
    p.circle(0.068, 0.103, 0.024, C.cheek, { ink: false, alpha: 0.7 });
    if (st.beard) {
      p.path(spg([[0.125, 0.11], [0.13, 0.04], [0.09, -0.07], [0.01, -0.12], [-0.05, -0.05], [-0.04, 0.07]], 5), '#f6f2ea', { ink: false });
      p.path(spg([[0.06, 0.1], [0.135, 0.105], [0.12, 0.075], [0.07, 0.075]], 3), '#ffffff', { ink: false });
      p.line([[0.0, 0.0], [0.04, -0.06]], '#dcd6cc', 0.006, { ink: false }); p.line([[0.06, 0.03], [0.07, -0.05]], '#dcd6cc', 0.006, { ink: false });
    } else p.line([[0.088, 0.083], [0.1, 0.078], [0.11, 0.083]], '#a65a4c', 0.007, { ink: false });
    p.grain(-0.2, -0.2, 0.45, 0.5, 0.06);
  };
  parts.push({ name: 'head', at: [0, 0.6], z: GAP, outline: traceCut(headCut, BOX.head), paint: headPaint, key: key + 'head' });
  // hat: a flap hinged at the brim, folded down over the face while flat
  const hatShapes = {
    beanie: [spg([[-0.135, -0.03], [0.125, -0.03], [0.128, 0.02], [0.1, 0.085], [0.04, 0.125], [-0.04, 0.128], [-0.1, 0.095], [-0.137, 0.025]], 4), circ(-0.065, 0.15, 0.045)],
    elf: [spg([[-0.13, -0.03], [0.12, -0.03], [0.12, 0.02], [0.05, 0.1], [-0.07, 0.2], [-0.2, 0.29], [-0.16, 0.18], [-0.125, 0.06]], 4), circ(-0.205, 0.285, 0.03)],
    santa: [spg([[-0.12, 0.02], [0.1, 0.02], [0.05, 0.12], [-0.06, 0.2], [-0.2, 0.19], [-0.22, 0.13], [-0.14, 0.06]], 4), circ(-0.235, 0.14, 0.045), spg([[-0.148, -0.045], [0.138, -0.045], [0.14, 0.035], [-0.15, 0.035]], 3)],
  }[st.hat];
  const hatCut = g => hatShapes.forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  const hatPaint = p => {
    p.rect(-0.3, -0.1, 0.55, 0.5, st.hatC, { ink: false });
    if (st.hat === 'beanie') {
      for (let x = -0.13; x < 0.13; x += 0.03) p.line([[x, 0.0], [x * 0.6, 0.12]], shade(st.hatC, -0.15), 0.006, { ink: false });
      p.rect(-0.15, -0.04, 0.3, 0.05, st.hatT, { ink: false });
      for (let x = -0.12; x < 0.12; x += 0.04) p.circle(x, -0.015, 0.008, shade(st.hatC, 0.1), { ink: false });
      p.circle(-0.065, 0.15, 0.045, st.pom, { ink: false });
    } else if (st.hat === 'elf') {
      p.rect(-0.15, -0.04, 0.3, 0.05, st.hatT, { ink: false });
      p.circle(-0.205, 0.285, 0.03, C.gold, { ink: false }); p.circle(-0.21, 0.29, 0.011, C.goldL, { ink: false });
    } else {
      p.path(spg([[-0.148, -0.045], [0.138, -0.045], [0.14, 0.035], [-0.15, 0.035]], 3), '#f6f2ea', { ink: false });
      p.circle(-0.235, 0.14, 0.045, '#f6f2ea', { ink: false });
    }
    p.grain(-0.3, -0.1, 0.55, 0.5, 0.08);
  };
  // the hat's layer: clear of the head and of the near arm both when up and folded down over the face
  parts.push({ name: 'hat', parent: 'head', at: [0, 0.205], z: 0.024, zTop: GAP + 0.024 + TH, outline: traceCut(hatCut, BOX.hat), paint: hatPaint, key: key + 'hat' });
  parts.push({ name: 'armN', at: [0, 0.555], z: 2 * GAP, outline: armOutline, paint: armPaint(false), key: key + 'armN' });
  return { parts, hip };
}

// a little present carried in the arms (a separate card on the near hand)
function heldGift(key, color, ribbon) {
  const s = 0.15;
  return { name: 'gift', parent: 'armN', at: [0.075, -0.24], z: GAP * 0.9, outline: traceCut(g => { g.beginPath(); pg([[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]])(g); g.fill(); g.beginPath(); ell(-0.025, s / 2 + 0.02, 0.035, 0.022, 0.5)(g); g.fill(); g.beginPath(); ell(0.025, s / 2 + 0.02, 0.035, 0.022, -0.5)(g); g.fill(); }, [-0.12, -0.12, 0.12, 0.14]),
    paint: p => { p.rect(-0.1, -0.1, 0.2, 0.25, color, { ink: false }); p.rect(-0.012, -0.1, 0.024, 0.25, ribbon, { ink: false }); p.rect(-0.1, -0.012, 0.2, 0.024, ribbon, { ink: false }); p.ellipse(-0.025, s / 2 + 0.02, 0.035, 0.022, ribbon, { ink: false, rot: 0.5 }); p.ellipse(0.025, s / 2 + 0.02, 0.035, 0.022, ribbon, { ink: false, rot: -0.5 }); p.grain(-0.1, -0.1, 0.2, 0.25, 0.08); },
    key: key + 'gift' };
}

// unfold: arms swing from hanging to their pose, the head lifts, the hat flips up off the face
export function unfoldPuppet(world, J, t0) {
  const B = world.build;
  J.dArm = B.driver({ t0: t0 + 0.42, w: 'limb' });
  J.dHead = B.driver({ t0: t0 + 0.5, w: 'limb' });
  J.dHat = B.driver({ t0: t0 + 0.66, w: 'flap', latch: 0.6 });
  J.rest = { armN: 0.12, armF: -0.1, head: 0, legN: 0, legF: 0 };
  B.on(() => {
    J.hat.rotation.x = Math.PI * (1 - J.dHat.v);
    J.head.rotation.z = -0.38 * (1 - J.dHead.v);
    J.armN.rotation.z = J.rest.armN * J.dArm.v; J.armF.rotation.z = J.rest.armF * J.dArm.v;
    J.legN.rotation.z = 0; J.legF.rotation.z = 0;
    J.body.position.y = 0; J.body.rotation.z = 0;
  });
}

// walking in profile: legs and arms swing in the card plane; the hip drops as the legs spread
function walkPose(J, ph, k, { amp = 0.42, arm = 0.36, hold = false, leg = 0.34 } = {}) {
  const sn = Math.sin(ph) * k;
  J.legN.rotation.z = amp * sn; J.legF.rotation.z = -amp * sn;
  if (!hold) { J.armN.rotation.z = lerp(J.rest.armN, -arm * Math.sin(ph), k); J.armF.rotation.z = lerp(J.rest.armF, arm * Math.sin(ph), k); }
  J.body.position.y = leg * (Math.cos(amp * sn) - 1);
  J.head.rotation.z = 0.04 * Math.sin(ph * 2) * k;
}
// distance walked with a gentle start: speed ramps up over `r` seconds
const rampDist = (u, v, r = 0.9) => (u <= 0 ? 0 : u < r ? (v * u * u) / (2 * r) : v * (u - r / 2));

// ---------- the sleigh: side panels rise round Santa, the back stands, gifts are tossed in ----------
function sleighPanel(m) {
  // m = +1 (front at +x) or -1 (mirrored, for the far side)
  const X = x => x * m;
  const draw = g => {
    const P = (pts, w) => strokeShape(pts.map(([x, y]) => [X(x), y]), w)(g);
    g.beginPath(); spg([[-0.95, 1.0], [-0.93, 0.24], [0.55, 0.22], [0.74, 0.3], [0.84, 0.48], [0.86, 0.64], [0.79, 0.73], [0.69, 0.7], [0.66, 0.6], [0.45, 0.56], [-0.3, 0.58], [-0.68, 0.74], [-0.86, 0.98]].map(([x, y]) => [X(x), y]), 5)(g); g.fill();
    P([[-0.86, 0.03], [0.62, 0.03], [0.8, 0.07], [0.93, 0.2], [0.97, 0.36], [0.93, 0.5], [0.84, 0.55], [0.78, 0.48], [0.82, 0.42]], 0.055);
    for (const x of [-0.62, 0.0, 0.42]) P([[x, 0.03], [x, 0.24]], 0.05);
    g.beginPath(); circ(X(0.73), 0.62, 0.075)(g); g.fill();
  };
  return traceCut(draw, [-1.05, -0.06, 1.08, 1.06], { px: 0.004, holes: true });
}
function paintSleigh(m) {
  return p => {
    const X = x => x * m;
    p.rect(-1.1, -0.1, 2.2, 1.2, C.gold, { ink: false });
    p.path(spg([[-0.95, 1.0], [-0.93, 0.24], [0.55, 0.22], [0.74, 0.3], [0.84, 0.48], [0.86, 0.64], [0.79, 0.73], [0.69, 0.7], [0.66, 0.6], [0.45, 0.56], [-0.3, 0.58], [-0.68, 0.74], [-0.86, 0.98]].map(([x, y]) => [X(x), y]), 5), C.red, { ink: false });
    p.tex(g => { const gr = g.createLinearGradient(0, 0.22, 0, 0.6); gr.addColorStop(0, 'rgba(80,20,15,0.35)'); gr.addColorStop(1, 'rgba(80,20,15,0)'); g.fillStyle = gr; g.fillRect(-1.1, 0.2, 2.2, 0.5); });
    // gold scrollwork
    const sc = (cx, cy, r, a0) => p.line(Array.from({ length: 28 }, (_, i) => { const a = a0 + i * 0.32, rr = r * (1 - i / 34); return [X(cx + Math.cos(a) * rr), cy + Math.sin(a) * rr]; }), C.goldL, 0.018);
    sc(0.62, 0.43, 0.13, 0); sc(-0.62, 0.62, 0.15, Math.PI); sc(0.0, 0.42, 0.1, 1.2);
    p.line([[-0.9, 0.3], [0.55, 0.29]].map(([x, y]) => [X(x), y]), C.goldD, 0.018);
    p.line([[-0.84, 0.92], [-0.66, 0.68], [-0.3, 0.52], [0.42, 0.5], [0.62, 0.55]].map(([x, y]) => [X(x), y]), C.goldL, 0.014);
    p.circle(X(0.73), 0.62, 0.05, C.goldD, { ink: false }); p.circle(X(0.73), 0.62, 0.025, C.goldL, { ink: false });
    for (let i = 0; i < 5; i++) p.circle(X(-0.45 + i * 0.22), 0.4, 0.022, C.goldL, { ink: false });
    p.grain(-1.1, -0.1, 2.2, 1.2, 0.1);
  };
}

// ---------- reindeer ----------
function reindeerParts(key, { nose = '#3a2a22', collar = C.red, strap = 0 } = {}) {
  const fur = '#9a6a48', furD = '#7d5338', belly = '#dcc09a';
  const parts = [];
  const legCut = g => [cap(0, 0.04, 0, -0.5, 0.055, 0.03), pg([[-0.032, -0.6], [0.04, -0.6], [0.036, -0.5], [-0.03, -0.5]])].forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  const legOutline = traceCut(legCut, [-0.08, -0.64, 0.08, 0.12]);
  const legPaint = far => p => { const k = far ? -0.16 : 0; p.rect(-0.1, -0.65, 0.2, 0.8, shade(fur, k), { ink: false }); p.rect(-0.1, -0.65, 0.2, 0.15, shade('#3d2c22', k), { ink: false }); p.rect(-0.1, -0.5, 0.2, 0.05, shade(belly, k), { ink: false }); if (!far) brad(p, 0, 0, 0.015); p.grain(-0.1, -0.65, 0.2, 0.8, 0.1); };
  parts.push({ name: 'legFB', at: [-0.26, 0.6], z: -2 * GAP, outline: legOutline, paint: legPaint(true), key: key + 'lf' });
  parts.push({ name: 'legFF', at: [0.26, 0.6], z: -2 * GAP, outline: legOutline, paint: legPaint(true), key: key + 'lf' });
  // body with the neck and tail
  const bodyCut = g => [ell(0, 0.63, 0.42, 0.17), cap(0.28, 0.66, 0.44, 0.94, 0.11, 0.075), ell(-0.43, 0.73, 0.06, 0.035, 0.5)].forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  parts.push({ name: 'torso', at: [0, 0], z: 0, outline: traceCut(bodyCut, [-0.52, 0.4, 0.58, 1.08]), key: key + 'body', paint: p => {
    p.rect(-0.6, 0.35, 1.2, 0.8, fur, { ink: false });
    p.path(ell(0.02, 0.53, 0.36, 0.08), belly, { ink: false });
    p.path(ell(-0.43, 0.73, 0.06, 0.035, 0.5), '#f6f0e4', { ink: false });
    p.tex(g => { const gr = g.createLinearGradient(0, 0.8, 0, 0.45); gr.addColorStop(0, 'rgba(255,240,220,0.18)'); gr.addColorStop(1, 'rgba(60,30,15,0.2)'); g.fillStyle = gr; g.fillRect(-0.6, 0.35, 1.2, 0.8); });
    // collar with bells, harness band
    p.path(cap(0.3, 0.79, 0.46, 0.75, 0.035, 0.035), collar, { ink: false });
    for (let i = 0; i < 3; i++) { p.circle(0.32 + i * 0.06, 0.745 - i * 0.008, 0.02, C.gold, { ink: false }); p.circle(0.316 + i * 0.06, 0.75 - i * 0.008, 0.007, C.goldL, { ink: false }); }
    p.rect(-0.08, 0.45, 0.07, 0.36, collar, { ink: false }); for (let i = 0; i < 4; i++) p.circle(-0.045, 0.5 + i * 0.08, 0.012, C.goldL, { ink: false });
    brad(p, -0.26, 0.6, 0.015);
    p.grain(-0.6, 0.35, 1.2, 0.8, 0.1);
  } });
  parts.push({ name: 'legNB', at: [-0.26, 0.6], z: GAP, outline: legOutline, paint: legPaint(false), key: key + 'ln' });
  parts.push({ name: 'legNF', at: [0.26, 0.6], z: GAP, outline: legOutline, paint: legPaint(false), key: key + 'ln' });
  // head (pivot at the top of the neck) and antlers folded down over the face
  const headCut = g => [ell(0.12, 0.02, 0.17, 0.085, -0.25), circ(0.0, 0.05, 0.09), spg([[-0.07, 0.08], [-0.02, 0.1], [-0.13, 0.17], [-0.15, 0.13]], 3), circ(0.27, -0.025, 0.035)].forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  parts.push({ name: 'head', at: [0.44, 0.94], z: GAP, outline: traceCut(headCut, [-0.2, -0.12, 0.34, 0.22]), key: key + 'head', paint: p => {
    p.rect(-0.25, -0.2, 0.65, 0.5, fur, { ink: false });
    p.path(ell(0.16, -0.01, 0.12, 0.06, -0.25), belly, { ink: false });
    p.path(spg([[-0.07, 0.08], [-0.02, 0.1], [-0.13, 0.17], [-0.15, 0.13]], 3), furD, { ink: false });
    p.circle(0.27, -0.025, 0.035, nose, { ink: false }); p.circle(0.262, -0.015, 0.011, 'rgba(255,255,255,0.6)', { ink: false });
    p.circle(0.06, 0.06, 0.014, C.ink, { ink: false }); p.circle(0.056, 0.064, 0.005, '#fff', { ink: false });
    p.line([[0.2, -0.07], [0.24, -0.06]], '#5a3a2a', 0.007, { ink: false });
    p.grain(-0.25, -0.2, 0.65, 0.5, 0.08);
  } });
  const antlerPts = [[[0, 0], [-0.04, 0.12], [-0.1, 0.22], [-0.17, 0.3]], [[-0.03, 0.09], [0.05, 0.15], [0.08, 0.23]], [[-0.08, 0.19], [-0.03, 0.27], [-0.02, 0.33]], [[-0.15, 0.27], [-0.22, 0.29]]];
  const antCut = g => { for (const a of antlerPts) strokeShape(a, 0.034)(g); };
  parts.push({ name: 'antlers', parent: 'head', at: [-0.01, 0.12], z: 0.024, zTop: GAP + 0.024 + TH, outline: traceCut(antCut, [-0.28, -0.04, 0.14, 0.38]), key: key + 'ant', paint: p => {
    p.rect(-0.3, -0.1, 0.5, 0.5, '#d8c4a0', { ink: false });
    for (const a of antlerPts) p.line(a, '#c2aa82', 0.012, { ink: false });
    p.grain(-0.3, -0.1, 0.5, 0.5, 0.1);
  } });
  // a harness strap running back along the flank (layer in front of the near legs)
  if (strap) {
    const L = strap, pts = [[0.36, 0.77], [0.1, 0.66], [-0.3, 0.6], [-L, 0.56]];
    parts.push({ name: 'strap', at: [0, 0], z: 2 * GAP, outline: traceCut(strokeShape(pts, 0.03), [-L - 0.05, 0.5, 0.42, 0.82]), key: key + 'strap', paint: p => { p.rect(-L - 0.1, 0.45, L + 0.6, 0.4, C.redD, { ink: false }); for (let i = 0; i < 6; i++) { const u = i / 5, x = lerp(0.3, -L + 0.05, u); p.circle(x, lerp(0.74, 0.565, u), 0.009, C.goldL, { ink: false }); } } });
  }
  return parts;
}

// ---------- birds: a robin whose wings fold down along its sides ----------
function birdParts(key) {
  const parts = [];
  const bodyCut = g => [ell(0, 0.12, 0.12, 0.075, 0.1), circ(0.1, 0.17, 0.055), pg([[0.15, 0.18], [0.21, 0.165], [0.15, 0.15]]), pg([[-0.1, 0.12], [-0.22, 0.17], [-0.2, 0.1], [-0.1, 0.09]]), cap(0.0, 0.06, 0.0, 0.0, 0.012)].forEach(sh => { g.beginPath(); sh(g); g.fill(); });
  parts.push({ name: 'torso', at: [0, 0], z: 0, outline: traceCut(bodyCut, [-0.26, -0.03, 0.24, 0.25]), key: key + 'b', paint: p => {
    p.rect(-0.3, -0.05, 0.6, 0.35, '#7a5a44', { ink: false });
    p.path(ell(0.06, 0.1, 0.075, 0.06), C.redL, { ink: false });
    p.path(pg([[0.15, 0.18], [0.21, 0.165], [0.15, 0.15]]), C.gold, { ink: false });
    p.circle(0.115, 0.185, 0.011, C.ink, { ink: false });
    p.rect(-0.02, -0.05, 0.04, 0.06, '#5a4030', { ink: false });
    p.grain(-0.3, -0.05, 0.6, 0.35, 0.08);
  } });
  const wingCut = g => { g.beginPath(); spg([[-0.1, 0], [0.08, 0], [0.06, 0.08], [-0.02, 0.2], [-0.1, 0.24], [-0.13, 0.14]], 5)(g); g.fill(); };
  const wingOutline = traceCut(wingCut, [-0.18, -0.03, 0.12, 0.28]);
  const wingPaint = p => { p.rect(-0.2, -0.05, 0.35, 0.35, '#6a4c3a', { ink: false }); for (let i = 0; i < 3; i++) p.line([[-0.1 + i * 0.04, 0.03], [-0.1 + i * 0.02, 0.2 - i * 0.03]], '#4e3628', 0.008, { ink: false }); p.grain(-0.2, -0.05, 0.35, 0.35, 0.08); };
  // wings hinge along the back (local x); near wing sits just in front of the body, far wing behind
  parts.push({ name: 'wingN', at: [-0.02, 0.17], z: 0.004, zTop: 0.004 + TH, outline: wingOutline, paint: wingPaint, key: key + 'w' });
  parts.push({ name: 'wingF', at: [-0.02, 0.17], z: -2 * TH - 0.004, outline: wingOutline, paint: wingPaint, key: key + 'w' });
  return parts;
}

export function buildCharacters(world, { L, nature }) {
  const at = new Atlas('folk', { size: 4096, ppu: 230, glow: false });
  const B = world.build;
  const out = { kids: [], elves: [], skaters: [], deer: [], birds: [], gifts: [], atlas: at };
  const TX = L.tree[0], TZ = L.tree[1];

  // ---------- kids walking round the plaza (they lie outward from the ring at the gate) ----------
  const RING = 3.45;
  const KIDS = [
    { a: 1.38, coat: C.red, hatC: C.sage, hatT: C.cream, pom: C.cream, scarf: [C.cream, C.sageD], pants: C.navy, gift: [C.gold, C.red] },
    { a: 1.6, coat: C.blue, hatC: C.red, hatT: C.cream, pom: C.cream, scarf: [C.red, C.cream], pants: '#4a4652', hair: C.hairL },
    { a: 1.82, coat: '#c99a3e', hatC: C.blueD, hatT: C.cream, pom: C.redL, scarf: [C.sageD, C.cream], pants: C.navy, mitts: C.red },
  ];
  KIDS.forEach((k, i) => {
    const key = 'kid' + i;
    const { parts } = person(key, k);
    if (k.gift) parts.push(heldGift(key, ...k.gift));
    const x = TX + Math.cos(k.a) * RING, z = TZ + Math.sin(k.a) * RING;
    const root = world.root(key, { x, z, rot: HP - k.a, inkT: 4.7 + i * 0.05, cutT: 5.8 + i * 0.04 });
    const t0 = 15.15 + i * 0.22;
    root.riseT = t0;
    const J = rig(world, at, root.group, { name: key, t0, parts });
    J.root = root; J.kind = 'kid'; J.a0 = k.a; J.carry = !!k.gift;
    unfoldPuppet(world, J, t0);
    if (J.carry) J.rest.armN = 1.15, J.rest.armF = 1.05;
    J.walk = { t: 16.9 + i * 0.12, v: 0.3 };
    out.kids.push(J);
  });

  // ---------- the sleigh ----------
  const SX = 4.75, SZ = 3.95;
  const sRoot = world.root('sleigh', { x: SX, z: SZ, rot: 0, inkT: 4.25, cutT: 5.6 });
  sRoot.riseT = 14.0;
  const sg = sRoot.group;
  const panelCut = sleighPanel(1), panelCutM = sleighPanel(-1);
  const sideT = 0.022;
  const sides = [];
  for (const side of [-1, 1]) {
    const H = new THREE.Group(); H.position.z = 0.33 * side; H.rotation.y = side > 0 ? 0 : Math.PI; sg.add(H);
    const S = new THREE.Group(); H.add(S);
    const m = side > 0 ? 1 : -1, cut = side > 0 ? panelCut : panelCutM;
    const mesh = card(at, { outline: cut.outline, holes: cut.holes, paint: paintSleigh(m), paintB: 'same', key: 'sleighSide' + m, t: sideT, jitter: 0.002, seed: 7 + side });
    S.add(mesh);
    const d = B.driver({ t0: side < 0 ? 14.0 : 14.62, w: 'wall' });
    B.on(() => { S.rotation.x = LIE * (1 - d.v); });
    sides.push({ S, d });
  }
  // back rest (hinged across the tail, lies out behind)
  const BH = new THREE.Group(); BH.position.x = -0.9; BH.rotation.y = -HP; sg.add(BH);
  const BS = new THREE.Group(); BH.add(BS);
  const backCut = traceCut(g => { g.beginPath(); spg([[-0.3, 0], [0.3, 0], [0.3, 0.8], [0.22, 0.95], [0, 0.99], [-0.22, 0.95], [-0.3, 0.8]], 5)(g); g.fill(); }, [-0.34, -0.03, 0.34, 1.03]);
  BS.add(card(at, { outline: backCut, key: 'sleighBack', t: sideT, paintB: 'same', jitter: 0.002, paint: p => { p.rect(-0.4, -0.1, 0.8, 1.2, C.redD, { ink: false }); p.rect(-0.24, 0.12, 0.48, 0.66, C.red, { r: 0.08, ink: false }); p.line([[-0.24, 0.8], [0, 0.9], [0.24, 0.8]], C.goldL, 0.016); p.grain(-0.4, -0.1, 0.8, 1.2, 0.1); } }));
  const dBack = B.driver({ t0: 14.22, w: 'panel' });
  B.on(() => { BS.rotation.x = LIE * (1 - dBack.v); });
  // Santa stands in the sleigh; he lies across the near side panel, so he rises before it does
  const santa = rig(world, at, sg, { name: 'santa', t0: 14.32, s: 1.22, w: 'panel', under: sideT + 0.006,
    parts: person('santa', { coat: C.red, trim: '#f6f2ea', pants: C.red, boots: '#2f2a28', mitts: '#2f2a28', hat: 'santa', hatC: C.red, belly: true, beard: true, belt: '#2f2a28', hair: '#efe9df' }).parts });
  santa.S.position.x = -0.12;
  unfoldPuppet(world, santa, 14.32);
  santa.rest.armN = 1.2; santa.rest.armF = 0.9;
  santa.kind = 'santa';
  out.santa = santa;
  out.sleigh = { root: sRoot, sides, SX, SZ };

  // ---------- reindeer (in tandem in front, harness straps back along their flanks) ----------
  [[1.5, 0.5, '#3a2a22'], [2.6, 0.58, '#c4473d']].forEach(([dx, strapL, nose], i) => {
    const key = 'deer' + i;
    const root = world.root(key, { x: SX + dx, z: SZ, rot: 0, inkT: 4.45 + i * 0.06, cutT: 5.7 + i * 0.05 });
    const t0 = 14.55 + i * 0.28;
    root.riseT = t0;
    const J = rig(world, at, root.group, { name: key, t0, s: 0.85, parts: reindeerParts(key, { nose, strap: strapL / 0.85 }) });
    J.root = root; J.kind = 'deer'; J.i = i;
    J.dLegs = B.driver({ t0: t0 + 0.4, w: 'limb' });
    J.dHead = B.driver({ t0: t0 + 0.5, w: 'limb' });
    J.dAnt = B.driver({ t0: t0 + 0.75, w: 'flap', latch: 0.6 });
    B.on(() => {
      J.antlers.rotation.x = Math.PI * (1 - J.dAnt.v);
      J.head.rotation.z = -0.5 * (1 - J.dHead.v);
      const tuck = 1 - J.dLegs.v;
      J.legNF.rotation.z = 0.5 * tuck; J.legFF.rotation.z = 0.35 * tuck; J.legNB.rotation.z = -0.45 * tuck; J.legFB.rotation.z = -0.3 * tuck;
      J.body.position.y = 0;
    });
    out.deer.push(J);
  });

  // ---------- elves and the gifts they toss into the sleigh ----------
  const ELVES = [[3.15, 4.7, C.sageD, C.red], [3.3, 2.72, C.pine, '#c99a3e']];
  ELVES.forEach(([x, z, coat, hatC], i) => {
    const key = 'elf' + i;
    const { parts } = person(key, { coat, trim: C.gold, pants: C.red, stripes: '#f6f2ea', boots: '#5e3b2a', mitts: C.red, hat: 'elf', hatC, hatT: C.gold, ears: true, elf: true, belt: '#3a2a22', hair: C.hairL });
    const root = world.root(key, { x, z, rot: 0, inkT: 4.55 + i * 0.05, cutT: 5.75 });
    const t0 = 14.45 + i * 0.2;
    root.riseT = t0;
    const J = rig(world, at, root.group, { name: key, t0, s: 0.8, parts });
    J.root = root; J.kind = 'elf';
    unfoldPuppet(world, J, t0);
    J.rest.armN = 0.35; J.rest.armF = -0.25;
    out.elves.push(J);
  });
  const GIFTS = [[2.2, 3.95, 0.26, C.red, C.gold, 0], [2.3, 5.0, 0.24, C.blue, C.cream, 0.4], [1.4, 4.7, 0.22, C.gold, C.redD, -0.3]];
  const SLOTS = [[-0.66, 0, -0.15, 0.1], [-0.66, 0, 0.15, -0.15], [-0.64, 0.26, 0.0, 0.5]];
  GIFTS.forEach(([x, z, s, col, rib, yaw], i) => {
    const g = giftBox(world, at, { name: 'sgift' + i, x, z, yaw, s, t0: 14.15 + i * 0.16, inkT: 4.5, cutT: 5.7, color: col, ribbon: rib });
    const [lx, ly, lz, lyaw] = SLOTS[i];
    out.gifts.push({ ...g, home: [x, z, yaw], slot: [SX + lx, ly, SZ + lz, lyaw], s, toss: 16.05 + i * 0.5, elf: i === 1 ? 0 : 1 });
  });

  // ---------- skaters on the rink (they lie inward from the ends of the ice) ----------
  const SK = [{ th: Math.PI, coat: C.redL, hatC: C.cream, hatT: C.red, pom: C.red, scarf: [C.cream, C.red], pants: '#4a4652' },
    { th: 0, coat: C.sage, hatC: C.red, hatT: C.cream, pom: C.cream, scarf: [C.red, C.cream], pants: C.navy, hair: C.hairL }];
  const ERX = 1.55, ERZ = 0.72;
  SK.forEach((k, i) => {
    const key = 'skater' + i;
    const { parts } = person(key, { ...k, skates: true, boots: '#f3ead9' });
    const x = RINK.x + Math.cos(k.th) * ERX, z = RINK.z + Math.sin(k.th) * ERZ;
    const root = world.root(key, { x, z, rot: k.th === 0 ? -HP : HP, inkT: 4.6, cutT: 5.8 });
    const t0 = 15.0 + i * 0.25;
    root.riseT = t0;
    const J = rig(world, at, root.group, { name: key, t0, parts });
    J.root = root; J.kind = 'skater'; J.th0 = k.th;
    unfoldPuppet(world, J, t0);
    J.rest.armN = 0.5; J.rest.armF = -0.4;
    J.skate = { t: 16.4 + i * 0.1, w: 0.42 };
    out.skaters.push(J);
  });

  // ---------- birds ----------
  [[-5.5, -4.2, 0.0], [5.3, -4.6, Math.PI * 0.95]].forEach(([x, z, ph], i) => {
    const key = 'bird' + i;
    const root = world.root(key, { x, z, rot: 0, inkT: 4.8, cutT: 5.9 });
    const t0 = 15.6 + i * 0.3;
    root.riseT = t0;
    const J = rig(world, at, root.group, { name: key, t0, s: 1.3, parts: birdParts(key), w: 'flap' });
    J.root = root; J.kind = 'bird'; J.ph = ph; J.home = [x, z];
    J.dWing = B.driver({ t0: t0 + 0.4, w: 'flap' });
    J.fly = { t: 18.4 + i * 0.5, R: 4.7 + i * 0.6, y: 4.3 - i * 0.35, w: 0.36 - i * 0.05 };
    B.on(() => { J.wingN.rotation.x = Math.PI - (HP + 0.25) * J.dWing.v; J.wingF.rotation.x = -Math.PI + (HP + 0.25) * J.dWing.v; });
    out.birds.push(J);
  });

  // ---------- life: walking, skating, tossing, flying, idles and click reactions ----------
  // Clocks: L (life) moves walkers, skaters, birds and tosses along their paths; it equals the build time
  // during the intro and keeps running afterwards. A (ambient) only sets the phase of wobbles and idles,
  // so it never jumps. T (build) gates everything, so a rewind of the build eases each idle away.
  // A rewind runs L = T backwards; each mover then carries an offset (the short way round its loop from
  // where it really is to where the rewound clock puts it) that shrinks to nothing before it folds.
  const CIRC = TAU * RING;
  const wrap = (v, p) => v - p * Math.round(v / p);
  const kidDist = (J, L) => rampDist(L - J.walk.t, J.walk.v);
  const skaterTh = (J, L) => J.th0 + rampDist(L - J.skate.t, J.skate.w, 1.5);
  const birdTh = (J, L) => Math.atan2(J.home[1] - TZ, J.home[0] - TX) + rampDist(L - J.fly.t, J.fly.w, 2.0);
  let rw = null;
  const offK = (J, tEnd, T) => (rw && J.off ? J.off * smoother(tEnd, rw.T1, T) : 0);
  out.rewind = (L1, T1) => {
    rw = { T1 };
    for (const J of out.kids) J.off = wrap(kidDist(J, L1) - kidDist(J, T1), CIRC);
    for (const J of out.skaters) J.off = wrap(skaterTh(J, L1) - skaterTh(J, T1), TAU);
    for (const J of out.birds) J.off = wrap(birdTh(J, L1) - birdTh(J, T1), TAU);
    for (const J of [...out.kids, ...out.elves, ...out.skaters, ...out.deer, santa]) J.act = null;
  };
  out.endRewind = () => { rw = null; for (const J of [...out.kids, ...out.skaters, ...out.birds]) J.off = 0; };
  out.fly = 0; // 0..1 while the sleigh is airborne: the reindeer gallop
  const life = (A, T, L = A) => {
    if (world.build.mode !== 'forward') return;
    // kids round the plaza (clockwise from the gate, all at one pace so they never catch up)
    for (const J of out.kids) {
      const u = L - J.walk.t, dist = kidDist(J, L) + offK(J, J.walk.t + 0.6, T), k = clamp(u / 0.6);
      const a = J.a0 - dist / RING;
      J.root.group.position.set(TX + Math.cos(a) * RING, 0, TZ + Math.sin(a) * RING);
      J.root.group.rotation.y = HP - a;
      if (u > 0) walkPose(J, (dist / 0.55) * TAU, k, { hold: J.carry });
      if (J.gift) J.gift.rotation.z = -J.armN.rotation.z;
      react(J, A);
    }
    // skaters glide round an ellipse inside the boards, leaning into the curve
    for (const J of out.skaters) {
      const u = L - J.skate.t, th = skaterTh(J, L) + offK(J, J.skate.t + 1.5, T), k = clamp(u / 1.0);
      const x = RINK.x + Math.cos(th) * ERX, z = RINK.z + Math.sin(th) * ERZ;
      const tx = -Math.sin(th) * ERX, tz = Math.cos(th) * ERZ;
      J.root.group.position.set(x, 0, z);
      J.root.group.rotation.y = Math.atan2(-tz, tx);
      if (u > 0) {
        const stroke = Math.sin(A * 2.1 + J.th0);
        J.legN.rotation.z = 0.12 * k + 0.32 * k * Math.max(0, stroke); J.legF.rotation.z = -0.55 * k * Math.max(0, -stroke) - 0.06 * k;
        J.armN.rotation.z = lerp(J.rest.armN, 1.25 + 0.12 * stroke, k); J.armF.rotation.z = lerp(J.rest.armF, -1.0 - 0.12 * stroke, k);
        J.body.rotation.z = -0.1 * k; J.SC.rotation.x = 0.13 * k;
        J.body.position.y = -0.012 * k * Math.abs(stroke);
      }
      react(J, A);
    }
    // elves: a wind-up and toss for each gift; idle bob otherwise
    for (const [i, J] of out.elves.entries()) {
      let sw = 0;
      for (const g of out.gifts) if (g.elf === i) { const v = L - (g.toss - 0.35); if (v > 0 && v < 0.9) sw = Math.max(sw, Math.sin((v / 0.9) * Math.PI)); }
      if (T > 15.2) { J.armN.rotation.z = J.rest.armN + 2.1 * sw; J.armF.rotation.z = J.rest.armF + 1.6 * sw; J.body.rotation.z = 0.12 * sw; J.body.position.y = 0.015 * Math.max(0, Math.sin(A * 3.1 + i)); }
      react(J, A);
    }
    // gifts arc from the elves' feet into the back of the sleigh, tumbling once
    for (const g of out.gifts) {
      const u = clamp((L - g.toss) / 0.8), e = smoother(0, 1, u);
      const [hx, hz, hyaw] = g.home, [sx, sy, sz, syaw] = g.slot;
      const grp = g.root.group, s = g.s;
      if (L < g.toss) { grp.position.set(hx, 0, hz); grp.rotation.set(0, hyaw, 0); continue; }
      const cx = lerp(hx, sx, e), cz = lerp(hz, sz, e), cy = lerp(0, sy, e) + 1.15 * Math.sin(Math.PI * u) + s / 2;
      const spin = -TAU * e;
      grp.rotation.set(0, lerp(hyaw, syaw, e), spin);
      const off = new THREE.Vector3(0, s / 2, 0).applyEuler(grp.rotation);
      grp.position.set(cx - off.x, cy - off.y, cz - off.z);
    }
    // reindeer idles: head nods, ear-flick of the antlers, a front hoof paws now and then
    for (const J of out.deer) {
      if (T < 16) continue;
      const ph = A * 0.9 + J.i * 2.1;
      J.head.rotation.z = 0.08 * Math.sin(ph) + 0.05 * Math.max(0, Math.sin(ph * 0.37));
      const paw = Math.max(0, Math.sin(A * 0.7 + J.i * 1.7)) ** 6;
      J.legNF.rotation.z = 0.55 * paw; J.body.position.y = 0.006 * Math.sin(A * 1.3 + J.i); J.body.rotation.z = 0;
      // airborne: a rocking-horse gallop, head forward
      if (out.fly > 0) {
        const f = out.fly, g = A * 9.5 + J.i * 1.3, sg = Math.sin(g), cg = Math.cos(g);
        J.legNF.rotation.z = lerp(J.legNF.rotation.z, 0.75 + 0.35 * sg, f); J.legFF.rotation.z = lerp(J.legFF.rotation.z, 0.55 + 0.35 * cg, f);
        J.legNB.rotation.z = lerp(J.legNB.rotation.z, -0.7 + 0.3 * sg, f); J.legFB.rotation.z = lerp(J.legFB.rotation.z, -0.5 + 0.3 * cg, f);
        J.head.rotation.z = lerp(J.head.rotation.z, -0.18 + 0.05 * sg, f); J.body.rotation.z = lerp(0, 0.06 * sg, f);
      }
      react(J, A);
    }
    // Santa: reins in the near hand, a small sway, a wave on click
    if (T > 15.3) { santa.body.rotation.z = 0.025 * Math.sin(A * 0.8); santa.head.rotation.z = 0.04 * Math.sin(A * 0.6 + 1); }
    if (out.fly > 0) santa.armF.rotation.z = lerp(santa.armF.rotation.z, 2.5 + 0.3 * Math.sin(A * 7), out.fly);
    react(santa, A);
    // birds: unfold, take off and circle the tree above the roofs
    for (const J of out.birds) {
      const u = L - J.fly.t;
      const flap = Math.sin(A * 15 + J.ph);
      if (u <= 0) { J.root.group.position.set(J.home[0], 0, J.home[1]); J.root.group.rotation.set(0, 0, 0); continue; }
      const k = smoother(0, 2.4, u);
      const th = birdTh(J, L) + offK(J, J.fly.t + 2.4, T);
      const px = TX + Math.cos(th) * J.fly.R, pz = TZ + Math.sin(th) * J.fly.R, py = J.fly.y + 0.25 * Math.sin(A * 0.5 + J.ph);
      J.root.group.position.set(lerp(J.home[0], px, k), lerp(0, py, smoother(0, 1.4, u)), lerp(J.home[1], pz, k));
      // face along the circle (counter-clockwise seen from above): local +x along the tangent
      const tx = -Math.sin(th), tz = Math.cos(th);
      J.root.group.rotation.set(0, Math.atan2(tz, tx) * -1, 0.12 * Math.sin(A * 0.9 + J.ph));
      const glide = 0.5 + 0.5 * Math.sin(A * 0.6 + J.ph);
      const amp = 0.75 * (glide > 0.75 ? 0.25 : 1);
      J.wingN.rotation.x = HP - 0.2 + amp * flap; J.wingF.rotation.x = -HP + 0.2 - amp * flap;
    }
  };
  world.ambient.push(life);

  // click reactions: each character has its own little bit of business
  function react(J, A) {
    const r = J.act; if (!r) return;
    const u = A - r.t;
    if (u > 2.2 || u < 0) { J.act = null; return; }
    const e = Math.sin(clamp(u / 0.9) * Math.PI);
    if (J.kind === 'kid') { J.body.position.y += 0.22 * Math.max(0, Math.sin(Math.min(u, 0.6) / 0.6 * Math.PI)); J.armF.rotation.z = lerp(J.armF.rotation.z, 2.6, e); if (!J.carry) J.armN.rotation.z = lerp(J.armN.rotation.z, 2.8, e); }
    else if (J.kind === 'elf') { J.body.position.y += 0.18 * Math.max(0, Math.sin(Math.min(u, 0.7) / 0.7 * Math.PI)); J.SC.rotation.y = TAU * smoother(0, 0.7, u); }
    else if (J.kind === 'skater') { J.SC.rotation.y = TAU * 2 * smoother(0, 1.4, u); J.armN.rotation.z = lerp(J.armN.rotation.z, 3.0, e); J.armF.rotation.z = lerp(J.armF.rotation.z, 2.9, e); }
    else if (J.kind === 'santa') { const w = clamp(u / 2.0); J.armF.rotation.z = lerp(J.armF.rotation.z, 2.7 + 0.35 * Math.sin(u * 11), Math.sin(w * Math.PI)); J.head.rotation.z += 0.08 * Math.sin(u * 5) * (1 - w); }
    else if (J.kind === 'deer') { J.body.rotation.z = 0.32 * Math.sin(clamp(u / 1.1) * Math.PI); J.legNF.rotation.z = 0.9 * e; J.legFF.rotation.z = 0.7 * e; J.head.rotation.z += 0.3 * e; }
  }
  // the sleigh and its load: a click takes the team up for a flight round the village (see interact.js)
  world.click(sRoot.group, () => 'sleigh', 'sleigh');
  for (const g of out.gifts) world.click(g.root.group, () => 'sleigh', 'sleigh');
  const hit = J => world.click(J.S, A => { J.act = { t: A }; return J.kind; }, J.kind);
  [...out.kids, ...out.elves, ...out.skaters, ...out.deer, santa].forEach(hit);
  out.atlas = at;
  return out;
}
