// Render pipeline for a "photographed miniature":
//   scene (HDR, MSAA, depth) → ground-truth AO → tilt-shift depth of field (bokeh gather) → bloom → grade.
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const DOF_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uPx; uniform float uNear, uFar, uFocus, uAperture, uMaxR, uRadScale;
varying vec2 vUv;
float viewDist(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}
float coc(float z) { return min(uMaxR, uAperture * abs(z - uFocus) / max(z, 0.001)); }
void main() {
  vec3 c0 = texture2D(tColor, vUv).rgb;
  float z0 = viewDist(texture2D(tDepth, vUv).r);
  float r0 = coc(z0);
  vec3 col = c0; float tot = 1.0;
  float rad = uRadScale;
  // each pixel turns the sample spiral by its own angle (interleaved gradient noise), so thin bright
  // edges in the blur become fine grain instead of regular stripes
  float rot = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < 400; i++) {
    if (rad >= uMaxR) break;
    float ang = float(i) * 2.39996323 + rot;
    vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uPx * rad;
    vec3 sc = texture2D(tColor, tc).rgb;
    float sz = viewDist(texture2D(tDepth, tc).r);
    float sr = coc(sz);
    if (sz > z0) sr = clamp(sr, 0.0, r0 * 2.0);
    float m = smoothstep(rad - 0.5, rad + 0.5, sr);
    col += mix(col / tot, sc, m);
    tot += 1.0;
    rad += uRadScale / rad;
  }
  gl_FragColor = vec4(col / tot, 1.0);
}`;

const GRADE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tColor; uniform float uExposure, uTime, uVignette, uGrain, uSat, uContrast;
uniform vec3 uTint, uLift; uniform vec2 uRes;
varying vec2 vUv;
vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = texture2D(tColor, vUv).rgb * uExposure * uTint;
  c = aces(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c += uLift * (1.0 - c);   // warm lift in the shadows, like a print
  c = clamp(c, 0.0, 1.0);
  vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
  c *= 1.0 - uVignette * smoothstep(0.25, 1.05, length(q));
  c = toSRGB(c);
  c += (h(vUv * uRes + fract(uTime * 7.13) * 91.0) - 0.5) * uGrain;
  gl_FragColor = vec4(c, 1.0);
}`;

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Post {
  constructor(renderer, scene, camera, { quality = 1 } = {}) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.quality = quality;
    const hf = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace };
    this.rtMain = new THREE.WebGLRenderTarget(4, 4, { ...hf, samples: 4 });
    this.rtMain.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.rtAO = new THREE.WebGLRenderTarget(4, 4, hf);
    this.rtDof = new THREE.WebGLRenderTarget(4, 4, hf);
    this.gtao = new GTAOPass(scene, camera, 4, 4);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.blendIntensity = 1.0;
    this.gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    this.dof = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: DOF_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 400 },
        uFocus: { value: 20 }, uAperture: { value: 0 }, uMaxR: { value: 16 }, uRadScale: { value: 1.6 } },
    });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.62, 2.4);
    this.grade = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: GRADE_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, uExposure: { value: 1.0 }, uTime: { value: 0 }, uVignette: { value: 0.32 }, uGrain: { value: 0.018 },
        uSat: { value: 0.96 }, uContrast: { value: 1.04 }, uTint: { value: new THREE.Vector3(1.02, 1.0, 0.97) }, uLift: { value: new THREE.Vector3(0.018, 0.012, 0.03) }, uRes: { value: new THREE.Vector2() } },
    });
    this.quad = new FullScreenQuad(null);
    // depth of field controls (set every frame by the camera director)
    this.focus = 20; this.aperture = 0; this.maxBlur = 14; this.aoOn = true; this.bloomOn = true;
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    for (const rt of [this.rtMain, this.rtAO, this.rtDof]) rt.setSize(w, h);
    this.gtao.setSize(w, h);
    this.bloom.setSize(w, h);
    this.dof.uniforms.uPx.value.set(1 / w, 1 / h);
    this.grade.uniforms.uRes.value.set(w, h);
  }
  render(time = 0) {
    const r = this.r, cam = this.camera;
    r.setRenderTarget(this.rtMain);
    r.clear();
    r.render(this.scene, cam);
    let src = this.rtMain;
    if (this.aoOn) { this.gtao.render(r, this.rtAO, this.rtMain); src = this.rtAO; }
    // depth of field: blur radius scales with the output height so 1080p and 4K look the same
    const k = this.h / 1080;
    const u = this.dof.uniforms;
    u.tColor.value = src.texture; u.tDepth.value = this.rtMain.depthTexture;
    u.uNear.value = cam.near; u.uFar.value = cam.far;
    u.uFocus.value = this.focus; u.uAperture.value = this.aperture * k; u.uMaxR.value = Math.max(1, this.maxBlur * k);
    u.uRadScale.value = Math.max(1.1, 1.45 * Math.sqrt(k)) / this.quality;
    this.quad.material = this.dof;
    r.setRenderTarget(this.rtDof); this.quad.render(r);
    if (this.bloomOn) this.bloom.render(r, null, this.rtDof, 0, false);
    this.grade.uniforms.tColor.value = this.rtDof.texture;
    this.grade.uniforms.uTime.value = time;
    this.quad.material = this.grade;
    r.setRenderTarget(null); this.quad.render(r);
  }
}
