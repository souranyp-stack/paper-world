// Fold-up buildings. Each house is a cross-shaped net printed on the sheet:
//   • four walls lie flat outward from the footprint, hinged on its edges (crease at the outer bottom edge)
//   • each gable triangle is folded back onto its end wall and flips up once the wall stands
//   • each roof panel is folded under its eave wall; it rides up with the wall, then swings out, over
//     the top and down onto the ridge (it comes from above, so it never cuts through the gables)
//   • details unfold last: shutters, awnings, signs, the chimney tube pops open, the smoke unfurls
import * as THREE from 'three';
import { card, Atlas } from './paper.js';
import { C, shade, base, planks, logs, bricks, shingles, stripes, snowEdge, windowArt, door as doorArt, wreath, bow, wash, vignette, starPts } from './print.js';
import { rect, circlePts, rng, clamp, DEG, lerp, noise1 } from './util.js';
import { sub, springResp } from './fold.js';

const T = 0.05; // wall cardstock

function snowCapOutline(x0, x1, yTop, yBot, seed, drip = 0.12) {
  const r = rng(seed), pts = [[x0 - 0.04, yTop], [x1 + 0.04, yTop]];
  const n = Math.max(6, Math.round((x1 - x0) / 0.22));
  pts.push([x1 + 0.06, yBot + 0.05]);
  for (let i = n; i >= 0; i--) {
    const xx = lerp(x0, x1, i / n);
    const dd = r() < 0.35 ? drip * (0.5 + r()) : drip * 0.25 * r();
    pts.push([xx + (r() - 0.5) * 0.05, yBot - dd]);
    if (i > 0) pts.push([lerp(x0, x1, (i - 0.5) / n), yBot + 0.02 + r() * 0.03]);
  }
  pts.push([x0 - 0.06, yBot + 0.05]);
  return pts;
}

