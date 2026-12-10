// The landscape wave (10–14.5 s): pines that stand up and fan open, the hero tree (an accordion of
// pleated cone tiers pulled up by its top), the paper river and its arched bridge, fences,
// benches, bushes, lanterns, signposts, the ice rink, the snowman, the market stalls and the gift boxes.
// Every piece starts lying on the sheet where it was printed and moves only by hinges.
import * as THREE from 'three';
import { card, Atlas, U } from './paper.js';
import { C, shade, planks, stripes, bow, starPts, wash } from './print.js';
import { rng, rect, circlePts, catmull, lerp, clamp, DEG, smooth } from './util.js';
import { RIVER, RIVER_W, RINK } from './ground.js';

const HP = Math.PI / 2;
const LIE = HP - 0.012; // a whisker off flat so stacked cards never z-fight

// ---------- shared mechanisms ----------
// A piece hinged on its base line (local x) that lies on its back toward +z, printed face down, and
// stands up. `under` lifts the hinge while flat by the thickness of fins folded beneath it.
function stander(world, root, { t0, w = 'panel' }) {
  const S = new THREE.Group(); root.group.add(S);
  S.userData.under = 0;
  const d = world.build.driver({ t0, w });
  world.build.on(() => { S.rotation.x = LIE * (1 - d.v); S.position.y = S.userData.under * clamp(1 - d.v * 1.8, 0, 1); });
  return { S, d };
}
const travel = f => (Math.abs(f.deg) <= 90 ? Math.abs(f.deg) : 180 - Math.abs(f.deg));
// Radial fan: a full main card plus half-cards hinged on its spine (local y). While flat each fin lies
// folded on the main card on the side it opens toward; the outermost layer opens first.
function fan(world, parent, at, { outline, halfOutline, paint, paintFin, key, finKey, angles, t0, t = 0.026, gap = 0.08, glowT }) {
  const B = world.build, ft = t * 0.8;
  const main = card(at, { outline, paint, key, t, glowT });
  main.position.z = t / 2;
  parent.add(main);
  const groups = {};
  const fins = angles.map((deg, idx) => {
    const f = { deg, idx, side: deg > 0 ? -1 : 1, half: Math.abs(deg) <= 90 ? 0 : 1 };
    (groups[f.side + ':' + f.half] = groups[f.side + ':' + f.half] || []).push(f);
    return f;
  });
  let layersA = 0;
  for (const k in groups) {
    const g = groups[k].sort((a, b) => travel(a) - travel(b));
    g.forEach((f, i) => { f.layer = i; });
    if (g[0].side > 0) layersA = Math.max(layersA, g.length);
  }
  fins.slice().sort((a, b) => b.layer - a.layer || a.idx - b.idx).forEach((f, i) => { f.t = t0 + i * gap; });
  for (const f of fins) {
    const F = new THREE.Group(); parent.add(F);
    const m = card(at, { outline: halfOutline, paint: paintFin || paint, key: finKey, t: ft, cut: false, glowT });
    m.position.z = ft / 2; F.add(m);
    const folded = f.half ? Math.sign(f.deg) * Math.PI : 0, target = f.deg * DEG;
    const off = f.side * (t / 2 + (f.layer + 0.5) * ft + 0.002);
    const d = B.driver({ t0: f.t, w: 'flap' });
    B.on(() => { F.rotation.y = folded + (target - folded) * d.v; F.position.z = off * (1 - smooth(0, 0.45, d.v)); });
  }
  return { main, under: t / 2 + layersA * ft + 0.004, backZ: -(t / 2 + 2 * ft + 0.004) };
}

