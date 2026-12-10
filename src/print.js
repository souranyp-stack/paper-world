// Printed illustration helpers. Everything is drawn in card units (y up) through a Painter, so the
// same calls print the colour art and, in ink mode, the line drawing used on the blueprint.
import { rng, noise1, lerp } from './util.js';

export const C = {
  cream: '#f3ead9', ivory: '#f6f0e4', paper: '#efe6d4',
  sage: '#8fa98a', sageD: '#6b8a6c', sageL: '#b2c4a8', pine: '#5d7c62', pineD: '#486650', pineL: '#7f9c7c',
  red: '#b9473d', redD: '#933631', redL: '#cf6a5c', berry: '#a73a37',
  blue: '#7b93aa', blueD: '#55708a', blueL: '#a9bccd', navy: '#3d5068', ice: '#cfdde6',
  gold: '#d7a94f', goldL: '#ecc97f', goldD: '#a97f34',
  wood: '#a77b54', woodD: '#7e5a3e', woodL: '#c49b72', log: '#9a6f4b',
  ginger: '#b9773f', gingerD: '#8f5a2e', icing: '#fbf6ee', pink: '#e3a3a0',
  brick: '#b25a46', brickD: '#8d4335', stone: '#c9bfb2', stoneD: '#a99d90',
  snow: '#fbf8f2', snowS: '#dfe5ec', glass: '#f1c27a', glassD: '#d9954a', choc: '#6e4430', chocL: '#8e5d42',
  skin: '#f1cfb2', cheek: '#e79a8e', hair: '#6b4630', hairL: '#a3714b', ink: '#3a3530',
  path: '#b6b0c2', pathD: '#9d96ad', pathL: '#cbc6d4',
};

export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

// soft vertical gradient wash (printed shading)
export function wash(p, x, y, w, h, top, bottom, alpha = 1) {
  p.tex(g => { const gr = g.createLinearGradient(0, y + h, 0, y); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.globalAlpha = alpha; g.fillStyle = gr; g.fillRect(x, y, w, h); });
}
export function vignette(p, x, y, w, h, color = 'rgba(60,40,30,0.22)', inner = 0.45) {
  p.tex(g => {
    const cx = x + w / 2, cy = y + h / 2, r = Math.hypot(w, h) / 2;
    const gr = g.createRadialGradient(cx, cy, r * inner, cx, cy, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, color); g.fillStyle = gr; g.fillRect(x, y, w, h);
  });
}
// a flat colour with fine printed speckle
export function base(p, x, y, w, h, color, grain = 0.1) { p.rect(x, y, w, h, color, { ink: false }); p.grain(x, y, w, h, grain); }

