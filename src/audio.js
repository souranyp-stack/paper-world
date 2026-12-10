// Sound: everything is synthesised with Web Audio, no files. Nothing is created until the visitor turns
// sound on (an AudioContext is only made inside that click), and ?mute removes the option entirely.
// The intro has a score: paper sliding, pen scratching, scissor snips, cards folding and landing, sleigh
// bells, chimes as the lights come on, wind, and a gentle music-box piece. The same score renders offline
// for the recorded video (an OfflineAudioContext never reaches the speakers).
import { rng, clamp } from './util.js';

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- the music: an original music-box piece in F major, 72 bpm, eight bars ----------
const BPM = 72, BEAT = 60 / BPM, BAR = BEAT * 4;
const BARS = [
  { arp: [65, 69, 72, 77, 81, 77, 72, 69], mel: [[81, 2], [84, 1], [81, 1]], root: 41 },
  { arp: [62, 65, 69, 74, 77, 74, 69, 65], mel: [[77, 3], [74, 1]], root: 38 },
  { arp: [58, 62, 65, 70, 74, 70, 65, 62], mel: [[74, 1], [77, 1], [79, 1], [77, 1]], root: 46 },
  { arp: [60, 64, 67, 72, 76, 72, 67, 64], mel: [[76, 2], [72, 2]], root: 48 },
  { arp: [65, 69, 72, 77, 81, 77, 72, 69], mel: [[77, 1], [81, 1], [84, 2]], root: 41 },
  { arp: [57, 60, 64, 69, 72, 69, 64, 60], mel: [[84, 2], [81, 1], [76, 1]], root: 45 },
  { arp: [58, 62, 65, 70, 60, 64, 67, 72], mel: [[77, 2], [79, 2]], root: 46, root2: 48 },
  { arp: [65, 69, 72, 77, 81, 84, 81, 77], mel: [[77, 4]], root: 41 },
];
const CHORD = [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67], [65, 69, 72], [57, 60, 64], [58, 62, 65], [65, 69, 72]];
const MUSIC0 = 0.6; // the piece starts as the sheet settles

// intensity of each layer over score time (the village wakes at 18 s)
const layer = {
  box: t => 0.55 + 0.45 * clamp((t - 5) / 6),
  mel: t => clamp((t - 6) / 4),
  pad: t => 0.35 + 0.65 * clamp((t - 17.5) / 4),
  bass: t => clamp((t - 9) / 4),
};