// ---------- pines ----------
function pineProfile(h, w, tiers, seed) {
  const r = rng(seed);
  const trunkH = h * 0.1, tw = w * 0.08;
  const tierH = (h - trunkH) / (tiers - 0.35);
  const right = [[0, h]];
  for (let k = tiers - 1; k >= 0; k--) {
    const yb = trunkH + k * tierH * 0.92;
    const wk = w * (0.38 + 0.62 * (1 - k / tiers)) * (0.95 + r() * 0.07);
    const inner = wk * 0.42;
    if (k < tiers - 1) right.push([inner, yb + tierH * 0.95]);
    right.push([wk * 0.96, yb + 0.08], [wk, yb - 0.03]);
    // the hem of the tier: three soft scallops back toward the trunk
    for (let s = 1; s <= 3; s++) {
      const x0 = lerp(wk, inner * 0.8, (s - 1) / 3), x1 = lerp(wk, inner * 0.8, s / 3);
      for (let q = 1; q <= 4; q++) right.push([lerp(x0, x1, q / 4), yb - 0.03 - Math.sin((q / 4) * Math.PI) * 0.06 * (1 - s / 5) + (q === 4 ? 0.05 : 0)]);
    }
  }
  right.push([tw, trunkH], [tw, 0], [0, 0]);
  const full = [...right.slice(0, -1), ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  return { full, half: right, trunkH, tierH, tiers, w, h };
}
const PINE_TONES = [['#486650', '#5d7c62', '#7f9c7c'], ['#55755f', '#6f8f72', '#8fac8c'], ['#4a6a5a', '#668a74', '#88a892']];
function paintPine(P, tone) {
  const greens = PINE_TONES[tone];
  return p => {
    const { h, w, tiers, trunkH, tierH } = P;
    p.rect(-w * 0.12, 0, w * 0.24, trunkH + 0.1, C.woodD, { ink: false });
    p.rect(-w * 1.1, trunkH * 0.6, w * 2.2, h, greens[1], { ink: false });
    p.tex(g => {
      for (let k = 0; k < tiers; k++) {
        const yb = trunkH + k * tierH * 0.92, yt = yb + tierH;
        const gr = g.createLinearGradient(0, yb - 0.1, 0, yt);
        gr.addColorStop(0, greens[0]); gr.addColorStop(0.55, greens[1]); gr.addColorStop(1, greens[2]);
        g.fillStyle = gr; g.fillRect(-w * 1.1, yb - 0.12, w * 2.2, tierH + 0.1);
        g.strokeStyle = shade(greens[0], -0.18); g.lineWidth = 0.016; g.globalAlpha = 0.5;
        for (let i = -14; i <= 14; i++) { const x = (i / 14) * w; g.beginPath(); g.moveTo(x * 0.25, yt - 0.06); g.lineTo(x, yb + 0.06); g.stroke(); }
        g.globalAlpha = 1;
      }
    });
    for (let k = 0; k < tiers; k++) {
      const yb = trunkH + k * tierH * 0.92, wk = w * (0.38 + 0.62 * (1 - k / tiers));
      // snow lying on the tier's shoulders, heavier toward the tips
      p.path(g => {
        g.moveTo(-wk * 1.06, yb);
        g.quadraticCurveTo(-wk * 0.5, yb + tierH * 0.5, 0, yb + tierH * 0.64);
        g.quadraticCurveTo(wk * 0.5, yb + tierH * 0.5, wk * 1.06, yb);
        g.lineTo(wk * 0.88, yb + 0.1); g.quadraticCurveTo(wk * 0.45, yb + tierH * 0.32, 0, yb + tierH * 0.45);
        g.quadraticCurveTo(-wk * 0.45, yb + tierH * 0.32, -wk * 0.88, yb + 0.1); g.closePath();
      }, C.snow, { ink: false });
    }
    p.ink(() => { for (let k = 1; k < tiers; k++) { const yb = trunkH + k * tierH * 0.92; p.line([[-w * 0.35, yb + 0.1], [w * 0.35, yb + 0.1]], '', 0); } });
    p.grain(-w, 0, w * 2, h, 0.12);
  };
}
export function pine(world, at, { name, x, z, h = 3, lie = 0, t0, inkT, cutT, seed = 1, variant = 0, slim = 0.36 }) {
  const w = h * slim;
  const root = world.root(name, { x, z, rot: lie, inkT, cutT });
  root.riseT = t0;
  const tone = variant % 3;
  const P = pineProfile(h, w, h > 3.1 ? 5 : 4, 300 + tone);
  const { S } = stander(world, root, { t0, w: h > 3.1 ? 'wall' : 'panel' });
  const sway = new THREE.Group(); S.add(sway);
  const key = `pine${tone}-${h.toFixed(1)}-${slim}`;
  const f = fan(world, sway, at, { outline: P.full, halfOutline: P.half, paint: paintPine(P, tone), key, finKey: key + 'h', angles: [45, 90, 135, -45, -90, -135], t0: t0 + 0.42, gap: 0.07 });
  S.userData.under = f.under;
  world.fold(S, [0, 0.05, 0], [0, h - 0.1, 0], inkT + 0.4);
  const ph = seed * 1.7;
  world.ambient.push((A, T) => {
    const k = clamp((T - t0 - 2) / 2);
    sway.rotation.z = 0.6 * DEG * Math.sin(A * 0.55 + ph) * k;
    sway.rotation.x = 0.35 * DEG * Math.sin(A * 0.43 + ph * 1.3) * k;
  });
  return { root, sway };
}

// ---------- the hero tree: pleated cone tiers on an accordion spine ----------
function heroTree(world, at, { x, z, t0 }) {
  const B = world.build;
  const root = world.root('heroTree', { x, z, inkT: 3.4, cutT: 5.15, sweep: [0, -1] });
  root.riseT = t0;
  const g = root.group;
  const N = 9, alpha = Math.PI / N;
  // rigid pleats: with mountain creases dipping φm, the valley dip that keeps every panel flat
  const valleyFor = phiM => {
    const A = Math.cos(phiM) * Math.cos(alpha), Bq = Math.sin(phiM), r = Math.hypot(A, Bq);
    return Math.atan2(Bq, A) + Math.acos(clamp(Math.cos(alpha) / r, -1, 1));
  };
  const PHI_M = 0.7;
  const RS = [1.85, 1.58, 1.32, 1.08, 0.86, 0.66, 0.46];
  const TIERS = RS.map(R => ({ R, y: 4.3 - 1.3 * R }));
  const n = TIERS.length, TT = 0.024, SP = 0.05;
  const flatY = k => 0.034 + TT + k * SP; // top face of tier k while flat
  const greens = ['#4f7058', '#5a7d62', '#66896c', '#729476', '#7f9f80', '#8cab8a', '#9ab796'];
  const bulbs = ['#ffd27a', '#ff9a74', '#ffe6a8', '#a9d4ff', '#ffc25a'];
  const tiers = TIERS.map((tr, k) => {
    const T0 = new THREE.Group(); g.add(T0);
    const panels = [];
    for (let i = 0; i < 2 * N; i++) {
      const R = tr.R * (i % 2 ? 0.985 : 1);
      const outline = [[0, 0]];
      for (let s = 0; s <= 7; s++) { const a = (s / 7) * alpha, sc = 1 - 0.06 * Math.sin((s / 7) * Math.PI); outline.push([Math.cos(a) * R * sc, Math.sin(a) * R * sc]); }
      const c0 = greens[k], c1 = shade(greens[k], i % 2 ? 0.12 : -0.1);
      const m = card(at, {
        outline, t: TT, jitter: 0.003, key: `tier${k}-${i % 2}`,
        paint: p => {
          p.rect(-0.2, -0.2, R + 0.4, R + 0.4, c0, { ink: false });
          p.tex(gg => {
            const gr = gg.createLinearGradient(0, 0, R * Math.cos(alpha / 2), R * Math.sin(alpha / 2));
            gr.addColorStop(0, shade(c0, -0.22)); gr.addColorStop(1, c1); gg.fillStyle = gr; gg.fillRect(-0.2, -0.2, R + 0.4, R + 0.4);
            gg.strokeStyle = shade(c0, -0.25); gg.lineWidth = 0.012; gg.globalAlpha = 0.5;
            for (let q = 0; q < 6; q++) { const a = ((q + 0.5) / 6) * alpha; gg.beginPath(); gg.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2); gg.lineTo(Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97); gg.stroke(); }
            gg.globalAlpha = 1;
            gg.fillStyle = C.snow; gg.beginPath();
            for (let q = 0; q <= 10; q++) { const a = (q / 10) * alpha; gg.lineTo(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02); }
            for (let q = 10; q >= 0; q--) { const a = (q / 10) * alpha, dd = R * (0.84 + 0.05 * Math.sin(q * 1.7 + k)); gg.lineTo(Math.cos(a) * dd, Math.sin(a) * dd); }
            gg.fill();
            gg.fillStyle = C.goldL;
            for (let q = 0; q < 5; q++) { const a = ((q + 0.5) / 5) * alpha; gg.beginPath(); gg.arc(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62, 0.016, 0, 7); gg.fill(); }
          });
          const a = alpha * 0.5, bx = Math.cos(a) * R * 0.72, by = Math.sin(a) * R * 0.72;
          p.circle(bx, by, 0.046, '#fff3d0');
          p.glow(gg => { gg.fillStyle = bulbs[(i + k) % bulbs.length]; gg.beginPath(); gg.arc(bx, by, 0.058, 0, 7); gg.fill(); });
          p.grain(-0.1, -0.1, R + 0.2, R + 0.2, 0.1);
        },
        glowT: 20.2 + k * 0.42 + (i % 3) * 0.06,
      });
      const holder = new THREE.Group(); holder.add(m); T0.add(holder);
      panels.push({ holder, i });
    }
    return { T0, panels, tr, k };
  });

  // accordion spacers: two crossed Z-folded ribbons between neighbouring tiers (j = 0: ground → tier 0, the trunk)
  const spacers = TIERS.map((tr, j) => {
    const dd = tr.y - TT - (j ? TIERS[j - 1].y : 0) - 0.012;
    const ell = dd / (2 * Math.sin(55 * DEG));
    const sw = j ? 0.14 : 0.22;
    const ribbons = [0, 1].map(s => {
      const G = new THREE.Group(); G.rotation.y = s * HP + j * 0.6; g.add(G);
      return [0, 1].map(() => {
        const m = card(at, { outline: rect(0, -sw / 2, ell, sw / 2), t: 0.01, jitter: 0.002, key: `spacer${j}`, print: false,
          paint: p => { p.rect(-0.1, -0.2, ell + 0.2, 0.4, j ? '#6f5a44' : C.woodD); p.grain(-0.1, -0.2, ell + 0.2, 0.4, 0.15); } });
        m.rotation.x = HP; m.position.y = -0.005;
        const H = new THREE.Group(); H.add(m); G.add(H);
        return H;
      });
    });
    return { ell, ribbons, max: 2 * ell * 0.985 };
  });

  // star: two slotted gold cards; it lies on the top tier, stands, then the second card opens
  const starG = new THREE.Group(); g.add(starG);
  const sp = starPts(0, 0.42, 0.44, 0.2, 5);
  const starArt = p => {
    p.poly(sp, C.gold);
    p.tex(gg => { const gr = gg.createRadialGradient(0, 0.42, 0, 0, 0.42, 0.45); gr.addColorStop(0, C.goldL); gr.addColorStop(1, C.goldD); gg.fillStyle = gr; gg.beginPath(); sp.forEach((q, i) => (i ? gg.lineTo(...q) : gg.moveTo(...q))); gg.closePath(); gg.fill(); });
    p.glow(gg => { gg.fillStyle = '#ffd890'; gg.beginPath(); sp.forEach((q, i) => (i ? gg.lineTo(...q) : gg.moveTo(...q))); gg.closePath(); gg.fill(); });
  };
  const star1 = card(at, { outline: sp, t: 0.035, paint: starArt, key: 'star', glowT: 23.0 });
  star1.position.z = 0.0175; starG.add(star1);
  const star2H = new THREE.Group(); starG.add(star2H);
  const star2 = card(at, { outline: sp, t: 0.035, paint: starArt, key: 'star', glowT: 23.0, cut: false });
  star2.position.z = 0.0175; star2H.add(star2);

  // mountain creases (ridges) sit at world azimuth -2jα
  const ridgeAz = j => -2 * j * alpha;
  // baubles: folded under the tier rims, they swing down to hang from the ridge tips
  const baubles = [];
  const bcol = [C.red, C.gold, C.blue, C.redL, C.goldL];
  for (let k = 0; k < n - 1; k++) {
    const cnt = 5 - Math.floor(k / 2);
    for (let i = 0; i < cnt; i++) {
      const az = ridgeAz(Math.round((i * N) / cnt + k * 1.3) % N);
      const col = bcol[(i + k) % bcol.length];
      const G = new THREE.Group(); G.rotation.y = -az + HP; g.add(G);
      const disc = [...circlePts(0, -0.14, 0.11, 18), [0.015, -0.025], [-0.015, -0.025]];
      const art = p => { p.circle(0, -0.14, 0.12, col); p.tex(gg => { const gr = gg.createRadialGradient(-0.03, -0.11, 0, 0, -0.14, 0.12); gr.addColorStop(0, shade(col, 0.45)); gr.addColorStop(1, shade(col, -0.2)); gg.fillStyle = gr; gg.beginPath(); gg.arc(0, -0.14, 0.12, 0, 7); gg.fill(); gg.strokeStyle = C.goldL; gg.lineWidth = 0.012; gg.beginPath(); gg.moveTo(-0.11, -0.14); gg.lineTo(0.11, -0.14); gg.stroke(); }); p.rect(-0.025, -0.04, 0.05, 0.03, C.goldD); };
      const hinge = new THREE.Group(); G.add(hinge);
      const a1 = card(at, { outline: disc, t: 0.016, paint: art, key: 'bauble' + col, print: false });
      a1.position.z = 0.008; hinge.add(a1);
      const a2H = new THREE.Group(); hinge.add(a2H);
      const a2 = card(at, { outline: disc, t: 0.016, paint: art, key: 'bauble' + col, print: false });
      a2.position.z = 0.008; a2H.add(a2);
      baubles.push({ G, hinge, a2H, az, k, d: B.driver({ t0: t0 + 2.3 + k * 0.12 + i * 0.05, w: 'tiny' }) });
    }
  }
  // bows: printed on the exposed ring of the three lower tiers, lying outward on a ridge, they flip up
  const bows = [];
  const bowOutline = [[-0.03, 0], [0.03, 0], [0.05, 0.04], [0.16, 0.0], [0.15, 0.16], [0.03, 0.1], [0, 0.13], [-0.03, 0.1], [-0.15, 0.16], [-0.16, 0], [-0.05, 0.04]];
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 3; i++) {
      const az = ridgeAz((i * 3 + k * 2 + 1) % N);
      const G = new THREE.Group(); g.add(G);
      const E = new THREE.Group(); G.add(E);
      const H = new THREE.Group(); E.add(H);
      const bo = card(at, { outline: bowOutline, t: 0.014, key: 'treebow', paint: p => { bow(p, 0, 0.08, 0.13, C.red); p.rect(-0.03, 0, 0.06, 0.08, C.redD); } });
      H.add(bo);
      bows.push({ G, E, H, az, k, rho: RS[k + 1] + 0.03, d: B.driver({ t0: t0 + 2.05 + k * 0.1 + i * 0.08, w: 'tiny' }) });
    }
  }

  // drivers: the top tier is pulled up; every tier below hangs from it until its own spring sets it
  const dTop = B.driver({ t0, w: 'slow', hz: 0.55, zeta: 0.74 });
  const dLift = TIERS.map((_, k) => (k === n - 1 ? dTop : B.driver({ t0: t0 + 0.55 + (n - 2 - k) * 0.1, w: 'slow', hz: 0.75, zeta: 0.7 })));
  const dCone = TIERS.map((_, k) => B.driver({ t0: t0 + 0.15 + (n - 1 - k) * 0.11, w: 'panel', hz: 1.0, zeta: 0.66, latch: 0.4 }));
  const dStar = B.driver({ t0: t0 + 1.2, w: 'flap' });
  const dStarOpen = B.driver({ t0: t0 + 3.0, w: 'flap' });
  const a = new THREE.Vector3(), b2 = new THREE.Vector3(), nn = new THREE.Vector3(), yv = new THREE.Vector3(), M = new THREE.Matrix4();
  const cDir = (az, phi, out) => out.set(Math.cos(az) * Math.cos(phi), -Math.sin(phi), Math.sin(az) * Math.cos(phi));
  const ys = new Array(n), st = new Array(n);
  B.on(() => {
    for (let k = n - 1; k >= 0; k--) {
      const own = lerp(flatY(k), TIERS[k].y, dLift[k].v);
      const pulled = k < n - 1 ? ys[k + 1] - TT - 0.012 - spacers[k + 1].max : -1e9;
      ys[k] = Math.max(own, pulled, flatY(k));
    }
    let prevV = 0;
    for (let k = 0; k < n; k++) {
      const R = TIERS[k].R;
      let phiM = PHI_M * clamp(dCone[k].v, 0, 1.06), phiV = valleyFor(phiM);
      // a tier can only droop as far as the tier (or the sheet) beneath it allows
      const maxDip = k ? ys[k] - ys[k - 1] + R * Math.sin(prevV) - 0.012 : ys[0] - 0.035;
      if (R * Math.sin(phiV) > maxDip) {
        const pv = Math.asin(clamp(maxDip / R, 0, 1));
        let lo = 0, hi = phiM;
        for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (valleyFor(mid) > pv) hi = mid; else lo = mid; }
        phiM = lo; phiV = valleyFor(lo);
      }
      st[k] = { y: ys[k], phiM, phiV };
      prevV = phiV;
      const { T0, panels } = tiers[k];
      T0.position.y = ys[k];
      for (const { holder, i } of panels) {
        const p0 = i % 2 === 0 ? phiM : phiV, p1 = i % 2 === 0 ? phiV : phiM;
        cDir(-i * alpha, p0, a); cDir(-(i + 1) * alpha, p1, b2);
        nn.crossVectors(a, b2).normalize();
        yv.crossVectors(nn, a).normalize();
        M.makeBasis(a, yv, nn);
        holder.quaternion.setFromRotationMatrix(M);
      }
    }
    spacers.forEach(({ ell, ribbons }, j) => {
      const yb = (j ? ys[j - 1] : 0) + 0.006, yt = ys[j] - TT - 0.006;
      const dd = Math.max(0.002, yt - yb), psi = Math.asin(clamp(dd / (2 * ell), 0, 0.999));
      for (const [s0, s1] of ribbons) {
        s0.position.set(0, yb, 0); s0.rotation.z = psi;
        s1.position.set(ell * Math.cos(psi), yb + ell * Math.sin(psi), 0); s1.rotation.z = Math.PI - psi;
      }
    });
    starG.position.y = ys[n - 1] + 0.018;
    starG.rotation.x = LIE * (1 - dStar.v);
    star2H.rotation.y = HP * clamp(dStarOpen.v, 0, 1.08);
    star2H.position.z = -0.036 * (1 - smooth(0, 0.4, dStarOpen.v));
    for (const o of baubles) {
      const s = st[o.k], R = TIERS[o.k].R * 0.97;
      o.G.position.set(Math.cos(o.az) * R * Math.cos(s.phiM), s.y - R * Math.sin(s.phiM) - 0.01, Math.sin(o.az) * R * Math.cos(s.phiM));
      o.G.visible = o.d.v > 0.001;
      const v = clamp(o.d.v, 0, 1.1);
      o.hinge.rotation.x = HP * (1 - v);
      o.a2H.rotation.y = HP * v;
      o.a2H.position.z = -0.018 * (1 - smooth(0, 0.4, v));
    }
    for (const o of bows) {
      const s = st[o.k];
      o.G.position.set(Math.cos(o.az) * o.rho * Math.cos(s.phiM), s.y - o.rho * Math.sin(s.phiM), Math.sin(o.az) * o.rho * Math.cos(s.phiM));
      o.G.rotation.y = -o.az + HP;
      o.E.rotation.x = s.phiM;
      o.H.rotation.x = LIE * (1 - clamp(o.d.v, 0, 1.1)) - 0.1 * clamp(o.d.v, 0, 1);
    }
  });
  // baubles turn on their threads, catching the light (they ease still again if the build rewinds)
  world.ambient.push((A, T) => {
    if (T < 19.5) return;
    const k = clamp((T - 19.5) / 3);
    baubles.forEach(({ hinge }, i) => { hinge.rotation.y = k * 0.75 * Math.sin(A * (0.55 + (i % 3) * 0.12) + i * 1.9); });
  });
  // the lights: a click changes the pattern (steady, twinkle, chase, breathe), crossfading on the bulbs
  // and on a warm light inside the tree that throws the pattern onto the plaza
  const MODES = ['Steady glow', 'Twinkling lights', 'Chasing lights', 'Slow breathing lights'];
  const ls = { from: 0, to: 0, t: -1e9 };
  world.click(g, A => { ls.from = ls.to; ls.to = (ls.to + 1) % MODES.length; ls.t = A; return { kind: 'tree', text: MODES[ls.to] }; }, 'tree');
  const fade = A => smooth(ls.t, ls.t + 0.9, A);
  world.ambient.push(A => U.uTree.value.set(ls.from, ls.to, fade(A), 0));
  const avg = (m, A) => (m === 0 ? 1 : m === 1 ? 0.82 + 0.1 * Math.sin(A * 3.1) : m === 2 ? 0.55 + 0.3 * Math.sin(A * 4.2) : 0.4 + 0.8 * (0.5 + 0.5 * Math.sin(A * 1.7)));
  const TL = new THREE.PointLight('#ffc477', 0, 8.5, 1.7); TL.position.set(0, 2.2, 0); g.add(TL);
  world.lamps.push({ light: TL, glowT: 20.6, power: 4.2, mod: A => lerp(avg(ls.from, A), avg(ls.to, A), fade(A)) });
  return { root, tiers, starG, star: [star1, star2], baubles };
}

