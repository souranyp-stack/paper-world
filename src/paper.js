// Paper: cardstock geometry with real thickness, printed atlases, and one matte paper material.
//
// A card is a 2D outline extruded by its thickness. Its two faces are printed (front = A, back = B) and
// its cut edge shows the pale cardstock core. Every card also carries:
//   uv1    its position on the sheet when the world is flat (fixed to the card: the paper grain and the
//          printed template stay glued to it while it folds)
//   aFace  0 = printed face, 1 = the face that lies upward on the sheet (shows the template, then is
//          inked with colour by the wash), 2 = cut edge
//   aWash  when the colour wash reaches this card
//   aGlow  when this card's lamp or window lights up
import * as THREE from 'three';
import { rng, noise1, bounds, polyArea } from './util.js';

export const SHEET = { W: 30, D: 21.2 };
// print resolution: 2x for the 4K render (?k4), so no close-up shows a print bigger than its pixels.
// Line weights and grain scale with it, so the prints look the same, only sharper.
export const TEXQ = typeof location !== 'undefined' && new URLSearchParams(location.search).has('k4') ? 2 : 1;

// ---------- shared uniforms (one object, every material reads it) ----------
export const U = {
  uT: { value: 0 },            // build clock
  uTime: { value: 0 },         // ambient clock (flicker)
  uGlow: { value: 0 },         // how bright windows and lanterns are (0 day … 1.4 night)
  uWipe: { value: 9 },         // erase radius when the print retracts (sheet-uv units)
  uInkOn: { value: 1 },
  uSheetInk: { value: null },
  uSheetRev: { value: null },
  uRev: { value: new THREE.Vector2(2.9, 4.0) },
  uPaper: { value: new THREE.Color('#f2ebdd') },
  uEdge: { value: new THREE.Color('#f6f0e4') },
  uFiber: { value: null },
  uGroundWash: { value: new THREE.Vector4(5.9, 4.6, 17.0, 0.0) },
  uTree: { value: new THREE.Vector4(0, 0, 0, 0) }, // tree lights: pattern from, pattern to, crossfade
  uTrans: { value: 0.16 },     // how much light passes through the card (a lamp behind a wall makes it glow)
  uRelief: { value: new THREE.Vector2(0.0024, 0.0007) }, // height of the fibre relief and of the finer tooth (world units)
};

