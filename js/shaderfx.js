/* shaderfx.js — world-space "macro breakup" + contact AO / bounced-light shader patch.
 *
 * Injected through MeshStandardMaterial.onBeforeCompile (no extra draw calls):
 *   • low-frequency world-space fbm modulates albedo tint, brightness and roughness so long
 *     corridors never show a repeating photo tile (macro albedo / roughness variation)
 *   • damp / grime patches (darker + glossier) driven by a slower fbm layer
 *   • physically motivated contact AO: wall↔floor, wall↔ceiling, wall↔wall maze corners
 *     (analytic signed distance to the construction grid), pool perimeter wall base
 *   • subtle bounced-light tint (warm carpet bounce in Level 0, cool water bounce in Level 37)
 *
 * Multiple FX can be stacked on one material (e.g. pool caustics + macro FX) — every patch
 * inserts after a unique hook marker and composes customProgramCacheKey safely.
 */
import * as THREE from '../vendor/three.module.js';

const f = (n) => Number(n).toFixed(4);
const v3 = (c) => `vec3(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;

const MACRO_HEAD = /* glsl */`
varying vec3 vMWPos;
varying vec3 vMWNorm;
vec2 mwPlaneCoords(vec3 p, vec3 n) {
  vec3 an = abs(n);
  if (an.y > 0.5) return p.xz;
  if (an.x > 0.5) return p.zy;
  return p.xy;
}
float mwHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.56); return fract(p.x * p.y); }
float mwNoise(vec2 p) {
  vec2 i = floor(p), fr = fract(p);
  fr = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(mwHash(i), mwHash(i + vec2(1.0, 0.0)), fr.x),
             mix(mwHash(i + vec2(0.0, 1.0)), mwHash(i + vec2(1.0, 1.0)), fr.x), fr.y);
}
float mwFbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * mwNoise(p); p = p * 2.03 + vec2(11.7, 5.3); a *= 0.5; }
  return s;
}
float mwAxisDist(float v, float cell, float off) {
  float q = (v + off) / cell;
  return abs(fract(q + 0.5) - 0.5) * cell;
}
`;

export function addMacroFX(mat, opts = {}) {
  const o = Object.assign({
    tag: 'mw',
    origin: [0, 0],           // zone group world origin (x,z) — local coords used for grid & noise
    height: 0,                // ceiling height for vertical contact AO (0 = off)
    aoFloor: 0.0, aoFloorSpan: 0.8,
    aoCeil: 0.0, aoCeilSpan: 0.5,
    cornerCell: 0, cornerOff: 0, cornerSpan: 0.95, cornerStrength: 0.0, cornerFloorK: 0.55,
    poolEdge: null,           // { x: 13, z: 24, span: 1.2, strength: 0.4 }
    freq: 0.33, macro: 0.85,
    tintA: [0.95, 0.96, 0.93], tintB: [1.05, 1.0, 0.92],
    damp: 0.5, dampFreq: 0.19,
    roughVar: 0.22,
    bounceColor: [1.0, 0.85, 0.55], bounce: 0.0, bounceSpan: 1.4,
    custom: '',               // extra GLSL evaluated inside the macro block (lp, mwN, mwM1, mwM2 available)
  }, opts);

  const ox = o.origin[0], oz = o.origin[1];

  const body = /* glsl */`
  {
    vec3 mwN = normalize(vMWNorm);
    vec3 mp = vMWPos - vec3(${f(ox)}, 0.0, ${f(oz)});
    vec2 mwC = mwPlaneCoords(mp, mwN);
    float mwM1 = mwFbm(mwC * ${f(o.freq)} + vec2(3.1, 7.7));
    float mwM2 = mwFbm(mwC * ${f(o.freq * 2.6)} + vec2(17.3, 5.9));
    float mwDamp = smoothstep(0.52, 0.80, mwFbm(mwC * ${f(o.dampFreq)} + vec2(41.0, 13.0)));
    /* — macro albedo tint + luminance variation (breaks up photo tile repetition) — */
    vec3 mwTint = mix(${v3(o.tintA)}, ${v3(o.tintB)}, smoothstep(0.28, 0.72, mwM1));
    float mwMacroK = mix(1.0, mix(0.82, 1.16, mwM2), ${f(o.macro)});
    diffuseColor.rgb *= mix(vec3(1.0), mwTint, ${f(o.macro * 0.85)}) * mwMacroK;
    /* — damp / grime patches: darker and glossier — */
    diffuseColor.rgb *= (1.0 - ${f(o.damp * 0.30)} * mwDamp);
    roughnessFactor *= mix(1.0, mix(1.0 - ${f(o.damp * 0.45)}, 1.06, mwM1), 0.85);
    roughnessFactor *= mix(${f(1 - o.roughVar)}, ${f(1 + o.roughVar)}, mwM2);
    /* — contact ambient occlusion — */
    float mwAO = 1.0;
    ${o.height > 0 ? `float mwVert = 1.0 - abs(mwN.y);
    if (mwVert > 0.4) {
      float yb = mp.y;
      mwAO *= mix(1.0, smoothstep(0.0, ${f(o.aoFloorSpan)}, yb), ${f(o.aoFloor)});
      mwAO *= mix(1.0, smoothstep(0.0, ${f(o.aoCeilSpan)}, ${f(o.height)} - yb), ${f(o.aoCeil)});
    }` : ''}
    ${o.cornerCell > 0 ? `{
      float cdx = mwAxisDist(mp.x, ${f(o.cornerCell)}, ${f(o.cornerOff)});
      float cdz = mwAxisDist(mp.z, ${f(o.cornerCell)}, ${f(o.cornerOff)});
      float cd = abs(mwN.x) > 0.5 ? cdz : (abs(mwN.z) > 0.5 ? cdx : min(cdx, cdz));
      float cornerAO = mix(1.0, smoothstep(0.0, ${f(o.cornerSpan)}, cd), ${f(o.cornerStrength)});
      float k = abs(mwN.y) > 0.5 ? ${f(o.cornerFloorK)} : 1.0;
      mwAO *= mix(1.0, cornerAO, k);
    }` : ''}
    ${o.poolEdge ? `{
      float ed = min(${f(o.poolEdge.x)} - abs(mp.x), ${f(o.poolEdge.z)} - abs(mp.z));
      float edgeAO = smoothstep(0.0, ${f(o.poolEdge.span)}, ed);
      float kf = abs(mwN.y) > 0.5 ? 1.0 : (vMWPos.y < 2.2 ? 0.0 : 0.0);
      mwAO *= mix(1.0, mix(0.55, 1.0, edgeAO), ${f(o.poolEdge.strength)} * kf);
    }` : ''}
    diffuseColor.rgb *= mwAO;
    roughnessFactor = clamp(roughnessFactor, 0.045, 1.0);
    ${o.custom}
  }
  `;

  const emis = (o.bounce > 0 && o.height > 0) ? /* glsl */`
  {
    vec3 mwN2 = normalize(vMWNorm);
    vec3 mp2 = vMWPos - vec3(${f(ox)}, 0.0, ${f(oz)});
    float nearFloor = (1.0 - smoothstep(0.0, ${f(o.bounceSpan)}, mp2.y)) * (1.0 - abs(mwN2.y));
    float br = 0.55 + 0.45 * mwFbm(mp2.xz * 0.55 + vec2(9.0, 2.0));
    totalEmissiveRadiance += ${v3(o.bounceColor)} * nearFloor * ${f(o.bounce)} * br;
  }
  ` : '';

  const prev = mat.onBeforeCompile;
  const prevKeyFn = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) prev.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMWPos;\nvarying vec3 vMWNorm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvMWNorm = normalize(mat3(modelMatrix) * objectNormal);');
    let fs = shader.fragmentShader.replace('#include <common>', `#include <common>\n${MACRO_HEAD}`);
    if (!fs.includes('/*LMK_ROUGH*/')) {
      fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n/*LMK_ROUGH*/');
    }
    if (emis && !fs.includes('/*LMK_EMIS*/')) {
      fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n/*LMK_EMIS*/');
    }
    // insert body right after the hook marker (marker-first so stacked FX keep their own chunk)
    if (fs.includes('/*LMK_ROUGH*/')) fs = fs.replace('/*LMK_ROUGH*/', '/*LMK_ROUGH*/\n' + body);
    if (emis && fs.includes('/*LMK_EMIS*/')) fs = fs.replace('/*LMK_EMIS*/', '/*LMK_EMIS*/\n' + emis);
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => `${prevKeyFn ? prevKeyFn() : ''}|${o.tag}`;
  mat.needsUpdate = true;
  return mat;
}

export { THREE };
