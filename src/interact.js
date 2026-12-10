// Exploring the finished village: orbit and zoom, click the houses, the tree, the sleigh and everyone in
// the village, walk among them, switch day, dusk and night, sound, and fold the whole world back into
// the sheet. Replay and Blank sheet are a true rewind of the build timeline: every hinge, cut and printed
// line is a function of build time, so playing that time backwards folds each piece down along its own
// crease, closes the cuts and lifts the ink off the page, in exact reverse order.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gsap } from 'gsap';
import { SHEET } from './paper.js';
import { clamp, lerp, smoother, DEG } from './util.js';

const BLANK_T = 2.9; // build time of the blank sheet resting on the table, before the first line is printed

// what each clickable thing is called, and what a click does (shown while hovering)
const LABELS = {
  cabin: ['The log cabin', 'open the door'], workshop: ["Santa's workshop", 'open the door'], toyshop: ['The toy shop', 'open the door'],
  cocoa: ['Hot chocolate', 'open the door'], bakery: ['The gingerbread bakery', 'open the door'],
  tree: ['The tree', 'change the lights'], sleigh: ["Santa's sleigh", 'take it for a spin'],
  kid: ['Children', 'a jump for joy'], elf: ['An elf', 'a hop and a spin'], skater: ['A skater', 'a twirl'], santa: ['Santa', 'a wave'], deer: ['A reindeer', 'it rears up'],
};
const MOODS = ['dusk', 'night', 'day'];
const MOOD_UI = {
  dusk: { next: 'Night', toast: 'Golden hour' },
  night: { next: 'Day', toast: 'Night falls' },
  day: { next: 'Dusk', toast: 'Daylight' },
};
const ICON = {
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  dusk: '<path d="M3 17h18M7 17a5 5 0 0 1 10 0"/><path d="M12 6v3M5.6 9.6l1.6 1.6M18.4 9.6l-1.6 1.6M4 21h16"/>',
};

// the sleigh's flight: a loop round the front of the village, out over the table and back in to land
// where it stood (pivot points of the sleigh; checked for clearance against every built piece)
const FLIGHT = [[4.72, 0, 3.95], [6.2, 0, 3.96], [7.9, 0.55, 4.05], [10.2, 2.1, 4.7], [12.4, 3.5, 6.7], [13.0, 4.6, 9.6], [9.5, 5.4, 12.6], [0, 5.8, 13.4],
  [-8.5, 5.8, 12.8], [-14.0, 5.9, 9.6], [-15.0, 6.0, 6.6], [-12.2, 5.9, 4.6], [-7.0, 3.3, 4.12], [-1.5, 1.45, 4.08], [2.2, 0.35, 4.0], [4.72, 0, 3.95]];

const wrapPi = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const wrap180 = a => a - 360 * Math.round(a / 360);
const touch = matchMedia('(hover: none)').matches;

export class Explorer {
  constructor(o) {
    Object.assign(this, o); // world, village, director, camera, canvas, clock, tl, mood, sound, snow, post, scene
    this.chars = o.village.chars;
    this.state = 'intro';
    this.lastT = o.clock.T;
    this.moodName = 'dusk';
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.pickRoots = o.world.roots.map(r => r.lift);
    this.keys = new Set();
    const $ = id => document.getElementById(id);
    this.ui = { header: document.querySelector('header.top'), dock: $('dock'), hint: $('hint'), toast: $('toast'),
      replay: $('bReplay'), reset: $('bReset'), mood: $('bMood'), walk: $('bWalk'), sound: $('bSound') };
    this.bind();
    this.setButtons(false);
    if (!this.sound) { const b = this.ui.sound; b.disabled = true; b.title = 'Sound is switched off for this page'; }
    setTimeout(() => this.ui.dock.classList.add('on'), 1200);
  }

  // ---------- the clocks, every frame ----------
  tick(dt) {
    const c = this.clock;
    if (this.state === 'intro') { c.A += Math.max(0, c.T - this.lastT); c.L = c.T; } // the build drives everything
    else if (this.state === 'rewind' || this.state === 'blank') { c.A += dt; c.L = c.T; if (this.rw) this.rewindCam(dt); }
    else { c.A += dt; c.L += dt; }
    this.lastT = c.T;
    if (this.state === 'cine') this.flyStep(dt);
    if (this.state === 'walk') this.walkStep(dt);
    if (this.bl) this.blendStep(dt);
    this.hoverStep();
    if (this.hovering && this.village.houses[this.hovering]) { const t = this.hoverLabel(this.hovering); if (t !== this.hoverText) this.hint(this.hoverText = t); }
  }