// ---------- the paper fibre texture (tileable; 1 tile = FIB_TILE world units) ----------
// R: relief of the felted fibres (lit as real surface detail), G: the cloudy formation of the pulp (ink
// lays down unevenly on it), B: the fine tooth of the card's surface (a second, finer relief octave).
export const FIB_TILE = 1.6;
export function makeFiberTexture(size = 2048, seed = 11) {
  const r = rng(seed);
  const layer = (fill = '#808080') => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, size, size); return [c, g]; };
  const wraps = (x, y, m, f) => {
    for (const ox of [0, size, -size]) for (const oy of [0, size, -size]) {
      if ((ox && Math.min(x, size - x) > m) || (oy && Math.min(y, size - y) > m)) continue;
      if ((ox > 0 && x > size / 2) || (ox < 0 && x < size / 2) || (oy > 0 && y > size / 2) || (oy < 0 && y < size / 2)) continue;
      f(x + ox, y + oy);
    }
  };
  // R: fibres. Long soft strands lie in every direction, matted into a felt; the light ones are raised
  const [cR, gR] = layer();
  gR.filter = `blur(${size / 220}px)`;
  for (let i = 0; i < 900; i++) { // soft felt under the strands
    const x = r() * size, y = r() * size, rad = size * (0.004 + r() * 0.012), l = r() < 0.5 ? 255 : 0;
    gR.fillStyle = `rgba(${l},${l},${l},${0.05 + r() * 0.08})`;
    wraps(x, y, rad, (X, Y) => { gR.beginPath(); gR.arc(X, Y, rad, 0, 7); gR.fill(); });
  }
  gR.filter = 'none';
  gR.lineCap = 'round'; gR.lineJoin = 'round';
  const nF = Math.round(26000 * (size / 2048) ** 2);
  for (let i = 0; i < nF; i++) {
    const x = r() * size, y = r() * size, len = size * (0.008 + r() * r() * 0.05), a = r() * Math.PI * 2, bend = (r() - 0.5) * 1.4;
    const up = r() < 0.6, l = up ? 255 : 0;
    gR.strokeStyle = `rgba(${l},${l},${l},${(up ? 0.07 : 0.05) + r() * 0.12})`;
    gR.lineWidth = size / 2048 * (0.6 + r() * r() * 2.6);
    wraps(x, y, len + 4, (X, Y) => {
      gR.beginPath(); let px = X, py = Y, aa = a; gR.moveTo(px, py);
      for (let s = 0; s < 6; s++) { aa += bend * 0.25 + (r() - 0.5) * 0.15; px += Math.cos(aa) * len / 6; py += Math.sin(aa) * len / 6; gR.lineTo(px, py); }
      gR.stroke();
    });
  }
  // G: formation, soft clouds at a few scales
  const [cG, gG] = layer();
  for (const [n, r0, r1, a0] of [[60, 0.08, 0.2, 0.1], [260, 0.025, 0.08, 0.09], [900, 0.008, 0.025, 0.07]]) {
    for (let i = 0; i < n; i++) {
      const x = r() * size, y = r() * size, rad = size * (r0 + r() * (r1 - r0)), l = r() < 0.5 ? 255 : 0, a = a0 * (0.5 + r());
      wraps(x, y, rad, (X, Y) => {
        const gr = gG.createRadialGradient(X, Y, 0, X, Y, rad);
        gr.addColorStop(0, `rgba(${l},${l},${l},${a})`); gr.addColorStop(1, `rgba(${l},${l},${l},0)`);
        gG.fillStyle = gr; gG.fillRect(X - rad, Y - rad, rad * 2, rad * 2);
      });
    }
  }
  // B: tooth, a fine granular surface (noise, softened by a hair)
  const [cB, gB] = layer();
  { const id = gB.getImageData(0, 0, size, size), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = 128 + (r() - 0.5) * 150; d[i] = d[i + 1] = d[i + 2] = n; } gB.putImageData(id, 0, 0); }
  { const [cB2, gB2] = layer(); gB2.filter = `blur(${size / 1400}px)`; for (const ox of [0, -size, size]) for (const oy of [0, -size, size]) gB2.drawImage(cB, ox, oy); gB.drawImage(cB2, 0, 0); }
  // combine the three layers into one RGB texture
  const out = document.createElement('canvas'); out.width = out.height = size;
  const go = out.getContext('2d'), od = go.createImageData(size, size);
  const R = gR.getImageData(0, 0, size, size).data, G = gG.getImageData(0, 0, size, size).data, Bd = gB.getImageData(0, 0, size, size).data;
  for (let i = 0; i < od.data.length; i += 4) { od.data[i] = R[i]; od.data[i + 1] = G[i]; od.data[i + 2] = Bd[i]; od.data[i + 3] = 255; }
  go.putImageData(od, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// a small noise canvas used as a pattern for printed grain
let grainCanvas = null;
export function grainPattern() {
  if (grainCanvas) return grainCanvas;
  const s = 256; grainCanvas = document.createElement('canvas'); grainCanvas.width = grainCanvas.height = s;
  const g = grainCanvas.getContext('2d'), id = g.createImageData(s, s), r = rng(5);
  for (let i = 0; i < s * s; i++) { const v = 128 + (r() - 0.5) * 160; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0);
  return grainCanvas;
}

// ---------- material ----------
const VERT_PARS = /* glsl */`
#ifndef USE_UV1
attribute vec2 uv1;
#endif
attribute float aFace; attribute float aWash; attribute float aGlow;
varying float vFace; varying float vWash; varying float vGlowT; varying vec2 vSheet;
`;
const FRAG_PARS = /* glsl */`
uniform float uT, uTime, uGlow, uWipe, uInkOn;
uniform sampler2D uSheetInk, uSheetRev, uFiber;
uniform vec2 uRev, uRelief; uniform vec3 uPaper, uEdge; uniform vec4 uGroundWash, uTree; uniform float uTrans;
// paper surface: fibre coordinates (one tile = 1.6 world units) and the finer tooth octave
float pFib = 0.5, pTooth = 0.5;
vec2 pFu = vec2(0.0), pFu2 = vec2(0.0);
#ifdef TREE_LIGHTS
// the tree's bulb patterns (g = the bulb's light-up time: it climbs with the tiers)
float treePat(float m, float g) {
  if (m < 0.5) return 1.0;                                                                                     // steady
  if (m < 1.5) return 0.2 + 1.0 * pow(0.5 + 0.5 * sin(uTime * (1.8 + fract(g * 37.13) * 3.6) + g * 211.0), 2.0); // twinkle
  if (m < 2.5) return 0.15 + 1.25 * pow(0.5 + 0.5 * sin(uTime * 4.2 - (g - 20.2) * 9.0), 5.0);               // chase upward
  return 0.4 + 0.8 * (0.5 + 0.5 * sin(uTime * 1.7));                                                         // breathe together
}
#endif
varying float vFace; varying float vWash; varying float vGlowT; varying vec2 vSheet;
vec3 sheetLook(vec2 uv, float pm) {
  vec4 ink = texture2D(uSheetInk, uv);
  vec4 rv = texture2D(uSheetRev, uv);
  vec4 tt = uRev.x + rv * uRev.y;
  vec4 on = smoothstep(tt, tt + 0.07, vec4(uT)) * (1.0 - step(0.995, rv)) * pm * uInkOn;
  vec4 a = ink * on;
  vec3 c = uPaper;
  c = mix(c, vec3(0.09, 0.13, 0.24), a.r * 0.94);   // template outlines: slate-blue ink
  c = mix(c, vec3(0.18, 0.23, 0.36), a.g * 0.72);   // printed detail lines, lighter
  c = mix(c, vec3(0.62, 0.14, 0.09), a.b * 0.9);    // dashed fold guides: red
  c = mix(c, vec3(0.05, 0.045, 0.045), a.a * 0.8);  // cut lines: graphite
  return c;
}
`;
const FRAG_MAIN = /* glsl */`
#include <map_fragment>
{
  float fib = texture2D(uFiber, vSheet * vec2(7.0, 5.0)).r;
  float pm = 1.0 - smoothstep(uWipe - 0.03, uWipe, length((vSheet - 0.5) * vec2(1.415, 1.0)) + 0.03 * (fib - 0.5));
  vec3 art = diffuseColor.rgb;
  #ifdef PAPER_SHEET
    vec2 wp = (vSheet - 0.5) * vec2(30.0, 21.2);
    float wt = uGroundWash.x + uGroundWash.y * pow(clamp(length(wp - vec2(0.0, -0.4)) / uGroundWash.z, 0.0, 1.4), 0.85);
    float wash = smoothstep(0.0, 0.55, uT - wt + 0.5 * (fib - 0.5)) * pm;
  #else
    float wash = smoothstep(0.0, 0.42, uT - vWash + 0.35 * (fib - 0.5)) * pm;
  #endif
  if (vFace > 1.5) {
    diffuseColor.rgb = mix(art * 1.08, uEdge, 0.62);
  } else if (vFace > 0.5) {
    diffuseColor.rgb = mix(sheetLook(vSheet, pm), art, wash);
  }
  // the card itself: felted fibres, the pulp's cloudy formation and the fine tooth of its surface.
  // Ink soaks into the valleys, so the raised fibres show a little bare paper through dark prints.
  pFu = vSheet * vec2(30.0, 21.2) / 1.6;
  pFu2 = vec2(0.8 * pFu.x + 0.6 * pFu.y, -0.6 * pFu.x + 0.8 * pFu.y) * 3.1 + vec2(0.37, 0.71);
  pFib = texture2D(uFiber, pFu).r;
  pTooth = texture2D(uFiber, pFu2).b;
  float mot = texture2D(uFiber, pFu * 0.23 + vec2(0.31, 0.57)).g;
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float inkA = clamp(1.0 - lum * 1.15, 0.0, 1.0);
  float peak = smoothstep(0.5, 0.78, pFib) * 0.65 + smoothstep(0.55, 0.8, pTooth) * 0.35;
  if (vFace < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uPaper, 0.4), inkA * peak * 0.32);
  diffuseColor.rgb *= 1.0 + (mot - 0.5) * (0.07 + 0.1 * inkA) + (pFib - 0.5) * 0.06 + (pTooth - 0.5) * 0.04;
}
`;
// relief: the fibre and tooth heights perturb the normal by their true slope in world units (a surface
// gradient, so the paper reads the same at 1080p and 4K, close up or far away)
const NORMAL_MAIN = /* glsl */`
#include <normal_fragment_maps>
{
  vec3 sp = -vViewPosition;
  vec3 dpdx = dFdx(sp), dpdy = dFdy(sp);
  vec2 dux = dFdx(pFu), duy = dFdy(pFu);
  const float e = 1.0 / 2048.0;
  vec2 g1 = vec2(texture2D(uFiber, pFu + vec2(e, 0.0)).r - texture2D(uFiber, pFu - vec2(e, 0.0)).r,
                 texture2D(uFiber, pFu + vec2(0.0, e)).r - texture2D(uFiber, pFu - vec2(0.0, e)).r) / (2.0 * e);
  vec2 g2 = vec2(texture2D(uFiber, pFu2 + vec2(e, 0.0)).b - texture2D(uFiber, pFu2 - vec2(e, 0.0)).b,
                 texture2D(uFiber, pFu2 + vec2(0.0, e)).b - texture2D(uFiber, pFu2 - vec2(0.0, e)).b) / (2.0 * e);
  vec2 g = g1 * uRelief.x + 3.1 * vec2(0.8 * g2.x - 0.6 * g2.y, 0.6 * g2.x + 0.8 * g2.y) * uRelief.y;
  float dHdx = dot(g, dux), dHdy = dot(g, duy);
  vec3 R1 = cross(dpdy, normal), R2 = cross(normal, dpdx);
  float det = dot(dpdx, R1);
  if (abs(det) > 1e-14) normal = normalize(normal - (dHdx * R1 + dHdy * R2) / det);
}
`;
// matte paper: a little smoother on the raised fibres (they are pressed), rougher in the valleys
const ROUGH_MAIN = /* glsl */`
#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (1.06 - 0.12 * pFib), 0.05, 1.0);
`;
// light through the card: a lamp on one side lights the other face too, tinted by the paper
const LIGHTS_PARS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n\treflectedLight.directDiffuse += saturate( - dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor ) * uTrans;');
const EMIT_MAIN = /* glsl */`
#include <emissivemap_fragment>
{
  float gOn = smoothstep(vGlowT, vGlowT + 0.45, uT);
  float fl = 1.0 + 0.07 * sin(uTime * 7.3 + vGlowT * 91.0) * sin(uTime * 11.7 + vGlowT * 13.0);
  #ifdef TREE_LIGHTS
  // the tree's bulbs are printed on the face that lay upward on the sheet, which ends up on top
  totalEmissiveRadiance *= uGlow * gOn * fl * (1.0 - step(1.5, vFace));
  if (vGlowT < 22.95) totalEmissiveRadiance *= 1.2 * mix(treePat(uTree.x, vGlowT), treePat(uTree.y, vGlowT), uTree.z);
  #else
  totalEmissiveRadiance *= uGlow * gOn * fl * (1.0 - step(1.5, vFace)); // both printed faces glow (a lit pane, seen from inside too)
  #endif
}
`;

export function paperMat({ map = null, emissiveMap = null, color = '#ffffff', emissive = '#ffb062', emissiveIntensity = 2.4,
  roughness = 0.9, sheet = false, side = THREE.FrontSide, bump = 0.55, sheen = 0, tree = false } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color, map, roughness, metalness: 0, side,
    emissive: emissiveMap ? emissive : '#000000', emissiveMap, emissiveIntensity: emissiveMap ? emissiveIntensity : 0,
  });
  if (sheen) m.userData.sheen = sheen;
  m.onBeforeCompile = sh => {
    for (const k in U) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vFace = aFace; vWash = aWash; vGlowT = aGlow; vSheet = uv1;');
    sh.fragmentShader = (sheet ? '#define PAPER_SHEET\n' : '') + (tree ? '#define TREE_LIGHTS\n' : '') + sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', FRAG_MAIN)
      .replace('#include <roughnessmap_fragment>', ROUGH_MAIN)
      .replace('#include <normal_fragment_maps>', NORMAL_MAIN)
      .replace('#include <lights_physical_pars_fragment>', LIGHTS_PARS)
      .replace('#include <emissivemap_fragment>', EMIT_MAIN);
  };
  m.customProgramCacheKey = () => 'paper-v4' + (sheet ? 's' : '') + (tree ? 't' : '');
  return m;
}