export function planks(p, x, y, w, h, color, { n = 7, vertical = false, seed = 1 } = {}) {
  const r = rng(seed);
  p.rect(x, y, w, h, color, { ink: false });
  p.tex(g => {
    const k = vertical ? w / n : h / n;
    for (let i = 0; i < n; i++) {
      const v = (r() - 0.5) * 0.16;
      g.fillStyle = shade(color, v);
      if (vertical) g.fillRect(x + i * k, y, k, h); else g.fillRect(x, y + i * k, w, k);
      g.strokeStyle = shade(color, -0.32); g.lineWidth = k * 0.06;
      g.beginPath(); if (vertical) { g.moveTo(x + i * k, y); g.lineTo(x + i * k, y + h); } else { g.moveTo(x, y + i * k); g.lineTo(x + w, y + i * k); } g.stroke();
      // wood grain
      g.strokeStyle = shade(color, -0.12); g.lineWidth = k * 0.025; g.globalAlpha = 0.6;
      for (let s = 0; s < 3; s++) {
        g.beginPath();
        const o = (s + 0.5) / 3;
        for (let q = 0; q <= 20; q++) {
          const u = q / 20, wob = noise1(u * 4 + i * 3 + s, seed) * k * 0.08;
          if (vertical) { const xx = x + i * k + o * k + wob, yy = y + u * h; q ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
          else { const xx = x + u * w, yy = y + i * k + o * k + wob; q ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
        }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  });
  p.grain(x, y, w, h, 0.12);
  p.ink(() => { const k = vertical ? w / n : h / n; for (let i = 1; i < n; i += 2) p.line(vertical ? [[x + i * k, y], [x + i * k, y + h]] : [[x, y + i * k], [x + w, y + i * k]], '', 0, { inkW: 0.6 }); });
}

// stacked round logs, seen from the side: horizontal bands with rounded shading
export function logs(p, x, y, w, h, color, { n = 8, seed = 2 } = {}) {
  const r = rng(seed);
  p.rect(x, y, w, h, shade(color, -0.35), { ink: false });
  p.tex(g => {
    const k = h / n;
    for (let i = 0; i < n; i++) {
      const yy = y + i * k, tone = (r() - 0.5) * 0.14;
      const gr = g.createLinearGradient(0, yy, 0, yy + k);
      gr.addColorStop(0, shade(color, -0.25 + tone)); gr.addColorStop(0.45, shade(color, 0.12 + tone)); gr.addColorStop(1, shade(color, -0.15 + tone));
      g.fillStyle = gr; g.beginPath(); g.roundRect(x - k * 0.1, yy + k * 0.04, w + k * 0.2, k * 0.92, k * 0.45); g.fill();
      g.strokeStyle = shade(color, -0.3); g.lineWidth = k * 0.03; g.globalAlpha = 0.55;
      for (let s = 0; s < 2; s++) { g.beginPath(); const o = yy + k * (0.35 + s * 0.25); g.moveTo(x, o); for (let q = 1; q <= 24; q++) g.lineTo(x + (w * q) / 24, o + noise1(q * 0.7 + i, seed + s) * k * 0.05); g.stroke(); }
      g.globalAlpha = 1;
    }
  });
  p.grain(x, y, w, h, 0.14);
  p.ink(() => { for (let i = 1; i < n; i++) p.line([[x, y + (i * h) / n], [x + w, y + (i * h) / n]], '', 0, { inkW: 0.6 }); });
}

export function bricks(p, x, y, w, h, color, { rows = 10, cols = 6, mortar = '#eadfd0', seed = 3 } = {}) {
  const r = rng(seed);
  p.rect(x, y, w, h, mortar, { ink: false });
  p.tex(g => {
    const bh = h / rows, bw = w / cols, gap = bh * 0.14;
    for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
      const off = j % 2 ? bw / 2 : 0;
      g.fillStyle = shade(color, (r() - 0.5) * 0.2);
      g.fillRect(x + i * bw + off + gap / 2, y + j * bh + gap / 2, bw - gap, bh - gap);
    }
  });
  p.grain(x, y, w, h, 0.14);
  p.ink(() => { for (let j = 1; j < rows; j += 2) p.line([[x, y + (j * h) / rows], [x + w, y + (j * h) / rows]], '', 0, { inkW: 0.5 }); });
}

// scalloped shingles in rows (roofs): rows run along x, scallops hang down
export function shingles(p, x, y, w, h, color, { rows = 8, per = 9, seed = 4 } = {}) {
  const r = rng(seed);
  p.rect(x, y, w, h, shade(color, -0.25), { ink: false });
  p.tex(g => {
    const rh = h / rows, sw = w / per;
    for (let j = rows - 1; j >= 0; j--) {
      const yy = y + j * rh, off = j % 2 ? sw / 2 : 0;
      for (let i = -1; i <= per; i++) {
        const xx = x + i * sw + off, tone = (r() - 0.5) * 0.14;
        const gr = g.createLinearGradient(0, yy + rh * 1.15, 0, yy);
        gr.addColorStop(0, shade(color, 0.1 + tone)); gr.addColorStop(1, shade(color, -0.18 + tone));
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(xx, yy + rh * 1.2); g.lineTo(xx, yy + rh * 0.35);
        g.arc(xx + sw / 2, yy + rh * 0.35, sw / 2, Math.PI, 0, false);
        g.lineTo(xx + sw, yy + rh * 1.2); g.closePath(); g.fill();
        g.strokeStyle = shade(color, -0.32); g.lineWidth = sw * 0.04; g.stroke();
      }
    }
  });
  p.grain(x, y, w, h, 0.12);
  p.ink(() => { for (let j = 1; j < rows; j++) p.line([[x, y + (j * h) / rows], [x + w, y + (j * h) / rows]], '', 0, { inkW: 0.5 }); });
}

export function stripes(p, x, y, w, h, a, b, n = 8, vertical = true) {
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? b : a;
    if (vertical) p.rect(x + (i * w) / n, y, w / n + 0.001, h, c, { ink: i % 2 === 1 });
    else p.rect(x, y + (i * h) / n, w, h / n + 0.001, c, { ink: i % 2 === 1 });
  }
  p.grain(x, y, w, h, 0.1);
}

// snow lying along a top edge, with rounded drips
export function snowEdge(p, x0, x1, y, depth, { seed = 5, drips = 0.5 } = {}) {
  const r = rng(seed), pts = [[x0, y - depth * 0.2]];
  const n = Math.max(4, Math.round((x1 - x0) / (depth * 1.4)));
  for (let i = 0; i <= n; i++) {
    const xx = lerp(x0, x1, i / n);
    const d = depth * (0.55 + 0.45 * r()) + (r() < drips ? depth * 0.6 * r() : 0);
    pts.push([xx, y - d]);
  }
  pts.push([x1, y + depth * 0.6], [x0, y + depth * 0.6]);
  // smooth the bottom with arcs
  p.path(g => {
    g.moveTo(x0, y + depth * 0.6);
    for (let i = 1; i < pts.length - 2; i++) {
      const a = pts[i], b = pts[i + 1] || a;
      g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    g.lineTo(x1, y + depth * 0.6); g.closePath();
  }, C.snow);
  p.tex(g => { g.strokeStyle = 'rgba(150,170,195,0.35)'; g.lineWidth = depth * 0.08; g.beginPath(); g.moveTo(x0, y - depth * 0.1); g.lineTo(x1, y - depth * 0.1); g.stroke(); });
}

// a lit window: frame, mullions, warm pane (glowing), snow on the sill
export function windowArt(p, x, y, w, h, { frame = C.cream, arch = false, panes = [2, 2], sill = true, curtain = null } = {}) {
  const f = Math.min(w, h) * 0.12;
  p.rect(x - f * 0.4, y - f * 0.4, w + f * 0.8, h + f * 0.8, frame, { r: arch ? w / 2 : f * 0.3 });
  const gx = x + f * 0.45, gy = y + f * 0.45, gw = w - f * 0.9, gh = h - f * 0.9;
  p.rect(gx, gy, gw, gh, C.glass, { r: arch ? gw / 2 : 0 });
  p.tex(g => {
    const gr = g.createRadialGradient(gx + gw / 2, gy + gh * 0.4, 0, gx + gw / 2, gy + gh / 2, Math.max(gw, gh));
    gr.addColorStop(0, '#ffe3a6'); gr.addColorStop(1, C.glassD);
    g.fillStyle = gr; g.beginPath(); if (arch) g.roundRect(gx, gy, gw, gh, [gw / 2, gw / 2, 0, 0]); else g.rect(gx, gy, gw, gh); g.fill();
    if (curtain) { g.fillStyle = curtain; g.globalAlpha = 0.85; g.fillRect(gx, gy + gh * 0.55, gw * 0.22, gh * 0.45); g.fillRect(gx + gw * 0.78, gy + gh * 0.55, gw * 0.22, gh * 0.45); g.globalAlpha = 1; }
  });
  p.glow(g => { g.fillStyle = '#fff'; g.beginPath(); if (arch) g.roundRect(gx, gy, gw, gh, [gw / 2, gw / 2, 0, 0]); else g.rect(gx, gy, gw, gh); g.fill(); });
  const [nx, ny] = panes;
  for (let i = 1; i < nx; i++) p.rect(gx + (gw * i) / nx - f * 0.18, gy, f * 0.36, gh, frame, { ink: false });
  for (let j = 1; j < ny; j++) p.rect(gx, gy + (gh * j) / ny - f * 0.18, gw, f * 0.36, frame, { ink: false });
  p.ink(() => { for (let i = 1; i < nx; i++) p.line([[gx + (gw * i) / nx, gy], [gx + (gw * i) / nx, gy + gh]], '', 0); for (let j = 1; j < ny; j++) p.line([[gx, gy + (gh * j) / ny], [gx + gw, gy + (gh * j) / ny]], '', 0); });
  if (sill) {
    p.rect(x - f * 0.9, y - f * 1.1, w + f * 1.8, f * 0.8, shade(frame, -0.08));
    p.path(g => { g.moveTo(x - f * 1.0, y - f * 0.3); g.quadraticCurveTo(x + w / 2, y + f * 0.6, x + w + f, y - f * 0.3); g.lineTo(x + w + f, y - f * 0.5); g.lineTo(x - f, y - f * 0.5); g.closePath(); }, C.snow);
  }
}

export function wreath(p, cx, cy, r) {
  p.circle(cx, cy, r, C.pine);
  p.tex(g => {
    const rr = rng(9);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; g.fillStyle = i % 2 ? C.pineL : C.pineD; g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72, r * 0.26, r * 0.12, a + 1.2, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 7; i++) { const a = rr() * Math.PI * 2; g.fillStyle = C.berry; g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, r * 0.09, 0, Math.PI * 2); g.fill(); }
  });
  p.circle(cx, cy, r * 0.48, 'rgba(0,0,0,0)', { ink: true });
  bow(p, cx, cy - r * 0.78, r * 0.45);
}
export function bow(p, cx, cy, s, color = C.red) {
  p.poly([[cx, cy], [cx - s, cy + s * 0.55], [cx - s * 0.95, cy - s * 0.45]], color);
  p.poly([[cx, cy], [cx + s, cy + s * 0.55], [cx + s * 0.95, cy - s * 0.45]], color);
  p.poly([[cx - s * 0.1, cy], [cx - s * 0.5, cy - s * 1.1], [cx - s * 0.2, cy - s * 1.05]], shade(color, -0.12));
  p.poly([[cx + s * 0.1, cy], [cx + s * 0.5, cy - s * 1.1], [cx + s * 0.2, cy - s * 1.05]], shade(color, -0.12));
  p.circle(cx, cy, s * 0.22, shade(color, -0.2));
}
export function starPts(cx, cy, R, r, n = 5, a0 = Math.PI / 2) {
  const o = []; for (let i = 0; i < n * 2; i++) { const a = a0 + (i * Math.PI) / n, rr = i % 2 ? r : R; o.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return o;
}
export function door(p, x, y, w, h, color, { arch = true, wreathOn = true, window: win = true } = {}) {
  p.rect(x, y, w, h, color, { r: arch ? [w / 2, w / 2, 0, 0] : 0 });
  p.tex(g => {
    g.strokeStyle = shade(color, -0.3); g.lineWidth = w * 0.035;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x + (w * i) / 4, y + h * 0.05); g.lineTo(x + (w * i) / 4, y + h * 0.8); g.stroke(); }
    g.fillStyle = C.goldL; g.beginPath(); g.arc(x + w * 0.82, y + h * 0.45, w * 0.05, 0, Math.PI * 2); g.fill();
  });
  p.grain(x, y, w, h, 0.12);
  // a little window up top; the wreath hangs below it, at eye height
  if (win) { p.rect(x + w * 0.28, y + h * 0.76, w * 0.44, h * 0.13, C.glass, { r: w * 0.05 }); p.glow(g => { g.fillStyle = '#fff'; g.fillRect(x + w * 0.28, y + h * 0.76, w * 0.44, h * 0.13); }); }
  if (wreathOn) wreath(p, x + w / 2, y + h * 0.5, w * 0.25);
}
