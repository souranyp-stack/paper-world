// The Christmas Paper World — boot, lighting, the master timeline and the render loop.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { U, SHEET, makeFiberTexture } from './paper.js';
import { Blueprint, makeSheet } from './sheet.js';
import { World } from './world.js';
import { Post } from './post.js';
import { buildVillage } from './village.js';
import { Director, FILM_END } from './camera.js';
import { makeSnow } from './snow.js';
import { scoreEvents, renderScore, Sound } from './audio.js';
import { Explorer } from './interact.js';
import { clamp, lerp, smooth } from './util.js';

const params = new URLSearchParams(location.search);
const REEL = params.has('reel');
// composition: ?fmt=9x16 or 16x9; otherwise a portrait screen gets the vertical one
const FMT = params.has('fmt') ? (params.get('fmt') === '9x16' ? '9x16' : '16x9') : (!REEL && innerHeight > innerWidth ? '9x16' : '16x9');
const MUTED = REEL || params.has('mute');
// phones and tablets get a lighter load: fewer pixels and a smaller shadow map
const HANDHELD = !REEL && !params.has('hq') && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const DPR = REEL ? 1 : Math.min(devicePixelRatio || 1, params.has('hq') ? 2 : HANDHELD ? 1.25 : 1.5);
if (REEL) document.documentElement.classList.add('reel');

// ---------- renderer ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: REEL });
renderer.setPixelRatio(DPR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#4a4240');
scene.fog = new THREE.Fog('#4a4240', 60, 190);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.2, 320);

// ---------- light ----------
const key = new THREE.DirectionalLight('#ffe2bf', 2.6);
key.castShadow = true;
key.shadow.mapSize.setScalar(HANDHELD ? 2048 : 4096);
const sc = key.shadow.camera; sc.left = -20; sc.right = 20; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 90;
key.shadow.bias = -0.00025; key.shadow.normalBias = 0.018; key.shadow.radius = 3.5; key.shadow.blurSamples = 12;
scene.add(key, key.target);
const hemi = new THREE.HemisphereLight('#dfe4f2', '#9d8a76', 0.85);
scene.add(hemi);
const rim = new THREE.DirectionalLight('#b8c8ff', 0.0);
rim.position.set(10, 12, -30); scene.add(rim);

