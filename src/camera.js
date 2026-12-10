// Camera director: a continuous, keyframed crane move for the intro (one smooth spline through time,
// no stop-and-go), rack focus for the tilt-shift lens, then free orbit for exploring.
import * as THREE from 'three';
import { clamp, lerp, smooth, DEG } from './util.js';
import { RINK } from './ground.js';

const TREE = [0, 3.0, -0.4];
// t, target xyz, azimuth°, elevation°, distance, fov, focus point, aperture
const KEYS_16x9 = [
  [0.0, [0, 0, 0], 0, 90, 47, 30, null, 0],
  [3.0, [0, 0, 0], 0, 90, 44.5, 30, null, 0],
  [5.6, [0, 0, 0.3], 0, 88.5, 40.5, 30, null, 0],
  [8.0, [0, 0.4, -1.2], -4, 62, 32, 30, [0, 1.2, -5], 10],
  [10.4, [0, 0.9, -1.4], -12, 43, 27.5, 30, [-1, 1.2, -5], 22],
  [12.6, [0.4, 1.4, -0.8], 2, 35, 22.5, 30, TREE, 30],
  [14.8, [3.4, 1.0, 1.6], 24, 29, 18.5, 30, [4.8, 0.8, 3.0], 36],
  [16.8, [5.0, 0.9, 2.8], 36, 21, 14.5, 30, [6.4, 0.8, 3.0], 42],
  [18.8, [5.6, 1.1, 3.8], 46, 15.5, 12.8, 30, [6.2, 0.8, 5.6], 46],
  [20.8, [2.4, 1.5, 4.6], 20, 13.5, 13.0, 30, [1.6, 0.9, 5.4], 46],
  [21.6, [1.2, 1.6, 4.4], 10, 13.5, 13.4, 30, TREE, 44],
  [23.2, [-2.6, 1.7, 3.6], -14, 15, 14.8, 30, TREE, 42],
  [25.2, [-1.4, 1.6, 0.2], -24, 24, 21.5, 30, TREE, 34],
  [28.0, [0, 0.5, 0.5], -8, 38, 37.5, 30, TREE, 16],
];
// vertical: the sheet is turned to run up the screen while flat, and the crane swings round to the front
const KEYS_9x16 = [
  [0.0, [0, 0, 0], 90, 90, 58, 40, null, 0],
  [3.0, [0, 0, 0], 90, 90, 54, 40, null, 0],
  [5.6, [0, 0, 0], 90, 88.5, 50, 40, null, 0],
  [8.0, [0, 0.4, -1.0], 66, 64, 41, 40, [0, 1.2, -5], 8],
  [10.4, [0, 0.9, -1.2], 38, 46, 34, 40, [-1, 1.2, -5], 18],
  [12.6, [0, 1.6, -0.6], 18, 34, 27, 40, TREE, 24],
  [14.8, [3.6, 1.0, 1.8], 28, 28, 22, 40, [4.8, 0.8, 3.0], 30],
  [16.8, [5.2, 1.0, 2.8], 40, 20, 17.5, 40, [6.4, 0.8, 3.0], 36],
  [18.8, [5.6, 1.2, 3.8], 48, 15.5, 15.5, 40, [6.2, 0.8, 5.6], 40],
  [20.8, [2.4, 1.6, 4.6], 22, 13.5, 15.5, 40, [1.6, 0.9, 5.4], 40],
  [21.6, [1.2, 1.8, 4.4], 12, 13.5, 16, 40, TREE, 38],
  [23.2, [-2.2, 1.9, 3.6], -12, 15, 17.5, 40, TREE, 36],
  [25.2, [-1.0, 1.8, 0.2], -20, 24, 25, 40, TREE, 30],
  [28.0, [0, 1.6, -0.9], -4, 32, 37, 40, TREE, 24],
];