// ---------- instruments ----------
export class Kit {
  constructor(ctx, dest) {
    this.ctx = ctx;
    // a gentle high-pass on everything keeps rumble out of small speakers
    this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 38; this.hp.Q.value = 0.6; this.hp.connect(dest);
    this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(this.hp);
    // a soft room: convolution with a decaying noise burst
    const sr = ctx.sampleRate, len = Math.floor(sr * 2.6), ir = ctx.createBuffer(2, len, sr), r = rng(11);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    this.send = ctx.createGain(); this.send.gain.value = 0.32;
    this.send.connect(this.verb); this.verb.connect(this.out);
    this.dry = ctx.createGain(); this.dry.gain.value = 1; this.dry.connect(this.out);
    const nb = ctx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0), r2 = rng(5);
    for (let i = 0; i < nd.length; i++) nd[i] = r2() * 2 - 1;
    this.noise = nb;
  }
  // an envelope's gain starts at 0: a fresh GainNode defaults to 1, and a source whose sub-sample start
  // lands a sample before the envelope's first event would otherwise leak one full-scale sample (a click)
  vca() { const g = this.ctx.createGain(); g.gain.value = 0; return g; }
  bus(wet = 0.3) { const g = this.ctx.createGain(); g.connect(this.dry); const s = this.ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(this.send); return g; }
  env(param, t, a, peak, d, floor = 0.0001) { param.setValueAtTime(floor, t); param.linearRampToValueAtTime(peak, t + a); param.exponentialRampToValueAtTime(floor, t + a + d); }
  tone(t, f, { type = 'sine', gain = 0.1, a = 0.004, d = 1.2, wet = 0.35, detune = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = this.vca();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    this.env(g.gain, t, a, gain, d);
    o.connect(g); g.connect(this.bus(wet)); o.start(t); o.stop(t + a + d + 0.05);
  }
  noiseHit(t, { f = 2500, q = 0.8, type = 'bandpass', gain = 0.1, a = 0.005, d = 0.15, wet = 0.15, sweep = null, offset = 0 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = this.vca();
    s.buffer = this.noise; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + a + d);
    this.env(g.gain, t, a, gain, d);
    s.connect(fl); fl.connect(g); g.connect(this.bus(wet));
    s.start(t, offset % 1.5); s.stop(t + a + d + 0.05);
  }
  // ---- paper ----
  rustle(t, k = 1, seed = 1) {
    const r = rng(seed);
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) this.noiseHit(t + r() * 0.12, { f: 1800 + r() * 2600, q: 0.9 + r(), gain: 0.05 * k * (0.5 + r()), d: 0.04 + r() * 0.08, offset: r() * 1.4 });
    this.noiseHit(t, { f: 900, q: 0.5, gain: 0.03 * k, a: 0.02, d: 0.22, sweep: 2600, offset: r() });
  }
  land(t, k = 1) {
    this.noiseHit(t, { f: 420, q: 0.7, type: 'lowpass', gain: 0.11 * k, a: 0.003, d: 0.09, wet: 0.2 });
    this.tone(t, 150, { gain: 0.05 * k, d: 0.12, wet: 0.1 });
  }
  snip(t, k = 1, seed = 1) {
    const r = rng(seed);
    this.noiseHit(t, { f: 5200, q: 1.2, type: 'highpass', gain: 0.07 * k, a: 0.001, d: 0.03, offset: r() });
    this.noiseHit(t + 0.045, { f: 6000, q: 1.2, type: 'highpass', gain: 0.05 * k, a: 0.001, d: 0.025, offset: r() });
    this.tone(t + 0.045, 3150 + r() * 400, { gain: 0.012 * k, d: 0.06, wet: 0.2 });
  }
  scratch(t, dur, k = 1, seed = 1) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = this.vca(), r = rng(seed);
    s.buffer = this.noise; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 4800; fl.Q.value = 1.6;
    g.gain.setValueAtTime(0.0001, t);
    for (let u = 0; u < dur; u += 0.07) g.gain.linearRampToValueAtTime(0.018 * k * (0.3 + r()), t + u);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1);
    s.connect(fl); fl.connect(g); g.connect(this.bus(0.15)); s.start(t, r()); s.stop(t + dur + 0.15);
  }
  slide(t, dur, k = 1) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = this.vca();
    s.buffer = this.noise; s.loop = true; fl.type = 'bandpass'; fl.Q.value = 0.7;
    fl.frequency.setValueAtTime(700, t); fl.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.6); fl.frequency.exponentialRampToValueAtTime(900, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * k, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.bus(0.2)); s.start(t); s.stop(t + dur + 0.05);
  }
  // ---- bells and chimes ----
  bell(t, f, k = 1) { for (const [m, g, d] of [[1, 1, 0.5], [2.76, 0.5, 0.25], [5.4, 0.28, 0.14], [8.9, 0.14, 0.08]]) this.tone(t, f * m, { gain: 0.03 * g * k, d, wet: 0.4 }); }
  jingle(t, k = 1, seed = 1) { const r = rng(seed); for (let i = 0; i < 7; i++) this.bell(t + r() * 0.22, 2400 + r() * 1800, k * (0.5 + r() * 0.6)); }
  chime(t, m, k = 1) { const f = mtof(m); this.tone(t, f, { gain: 0.06 * k, d: 2.2, wet: 0.55 }); this.tone(t, f * 4.01, { gain: 0.012 * k, d: 0.6, wet: 0.6 }); }
  box(t, m, k = 1) { const f = mtof(m); this.tone(t, f, { gain: 0.05 * k, d: 1.6, wet: 0.45 }); this.tone(t, f * 2.003, { gain: 0.013 * k, d: 0.5, wet: 0.45 }); this.tone(t, f * 3.01, { gain: 0.006 * k, d: 0.25, wet: 0.45 }); }
  celesta(t, m, len, k = 1) { const f = mtof(m); this.tone(t, f, { gain: 0.045 * k, d: Math.max(1.4, len * 1.2), wet: 0.5 }); this.tone(t, f, { type: 'triangle', gain: 0.012 * k, d: 0.8, wet: 0.5 }); }
  pad(t, notes, len, k = 1) {
    const c = this.ctx, fl = c.createBiquadFilter(), g = this.vca();
    fl.type = 'lowpass'; fl.frequency.value = 900; fl.Q.value = 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.02 * k, t + 1.0); g.gain.setValueAtTime(0.02 * k, t + len - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + len + 1.2);
    fl.connect(g); g.connect(this.bus(0.6));
    for (const m of notes) for (const dt of [-5, 5]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m - 12); o.detune.value = dt; o.connect(fl); o.start(t); o.stop(t + len + 1.3); }
  }
  bass(t, m, k = 1) { this.tone(t, mtof(m), { gain: 0.035 * k, a: 0.03, d: 2.0, wet: 0.2 }); this.tone(t, mtof(m) * 2, { gain: 0.012 * k, a: 0.03, d: 1.2, wet: 0.2 }); }
  whoosh(t, k = 1) { this.noiseHit(t, { f: 500, q: 0.8, gain: 0.05 * k, a: 0.12, d: 0.4, sweep: 2400, wet: 0.3 }); }
  pop(t, m = 84, k = 1) { this.tone(t, mtof(m), { type: 'triangle', gain: 0.05 * k, d: 0.18, wet: 0.3 }); this.noiseHit(t, { f: 3000, gain: 0.025 * k, d: 0.03 }); }
  // ---- the walk: a footstep in snow (a soft crunch and a muffled tread), on boards (a hollow knock) ----
  step(t, k = 1, seed = 1, wood = false) {
    const r = rng(seed);
    if (wood) {
      this.tone(t, 150 + r() * 30, { type: 'triangle', gain: 0.03 * k, a: 0.003, d: 0.09, wet: 0.3 });
      this.noiseHit(t, { f: 1100 + r() * 300, q: 1.6, gain: 0.018 * k, d: 0.04, wet: 0.3, offset: r() });
      return;
    }
    this.noiseHit(t, { f: 260, q: 0.6, type: 'lowpass', gain: 0.05 * k, a: 0.006, d: 0.08, wet: 0.08, offset: r() });
    for (let i = 0; i < 4; i++) this.noiseHit(t + 0.012 + i * (0.014 + r() * 0.012), { f: 1700 + r() * 1800, q: 1.4 + r(), gain: 0.014 * k * (0.6 + r() * 0.6), d: 0.025 + r() * 0.03, wet: 0.08, offset: r() * 1.4 });
  }
  // a skate stroke: a long hiss of a blade across the ice
  skate(t, k = 1, seed = 1) {
    const r = rng(seed);
    this.noiseHit(t, { f: 3200 + r() * 600, q: 1.1, gain: 0.022 * k, a: 0.09, d: 0.5, sweep: 5200, wet: 0.35, offset: r() });
    this.noiseHit(t + 0.05, { f: 7000, q: 0.7, type: 'highpass', gain: 0.008 * k, a: 0.06, d: 0.35, wet: 0.3, offset: r() });
  }
  // ---- winter air: filtered noise with a slow swell (level: an optional gain over context time) ----
  wind(t0, t1, k = 1, level = null) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = this.vca(), lfo = c.createOscillator(), lg = c.createGain(), lf2 = c.createOscillator(), l2 = c.createGain();
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160; hp.Q.value = 0.5;
    s.buffer = this.noise; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 700; fl.Q.value = 0.6;
    lfo.frequency.value = 0.06; lg.gain.value = 260; lfo.connect(lg); lg.connect(fl.frequency);
    lf2.frequency.value = 0.045; l2.gain.value = 0.0045 * k; lf2.connect(l2); l2.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.009 * k, t0 + 3);
    if (t1 !== Infinity) g.gain.setValueAtTime(0.009 * k, Math.max(t0 + 3, t1 - 2)), g.gain.linearRampToValueAtTime(0.0001, t1);
    s.connect(hp); hp.connect(fl); fl.connect(g);
    if (level && t1 !== Infinity) {
      const lv = c.createGain(); lv.gain.setValueAtTime(level(t0), t0);
      for (let t = t0 + 0.1; t <= t1; t += 0.1) lv.gain.linearRampToValueAtTime(level(t), t);
      g.connect(lv); lv.connect(this.bus(0.25));
    } else g.connect(this.bus(0.25));
    for (const n of [s, lfo, lf2]) { n.start(t0); if (t1 !== Infinity) n.stop(t1 + 0.1); }
    return () => { const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0.0001, now + 0.6); for (const n of [s, lfo, lf2]) n.stop(now + 0.7); };
  }
}