// ---------- card geometry ----------
function resample(pts, step, closed = true) {
  const o = [];
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.max(1, Math.ceil(L / step));
    for (let s = 0; s < k; s++) o.push([a[0] + ((b[0] - a[0]) * s) / k, a[1] + ((b[1] - a[1]) * s) / k]);
  }
  if (!closed) o.push(pts[n - 1].slice());
  // drop near-duplicates (triangulation hates them)
  const out = [];
  for (const p of o) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4) out.push(p); }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-4) out.pop();
  return out;
}
function ringNormals(p) {
  const n = p.length, segN = [];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1;
    segN.push([dy / l, -dx / l]);
  }
  return segN;
}
// imperfect hand-cut edge: tiny smooth wobble along the outline normal
function jitterRing(p, amp, seed, keep) {
  const segN = ringNormals(p), n = p.length;
  let s = 0;
  return p.map((q, i) => {
    if (i > 0) s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
    if (keep && keep(q[0], q[1])) return q;
    const a = segN[(i - 1 + n) % n], b = segN[i];
    let nx = a[0] + b[0], ny = a[1] + b[1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const d = amp * (0.75 * noise1(s * 6.0, seed) + 0.25 * noise1(s * 31.0, seed + 3));
    return [q[0] + nx * d, q[1] + ny * d];
  });
}
const isCW = p => polyArea(p) < 0;

export function cardGeo(outline, o = {}) {
  const t = o.t ?? 0.04;
  const step = o.step ?? 0.14;
  let pts = resample(outline, step);
  if (isCW(pts)) pts.reverse();
  if ((o.jitter ?? 0.006) > 0) pts = jitterRing(pts, o.jitter ?? 0.006, o.seed ?? 1, o.keep);
  const holes = (o.holes || []).map(h => { let hp = resample(h, step); if (!isCW(hp)) hp.reverse(); return hp; });
  const v2 = p => new THREE.Vector2(p[0], p[1]);
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(v2), holes.map(h => h.map(v2)));
  const flat = pts.concat(...holes);
  const uvA = o.uv || ((x, y) => [x, y]);
  const uvB = o.uvB || uvA;
  const P = [], N = [], UV = [], F = [], idx = [];
  for (const [x, y] of flat) { P.push(x, y, 0); N.push(0, 0, 1); UV.push(...uvA(x, y)); F.push(0); }
  const off = flat.length;
  for (const [x, y] of flat) { P.push(x, y, -t); N.push(0, 0, -1); UV.push(...uvB(x, y)); F.push(0); }
  for (const [a, b, c] of tris) { idx.push(a, b, c); idx.push(off + a, off + c, off + b); }
  // cut edges: smooth across gentle curves, crisp at corners
  for (const ring of [pts, ...holes]) {
    const n = ring.length, segN = ringNormals(ring);
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      const nPrev = segN[(i - 1 + n) % n], nCur = segN[i], nNext = segN[(i + 1) % n];
      const blend = (u, v) => (u[0] * v[0] + u[1] * v[1] > 0.8 ? (() => { const x = u[0] + v[0], y = u[1] + v[1], l = Math.hypot(x, y); return [x / l, y / l]; })() : v);
      const np = blend(nPrev, nCur), nq = blend(nNext, nCur);
      const base = P.length / 3;
      const uvp = uvA(p[0], p[1]), uvq = uvA(q[0], q[1]);
      P.push(p[0], p[1], 0, q[0], q[1], 0, q[0], q[1], -t, p[0], p[1], -t);
      N.push(np[0], np[1], 0, nq[0], nq[1], 0, nq[0], nq[1], 0, np[0], np[1], 0);
      UV.push(...uvp, ...uvq, ...uvq, ...uvp);
      F.push(2, 2, 2, 2);
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(F, 1));
  g.setAttribute('aWash', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(-50), 1));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(1e4), 1));
  g.setIndex(idx);
  g.userData.capCount = off; // vertices [0, off) front cap, [off, 2off) back cap
  g.computeBoundingSphere();
  return g;
}