// The film goes on past the build (film time F > 28): it comes down from the overview round the left of
// the tree, up the path to Santa's workshop as its door swings open, through the doorway at eye height
// and slowly round the room: the fire, the back wall and the elf at his bench. Then it turns and walks
// back out into the village: the kids cross the path ahead, it goes round the plaza outside the tree's
// fence and under the lanterns, past the elves and Santa in his sleigh, waits at the rink's gate while a
// skater sweeps past, glides onto the ice and turns round among the skaters to face the village, and
// rises straight up over the rink into a last look at the whole of it.
// t, camera, target, fov, focus point (null: the target), aperture
const FIRE = [1.3, 0.5, -7.85], ELF = [-1.42, 0.62, -6.7], DOOR = [0, 0.85, -5.65], NICE = [-0.85, 0.98, -5.72];
const FILM_16x9 = [
  [32, [-5.2, 8.6, 9.0], [-0.4, 2.2, -2.0], 32, [0, 2.6, -0.6], 22],
  [34.6, [-2.0, 2.7, -2.3], [0, 1.05, -5.65], 42, DOOR, 16],
  [36.2, [0, 1.05, -3.85], [0, 0.98, -6.4], 50, DOOR, 10],
  [37.8, [0, 0.98, -5.45], [0, 0.92, -7.6], 54, [0, 0.9, -7.4], 8],
  [39.4, [0.1, 0.95, -6.25], [1.2, 0.8, -8.0], 54, FIRE, 7],
  [42, [0.25, 0.93, -6.35], [-0.3, 0.9, -8.15], 54, [-0.3, 0.9, -7.9], 7],
  [44.8, [-0.42, 1.15, -5.92], [-1.45, 0.58, -6.95], 58, ELF, 6],
  [47.6, [-0.58, 1.1, -5.96], [-1.5, 0.6, -7.05], 56, ELF, 6],
  // back out: turn past the toy shelves and the Nice List by the door, and step out into the snow
  [49.8, [-0.4, 1.0, -6.3], [-2.67, 0.88, -6.70], 56, null, 7],
  [51.25, [-0.17, 0.95, -6.18], [-2.05, 0.95, -4.86], 54, NICE, 8],
  [52.4, [-0.02, 0.92, -5.62], [-0.42, 0.89, -3.35], 52, null, 9],
  // round the plaza at eye height (the walker's eye, 0.88); the kids cross the path ahead, in focus
  [53.5, [0.03, 0.88, -4.85], [1.13, 0.86, -2.49], 50, [0.5, 0.8, -3.8], 10],
  [54.6, [0.9, 0.88, -4.5], [2.12, 0.86, -2.2], 50, [0.65, 0.8, -3.8], 10],
  [55.69, [1.6, 0.88, -3.95], [2.35, 0.86, -1.46], 50, null, 10],
  [56.76, [2.05, 0.88, -3.2], [2.6, 0.86, -0.66], 50, null, 10],
  [58.27, [2.95, 0.88, -2.35], [2.4, 0.86, 0.19], 50, null, 10],
  [60.02, [3.42, 0.88, -1.0], [2.04, 0.86, 1.21], 50, null, 10],
  [61.49, [3.25, 0.88, 0.2], [2.45, 0.86, 2.67], 50, null, 10],
  // wide of the elves, a look at Santa in his sleigh, and past the elf by the rink, close and in focus
  [63.4, [2.85, 0.88, 1.55], [3.82, 0.86, 3.96], 50, [3.3, 0.6, 2.72], 9],
  [64.6, [2.45, 0.88, 2.25], [4.05, 0.88, 3.95], 50, [4.63, 0.95, 3.95], 9],
  [65.6, [2.27, 0.88, 3.0], [3.15, 0.6, 4.7], 50, [3.15, 0.55, 4.7], 11],
  [66.2, [2.2, 0.88, 3.45], [3.15, 0.6, 4.7], 50, [3.15, 0.55, 4.7], 12],
  [67.6, [2.27, 0.88, 4.4], [3.3, 0.6, 4.75], 50, [3.15, 0.55, 4.7], 13],
  // along the boards to the gate, and stop there while a skater sweeps past close, in focus
  [69.2, [2.95, 0.88, 5.35], [5.9, 0.86, 4.95], 50, null, 10],
  [70.6, [3.9, 0.88, 5.15], [6.2, 0.86, 6.5], 50, null, 10],
  [71.8, [4.85, 0.88, 5.0], [6.25, 0.86, 7.2], 50, null, 10],
  [72.7, [5.38, 0.88, 4.98], [5.85, 0.86, 7.55], 50, [5.55, 0.6, 5.9], 9],
  [73.3, [5.52, 0.88, 5.03], [5.75, 0.86, 7.58], 50, [5.9, 0.6, 5.88], 9],
  [73.85, [5.62, 0.88, 5.17], [5.55, 0.86, 7.65], 50, [6.2, 0.6, 5.92], 9],
  // onto the ice behind it: glide to the middle, inside the skaters' circle, and turn round to the village
  [74.6, [5.75, 0.88, 5.75], [5.2, 0.86, 8.0], 50, null, 9],
  [75.9, [5.85, 0.88, 6.45], [4.2, 0.86, 9.19], 50, null, 9],
  [77.45, [5.9, 0.89, 6.6], [2.71, 0.88, 6.88], 50, null, 9],
  [79.1, [5.93, 0.92, 6.62], [2.59, 0.98, 3.61], 49, null, 10],
  // and rise straight up over the rink while the skaters circle below, then away into the whole lit village
  [80.7, [5.95, 1.45, 6.63], [2.5, 1.0, 2.85], 46, null, 13],
  [83.0, [6.0, 3.3, 6.7], [2.0, 0.9, 1.9], 42, null, 18],
  [85.2, [6.15, 5.95, 7.12], [1.45, 0.75, 1.05], 39, null, 21],
  [86.6, [6.5, 8.3, 10.2], [1.0, 0.65, 0.8], 37, null, 23],
  [88.3, [6.9, 11.6, 16.3], [0.6, 0.55, 0.55], 35, [0.4, 0.9, 0.1], 26],
  [90.8, [6.9, 15.0, 22.8], [0.3, 0.4, 0.4], 34, [0.2, 0.9, -0.2], 28],
];
export const FILM_END = { '16x9': 91.8 };