  // ---------- UI ----------
  bind() {
    const u = this.ui, cv = this.canvas;
    u.replay.addEventListener('click', () => (this.state === 'blank' ? this.build() : this.rewind('replay')));
    u.reset.addEventListener('click', () => this.rewind('blank'));
    u.mood.addEventListener('click', () => this.cycleMood());
    u.walk.addEventListener('click', () => (this.state === 'walk' ? this.exitWalk() : this.enterWalk()));
    u.sound.addEventListener('click', () => this.toggleSound());
    cv.addEventListener('pointerdown', e => this.onDown(e));
    addEventListener('pointerup', e => this.onUp(e));
    addEventListener('pointercancel', () => { this.down = null; this.holdWalk = false; clearTimeout(this.holdT); });
    cv.addEventListener('pointermove', e => this.onMove(e));
    cv.addEventListener('pointerleave', () => { this.mouse = null; this.setHover(null); });
    cv.addEventListener('wheel', e => { if (this.state === 'walk') { this.push = clamp((this.push || 0) - e.deltaY * 0.012, -3, 3); e.preventDefault(); } }, { passive: false });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.state === 'walk') { this.exitWalk(); return; }
      if (this.state === 'walk') { this.keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); }
    });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => { this.keys.clear(); this.holdWalk = false; });
  }
  setButtons(on) { const u = this.ui; for (const b of [u.replay, u.reset, u.mood, u.walk]) b.disabled = !on; }
  label(btn, text) { btn.querySelector('span').textContent = text; }
  hint(text, ms = 0) {
    const h = this.ui.hint;
    clearTimeout(this.hintT);
    if (!text) { h.classList.add('off'); return; }
    h.textContent = text; h.classList.remove('off');
    if (ms) this.hintT = setTimeout(() => h.classList.add('off'), ms);
  }
  toast(text) {
    const t = this.ui.toast;
    t.textContent = text; t.classList.remove('off');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.add('off'), 2600);
  }

  // ---------- the finished village ----------
  toExplore() {
    this.state = 'explore';
    const d = this.director;
    if (!this.controls) {
      const ctl = new OrbitControls(this.camera, this.canvas);
      ctl.enableDamping = true; ctl.dampingFactor = 0.07;
      ctl.rotateSpeed = 0.55; ctl.zoomSpeed = 0.7; ctl.panSpeed = 0.6;
      ctl.minDistance = 6; ctl.maxDistance = 52;
      ctl.minPolarAngle = 4 * DEG; ctl.maxPolarAngle = 81 * DEG; // never under the table
      ctl.screenSpacePanning = false;
      ctl.addEventListener('change', () => { const t = ctl.target; t.x = clamp(t.x, -11, 11); t.z = clamp(t.z, -8, 8); t.y = clamp(t.y, 0, 3); });
      ctl.addEventListener('start', () => { if (!this.hovering) this.hint(null); this.canvas.classList.add('grabbing'); });
      ctl.addEventListener('end', () => this.canvas.classList.remove('grabbing'));
      this.controls = d.controls = ctl;
    }
    this.controls.target.copy(d.target);
    this.controls.enabled = true;
    d.mode = 'free';
    this.controls.update();
    this.canvas.classList.add('grab');
    this.ui.header.classList.add('on');
    this.ui.dock.classList.add('on');
    this.setButtons(true);
    this.label(this.ui.replay, 'Replay'); this.ui.reset.disabled = false;
    if (!this.hinted) {
      this.hinted = true;
      this.hint(touch ? 'Drag to look around · pinch to zoom · tap the houses, the tree, the sleigh and the people'
        : 'Drag to look around · scroll to zoom · click the houses, the tree, the sleigh and the people', 9000);
    }
  }

  // ---------- picking ----------
  pick(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    // the first piece of paper under the pointer decides: something standing in front blocks what is behind
    for (const h of this.ray.intersectObjects(this.pickRoots, true)) if (h.object.visible) return h.object.userData.click || null;
    return null;
  }
  onDown(e) {
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY };
    if (this.state === 'walk') {
      this.canvas.setPointerCapture?.(e.pointerId);
      clearTimeout(this.holdT);
      this.holdT = setTimeout(() => { if (this.down && !this.down.moved) this.holdWalk = true; }, 280);
    }
  }
  onMove(e) {
    this.mouse = { clientX: e.clientX, clientY: e.clientY };
    this.moved = true;
    const d = this.down;
    if (!d) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true;
    if (this.state === 'walk' && this.wk && this.wk.ready) {
      this.wk.yaw += (e.clientX - d.lx) * 0.0045;
      this.wk.pitch = clamp(this.wk.pitch + (e.clientY - d.ly) * 0.0035, -0.55, 0.6);
    }
    d.lx = e.clientX; d.ly = e.clientY;
  }
  onUp(e) {
    const d = this.down; this.down = null;
    clearTimeout(this.holdT); this.holdWalk = false;
    if (!d || d.moved || performance.now() - d.t > 450) return;
    if (e.target !== this.canvas) return;
    if (this.state === 'blank') { this.build(); return; }
    if (this.state !== 'explore' && this.state !== 'walk') return;
    const c = this.pick(e);
    if (!c) return;
    const res = c.fn(this.clock.A);
    const kind = typeof res === 'string' ? res : res && res.kind;
    if (kind === 'sleigh') { if (this.state === 'explore') this.fly(); return; }
    if (kind === 'enter') { this.stepInside(res.name); return; }
    if (kind === 'door') { this.hovering = null; this.moved = true; }
    if (this.sound) this.sound.fx(kind);
    if (kind === 'tree') this.toast(res.text);
  }
  hoverStep() {
    if (touch || !this.moved || !this.mouse || this.down) return;
    this.moved = false;
    if (this.state !== 'explore' && this.state !== 'walk') { this.setHover(null); return; }
    const c = this.pick(this.mouse);
    this.setHover(c && LABELS[c.label] ? c.label : null);
  }
  // a house with its door open invites you in
  hoverLabel(key) { const [n, v] = LABELS[key], H = this.village.houses[key]; return `${n} · ${H && H.door && H.door.v > 0.5 ? 'step inside' : v}`; }
  setHover(key) {
    this.canvas.classList.toggle('pointer', !!key);
    if (key === this.hovering) return;
    this.hovering = key;
    if (key) this.hint(this.hoverText = this.hoverLabel(key));
    else this.hint(null);
  }

  // ---------- day, dusk, night ----------
  cycleMood() { this.setMood(MOODS[(MOODS.indexOf(this.moodName) + 1) % MOODS.length]); }
  setMood(name, dur = 2.4, quiet = false) {
    this.moodName = name;
    if (this.moodTw) this.moodTw.kill();
    // overwrite stays off: the intro timeline's own day → dusk tween drives these values too
    this.moodTw = gsap.to(this.mood, { day: +(name === 'day'), dusk: +(name === 'dusk'), night: +(name === 'night'), duration: dur, ease: 'sine.inOut', overwrite: false });
    const ui = MOOD_UI[name], b = this.ui.mood;
    this.label(b, ui.next);
    b.querySelector('svg').innerHTML = ui.next === 'Night' ? ICON.moon : ui.next === 'Day' ? ICON.sun : ICON.dusk;
    if (!quiet) { this.toast(ui.toast); if (this.sound) this.sound.fx('mood', { night: name === 'night' }); }
  }

  // ---------- sound ----------
  toggleSound() {
    const s = this.sound, b = this.ui.sound;
    if (!s) return;
    if (s.on) s.stop(); else s.start(this.clock.T, this.state === 'intro');
    b.setAttribute('aria-pressed', String(s.on));
    this.label(b, s.on ? 'Sound on' : 'Sound off');
  }

  // ---------- camera blends (between orbit, walk and the sleigh chase) ----------
  // `drop`: travel across first and then come down (into the village); otherwise rise first, then travel
  blendTo(to, dur, done, drop = true) {
    const d = this.director, L = d.look, cam = this.camera;
    this.bl = { t: 0, dur, done, drop, to,
      from: { pos: cam.position.clone(), target: d.target.clone(), fov: cam.fov, ap: this.post.aperture, focus: cam.position.distanceTo(d.target) } };
    d.mode = 'look';
    L.pos.copy(cam.position); L.target.copy(d.target); L.fov = cam.fov; L.ap = this.post.aperture; L.focus = null;
  }
  blendStep(dt) {
    const b = this.bl, L = this.director.look;
    b.t += dt;
    const to = typeof b.to === 'function' ? b.to() : b.to, f = b.from, u = b.t / b.dur;
    const eH = smoother(b.drop ? 0 : 0.18, b.drop ? 0.82 : 1, u), eV = smoother(b.drop ? 0.18 : 0, b.drop ? 1 : 0.82, u), e = smoother(0, 1, u);
    L.pos.set(lerp(f.pos.x, to.pos.x, eH), lerp(f.pos.y, to.pos.y, eV), lerp(f.pos.z, to.pos.z, eH));
    L.target.lerpVectors(f.target, to.target, e);
    L.fov = lerp(f.fov, to.fov, e); L.ap = lerp(f.ap, to.ap, e);
    L.focus = lerp(f.focus, to.focus ?? to.pos.distanceTo(to.target), e);
    if (u >= 1) { this.bl = null; if (b.done) b.done(); }
  }
  orbitPose() { return { pos: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov, ap: this.post.aperture }; }
  backToOrbit(saved, dur, done, drop = false) {
    this.blendTo(saved, dur, () => {
      this.camera.position.copy(saved.pos); this.controls.target.copy(saved.target);
      this.camera.fov = saved.fov; this.camera.updateProjectionMatrix();
      this.state = 'explore'; this.director.mode = 'free'; this.controls.enabled = true; this.controls.update();
      this.setButtons(true);
      if (done) done();
    }, drop);
  }

  // ---------- walk among the paper people ----------
  obstacles(skip = /^(kid|skater|bird|wave)/) {
    const out = [], b = new THREE.Box3(), houses = this.village.houses;
    for (const r of this.world.roots) {
      if (skip.test(r.name) || houses[r.name]) continue; // houses are walls with a doorway (houseWalls)
      b.setFromObject(r.group);
      if (b.isEmpty() || b.max.y < 0.15) continue;
      out.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, top: b.max.y });
    }
    return out;
  }
  // every house as its four walls (world boxes), a doorway that lets you through while the door stands
  // open, and the furniture of the room inside
  houseWalls() {
    const out = [], v = new THREE.Vector3(), rooms = this.village.rooms || {};
    for (const name in this.village.houses) {
      const H = this.village.houses[name], g = H.root.group, T = H.dims.T, boxes = [];
      g.updateMatrixWorld(true);
      const box = (M, pts, kind) => {
        const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, kind };
        for (const [x, z] of pts) { v.set(x, 0, z).applyMatrix4(M); b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.z0 = Math.min(b.z0, v.z); b.z1 = Math.max(b.z1, v.z); }
        boxes.push(b); return b;
      };
      const wall = (W, u0, u1, kind = 'wall') => box(W.G.matrixWorld, [[u0, 0.02], [u1, 0.02], [u0, -T - 0.03], [u1, -T - 0.03]], kind);
      let door = null;
      for (const wn in H.walls) {
        const W = H.walls[wn], half = W.L / 2, sp = W.spec;
        if (!sp.door) { wall(W, -half, half); continue; }
        const [dc, dw] = sp.door;
        wall(W, -half, dc - dw / 2); wall(W, dc + dw / 2, half); wall(W, dc - dw / 2, dc + dw / 2, 'door');
        // the doorway in world space: its middle on the threshold, the outward normal, and the way in
        const c = new THREE.Vector3(dc, 0, -T / 2).applyMatrix4(W.G.matrixWorld), o = new THREE.Vector3(dc, 0, 1).applyMatrix4(W.G.matrixWorld);
        o.sub(new THREE.Vector3(dc, 0, 0).applyMatrix4(W.G.matrixWorld)).normalize();
        door = { x: c.x, z: c.z, nx: o.x, nz: o.z, w: dw };
      }
      for (const [x0, z0, x1, z1] of rooms[name] ? rooms[name].obst : []) box(g.matrixWorld, [[x0, z0], [x1, z0], [x0, z1], [x1, z1]], 'furn');
      const hw = H.dims.w / 2, hd = H.dims.d / 2;
      const all = box(g.matrixWorld, [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]], 'all'); boxes.pop();
      out.push({ name, H, boxes, door, all, inv: g.matrixWorld.clone().invert(), ix: hw - T - 0.02, iz: hd - T - 0.02 });
    }
    return out;
  }
  // where the walker stands just outside a doorway, and how far into the room it can go straight in
  doorPoints(h) {
    const d = h.door, pt = k => ({ x: d.x - d.nx * k, z: d.z - d.nz * k });
    let k = 0.25;
    while (k < 1.1 && !this.blocked(d.x - d.nx * (k + 0.05), d.z - d.nz * (k + 0.05), 0.3, true)) k += 0.05;
    return { out: pt(-1.35), front: pt(-0.45), sill: pt(0), in: pt(Math.max(0.4, k - 0.05)) };
  }
  enterWalk(at = null) {
    if (this.state !== 'explore') return;
    this.state = 'walk';
    this.controls.enabled = false;
    this.saved = this.orbitPose();
    this.walls = this.obstacles();
    this.houses = this.houseWalls();
    this.wk = { x: 0, z: 5.2, yaw: 0, pitch: 0.08, speed: 0, ph: 0, ready: false, ...(at || {}) };
    this.setButtons(false); this.ui.walk.disabled = false;
    this.ui.walk.setAttribute('aria-pressed', 'true'); this.label(this.ui.walk, 'Leave');
    this.blendTo(this.walkPose(), 2.0, () => { this.wk.ready = true; if (at && at.then) at.then(); });
    if (!at) this.hint(touch ? 'Drag to look · press and hold to walk · walk up to a door to go in' : 'W A S D or the arrow keys to walk · drag to look · walk up to a door to go in · Esc to leave', 7000);
  }
  walkPose() {
    const w = this.wk, EYE = 0.82;
    const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), bob = 0.012 * Math.sin(w.ph) * Math.min(1, Math.abs(w.speed));
    const pos = new THREE.Vector3(w.x, EYE + bob, w.z);
    const target = new THREE.Vector3(w.x + fx * 3 * Math.cos(w.pitch), EYE + bob + 3 * Math.sin(w.pitch), w.z + fz * 3 * Math.cos(w.pitch));
    // indoors the lens comes in close and the depth of field opens up a little
    const inside = !!this.world.inside;
    return { pos, target, fov: inside ? 58 : 50, ap: inside ? 7 : 12, focus: inside ? 1.6 : 3.2, near: 0.04 };
  }
  // R: the walker's size against trees, lanterns and the like; walls and furniture are passed closer
  blocked(x, z, R = 0.3, doorOpen = false) {
    if (Math.abs(x) > SHEET.W / 2 - 0.6 || Math.abs(z) > SHEET.D / 2 - 0.6) return true;
    for (const b of this.walls) if (x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R) return true;
    const r = 0.16;
    for (const h of this.houses || []) {
      const a = h.all; if (x < a.x0 - 0.5 || x > a.x1 + 0.5 || z < a.z0 - 0.5 || z > a.z1 + 0.5) continue;
      const open = doorOpen || (h.H.door && h.H.door.v > 0.6);
      for (const b of h.boxes) {
        if (b.kind === 'door' && open) continue;
        if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
      }
    }
    return false;
  }
  // doors open as you come up to them and stay open while you are near or inside; `inside` follows you
  doorsStep() {
    const w = this.wk, v = new THREE.Vector3(), A = this.clock.A;
    let inside = null;
    for (const h of this.houses) {
      v.set(w.x, 0, w.z).applyMatrix4(h.inv);
      if (Math.abs(v.x) < h.ix && Math.abs(v.z) < h.iz) inside = h.name;
    }
    if (inside !== this.world.inside) {
      this.world.inside = inside;
      if (inside) this.hint(`${LABELS[inside][0]} · drag to look round${touch ? ' · hold to walk' : ' · Esc to leave'}`, 5000);
    }
    for (const h of this.houses) {
      const D = h.H.door; if (!h.door || !D) continue;
      const dist = Math.hypot(w.x - h.door.x, w.z - h.door.z);
      if (dist < 1.15 || inside === h.name || (w.auto && w.auto.house === h.name)) { if (!D.st.hold) { D.hold(true, A); D.open(A); } }
      else if (D.st.hold && dist > 1.7) D.hold(false, A);
    }
  }
  // a scripted walk through waypoints (in through a doorway, or out again before leaving)
  autoWalk(pts, house, done) { this.wk.auto = { pts: pts.slice(), house, done }; }
  stepInside(name) {
    const h0 = (this.houses || this.houseWalls()).find(h => h.name === name);
    if (!h0 || !h0.door) return;
    if (this.state === 'explore') {
      this.walls = this.obstacles(); this.houses = this.houseWalls();
      const h = this.houses.find(x => x.name === name), P = this.doorPoints(h), d = h.door;
      const yaw = Math.atan2(d.nx, d.nz);
      h.H.door.hold(true, this.clock.A); h.H.door.open(this.clock.A);
      this.enterWalk({ x: P.out.x, z: P.out.z, yaw, pitch: 0.02, then: () => this.autoWalk([P.front, P.sill, P.in], name, () => this.lookRound(name)) });
      return;
    }
    if (this.state !== 'walk' || !this.wk.ready) return;
    const h = this.houses.find(x => x.name === name), P = this.doorPoints(h);
    if (Math.hypot(this.wk.x - P.out.x, this.wk.z - P.out.z) > 4) { this.hint('Walk up to the door to go in', 3000); return; }
    this.autoWalk([P.out, P.front, P.sill, P.in], name, () => this.lookRound(name));
  }
  lookRound(name) {
    this.hint(`${LABELS[name][0]} · drag to look round · ${touch ? 'hold to walk' : 'W A S D to walk · Esc to leave'}`, 6000);
  }
  walkStep(dt) {
    const w = this.wk;
    if (!w.ready) return;
    const k = this.keys, has = (...n) => n.some(x => k.has(x));
    let fwd = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0) + (this.holdWalk ? 1 : 0) + (this.push || 0);
    const turn = (has('a', 'arrowleft') ? 1 : 0) - (has('d', 'arrowright') ? 1 : 0);
    this.push = (this.push || 0) * Math.exp(-dt * 3);
    if (w.auto && (fwd || turn)) { w.auto = null; w.leaving = false; } // the visitor takes over
    if (w.auto) {
      const p = w.auto.pts[0], ex = p.x - w.x, ez = p.z - w.z, dist = Math.hypot(ex, ez);
      if (dist < 0.06) {
        w.auto.pts.shift();
        if (!w.auto.pts.length) { const done = w.auto.done; w.auto = null; fwd = 0; if (done) done(); }
      } else {
        const err = wrapPi(Math.atan2(-ex, -ez) - w.yaw);
        w.yaw += err * Math.min(1, dt * 5);
        w.pitch += (0.02 - w.pitch) * Math.min(1, dt * 3);
        fwd = clamp(dist * 1.4, 0.3, 0.75) * (Math.abs(err) < 0.5 ? 1 : 0.15);
      }
    }
    w.yaw += turn * 1.4 * dt;
    w.speed += (clamp(fwd, -1, 1.6) * 1.5 - w.speed) * Math.min(1, dt * 5);
    w.ph += Math.abs(w.speed) * dt * 7;
    const dx = -Math.sin(w.yaw) * w.speed * dt, dz = -Math.cos(w.yaw) * w.speed * dt;
    // slide along whatever is in the way
    const x0 = w.x, z0 = w.z;
    if (!this.blocked(w.x + dx, w.z + dz)) { w.x += dx; w.z += dz; }
    else if (!this.blocked(w.x + dx, w.z)) w.x += dx;
    else if (!this.blocked(w.x, w.z + dz)) w.z += dz;
    else w.speed = 0;
    // a scripted walk that cannot get past something gives up and hands over
    if (w.auto) { w.auto.stuck = Math.hypot(w.x - x0, w.z - z0) < 0.03 * dt ? (w.auto.stuck || 0) + dt : 0; if (w.auto.stuck > 1.2) { w.auto = null; w.leaving = false; } }
    this.doorsStep();
    const p = this.walkPose(), L = this.director.look;
    L.pos.copy(p.pos); L.target.copy(p.target); L.fov += (p.fov - L.fov) * Math.min(1, dt * 3); L.ap = p.ap; L.focus = p.focus; L.near = p.near;
  }
  exitWalk(then) {
    if (this.state !== 'walk') return;
    // from inside a room, walk out through the door first (the camera never passes through a roof)
    const h = this.world.inside && this.houses.find(x => x.name === this.world.inside);
    if (h && h.door && this.wk.ready && !this.wk.leaving) {
      const P = this.doorPoints(h);
      this.wk.leaving = true;
      this.hint(null);
      this.autoWalk([P.in, P.sill, P.front, P.out], h.name, () => this.exitWalk(then));
      return;
    }
    this.wk.ready = false; this.wk.auto = null;
    for (const x of this.houses || []) if (x.H.door && x.H.door.st.hold) x.H.door.hold(false, this.clock.A);
    this.world.inside = null;
    this.ui.walk.setAttribute('aria-pressed', 'false'); this.label(this.ui.walk, 'Walk');
    this.ui.walk.disabled = true;
    this.hint(null);
    this.backToOrbit(this.saved, 1.7, then);
  }

  // ---------- Santa's sleigh takes a turn round the village ----------
  fly() {
    const ch = this.chars, sl = ch.sleigh, scene = this.world.scene;
    this.state = 'cine';
    this.controls.enabled = false;
    this.setButtons(false);
    this.hint(null);
    this.saved = this.orbitPose();
    // the team (sleigh with Santa and the gifts, both reindeer) rides on one rigid flight frame, an
    // identity transform at rest, so nothing about their own animation needs to know they are flying
    const S0 = new THREE.Vector3(sl.SX, 0, sl.SZ), off = new THREE.Vector3(sl.SX - FLIGHT[0][0], 0, sl.SZ - FLIGHT[0][2]);
    const F = new THREE.Group(), P = new THREE.Group();
    F.position.copy(S0); P.position.copy(S0).negate(); F.add(P); scene.add(F);
    const lifts = [sl.root.lift, ...ch.deer.map(J => J.root.lift), ...ch.gifts.map(g => g.root.lift)];
    for (const l of lifts) P.add(l);
    const curve = new THREE.CatmullRomCurve3(FLIGHT.map(([x, y, z]) => new THREE.Vector3(x, y, z).add(off)), false, 'centripetal');
    const len = curve.getLength(), vc = 7.2, ta = 2.2, td = 2.8;
    const D = len / vc + (ta + td) / 2;
    // distance flown by time t: cruise speed eased in and out (tabulated, then scaled to land exactly)
    const N = 600, S = new Float32Array(N + 1);
    for (let i = 1; i <= N; i++) { const t = (i / N) * D; S[i] = S[i - 1] + smoother(0, ta, t) * (1 - smoother(D - td, D, t)) * (D / N); }
    for (let i = 0; i <= N; i++) S[i] /= S[N];
    this.fl = { t: 0, D, F, P, lifts, curve, S, N, roll: 0, hs: new THREE.Vector3(1, 0, 0), cam: null, jingled: 0 };
    this.blendTo(() => this.fl.cam, 2.0, null, false);
    if (this.sound) this.sound.fx('sleigh');
    this.toast('Santa takes the sleigh round the village');
  }
  flyAt(t) {
    const f = this.fl, x = clamp(t / f.D) * f.N, i = Math.min(f.N - 1, Math.floor(x));
    return clamp(lerp(f.S[i], f.S[i + 1], x - i));
  }
  // the camera for the flight: a spectator standing high in front of the village, panning and zooming to
  // keep the team framed as it loops round (never down among the roofs, the village always behind it)
  chasePose(dt) {
    const f = this.fl, u = this.flyAt(f.t), p = f.curve.getPointAt(u), tan = f.curve.getTangentAt(u);
    p.y = Math.max(0, p.y);
    f.hs.lerp(new THREE.Vector3(tan.x, 0, tan.z).normalize(), dt ? 1 - Math.exp(-dt * 1.4) : 1).normalize();
    const target = p.clone().addScaledVector(f.hs, 1.1); target.y += 0.7;
    const pos = new THREE.Vector3(lerp(0, p.x, 0.35), 9.5, 23);
    const dist = pos.distanceTo(target);
    return { pos, target, fov: clamp((2 * Math.atan(5.2 / dist)) / DEG, 20, 34), ap: 30, focus: dist };
  }
  flyStep(dt) {
    const f = this.fl;
    f.t += dt;
    const t = Math.min(f.t, f.D), u = this.flyAt(t);
    const p = f.curve.getPointAt(u), tan = f.curve.getTangentAt(u);
    p.y = Math.max(0, p.y);
    // heading from the path (eased to exactly straight ahead at take-off and touch-down)
    const yaw = Math.atan2(-tan.z, tan.x) * smoother(0, 0.6, t) * (1 - smoother(f.D - 1.2, f.D, t)), hor = Math.hypot(tan.x, tan.z);
    let pitch = clamp(Math.atan2(tan.y, hor), -0.4, 0.4);
    pitch = clamp(pitch, -Math.asin(Math.min(1, p.y / 3.4)), Math.asin(Math.min(1, (p.y + 0.02) / 1.1))); // never dig a runner or an antler in
    // bank into the turns (none while on the ground)
    const ds = Math.max(1e-4, (this.flyAt(Math.min(f.D, t + 0.05)) - u) * f.curve.getLength());
    const yaw2 = (() => { const t2 = f.curve.getTangentAt(Math.min(1, u + ds / f.curve.getLength())); return Math.atan2(-t2.z, t2.x); })();
    const rollT = clamp(-2.2 * wrapPi(yaw2 - yaw) / ds, -0.45, 0.45) * smoother(0, 1, p.y);
    f.roll = lerp(f.roll, Number.isFinite(rollT) ? rollT : 0, 1 - Math.exp(-dt * 4));
    f.F.position.copy(p);
    f.F.rotation.set(f.roll, yaw, pitch, 'YZX');
    this.chars.fly = smoother(0.1, 0.9, t) * (1 - smoother(f.D - 1.3, f.D - 0.2, t));
    if (this.sound && t > 3 + f.jingled * 2.6 && t < f.D - 1) { f.jingled++; this.sound.fx('deer'); }
    f.cam = this.chasePose(dt);
    if (!this.bl) { const L = this.director.look, c = f.cam; L.pos.lerp(c.pos, 1 - Math.exp(-dt * 2)); L.target.lerp(c.target, 1 - Math.exp(-dt * 6)); L.fov = lerp(L.fov, c.fov, 1 - Math.exp(-dt * 2)); L.ap = c.ap; L.focus = L.pos.distanceTo(L.target); }
    // landed: settle, hand the team back to the village and return to where the visitor was looking
    if (f.t >= f.D + 0.5 && !f.ending) {
      f.ending = true;
      f.F.position.copy(f.P.position).negate(); f.F.rotation.set(0, 0, 0);
      for (const l of f.lifts) this.world.scene.add(l);
      this.world.scene.remove(f.F);
      this.chars.fly = 0;
      this.backToOrbit(this.saved, 2.2, () => { this.fl = null; });
    }
  }

  // ---------- fold it all back: Replay and Blank sheet ----------
  rigFromCamera() {
    const cam = this.camera, t = this.director.target, o = cam.position.clone().sub(t), dist = o.length();
    return { tx: t.x, ty: t.y, tz: t.z, az: Math.atan2(o.x, o.z) / DEG, el: Math.asin(clamp(o.y / dist, -1, 1)) / DEG, dist, fov: cam.fov, ap: this.post.aperture, fx: t.x, fy: t.y, fz: t.z };
  }
  rewind(then) {
    if (this.state === 'walk') { this.exitWalk(() => this.rewind(then)); return; }
    if (this.state !== 'explore') return;
    const c = this.clock;
    this.state = 'rewind';
    this.controls.enabled = false;
    this.setButtons(false);
    this.hint(null); this.setHover(null);
    this.canvas.classList.remove('grab');
    this.chars.rewind(c.L, c.T);
    this.setMood('dusk', 1.0, true);
    const dur = clamp((c.T - BLANK_T) / 3.4, 2.5, 7.5);
    this.rw = { t: 0, dur, from: this.rigFromCamera(), to: this.director.sample(BLANK_T) };
    this.director.mode = 'rig';
    if (this.sound) this.sound.fx('fold');
    this.toast(then === 'blank' ? 'Folding everything back into the sheet' : 'Folding it back up to build it again');
    this.tl.tweenTo(BLANK_T, { duration: dur, ease: 'sine.inOut', onComplete: () => this.afterRewind(then) });
  }
  rewindCam(dt) {
    const r = this.rw, R = this.director.rig, a = r.from, b = r.to;
    r.t += dt;
    const e = smoother(0, 0.9, r.t / r.dur);
    for (const k of ['tx', 'ty', 'tz', 'el', 'dist', 'fov', 'ap', 'fx', 'fy', 'fz']) R[k] = lerp(a[k], b[k], e);
    R.az = a.az + wrap180(b.az - a.az) * e;
  }
  afterRewind(then) {
    this.rw = null;
    this.chars.endRewind();
    Object.assign(this.director.rig, this.director.sample(BLANK_T));
    if (then === 'blank') {
      this.state = 'blank';
      this.label(this.ui.replay, 'Build'); this.ui.replay.disabled = false;
      this.hint(touch ? 'A blank sheet again · tap Build to fold the village back up' : 'A blank sheet again · press Build or click the paper to fold the village back up');
    } else this.build();
  }
  build() {
    const c = this.clock;
    this.hint(null);
    this.snow.start = c.A + (18.4 - c.T); // the snow begins again with the village
    this.state = 'intro';
    this.lastT = c.T;
    this.director.mode = 'intro';
    this.setButtons(false);
    this.label(this.ui.replay, 'Replay');
    if (this.sound && this.sound.on) this.sound.start(c.T, true);
    this.tl.play();
  }
}