// the score's events, read off the build: every hinge, every cut, every light
export function scoreEvents(world, village) {
  const ev = [];
  ev.push({ t: 0.25, k: 'slide', dur: 2.3 }, { t: 2.62, k: 'land', g: 0.9 }, { t: 2.78, k: 'land', g: 0.35 });
  ev.push({ t: 3.0, k: 'scratch', dur: 2.0, g: 1 }, { t: 3.6, k: 'scratch', dur: 1.3, g: 0.6 });
  // snips: one per cut piece, thinned into 0.1 s bins
  const cuts = new Map();
  for (const r of world.roots) { const b = Math.round(r.cutT / 0.1); cuts.set(b, (cuts.get(b) || 0) + 1); }
  for (const [b, n] of cuts) ev.push({ t: b * 0.1, k: 'snip', g: Math.min(1.3, 0.55 + 0.18 * Math.sqrt(n)) });
  // folds: a rustle as hinges start to move, a soft landing as heavy panels reach upright
  const folds = new Map(), lands = new Map();
  for (const d of world.build.drivers) {
    if (d.t0 < 5.8 || d.t0 > 40) continue;
    const b = Math.round(d.t0 / 0.08); folds.set(b, (folds.get(b) || 0) + 1);
    if (d.hz <= 1.1) { const peak = d.t0 + Math.PI / (2 * Math.PI * d.hz * Math.sqrt(1 - d.zeta * d.zeta)); const lb = Math.round(peak / 0.08); lands.set(lb, (lands.get(lb) || 0) + 1); }
  }
  for (const [b, n] of folds) ev.push({ t: b * 0.08, k: 'rustle', g: Math.min(1.4, 0.35 + 0.16 * Math.sqrt(n)) });
  for (const [b, n] of lands) ev.push({ t: b * 0.08, k: 'land', g: Math.min(1.2, 0.4 + 0.2 * Math.sqrt(n)) });
  // lights: lanterns and windows ring a soft pentatonic chime, the tree climbs, the star sparkles
  const PENTA = [72, 74, 77, 79, 81, 84, 86, 89];
  world.lamps.slice().sort((a, b) => a.glowT - b.glowT).forEach((L, i) => ev.push({ t: L.glowT, k: 'chime', m: PENTA[i % PENTA.length], g: 0.45 }));
  for (let k = 0; k < 7; k++) ev.push({ t: 20.2 + k * 0.42, k: 'chime', m: [77, 79, 81, 84, 86, 89, 91][k], g: 0.5 });
  ev.push({ t: 23.0, k: 'chime', m: 96, g: 0.9 }, { t: 23.05, k: 'jingle', g: 0.6 }, { t: 23.2, k: 'chime', m: 101, g: 0.5 });
  // the sleigh team
  const ch = village.chars;
  if (ch) {
    for (const J of ch.deer) { ev.push({ t: J.d.t0 + 0.55, k: 'jingle', g: 0.8 }); for (let A = 16; A < 30; A += 0.1) { const v = Math.sin(A * 0.7 + J.i * 1.7); if (v > 0.995) { ev.push({ t: A, k: 'jingle', g: 0.35 }); A += 2; } } }
    for (const g of ch.gifts) ev.push({ t: g.toss - 0.05, k: 'whoosh', g: 0.6 }, { t: g.toss + 0.8, k: 'land', g: 0.7 });
  }
  // the film's walk into the workshop: the door creaks open, a little chime as the room comes into view
  const fd = village.houses?.workshop?.spec?.filmDoor;
  // (film only: the live page never plays these)
  if (fd != null) ev.push({ t: fd, k: 'rustle', g: 0.75, film: 1 }, { t: fd + 0.38, k: 'land', g: 0.45, film: 1 }, { t: 37.3, k: 'chime', m: 84, g: 0.35, film: 1 }, { t: 37.55, k: 'chime', m: 89, g: 0.3, film: 1 }, { t: 37.8, k: 'chime', m: 91, g: 0.25, film: 1 });
  // and back out through the village: sleigh bells as it passes Santa and comes round beside the reindeer,
  // a skater sweeping past the rink's gate (nearest at 73.3), and the bells again, far off, from the ice
  // (the footsteps and skate strokes are added from the camera's own walk, see camera.js)
  if (fd != null) ev.push({ t: 63.9, k: 'jingle', g: 0.45, film: 1 }, { t: 69.1, k: 'jingle', g: 0.4, film: 1 }, { t: 73.15, k: 'whoosh', g: 0.6, film: 1 }, { t: 79.4, k: 'jingle', g: 0.28, film: 1 });
  return ev.sort((a, b) => a.t - b.t);
}