// monotone cubic interpolation (Fritsch–Carlson) through (t, v) keys: smooth velocity, no overshoot
function monotone(ts, vs) {
  const n = ts.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (ts[i + 1] - ts[i - 1])) / ((2 * ts[i + 1] - ts[i] - ts[i - 1]) / d[i - 1] + (ts[i + 1] + ts[i] - 2 * ts[i - 1]) / d[i]);
  return t => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], s = (t - ts[i]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}

export class Director {
  constructor(camera, post, { fmt, world, village }) {
    this.cam = camera; this.post = post; this.fmt = fmt;
    const K = fmt === '9x16' ? KEYS_9x16 : KEYS_16x9;
    const ts = K.map(k => k[0]);
    const ch = i => monotone(ts, K.map(k => (typeof i === 'function' ? i(k) : k[i])));
    this.f = {
      tx: ch(k => k[1][0]), ty: ch(k => k[1][1]), tz: ch(k => k[1][2]),
      az: ch(2), el: ch(3), dist: ch(4), fov: ch(5), ap: ch(7),
      fx: ch(k => (k[6] || k[1])[0]), fy: ch(k => (k[6] || k[1])[1]), fz: ch(k => (k[6] || k[1])[2]),
    };
    // the film track: picks up the build's last pose and keeps going in camera/target keys
    if (fmt === '16x9') {
      const T0 = ts[ts.length - 1], r = this.sample(T0), el = r.el * DEG, az = r.az * DEG;
      const first = [T0, [r.tx + Math.sin(az) * Math.cos(el) * r.dist, r.ty + Math.sin(el) * r.dist, r.tz + Math.cos(az) * Math.cos(el) * r.dist], [r.tx, r.ty, r.tz], r.fov, [r.fx, r.fy, r.fz], r.ap];
      const FK = [first, ...FILM_16x9], ft = FK.map(k => k[0]);
      const fc = g => monotone(ft, FK.map(g));
      this.filmT0 = T0;
      this.fk = {
        px: fc(k => k[1][0]), py: fc(k => k[1][1]), pz: fc(k => k[1][2]),
        tx: fc(k => k[2][0]), ty: fc(k => k[2][1]), tz: fc(k => k[2][2]),
        fov: fc(k => k[3]), ap: fc(k => k[5]),
        fx: fc(k => (k[4] || k[2])[0]), fy: fc(k => (k[4] || k[2])[1]), fz: fc(k => (k[4] || k[2])[2]),
      };
      this.gait = this.walk(T0, ft[ft.length - 1] + 1.5, village?.L?.workshop);
    }
    this.mode = 'intro';
    this.look = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 30, ap: 30, focus: null };
    this.rig = { tx: 0, ty: 0, tz: 0, az: 0, el: 90, dist: 46, fov: 30, ap: 0, fx: 0, fy: 0, fz: 0 };
    this.target = new THREE.Vector3();
    this.focusPt = new THREE.Vector3();
  }
  sample(T) { const r = {}; for (const k in this.f) r[k] = this.f[k](T); return r; }
  // The film's walk, tabled at 120 Hz: distance walked over the ground (the step phase), how much the lens
  // is walking (speed at eye height; gliding on the ice is not walking) and how far it is indoors.
  // Everything is a function of film time, so any frame and the soundtrack agree.
  walk(t0, t1, house) {
    const dt = 1 / 120, n = Math.ceil((t1 - t0) / dt) + 1, f = this.fk;
    const D = new Float32Array(n), W = new Float32Array(n), ICE = new Float32Array(n), IN = new Float32Array(n), V = new Float32Array(n), EYE = new Float32Array(n);
    let d = 0, x0 = f.px(t0), z0 = f.pz(t0);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * dt, x = f.px(t), y = f.py(t), z = f.pz(t);
      const step = Math.hypot(x - x0, z - z0); d += step; x0 = x; z0 = z;
      const e = ((x - RINK.x) / RINK.rx) ** 2 + ((z - RINK.z) / RINK.rz) ** 2;
      const ice = 1 - smooth(0.8, 1.0, e);
      V[i] = step / dt; D[i] = d; ICE[i] = ice; EYE[i] = 1 - smooth(1.0, 1.15, y);
      W[i] = smooth(0.22, 0.5, V[i]) * (1 - ice) * (1 - smooth(1.05, 1.3, y));
      IN[i] = house && Math.abs(x - house.x) < house.w / 2 && z < house.z + house.d / 2 ? 1 : 0;
    }
    // speed is a difference of samples: soften it, and ease the indoors flag over a second either side
    const soft = (A, r) => { const B = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { s += A[j]; c++; } B[i] = s / c; } return B; };
    return { t0, dt, n, D, W: soft(W, 12), ICE, EYE, IN: soft(IN, 110), V: soft(V, 12), STEP: 0.42 };
  }
  gaitAt(t) {
    const g = this.gait, u = clamp((t - g.t0) / g.dt, 0, g.n - 1), i = Math.min(g.n - 2, Math.floor(u)), k = u - i;
    const at = A => A[i] + (A[i + 1] - A[i]) * k;
    return { D: at(g.D), w: at(g.W), ice: at(g.ICE), inside: at(g.IN), v: at(g.V) };
  }
  // the walk's footsteps (snow outside, boards inside) and skate strokes on the ice, for the soundtrack
  filmSteps() {
    const g = this.gait, ev = [];
    if (!g) return ev;
    let last = Math.floor(g.D[0] / g.STEP), lastSkate = -9;
    for (let i = 1; i < g.n; i++) {
      const t = g.t0 + i * g.dt, k = Math.floor(g.D[i] / g.STEP);
      if (k !== last && g.W[i] > 0.12) ev.push({ t, k: 'step', g: 0.35 + 0.65 * g.W[i], wood: g.IN[i] > 0.5 ? 1 : 0, film: 1 });
      last = k;
      if (g.ICE[i] > 0.6 && g.EYE[i] > 0.5 && g.V[i] > 0.12 && t - lastSkate > 1.15) { ev.push({ t, k: 'skate', g: Math.min(1, g.V[i] / 0.45), film: 1 }); lastSkate = t; }
    }
    return ev;
  }
  // the winter air is muffled while the film is indoors
  filmAir(t) { return this.gait ? 1 - 0.7 * this.gaitAt(t).inside : 1; }
  place(r) {
    const el = clamp(r.el, -10, 89.999) * DEG, az = r.az * DEG;
    this.target.set(r.tx, r.ty, r.tz);
    const c = this.cam;
    c.position.set(r.tx + Math.sin(az) * Math.cos(el) * r.dist, r.ty + Math.sin(el) * r.dist, r.tz + Math.cos(az) * Math.cos(el) * r.dist);
    c.quaternion.setFromEuler(new THREE.Euler(-el, az, 0, 'YXZ'));
    if (c.fov !== r.fov) { c.fov = r.fov; c.updateProjectionMatrix(); }
    this.focusPt.set(r.fx, r.fy, r.fz);
    // focus distance along the view axis
    const v = this.focusPt.clone().sub(c.position);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
    this.post.focus = Math.max(0.5, v.dot(fwd));
    this.post.aperture = r.ap;
  }
  // camera near plane: close to the paper (walking, inside a room) it has to come in
  near(n) { const c = this.cam; if (c.near !== n) { c.near = n; c.updateProjectionMatrix(); } }
  film(F) {
    const f = this.fk, c = this.cam, v = k => f[k](F);
    c.position.set(v('px'), v('py'), v('pz'));
    this.target.set(v('tx'), v('ty'), v('tz'));
    // walking: the eye dips at every footfall and sways a touch toward the foot it stands on; the gaze
    // stays put (the head steadies itself), so the bob reads as walking, never as camera shake
    const G = this.gait && this.gaitAt(F);
    if (G && G.w > 0.001) {
      const ph = (G.D / this.gait.STEP) * Math.PI;
      const hx = this.target.x - c.position.x, hz = this.target.z - c.position.z, hl = Math.hypot(hx, hz) || 1;
      const bob = -0.0065 * G.w * Math.cos(2 * ph), sway = 0.004 * G.w * Math.sin(ph);
      c.position.x += (-hz / hl) * sway; c.position.z += (hx / hl) * sway; c.position.y += bob;
    }
    c.up.set(0, 1, 0); c.lookAt(this.target);
    const fov = v('fov'); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); }
    this.near(clamp(0.04 + (c.position.y - 1.2) * 0.09, 0.04, 0.2)); // comes in smoothly as the lens nears the paper
    this.focusPt.set(v('fx'), v('fy'), v('fz'));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
    this.post.focus = Math.max(0.3, this.focusPt.clone().sub(c.position).dot(fwd));
    this.post.aperture = v('ap');
  }
  update(T, A, F = -1) {
    if (this.mode === 'intro' && this.fk && F > this.filmT0) { this.film(F); return; }
    if (this.mode !== 'look') this.near(0.2);
    if (this.mode === 'intro') { Object.assign(this.rig, this.sample(T)); this.place(this.rig); }
    else if (this.mode === 'rig') this.place(this.rig);
    else if (this.mode === 'free' && this.controls) {
      this.controls.update();
      const c = this.cam, t = this.controls.target, dist = c.position.distanceTo(t);
      this.target.copy(t);
      this.post.focus = dist;
      // the closer you lean in, the shallower the miniature's depth of field
      this.post.aperture = clamp(lerp(46, 14, (dist - 7) / 30), 14, 46);
    } else if (this.mode === 'look') {
      // a free camera pose (walk mode, the sleigh chase, blends between modes)
      const L = this.look, c = this.cam;
      this.near(L.near ?? 0.2);
      c.position.copy(L.pos); c.up.set(0, 1, 0); c.lookAt(L.target);
      if (c.fov !== L.fov) { c.fov = L.fov; c.updateProjectionMatrix(); }
      this.target.copy(L.target);
      this.post.focus = Math.max(0.5, L.focus ?? c.position.distanceTo(L.target));
      this.post.aperture = L.ap;
    }
  }
}
