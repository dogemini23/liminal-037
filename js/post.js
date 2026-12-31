/* post.js — custom WebGL post-processing pipeline (zero external deps)
 *
 *   scene -> rtScene (HDR, optional MSAA)
 *         -> bright/downsample 1/4 -> blurH -> blurV            (tight bloom, rtBloomA)
 *         -> wide 1/8 blurH -> blurV                             (wide halo,  rtWideB)
 *         -> composite to screen:
 *              mild wide-angle barrel distortion
 *              radial chromatic aberration (grows with tension)
 *              soft 2-scale bloom
 *              ACES filmic tone map + per-zone color grade + contrast curve
 *              vignette · scanlines · animated film grain
 *              VHS tracking band + horizontal slicing glitch (tension / observer driven)
 *              optional light anti-aliasing when the scene target has no MSAA
 */
import * as THREE from '../vendor/three.module.js';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/* ---------- 1. bright extract + 4x downsample (9 taps) ---------- */
const BRIGHT_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tScene;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main() {
  vec2 o = uTexel;
  vec3 c = texture2D(tScene, vUv).rgb * 0.25;
  c += (texture2D(tScene, vUv + vec2(o.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(o.x, 0.0)).rgb
      + texture2D(tScene, vUv + vec2(0.0, o.y)).rgb + texture2D(tScene, vUv - vec2(0.0, o.y)).rgb) * 0.125;
  c += (texture2D(tScene, vUv + o).rgb + texture2D(tScene, vUv - o).rgb
      + texture2D(tScene, vUv + vec2(o.x, -o.y)).rgb + texture2D(tScene, vUv + vec2(-o.x, o.y)).rgb) * 0.0625;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(c * contrib, 1.0);
}
`;

/* ---------- 2. separable Gaussian blur (5 bilinear taps = 9-tap kernel) ---------- */
const BLUR_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tTex;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tTex, vUv).rgb * 0.2270270270;
  c += (texture2D(tTex, vUv + uDir * 1.3846153846).rgb + texture2D(tTex, vUv - uDir * 1.3846153846).rgb) * 0.3162162162;
  c += (texture2D(tTex, vUv + uDir * 3.2307692308).rgb + texture2D(tTex, vUv - uDir * 3.2307692308).rgb) * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}
`;

/* ---------- 3. final composite ---------- */
const COMPOSITE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform vec2 uRes;
uniform float uTime;
uniform float uAspect;
uniform float uExposure;
uniform float uTension;
uniform float uGlitch;
uniform float uBarrel;
uniform float uCA;
uniform float uGrain;
uniform float uVignette;
uniform float uScan;
uniform float uBloom;
uniform float uContrast;
uniform float uSat;
uniform float uHalation;
uniform float uBreath;
uniform float uSCurve;
uniform vec3 uLift;
uniform vec3 uGain;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uSplit;
uniform vec3 uSplitS;
uniform vec3 uSplitH;
uniform float uAA;
uniform float uToe;
uniform float uHiDesat;
uniform float uSoft;
uniform float uRoll;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 sceneSample(vec2 uv) {
  vec3 c = texture2D(tScene, uv).rgb;
  if (uAA > 0.5) {
    vec2 px = 1.0 / uRes;
    vec3 n = texture2D(tScene, uv + vec2(0.0, px.y)).rgb;
    vec3 s = texture2D(tScene, uv - vec2(0.0, px.y)).rgb;
    vec3 e = texture2D(tScene, uv + vec2(px.x, 0.0)).rgb;
    vec3 w = texture2D(tScene, uv - vec2(px.x, 0.0)).rgb;
    float lc = dot(c, vec3(0.299, 0.587, 0.114));
    float ln = dot(n, vec3(0.299, 0.587, 0.114));
    float ls = dot(s, vec3(0.299, 0.587, 0.114));
    float le = dot(e, vec3(0.299, 0.587, 0.114));
    float lw = dot(w, vec3(0.299, 0.587, 0.114));
    float mx = max(lc, max(max(ln, ls), max(le, lw)));
    float mn = min(lc, min(min(ln, ls), min(le, lw)));
    float edge = smoothstep(0.16, 0.45, (mx - mn) / max(mx, 1e-3));
    vec3 avg = (c + n + s + e + w) * 0.2;
    c = mix(c, avg, edge * 0.5);
  }
  return c;
}

void main() {
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  cc.x *= uAspect;
  float invMax = 1.0 / (0.25 * (uAspect * uAspect + 1.0));
  float r2n = clamp(dot(cc, cc) * invMax, 0.0, 1.35);

  /* ---- mild wide-angle camcorder barrel distortion (edges pulled inward) ---- */
  vec2 d = uv - 0.5;
  vec2 uvd = 0.5 + d * (1.0 - uBarrel * r2n);

  /* ---- VHS glitch: horizontal line slicing (tension driven) ---- */
  float gl = clamp(uGlitch, 0.0, 1.0);
  float tSlot = floor(uTime * 15.0);
  float lineY = floor(uv.y * 120.0);
  float h = hash12(vec2(lineY, tSlot));
  float sl = smoothstep(1.0 - 0.14 * gl, 1.0 - 0.03 * gl, h) * step(0.02, gl);
  uvd.x += (hash12(vec2(lineY + 7.0, tSlot)) - 0.5) * 0.10 * gl * sl;
  /* tiny constant tape jitter */
  uvd.x += (hash12(vec2(lineY, floor(uTime * 26.0))) - 0.5) * 0.00012 * (0.5 + gl * 3.0);

  /* ---- slow rolling tracking noise band ---- */
  float roll = fract(uTime * 0.055);
  float bandPos = abs(fract(uvd.y - roll * 0.35 + 0.15) - 0.5);
  float band = smoothstep(0.468, 0.496, bandPos);   /* narrow rolling stripe only */
  float bandJitter = (hash12(vec2(floor(uvd.y * uRes.y * 0.5), floor(uTime * 22.0))) - 0.5) * band * (0.0035 + 0.018 * gl);
  uvd.x += bandJitter;

  /* ---- radial chromatic aberration ---- */
  vec2 dir = normalize((uvd - 0.5) * vec2(uAspect, 1.0) + vec2(1e-5));
  float caAmt = uCA * (0.10 + 0.80 * r2n) * (1.0 + gl * 4.0) * 0.0032;
  vec3 base = sceneSample(uvd);
  vec3 col;
  col.r = texture2D(tScene, uvd + dir * caAmt).r;
  col.g = base.g;
  col.b = texture2D(tScene, uvd - dir * caAmt).b;
  float smear = clamp(gl * 0.85 + band * 0.35, 0.0, 1.0);
  if (smear > 0.01) {
    col.r = mix(col.r, texture2D(tScene, uvd + dir * caAmt * 2.4 + vec2(bandJitter * 4.0, 0.0)).r, smear);
    col.b = mix(col.b, texture2D(tScene, uvd - dir * caAmt * 2.4 - vec2(bandJitter * 4.0, 0.0)).b, smear);
  }

  /* ---- micro lens diffusion: a whisper of 35mm optical softness that melts razor-polygon edges
   * without blurring detail (kept <= 0.05 so edges stay crisp & photographic, only stair-steps soften) ---- */
  if (uSoft > 0.001) {
    vec2 sp = 0.85 / uRes;
    vec3 sA = texture2D(tScene, uvd + vec2(sp.x, sp.y)).rgb;
    vec3 sB = texture2D(tScene, uvd + vec2(-sp.x, sp.y)).rgb;
    vec3 sC = texture2D(tScene, uvd + vec2(sp.x, -sp.y)).rgb;
    vec3 sD = texture2D(tScene, uvd + vec2(-sp.x, -sp.y)).rgb;
    vec3 sAvg = (col * 1.0 + (sA + sB + sC + sD) * 0.5) / 3.0;
    col = mix(col, sAvg, uSoft);
  }

  /* ---- two-scale soft bloom ---- */
  vec3 bloom = texture2D(tBloomA, uvd).rgb * 0.56 + texture2D(tBloomB, uvd).rgb * 0.44;
  col += bloom * uBloom;

  /* ---- halation: warm red-orange bleed around blown highlights + white lens glow (Gemini ④) ---- */
  vec3 halo = texture2D(tBloomA, uvd).rgb * 0.62 + texture2D(tBloomB, uvd).rgb * 0.38;
  col += halo * (vec3(1.15, 0.48, 0.28) * uHalation + vec3(0.40, 0.36, 0.32) * uHalation * 0.55);

  /* ---- exposure + subtle auto-exposure breathing (camcorder AGC) + filmic tone map ---- */
  float breath = 1.0 + (sin(uTime * 0.45) * 0.035 + sin(uTime * 1.30) * 0.012) * uBreath;
  col *= uExposure * breath;
  col = aces(col);
  /* gentle film shoulder: highlights roll off smoothly toward paper white instead of clipping (35mm rolloff) */
  if (uRoll > 0.01) {
    vec3 rk = vec3(uRoll);
    vec3 rolled = rk + (1.0 - rk) * (1.0 - exp(-(max(col - rk, 0.0)) / (1.0 - rk)));
    col = mix(col, rolled, step(rk, col));
  }
  vec3 srgb = mix(col * 12.92, 1.055 * pow(max(col, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));

  /* ---- color grade: S-curve, contrast, saturation, lift/gain, split tone ---- */
  /* film toe: crush the lowest shadows toward a true black point before grading (photo look) */
  if (uToe > 0.0) srgb = clamp((srgb - uToe) / (1.0 - uToe), 0.0, 1.0);
  srgb = mix(srgb, smoothstep(vec3(0.0), vec3(1.0), clamp(srgb, 0.0, 1.0)), uSCurve);
  srgb = (srgb - 0.5) * uContrast + 0.5;
  float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
  /* highlight desaturation: like real film, bright areas lose chroma */
  float hiD = smoothstep(0.52, 1.0, luma) * uHiDesat;
  srgb = mix(vec3(luma), srgb, uSat * (1.0 - hiD));
  srgb = srgb * uGain + uLift * (1.0 - srgb);
  float lo = 1.0 - smoothstep(0.0, 0.48, luma);
  float hi = smoothstep(0.55, 1.0, luma);
  srgb += uShadowTint * lo + uHighTint * hi;

  /* ---- v7 split toning ("그늘은 청록, 불빛은 노랗게"): film-style teal shadows × amber highlights.
   * Multiplicative hue shift weighted by luminance, with ~72% luminance preservation so the toning
   * shifts color temperature without crushing shadows or blowing highlights. ---- */
  if (uSplit > 0.001) {
    float lS = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
    float sw = 1.0 - smoothstep(0.015, 0.44, lS);
    float hw = smoothstep(0.42, 0.94, lS);
    vec3 toned = srgb * mix(vec3(1.0), uSplitS, sw) * mix(vec3(1.0), uSplitH, hw);
    float lT = max(dot(toned, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
    toned *= mix(1.0, lS / lT, 0.72);
    srgb = mix(srgb, toned, uSplit);
  }

  /* ---- vignette ---- */
  float vig = smoothstep(0.30, 1.12, r2n);
  srgb *= 1.0 - uVignette * vig;
  /* subtle corner falloff straight from the lens (scaled with the gentle vignette so corners never close to black) */
  float vig2 = smoothstep(0.72, 1.30, r2n);
  srgb *= 1.0 - 1.25 * uVignette * vig2 * vig2;

  /* ---- scanlines (pixel-periodic: 1 line per 2 device pixels, no moiré) ---- */
  float sln = 0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159265);
  srgb *= 1.0 - uScan * sln;

  /* ---- tracking noise band: noisy bright speckle line ---- */
  float bandN = hash12(vec2(floor(uv.y * uRes.y * 0.5), floor(uTime * 30.0))) - 0.5;
  srgb += bandN * band * (0.03 + 0.22 * gl + 0.10 * uTension);

  /* ---- v7 35mm film grain ("진짜 찍은 영상"): organic, luminance-weighted, 24 fps film cadence.
   * Three decorrelated octaves (1px core + 2px clump + faint large mottle) summed into a soft
   * near-gaussian signal, so shadows get gentle tooth and highlights stay clean — no harsh digital fizz.
   * Energy peaks in low-mid tones, falls off toward deep black and bright areas. ---- */
  float gt = floor(uTime * 24.0);
  float cf = fract(gt * 0.6180339);
  float cf2 = fract(gt * 0.3819660);
  float cf3 = fract(gt * 0.2360680);
  float g1 = hash12(uv * uRes + cf * vec2(113.7, 57.3));
  float g2 = hash12(floor(uv * uRes * 0.5) + cf2 * vec2(41.3, 77.1) + 17.0);
  float g3 = hash12(floor(uv * uRes * 0.25) + cf3 * vec2(67.1, 129.3) + 5.0);
  float grain = (g1 * 0.58 + g2 * 0.27 + g3 * 0.15) - 0.5;
  float grainAmt = uGrain * (1.0 + uTension * 1.25 + gl * 1.7);
  float midW = smoothstep(0.015, 0.14, luma) * (1.0 - smoothstep(0.55, 0.96, luma) * 0.72);
  float grainW = mix(1.12, 0.34, smoothstep(0.08, 0.88, luma)) * mix(0.45, 1.0, midW);
  srgb += grain * grainAmt * grainW * 1.45;
  /* subtle chroma breakup (kept low so it reads as dye clouds, not color noise) */
  srgb += (vec3(g2, g3, g1) - 0.5) * grainAmt * grainW * 0.18;

  /* ---- subtle chroma noise in deep shadows ---- */
  srgb += (hash12(uv * uRes * 1.3 + fract(gt * 0.51) * 91.7) - 0.5) * 0.006 * (1.0 - luma);

  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

export const DEFAULT_GRADE = {
  contrast: 1.08, sat: 1.0,
  gain: [1, 1, 1], lift: [0, 0, 0],
  shadowTint: [0, 0, 0], highTint: [0, 0, 0],
  barrel: 0.022, ca: 0.5, grain: 0.045, vignette: 0.42, scan: 0.045,
  bloom: 0.7, threshold: 0.9, knee: 0.45,
  halation: 0.35, breath: 1.0, sCurve: 0.16,
  toe: 0.0, hiDesat: 0.0,
  soft: 0.035, roll: 0.86,
  split: 0.0, splitS: [1, 1, 1], splitH: [1, 1, 1],
};

export class PostFX {
  constructor(renderer, { lowPower = false } = {}) {
    this.renderer = renderer;
    this.lowPower = lowPower;
    const gl = renderer.getContext();
    let rname = '';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      rname = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    } catch (_) { rname = ''; }
    this.rendererName = rname;
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(rname);
    this.isWebGL2 = renderer.capabilities.isWebGL2 !== false;
    this.hdr = this.isWebGL2;
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;

    const base = {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, type, generateMipmaps: false,
    };
    const msaa = (this.isWebGL2 && !this.software && !lowPower) ? 4 : 0;
    this.msaa = msaa;
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { ...base, depthBuffer: true, stencilBuffer: false, samples: msaa });
    this.rtBloomA = new THREE.WebGLRenderTarget(4, 4, { ...base, depthBuffer: false, stencilBuffer: false });
    this.rtBloomB = new THREE.WebGLRenderTarget(4, 4, { ...base, depthBuffer: false, stencilBuffer: false });
    this.rtWideA = new THREE.WebGLRenderTarget(4, 4, { ...base, depthBuffer: false, stencilBuffer: false });
    this.rtWideB = new THREE.WebGLRenderTarget(4, 4, { ...base, depthBuffer: false, stencilBuffer: false });

    this.fsScene = new THREE.Scene();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    quad.frustumCulled = false;
    this.quad = quad;
    this.fsScene.add(quad);

    this.matBright = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uThreshold: { value: 0.9 }, uKnee: { value: 0.45 },
      },
      vertexShader: FS_VERT, fragmentShader: BRIGHT_FRAG,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.matBlur = new THREE.ShaderMaterial({
      uniforms: { tTex: { value: null }, uDir: { value: new THREE.Vector2() } },
      vertexShader: FS_VERT, fragmentShader: BLUR_FRAG,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.matComposite = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, tBloomA: { value: null }, tBloomB: { value: null },
        uRes: { value: new THREE.Vector2(1280, 720) }, uTime: { value: 0 }, uAspect: { value: 16 / 9 },
        uExposure: { value: 1.0 }, uTension: { value: 0 }, uGlitch: { value: 0 },
        uBarrel: { value: 0.022 }, uCA: { value: 0.5 }, uGrain: { value: 0.045 },
        uVignette: { value: 0.42 }, uScan: { value: 0.045 }, uBloom: { value: 0.7 },
        uContrast: { value: 1.08 }, uSat: { value: 1.0 },
        uHalation: { value: 0.35 }, uBreath: { value: 1.0 }, uSCurve: { value: 0.16 },
        uLift: { value: new THREE.Vector3(0, 0, 0) }, uGain: { value: new THREE.Vector3(1, 1, 1) },
        uShadowTint: { value: new THREE.Vector3(0, 0, 0) }, uHighTint: { value: new THREE.Vector3(0, 0, 0) },
        uSplit: { value: 0.0 }, uSplitS: { value: new THREE.Vector3(1, 1, 1) }, uSplitH: { value: new THREE.Vector3(1, 1, 1) },
        uAA: { value: msaa > 0 ? 0 : 1 },
        uToe: { value: 0.0 }, uHiDesat: { value: 0.0 },
        uSoft: { value: 0.035 }, uRoll: { value: 0.86 },
      },
      vertexShader: FS_VERT, fragmentShader: COMPOSITE_FRAG,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.w = 4; this.h = 4;
  }

  setSize(cssW, cssH, dpr) {
    const W = Math.max(4, Math.floor(cssW * dpr));
    const H = Math.max(4, Math.floor(cssH * dpr));
    this.w = W; this.h = H;
    this.rtScene.setSize(W, H);
    const qw = Math.max(2, Math.floor(W / 4)), qh = Math.max(2, Math.floor(H / 4));
    const ew = Math.max(2, Math.floor(W / 8)), eh = Math.max(2, Math.floor(H / 8));
    this.rtBloomA.setSize(qw, qh); this.rtBloomB.setSize(qw, qh);
    this.rtWideA.setSize(ew, eh); this.rtWideB.setSize(ew, eh);
    this.qw = qw; this.qh = qh; this.ew = ew; this.eh = eh;
    this.matBright.uniforms.uTexel.value.set(1 / W, 1 / H);
    this.matComposite.uniforms.uRes.value.set(W, H);
    this.matComposite.uniforms.uAspect.value = W / H;
  }

  _pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.fsCam);
  }

  render(scene, camera, params = {}) {
    const r = this.renderer;
    const grade = params.grade || DEFAULT_GRADE;
    const W = this.w, H = this.h;

    /* 1. scene -> HDR target (tone mapping is skipped automatically for render targets) */
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);

    /* 2. bright pass + downsample to 1/4 */
    const b = this.matBright.uniforms;
    b.tScene.value = this.rtScene.texture;
    b.uThreshold.value = grade.threshold ?? 0.9;
    b.uKnee.value = grade.knee ?? 0.45;
    this._pass(this.matBright, this.rtBloomA);

    /* 3. tight blur: H (1/4) -> B, V (1/4) -> A */
    const bl = this.matBlur.uniforms;
    const qx = 1 / this.qw, qy = 1 / this.qh;
    const ex = 1 / this.ew, ey = 1 / this.eh;
    bl.tTex.value = this.rtBloomA.texture; bl.uDir.value.set(qx, 0);
    this._pass(this.matBlur, this.rtBloomB);
    bl.tTex.value = this.rtBloomB.texture; bl.uDir.value.set(0, qy);
    this._pass(this.matBlur, this.rtBloomA);

    /* 4. wide halo: H (quarter -> eighth), V (eighth) */
    bl.tTex.value = this.rtBloomA.texture; bl.uDir.value.set(qx, 0);
    this._pass(this.matBlur, this.rtWideA);
    bl.tTex.value = this.rtWideA.texture; bl.uDir.value.set(0, ey * 0.55);
    this._pass(this.matBlur, this.rtWideB);

    /* 5. composite to screen */
    const u = this.matComposite.uniforms;
    u.tScene.value = this.rtScene.texture;
    u.tBloomA.value = this.rtBloomA.texture;
    u.tBloomB.value = this.rtWideB.texture;
    u.uTime.value = params.time ?? 0;
    u.uExposure.value = params.exposure ?? 1.0;
    u.uTension.value = params.tension ?? 0;
    u.uGlitch.value = params.glitch ?? 0;
    u.uBarrel.value = grade.barrel ?? 0.022;
    u.uCA.value = grade.ca ?? 0.5;
    u.uGrain.value = grade.grain ?? 0.045;
    u.uVignette.value = grade.vignette ?? 0.42;
    u.uScan.value = grade.scan ?? 0.045;
    u.uBloom.value = grade.bloom ?? 0.7;
    u.uContrast.value = grade.contrast ?? 1.08;
    u.uSat.value = grade.sat ?? 1.0;
    u.uHalation.value = grade.halation ?? 0.35;
    u.uBreath.value = grade.breath ?? 1.0;
    u.uSCurve.value = grade.sCurve ?? 0.16;
    const g = grade.gain || [1, 1, 1], l = grade.lift || [0, 0, 0];
    const st = grade.shadowTint || [0, 0, 0], ht = grade.highTint || [0, 0, 0];
    u.uGain.value.set(g[0], g[1], g[2]);
    u.uLift.value.set(l[0], l[1], l[2]);
    u.uShadowTint.value.set(st[0], st[1], st[2]);
    u.uHighTint.value.set(ht[0], ht[1], ht[2]);
    const ss = grade.splitS || [1, 1, 1], sh = grade.splitH || [1, 1, 1];
    u.uSplit.value = grade.split ?? 0.0;
    u.uSplitS.value.set(ss[0], ss[1], ss[2]);
    u.uSplitH.value.set(sh[0], sh[1], sh[2]);
    u.uToe.value = grade.toe ?? 0.0;
    u.uHiDesat.value = grade.hiDesat ?? 0.0;
    u.uSoft.value = grade.soft ?? 0.035;
    u.uRoll.value = grade.roll ?? 0.86;
    this._pass(this.matComposite, null);
    // keep the renderer's last size-independent state predictable
    r.setRenderTarget(null);
  }
}