// ---------- fences: a picket card with rails, hinged on its foot ----------
function fenceShape(n, pick, gap, h) {
  const L = n * (pick + gap) - gap;
  const o = [[-L / 2, 0], [L / 2, 0]];
  for (let i = n - 1; i >= 0; i--) {
    const x0 = -L / 2 + i * (pick + gap), x1 = x0 + pick;
    o.push([x1, h * 0.84], [(x0 + x1) / 2, h], [x0, h * 0.84]);
    if (i > 0) o.push([x0, h * 0.62], [x0 - gap, h * 0.62]);
  }
  const holes = [];
  for (let i = 0; i < n - 1; i++) { const x0 = -L / 2 + i * (pick + gap) + pick; holes.push(rect(x0, h * 0.16, x0 + gap, h * 0.48)); }
  return { outline: o, holes, L };
}
function fence(world, at, { name, x, z, yaw, len = 1.6, h = 0.6, t0, inkT, cutT, color = C.cream, lie = 1 }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const pick = 0.13, gap = 0.08;
  const n = Math.max(2, Math.round((len + gap) / (pick + gap)));
  const { outline, holes, L } = fenceShape(n, pick, gap, h);
  const S = new THREE.Group(); root.group.add(S);
  const m = card(at, {
    outline, holes, t: 0.03, key: `fence${n}-${color}-${h}`, keep: (_, y) => y < 0.02,
    paint: p => {
      planks(p, -L / 2 - 0.1, 0, L + 0.2, h + 0.1, color, { n, vertical: true, seed: 3 });
      for (let i = 0; i < n; i++) { const x0 = -L / 2 + i * (pick + gap); p.path(g => { g.moveTo(x0 - 0.01, h * 0.83); g.lineTo(x0 + pick / 2, h + 0.03); g.lineTo(x0 + pick + 0.01, h * 0.83); g.lineTo(x0 + pick, h * 0.78); g.lineTo(x0, h * 0.78); g.closePath(); }, C.snow, { ink: false }); }
      p.rect(-L / 2, h * 0.56, L, 0.06, C.snow, { ink: false });
    },
  });
  if (lie < 0) m.rotation.y = Math.PI;
  S.add(m);
  const d = world.build.driver({ t0, w: 'flap' });
  world.build.on(() => { S.rotation.x = lie * LIE * (1 - d.v); });
  return root;
}

