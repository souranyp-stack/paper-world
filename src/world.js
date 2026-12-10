// The world registry: every structure registers its flat "print roots", fold guides, clickable parts,
// lights and idle animations here. bake() lays the whole world flat once to print the template.
import * as THREE from 'three';
import { Build, springResp } from './fold.js';
import { SHEET } from './paper.js';
import { clamp, bounds } from './util.js';

const { W, D } = SHEET;
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

export class World {
  constructor(scene) {
    this.scene = scene;
    this.build = new Build();
    this.roots = [];
    this.folds = [];
    this.clickables = [];
    this.ambient = [];   // (A, dt) => void, idle life
    this.lamps = [];     // { pos, glowT, color, intensity }
    this.groundInk = []; // fns(blueprint) drawing ground features into the template
    this.paths = {};     // named walk paths
    this.flat = [];      // flat-pose footprints of every card (layout checks)
  }
  // A structure that starts lying flat on the sheet. Returns the group to build into.
  root(name, { x = 0, z = 0, rot = 0, inkT = 3.3, cutT = 5.0, sweep = [0, 1] } = {}) {
    const lift = new THREE.Group(); lift.name = name + ':lift';
    const g = new THREE.Group(); g.name = name;
    g.position.set(x, 0, z); g.rotation.y = rot;
    lift.add(g);
    this.scene.add(lift);
    const r = { name, lift, group: g, inkT, cutT, sweep, stackH: 0, meshes: [] };
    this.roots.push(r);
    return r;
  }
  fold(obj, a, b, t0 = 4.4) { this.folds.push({ obj, a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), t0 }); }
  click(obj, fn, label) { obj.traverse(o => { if (o.isMesh) o.userData.click = { fn, label }; }); this.clickables.push(obj); }

  // pieces stay sunk inside the sheet until they are cut free, then sit on it as separate cards
  updateLift(T) {
    for (const r of this.roots) {
      const k = clamp(springResp(T - r.cutT - 0.35, 3.2, 0.7), 0, 1);
      r.lift.position.y = -(r.stackH + 0.004) * (1 - k);
      const vis = T > 2.85;
      if (r.lift.visible !== vis) r.lift.visible = vis;
      const cast = T > r.cutT + 0.2;
      if (r._cast !== cast) { r._cast = cast; for (const m of r.meshes) m.castShadow = cast && m.userData.castWhenBuilt !== false; }
    }
  }

  bake(bp) {
    const B = this.build;
    B.setAll(0);
    for (const r of this.roots) r.lift.position.y = 0;
    this.scene.updateMatrixWorld(true);
    const cards = [];
    for (const r of this.roots) {
      let maxY = 0;
      r.group.traverse(o => {
        if (!o.isMesh || !o.userData.paper) return;
        r.meshes.push(o);
        const info = o.userData.paper, g = o.geometry;
        const pos = g.attributes.position, uv1 = g.attributes.uv1, face = g.attributes.aFace, washA = g.attributes.aWash, glowA = g.attributes.aGlow;
        const M = o.matrixWorld, cap = g.userData.capCount;
        _m3.getNormalMatrix(M);
        _n.set(0, 0, 1).applyMatrix3(_m3).normalize();
        // the paper's fibres are glued to the card: a card lying flat takes them from the sheet where it
        // lies; one standing up even in the flat pose (an interior, say) takes them from its own outline
        const standing = Math.abs(_n.y) < 0.9;
        const ox = (o.id * 0.6180339) % 1, oz = (o.id * 0.3819660) % 1;
        for (let i = 0; i < pos.count; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(M);
          if (standing) uv1.setXY(i, ox + pos.getX(i) / W, oz + pos.getY(i) / D);
          else uv1.setXY(i, _v.x / W + 0.5, _v.z / D + 0.5);
          if (_v.y > maxY && !o.userData.interior) maxY = _v.y; // the rooms inside never lie on the sheet
        }
        // which printed face looks up while the world is flat?
        let up = -1;
        if (info.print) { if (_n.y > 0.92) up = 0; else if (_n.y < -0.92) up = 1; }
        const e = M.elements;
        const aff = [e[0], e[2], e[4], e[6], e[12], e[14]];
        if (!o.userData.interior) this.flat.push({ ri: this.roots.indexOf(r), poly: info.outline.map(([x, y]) => [aff[0] * x + aff[2] * y + aff[4], aff[1] * x + aff[3] * y + aff[5]]), tilt: Math.abs(_n.y) < 0.9 && (() => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; })(), ny: +_n.y.toFixed(2), y: +maxY.toFixed(3) });
        // flat height of the up face (for stacking order)
        let h = 0;
        if (up >= 0) for (let i = up * cap; i < (up + 1) * cap; i++) { _v.fromBufferAttribute(pos, i).applyMatrix4(M); h = Math.max(h, _v.y); }
        const wash = info.wash ?? (r.riseT ?? 6) - 0.55;
        const b = info.b, dir = info.washDir, dl = Math.hypot(dir[0], dir[1]) || 1;
        const span = Math.abs(b.w * dir[0] / dl) + Math.abs(b.h * dir[1] / dl) || 1;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i);
          if (up >= 0 && i >= up * cap && i < (up + 1) * cap) face.setX(i, 1);
          const along = ((x - (b.x0 + b.x1) / 2) * dir[0] + (y - (b.y0 + b.y1) / 2) * dir[1]) / dl / span + 0.5;
          washA.setX(i, wash + along * (info.washSpread ?? 0.45));
          glowA.setX(i, info.glowT ?? 1e4);
        }
        uv1.needsUpdate = face.needsUpdate = washA.needsUpdate = glowA.needsUpdate = true;
        if (up >= 0 && info.print) cards.push({ r, info, aff, h, mesh: o });
      });
      r.stackH = maxY;
    }
    // print the template: ground first, then cards from the lowest layer up (upper cards cover lower ones)
    for (const f of this.groundInk) f(bp);
    cards.sort((a, b) => a.h - b.h);
    for (const c of cards) {
      const { r, info, aff } = c;
      const world = info.outline.map(([x, y]) => [aff[0] * x + aff[2] * y + aff[4], aff[1] * x + aff[3] * y + aff[5]]);
      bp.cover(world);
      // plotted outline, then the printed design in a sweep, then the cut
      const per = world.reduce((s, p, i) => s + Math.hypot(p[0] - world[(i + 1) % world.length][0], p[1] - world[(i + 1) % world.length][1]), 0);
      const dur = clamp(0.35 + per * 0.045, 0.4, 1.3);
      const t0 = r.inkT + (c.inkOff = (r._k = (r._k || 0) + 1) * 0.06);
      bp.stroke(world, { ch: 'r', t0, t1: t0 + dur, closed: true, w: 3.4 });
      if (info.ink && info.paint) {
        bp.paintCard(info.paint, aff, info.outline);
        const sd = r.sweep;
        bp.sweep(world, t0 + 0.25, t0 + 0.25 + dur * 1.1, sd);
      }
      if (info.cut) bp.stroke(world, { ch: 'a', t0: r.cutT, t1: r.cutT + clamp(per * 0.03, 0.25, 0.7), closed: true, w: 2.4 });
    }
    // fold guides (dashed, red)
    for (const f of this.folds) {
      const a = f.a.clone().applyMatrix4(f.obj.matrixWorld), b = f.b.clone().applyMatrix4(f.obj.matrixWorld);
      bp.stroke([[a.x, a.z], [b.x, b.z]], { ch: 'b', t0: f.t0, t1: f.t0 + 0.35, w: 2.8, dash: [14, 10] });
    }
    bp.textures();
    for (const r of this.roots) r.lift.position.y = -(r.stackH + 0.004);
  }

  // Layout check: rasterise every card's flat footprint, report pieces of different structures that
  // overlap on the sheet, pieces off the sheet and cards that are not lying flat. Returns a PNG map too.
  flatMap(ppu = 40) {
    const nx = Math.ceil(W * ppu), nz = Math.ceil(D * ppu);
    const owner = new Int32Array(nx * nz).fill(-1);
    const pairs = new Map(), off = new Map(), tilted = new Set();
    const c = document.createElement('canvas'); c.width = nx; c.height = nz;
    const g = c.getContext('2d'); g.fillStyle = '#f6f0e4'; g.fillRect(0, 0, nx, nz);
    const inPoly = (x, y, p) => { let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
    for (const f of this.flat) {
      const name = this.roots[f.ri].name;
      if (f.tilt) { const [x, z] = f.poly[0]; tilted.add(`${name} ny=${f.ny} at ${x.toFixed(1)},${z.toFixed(1)}`); continue; }
      const h = (f.ri * 137.5) % 360;
      g.fillStyle = `hsla(${h},55%,55%,0.55)`; g.strokeStyle = `hsl(${h},55%,30%)`; g.lineWidth = 1;
      g.beginPath(); f.poly.forEach(([x, z], i) => { const X = (x + W / 2) * ppu, Z = (z + D / 2) * ppu; i ? g.lineTo(X, Z) : g.moveTo(X, Z); }); g.closePath(); g.fill(); g.stroke();
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of f.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      if (x0 < -W / 2 || x1 > W / 2 || z0 < -D / 2 || z1 > D / 2) off.set(name, [x0, x1, z0, z1].map(v => +v.toFixed(2)));
      const i0 = Math.max(0, Math.floor((x0 + W / 2) * ppu)), i1 = Math.min(nx - 1, Math.ceil((x1 + W / 2) * ppu));
      const j0 = Math.max(0, Math.floor((z0 + D / 2) * ppu)), j1 = Math.min(nz - 1, Math.ceil((z1 + D / 2) * ppu));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / ppu - W / 2, z = (j + 0.5) / ppu - D / 2;
        if (!inPoly(x, z, f.poly)) continue;
        const k = j * nx + i, o = owner[k];
        if (o === -1) owner[k] = f.ri;
        else if (o !== f.ri) {
          const key = o < f.ri ? o + '|' + f.ri : f.ri + '|' + o;
          const e = pairs.get(key) || { n: 0, x: 0, z: 0 }; e.n++; e.x += x; e.z += z; pairs.set(key, e);
          g.fillStyle = 'rgba(230,0,0,0.9)'; g.fillRect(i, j, 1, 1);
        }
      }
    }
    for (const r of this.roots) { if (!r.flatLabel) continue; }
    g.fillStyle = '#222'; g.font = '11px sans-serif'; g.textAlign = 'center';
    const seen = new Set();
    for (const f of this.flat) { if (f.tilt || seen.has(f.ri)) continue; seen.add(f.ri); const [x, z] = f.poly[0]; const r = this.roots[f.ri]; const p = r.group.getWorldPosition(new THREE.Vector3()); g.fillText(r.name, (p.x + W / 2) * ppu, (p.z + D / 2) * ppu); }
    const list = [...pairs.entries()].filter(([, e]) => e.n / (ppu * ppu) > 0.01).map(([k, e]) => { const [a, b] = k.split('|').map(Number); return { a: this.roots[a].name, b: this.roots[b].name, area: +(e.n / (ppu * ppu)).toFixed(3), at: [+(e.x / e.n).toFixed(1), +(e.z / e.n).toFixed(1)] }; }).sort((p, q) => q.area - p.area);
    return { overlaps: list, offSheet: [...off.entries()], tilted: [...tilted], png: c.toDataURL('image/png') };
  }
}