// ---------- atlases and the painter ----------
// Painter draws in card units (y up). In 'art' mode it prints colour; in 'ink' mode the same calls
// draw a thin line drawing of the design (used for the blueprint printed on the sheet).
export class Painter {
  constructor(ctx, mode, unitPx, glowCtx = null) {
    this.g = ctx; this.mode = mode; this.u = unitPx; this.glowG = glowCtx;
    this.art = mode === 'art';
  }
  get lw() { return (this.art ? 1.25 : 3.4) * TEXQ / this.u; }
  _shape(build, color, o = {}) {
    const g = this.g;
    if (this.art) {
      g.beginPath(); build(g); g.fillStyle = color; g.globalAlpha = o.alpha ?? 1; g.fill(o.rule || 'nonzero'); g.globalAlpha = 1;
      if (o.stroke) { g.lineWidth = o.lw ?? this.lw * 1.2; g.strokeStyle = o.stroke; g.stroke(); }
    } else if (o.ink !== false) {
      g.beginPath(); build(g); g.lineWidth = (o.inkW ?? 1) * this.lw; g.strokeStyle = '#fff'; g.stroke();
    }
  }
  rect(x, y, w, h, color, o = {}) {
    const r = o.r || 0;
    const rr = Array.isArray(r) ? r : Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    this._shape(g => { if (r) g.roundRect(x, y, w, h, rr); else g.rect(x, y, w, h); }, color, o);
  }
  poly(pts, color, o = {}) { this._shape(g => { pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); }, color, o); }
  circle(x, y, r, color, o = {}) { this._shape(g => g.arc(x, y, r, 0, Math.PI * 2), color, o); }
  ellipse(x, y, rx, ry, color, o = {}) { this._shape(g => g.ellipse(x, y, rx, ry, o.rot || 0, 0, Math.PI * 2), color, o); }
  path(fn, color, o = {}) { this._shape(fn, color, o); }
  line(pts, color, w, o = {}) {
    const g = this.g;
    if (!this.art && o.ink === false) return;
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    if (o.close) g.closePath();
    g.lineCap = o.cap || 'round'; g.lineJoin = 'round';
    if (o.dash) g.setLineDash(o.dash);
    if (this.art) { g.globalAlpha = o.alpha ?? 1; g.strokeStyle = color; g.lineWidth = w; g.stroke(); g.globalAlpha = 1; }
    else { g.strokeStyle = '#fff'; g.lineWidth = (o.inkW ?? 1) * this.lw; g.stroke(); }
    g.setLineDash([]);
  }
  // free drawing, art mode only (textures, gradients, grain)
  tex(fn) { if (this.art) { this.g.save(); fn(this.g, this); this.g.restore(); } }
  ink(fn) { if (!this.art) { this.g.save(); fn(this.g, this); this.g.restore(); } }
  // glow mask (windows, lamp panes): drawn into the atlas' emissive canvas
  glow(fn) { if (this.art && this.glowG) { this.glowG.save(); fn(this.glowG, this); this.glowG.restore(); } }
  grain(x, y, w, h, amt = 0.12, mode = 'overlay') {
    if (!this.art) return;
    const g = this.g; g.save(); g.globalCompositeOperation = mode; g.globalAlpha = amt;
    const pat = g.createPattern(grainPattern(), 'repeat');
    const k = TEXQ / this.u; pat.setTransform(new DOMMatrix([k * 0.8, 0, 0, k * 0.8, 0, 0]));
    g.fillStyle = pat; g.fillRect(x, y, w, h); g.restore();
  }
  text(str, x, y, size, color, o = {}) {
    // canvas fonts misbehave at sub-pixel sizes, so lay the text out 64x larger and scale it down
    const g = this.g, k = 64;
    g.save(); g.translate(x, y); g.scale(1 / k, -1 / k);
    g.font = `${o.weight || 600} ${size * k}px ${o.font || 'Instrument Serif, Georgia, serif'}`;
    g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    if (this.art) { g.fillStyle = color; g.fillText(str, 0, 0); }
    else if (o.ink !== false) { g.lineWidth = this.lw * 0.8 * k; g.strokeStyle = '#fff'; g.strokeText(str, 0, 0); }
    g.restore();
  }
}