// ---------- lanterns: a crossed post-and-lamp card with a glowing pane and a pennant ----------
function lampOutline(h) { return [[-0.05, 0], [0.05, 0], [0.045, h - 0.42], [0.2, h - 0.37], [0.17, h - 0.02], [0.24, h], [0, h + 0.2], [-0.24, h], [-0.17, h - 0.02], [-0.2, h - 0.37], [-0.045, h - 0.42]]; }
function lampHalf(h) { return [[0, h + 0.2], [0.24, h], [0.17, h - 0.02], [0.2, h - 0.37], [0.045, h - 0.42], [0.05, 0], [0, 0]]; }
function lantern(world, at, { name, x, z, yaw, t0, inkT, cutT, glowT, flag = C.red, h = 2.15 }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const { S } = stander(world, root, { t0, w: 'panel' });
  const art = p => {
    p.rect(-0.3, 0, 0.6, h + 0.3, C.navy, { ink: false });
    p.tex(g => { g.fillStyle = shade(C.navy, 0.22); g.fillRect(-0.02, 0, 0.022, h - 0.4); });
    p.rect(-0.13, h - 0.33, 0.26, 0.28, C.glass);
    p.tex(g => { const gr = g.createRadialGradient(0, h - 0.2, 0, 0, h - 0.2, 0.18); gr.addColorStop(0, '#fff1c4'); gr.addColorStop(1, C.glassD); g.fillStyle = gr; g.fillRect(-0.13, h - 0.33, 0.26, 0.28); g.fillStyle = C.navy; g.fillRect(-0.012, h - 0.33, 0.024, 0.28); });
    p.glow(g => { g.fillStyle = '#fff'; g.fillRect(-0.13, h - 0.33, 0.26, 0.28); });
    p.path(g => { g.moveTo(-0.26, h - 0.01); g.quadraticCurveTo(0, h + 0.32, 0.26, h - 0.01); g.lineTo(0.2, h + 0.04); g.quadraticCurveTo(0, h + 0.16, -0.2, h + 0.04); g.closePath(); }, C.snow, { ink: false });
  };
  const f = fan(world, S, at, { outline: lampOutline(h), halfOutline: lampHalf(h), paint: art, key: 'lamp' + h, finKey: 'lamph' + h, angles: [90, -90], t0: t0 + 0.4, t: 0.03, glowT });
  S.userData.under = f.under;
  // pennant: folded back across the post, it swings out
  const FG = new THREE.Group(); FG.position.set(0.03, h * 0.62, f.backZ - 0.012); S.add(FG);
  const fm = card(at, { outline: [[0, 0], [0.42, 0.05], [0.34, 0.2], [0.42, 0.35], [0, 0.4]], t: 0.018, key: 'flag' + flag,
    paint: p => { p.rect(-0.1, -0.1, 0.7, 0.6, flag); p.poly([[0.07, 0.12], [0.2, 0.2], [0.07, 0.28]], C.cream); p.grain(-0.1, -0.1, 0.7, 0.6, 0.1); } });
  fm.position.z = 0.009; FG.add(fm);
  const d = world.build.driver({ t0: t0 + 0.95, w: 'tiny' });
  world.build.on(() => { FG.rotation.y = Math.PI * (1 - d.v) - 0.25 * d.v; });
  const tW = t0 + 0.95 + 1.2;
  world.ambient.push((A, T) => { const k = clamp((T - tW) / 1.5); if (k > 0) FG.rotation.y = Math.PI * (1 - d.v) - 0.25 * d.v + 0.12 * k * Math.sin(A * 1.3 + x); });
  const L = new THREE.PointLight('#ffb35e', 0, 5.5, 1.7); L.position.set(0, h - 0.2, 0.25); S.add(L);
  world.lamps.push({ light: L, glowT, power: 2.2 });
  return root;
}

// ---------- bushes ----------
function bush(world, at, { name, x, z, yaw, w = 0.55, h = 0.48, t0, inkT, cutT }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const { S } = stander(world, root, { t0, w: 'flap' });
  const arc = [];
  for (let i = 1; i < 24; i++) { const a = (i / 24) * Math.PI, r = 1 + 0.08 * Math.sin(i * 2.3); arc.push([Math.cos(a) * w * r, Math.sin(a) * h * r]); }
  const full = [[-w, 0], [w, 0], ...arc];
  const half = [[0, 0], [w, 0], ...arc.filter(([a]) => a > 1e-6), [0, h * (1 + 0.08 * Math.sin(12 * 2.3))]];
  const art = p => {
    p.rect(-w, 0, w * 2, h * 1.2, C.pine, { ink: false });
    p.tex(g => { const r = rng(4); for (let i = 0; i < 40; i++) { g.fillStyle = [C.pineD, C.pineL, C.sageD][i % 3]; g.beginPath(); g.ellipse((r() - 0.5) * w * 2, r() * h, 0.08, 0.05, r() * 3, 0, 7); g.fill(); } for (let i = 0; i < 9; i++) { g.fillStyle = C.berry; g.beginPath(); g.arc((r() - 0.5) * w * 1.6, 0.1 + r() * h * 0.8, 0.035, 0, 7); g.fill(); } });
    p.path(g => { g.moveTo(-w * 0.9, h * 0.45); g.quadraticCurveTo(0, h * 1.25, w * 0.9, h * 0.45); g.quadraticCurveTo(0, h * 0.9, -w * 0.9, h * 0.45); }, C.snow, { ink: false });
  };
  const key = `bush${w.toFixed(2)}${h.toFixed(2)}`;
  const f = fan(world, S, at, { outline: full, halfOutline: half, paint: art, key, finKey: key + 'h', angles: [60, 120, -60, -120], t0: t0 + 0.3, gap: 0.06, t: 0.025 });
  S.userData.under = f.under;
  return root;
}

