// Folding engine. Every flap, wall, petal and limb is driven by a Driver: a closed-form damped spring
// that rises from 0 (flat) to 1 (built) starting at t0. Because the response is analytic, any moment of
// the build can be evaluated directly (seek, replay, frame-exact recording) and it is identical every time.
//
// Numbers follow the papercraft skill's motion laws: rotate about creases only, overshoot 8–15 % for small
// pieces and less for heavy ones, still by about one second, 0.05–0.1 s stagger inside a piece.
import { clamp } from './util.js';

const TWO_PI = Math.PI * 2;

// Unit-step response of a damped oscillator (starts at rest, ends at 1).
export function springResp(t, hz, zeta) {
  if (t <= 0) return 0;
  const w = TWO_PI * hz;
  if (zeta >= 0.999) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - zeta * zeta);
  const e = Math.exp(-zeta * w * t);
  return 1 - e * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t));
}
export const settleTime = (hz, zeta) => 4.2 / (zeta * TWO_PI * hz);

// Weight presets: heavy cardstock walls swing slower and barely overshoot; tiny flaps snap.
export const WEIGHT = {
  wall: { hz: 1.05, zeta: 0.64, latch: 0.35 },
  roof: { hz: 0.95, zeta: 0.6, latch: 0.5 },
  panel: { hz: 1.5, zeta: 0.58, latch: 0.6 },
  flap: { hz: 2.2, zeta: 0.52, latch: 0.8 },
  tiny: { hz: 3.0, zeta: 0.5, latch: 0.9 },
  limb: { hz: 2.6, zeta: 0.55, latch: 0.9 },
  slow: { hz: 0.7, zeta: 0.8, latch: 0.3 },
};

export class Driver {
  constructor(o = {}) {
    const base = (o.w && WEIGHT[o.w]) || {};
    this.t0 = o.t0 ?? 0;
    this.hz = o.hz ?? base.hz ?? 1.6;
    this.zeta = o.zeta ?? base.zeta ?? 0.6;
    this.latch = o.latch ?? base.latch ?? 1;
    const { hz, zeta, t0 } = this;
    this.t1 = t0 + settleTime(hz, zeta);
    this.v = 0; this.cap = 1; this.r0 = 0;
    this.started = false; this.onStart = null;
  }
  forward(T) {
    let p = springResp(T - this.t0, this.hz, this.zeta);
    if (p > 1) p = 1 + (p - 1) * this.latch;
    this.v = p;
  }
  // folding back to flat: the same spring, a little stiffer and better damped (cardstock lands with one soft slap)
  reverse(R) {
    const p = springResp(R - this.r0, this.hz * 1.2, 0.74);
    let v = this.cap * (1 - p);
    if (v < 0) v *= 0.35;
    this.v = v;
  }
}

export class Build {
  constructor() {
    this.drivers = [];
    this.updaters = [];
    this.mode = 'forward';
    this.T = 0; this.R = 0;
    this.revSpan = 0;
  }
  driver(opts) { const d = new Driver(opts); this.drivers.push(d); return d; }
  on(fn) { this.updaters.push(fn); return fn; }
  // standard hinge: rotate an object's local axis between two angles
  hinge(obj, axis, from, to, d) {
    this.on(() => { obj.rotation[axis] = from + (to - from) * d.v; });
    return d;
  }
  get end() { let e = 0; for (const d of this.drivers) e = Math.max(e, d.t1); return e; }
  setAll(v) { for (const d of this.drivers) d.v = v; this.apply(); }
  forward(T) { this.mode = 'forward'; this.T = T; for (const d of this.drivers) d.forward(T); this.apply(); }
  // capture the current pose and schedule the fold-back: last built folds first
  startReverse(speed = 0.42) {
    const end = this.end;
    let span = 0;
    for (const d of this.drivers) {
      d.cap = d.v;
      d.r0 = Math.max(0, (end - d.t1) * speed);
      span = Math.max(span, d.r0 + settleTime(d.hz * 1.2, 0.74));
    }
    this.revSpan = span;
    this.mode = 'reverse';
    return span;
  }
  reverse(R) { this.R = R; for (const d of this.drivers) d.reverse(R); this.apply(); }
  apply() { for (const f of this.updaters) f(); }
}

// convenience: progress of a driver remapped into a sub-window (for compound mechanisms)
export const sub = (v, a, b) => clamp((v - a) / (b - a));