export class Atlas {
  constructor(name, { size = 2048, ppu = 170, glow = false, bg = '#efe6d6', roughness = 0.9, bump = 0.55, tree = false, fixed = false } = {}) {
    if (!fixed) { size = Math.min(8192, size * TEXQ); ppu *= TEXQ; }
    this.name = name; this.size = size; this.ppu = ppu;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = size;
    this.g = this.canvas.getContext('2d', { willReadFrequently: false });
    this.g.fillStyle = bg; this.g.fillRect(0, 0, size, size);
    this.x = 2; this.y = 2; this.rowH = 0;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.anisotropy = 8;
    if (glow) {
      this.glowCanvas = document.createElement('canvas'); this.glowCanvas.width = this.glowCanvas.height = size / 2;
      this.gg = this.glowCanvas.getContext('2d'); this.gg.fillStyle = '#000'; this.gg.fillRect(0, 0, size / 2, size / 2);
      this.glowTex = new THREE.CanvasTexture(this.glowCanvas);
      this.glowTex.colorSpace = THREE.SRGBColorSpace; this.glowTex.flipY = false;
    }
    this.mat = paperMat({ map: this.tex, emissiveMap: this.glowTex || null, roughness, bump, tree });
  }
  alloc(b, margin = 0.06) {
    const bx = { x0: b.x0 - margin, y0: b.y0 - margin, x1: b.x1 + margin, y1: b.y1 + margin };
    bx.w = bx.x1 - bx.x0; bx.h = bx.y1 - bx.y0;
    let s = this.ppu;
    const maxDim = this.size - 6;
    if (bx.w * s > maxDim) s = maxDim / bx.w;
    if (bx.h * s > maxDim) s = Math.min(s, maxDim / bx.h);
    const pw = Math.ceil(bx.w * s) + 2, ph = Math.ceil(bx.h * s) + 2;
    if (this.x + pw > this.size - 2) { this.x = 2; this.y += this.rowH + 3; this.rowH = 0; }
    if (this.y + ph > this.size - 2) {
      console.warn(`atlas ${this.name} full (${pw}x${ph} at ${this.x},${this.y})`);
      // fall back: shrink into whatever space is left by restarting at a smaller scale (rare)
      this.x = 2; this.y = 2;
    }
    const reg = { px: this.x, py: this.y, pw, ph, b: bx, s };
    this.x += pw + 3; this.rowH = Math.max(this.rowH, ph);
    return reg;
  }
  transform(g, reg, k = 1) { g.setTransform(reg.s * k, 0, 0, -reg.s * k, (reg.px - reg.b.x0 * reg.s) * k, (reg.py + reg.b.y1 * reg.s) * k); }
  painter(reg) {
    this.transform(this.g, reg);
    if (this.gg) this.transform(this.gg, reg, 0.5);
    this.g.save(); this.g.beginPath(); this.g.rect(reg.b.x0, reg.b.y0, reg.b.w, reg.b.h); this.g.clip();
    return new Painter(this.g, 'art', reg.s, this.gg || null);
  }
  done() { this.g.restore(); this.g.setTransform(1, 0, 0, 1, 0, 0); if (this.gg) this.gg.setTransform(1, 0, 0, 1, 0, 0); }
  uvFn(reg) {
    const S = this.size;
    return (x, y) => [(reg.px + (x - reg.b.x0) * reg.s) / S, (reg.py + (reg.b.y1 - y) * reg.s) / S];
  }
  update() { this.tex.needsUpdate = true; if (this.glowTex) this.glowTex.needsUpdate = true; }
  // a tiny flat-colour patch: for card backs that only need one colour (saves atlas space)
  solid(color) {
    this._solids = this._solids || {};
    if (!this._solids[color]) {
      const reg = this.alloc({ x0: 0, y0: 0, x1: 0.06, y1: 0.06, w: 0.06, h: 0.06 }, 0);
      const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = color; g.fillRect(reg.px - 1, reg.py - 1, reg.pw + 2, reg.ph + 2);
      const S = this.size, u = (reg.px + reg.pw / 2) / S, v = (reg.py + reg.ph / 2) / S;
      this._solids[color] = () => [u, v];
    }
    return this._solids[color];
  }
}