// ---------- benches: back rises, end frames stand, the seat swings down level ----------
function bench(world, at, { name, x, z, yaw, t0, inkT, cutT }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const B = world.build;
  const L = 1.25, seatH = 0.36, seatD = 0.36, backH = 0.78, t = 0.03;
  const BG = new THREE.Group(); BG.position.z = -seatD / 2; root.group.add(BG);
  const back = card(at, { outline: rect(-L / 2, 0, L / 2, backH), t, key: 'benchback', keep: (_, y) => y < 0.02,
    paint: p => { planks(p, -L / 2, 0, L, backH, C.wood, { n: 5, seed: 9 }); p.rect(-L / 2, backH - 0.05, L, 0.06, C.snow, { ink: false }); } });
  BG.add(back);
  const SG = new THREE.Group(); SG.position.y = seatH; BG.add(SG);
  const seat = card(at, { outline: rect(-L / 2, -seatD, L / 2, 0), t, key: 'benchseat',
    paint: p => { planks(p, -L / 2, -seatD, L, seatD, C.woodL, { n: 3, seed: 10 }); p.path(g => { g.moveTo(-L / 2 + 0.1, -seatD + 0.06); g.quadraticCurveTo(0, -0.12, L / 2 - 0.2, -seatD + 0.06); g.lineTo(L / 2 - 0.2, -seatD + 0.02); g.lineTo(-L / 2 + 0.1, -seatD + 0.02); g.closePath(); }, C.snow, { ink: false }); } });
  seat.position.z = t + 0.002; SG.add(seat);
  const prof = [[-seatD / 2 - 0.02, 0], [-seatD / 2 + 0.07, 0], [-seatD / 2 + 0.07, seatH - 0.06], [seatD / 2 - 0.07, seatH - 0.06], [seatD / 2 - 0.07, 0], [seatD / 2 + 0.02, 0],
    [seatD / 2 + 0.02, seatH + 0.2], [seatD / 2 - 0.04, seatH + 0.24], [-seatD / 2 + 0.02, seatH + 0.14], [-seatD / 2 - 0.06, backH - 0.06], [-seatD / 2 - 0.12, backH - 0.04]];
  const ends = [-1, 1].map(s => {
    const EG = new THREE.Group(); EG.position.x = s * (L / 2 + 0.025); EG.rotation.y = -HP; root.group.add(EG);
    const I = new THREE.Group(); EG.add(I);
    const m = card(at, { outline: prof, t: 0.03, key: 'benchend', keep: (_, y) => y < 0.02, paint: p => p.rect(-0.5, 0, 1, 1, C.navy) });
    m.position.z = s > 0 ? 0.03 : 0; I.add(m);
    return { I, s };
  });
  const dB = B.driver({ t0, w: 'panel' }), dE = B.driver({ t0: t0 + 0.22, w: 'flap' }), dS = B.driver({ t0: t0 + 0.6, w: 'flap', latch: 0.2 });
  B.on(() => {
    BG.rotation.x = -LIE * (1 - dB.v) - 0.12 * dB.v;
    SG.rotation.x = -HP * clamp(dS.v, 0, 1.03) + 0.12 * dB.v * clamp(dS.v, 0, 1);
    for (const { I, s } of ends) I.rotation.x = -s * LIE * (1 - dE.v);
  });
  return root;
}

// ---------- signposts: arrows folded behind the post swing out ----------
function signpost(world, at, { name, x, z, yaw, t0, inkT, cutT, labels }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const { S } = stander(world, root, { t0, w: 'panel' });
  const post = card(at, { outline: [[-0.06, 0], [0.06, 0], [0.06, 1.75], [0, 1.85], [-0.06, 1.75]], t: 0.04, key: 'spost',
    paint: p => { planks(p, -0.1, 0, 0.2, 1.9, C.wood, { n: 1, vertical: true }); p.path(g => { g.moveTo(-0.07, 1.74); g.lineTo(0, 1.88); g.lineTo(0.07, 1.74); g.closePath(); }, C.snow, { ink: false }); } });
  post.position.z = 0.02; S.add(post);
  labels.forEach((lab, i) => {
    const dir = i % 2 ? -1 : 1, w = 0.95;
    const AG = new THREE.Group(); AG.position.set(0, 1.45 - i * 0.36, -(0.02 + 0.017 + i * 0.033)); S.add(AG);
    const outline = dir > 0 ? [[0, -0.12], [w - 0.15, -0.12], [w, 0], [w - 0.15, 0.12], [0, 0.12]] : [[0, -0.12], [-w + 0.15, -0.12], [-w, 0], [-w + 0.15, 0.12], [0, 0.12]];
    const m = card(at, { outline, t: 0.03, paint: p => { p.rect(-w, -0.2, w * 2, 0.4, i % 2 ? C.red : C.sageD); p.text(lab, dir * (w / 2 - 0.05), -0.01, 0.15, C.cream, { font: 'Inter, sans-serif', weight: 600 }); p.rect(-w, 0.09, w * 2, 0.04, C.snow, { ink: false }); } });
    m.position.z = 0.015; AG.add(m);
    const d = world.build.driver({ t0: t0 + 0.5 + i * 0.12, w: 'tiny' });
    world.build.on(() => { AG.rotation.y = dir * Math.PI * (1 - d.v) + dir * 0.3 * d.v; });
  });
  return root;
}

// ---------- the ice rink's boards: a ring of hinged panels standing up around the oval ----------
function rinkBoards(world, at, { t0, inkT, cutT }) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    if (i === 15 || i === 16) continue; // the gate, facing the path from the plaza
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p0 = [RINK.x + Math.cos(a0) * RINK.rx, RINK.z + Math.sin(a0) * RINK.rz], p1 = [RINK.x + Math.cos(a1) * RINK.rx, RINK.z + Math.sin(a1) * RINK.rz];
    const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2, len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const yaw = Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]);
    const root = world.root('rink' + i, { x: mx, z: mz, rot: yaw + Math.PI, inkT: inkT + i * 0.02, cutT: cutT + i * 0.015 });
    const t = t0 + (i / n) * 0.9;
    root.riseT = t;
    const S = new THREE.Group(); root.group.add(S);
    const m = card(at, { outline: rect(-len / 2 - 0.005, 0, len / 2 + 0.005, 0.34), t: 0.028, key: 'rinkb' + (i % 2), bounds: { x0: -0.45, y0: 0, x1: 0.45, y1: 0.34, w: 0.9, h: 0.34 }, keep: (_, y) => y < 0.02,
      paint: p => { p.rect(-0.45, -0.05, 0.9, 0.45, i % 2 ? C.red : C.cream); p.rect(-0.45, 0.28, 0.9, 0.07, C.snow, { ink: false }); p.grain(-0.45, 0, 0.9, 0.4, 0.1); } });
    S.add(m);
    const d = world.build.driver({ t0: t, w: 'flap' });
    world.build.on(() => { S.rotation.x = LIE * (1 - d.v); });
  }
}