function play(kit, e, when) {
  const g = e.g ?? 1, seed = Math.round(e.t * 1000);
  switch (e.k) {
    case 'slide': return kit.slide(when, e.dur, g);
    case 'land': return kit.land(when, g);
    case 'scratch': return kit.scratch(when, e.dur, g, seed);
    case 'snip': return kit.snip(when, g, seed);
    case 'rustle': return kit.rustle(when, g, seed);
    case 'chime': return kit.chime(when, e.m, g);
    case 'jingle': return kit.jingle(when, g, seed);
    case 'whoosh': return kit.whoosh(when, g);
    case 'step': return kit.step(when, g, seed, e.wood);
    case 'skate': return kit.skate(when, g, seed);
  }
}

// schedule the music between score times [s0, s1) at context time base + (t − from)
function music(kit, s0, s1, toCtx) {
  const t0 = Math.max(s0, MUSIC0);
  if (s1 <= t0) return;
  const step = BEAT / 2;
  for (let i = Math.ceil((t0 - MUSIC0) / step); MUSIC0 + i * step < s1; i++) {
    const t = MUSIC0 + i * step, bar = Math.floor(i / 8), b = BARS[bar % 8], j = i % 8;
    kit.box(toCtx(t), b.arp[j], 0.85 * layer.box(t) * (j === 0 ? 1.1 : 0.9));
    if (j === 0) {
      if (layer.bass(t) > 0) kit.bass(toCtx(t), b.root, layer.bass(t));
      if (b.root2 && layer.bass(t) > 0) kit.bass(toCtx(t + BAR / 2), b.root2, layer.bass(t));
      kit.pad(toCtx(t), CHORD[bar % 8], BAR, layer.pad(t));
      // the melody, from the second time through
      if (layer.mel(t) > 0) { let u = t; for (const [m, len] of b.mel) { kit.celesta(toCtx(u), m, len * BEAT, 0.9 * layer.mel(t)); u += len * BEAT; } }
    }
  }
}

