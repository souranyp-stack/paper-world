// Falling paper snow: little six-pointed flakes punched from thin white paper. They start drifting
// down as the village wakes (18.4 s), flutter as they fall, settle flat on the ground for a moment and
// are recycled at the top. Every flake's position is a pure function of time (seekable, repeatable).
import * as THREE from 'three';
import { cardGeo } from './paper.js';
import { hash1, clamp, smooth } from './util.js';

function flakeOutline(r = 0.06) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arm = [[0.0, 0.18], [0.45, 0.16], [0.5, 0.42], [0.62, 0.14], [1.0, 0.07], [1.0, -0.07], [0.62, -0.14], [0.5, -0.42], [0.45, -0.16], [0.0, -0.18]];
    for (const [u, v] of arm) {
      if (u === 0) continue;
      const x = u * r, y = v * r * 0.55;
      pts.push([x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
    }
  }
  return pts;
}

// roofs: the houses' footprints ({ x, z, rot, w, d, h, gH, ridgeX, ov }); a flake that reaches a roof
// settles there and fades, so no snow ever falls inside a room
export function makeSnow(scene, { count = 520, t0: start = 18.4, area = [30, 21.2], top = 8, roofs = [] } = {}) {
  let t0 = start;
  const RF = roofs.map(r => ({ ...r, c: Math.cos(r.rot || 0), s: Math.sin(r.rot || 0) }));
  const roofY = (x, z) => {
    let y = -1;
    for (const r of RF) {
      const dx = x - r.x, dz = z - r.z, lx = dx * r.c - dz * r.s, lz = dx * r.s + dz * r.c;
      const al = Math.abs(r.ridgeX ? lx : lz), ac = Math.abs(r.ridgeX ? lz : lx);
      const hl = (r.ridgeX ? r.w : r.d) / 2 + r.ov, hs = (r.ridgeX ? r.d : r.w) / 2;
      if (al < hl && ac < hs + r.ov) y = Math.max(y, r.h + r.gH * (1 - ac / hs) + 0.03);
    }
    return y;
  };
  const geo = cardGeo(flakeOutline(1), { t: 0.08, jitter: 0, step: 1 });
  for (const k of ['uv1', 'aFace', 'aWash', 'aGlow']) geo.deleteAttribute(k);
  const mat = new THREE.MeshStandardMaterial({ color: '#fbf8f2', roughness: 0.92, metalness: 0, side: THREE.DoubleSide, emissive: '#b8b2a8', emissiveIntensity: 0.32 }); // punched white paper catches light from every side
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false; mesh.receiveShadow = false;
  scene.add(mesh);
  const F = [...Array(count)].map((_, i) => ({
    v: 0.36 + hash1(i * 3.1) * 0.28,           // fall speed (paper drifts slowly)
    off: hash1(i * 7.7) * 3.5,                 // when it first appears
    y0: 0.5 + hash1(i * 11.3) * (top - 0.5),   // first appearance: anywhere in the air, as if it had been snowing
    s: 0.075 + hash1(i * 1.3) * 0.06,          // size
    sw: 0.25 + hash1(i * 5.9) * 0.35,          // sway amplitude
    sf: 0.6 + hash1(i * 9.2) * 0.9,            // sway frequency
    spin: (hash1(i * 4.4) - 0.5) * 5,
    ax: new THREE.Vector3(hash1(i * 2.2) - 0.5, hash1(i * 6.6) - 0.5, hash1(i * 8.8) - 0.5).normalize(),
  }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qf = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const REST = 2.4;
  let on = true;
  // one flake at time s since it first appeared: falls from y0 (then from the top on every later pass),
  // rests flat on the snow, shrinks away and starts again at a new spot
  const place = (i, f, s, A) => {
    const fall0 = (f.y0 - 0.012) / f.v, cyc = (top - 0.012) / f.v + REST;
    let n = 0, w = s, y0 = f.y0, fall = fall0, k = smooth(0, 0.6, s);
    if (s >= fall0 + REST) { const s2 = s - fall0 - REST; n = 1 + Math.floor(s2 / cyc); w = s2 - (n - 1) * cyc; y0 = top; fall = cyc - REST; k = smooth(0, 0.5, w); }
    const x0 = (hash1(i * 13.1 + n * 7.3) - 0.5) * area[0], z0 = (hash1(i * 17.9 + n * 3.7) - 0.5) * area[1];
    if (w < fall) {
      const y = y0 - w * f.v, ph = A;
      p.set(x0 + Math.sin(ph * f.sf + i) * f.sw, y, z0 + Math.cos(ph * f.sf * 0.8 + i * 1.3) * f.sw * 0.6);
      q.setFromAxisAngle(f.ax, A * f.spin + i);
      // flatten as it nears the ground so it lands lying down
      const land = smooth(0.8, 0, y);
      if (land > 0) q.slerp(qf, land);
    } else {
      const ph = A - (w - fall);
      p.set(x0 + Math.sin(ph * f.sf + i) * f.sw, 0.012, z0 + Math.cos(ph * f.sf * 0.8 + i * 1.3) * f.sw * 0.6);
      q.copy(qf);
      k = 1 - smooth(REST - 0.7, REST, w - fall);
    }
    return k;
  };
  return {
    mesh,
    set enabled(v) { on = v; mesh.visible = v; },
    // ambient time at which the first flakes leave the top (moved on a replay)
    set start(v) { t0 = v; }, get start() { return t0; },
    // vis: 0..1 overall presence (the director fades the snow in as the village wakes)
    // cam: the camera position; a flake right in front of the lens fades rather than filling the frame
    update(A, vis = 1, cam = null) {
      if (!on) return;
      const u = vis > 0 ? A - t0 : 0;
      mesh.visible = u > 0;
      if (u <= 0) return;
      for (let i = 0; i < count; i++) {
        const f = F[i], st = u - f.off;
        if (st < 0) { m.makeScale(0, 0, 0); mesh.setMatrixAt(i, m); continue; }
        let k = place(i, f, st, A) * vis;
        const ry = roofY(p.x, p.z);
        if (ry > 0) k *= smooth(ry - 0.02, ry + 0.07, p.y);
        if (cam) k *= smooth(0.4, 1.3, p.distanceTo(cam));
        sc.setScalar(f.s * k);
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