// ---------- table ----------
// An oiled oak table top, drawn procedurally in the shader: planks with butt joints, growth rings with
// figure, open pores and a satin finish. It has no texture, so it is sharp at any distance and resolution
// (its finest detail fades out as it gets smaller than a pixel instead of shimmering).
function tableMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWood;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vWood = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vWood;
float wH = 0.0, wPore = 0.0, wSeam = 0.0;
float wh1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh1(i), wh1(i + vec2(1.0, 0.0)), f.x), mix(wh1(i + vec2(0.0, 1.0)), wh1(i + vec2(1.0, 1.0)), f.x), f.y); }
float wfbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * wvn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
`).replace('#include <map_fragment>', `
{
  vec2 w = vWood;
  float fw = max(length(fwidth(w)), 1e-5);
  const float PW = 7.4, PL = 64.0;
  float row = floor(w.y / PW);
  float rr = wh1(vec2(row, 3.1));
  float sx = w.x + rr * 97.0;
  float seg = floor(sx / PL);
  float id = wh1(vec2(row, seg + 0.5)), id2 = wh1(vec2(seg, row + 7.7));
  vec2 lp = vec2(sx - seg * PL, w.y - row * PW);
  // flat-sawn board: the cut runs a little across the tree's growth rings, so they open into long
  // cathedral arches; the figure wanders with the grain
  float fig = wfbm(vec2(lp.x * 0.03 + id * 7.0, lp.y * 0.16 + id * 3.0));
  float dy = lp.y - PW * (0.25 + 0.5 * id2) + 1.4 * (fig - 0.5);
  float depth = 3.0 + 9.0 * id + (lp.x - PL * 0.5) * (0.05 + 0.08 * id2) + 1.2 * wfbm(vec2(lp.x * 0.012, id * 9.0));
  float rf = 5.0 + id * 3.0;                       // rings per unit: a few millimetres apart
  float rc = sqrt(dy * dy + depth * depth) * rf;
  float ring = fract(rc + 0.15 * wvn(vec2(lp.x * 0.4, lp.y * 3.0)));
  float late = smoothstep(0.7, 0.93, ring) * (1.0 - smoothstep(0.93, 1.0, ring));
  late *= 1.0 - smoothstep(0.12, 0.35, fw * rf);  // finer than a pixel: average out
  // medullary flecks and open pores: fine dark dashes along the grain
  float por = wvn(vec2(lp.x * 2.2 + id * 13.0, lp.y * 70.0 + id * 31.0));
  float porF = 1.0 - smoothstep(0.0015, 0.006, fw);
  wPore = smoothstep(0.7, 0.97, por) * porF;
  float streak = wvn(vec2(lp.x * 0.25 + id * 5.0, lp.y * 14.0)) * (1.0 - smoothstep(0.01, 0.04, fw));
  // the joints between boards
  float d = min(min(lp.y, PW - lp.y), min(lp.x, PL - lp.x));
  wSeam = (1.0 - smoothstep(0.012, 0.06 + fw, d));
  vec3 early = vec3(0.45, 0.305, 0.2), lateC = vec3(0.29, 0.185, 0.11);
  float band = wfbm(vec2(lp.x * 0.05, rc * 0.18 + id * 4.0));       // broad light and dark bands of growth
  vec3 col = mix(early, lateC, clamp(late * 0.42 + (band - 0.5) * 0.7 + (fig - 0.5) * 0.25 + 0.12, 0.0, 1.0));
  col *= 0.86 + 0.24 * id + 0.08 * (streak - 0.5);
  col = mix(col, col * vec3(1.04, 0.97, 0.9), id2);           // boards differ a little in tone
  col *= 1.0 - 0.18 * wPore;
  col *= 1.0 - 0.6 * wSeam;
  diffuseColor.rgb = pow(col, vec3(2.2));
  wH = -0.02 * wSeam - 0.0004 * wPore + 0.0012 * late;
}
`).replace('#include <roughnessmap_fragment>', `
float roughnessFactor = roughness * (0.9 + 0.25 * wPore + 0.5 * wSeam);
`).replace('#include <normal_fragment_maps>', `
#include <normal_fragment_maps>
{
  vec3 sp = -vViewPosition; vec3 dpdx = dFdx(sp), dpdy = dFdy(sp);
  float dHdx = dFdx(wH), dHdy = dFdy(wH);
  vec3 R1 = cross(dpdy, normal), R2 = cross(normal, dpdx); float det = dot(dpdx, R1);
  if (abs(det) > 1e-14) normal = normalize(normal - (dHdx * R1 + dHdy * R2) / det);
}
`);
  };
  m.customProgramCacheKey = () => 'oak-v3';
  return m;
}
const table = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), tableMaterial());
table.rotation.x = -Math.PI / 2; table.position.y = -0.062; table.receiveShadow = true;
scene.add(table);

// out-of-focus fairy lights far behind the table: they become bokeh discs in the tilt-shift blur
const bokeh = new THREE.Group();
{
  const geo = new THREE.SphereGeometry(0.22, 10, 8);
  for (let i = 0; i < 46; i++) {
    const a = -Math.PI * 0.95 + (i / 46) * Math.PI * 0.9 + Math.sin(i * 12.9) * 0.05;
    const rr = 70 + (i * 37 % 30);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 5 === 0 ? '#ffd9a0' : '#ffb867').multiplyScalar(6 + (i % 4) * 2), fog: false }));
    m.position.set(Math.cos(a) * rr, 3 + ((i * 53) % 17), Math.sin(a) * rr - 8);
    bokeh.add(m);
  }
  scene.add(bokeh);
}

// ---------- the world ----------
U.uFiber.value = makeFiberTexture();
const world = new World(scene);
const village = await buildVillage(world, { renderer });
const bp = new Blueprint();
world.bake(bp);
const sheet = makeSheet(village.groundTex);
scene.add(sheet);
const roofs = Object.values(village.houses).map(H => ({ x: H.spec.x, z: H.spec.z, rot: H.spec.rot || 0, ...H.dims }));
const snow = makeSnow(scene, { count: FMT === '9x16' ? 420 : 520, t0: 18.4, roofs });
const score = scoreEvents(world, village);
const sound = MUTED ? null : new Sound(score);

// ---------- post ----------
// the recorded film gathers its bokeh with denser samples (offline, time is no object)
const post = new Post(renderer, scene, camera, { quality: REEL ? 2 : 1 });
const director = new Director(camera, post, { fmt: FMT, world, village });
// the film's walk: its footsteps go into the score (film only)
score.push(...director.filmSteps()); score.sort((a, b) => a.t - b.t);

// ---------- mood: day → golden dusk → night ----------
const MOODS = {
  //        key colour   key I  elev  azim  hemi sky   hemi gnd   hemi I env  bg        fog      exposure glow tint
  day:   ['#ffe6c4', 2.5, 50, -40, '#d9e0f0', '#9c8670', 0.55, 0.2, '#3c3331', 0.92, 0.0],
  dusk:  ['#ffc68c', 2.35, 27, -48, '#c4bfd6', '#8c6a50', 0.56, 0.17, '#3a2a24', 0.97, 1.0],
  night: ['#9fb3e8', 0.5, 40, 30, '#3a4a80', '#2a2231', 0.32, 0.05, '#12172a', 1.05, 1.35],
};
const mood = { day: 1, dusk: 0, night: 0 };
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
function mixMood(i, isColor) {
  const w = [mood.day, mood.dusk, mood.night], s = w[0] + w[1] + w[2];
  const vals = [MOODS.day[i], MOODS.dusk[i], MOODS.night[i]];
  if (isColor) { _c1.set(vals[0]).multiplyScalar(w[0] / s); _c2.set(vals[1]).multiplyScalar(w[1] / s); _c3.set(vals[2]).multiplyScalar(w[2] / s); return _c1.add(_c2).add(_c3); }
  return (vals[0] * w[0] + vals[1] * w[1] + vals[2] * w[2]) / s;
}
function applyMood() {
  key.color.copy(mixMood(0, true)); key.intensity = mixMood(1);
  const el = mixMood(2) * Math.PI / 180, az = mixMood(3) * Math.PI / 180;
  key.position.set(Math.sin(az) * Math.cos(el) * 40, Math.sin(el) * 40, Math.cos(az) * Math.cos(el) * 40);
  key.target.position.set(0, 0, 0);
  hemi.color.copy(mixMood(4, true)); hemi.groundColor.copy(mixMood(5, true)); hemi.intensity = mixMood(6);
  scene.environmentIntensity = mixMood(7);
  scene.background.copy(mixMood(8, true)); scene.fog.color.copy(scene.background);
  post.grade.uniforms.uExposure.value = mixMood(9);
  U.uGlow.value = mixMood(10) * clock.glowOn;
  rim.intensity = mood.night * 0.6;
  // lamps and windows breathe a little, like candle-lit paper
  world.lamps.forEach((L, i) => {
    const fl = 1 + 0.05 * Math.sin(clock.A * 7.3 + i * 2.1) * Math.sin(clock.A * 2.9 + i) + 0.03 * Math.sin(clock.A * 13.7 + i * 5.3);
    L.light.intensity = Math.max(U.uGlow.value, L.min || 0) * L.power * smooth(L.glowT, L.glowT + 0.5, clock.T) * fl * (L.boost ?? 1) * (L.mod ? L.mod(clock.A) : 1);
  });
  for (const m of bokeh.children) m.visible = true;
}

// ---------- the master clock ----------
// T: build time (the intro timeline; a rewind runs it backwards), A: ambient time (never jumps: it sets
// the phase of every flicker, sway and idle), L: life time (walkers, skaters and birds along their paths;
// it equals T during the build and keeps running once the village is finished)
const clock = { T: 0, A: 0, L: 0, glowOn: 1 };
export const INTRO = 28;
const tl = gsap.timeline({ paused: true });
tl.to(clock, { T: INTRO, duration: INTRO, ease: 'none' }, 0);
// the village wakes up: day → golden dusk with lights
tl.to(mood, { day: 0.0, dusk: 1, duration: 3.2, ease: 'sine.inOut' }, 18.0);

function frame(T, A, L = A) {
  clock.A = A; clock.L = L;
  U.uT.value = T; U.uTime.value = A;
  sheet.userData.animate(T);
  world.updateLift(T);
  if (world.build.mode === 'forward') world.build.forward(T);
  for (const f of world.ambient) f(A, T, L);
  applyMood();
  director.update(T, A, world.F ?? -1);
  snow.update(A, clock.snowVis ?? smooth(18.3, 19.0, T), camera.position);
}

function resize() {
  const w = REEL ? window.__reelSize[0] : innerWidth, h = REEL ? window.__reelSize[1] : innerHeight;
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  camera.aspect = w / h; camera.updateProjectionMatrix();
  post.setSize(Math.round(w * DPR), Math.round(h * DPR));
}

let explorer = null;
if (REEL) {
  const k4 = params.has('k4');
  window.__reelSize = FMT === '9x16' ? (k4 ? [2160, 3840] : [1080, 1920]) : (k4 ? [3840, 2160] : [1920, 1080]);
  resize();
  let fps = 30;
  window.__reel = {
    // the film runs on past the build (film time F), into Santa's workshop
    ready: true, dur: FILM_END[FMT] ?? INTRO,
    get fps() { return fps; }, get frames() { return Math.round(this.dur * fps); },
    setFps(f) { fps = f; return true; },
    render(i) { return this.at(i / fps); },
    at(t) { this.probe(t); post.render(t); return true; },
    // the world and camera at film time t, without drawing (layout and clearance checks)
    probe(t) { world.F = t; tl.seek(Math.min(t, INTRO)); frame(clock.T, t); return true; },
    // the soundtrack, rendered offline (never played) and handed to the recorder as a WAV
    async audio(from, to) {
      const blob = await renderScore(score, from, to, 48000, { air: t => director.filmAir(t) });
      await fetch('/save?name=soundtrack.wav', { method: 'POST', body: blob });
      return true;
    },
  };
} else {
  resize();
  addEventListener('resize', resize);
  const t0 = clamp(parseFloat(params.get('t') || '0'), 0, INTRO);
  let last = performance.now();
  tl.seek(t0);
  clock.T = clock.A = clock.L = t0;
  frame(t0, t0); // the director places the camera before exploring can take it over
  explorer = new Explorer({ world, village, director, camera, canvas, clock, tl, mood, sound, snow, post });
  tl.eventCallback('onComplete', () => explorer.toExplore());
  // ?pause holds the build still at ?t (for comparing stills side by side)
  if (t0 >= INTRO) explorer.toExplore(); else if (!params.has('pause')) tl.play();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    explorer.tick(dt);
    frame(clock.T, clock.A, clock.L);
    post.render(clock.A);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  canvas.classList.add('ready');
  document.getElementById('loading').classList.add('off');
}
window.__pw = { world, clock, tl, director, post, scene, camera, renderer, mood, snow, sound, score, village, explorer,
  // debugging: hold the camera at a fixed pose (stills of close-ups)
  look(pos, target, fov = 40, ap = 10, focus = null) { const L = director.look; L.pos.set(...pos); L.target.set(...target); L.fov = fov; L.ap = ap; L.focus = focus; L.near = 0.04; director.mode = 'look'; return true; } };