export function house(world, s) {
  const B = world.build;
  const root = world.root(s.name, { x: s.x, z: s.z, rot: s.rot || 0, inkT: s.inkT, cutT: s.cutT, sweep: [0, 1] });
  root.riseT = s.t0;
  const at = s.atlas;
  const g = root.group;
  const { w, d, h } = s;
  const pitch = (s.pitch ?? 46) * DEG;
  const ridgeX = (s.ridge ?? 'x') === 'x';
  const span = ridgeX ? d : w, len = ridgeX ? w : d;
  const gH = (span / 2) * Math.tan(pitch);
  const rLen = span / 2 / Math.cos(pitch);
  const ov = 0.2;
  const A = s.art;
  const t0 = s.t0;
  const sides = {
    front: { pos: [0, 0, d / 2], ry: 0, L: w },
    right: { pos: [w / 2, 0, 0], ry: Math.PI / 2, L: d },
    back: { pos: [0, 0, -d / 2], ry: Math.PI, L: w },
    left: { pos: [-w / 2, 0, 0], ry: -Math.PI / 2, L: d },
  };
  const order = s.order || ['front', 'back', 'left', 'right'];
  const out = { root, walls: {}, gables: {}, doors: [], lights: [], name: s.name, t0, spec: s,
    dims: { w, d, h, T, pitch, ridgeX, gH, rLen, ov } };
  let k = 0;
  for (const name of order) {
    const sd = sides[name];
    const eave = ridgeX ? name === 'front' || name === 'back' : name === 'left' || name === 'right';
    const L = eave ? sd.L : sd.L - 2 * T - 0.004;
    const spec = (s.sides && s.sides[name]) || {};
    const G = new THREE.Group(); G.position.set(...sd.pos); G.rotation.y = sd.ry; g.add(G);
    const H = new THREE.Group(); G.add(H); // the wall hinge (outer bottom edge)
    // outline with a notch for the door and holes for windows
    let outline;
    if (spec.door) {
      const [dc, dw, dh] = spec.door;
      outline = [[-L / 2, 0], [dc - dw / 2, 0], [dc - dw / 2, dh], [dc + dw / 2, dh], [dc + dw / 2, 0], [L / 2, 0], [L / 2, h], [-L / 2, h]];
    } else outline = rect(-L / 2, 0, L / 2, h);
    const holes = (spec.windows || []).map(([cx, cy, ww, wh, arch]) => arch
      ? [[cx - ww / 2, cy - wh / 2], [cx + ww / 2, cy - wh / 2], ...circlePts(cx, cy + wh / 2 - ww / 2, ww / 2, 40, 0).filter(([, y]) => y >= cy + wh / 2 - ww / 2 - 1e-6).sort((a, b) => b[0] - a[0]), [cx - ww / 2, cy + wh / 2 - ww / 2]]
      : rect(cx - ww / 2, cy - wh / 2, cx + ww / 2, cy + wh / 2));
    const wallMesh = card(at, {
      outline, holes, t: T, seed: 10 + k,
      keep: (x, y) => y < 0.02,
      paint: p => { (A.wall || A.walls[name])(p, L, h, name, spec); },
      paintB: A.inside || '#e6c290',
      washDir: [0, 1],
    });
    wallMesh.userData.paper.wash = t0 + 1.2;
    H.add(wallMesh);
    world.fold(H, [-L / 2 + 0.05, 0.001, 0.004], [L / 2 - 0.05, 0.001, 0.004], 4.1 + k * 0.05);
    // window panes (glowing vellum, glued behind each hole) and printed frames in front
    let relief = 0.0;
    (spec.windows || []).forEach(([cx, cy, ww, wh, arch], i) => {
      const pane = card(at, {
        outline: rect(cx - ww / 2 - 0.08, cy - wh / 2 - 0.08, cx + ww / 2 + 0.08, cy + wh / 2 + 0.08), t: 0.012, jitter: 0,
        paint: p => windowArt(p, cx - ww / 2, cy - wh / 2, ww, wh, { arch, frame: A.frame || C.cream, sill: false, curtain: A.curtain || null, panes: arch ? [2, 3] : [2, 2] }),
        glowT: s.glowT + i * 0.09 + k * 0.05, print: true, cut: false, ink: false,
      });
      pane.position.z = -T - 0.003; H.add(pane);
      const fr = 0.07;
      const frame = card(at, {
        outline: rect(cx - ww / 2 - fr, cy - wh / 2 - fr * 1.6, cx + ww / 2 + fr, cy + wh / 2 + fr), holes: [rect(cx - ww / 2 + 0.01, cy - wh / 2 + 0.01, cx + ww / 2 - 0.01, cy + wh / 2 - 0.01)], t: 0.025, jitter: 0.004,
        paint: p => { p.rect(cx - ww / 2 - fr, cy - wh / 2 - fr * 1.6, ww + fr * 2, wh + fr * 2.6, A.frame || C.cream); p.grain(cx - ww / 2 - fr, cy - wh / 2 - fr * 1.6, ww + fr * 2, wh + fr * 2.6, 0.1);
          p.path(g2 => { g2.moveTo(cx - ww / 2 - fr, cy - wh / 2 - fr * 0.6); g2.quadraticCurveTo(cx, cy - wh / 2 + fr * 0.6, cx + ww / 2 + fr, cy - wh / 2 - fr * 0.6); g2.lineTo(cx + ww / 2 + fr, cy - wh / 2 - fr * 1.6); g2.lineTo(cx - ww / 2 - fr, cy - wh / 2 - fr * 1.6); g2.closePath(); }, C.snow); },
        print: false,
      });
      frame.position.z = 0.025 + 0.002; H.add(frame);
      relief = Math.max(relief, 0.03);
      // shutters: closed over the window while flat, they swing open once the wall stands
      if (spec.shutters) {
        for (const sgn of [-1, 1]) {
          const hx = cx + sgn * (ww / 2 + fr);
          const SH = new THREE.Group(); SH.position.set(hx, 0, 0.03); H.add(SH);
          const sw = ww / 2 + fr * 0.6;
          const sh = card(at, {
            outline: rect(-sw, cy - wh / 2 - fr * 0.4, 0, cy + wh / 2 + fr * 0.6), t: 0.02, jitter: 0.003,
            paint: p => { planks(p, -sw, cy - wh / 2 - fr * 0.4, sw, wh + fr, spec.shutters, { n: 3, vertical: true, seed: 50 + i }); p.rect(-sw * 0.8, cy + wh * 0.15, sw * 0.6, wh * 0.12, shade(spec.shutters, -0.3)); },
            print: false,
          });
          sh.position.z = 0.02;
          if (sgn < 0) sh.scale.x = -1; // mirror for the left shutter (its hinge is on its outer edge)
          SH.add(sh);
          const dr = B.driver({ t0: t0 + 2.15 + i * 0.12 + (sgn > 0 ? 0.06 : 0), w: 'flap' });
          // closed (lying over the window) → open, folded back flat against the wall
          B.on(() => { SH.rotation.y = sgn * (-Math.PI + 0.06) * (1 - dr.v) + sgn * 0.04 * dr.v; });
        }
        relief = Math.max(relief, 0.08);
      }
    });
    // the door: a separate card in its notch, hinged on its left edge; click to open
    if (spec.door) {
      const [dc, dw, dh] = spec.door;
      const DG = new THREE.Group(); DG.position.set(dc - dw / 2 + 0.008, 0, 0); H.add(DG);
      const dm = card(at, {
        outline: rect(0, 0.01, dw - 0.016, dh - 0.008), t: T * 0.9, jitter: 0.003,
        keep: (x, y) => y < 0.03,
        paint: p => doorArt(p, 0, 0.01, dw - 0.016, dh - 0.018, A.door || C.red, { arch: false, wreathOn: spec.wreath !== false }),
        // the inside of the door: two fielded panels and a latch, seen as it swings open
        paintB: p => {
          const W = dw - 0.016, Hh = dh - 0.018, col = '#d9b98c';
          p.rect(0, 0.01, W, Hh, col);
          for (const [y0, hh] of [[0.08, Hh * 0.42], [Hh * 0.56, Hh * 0.36]]) {
            p.rect(0.08, y0, W - 0.16, hh, shade(col, -0.12), { ink: false });
            p.rect(0.1, y0 + 0.02, W - 0.2, hh - 0.04, shade(col, 0.06), { ink: false });
          }
          p.circle(W - 0.09, Hh * 0.5, 0.025, C.gold, { ink: false });
          p.grain(0, 0.01, W, Hh, 0.12);
        },
        glowT: s.glowT,
      });
      dm.position.z = -0.003;
      DG.add(dm);
      out.doors.push({ group: DG, open: 0 });
    }
    // awning over the windows / door
    if (spec.awning) {
      const { y: ay, w: aw, d: ad = 0.55, colors = [C.red, C.cream] } = spec.awning;
      const AG = new THREE.Group(); AG.position.set(spec.awning.x || 0, ay, 0.005); H.add(AG);
      const aw2 = aw / 2;
      const am = card(at, {
        outline: rect(-aw2, -ad, aw2, 0), t: 0.03, jitter: 0.003,
        paint: p => { stripes(p, -aw2, -ad, aw, ad, colors[0], colors[1], Math.round(aw / 0.16), true); snowEdge(p, -aw2, aw2, 0, 0.09, { seed: 7, drips: 0.2 }); },
        print: false,
      });
      am.position.z = 0.03; AG.add(am);
      // scalloped valance hanging from the awning's outer edge
      const VG = new THREE.Group(); VG.position.set(0, -ad, 0.03); AG.add(VG);
      const scal = [[-aw2, 0]];
      const ns = Math.round(aw / 0.16);
      for (let i = 0; i < ns; i++) { const x0 = -aw2 + (aw * i) / ns, x1 = -aw2 + (aw * (i + 1)) / ns; for (let q = 0; q <= 6; q++) { const a = Math.PI + (q / 6) * Math.PI; scal.push([(x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, -0.08 + Math.sin(a) * (x1 - x0) / 2]); } }
      scal.push([aw2, 0]);
      const vm = card(at, { outline: scal, t: 0.022, jitter: 0, paint: p => stripes(p, -aw2, -0.2, aw, 0.22, colors[0], colors[1], ns, true), print: false });
      vm.position.z = 0.0; VG.add(vm);
      const dr = B.driver({ t0: t0 + 2.0, w: 'panel' });
      B.on(() => { AG.rotation.x = -1.08 * dr.v; VG.rotation.x = 1.08 * dr.v; });
      relief = Math.max(relief, 0.07);
    }
    // projecting sign
    if (spec.sign) {
      const { x: sx0, y: sy0, w: sw = 0.8, h: sh = 0.55, paint } = spec.sign;
      const SG = new THREE.Group(); SG.position.set(sx0, sy0, 0.002); H.add(SG);
      const arm = card(at, { outline: rect(0, sh * 0.5 - 0.03, sw + 0.15, sh * 0.5 + 0.03), t: 0.02, jitter: 0, paint: p => p.rect(0, sh * 0.5 - 0.03, sw + 0.15, 0.06, C.goldD), print: false });
      // printed on both faces, the back mirrored so it reads the right way round from the other side
      const flip = (p, f) => { p.g.save(); p.g.translate(2 * (0.12 + sw / 2), 0); p.g.scale(-1, 1); f(); p.g.restore(); };
      const board = card(at, { outline: [[0.12, -sh * 0.45], [sw + 0.12, -sh * 0.45], [sw + 0.12, sh * 0.42], [0.12, sh * 0.42]], t: 0.03, jitter: 0.003, paint: p => paint(p, 0.12, -sh * 0.45, sw, sh * 0.87),
        paintB: p => flip(p, () => paint(p, 0.12, -sh * 0.45, sw, sh * 0.87)), print: false });
      const inner = new THREE.Group(); inner.add(arm, board); arm.position.z = 0.02; board.position.z = 0.03;
      SG.add(inner);
      const dr = B.driver({ t0: t0 + 2.4, w: 'flap' });
      B.on(() => { SG.rotation.y = -Math.PI / 2 * dr.v; });
      relief = Math.max(relief, 0.05);
    }
    // printed relief layers glued on the wall (signs, plaques, garlands), unfolding last
    for (const [i, rl] of (spec.relief || []).entries()) {
      const RG = new THREE.Group(); RG.position.set(0, rl.hingeY ?? rl.y0 ?? 0, 0.004); H.add(RG);
      // the relief is drawn in wall coordinates: shift the print down to the card's own hinge
      const hy = rl.hingeY ?? rl.y0 ?? 0;
      const m = card(at, { outline: rl.outline.map(([x, y]) => [x, y - hy]), t: rl.t ?? 0.025, jitter: 0.003, paint: p => { p.g.save(); p.g.translate(0, -hy); if (p.glowG) { p.glowG.save(); p.glowG.translate(0, -hy); } rl.paint(p); p.g.restore(); if (p.glowG) p.glowG.restore(); }, print: false });
      m.position.z = rl.t ?? 0.025; RG.add(m);
      if (rl.unfold) { const dr = B.driver({ t0: t0 + 2.3 + i * 0.1, w: 'flap' }); B.on(() => { RG.rotation.x = (rl.unfold) * (1 - dr.v); }); }
      relief = Math.max(relief, 0.04);
    }
    // gable triangle (on end walls): folded back onto the wall's inside while flat, flips up
    let GT = null;
    if (!eave) {
      GT = new THREE.Group(); GT.position.set(0, h, -T); H.add(GT);
      const half = L / 2;
      const apex = gH - T / Math.cos(pitch) - 0.012;
      const tri = [[-half, 0], [half, 0], [0, apex]];
      const gm = card(at, {
        outline: tri, t: T, seed: 30 + k, keep: (x, y) => y < 0.02,
        paint: p => (A.gable || A.wall)(p, L, apex, name, spec, true),
        paintB: '#e2c294',
      });
      gm.position.z = T; GT.add(gm);
      gm.userData.paper.wash = t0 + 1.4;
      if (spec.gableRelief) {
        const gr = spec.gableRelief;
        const rm = card(at, { outline: gr.outline, t: 0.03, jitter: 0.003, paint: gr.paint, print: false });
        rm.position.z = T + 0.032; GT.add(rm);
      }
      world.fold(GT, [-half + 0.1, 0, T + 0.002], [half - 0.1, 0, T + 0.002], 4.5 + k * 0.05);
      out.gables[name] = { GT, half, apex };
      const dg = B.driver({ t0: t0 + 0.95 + k * 0.06, w: 'panel' });
      B.on(() => { GT.rotation.x = -Math.PI * (1 - dg.v) + 0.004; });
    }
    // roof panel (on eave walls): under the wall while flat, hanging outside once it stands,
    // then over the top onto the ridge
    let RG = null;
    if (eave) {
      RG = new THREE.Group(); RG.position.set(0, h + 0.004, 0.0); H.add(RG);
      const Lr = L + ov * 2;
      const first = name === order.find(n => (ridgeX ? n === 'front' || n === 'back' : n === 'left' || n === 'right'));
      const rl = rLen - (first ? 0 : 0.012);
      const rm = card(at, {
        outline: rect(-Lr / 2, 0, Lr / 2, rl), t: T, seed: 40 + k, keep: (x, y) => y < 0.02,
        paint: p => A.roof(p, Lr, rl, name),
        paintB: '#cfae82',
      });
      RG.add(rm);
      // thick snow lying on the roof, overhanging the eave with drips
      const snow = card(at, {
        outline: snowCapOutline(-Lr / 2, Lr / 2, rl + 0.03, s.snowLine ?? 0.18, 60 + k, 0.13), t: 0.07, seed: 70 + k,
        paint: p => { p.rect(-Lr / 2 - 0.2, -0.4, Lr + 0.4, rl + 0.6, C.snow); p.tex(g2 => { const gr = g2.createLinearGradient(0, -0.2, 0, 0.5); gr.addColorStop(0, 'rgba(170,190,215,0.5)'); gr.addColorStop(1, 'rgba(170,190,215,0)'); g2.fillStyle = gr; g2.fillRect(-Lr, -0.4, Lr * 2, 0.9); }); p.grain(-Lr / 2, -0.4, Lr, rl + 0.6, 0.06); },
        print: false,
      });
      snow.position.z = 0.072; rm.add(snow);
      const final = -(Math.PI / 2 - pitch);
      const dr = B.driver({ t0: t0 + 1.3 + (first ? 0 : 0.14), w: 'roof', latch: 0.06 });
      out.roofs = out.roofs || []; out.roofs.push({ group: RG, final, first, len: Lr, rl, name });
      RG.userData.final = final;
      RG.userData.dr = dr;
      // chimney (optional, on one roof panel)
      if (s.chimney && s.chimney.side === name) chimney(world, at, rm, s, pitch, t0);
    }
    // the wall itself: lies flat outward (a little raised by whatever is folded under it), stands up
    const stack = (eave ? T + 0.075 + (s.chimney && s.chimney.side === name ? 0.09 : 0) : 0) + relief;
    const flat = Math.PI / 2 - Math.asin(Math.min(0.5, (stack + 0.004) / h));
    const dw = B.driver({ t0: t0 + (eave ? 0 : 0.22) + k * 0.07, w: 'wall' });
    B.on(() => {
      H.rotation.x = flat * (1 - dw.v);
      if (RG) {
        // relative angle to the wall: π+δ while flat (lying under it, flat on the sheet) … π while standing,
        // then the swing over the top
        const dr = RG.userData.dr;
        const hang = Math.PI + (Math.PI / 2 - flat) * (1 - dw.v) - 0.03 * dw.v;
        RG.rotation.x = hang + (RG.userData.final - hang) * dr.v;
      }
    });
    out.walls[name] = { H, G, L, eave, spec, outline, holes };
    k++;
  }
  // warm light inside for the night
  const lamp = new THREE.PointLight('#ffad5c', 0, 7.5, 1.6);
  lamp.position.set(0, h * 0.55, 0); g.add(lamp);
  const lampE = { light: lamp, glowT: s.glowT, power: s.lampPower ?? 7, boost: 1 };
  out.lights.push(lampE); world.lamps.push(lampE);
  // click the house: its paper door swings open on its hinge (and closes again by itself unless someone is
  // walking through it), the room inside glows. The film opens it on its own schedule (s.filmDoor, in film
  // time), a pure function of time so every frame of the recording can be drawn on its own.
  if (out.doors.length) {
    const st = { from: 0, to: 0, t: -1e9, v: 0, hold: false, open: 0 };
    const tGate = t0 + 4.5;
    const go = (to, A) => { st.from = st.v; st.to = to; st.t = A; };
    // hold(true) keeps it open while someone walks through; once let go it shuts a little later
    out.door = { st, open: A => { if (st.to < 0.5) go(1, A); }, close: A => { if (st.to > 0.5) go(0, A); }, get v() { return st.open; },
      hold: (on, A) => { if (st.hold && !on) st.rel = A; st.hold = on; } };
    // a click opens the door; a click on an open door is an invitation to step inside
    world.click(g, A => { if (st.to > 0.5) return { kind: 'enter', name: s.name }; go(1, A); return { kind: 'door', name: s.name, text: s.label || s.name }; }, s.name);
    world.ambient.push((A, T) => {
      if (st.to > 0.5 && !st.hold && A - st.t > 7 && A - (st.rel ?? -1e9) > 2.5) go(0, A);
      const p = springResp(A - st.t, st.to > 0.5 ? 1.1 : 1.5, st.to > 0.5 ? 0.5 : 0.62);
      st.v = st.from + (st.to - st.from) * p;
      const F = world.F ?? -1;
      const vF = s.filmDoor != null && F >= 0 ? clamp(springResp(F - s.filmDoor, 0.85, 0.55), 0, 1.1) : 0;
      const v = Math.max(st.v, vF) * clamp((T - tGate) / 0.6);
      st.open = v;
      for (const d of out.doors) d.group.rotation.y = -1.8 * v;
      lampE.boost = 1 + 0.9 * clamp(v);
      // by day the lamp is lit too while the room is open or someone is inside
      lampE.min = 0.85 * Math.max(clamp(v), world.inside === s.name ? 1 : 0);
    });
  }
  return out;
}

// A chimney tube on a roof panel: lies collapsed on the roof, stands up about its uphill edge, pops
// open (a parallelogram tube), closes its snow lid, and a chain of cardstock smoke puffs unfurls.
function chimney(world, at, roofMesh, s, pitch, t0) {
  const B = world.build;
  const { x: cxr = 0.6, y: cyr = 0.75, wx = 0.42, wz = 0.36, H = 0.95, color = C.brick } = s.chimney;
  const drop = wz * Math.tan(pitch); // the downhill side reaches lower
  const C0 = new THREE.Group(); C0.position.set(cxr, cyr, 0.07); roofMesh.add(C0);
  const standG = new THREE.Group(); C0.add(standG);
  const t = 0.022;
  const art = (x0, x1) => p => { bricks(p, x0 - 0.05, -drop - 0.1, x1 - x0 + 0.1, H + drop + 0.2, color, { rows: 10, cols: 3, seed: 8 }); p.rect(x0 - 0.05, H - 0.09, x1 - x0 + 0.1, 0.09, shade(color, -0.25), { ink: false }); };
  // back wall at z = 0 (uphill side), printed face toward -z
  const back = card(at, { outline: [[-wx / 2, 0], [wx / 2, 0], [wx / 2, H], [-wx / 2, H]], t, jitter: 0.002, paint: art(-wx / 2, wx / 2), print: false });
  back.rotation.y = Math.PI; standG.add(back);
  // left wall hinged at the back-left corner; the front wall hinged at its far end; right wall at back-right
  const LH = new THREE.Group(); LH.position.set(-wx / 2, 0, 0); standG.add(LH);
  const left = card(at, { outline: [[0, 0], [wz, -drop], [wz, H], [0, H]], t, jitter: 0.002, paint: art(0, wz), print: false });
  LH.add(left);
  const FH = new THREE.Group(); FH.position.set(wz, 0, 0); LH.add(FH);
  const front = card(at, { outline: [[0, -drop], [wx, -drop], [wx, H], [0, H]], t, jitter: 0.002, paint: art(0, wx), print: false });
  FH.add(front);
  const RH = new THREE.Group(); RH.position.set(wx / 2, 0, 0); standG.add(RH);
  const right = card(at, { outline: [[0, 0], [-wz, -drop], [-wz, H], [0, H]], t, jitter: 0.002, paint: art(-wz, 0), print: false });
  right.rotation.y = Math.PI; RH.add(right);
  // snow lid, hinged on the back wall's top edge: stands up as an extension of the back wall, then closes
  const LidH = new THREE.Group(); LidH.position.set(0, H + t, 0); standG.add(LidH);
  const lid = card(at, { outline: snowCapOutline(-wx / 2 - 0.05, wx / 2 + 0.05, wz + 0.07, 0.0, 91, 0.05), t: 0.045, jitter: 0.004, paint: p => p.rect(-1, -1, 2, 2, C.snow), print: false });
  lid.rotation.y = Math.PI; LidH.add(lid);
  // smoke: a hinged chain of puffs rising out of the tube
  const puffs = [];
  const smokeBase = new THREE.Group(); smokeBase.position.set(0, H + 0.06, wz / 2); standG.add(smokeBase);
  let parent = smokeBase;
  for (let i = 0; i < 4; i++) {
    const sz = 0.3 + i * 0.09;
    const PG = new THREE.Group(); parent.add(PG);
    const pts = []; const r = rng(200 + i);
    const ph = r() * 6;
    for (let q = 0; q < 64; q++) { const a = (q / 64) * Math.PI * 2; const lob = 1 + 0.07 * Math.cos(a * 3 + ph) + 0.05 * Math.cos(a * 5 + ph * 1.7); pts.push([Math.cos(a) * sz * 0.6 * lob, sz * 0.48 + Math.sin(a) * sz * 0.46 * lob]); }
    const pm = card(at, { outline: pts, t: 0.024, jitter: 0.004, paint: p => { p.rect(-1, -0.3, 2, 2, '#f6f3ee'); p.tex(g2 => { const gr = g2.createLinearGradient(0, 0, 0, sz); gr.addColorStop(0, 'rgba(150,162,185,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(-1, -0.3, 2, sz + 0.4); }); }, print: false });
    pm.userData.castWhenBuilt = false;
    PG.add(pm);
    const next = new THREE.Group(); next.position.set(0, sz * 0.82, 0); PG.add(next);
    puffs.push({ PG, i });
    parent = next;
  }
  const dS = B.driver({ t0: t0 + 2.25, w: 'flap' });
  const dO = B.driver({ t0: t0 + 2.6, w: 'flap', latch: 0.25 });
  const dL = B.driver({ t0: t0 + 2.95, w: 'tiny', latch: 0.4 });
  const dP = puffs.map((_, i) => B.driver({ t0: t0 + 3.15 + i * 0.14, w: 'tiny' }));
  const standFinal = Math.PI / 2 - pitch;
  const pose = { sway: 0 };
  B.on(() => {
    standG.rotation.x = standFinal * dS.v;
    const beta = lerp(0.05, Math.PI / 2, clamp(dO.v, 0, 1.03));
    LH.rotation.y = -beta; RH.rotation.y = -beta; FH.rotation.y = beta;
    LidH.rotation.x = (Math.PI / 2) * dL.v;
    smokeBase.visible = dP[0].v > 0.002;
    puffs.forEach(({ PG, i }) => { PG.rotation.x = -(Math.PI / 2) * (1 - dP[i].v); PG.rotation.z = pose.sway * (i + 1) * 0.5; });
  });
  const tLive = t0 + 3.15 + 3 * 0.14 + 0.6;
  world.ambient.push((A, T) => {
    if (dP[3].v < 0.9) return;
    const k = clamp((T - tLive) / 2.0);
    puffs.forEach(({ PG, i }) => {
      PG.rotation.z = k * (0.1 + 0.07 * Math.sin(A * 0.6 + i * 0.8));
      PG.rotation.y = k * 0.35 * Math.sin(A * 0.25 + i * 1.3);
      PG.rotation.x = -(Math.PI / 2) * (1 - dP[i].v) + k * 0.05 * Math.sin(A * 0.45 + i);
    });
  });
}