// ---------- offline render (the recorded video's soundtrack) ----------
export async function renderScore(events, from, to, sr = 48000, { air = null } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil((to - from + 1.5) * sr), sr);
  const kit = new Kit(ctx, ctx.destination);
  const toCtx = t => t - from;
  for (const e of events) if (e.t >= from - 0.01 && e.t < to) play(kit, e, toCtx(e.t));
  music(kit, from, to, toCtx);
  kit.wind(0, to - from + 1.5, 1, air ? ct => air(ct + from) : null);
  const buf = await ctx.startRendering();
  return wav(buf, Math.round((to - from) * sr));
}
function wav(buf, frames) {
  const ch = buf.numberOfChannels, sr = buf.sampleRate, n = Math.min(frames, buf.length);
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([out], { type: 'audio/wav' });
}

// ---------- live sound (only after the visitor turns it on) ----------
export class Sound {
  constructor(events) { this.events = events; this.ctx = null; this.on = false; }
  // map score time T to context time; called when sound turns on and whenever the intro restarts
  start(T, playing) {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'playback' });
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
    }
    this.ctx.resume();
    this.stopBus();
    const ctx = this.ctx, now = ctx.currentTime + 0.08;
    this.busG = ctx.createGain(); this.busG.connect(this.master);
    this.kit = new Kit(ctx, this.busG);
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setValueAtTime(0.0001, ctx.currentTime); this.master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 0.8);
    this.base = { ctx: now, T, playing };
    this.done = T - 0.001;          // score time scheduled so far
    this.endWind = this.kit.wind(now, Infinity);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 200);
    this.tick();
    this.on = true;
  }
  // score time now: the intro runs in real time until it ends, then the music keeps looping
  scoreNow() { return this.base.T + (this.base.playing ? this.ctx.currentTime - this.base.ctx : 0); }
  tick() {
    if (!this.ctx) return;
    const ahead = this.ctx.currentTime + 1.2;
    const s1 = this.base.T + (ahead - this.base.ctx);
    if (s1 <= this.done) return;
    const toCtx = t => this.base.ctx + (t - this.base.T);
    const s0 = this.done;
    if (this.base.playing) for (const e of this.events) if (e.t > s0 && e.t <= s1 && !e.film) play(this.kit, e, toCtx(e.t));
    // after the intro the music loops: map score time back into the eight-bar piece from bar 5 on
    music(this.kit, s0, s1, toCtx);
    this.done = s1;
  }
  stopBus() {
    if (this.busG) { const g = this.busG, t = this.ctx.currentTime; g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + 0.4); setTimeout(() => g.disconnect(), 600); }
    if (this.endWind) this.endWind();
    this.busG = null; this.endWind = null;
  }
  stop() {
    this.on = false; clearInterval(this.timer);
    if (!this.ctx) return;
    const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t); this.master.gain.linearRampToValueAtTime(0.0001, t + 0.5);
    setTimeout(() => { if (!this.on && this.ctx) this.ctx.suspend(); }, 700);
  }
  // one-off reactions to clicks
  fx(name, opt = {}) {
    if (!this.on || !this.kit) return;
    const t = this.ctx.currentTime + 0.01, k = this.kit, r = rng(Math.floor(performance.now()));
    switch (name) {
      case 'door': k.rustle(t, 0.8, r() * 99 | 0); k.land(t + 0.32, 0.5); break;
      case 'kid': k.pop(t, 84); k.pop(t + 0.12, 88, 0.7); break;
      case 'elf': k.jingle(t, 0.5, r() * 99 | 0); k.pop(t, 91, 0.6); break;
      case 'skater': k.whoosh(t, 0.8); k.chime(t + 0.2, 89, 0.4); break;
      case 'santa': k.jingle(t, 0.9, r() * 99 | 0); k.chime(t + 0.1, 77, 0.5); k.chime(t + 0.35, 81, 0.5); break;
      case 'deer': k.jingle(t, 1.0, r() * 99 | 0); break;
      case 'tree': [77, 81, 84, 89, 93].forEach((m, i) => k.chime(t + i * 0.09, m, 0.55)); break;
      case 'sleigh': k.jingle(t, 1.1, 3); k.jingle(t + 0.5, 0.8, 4); k.whoosh(t + 0.6, 1.2); break;
      case 'mood': k.chime(t, opt.night ? 72 : 79, 0.5); k.chime(t + 0.15, opt.night ? 79 : 84, 0.4); break;
      case 'tick': k.pop(t, 96, 0.35); break;
      case 'fold': k.rustle(t, 1.2, r() * 99 | 0); break;
    }
  }
}