// ---------- the snowman: a radial fan of three snowballs and a hat, with stick arms ----------
function snowman(world, at, { x, z, yaw, t0, inkT, cutT }) {
  const root = world.root('snowman', { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const { S } = stander(world, root, { t0, w: 'panel' });
  const balls = [[0, 0.42, 0.44], [0, 1.05, 0.33], [0, 1.55, 0.25]];
  const prof = [];
  for (let y = 0; y <= 2.21; y += 0.03) {
    let xr = 0;
    for (const [, cy, r] of balls) { const dy = y - cy; if (Math.abs(dy) < r) xr = Math.max(xr, Math.sqrt(r * r - dy * dy)); }
    if (y > 1.73 && y < 1.8) xr = Math.max(xr, 0.27);
    if (y >= 1.8 && y <= 2.2) xr = Math.max(xr, 0.17);
    if (xr > 0.005) prof.push([xr, y]);
  }
  const half = [[0, 0], ...prof, [0, 2.2]];
  const full = [...prof, ...prof.slice().reverse().map(([a, b]) => [-a, b])];
  const art = face => p => {
    p.rect(-0.6, 0, 1.2, 2.3, C.snow, { ink: false });
    p.tex(g => { for (const [cx, cy, r] of balls) { const gr = g.createRadialGradient(cx - r * 0.3, cy + r * 0.3, 0, cx, cy, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d6deea'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); } });
    p.rect(-0.6, 1.73, 1.2, 0.07, '#2f2f36'); p.rect(-0.17, 1.8, 0.34, 0.42, '#2f2f36'); p.rect(-0.17, 1.84, 0.34, 0.07, C.red);
    p.path(g => { g.moveTo(-0.3, 1.33); g.quadraticCurveTo(0, 1.25, 0.3, 1.33); g.lineTo(0.3, 1.24); g.quadraticCurveTo(0, 1.15, -0.3, 1.24); g.closePath(); }, C.red);
    if (face) {
      p.rect(0.05, 1.0, 0.14, 0.3, C.red);
      p.circle(-0.09, 1.6, 0.025, '#2f2f36'); p.circle(0.09, 1.6, 0.025, '#2f2f36');
      p.poly([[0, 1.54], [0.24, 1.5], [0, 1.47]], '#e0883d');
      for (let i = 0; i < 5; i++) p.circle(-0.12 + i * 0.06, 1.42 - Math.sin((i / 4) * Math.PI) * 0.04, 0.016, '#2f2f36');
      for (const yy of [0.95, 1.08, 0.55, 0.38]) p.circle(0, yy, 0.03, '#2f2f36');
    }
    p.grain(-0.6, 0, 1.2, 2.3, 0.05);
  };
  const f = fan(world, S, at, { outline: full, halfOutline: half, paint: art(true), paintFin: art(false), key: 'snowman', finKey: 'snowmanh', angles: [60, 120, -60, -120], t0: t0 + 0.45, gap: 0.08, t: 0.03 });
  S.userData.under = f.under;
  for (const s of [-1, 1]) {
    const AG = new THREE.Group(); AG.position.set(s * 0.3, 1.1, f.backZ - 0.012); S.add(AG);
    const arm = card(at, { outline: [[0, -0.02], [0.5, 0.12], [0.62, 0.22], [0.6, 0.25], [0.5, 0.16], [0.44, 0.2], [0.42, 0.17], [0.47, 0.13], [0, 0.03]], t: 0.02, paint: p => p.rect(-0.1, -0.1, 0.9, 0.5, C.woodD), key: 'sarm' });
    arm.position.z = 0.01;
    const AS = new THREE.Group(); AS.scale.x = s; AS.add(arm); AG.add(AS);
    const d = world.build.driver({ t0: t0 + 1.05 + (s > 0 ? 0.1 : 0), w: 'tiny' });
    world.build.on(() => { AG.rotation.y = Math.PI * (1 - d.v); });
  }
  return root;
}

// ---------- market stalls: back panel rises, the canopy swings out over the counter onto two posts ----------
function stall(world, at, { name, x, z, yaw, t0, inkT, cutT, colors, goods }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const B = world.build;
  const W2 = 1.0, D2 = 0.9, H2 = 1.75, CH = 0.8, tilt = 0.42;
  const g = root.group;
  const BG = new THREE.Group(); BG.position.z = -D2 / 2; g.add(BG);
  const back = card(at, { outline: rect(-W2, 0, W2, H2), t: 0.035, keep: (_, y) => y < 0.02, paintB: '#a07a55',
    paint: p => { planks(p, -W2, 0, W2 * 2, H2, C.woodL, { n: 6, seed: 31 }); goods(p, -W2, CH, W2 * 2, H2 - CH - 0.1); } });
  BG.add(back);
  // canopy: folded down over the back panel's face, it swings up and out
  const CG = new THREE.Group(); CG.position.set(0, H2, 0.04); BG.add(CG);
  const cd = D2 + 0.35;
  const canopy = card(at, { outline: rect(-W2 - 0.12, 0, W2 + 0.12, cd), t: 0.03,
    paint: p => { stripes(p, -W2 - 0.12, 0, W2 * 2 + 0.24, cd, colors[0], colors[1], 9, true); p.path(g2 => { g2.moveTo(-W2 - 0.2, cd * 0.25); for (let xx = -W2; xx <= W2 + 0.2; xx += 0.25) g2.quadraticCurveTo(xx - 0.12, cd * 0.15, xx, cd * 0.25); g2.lineTo(W2 + 0.2, -0.1); g2.lineTo(-W2 - 0.2, -0.1); g2.closePath(); }, C.snow, { ink: false }); } });
  canopy.rotation.y = Math.PI; CG.add(canopy);
  // valance at the canopy's front edge: folded back onto the canopy, it drops to hang
  const VG = new THREE.Group(); VG.position.set(0, cd, -0.003); CG.add(VG);
  const vw = W2 * 2 + 0.24, nv = 9;
  const vOut = [[-vw / 2, 0], [vw / 2, 0]];
  for (let i = 0; i < nv; i++) { const xr = vw / 2 - i * (vw / nv); vOut.push([xr, 0.14], [xr - vw / nv / 2, 0.24]); }
  vOut.push([-vw / 2, 0.14]);
  const val = card(at, { outline: vOut, t: 0.022, paint: p => stripes(p, -vw / 2, -0.05, vw, 0.32, colors[0], colors[1], 9, true) });
  val.rotation.y = Math.PI; VG.add(val);
  // posts at the front corners, lying forward
  const postZ = 0.55, postH = H2 - (postZ + D2 / 2 - 0.04) * Math.tan(tilt) - 0.05;
  const posts = [-1, 1].map(s => {
    const PG = new THREE.Group(); PG.position.set(s * (W2 - 0.02), 0, postZ); g.add(PG);
    const post = card(at, { outline: rect(-0.045, 0, 0.045, postH), t: 0.03, key: 'stallpost' + postH.toFixed(2), keep: (_, y) => y < 0.02,
      paint: p => { p.rect(-0.1, 0, 0.2, H2, C.woodD); p.tex(gg => { gg.strokeStyle = C.cream; gg.lineWidth = 0.04; for (let yy = 0.1; yy < H2; yy += 0.18) { gg.beginPath(); gg.moveTo(-0.05, yy); gg.lineTo(0.05, yy + 0.08); gg.stroke(); } }); } });
    post.position.z = 0.015; PG.add(post);
    return PG;
  });
  // counter front, lying forward
  const FG = new THREE.Group(); FG.position.z = D2 / 2; g.add(FG);
  const front = card(at, { outline: rect(-W2 + 0.1, 0, W2 - 0.1, CH), t: 0.035, keep: (_, y) => y < 0.02,
    paint: p => { planks(p, -W2, 0, W2 * 2, CH, colors[0] === C.red ? '#c9a37a' : '#b9c7b2', { n: 4, seed: 33 }); p.rect(-W2, CH - 0.12, W2 * 2, 0.12, colors[0]); for (let i = 0; i < 5; i++) p.circle(-W2 + 0.3 + i * 0.42, CH * 0.45, 0.11, i % 2 ? C.red : C.sageD); } });
  FG.add(front);
  const dB = B.driver({ t0, w: 'wall' }), dF = B.driver({ t0: t0 + 0.25, w: 'panel' });
  const dC = B.driver({ t0: t0 + 0.7, w: 'roof', latch: 0.3 }), dV = B.driver({ t0: t0 + 1.2, w: 'tiny' }), dP = B.driver({ t0: t0 + 1.3, w: 'panel' });
  const cFold = Math.PI, cOpen = HP + tilt;
  B.on(() => {
    BG.rotation.x = -LIE * (1 - dB.v);
    CG.rotation.x = cFold + (cOpen - cFold) * dC.v;
    VG.rotation.x = -Math.PI + (2 * Math.PI - cOpen) * clamp(dV.v, 0, 1.05);
    FG.rotation.x = LIE * (1 - dF.v);
    for (const PG of posts) PG.rotation.x = LIE * (1 - dP.v);
  });
  return root;
}

// ---------- gift boxes: a cross net folds into a box, the lid closes and a bow tab pops up ----------
export function giftBox(world, at, { name, x, z, yaw, s = 0.42, t0, inkT, cutT, color = C.red, ribbon = C.gold }) {
  const root = world.root(name, { x, z, rot: yaw, inkT, cutT });
  root.riseT = t0;
  const B = world.build;
  const g = root.group;
  const t = 0.016;
  const art = p => { p.rect(-s, -s, s * 2, s * 2, color); p.rect(-s * 0.08, -s, s * 0.16, s * 2, ribbon); p.grain(-s, -s, 2 * s, 2 * s, 0.1); };
  const baseC = card(at, { outline: rect(-s / 2, -s / 2, s / 2, s / 2), t, key: `giftb${color}${s}`, paint: art });
  baseC.rotation.x = -HP; baseC.position.y = t; g.add(baseC);
  const sides = [];
  for (let i = 0; i < 4; i++) {
    const G = new THREE.Group(); G.rotation.y = (i * Math.PI) / 2; g.add(G);
    const H = new THREE.Group(); H.position.z = s / 2; G.add(H);
    const ins = i % 2 ? t : 0;
    const m = card(at, { outline: rect(-s / 2 + ins, 0, s / 2 - ins, s), t, key: `gift${color}${s}${i % 2}`, keep: (_, y) => y < 0.01, paint: art });
    H.add(m);
    sides.push(H);
  }
  // lid on the back side, with a bow-shaped tab cut from its middle
  const LH = new THREE.Group(); LH.position.set(0, s, -t); sides[2].add(LH);
  const bw = s * 0.42, by0 = s * 0.38;
  const bowPts = [[-bw, by0], [bw, by0], [bw * 1.08, by0 + bw * 0.75], [bw * 0.15, by0 + bw * 0.3], [0, by0 + bw * 0.42], [-bw * 0.15, by0 + bw * 0.3], [-bw * 1.08, by0 + bw * 0.75]];
  const lid = card(at, { outline: rect(-s / 2, 0, s / 2, s), holes: [bowPts], t, key: `giftlid${color}${s}`, paint: p => { art(p); p.rect(-s, s * 0.44, s * 2, s * 0.12, ribbon); } });
  lid.rotation.y = Math.PI; LH.add(lid);
  const TB = new THREE.Group(); TB.position.set(0, by0, 0); LH.add(TB);
  const tab = card(at, { outline: bowPts.map(([a, b]) => [a, b - by0]), t, key: `giftbow${ribbon}${s}`, paint: p => { p.rect(-s, -0.1, s * 2, s, ribbon); p.circle(0, bw * 0.3, bw * 0.18, shade(ribbon, -0.15)); } });
  tab.rotation.y = Math.PI; TB.add(tab);
  const dS = [0, 1, 2, 3].map(i => B.driver({ t0: t0 + i * 0.07, w: 'flap', latch: 0.25 }));
  const dL = B.driver({ t0: t0 + 0.45, w: 'flap', latch: 0.2 });
  const dB = B.driver({ t0: t0 + 0.78, w: 'tiny' });
  B.on(() => {
    sides.forEach((H, i) => { H.rotation.x = LIE * (1 - dS[i].v); });
    LH.rotation.x = -HP * dL.v;
    TB.rotation.x = -HP * 0.92 * clamp(dB.v, 0, 1.1);
  });
  return { root, group: g };
}

// ---------- the river: wave strips across the flow, rocking once built ----------
function river(world, at, { t0, skip }) {
  const pts = catmull(RIVER, 24);
  const strips = [];
  let acc = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc < 0.46) continue;
    acc = 0;
    const [x, z] = pts[i];
    if (Math.abs(x) > 14.4 || z > 9.4) continue;
    if (skip.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr)) continue;
    const dir = Math.atan2(pts[i + 1][1] - pts[i - 1][1], pts[i + 1][0] - pts[i - 1][0]);
    const k = strips.length;
    const w = RIVER_W - 0.14;
    const root = world.root('wave' + k, { x, z, rot: HP - dir, inkT: 4.1 + k * 0.012, cutT: 5.4 + k * 0.012 });
    const tt = t0 + k * 0.045;
    root.riseT = tt;
    const S = new THREE.Group(); root.group.add(S);
    const hh = 0.17 + (k % 3) * 0.035;
    const outline = [[-w / 2, 0], [w / 2, 0]];
    for (let q = 10; q >= 0; q--) outline.push([lerp(-w / 2, w / 2, q / 10), hh * (0.72 + 0.28 * Math.sin(q * 1.9 + (k % 3)))]);
    const tone = ['#8eaecb', '#7d9fbf', '#a4c0d8'][k % 3];
    const m = card(at, { outline, t: 0.02, key: 'wave' + (k % 3), keep: (_, y) => y < 0.01,
      paint: p => { p.rect(-w, 0, w * 2, 0.4, tone); wash(p, -w, 0, w * 2, 0.3, 'rgba(255,255,255,0.0)', 'rgba(255,255,255,0.35)'); p.path(g => { g.moveTo(-w / 2, hh * 0.6); for (let q = 0; q <= 10; q++) g.lineTo(lerp(-w / 2, w / 2, q / 10), hh * (0.72 + 0.28 * Math.sin((10 - q) * 1.9 + (k % 3))) - 0.025); g.lineTo(w / 2, hh * 0.55); g.closePath(); }, 'rgba(236,243,250,0.85)', { ink: false }); } });
    S.add(m);
    const d = world.build.driver({ t0: tt, w: 'flap' });
    world.build.on(() => { S.rotation.x = lerp(LIE, 1.05, clamp(d.v, 0, 1.1)); });
    strips.push({ S, k, d, tt });
  }
  world.ambient.push((A, T) => {
    for (const { S, k, d, tt } of strips) { const g = clamp((T - tt - 0.8) / 1.0); if (g > 0) S.rotation.x = lerp(LIE, 1.05, clamp(d.v, 0, 1.1)) + 0.12 * g * Math.sin(A * 1.7 - k * 0.55); }
  });
  return { strips };
}

// ---------- the arched bridge: a chain of deck slats bows up, then stone parapets stand ----------
function bridge(world, at, { t0, cx, cz }) {
  const B = world.build;
  const flow = Math.atan2(9.25 - 7.5, -4.2 + 10.0);
  const root = world.root('bridge', { x: cx, z: cz, rot: HP - flow, inkT: 4.25, cutT: 5.45, sweep: [1, 0] });
  root.riseT = t0;
  const g = root.group;
  const deckW = 1.05, L = 3.6, n = 14, TH = 1.42;
  const R = L / TH, chord = 2 * R * Math.sin(TH / 2);
  const deckY = xx => (Math.abs(xx) < chord / 2 ? Math.sqrt(R * R - xx * xx) - R * Math.cos(TH / 2) : 0);
  const slL = L / n;
  const slats = [];
  for (let i = 0; i < n; i++) {
    const m = card(at, { outline: rect(-slL / 2 + 0.006, -deckW / 2, slL / 2 - 0.006, deckW / 2), t: 0.04, key: 'slat',
      paint: p => { p.rect(-0.3, -0.7, 0.6, 1.4, C.stone); p.tex(gg => { gg.fillStyle = C.snow; gg.globalAlpha = 0.9; gg.fillRect(-0.3, -0.36, 0.6, 0.72); gg.globalAlpha = 1; gg.strokeStyle = C.stoneD; gg.lineWidth = 0.012; gg.beginPath(); gg.moveTo(-0.3, 0.45); gg.lineTo(0.3, 0.45); gg.moveTo(-0.3, -0.45); gg.lineTo(0.3, -0.45); gg.stroke(); }); p.grain(-0.3, -0.7, 0.6, 1.4, 0.1); } });
    m.rotation.x = -HP;
    const G = new THREE.Group(); G.add(m); g.add(G);
    slats.push(G);
  }
  // parapets follow the finished arch; they lie outward from the deck edges
  const ext = chord / 2 + 0.28, NQ = 28;
  const top = [], under = [];
  for (let q = 0; q <= NQ; q++) { const xx = lerp(-ext, ext, q / NQ); top.push([xx, deckY(xx) + 0.42]); }
  const xo = Math.sqrt(Math.max(0, R * R - (0.16 + R * Math.cos(TH / 2)) ** 2));
  for (let q = 0; q <= NQ; q++) { const xx = lerp(-xo, xo, q / NQ); under.push([xx, Math.max(0, deckY(xx) - 0.16)]); }
  const outline = [[-ext, 0], ...under, [ext, 0], ...top.slice().reverse()];
  const pars = [-1, 1].map(s => {
    const PG = new THREE.Group(); PG.position.z = s * (deckW / 2); g.add(PG);
    const I = new THREE.Group(); PG.add(I);
    const m = card(at, { outline, t: 0.05, key: 'parapet', keep: (_, y) => y < 0.01,
      paint: p => {
        p.rect(-3, 0, 6, 2, C.stone, { ink: false });
        p.tex(gg => {
          const r = rng(19);
          for (let y = 0; y < 1.4; y += 0.14) for (let x = -2.4 + ((y / 0.14) % 2) * 0.12; x < 2.4; x += 0.26) { gg.fillStyle = shade(C.stone, (r() - 0.5) * 0.2); gg.fillRect(x + 0.012, y + 0.012, 0.236, 0.116); }
          for (let q = 1; q < NQ; q++) { const [ux, uy] = under[q]; if (uy <= 0.01) continue; const [vx, vy] = under[q + 1]; gg.fillStyle = shade(C.stoneD, (q % 2) * 0.1); gg.beginPath(); gg.moveTo(ux, uy); gg.lineTo(vx, vy); gg.lineTo(vx, vy + 0.15); gg.lineTo(ux, uy + 0.15); gg.closePath(); gg.fill(); }
        });
        p.path(gg => { top.forEach(([a, b], i) => (i ? gg.lineTo(a, b + 0.02) : gg.moveTo(a, b + 0.02))); for (let i = top.length - 1; i >= 0; i--) gg.lineTo(top[i][0], top[i][1] - 0.08); gg.closePath(); }, C.snow, { ink: false });
        p.grain(-3, 0, 6, 2, 0.12);
      } });
    if (s < 0) m.rotation.y = Math.PI;
    m.position.z = s > 0 ? 0.05 : -0.05;
    I.add(m);
    return { I, s };
  });
  const dA = B.driver({ t0, w: 'slow', hz: 0.72, zeta: 0.78 });
  const dP = B.driver({ t0: t0 + 0.95, w: 'panel' });
  B.on(() => {
    const th = Math.max(1e-4, clamp(dA.v, 0, 1.03) * TH), r = L / th;
    for (let i = 0; i < n; i++) {
      const ang = ((i + 0.5) * slL - L / 2) / r;
      slats[i].position.set(r * Math.sin(ang), r * Math.cos(ang) - r * Math.cos(th / 2) + 0.04, 0);
      slats[i].rotation.z = -ang;
    }
    for (const { I, s } of pars) I.rotation.x = s * LIE * (1 - dP.v);
  });
  return root;
}

// ---------- layout ----------
export function buildNature(world, { L }) {
  const at = new Atlas('nature', { size: 4096, ppu: 120, glow: true });
  const atTree = new Atlas('tree', { size: 2048, ppu: 150, glow: true, tree: true });
  const out = { trees: [] };
  const r = rng(12);
  const TX = L.tree[0], TZ = L.tree[1];
  // pines: [x, z, height, lie toward (deg: 0 = +z, 90 = +x, 180 = -z, -90 = -x), slimness]
  // the back row is full of building nets, so slim pines stand in the corners and the gaps between houses
  const PINES = [
    [-14.07, -9.9, 3.2, 0, 0.28], [-14.07, -3.0, 2.6, 180, 0.28], [14.24, -9.9, 3.1, 0, 0.24], [14.24, -2.4, 2.5, 180, 0.26],
    [-5.18, -6.4, 2.7, 180, 0.24], [5.12, -6.6, 2.7, 180, 0.22], [-7.4, -0.6, 2.1, 90, 0.36], [7.2, -0.9, 2.0, 90, 0.36],
    [-14.8, 9.3, 3.0, 90, 0.36], [-11.5, 9.8, 2.2, 90, 0.36], [14.0, 5.8, 3.0, 0, 0.32], [12.4, 9.7, 2.4, -90, 0.36],
    [9.6, 9.8, 2.0, -90, 0.36], [1.6, 9.6, 2.3, 90, 0.36],
  ];
  PINES.forEach(([x, z, h, toward, slim], i) => {
    const ang = Math.atan2(z - TZ, x - TX);
    const order = ((((ang + Math.PI * 1.25) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
    const t0 = 10.1 + order * 2.6 + r() * 0.2;
    out.trees.push(pine(world, at, { name: 'pine' + i, x, z, h, slim, lie: toward * DEG + (r() - 0.5) * 0.12, t0, inkT: 3.7 + order * 1.1, cutT: 5.3 + order * 0.6, seed: i, variant: i }));
  });
  // the hero tree, its fence (the back panel lies inward, clear of the workshop's net) and gifts
  out.hero = heroTree(world, atTree, { x: TX, z: TZ, t0: 10.9 });
  const fr = 3.0;
  for (let i = 0; i < 10; i++) {
    if (i === 2) continue; // the gate faces the camera
    const a = (i / 10) * Math.PI * 2 + 0.31;
    fence(world, at, { name: 'tfence' + i, x: TX + Math.cos(a) * fr, z: TZ + Math.sin(a) * fr, yaw: -a - HP, len: 2 * fr * Math.sin(Math.PI / 10) - (i >= 6 && i <= 8 ? 0.3 : 0.1), h: 0.5, t0: 11.4 + i * 0.07, inkT: 3.6 + i * 0.03, cutT: 5.4 + i * 0.03, lie: i >= 6 && i <= 8 ? 1 : -1 });
  }
  const GIFTS = [[0.35, C.red, C.gold, 0.32], [0.95, C.sageD, C.red, 0.28], [2.15, C.gold, C.redD, 0.27], [2.75, C.blue, C.cream, 0.3], [3.4, C.redL, C.cream, 0.27], [5.95, C.cream, C.red, 0.3]];
  GIFTS.forEach(([a, col, rib, s], i) => giftBox(world, at, { name: 'tgift' + i, x: TX + Math.cos(a) * 2.35, z: TZ + Math.sin(a) * 2.35, yaw: -a + (i % 2) * Math.PI, s, t0: 13.4 + i * 0.12, inkT: 4.3, cutT: 5.6, color: col, ribbon: rib }));
  // lanterns: round the plaza (lying along the ring, between the fence and the plaza edge) and by the paths
  const ringLamp = (a, ccw) => [TX + Math.cos(a) * 3.88, TZ + Math.sin(a) * 3.88, ccw ? -a : Math.PI - a];
  const LAMPS = [ringLamp(0.45, false), ringLamp(1.15, false), ringLamp(1.98, true), ringLamp(2.75, true), ringLamp(4.0, false), ringLamp(5.42, true),
    [6.6, 1.95, -HP], [-6.4, -2.0, Math.PI], [6.2, -1.9, 0]];
  LAMPS.forEach(([x, z, yaw], i) => lantern(world, at, { name: 'lamp' + i, x, z, yaw, t0: 11.6 + i * 0.13, inkT: 4.0 + i * 0.04, cutT: 5.5 + i * 0.03, glowT: 19.0 + i * 0.22, flag: i % 2 ? C.red : C.sageD }));
  // bushes, a bench by the rink, a fence, signposts
  const BUSH = [[-4.4, 0.9, 180], [5.4, 1.0, 180], [-6.9, 4.6, 0], [-3.4, -4.4, -90], [3.4, -4.4, 90]];
  // little pines fill the spots between paths (a fan of fins reads round from every side)
  BUSH.forEach(([x, z, toward], i) => out.trees.push(pine(world, at, { name: 'spruce' + i, x, z, h: 1.25 + (i % 3) * 0.15, slim: 0.42, lie: toward * DEG, t0: 12.0 + i * 0.1, inkT: 4.5, cutT: 5.7, seed: 20 + i, variant: i + 1 })));
  bench(world, at, { name: 'bench0', x: 5.9, z: 9.4, yaw: 0, t0: 12.4, inkT: 4.6, cutT: 5.75 });
  fence(world, at, { name: 'fence0', x: 8.9, z: 5.2, yaw: HP + 0.2, len: 1.4, h: 0.55, t0: 11.8, inkT: 4.5, cutT: 5.6, color: C.woodL });
  signpost(world, at, { name: 'sign0', x: 0.0, z: 6.7, yaw: -0.3, t0: 12.9, inkT: 4.7, cutT: 5.8, labels: ['Ice rink', 'Workshop', 'North Pole'] });
  signpost(world, at, { name: 'sign1', x: -5.6, z: 6.2, yaw: 0.7, t0: 13.1, inkT: 4.7, cutT: 5.8, labels: ['Bridge', 'Bakery'] });
  // ice rink, snowman
  rinkBoards(world, at, { t0: 11.9, inkT: 4.2, cutT: 5.5 });
  snowman(world, at, { x: 9.7, z: 6.3, yaw: -0.25, t0: 12.9, inkT: 4.6, cutT: 5.8 });
  // river and bridge
  const BR = [-7.15, 8.45];
  out.river = river(world, at, { t0: 10.2, skip: [[BR[0], BR[1], 2.1]] });
  bridge(world, at, { t0: 10.7, cx: BR[0], cz: BR[1] });
  // market stalls (they fold with the buildings)
  const cookies = (p, x, y, w, h) => { for (let i = 0; i < 6; i++) { const cx = x + 0.3 + (i % 3) * (w - 0.6) / 2, cy = y + 0.25 + Math.floor(i / 3) * 0.42; p.circle(cx, cy, 0.14, C.ginger); p.circle(cx - 0.04, cy + 0.03, 0.018, C.icing); p.circle(cx + 0.04, cy + 0.03, 0.018, C.icing); } p.rect(x, y + h - 0.2, w, 0.08, C.gold); };
  const ornaments = (p, x, y, w, h) => { for (let i = 0; i < 8; i++) { const cx = x + 0.25 + (i % 4) * (w - 0.5) / 3, cy = y + 0.25 + Math.floor(i / 4) * 0.4; p.line([[cx, cy + 0.1], [cx, y + h]], C.goldD, 0.012); p.circle(cx, cy, 0.1, [C.red, C.gold, C.blue, C.sage][i % 4]); } };
  out.stalls = [
    stall(world, at, { name: 'stall0', x: -5.2, z: 2.9, yaw: 1.15, t0: 8.35, inkT: 4.05, cutT: 5.75, colors: [C.red, C.cream], goods: cookies }),
    stall(world, at, { name: 'stall1', x: -2.8, z: 6.7, yaw: 0.25, t0: 8.75, inkT: 4.15, cutT: 5.85, colors: [C.sageD, C.cream], goods: ornaments }),
  ];
  out.atlases = [at, atTree];
  return out;
}