// A printed, cut card. `paint(p)` draws its front (in card units, y up); `paintB` its back.
// `print` marks cards that start lying on the sheet as part of the template.
export function card(atlas, o) {
  const allPts = [o.outline, ...(o.holes || [])].flat();
  const b = o.bounds || bounds(allPts);
  // cards that share a print (many trees of one kind) reuse one atlas region
  atlas.cache = atlas.cache || {};
  let reg = o.key ? atlas.cache[o.key] : null;
  if (!reg) {
    reg = atlas.alloc(b);
    const p = atlas.painter(reg);
    o.paint && o.paint(p);
    atlas.done();
    if (o.key) atlas.cache[o.key] = reg;
  }
  let uvB = null;
  if (o.paintB === 'same') uvB = atlas.uvFn(reg);   // printed both sides (seen from behind: mirrored)
  else if (typeof o.paintB === 'string') uvB = atlas.solid(o.paintB);
  else if (o.paintB) {
    const regB = atlas.alloc(b);
    const pb = atlas.painter(regB);
    o.paintB(pb);
    atlas.done();
    uvB = atlas.uvFn(regB);
  }
  const geo = cardGeo(o.outline, { t: o.t, holes: o.holes, uv: atlas.uvFn(reg), uvB, jitter: o.jitter, seed: o.seed, keep: o.keep, step: o.step });
  const mesh = new THREE.Mesh(geo, o.material || atlas.mat);
  mesh.castShadow = o.castShadow ?? true;
  mesh.receiveShadow = true;
  mesh.name = o.name || '';
  mesh.userData.paper = {
    outline: o.outline, holes: o.holes || [], paint: o.paint, b,
    print: o.print ?? true,          // part of the flat template on the sheet
    wash: o.wash ?? null,            // wash time (null: decided by the scene)
    washDir: o.washDir || [0, 1],    // direction the colour spreads across the card (card units)
    glowT: o.glowT ?? null,
    ink: o.ink ?? true,              // draw its design into the blueprint
    cut: o.cut ?? true,              // draw its cut line
  };
  return mesh;
}
