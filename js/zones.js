/* zones.js — builds the three connected liminal zones.
 * Surfaces: seamless AI-photograph PBR sets (albedo + tangent normal + roughness) loaded locally,
 * upgraded with world-space macro breakup + contact AO shader patches and real 3D architectural
 * detail geometry (baseboards, crown moulding, ceiling T-bar grid, recessed troffers, outlets,
 * vents, conduits, skylight shafts, plinth/capital masonry, pool ladders, overflow grates). */
import * as THREE from '../vendor/three.module.js';
import { addMacroFX } from './shaderfx.js';
import {
  TAU,
  mulberry32,
  createWallpaperSet, createCarpetSet, createCeilingSet,
  createPoolWallSet, createPoolFloorSet, createPoolCeilingSet, createPoolColumnSet,
  createCausticTexture, createGrassSet, createCloudTexture, createIrisTexture, createClockTexture,
  createDoorTexture, createExitSignTexture, createTvStatic, createTapeTexture,
  createGodrayTexture, createGlowTexture, createSilhouetteTexture, createWindowTexture,
  createSkyHoleTexture, createSkyGradientTexture, createPosterTexture, createSunPatchTexture,
  createMarbleSet, createFlowerTexture, createShadowTexture, createWetBandTexture,
  createLampGlowTexture, createFoamTexture, createFoamRingTexture,
  createOutletPlateTexture, createSwitchPlateTexture, createVentGrilleTexture,
  createGrateTexture, createRoundVentTexture, createLensDiffuserTexture,
  createCardboardTexture, createGrimeStreakTexture, createSoilTexture,
  createCrackDecalTexture, createPeelPaintDecalTexture, createWaterStainDecalTexture,
  createPaperDebrisTexture, createTileShardTexture, createDustDecalTexture,
  createDoorwayGlowTexture, createRoomPlateTexture, createMistTexture,
} from './textures.js';

export const EYE = 1.62;

/* ---------------------------------------------------------------- helpers */
function composeM(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  m.compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  return m;
}

function addInstanced(group, geo, mat, mats, { cast = false, receive = true, renderOrder = null } = {}) {
  if (!mats || !mats.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, mats.length);
  for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast; im.receiveShadow = receive;
  im.frustumCulled = false;
  if (renderOrder != null) im.renderOrder = renderOrder;
  group.add(im);
  return im;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
/* chamfered/rounded box (extruded rounded rectangle) so 3D trims & columns catch a soft bevel highlight
 * on every edge instead of reading as razor-sharp CG boxes. Centred on origin; dims exactly w×h×d. */
function roundedBoxGeo(w, h, d, r = 0.04, seg = 2) {
  const cr = Math.min(r, w * 0.42, h * 0.42, d * 0.42);
  const sx = w - 2 * cr, sy = h - 2 * cr;
  const hx = sx / 2 - cr, hy = sy / 2 - cr;
  const sh = new THREE.Shape();
  sh.moveTo(-hx, -sy / 2);
  sh.lineTo(hx, -sy / 2);
  sh.absarc(hx, -hy, cr, -Math.PI / 2, 0, false);
  sh.lineTo(sx / 2, hy);
  sh.absarc(hx, hy, cr, 0, Math.PI / 2, false);
  sh.lineTo(-hx, sy / 2);
  sh.absarc(-hx, hy, cr, Math.PI / 2, Math.PI, false);
  sh.lineTo(-sx / 2, -hy);
  sh.absarc(-hx, -hy, cr, Math.PI, Math.PI * 1.5, false);
  const depth = d - 2 * cr;
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSegments: seg, steps: 1, bevelSize: cr, bevelThickness: cr, curveSegments: seg + 2 });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}
/* unit chamfered box for instanced trims whose scale stays in the ~0.1..1.6 m range */
const UNIT_BEVEL = roundedBoxGeo(1, 1, 1, 0.035, 2);
function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}

function hdr(r, g, b) { return new THREE.Color().setRGB(r, g, b); }

/* ---------------------------------------------------------------- procedural HDR environments (IBL)
 * Gemini Pro recommendation: build each zone's environment with PMREMGenerator.fromScene (HalfFloat
 * HDR target, so emissive values > 1.0 survive) instead of fromEquirectangular (8-bit canvas clamps
 * at 1.0 and kills fluorescent / skylight speculars). sigma 0.04 gives soft reflections. */
function buildEnvMap(renderer, zone) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  if (zone === 0) {
    /* Level 0 — dim warm room with HDR fluorescent troffer strips */
    envScene.add(new THREE.Mesh(new THREE.BoxGeometry(20, 6, 20), new THREE.MeshBasicMaterial({ color: hdr(0.10, 0.09, 0.05), side: THREE.BackSide })));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: hdr(0.24, 0.19, 0.08) }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.95; envScene.add(floor);
    const lampMat = new THREE.MeshBasicMaterial({ color: hdr(1.0, 0.94, 0.72).multiplyScalar(3.2), toneMapped: false });
    for (let x = -6; x <= 6; x += 6) for (let z = -6; z <= 6; z += 6) {
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), lampMat);
      lamp.position.set(x, 2.95, z); lamp.rotation.x = Math.PI / 2; envScene.add(lamp);
    }
    const wallMat = new THREE.MeshBasicMaterial({ color: hdr(0.22, 0.18, 0.07), side: THREE.DoubleSide });
    for (const [x, z, ry] of [[-9.9, 0, Math.PI / 2], [9.9, 0, -Math.PI / 2], [0, -9.9, 0], [0, 9.9, Math.PI]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(15, 4.8), wallMat); p.position.set(x, 0.2, z); p.rotation.y = ry; envScene.add(p);
    }
  } else if (zone === 1) {
    /* Level 37 — deep teal tiled hall, overcast-white skylight above, pale frosted side windows (v5: muted, no neon cyan) */
    envScene.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: hdr(0.035, 0.075, 0.08), side: THREE.BackSide })));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: hdr(0.04, 0.13, 0.14) }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -5.9; envScene.add(floor);
    const skyMat = new THREE.MeshBasicMaterial({ color: hdr(0.92, 0.94, 0.92).multiplyScalar(2.2), toneMapped: false });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), skyMat);
    sky.position.set(0, 5.95, 0); sky.rotation.x = Math.PI / 2; envScene.add(sky);
    const winMat = new THREE.MeshBasicMaterial({ color: hdr(0.86, 0.90, 0.88).multiplyScalar(1.0), toneMapped: false });
    for (const sx of [-1, 1]) for (const z of [-5, 5]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), winMat);
      w.position.set(sx * 9.9, 1.0, z); w.rotation.y = -sx * Math.PI / 2; envScene.add(w);
    }
  } else {
    /* Dream Finale — soft overcast dusk sky dome (pale blue-grey zenith, warm peach horizon, no neon purple) */
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 horizon = vec3(1.05, 0.86, 0.78) * 0.62;
          vec3 zenith = vec3(0.56, 0.65, 0.82) * 0.55;
          vec3 ground = vec3(0.30, 0.31, 0.20) * 0.40;
          vec3 sunDir = normalize(vec3(0.6, 0.18, -0.7));
          float sun = pow(max(dot(vDir, sunDir), 0.0), 60.0) * 1.2;
          vec3 c = mix(horizon, zenith, pow(max(h, 0.0), 0.6));
          c = mix(ground, c, smoothstep(-0.05, 0.08, vDir.y));
          gl_FragColor = vec4(c + vec3(1.0, 0.9, 0.78) * sun, 1.0);
        }`,
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), skyMat));
  }
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  envScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return rt.texture;
}

export function circleHits(colliders, x, z, r) {
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const cx = Math.max(b.x1, Math.min(x, b.x2));
    const cz = Math.max(b.z1, Math.min(z, b.z2));
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

function segAABB(x1, z1, x2, z2, b) {
  const dx = x2 - x1, dz = z2 - z1;
  let tmin = 0, tmax = 1;
  if (Math.abs(dx) < 1e-9) { if (x1 < b.x1 || x1 > b.x2) return false; }
  else {
    let t1 = (b.x1 - x1) / dx, t2 = (b.x2 - x1) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  if (Math.abs(dz) < 1e-9) { if (z1 < b.z1 || z1 > b.z2) return false; }
  else {
    let t1 = (b.z1 - z1) / dz, t2 = (b.z2 - z1) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return true;
}

export function segmentBlocked(colliders, x1, z1, x2, z2) {
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (segAABB(x1, z1, x2, z2, { x1: b.x1 - 0.05, z1: b.z1 - 0.05, x2: b.x2 + 0.05, z2: b.z2 + 0.05 })) return true;
  }
  return false;
}

/* floating VHS memory tape */
function makeTape(tex, glowColor) {
  const g = new THREE.Group();
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x1b1c26, roughness: 0.4, metalness: 0.3 });
  const faceMat = new THREE.MeshBasicMaterial({ map: tex.tape, color: hdr(1.15, 1.15, 1.15) });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.08), [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
  g.add(box);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glow, color: glowColor, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.set(1.7, 1.7, 1); glow.position.set(0, 0, -0.06);
  g.add(glow);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.014, 6, 36),
    new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.8 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

/* exit door assembly — jambs + casing trim, dark reveal gap, lever handle, hinges, threshold */
function makeExitDoor(tex, { w = 1.04, h = 2.1, frameColor = 0x6b5a33, emissive = 0x000000, emissiveIntensity = 0 } = {}) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.62, emissive, emissiveIntensity });
  const trimMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.5, emissive, emissiveIntensity });
  const doorMat = new THREE.MeshStandardMaterial({ map: tex.door.map, normalMap: tex.door.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.70, emissive, emissiveIntensity: emissiveIntensity * 0.55 });
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.11, h + 0.12, 0.14), frameMat);
  jambL.position.set(-(w / 2 + 0.055), (h + 0.12) / 2, 0);
  const jambR = jambL.clone(); jambR.position.x = w / 2 + 0.055;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.12, 0.14), frameMat);
  lintel.position.set(0, h + 0.06, 0);
  /* outer casing trim (proud of the wall face, casts its own shadow line) */
  const casL = new THREE.Mesh(new THREE.BoxGeometry(0.075, h + 0.30, 0.20), trimMat);
  casL.position.set(-(w / 2 + 0.16), (h + 0.30) / 2, 0.03);
  const casR = casL.clone(); casR.position.x = w / 2 + 0.16;
  const casT = new THREE.Mesh(new THREE.BoxGeometry(w + 0.40, 0.085, 0.20), trimMat);
  casT.position.set(0, h + 0.18, 0.03);
  /* recessed dark reveal gap behind the door slab so panel edges read as an opening */
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.075, h + 0.05), new THREE.MeshBasicMaterial({ color: 0x070604 }));
  gap.position.set(0, h / 2 + 0.01, 0.022);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), doorMat);
  panel.position.set(0, h / 2, 0.012);
  /* lever handle on a backplate + 3 hinges on the opposite stile */
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.32, metalness: 0.85, envMapIntensity: 0.8, emissive, emissiveIntensity: emissiveIntensity * 0.4 });
  const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.20, 0.010), brass);
  backplate.position.set(w / 2 - 0.13, 1.02, 0.052);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.026, 0.034), brass);
  lever.position.set(w / 2 - 0.175, 1.035, 0.068);
  const leverNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 8), brass);
  leverNeck.rotation.x = Math.PI / 2; leverNeck.position.set(w / 2 - 0.13, 1.035, 0.060);
  const hingeMat = new THREE.MeshStandardMaterial({ color: 0x7a6a3e, roughness: 0.4, metalness: 0.75, envMapIntensity: 0.6 });
  g.add(jambL, jambR, lintel, casL, casR, casT, gap, panel, backplate, lever, leverNeck);
  for (const hy of [0.32, 1.05, 1.78]) {
    const hg = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.11, 0.028), hingeMat);
    hg.position.set(-w / 2 + 0.022, hy, 0.058);
    g.add(hg);
  }
  /* metal threshold strip on the floor */
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.018, 0.16), hingeMat);
  sill.position.set(0, 0.010, 0.06);
  g.add(sill);
  return g;
}

/* ====================================================================== */
/*  v7 REEL 10-TECH HELPERS — decals · light shafts · hinged trigger door · puddles */
/* ====================================================================== */

/* surface-hugging decal material: transparent, depthWrite off, polygonOffset kills z-fighting */
function makeDecalMat(map, { opacity = 1, color = 0xffffff, roughness = 0.94, metalness = 0.0 } = {}) {
  return new THREE.MeshStandardMaterial({
    map, color, transparent: true, opacity, depthWrite: false, roughness, metalness, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

/* horizontal (floor) decal matrix — plane lying flat, rotated yaw inside the floor plane */
function floorDecalM(x, y, z, yaw, w, d) {
  const e = new THREE.Euler(-Math.PI / 2, yaw, 0, 'YXZ');
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(e),
    new THREE.Vector3(w, d, 1),
  );
}

/* additive volumetric light shaft — crossed planes with soft sides, source-bright gradient, drifting dust
 * striations, near-camera fade and inverse-exponential fog so beams thicken in mist (reel ④) */
const SHAFT_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const SHAFT_FRAG = /* glsl */`
precision highp float;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
uniform float uFogDensity;
uniform float uSeed;
varying vec2 vUv;
varying vec3 vWorld;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float side = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
  float along = smoothstep(0.0, 0.14, vUv.y) * (0.20 + 0.80 * pow(vUv.y, 1.35));
  float n = vnoise(vec2(vUv.x * 5.0 + uSeed, vUv.y * 2.2 - uTime * 0.11 + uSeed)) * 0.62
          + vnoise(vec2(vUv.x * 11.0 - uSeed, vUv.y * 4.6 - uTime * 0.19)) * 0.38;
  float streak = 0.72 + 0.28 * n;
  float d = length(vWorld - cameraPosition);
  float nearF = smoothstep(0.30, 1.40, d);
  float depthF = exp(-uFogDensity * uFogDensity * d * d * 0.42);
  float a = side * along * streak * uOpacity * nearF * depthF;
  gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));
}
`;
function makeShaftMat(color, opacity, fogDensity, seed = 0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color().setRGB(color[0], color[1], color[2]) },
      uOpacity: { value: opacity }, uTime: { value: 0 },
      uFogDensity: { value: fogDensity }, uSeed: { value: seed },
    },
    vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    toneMapped: false, fog: false,
  });
}
/* adds one volumetric shaft (2 crossed quads) from top (ceiling gap) down to bottom (floor hit) */
function addLightShaft(group, mat, top, bottom, width) {
  const dir = new THREE.Vector3().subVectors(top, bottom);
  const len = dir.length();
  const geo = new THREE.PlaneGeometry(width, len);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const q2 = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
  const mid = new THREE.Vector3().addVectors(top, bottom).multiplyScalar(0.5);
  const out = [];
  for (const qq of [q, q2]) {
    const m = new THREE.Mesh(geo, mat);
    m.quaternion.copy(qq); m.position.copy(mid); m.renderOrder = 2; m.frustumCulled = false;
    group.add(m); out.push(m);
  }
  return out;
}

/* ====================================================================== */
/*  ZONE 0 · LEVEL 0 — THE LOBBY (Kane Pixels style yellow maze)          */
/* ====================================================================== */
function buildLobby(tex, opts = {}) {
  const full = !opts.soft;
  const origin = new THREE.Vector3(0, 0, 0);
  const group = new THREE.Group(); group.name = 'zone0'; group.position.copy(origin);
  const COLL = [];
  const COLS = 9, ROWS = 9, CELL = 4.4, HALF = COLS * CELL / 2, H = 3.0;
  const rng = mulberry32(1337);
  const lobbyStats = { decals: 0, props: 0, shafts: 0, puddles: 0, triggers: 0 };

  /* ---- deterministic DFS maze with braided loops ---- */
  const N = [], S = [], E = [], W = [];
  for (let r = 0; r < ROWS; r++) {
    N.push(new Array(COLS).fill(true)); S.push(new Array(COLS).fill(true));
    E.push(new Array(COLS).fill(true)); W.push(new Array(COLS).fill(true));
  }
  const vis = Array.from({ length: ROWS }, () => new Array(COLS).fill(false));
  const START = { c: 4, r: 4 };
  const stack = [[START.c, START.r]]; vis[START.r][START.c] = true;
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const opts = [];
    if (r > 0 && !vis[r - 1][c]) opts.push([c, r - 1, 'N']);
    if (r < ROWS - 1 && !vis[r + 1][c]) opts.push([c, r + 1, 'S']);
    if (c < COLS - 1 && !vis[r][c + 1]) opts.push([c + 1, r, 'E']);
    if (c > 0 && !vis[r][c - 1]) opts.push([c - 1, r, 'W']);
    if (!opts.length) { stack.pop(); continue; }
    const [nc, nr, dir] = opts[Math.floor(rng() * opts.length)];
    vis[nr][nc] = true;
    if (dir === 'N') { N[r][c] = false; S[nr][nc] = false; }
    else if (dir === 'S') { S[r][c] = false; N[nr][nc] = false; }
    else if (dir === 'E') { E[r][c] = false; W[nr][nc] = false; }
    else { W[r][c] = false; E[nr][nc] = false; }
    stack.push([nc, nr]);
  }
  // braid: open ~16% of interior walls for loops & rooms
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (c < COLS - 1 && E[r][c] && rng() < 0.16) { E[r][c] = false; W[r][c + 1] = false; }
    if (r < ROWS - 1 && S[r][c] && rng() < 0.16) { S[r][c] = false; N[r + 1][c] = false; }
  }

  /* ---- BFS distances ---- */
  const dist = Array.from({ length: ROWS }, () => new Array(COLS).fill(-1));
  dist[START.r][START.c] = 0;
  const queue = [[START.c, START.r]];
  while (queue.length) {
    const [c, r] = queue.shift(); const d = dist[r][c];
    const tryCell = (nc, nr) => { if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && dist[nr][nc] < 0) { dist[nr][nc] = d + 1; queue.push([nc, nr]); } };
    if (!N[r][c]) tryCell(c, r - 1);
    if (!S[r][c]) tryCell(c, r + 1);
    if (!E[r][c]) tryCell(c + 1, r);
    if (!W[r][c]) tryCell(c - 1, r);
  }
  const cellX = (c) => -HALF + (c + 0.5) * CELL;
  const cellZ = (r) => -HALF + (r + 0.5) * CELL;

  /* ---- pick 4 fragment cells (far apart, reachable) ---- */
  const EXIT_CELL = { c: 4, r: 0 };
  const all = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) all.push({ c, r, d: dist[r][c] });
  all.sort((a, b) => b.d - a.d);
  const picks = [];
  for (const cell of all) {
    if (cell.d < 6 || (cell.c === EXIT_CELL.c && cell.r === EXIT_CELL.r)) continue;
    if (picks.every((p) => Math.abs(p.c - cell.c) + Math.abs(p.r - cell.r) >= 5)) {
      picks.push(cell);
      if (picks.length === 4) break;
    }
  }
  for (const cell of all) {
    if (picks.length >= 4) break;
    if (cell.d < 3) continue;
    if (picks.some((p) => p.c === cell.c && p.r === cell.r)) continue;
    if (cell.c === EXIT_CELL.c && cell.r === EXIT_CELL.r) continue;
    picks.push(cell);
  }

  /* ---- photoreal PBR materials (AI photo albedo + tangent normal + roughness) + world-space macro FX ----
   * v5 — matched to the Gemini Pro photoreal target: much stronger relief (normalScale 1.15-1.65),
   * brighter/less-lemon walls, greyer + darker ceiling tiles, deeper carpet; envMap kept low so shadows stay deep. */
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.wallpaper.map, color: 0xffffff,
    normalMap: tex.wallpaper.normal, normalScale: new THREE.Vector2(1.18, 1.18),
    roughnessMap: tex.wallpaper.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.14,
  });
  wallMat.color.setRGB(1.34, 1.27, 0.94); // over-unity mustard tint: wallpaper albedo carries the wall mid-tone like the target photo
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.carpet.map, color: 0xf7ebcb,
    normalMap: tex.carpet.normal, normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: tex.carpet.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.14,
  });
  const ceilMat = new THREE.MeshStandardMaterial({
    map: tex.ceiling.map, color: 0xc6c2b6,
    normalMap: tex.ceiling.normal, normalScale: new THREE.Vector2(1.50, 1.50),
    roughnessMap: tex.ceiling.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.04,
  });
  /* macro breakup + contact AO + bounced light (shaderfx.js, injected via onBeforeCompile) */
  addMacroFX(wallMat, {
    tag: 'lobby-wall', origin: [0, 0], height: H,
    aoFloor: 0.86, aoFloorSpan: 1.05, aoCeil: 0.80, aoCeilSpan: 0.85,
    cornerCell: CELL, cornerOff: HALF, cornerSpan: 0.95, cornerStrength: 0.84, cornerFloorK: 0.0,
    freq: 0.36, macro: 0.95, tintA: [0.88, 0.93, 0.99], tintB: [1.06, 1.01, 0.90],
    damp: 0.95, dampFreq: 0.165, roughVar: 0.26,
    bounceColor: [1.0, 0.76, 0.34], bounce: 0.055, bounceSpan: 1.45,
  });
  addMacroFX(floorMat, {
    tag: 'lobby-floor', origin: [0, 0], height: 0,
    cornerCell: CELL, cornerOff: HALF, cornerSpan: 0.82, cornerStrength: 0.70, cornerFloorK: 1.0,
    freq: 0.30, macro: 1.0, tintA: [0.88, 0.92, 0.94], tintB: [1.07, 1.00, 0.90],
    damp: 1.0, dampFreq: 0.14, roughVar: 0.34,
    /* v7 wetness — the two flooded corridor stretches (spawn corridor + exit corridor) soak dark and glossy;
     * a standing-water puddle sheet with planar reflection sits just above this darkened floor */
    custom: `
      if (abs(mwN.y) > 0.5) {
        float wA = (1.0 - smoothstep(2.02, 2.22, abs(mp.x))) * (1.0 - smoothstep(-0.55, -0.12, mp.z)) * smoothstep(-11.05, -10.70, mp.z);
        float wB = (1.0 - smoothstep(2.02, 2.22, mp.x)) * smoothstep(-6.72, -6.52, mp.x) * smoothstep(-19.78, -19.55, mp.z) * (1.0 - smoothstep(-15.62, -15.42, mp.z));
        float wet = clamp(max(wA, wB), 0.0, 1.0) * (0.72 + 0.28 * mwFbm(mp.xz * 2.1 + vec2(5.0, 9.0)));
        diffuseColor.rgb *= mix(1.0, 0.50, wet);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.86, 0.94), wet * 0.55);
        /* gentle sheen only — the carpet fibres must not glitter like foil (the puddle sheet carries the gloss) */
        roughnessFactor = mix(roughnessFactor, 0.52, wet);
      }
    `,
  });
  addMacroFX(ceilMat, {
    tag: 'lobby-ceil', origin: [0, 0], height: 0,
    cornerCell: CELL, cornerOff: HALF, cornerSpan: 1.08, cornerStrength: 0.74, cornerFloorK: 1.0,
    freq: 0.28, macro: 0.85, tintA: [0.90, 0.93, 0.96], tintB: [1.03, 1.00, 0.92],
    damp: 0.58, dampFreq: 0.16, roughVar: 0.20,
    /* v6 — per-tile ageing: a few acoustic tiles are yellower, some greyed/damp-stained with soft water rings */
    custom: `
      vec2 tc = floor(mp.xz / 0.55);
      float th = mwHash(tc);
      float th2 = mwHash(tc + 17.0);
      diffuseColor.rgb *= 0.78;
      diffuseColor.rgb *= 0.90 + 0.18 * th;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 1.00, 0.78), step(0.68, th2) * 0.55);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.84, 0.86), step(0.84, th) * 0.55);
      vec2 tf = fract(mp.xz / 0.55) - 0.5;
      float ring = smoothstep(0.44, 0.26, length(tf + (vec2(th, th2) - 0.5) * 0.28));
      float stainAmt = step(0.74, fract(th * 7.3 + th2 * 3.1));
      diffuseColor.rgb *= 1.0 - stainAmt * ring * 0.24;
    `,
  });

  /* ---- floor & ceiling ---- */
  {
    const fg = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
    fg.rotateX(-Math.PI / 2); scaleUV(fg, (HALF * 2) / 2.3, (HALF * 2) / 2.3);
    const floor = new THREE.Mesh(fg, floorMat); floor.position.y = 0; group.add(floor);
    /* ceiling photo (4x4 acoustic tiles) covers 2.2 m -> 0.55 m tiles, aligned to the 1.1 m 3D T-bar grid */
    const cg = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
    cg.rotateX(Math.PI / 2); scaleUV(cg, (HALF * 2) / 2.2, (HALF * 2) / 2.2);
    const ceil = new THREE.Mesh(cg, ceilMat); ceil.position.y = H; group.add(ceil);
  }

  /* ---- walls ---- */
  const WTH = 0.24;
  const hSegs = [], vSegs = [];
  // horizontal lines (r = 0..ROWS)
  for (let r = 0; r <= ROWS; r++) {
    let c = 0;
    while (c < COLS) {
      const exists = r === 0 ? N[0][c] : r === ROWS ? S[ROWS - 1][c] : N[r][c];
      if (!exists) { c++; continue; }
      let c2 = c;
      const nextExists = (cc) => (r === 0 ? N[0][cc] : r === ROWS ? S[ROWS - 1][cc] : N[r][cc]);
      while (c2 + 1 < COLS && nextExists(c2 + 1)) c2++;
      const x1 = -HALF + c * CELL, x2 = -HALF + (c2 + 1) * CELL;
      const len = x2 - x1, z = -HALF + r * CELL;
      const geo = new THREE.BoxGeometry(len, H, WTH);
      scaleUV(geo, len / 2.8, 1);
      const m = new THREE.Mesh(geo, wallMat);
      m.position.set((x1 + x2) / 2, H / 2, z);
      m.receiveShadow = true;
      m.castShadow = full;   /* v7 — walls cast the cool moon-directional shadows across the corridor floor */
      group.add(m);
      hSegs.push({ x1, x2, z, len });
      COLL.push({ x1: x1 - 0.03, z1: z - WTH / 2, x2: x2 + 0.03, z2: z + WTH / 2 });
      c = c2 + 1;
    }
  }
  // vertical lines (c = 0..COLS)
  for (let c = 0; c <= COLS; c++) {
    let r = 0;
    while (r < ROWS) {
      const exists = c === 0 ? W[r][0] : c === COLS ? E[r][COLS - 1] : W[r][c];
      if (!exists) { r++; continue; }
      let r2 = r;
      const nextExists = (rr) => (c === 0 ? W[rr][0] : c === COLS ? E[rr][COLS - 1] : W[rr][c]);
      while (r2 + 1 < ROWS && nextExists(r2 + 1)) r2++;
      const z1 = -HALF + r * CELL, z2 = -HALF + (r2 + 1) * CELL;
      const len = z2 - z1, x = -HALF + c * CELL;
      const geo = new THREE.BoxGeometry(WTH, H, len);
      scaleUV(geo, len / 2.8, 1);
      const m = new THREE.Mesh(geo, wallMat);
      m.position.set(x, H / 2, (z1 + z2) / 2);
      m.receiveShadow = true;
      m.castShadow = full;
      group.add(m);
      vSegs.push({ z1, z2, x, len });
      COLL.push({ x1: x - WTH / 2, z1: z1 - 0.03, x2: x + WTH / 2, z2: z2 + 0.03 });
      r = r2 + 1;
    }
  }

  /* ---- 3D architectural trim: protruding wood baseboard + crown moulding on every wall face ---- */
  {
    const bh = 0.16, bd = 0.055, ch = 0.11, cd = 0.065, cy = H - ch / 2;
    const baseMats = [], crownMats = [];
    for (const seg of hSegs) {
      const cx = (seg.x1 + seg.x2) / 2, L = seg.len + 0.02;
      for (const side of [-1, 1]) {
        baseMats.push(composeM(cx, bh / 2, seg.z + side * (WTH / 2 + bd / 2), 0, 0, 0, L, bh, bd));
        crownMats.push(composeM(cx, cy, seg.z + side * (WTH / 2 + cd / 2), 0, 0, 0, L, ch, cd));
      }
    }
    for (const seg of vSegs) {
      const cz = (seg.z1 + seg.z2) / 2, L = seg.len + 0.02;
      for (const side of [-1, 1]) {
        baseMats.push(composeM(seg.x + side * (WTH / 2 + bd / 2), bh / 2, cz, 0, 0, 0, bd, bh, L));
        crownMats.push(composeM(seg.x + side * (WTH / 2 + cd / 2), cy, cz, 0, 0, 0, cd, ch, L));
      }
    }
    addInstanced(group, UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0x30271a, roughness: 0.55, metalness: 0.0, envMapIntensity: 0.35 }), baseMats);
    addInstanced(group, UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0x8f8562, roughness: 0.66, metalness: 0.0, envMapIntensity: 0.10 }), crownMats);
  }

  /* ---- 3D suspended-ceiling T-bar grid every 1.1 m (aligned to the photo tile joints) —
   * v5: thicker, dark oxydised bronze-steel main runners like the target photo ---- */
  {
    const barMat = new THREE.MeshStandardMaterial({ color: 0x655c46, roughness: 0.46, metalness: 0.72, envMapIntensity: 0.72 });
    const barMats = [];
    for (let k = -18; k <= 18; k++) {
      const p = k * 1.1;
      barMats.push(composeM(0, H - 0.025, p, 0, 0, 0, HALF * 2, 0.050, 0.054));
      barMats.push(composeM(p, H - 0.025, 0, 0, 0, 0, 0.054, 0.050, HALF * 2));
    }
    addInstanced(group, UNIT_BOX, barMat, barMats);
  }

  /* ---- recessed fluorescent troffers: 10 cm deep extruded metal frame + recessed prismatic lens ---- */
  const frameOW = 1.54, frameOD = 0.94, frameIW = 1.20, frameID = 0.60, frameDepth = 0.10;
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-frameOW / 2, -frameOD / 2); frameShape.lineTo(frameOW / 2, -frameOD / 2);
  frameShape.lineTo(frameOW / 2, frameOD / 2); frameShape.lineTo(-frameOW / 2, frameOD / 2); frameShape.closePath();
  const frameHole = new THREE.Path();
  frameHole.moveTo(-frameIW / 2, -frameID / 2); frameHole.lineTo(-frameIW / 2, frameID / 2);
  frameHole.lineTo(frameIW / 2, frameID / 2); frameHole.lineTo(frameIW / 2, -frameID / 2); frameHole.closePath();
  frameShape.holes.push(frameHole);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: frameDepth, bevelEnabled: false, curveSegments: 1 });
  frameGeo.rotateX(-Math.PI / 2);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x645b44, roughness: 0.46, metalness: 0.66, envMapIntensity: 0.85 });
  const frameMesh = new THREE.InstancedMesh(frameGeo, frameMat, COLS * ROWS);
  frameMesh.frustumCulled = false;
  const panelGeo = new THREE.PlaneGeometry(frameIW - 0.006, frameID - 0.006); panelGeo.rotateX(Math.PI / 2);
  const panelMat = new THREE.MeshBasicMaterial({ map: tex.lensDiffuser, color: 0xffffff, toneMapped: false });
  const panelMesh = new THREE.InstancedMesh(panelGeo, panelMat, COLS * ROWS);
  panelMesh.frustumCulled = false;
  const ON_COL = hdr(0.94, 0.90, 0.82); // v7 low-key — dimmer warm-white fluorescent core (lit pools stand out against dark runs)
  const OFF_COL = hdr(0.030, 0.034, 0.036); // dead troffer: dark glass with a faint cool sheen
  /* v7 low-key lighting — ~45% of troffers are dead (deterministic). Key corridor cells are staged:
   * spawn lit, cell(4,3) dark, cell(4,2) lit, exit corridor alternating, so walking from spawn reads as
   * warm pool → moonlit dark → warm pool → green exit glow. */
  const litMap = (c, r) => {
    if (c === 4 && r === 4) return true;
    if (c === 4 && r === 3) return false;
    if (c === 4 && r === 2) return true;
    if (c === 4 && r === 1) return false;
    if (c === 4 && r === 0) return false;
    if (c === 3 && r === 2) return true;
    if (c === 3 && r === 1) return false;
    if (c === 3 && r === 0) return true;
    return ((r * 31 + c * 17 + ((r * c) % 7) * 5) % 11) < 5;
  };
  const tmpM = new THREE.Matrix4();
  const panels = [];
  /* subtle light-spill plane under every troffer — v5: almost removed (target has a tight, non-blown halo) */
  const lampGlowGeo = new THREE.PlaneGeometry(2.05, 1.30); lampGlowGeo.rotateX(Math.PI / 2);
  const lampGlowMat = new THREE.MeshBasicMaterial({
    map: tex.lampGlow, color: hdr(1.0, 0.95, 0.84), transparent: true, opacity: 0.022,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const lampGlowMesh = new THREE.InstancedMesh(lampGlowGeo, lampGlowMat, COLS * ROWS);
  lampGlowMesh.frustumCulled = false; lampGlowMesh.renderOrder = 1;
  lampGlowMesh.visible = full;
  {
    let idx = 0, litCount = 0;
    const glowOn = new THREE.Color(1, 1, 1), glowOff = new THREE.Color(0, 0, 0);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = cellX(c), z = cellZ(r);
      const lit = litMap(c, r);
      if (lit) litCount++;
      tmpM.makeTranslation(x, H - frameDepth, z); frameMesh.setMatrixAt(idx, tmpM);
      tmpM.makeTranslation(x, H - 0.048, z); panelMesh.setMatrixAt(idx, tmpM);
      panelMesh.setColorAt(idx, lit ? ON_COL : OFF_COL);
      tmpM.makeTranslation(x, H - 0.072, z); lampGlowMesh.setMatrixAt(idx, tmpM);
      lampGlowMesh.setColorAt(idx, lit ? glowOn : glowOff);
      panels.push({ x, z, c, r, idx, offUntil: 0, seed: rng() * 100, k: 1, lit });
      idx++;
    }
    frameMesh.instanceMatrix.needsUpdate = true;
    panelMesh.instanceMatrix.needsUpdate = true;
    panelMesh.instanceColor.needsUpdate = true;
    lampGlowMesh.instanceMatrix.needsUpdate = true;
    lampGlowMesh.instanceColor.needsUpdate = true;
    group.add(frameMesh, panelMesh, lampGlowMesh);
    lobbyStats.panelsTotal = COLS * ROWS; lobbyStats.panelsLit = litCount;
  }

  /* ---- wall fittings: outlet plates, light switches, return-air vents, surface conduit + clamps ---- */
  {
    const outletMats = [], switchMats = [], ventMats = [], conduitMats = [], clampMats = [], jboxMats = [], ventStainMats = [];
    const drng = mulberry32(9137);
    const addDetailForSide = (seg, isH, side) => {
      const len = seg.len;
      const faceX = isH ? null : seg.x + side * (WTH / 2);
      const faceZ = isH ? seg.z + side * (WTH / 2) : null;
      const ry = isH ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const nx = isH ? 0 : side, nz = isH ? side : 0;
      const alongPos = (along) => (isH ? { x: seg.x1 + along, z: faceZ } : { x: faceX, z: seg.z1 + along });
      // duplex outlets low on the wall
      let s = 0.9 + drng() * 1.6;
      while (s < len - 0.5) {
        if (drng() < 0.68) {
          const p = alongPos(s);
          outletMats.push(composeM(p.x + nx * 0.010, 0.30, p.z + nz * 0.010, 0, ry, 0, 1, 1, 1));
        }
        s += 3.0 + drng() * 2.7;
      }
      // light switch near a wall end
      if (len >= 2.6 && drng() < 0.62) {
        const p = alongPos(drng() < 0.5 ? 0.56 : len - 0.56);
        switchMats.push(composeM(p.x + nx * 0.010, 1.12, p.z + nz * 0.010, 0, ry, 0, 1, 1, 1));
      }
      // steel return-air vent grille high on the wall
      if (len >= 3.4 && drng() < 0.52) {
        const p = alongPos(1.35 + drng() * (len - 2.7));
        ventMats.push(composeM(p.x + nx * 0.016, 2.55, p.z + nz * 0.016, 0, ry, 0, 1, 1, 1));
        // dusty soot streak hanging beneath the louver (soft grime decal on the wallpaper)
        ventStainMats.push(composeM(p.x + nx * 0.005, 2.055, p.z + nz * 0.005, 0, ry, 0, 0.78, 0.66, 1));
      }
      // surface-mounted conduit run near the ceiling with clamps + junction box
      if (len >= 2.8 && drng() < 0.42) {
        const cy = 2.76, r = 0.022;
        if (isH) {
          const cx = (seg.x1 + seg.x2) / 2, zc = faceZ + side * (r + 0.010);
          conduitMats.push(composeM(cx, cy, zc, 0, 0, Math.PI / 2, 1, len - 0.12, 1));
          for (let cs = 0.45; cs < len; cs += 2.2) clampMats.push(composeM(seg.x1 + cs, cy, faceZ + side * 0.016, 0, 0, 0, 0.05, 0.075, 0.075));
          if (drng() < 0.6) jboxMats.push(composeM(seg.x1 + 0.34, cy, faceZ + side * 0.030, 0, 0, 0, 0.115, 0.115, 0.05));
        } else {
          const cz = (seg.z1 + seg.z2) / 2, xc = faceX + side * (r + 0.010);
          conduitMats.push(composeM(xc, cy, cz, Math.PI / 2, 0, 0, 1, len - 0.12, 1));
          for (let cs = 0.45; cs < len; cs += 2.2) clampMats.push(composeM(faceX + side * 0.016, cy, seg.z1 + cs, 0, 0, 0, 0.075, 0.075, 0.05));
          if (drng() < 0.6) jboxMats.push(composeM(faceX + side * 0.030, cy, seg.z1 + 0.34, 0, 0, 0, 0.05, 0.115, 0.115));
        }
      }
    };
    for (const seg of hSegs) for (const side of [-1, 1]) addDetailForSide(seg, true, side);
    for (const seg of vSegs) for (const side of [-1, 1]) addDetailForSide(seg, false, side);

    const plateGeo = new THREE.BoxGeometry(0.085, 0.125, 0.014);
    const ventGeo = new THREE.BoxGeometry(0.64, 0.36, 0.028);
    const conduitGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 8);
    addInstanced(group, plateGeo, new THREE.MeshStandardMaterial({ map: tex.outletPlate, roughness: 0.55 }), outletMats);
    addInstanced(group, plateGeo, new THREE.MeshStandardMaterial({ map: tex.switchPlate, roughness: 0.55 }), switchMats);
    addInstanced(group, ventGeo, new THREE.MeshStandardMaterial({ map: tex.ventGrille, roughness: 0.48, metalness: 0.4, envMapIntensity: 0.3 }), ventMats);
    addInstanced(group, conduitGeo, new THREE.MeshStandardMaterial({ color: 0xa89d7c, roughness: 0.48, metalness: 0.3, envMapIntensity: 0.25 }), conduitMats);
    addInstanced(group, UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0x8d8468, roughness: 0.5, metalness: 0.4 }), clampMats);
    addInstanced(group, UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0x9b9276, roughness: 0.45, metalness: 0.35 }), jboxMats);
    // soft dust/soot streaks under the vents (transparent decal, never a hard rectangle)
    if (ventStainMats.length) {
      const stainMat = new THREE.MeshBasicMaterial({ map: tex.grimeStreak, transparent: true, opacity: 0.82, depthWrite: false });
      const stainMesh = addInstanced(group, new THREE.PlaneGeometry(1, 1), stainMat, ventStainMats, { cast: false, receive: false });
      if (stainMesh) { stainMesh.renderOrder = 1; }
    }
  }

  /* ---- v7 low-key lighting: dim cool ambient + a moon-directional key with 2048 shadow map + green exit glow.
   * The dead/lit troffers create dark runs and warm pools; the cool directional light (walls cast shadows,
   * ceiling does not — it reads as moonlight leaking past the ceiling grid) rakes across floors and right-hand
   * walls so props throw long shadows up the wallpaper. ---- */
  const hemi = new THREE.HemisphereLight(0x8ea2ae, 0x25211a, 0.155); group.add(hemi);
  const amb = new THREE.AmbientLight(0x3d4750, 0.060); group.add(amb);
  const sun = new THREE.DirectionalLight(0xa9d6e6, 1.55);
  sun.position.set(-22, 14.5, -26); group.add(sun);
  const sunT = new THREE.Object3D(); sunT.position.set(0, 0, -5); group.add(sunT); sun.target = sunT;
  sun.castShadow = full;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 80;
  sun.shadow.bias = -0.0007; sun.shadow.normalBias = 0.045;
  sun.shadow.camera.updateProjectionMatrix();
  /* cold green-cyan spill around the EXIT corridor (the reel's distant green glow) */
  const exitLight = new THREE.PointLight(0x7dffc4, 4.6, 12.5, 2);
  exitLight.position.set(-0.4, 2.15, -17.9); group.add(exitLight);
  /* v7 moon shaft spot — a shadow-casting cool key aimed from the broken ceiling gap across the school chair onto
   * the east wallpaper, so the chair's silhouette climbs the wall ("의자 그림자가 벽을 타요", reel ③).
   * Full-quality path only (castShadow = full); skipped on the software renderer. */
  const moonSpot = new THREE.SpotLight(0xb8dcf0, 18, 11, 0.62, 0.6, 1.6);
  moonSpot.position.set(-0.55, 2.25, -3.62);
  moonSpot.target.position.set(1.95, 0.55, -3.12);
  group.add(moonSpot, moonSpot.target);
  moonSpot.castShadow = full;
  moonSpot.shadow.mapSize.set(1024, 1024);
  moonSpot.shadow.camera.near = 0.4; moonSpot.shadow.camera.far = 12;
  moonSpot.shadow.bias = -0.0007; moonSpot.shadow.normalBias = 0.03;
  moonSpot.shadow.radius = 2.2;

  /* ---- exit door on the north wall of cell (4,0) ---- */
  const doorZ = -HALF + WTH / 2 + 0.075;
  const doorGroup = makeExitDoor(tex, { frameColor: 0xa89b76 });
  doorGroup.position.set(0, 0, doorZ + 0.02);
  group.add(doorGroup);
  /* soft contact AO halo on the wallpaper around the door casing (frame↔wall contact shadow) */
  {
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.65), new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.50, depthWrite: false, color: 0x1a1408 }));
    ao.position.set(0, 1.30, -HALF + WTH / 2 + 0.005);
    ao.renderOrder = 1;
    group.add(ao);
  }
  // EXIT sign (HDR green → bloom)
  const signMat = new THREE.MeshBasicMaterial({ map: tex.exitSign, color: hdr(1.25, 1.25, 1.25), toneMapped: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.41), signMat);
  sign.position.set(0, 2.52, doorZ + 0.07);
  group.add(sign);
  const exitGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.45, 1.0, 0.62), transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
  exitGlow.scale.set(2.2, 1.8, 1); exitGlow.position.set(0, 2.5, doorZ + 0.2); group.add(exitGlow);

  /* ---- fragments ---- */
  const fragments = picks.map((cell, i) => {
    const g = makeTape(tex, 0xffd884);
    const x = cellX(cell.c), z = cellZ(cell.r), y = 1.32;
    g.position.set(x, y, z);
    group.add(g);
    return { x, z, y, baseY: y, mesh: g, collected: false, id: `lobby-${i}` };
  });

  /* ---- abandoned CRT TV in a nearby room ---- */
  const tvStatic = createTvStatic();
  let tv = null;
  {
    let cell = all.find((cl) => cl.d >= 1 && cl.d <= 2 && !picks.some((p) => p.c === cl.c && p.r === cl.r));
    if (!cell) cell = all.find((cl) => cl.d >= 1 && cl.d <= 3) || { c: 5, r: 4 };
    const cx = cellX(cell.c), cz = cellZ(cell.r);
    const tg = new THREE.Group();
    /* v6 — worn corrugated cardboard box (AI-style canvas texture, beveled edges, tape, stains) + contact AO on the carpet */
    const cardMat = new THREE.MeshStandardMaterial({ map: tex.cardboard, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.10 });
    const table = new THREE.Mesh(roundedBoxGeo(0.95, 0.56, 0.62, 0.018, 2), cardMat);
    table.position.y = 0.28; table.castShadow = true; table.receiveShadow = true; tg.add(table);
    /* slightly askew box flaps on top of the box */
    const flap1 = new THREE.Mesh(roundedBoxGeo(0.47, 0.030, 0.62, 0.008, 1), cardMat);
    flap1.position.set(-0.235, 0.567, 0.0); flap1.rotation.z = 0.030; tg.add(flap1);
    const flap2 = new THREE.Mesh(roundedBoxGeo(0.47, 0.030, 0.62, 0.008, 1), cardMat);
    flap2.position.set(0.235, 0.567, 0.0); flap2.rotation.z = -0.045; tg.add(flap2);
    /* contact AO under the box: tight dark core + wide soft penumbra so it sits on the carpet */
    const aoCore = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.72, depthWrite: false, color: 0x120d05 }));
    aoCore.rotation.x = -Math.PI / 2; aoCore.scale.set(1.28, 0.95, 1); aoCore.position.set(0, 0.013, 0); tg.add(aoCore);
    const aoWide = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.38, depthWrite: false, color: 0x120d05 }));
    aoWide.rotation.x = -Math.PI / 2; aoWide.scale.set(2.0, 1.5, 1); aoWide.position.set(0, 0.011, 0); tg.add(aoWide);
    const body = new THREE.Mesh(roundedBoxGeo(0.76, 0.58, 0.52, 0.028, 2), new THREE.MeshStandardMaterial({ color: 0x2a2723, roughness: 0.46, metalness: 0.15, envMapIntensity: 0.35 }));
    body.position.y = 0.56 + 0.29; body.castShadow = true; tg.add(body);
    /* back vent slots & a dusty casing lip so the TV is not a clean CGI brick */
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x151412, roughness: 0.8 });
    for (let vi = 0; vi < 6; vi++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.012, 0.012), ventMat);
      slot.position.set(0, 0.72 + vi * 0.022, -0.262); tg.add(slot);
    }
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), new THREE.MeshBasicMaterial({ map: tvStatic.texture, color: hdr(0.72, 0.78, 0.84), toneMapped: false }));
    screen.position.set(0, 0.85, 0.262); tg.add(screen);
    /* screen bezel recess frame (4 thin dark bars) */
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x12110f, roughness: 0.5 });
    for (const [bx, by, bw, bh] of [[0, 1.075, 0.62, 0.024], [0, 0.625, 0.62, 0.024], [-0.297, 0.85, 0.024, 0.47], [0.297, 0.85, 0.024, 0.47]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.020), bezelMat); bar.position.set(bx, by, 0.262); tg.add(bar);
    }
    const tvGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.5, 0.8, 1.0), transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }));
    tvGlow.scale.set(1.15, 0.92, 1); tvGlow.position.set(0, 0.85, 0.36); tg.add(tvGlow);
    const ant1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 5), new THREE.MeshStandardMaterial({ color: 0x888070 }));
    ant1.position.set(-0.12, 1.38, -0.05); ant1.rotation.z = 0.4; tg.add(ant1);
    const ant2 = ant1.clone(); ant2.position.x = 0.12; ant2.rotation.z = -0.4; tg.add(ant2);
    tg.position.set(cx + 1.25, 0, cz - 1.25);
    tg.rotation.y = -Math.PI / 4;
    group.add(tg);
    tv = { group: tg, static: tvStatic, acc: 0 };
  }

  /* ---- a couple of stray posters & wall doors (decor) ---- */
  {
    const posterTex = createPosterTexture(['LEVEL 0', 'THE LOBBY', 'if you are reading this,', 'you have already', 'noclipped out of reality'], '#e9dfbf', '#473f2c', '#a94a36');
    const posterMat = new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.85 });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), posterMat);
    const sc = START.c, sr = START.r;
    if (N[sr][sc]) { poster.position.set(cellX(sc) - 0.9, 1.7, cellZ(sr) - CELL / 2 + WTH / 2 + 0.012); }
    else if (E[sr][sc]) { poster.position.set(cellX(sc) + CELL / 2 - WTH / 2 - 0.012, 1.7, cellZ(sr) + 0.7); poster.rotation.y = -Math.PI / 2; }
    else if (W[sr][sc]) { poster.position.set(cellX(sc) - CELL / 2 + WTH / 2 + 0.012, 1.7, cellZ(sr) + 0.7); poster.rotation.y = Math.PI / 2; }
    else { poster.visible = false; }
    group.add(poster);
  }
  {
    const dd = makeExitDoor(tex, { frameColor: 0xa89b76 });
    dd.scale.set(0.95, 0.95, 1);
    let placed = false;
    for (const [c, r, side] of [[4, 5, 'W'], [3, 4, 'N'], [5, 4, 'N'], [4, 3, 'E']]) {
      if (side === 'W' && W[r][c]) { dd.position.set(cellX(c) - CELL / 2 + WTH / 2 + 0.05, 0, cellZ(r)); dd.rotation.y = Math.PI / 2; placed = true; break; }
      if (side === 'E' && E[r][c]) { dd.position.set(cellX(c) + CELL / 2 - WTH / 2 - 0.05, 0, cellZ(r)); dd.rotation.y = -Math.PI / 2; placed = true; break; }
      if (side === 'N' && N[r][c]) { dd.position.set(cellX(c), 0, cellZ(r) - CELL / 2 + WTH / 2 + 0.05); placed = true; break; }
    }
    if (placed) { if (full) dd.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); group.add(dd); }
  }

  /* ====================================================================== */
  /*  v7 — REEL 10-TECH LAYER (decals · props · moon shafts · wet floor · trigger doors)   */
  /* ====================================================================== */

  /* ---- ① DECALS: cracks · peeled paint · water stains on wall faces, scattered paper scraps ·
   * fallen ceiling-tile shards · dust patches on the floor (polygonOffset, feathered RGBA) ---- */
  {
    const drng = mulberry32(8711);
    const crackM = [], peelM = [], stainM = [];
    const putWallDecals = (seg, isH, side) => {
      const len = seg.len;
      const fx = isH ? null : seg.x + side * (WTH / 2 + 0.006);
      const fz = isH ? seg.z + side * (WTH / 2 + 0.006) : null;
      const ry = isH ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      let s = 0.55 + drng() * 0.9;
      while (s < len - 0.5) {
        const px = isH ? seg.x1 + s : fx, pz = isH ? fz : seg.z1 + s;
        const roll = drng();
        if (roll < 0.34) {
          /* plaster crack, upper wall */
          const w = 0.62 + drng() * 0.62, h = w * (0.85 + drng() * 0.4);
          crackM.push(composeM(px, 1.42 + drng() * 0.85, pz, 0, ry, 0, w, h, 1));
        } else if (roll < 0.56) {
          /* peeled wall-paper paint patch (small, irregular) — kept un-mirrored (positive scale) so the
           * DoubleSide normal is never flipped into the wall */
          const w = 0.42 + drng() * 0.40, h = w * (0.80 + drng() * 0.5);
          peelM.push(composeM(px, 1.05 + drng() * 1.15, pz, 0, ry, 0, w, h, 1));
        } else if (roll < 0.80) {
          /* damp / water stain running down from the crown moulding */
          const w = 0.44 + drng() * 0.46, h = 0.95 + drng() * 0.8;
          stainM.push(composeM(px, 2.98 - h / 2 - 0.06, pz, 0, ry, 0, w, h, 1));
        }
        s += 1.35 + drng() * 1.9;
      }
    };
    for (const seg of hSegs) for (const side of [-1, 1]) putWallDecals(seg, true, side);
    for (const seg of vSegs) for (const side of [-1, 1]) putWallDecals(seg, false, side);
    /* keep the exit-door wall clean around the frame */
    const nearExit = (m) => { const e = m.elements; return Math.abs(e[12]) < 1.35 && e[14] < -18.6 && e[14] > -20.2; };
    const crackC = crackM.filter((m) => !nearExit(m));
    const peelC = peelM.filter((m) => !nearExit(m));
    const stainC = stainM.filter((m) => !nearExit(m));
    const decalGeo = new THREE.PlaneGeometry(1, 1);
    /* palette matches the over-unity mustard wallpaper tint (wallMat.color ~1.34) so decals sit in the same exposure */
    addInstanced(group, decalGeo, makeDecalMat(tex.crack, { opacity: 0.92, color: new THREE.Color().setRGB(1.20, 1.15, 0.96) }), crackC, { receive: true }).renderOrder = 1;
    addInstanced(group, decalGeo, makeDecalMat(tex.peel, { opacity: 0.80, color: new THREE.Color().setRGB(1.42, 1.30, 0.92) }), peelC, { receive: true }).renderOrder = 1;
    addInstanced(group, decalGeo, makeDecalMat(tex.waterStain, { opacity: 0.85 }), stainC, { receive: true }).renderOrder = 1;
    lobbyStats.decals += crackC.length + peelC.length + stainC.length;

    /* floor debris scattered down the corridors (never blocking, slightly rotated) */
    const paperM = [], shardM = [], dustM = [];
    const floorSpots = [
      [0.65, -1.15], [-0.95, -2.65], [0.35, -3.35], [-0.7, -4.9], [1.05, -5.7], [-0.25, -6.3],
      [0.85, -7.55], [-0.95, -8.15], [0.2, -9.35], [-0.55, -10.25], [-4.95, -11.9], [-3.55, -12.6],
      [-4.85, -13.6], [-3.85, -14.5], [-5.3, -15.5], [-3.45, -16.4], [-4.5, -17.15], [-5.55, -18.15],
      [-1.35, -16.3], [0.95, -17.1], [0.45, -18.7], [1.15, -3.85], [-1.45, -5.45], [0.55, -19.1],
      [5.15, 0.6], [6.35, -0.85], [7.55, 0.35], [5.9, 2.1], [3.45, -0.4], [-6.9, -2.2], [-8.2, -5.1],
      [-9.35, -9.4], [-6.4, -12.0], [-13.4, 0.4], [-17.2, 5.5], [-8.8, -17.4], [-11.5, -13.2], [8.4, -13.5],
    ];
    for (const [fx, fz] of floorSpots) {
      if (drng() < 0.70) {
        const w = 0.22 + drng() * 0.13;
        paperM.push(floorDecalM(fx, 0.012 + drng() * 0.006, fz, drng() * TAU, w, w * (1.15 + drng() * 0.35)));
      }
      if (drng() < 0.34) {
        const w = 0.30 + drng() * 0.22;
        shardM.push(floorDecalM(fx + (drng() - 0.5) * 1.3, 0.010 + drng() * 0.005, fz + (drng() - 0.5) * 1.1, drng() * TAU, w, w * (0.8 + drng() * 0.3)));
      }
      if (drng() < 0.55) {
        const w = 1.3 + drng() * 1.6;
        dustM.push(floorDecalM(fx + (drng() - 0.5) * 1.5, 0.005, fz + (drng() - 0.5) * 1.2, drng() * TAU, w, w * (0.7 + drng() * 0.4)));
      }
    }
    /* a few extra papers along the hero corridor in the camera's near field (kept small & dim) */
    for (const [fx, fz, w] of [[0.95, -2.35, 0.25], [-0.55, -3.9, 0.22], [0.05, -5.35, 0.28], [-1.15, -7.0, 0.24], [0.85, -9.05, 0.23]]) {
      paperM.push(floorDecalM(fx, 0.013, fz, fx * 2.1 + fz, w, w * 1.28));
    }
    addInstanced(group, decalGeo, makeDecalMat(tex.paperDebris, { opacity: 0.92, roughness: 0.95, color: 0xc9bfa0 }), paperM, { receive: true }).renderOrder = 2;
    addInstanced(group, decalGeo, makeDecalMat(tex.tileShard, { opacity: 0.94, roughness: 0.95, color: 0xc4bca4 }), shardM, { receive: true }).renderOrder = 2;
    addInstanced(group, decalGeo, makeDecalMat(tex.dust, { opacity: 0.80, color: 0xb0a890, roughness: 1.0 }), dustM, { receive: true }).renderOrder = 1;
    lobbyStats.decals += paperM.length + shardM.length + dustM.length;
  }

  /* ---- ③ SHADOW PROPS: old school chairs, a folding chair and soggy cardboard boxes tucked against walls;
   * they cast long shadows up the wallpaper in the cool directional key light ---- */
  const propColliders = [];
  {
    const woodSeatMat = new THREE.MeshStandardMaterial({ color: 0xb8782c, roughness: 0.56, metalness: 0.0, envMapIntensity: 0.22 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8b8f8c, roughness: 0.36, metalness: 0.72, envMapIntensity: 0.55 });
    const makeSchoolChair = () => {
      const c = new THREE.Group();
      const seat = new THREE.Mesh(roundedBoxGeo(0.42, 0.035, 0.40, 0.012, 1), woodSeatMat); seat.position.set(0, 0.45, 0.0); c.add(seat);
      const back = new THREE.Mesh(roundedBoxGeo(0.42, 0.34, 0.03, 0.010, 1), woodSeatMat); back.position.set(0, 0.80, -0.195); back.rotation.x = -0.08; c.add(back);
      for (const [lx, lz] of [[-0.19, 0.17], [0.19, 0.17], [-0.19, -0.17], [0.19, -0.17]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.45, 8), steelMat); leg.position.set(lx, 0.225, lz); c.add(leg);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8), steelMat); foot.position.set(lx, 0.01, lz); c.add(foot);
      }
      for (const lx of [-0.19, 0.19]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.40, 8), steelMat); post.position.set(lx, 0.65, -0.185); c.add(post); }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.40, 8), steelMat); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.16, 0.17); c.add(bar);
      c.traverse((o) => { if (o.isMesh) { o.castShadow = full; o.receiveShadow = true; } });
      return c;
    };
    const makeFoldingChair = () => {
      const c = new THREE.Group();
      const pad = new THREE.Mesh(roundedBoxGeo(0.40, 0.045, 0.38, 0.012, 1), new THREE.MeshStandardMaterial({ color: 0x6c4a2a, roughness: 0.62, envMapIntensity: 0.2 })); pad.position.set(0, 0.46, 0); c.add(pad);
      const backPad = new THREE.Mesh(roundedBoxGeo(0.40, 0.26, 0.035, 0.012, 1), new THREE.MeshStandardMaterial({ color: 0x6c4a2a, roughness: 0.62, envMapIntensity: 0.2 })); backPad.position.set(0, 0.82, -0.19); backPad.rotation.x = -0.12; c.add(backPad);
      for (const sx of [-0.18, 0.18]) {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8), steelMat); a.position.set(sx, 0.43, 0.16); a.rotation.x = 0.26; c.add(a);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.64, 8), steelMat); b.position.set(sx, 0.44, -0.15); b.rotation.x = -0.24; c.add(b);
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.80, 8), steelMat); p.position.set(sx, 0.72, -0.19); c.add(p);
      }
      c.traverse((o) => { if (o.isMesh) { o.castShadow = full; o.receiveShadow = true; } });
      return c;
    };
    const makeBoxStack = () => {
      const c = new THREE.Group();
      const cardMat = new THREE.MeshStandardMaterial({ map: tex.cardboard, roughness: 0.88, envMapIntensity: 0.10, color: 0xb9ac93 });
      const b1 = new THREE.Mesh(roundedBoxGeo(0.66, 0.46, 0.50, 0.02, 2), cardMat); b1.position.set(0, 0.23, 0); b1.rotation.y = 0.12; c.add(b1);
      const b2 = new THREE.Mesh(roundedBoxGeo(0.54, 0.38, 0.42, 0.02, 2), cardMat); b2.position.set(0.05, 0.65, -0.03); b2.rotation.y = -0.22; c.add(b2);
      const b3 = new THREE.Mesh(roundedBoxGeo(0.40, 0.26, 0.34, 0.016, 1), cardMat); b3.position.set(-0.38, 0.13, 0.30); b3.rotation.y = 0.5; c.add(b3);
      c.traverse((o) => { if (o.isMesh) { o.castShadow = full; o.receiveShadow = true; } });
      return c;
    };
    const propSpecs = [
      { make: makeSchoolChair, x: 1.93, z: -3.12, ry: -Math.PI / 2 + 0.16, col: [1.60, 2.08, -3.50, -2.76] },
      { make: makeSchoolChair, x: -6.02, z: -9.2, ry: Math.PI / 2 - 0.14, col: [-6.34, -5.72, -9.58, -8.84] },
      { make: makeFoldingChair, x: -6.0, z: -17.25, ry: Math.PI / 2 + 0.22, col: [-6.33, -5.68, -17.62, -16.9] },
      { make: makeBoxStack, x: 1.66, z: -18.95, ry: 0, col: [1.22, 2.08, -19.45, -18.4] },
    ];
    for (const sp of propSpecs) {
      const m = sp.make(); m.position.set(sp.x, 0, sp.z); m.rotation.y = sp.ry; group.add(m);
      propColliders.push({ x1: sp.col[0], x2: sp.col[1], z1: sp.col[2], z2: sp.col[3] });
    }
    lobbyStats.props = propSpecs.length;
  }
  /* keep the props solid for the player (small foot-prints hugging the walls) */
  for (const c of propColliders) COLL.push(c);

  /* ---- ②④ LOW-KEY + VOLUMETRIC FOG: broken ceiling tiles leak cool moon shafts into the dark runs;
   * each shaft = 2 crossed depth-faded additive quads + dark ceiling gap + opening glow + floor light pool ---- */
  const shaftMats = [];
  {
    const shaftDefs = [
      { top: [0.78, 2.98, -4.95], bot: [0.05, 0.03, -3.85], w: 0.95, color: [0.42, 0.66, 0.78], op: 0.62 },
      { top: [-0.86, 2.98, -8.55], bot: [-0.25, 0.03, -7.65], w: 0.90, color: [0.40, 0.64, 0.76], op: 0.56 },
      { top: [-4.95, 2.98, -8.55], bot: [-4.35, 0.03, -7.75], w: 0.88, color: [0.40, 0.64, 0.76], op: 0.52 },
      { top: [-0.60, 2.98, -16.35], bot: [0.05, 0.03, -15.60], w: 0.90, color: [0.36, 0.78, 0.56], op: 0.56 },
      { top: [-5.00, 2.98, -17.90], bot: [-4.45, 0.03, -17.05], w: 0.90, color: [0.36, 0.78, 0.56], op: 0.50 },
    ];
    const gapMat = new THREE.MeshBasicMaterial({ color: 0x04070a });
    const patchGeo = new THREE.PlaneGeometry(1, 1); patchGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < shaftDefs.length; i++) {
      const d = shaftDefs[i];
      const top = new THREE.Vector3(...d.top), bot = new THREE.Vector3(...d.bot);
      const mat = makeShaftMat(d.color, d.op, 0.056, 1.3 + i * 2.1);
      addLightShaft(group, mat, top, bot, d.w);
      shaftMats.push(mat);
      const gap = new THREE.Mesh(new THREE.PlaneGeometry(d.w * 0.86, d.w * 0.86), gapMat);
      gap.rotation.x = Math.PI / 2; gap.position.set(d.top[0], 2.985, d.top[2]); group.add(gap);
      const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: new THREE.Color().setRGB(d.color[0] * 1.35, d.color[1] * 1.35, d.color[2] * 1.35), transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      gs.scale.set(d.w * 1.9, d.w * 1.9, 1); gs.position.set(d.top[0], 2.9, d.top[2]); gs.renderOrder = 4; group.add(gs);
      const patch = new THREE.Mesh(patchGeo, new THREE.MeshBasicMaterial({ map: tex.glow, color: new THREE.Color().setRGB(d.color[0], d.color[1], d.color[2]), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      patch.scale.set(d.w * 2.7, 1, d.w * 2.7); patch.position.set(d.bot[0], 0.042, d.bot[2]); patch.renderOrder = 4; group.add(patch);
    }
    lobbyStats.shafts = shaftDefs.length;
  }

  /* ---- ④ low-lying corridor mist + dust motes drifting through the beams ---- */
  const lobbyMists = [];
  {
    const specsM = [[0.0, -1.2, 4.8, 1.35], [0.15, -4.3, 4.6, 1.6], [-0.1, -8.3, 4.4, 1.6], [-4.5, -12.4, 4.4, 1.5], [-4.6, -17.3, 4.8, 1.6], [0.0, -17.1, 4.6, 1.5], [6.2, 0.5, 4.6, 1.4], [-6.2, -2.0, 4.4, 1.4]];
    const rngM = mulberry32(1919);
    for (let i = 0; i < specsM.length; i++) {
      const [mx, mz, sx, sy] = specsM[i];
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.mist, color: hdr(0.55, 0.74, 0.82), transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      sp.scale.set(sx, sy, 1); sp.position.set(mx, 0.44, mz); sp.renderOrder = 3; group.add(sp);
      lobbyMists.push({ sp, bx: mx, bz: mz, ph: rngM() * 6.28, base: 0.055 + rngM() * 0.045 });
    }
  }
  const lobbyMotes = { n: 90, arr: [] };
  {
    const rngP = mulberry32(7374);
    const pos = new Float32Array(lobbyMotes.n * 3);    for (let i = 0; i < lobbyMotes.n; i++) {
      pos[i * 3] = (rngP() - 0.5) * 4.0; pos[i * 3 + 1] = 0.2 + rngP() * 2.7; pos[i * 3 + 2] = -11 + rngP() * 11.5;
      lobbyMotes.arr.push({ vx: (rngP() - 0.5) * 0.035, vy: 0.008 + rngP() * 0.03, vz: (rngP() - 0.5) * 0.035, ph: rngP() * TAU });
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    lobbyMotes.geo = geo;
    const mat = new THREE.PointsMaterial({ map: tex.glow, color: hdr(0.72, 0.95, 1.0), size: 0.022, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, fog: false });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = full; group.add(pts);
  }

  /* ---- ⑤ WETNESS: standing-water sheets over the flooded corridor sections with a real-time planar
   * mirror pass (engine.renderReflection) — lights, doors and the Observer silhouette shimmer on the water ---- */
  const PUDDLE_VERT = /* glsl */`
uniform mat4 uReflectMatrix;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vReflUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vReflUv = uReflectMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
  const PUDDLE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tReflect;
uniform float uHasReflect;
uniform float uTime;
uniform vec3 uTint;
uniform vec3 uSkyTint;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vReflUv;
float hash21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.56); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm3(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(7.1, 3.3); a *= 0.5; } return s; }
void main() {
  vec2 p = vWorld.xz;
  /* organic puddle mask: big blobs + fine break-up at the edges (cheap 3-octave fbm: mobile/software friendly) */
  float m = fbm3(p * 0.72 + vec2(3.2, 7.1)) * 0.76 + vnoise(p * 2.6 + vec2(11.0, -4.0)) * 0.24;
  float mask = smoothstep(0.315, 0.465, m);
  /* fade at the sheet borders so the wet floor never shows a straight rectangle edge */
  float bx = smoothstep(0.0, 0.045, vUv.x) * smoothstep(1.0, 0.955, vUv.x);
  float bz = smoothstep(0.0, 0.035, vUv.y) * smoothstep(1.0, 0.965, vUv.y);
  mask *= bx * bz;
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
  /* slow ripple slopes on the shallow water */
  float rx = (sin(p.x * 4.1 + uTime * 0.9) + sin(p.y * 5.3 - uTime * 0.7 + p.x * 1.7) * 0.8) * 0.5;
  float rz = (cos(p.y * 4.7 + uTime * 0.8) + cos(p.x * 5.9 - uTime * 0.6 + p.y * 1.3) * 0.8) * 0.5;
  vec3 refl;
  float hasR = step(0.5, uHasReflect);
  if (uHasReflect > 0.5) {
    vec2 ruv = vReflUv.xy / max(vReflUv.w, 1e-4);
    ruv += vec2(rx, rz) * 0.0055;
    refl = texture2D(tReflect, clamp(ruv, vec2(0.002), vec2(0.998))).rgb;
  } else {
    /* fallback (software/low-power path): just a faint dark-glossy sheen, never a bright sheet */
    refl = uSkyTint * 0.42;
  }
  vec3 col = mix(uTint, refl, hasR * clamp(0.30 + fres * 0.66, 0.0, 0.92));
  col += uSkyTint * 0.06 * (0.25 + fres) * hasR;
  float alpha = mask * mix(0.30 + 0.22 * fres, 0.34 + 0.56 * fres, hasR);
  float d = length(vWorld - cameraPosition);
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0) * 0.45);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
  let reflection = null;
  let puddleUniforms = null;
  {
    puddleUniforms = {
      uTime: { value: 0 }, tReflect: { value: null }, uHasReflect: { value: 0 },
      uReflectMatrix: { value: new THREE.Matrix4() },
      uTint: { value: new THREE.Color(0x0a0e0f) },
      uSkyTint: { value: new THREE.Color().setRGB(0.16, 0.22, 0.24) },
      uFogColor: { value: new THREE.Color(0x564f39) },
      uFogDensity: { value: 0.056 },
    };
    const wetMeshes = [];
    const mkPuddle = (x1, x2, z1, z2) => {
      const geo = new THREE.PlaneGeometry(x2 - x1, z2 - z1);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.ShaderMaterial({
        uniforms: puddleUniforms, vertexShader: PUDDLE_VERT, fragmentShader: PUDDLE_FRAG,
        transparent: true, depthWrite: false, side: THREE.FrontSide,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set((x1 + x2) / 2, 0.024, (z1 + z2) / 2);
      m.renderOrder = 3;
      group.add(m); wetMeshes.push(m);
      return m;
    };
    mkPuddle(-2.16, 2.16, -10.94, -0.15);
    mkPuddle(-6.48, 2.16, -19.72, -15.48);
    if (opts.reflect) {
      const rt = new THREE.WebGLRenderTarget(640, 360, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
        type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
      });
      puddleUniforms.tReflect.value = rt.texture;
      puddleUniforms.uHasReflect.value = 1.0;
      reflection = {
        rt, mesh: wetMeshes[0], hide: wetMeshes, planeY: 0.024,
        textureMatrix: puddleUniforms.uReflectMatrix.value,
        virtualCamera: new THREE.PerspectiveCamera(), origin,
      };
    }
    lobbyStats.puddles = wetMeshes.length;
  }

  /* ---- ⑦ TRIGGER VOLUMES: four invisible proximity volumes along the spawn→exit route; walking into one
   * swings the neighbouring side-room door open with a creak while cold light, beam and mist pour out ---- */
  const triggers = [];
  let doorLight = null;
  {
    const WDOOR = 0.94, HDOOR = 2.04;
    const woodFrame = new THREE.MeshStandardMaterial({ color: 0x5d3f22, roughness: 0.58, metalness: 0.0, envMapIntensity: 0.25 });
    const woodDoorMat = new THREE.MeshStandardMaterial({
      map: tex.door.map, normalMap: tex.door.normal, normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0x9a6b3d, roughness: 0.60, metalness: 0.0, envMapIntensity: 0.22,
    });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc79a45, roughness: 0.3, metalness: 0.85, envMapIntensity: 0.7 });
    const portalMat = new THREE.MeshBasicMaterial({ map: tex.doorwayGlow, color: hdr(0.62, 0.86, 0.98), toneMapped: false });
    const addDoor = (label, wallX, wallZ, rotY, trigX, trigZ, trigR, targetAngle) => {
      const g = new THREE.Group();
      g.position.set(wallX, 0, wallZ); g.rotation.y = rotY;
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.075, HDOOR + 0.08, 0.09), woodFrame); jambL.position.set(-(WDOOR / 2 + 0.0375), (HDOOR + 0.08) / 2, 0.02);
      const jambR = jambL.clone(); jambR.position.x = WDOOR / 2 + 0.0375;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(WDOOR + 0.20, 0.085, 0.10), woodFrame); lintel.position.set(0, HDOOR + 0.042, 0.025);
      const casL = new THREE.Mesh(new THREE.BoxGeometry(0.055, HDOOR + 0.22, 0.12), woodFrame); casL.position.set(-(WDOOR / 2 + 0.145), (HDOOR + 0.22) / 2, 0.035);
      const casR = casL.clone(); casR.position.x = WDOOR / 2 + 0.145;
      const casT = new THREE.Mesh(new THREE.BoxGeometry(WDOOR + 0.36, 0.06, 0.12), woodFrame); casT.position.set(0, HDOOR + 0.165, 0.035);
      g.add(jambL, jambR, lintel, casL, casR, casT);
      /* cold lit room behind the door (revealed as the panel swings) */
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(WDOOR + 0.02, HDOOR + 0.02), portalMat);
      portal.position.set(0, HDOOR / 2, 0.008); g.add(portal);
      /* hinged panel: pivot on the left hinge edge, swings out into the corridor (negative Y) */
      const pivot = new THREE.Group(); pivot.position.set(-WDOOR / 2, 0, 0.045);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(WDOOR, HDOOR, 0.052), woodDoorMat);
      panel.position.set(WDOOR / 2, HDOOR / 2, 0.03); panel.castShadow = full; panel.receiveShadow = true; pivot.add(panel);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.008), brass); plate.position.set(WDOOR - 0.12, 1.0, 0.058); pivot.add(plate);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.022, 0.03), brass); lever.position.set(WDOOR - 0.165, 1.01, 0.075); pivot.add(lever);
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.42), new THREE.MeshBasicMaterial({ color: 0x0b1116 }));
      slot.position.set(WDOOR / 2, 1.52, 0.058); pivot.add(slot);
      g.add(pivot);
      /* room-number plate above the door */
      const rpTex = tex.roomPlate[label] || tex.roomPlate['3-2'];
      const plateMat = new THREE.MeshStandardMaterial({ map: rpTex, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveMap: rpTex, emissiveIntensity: 0.07 });
      const num = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.20), plateMat); num.position.set(0.05, HDOOR + 0.34, 0.02); g.add(num);
      /* light, halo, floor spill, door beam and mist (all scale with how far the door has swung).
       * One shared point light is repositioned to the most recently opened door to keep the light count low. */
      const lx = wallX + Math.sin(rotY) * 1.05, lz = wallZ + Math.cos(rotY) * 1.05;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.72, 1.05, 1.18), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      glow.scale.set(2.2, 2.8, 1); glow.position.set(0, 1.25, 0.3); glow.renderOrder = 4; g.add(glow);
      const spillMat = new THREE.MeshBasicMaterial({ map: tex.glow, color: hdr(0.62, 0.95, 1.05), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
      const spill = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.6), spillMat);
      spill.rotation.x = -Math.PI / 2; spill.position.set(0, 0.034, 1.05); spill.renderOrder = 4; g.add(spill);
      const shaftMat = makeShaftMat([0.62, 0.92, 1.0], 0.0, 0.056, 3.7);
      addLightShaft(g, shaftMat, new THREE.Vector3(0, HDOOR * 0.98, 0.25), new THREE.Vector3(0.1, 0.02, 1.7), WDOOR * 1.05);
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.mist, color: hdr(0.72, 0.95, 1.02), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mist.scale.set(2.1, 1.5, 1); mist.position.set(0, 0.55, 0.95); mist.renderOrder = 4; g.add(mist);
      group.add(g);
      triggers.push({
        id: `door-${label}`, x: trigX, z: trigZ, r: trigR, triggered: false, lx, lz,
        angle: 0, targetAngle, pivot, glow, spillMat, shaftMat, mist,
        seed: triggers.length * 1.7,
      });
    };
    /* wall-face positions: corridor-side face of the wall box (±0.12) + 12 mm proud */
    addDoor('3-1', -2.2 + WTH / 2 + 0.012, -4.25, Math.PI / 2, 0.05, -4.0, 1.95, -1.16);
    addDoor('3-2', 2.2 - WTH / 2 - 0.012, -8.75, -Math.PI / 2, 0.10, -8.4, 1.85, -1.22);
    addDoor('3-3', -2.2 - WTH / 2 - 0.012, -13.15, -Math.PI / 2, -4.35, -13.0, 1.90, -1.18);
    addDoor('3-4', -6.6 + WTH / 2 + 0.012, -17.55, Math.PI / 2, -4.45, -17.3, 1.90, -1.20);
    doorLight = new THREE.PointLight(0x9fe3ff, 0, 9.5, 2); doorLight.position.set(0, 1.55, 0); group.add(doorLight);
    lobbyStats.triggers = triggers.length;
  }
  function resetTriggers() {
    for (const tr of triggers) {
      tr.triggered = false; tr.angle = 0; tr.pivot.rotation.y = 0;
      tr.glow.material.opacity = 0; tr.spillMat.opacity = 0;
      tr.shaftMat.uniforms.uOpacity.value = 0; tr.mist.material.opacity = 0; tr.eased = 0;
    }
    if (doorLight) doorLight.intensity = 0;
  }

  /* ---- observer spots (dead ends + deep cells) ---- */
  const observerSpots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const walls = (N[r][c] ? 1 : 0) + (S[r][c] ? 1 : 0) + (E[r][c] ? 1 : 0) + (W[r][c] ? 1 : 0);
    if (dist[r][c] >= 2 && (walls >= 3 || dist[r][c] >= 9)) observerSpots.push({ x: cellX(c), z: cellZ(r) });
  }

  /* ---- update ---- */
  let nextEvent = 3.2, lightAcc = 0;
  function update(dt, t, ctx) {
    // light-pool assignment (6 nearest LIT ceiling troffers — dead troffers stay dark)
    lightAcc += dt;
    if (lightAcc > 0.15) {
      lightAcc = 0;
      const px = ctx.px, pz = ctx.pz;
      const sorted = panels.filter((p) => p.lit && p.k > 0).sort((a, b) => {
        const da = (a.x - px) * (a.x - px) + (a.z - pz) * (a.z - pz);
        const db = (b.x - px) * (b.x - px) + (b.z - pz) * (b.z - pz);
        return da - db;
      });
      for (let i = 0; i < ctx.poolLights.length; i++) {
        const L = ctx.poolLights[i], p = sorted[i];
        if (!p) { L.visible = false; continue; }
        L.visible = true;
        L.position.set(p.x, 1.95, p.z);
        L.intensity = 7.4 * p.k;
      }
    }
    // random fluorescent flicker event (lit panels only)
    if (t > nextEvent) {
      nextEvent = t + 1.1 + Math.random() * 2.6;
      let best = null, bd = 1e9;
      for (const p of panels) {
        if (!p.lit) continue;
        const d = (p.x - ctx.px) ** 2 + (p.z - ctx.pz) ** 2;
        if (d < 28 * 28 && Math.random() < 0.35 && d < bd) { bd = d; best = p; }
      }
      if (best) { best.offUntil = t + 0.25 + Math.random() * 1.15; ctx.audio?.flickerBuzz?.(); }
    }
    for (const p of panels) {
      const k = !p.lit ? 0 : (t < p.offUntil ? ((Math.floor(t * 26 + p.seed) % 3) === 0 ? 1 : 0) : 1);
      if (k !== p.k) {
        p.k = k;
        panelMesh.setColorAt(p.idx, k ? ON_COL : OFF_COL);
        panelMesh.instanceColor.needsUpdate = true;
      }
    }
    // TV static
    if (tv) { tv.acc += dt; if (tv.acc > 0.11) { tv.acc = 0; tv.static.update(); } }

    /* v7 trigger volumes — walking through one creaks its side-room door open + pours cold light/mist out */
    if (ctx.mode === 'play') {
      for (const tr of triggers) {
        if (tr.triggered) continue;
        const dx = ctx.px - tr.x, dz = ctx.pz - tr.z;
        if (dx * dx + dz * dz < tr.r * tr.r) {
          tr.triggered = true;
          const d = Math.hypot(dx, dz);
          ctx.audio?.sideDoorCreak?.(Math.max(0.45, 1.1 - d * 0.12));
        }
      }
    }
    let newest = null;
    for (const tr of triggers) {
      const target = tr.triggered ? tr.targetAngle : 0;
      tr.angle += (target - tr.angle) * Math.min(1, dt * 2.5);
      if (Math.abs(target - tr.angle) < 0.002) tr.angle = target;
      tr.pivot.rotation.y = tr.angle;
      const open = Math.min(1, Math.abs(tr.angle) / Math.abs(tr.targetAngle || 1));
      const eased = open * open * (3 - 2 * open);
      tr.eased = eased;
      if (eased > 0.001) newest = tr;
      tr.glow.material.opacity = 0.22 * eased * (0.90 + 0.10 * Math.sin(t * 2.3 + tr.seed));
      tr.spillMat.opacity = 0.28 * eased * (0.88 + 0.12 * Math.sin(t * 1.7 + tr.seed));
      tr.shaftMat.uniforms.uOpacity.value = 0.32 * eased;
      tr.shaftMat.uniforms.uTime.value = t;
      tr.mist.material.opacity = 0.40 * eased * (0.80 + 0.20 * Math.sin(t * 0.9 + tr.seed));
      tr.mist.position.z = 0.95 + 0.35 * eased + Math.sin(t * 0.35 + tr.seed) * 0.12;
      tr.mist.position.x = Math.sin(t * 0.27 + tr.seed * 2.0) * 0.22;
    }
    if (doorLight) {
      if (newest) {
        doorLight.position.set(newest.lx, 1.55, newest.lz);
        doorLight.intensity = 2.3 * newest.eased;
      } else doorLight.intensity = 0;
    }

    /* volumetric shafts breathe slowly */
    for (let i = 0; i < shaftMats.length; i++) {
      shaftMats[i].uniforms.uTime.value = t;
      shaftMats[i].uniforms.uOpacity.value = 0.50 * (0.88 + 0.12 * Math.sin(t * 0.45 + i * 1.7));
    }
    /* wet floor puddle sheet time */
    if (puddleUniforms) puddleUniforms.uTime.value = t;
    /* low mist drift */
    for (const m of lobbyMists) {
      m.sp.position.x = m.bx + Math.sin(t * 0.11 + m.ph) * 0.7;
      m.sp.position.z = m.bz + Math.cos(t * 0.08 + m.ph) * 0.5;
      m.sp.material.opacity = m.base * (0.75 + 0.25 * Math.sin(t * 0.31 + m.ph));
    }
    /* dust motes in the beams */
    if (full && lobbyMotes.geo) {
      const pa = lobbyMotes.geo.attributes.position;
      for (let i = 0; i < lobbyMotes.n; i++) {
        const mm = lobbyMotes.arr[i];
        let x = pa.getX(i) + (mm.vx + Math.sin(t * 0.4 + mm.ph) * 0.02) * dt;
        let y = pa.getY(i) + mm.vy * dt;
        let z = pa.getZ(i) + (mm.vz + Math.cos(t * 0.33 + mm.ph) * 0.02) * dt;
        if (y > 2.92) y = 0.15;
        if (x > 2.0) x = -2.0; else if (x < -2.0) x = 2.0;
        if (z > 0.4) z = -10.9; else if (z < -10.9) z = 0.4;
        pa.setXYZ(i, x, y, z);
      }
      pa.needsUpdate = true;
    }
  }

  return {
    id: 0, kicker: 'LEVEL 0', name: '노란 복도', sub: 'THE LOBBY',
    origin, group, colliders: COLL, surface: 'carpet', eyeY: EYE,
    spawn: { x: cellX(START.c), z: cellZ(START.r), yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: -HALF + 0.95, r: 2.5, group: doorGroup, sign },
    observerSpots, observerY: 0.02, envMap: null, sun, reflection,
    triggers, resetTriggers, stats: lobbyStats,
    fog: { color: 0x544d38, density: 0.056, viewDist: 34 },
    bg: 0x2a2618, exposure: 1.12,
    grade: {
      contrast: 1.08, sat: 0.92, gain: [1.03, 0.99, 0.86], lift: [0.043, 0.044, 0.041],
      shadowTint: [0.002, 0.004, 0.010], highTint: [0.008, 0.006, 0.003],
      /* v7 split toning — teal-green shadows × warm amber lights (the reel's film look) */
      split: 0.62, splitS: [0.72, 1.02, 1.15], splitH: [1.13, 1.01, 0.77],
      barrel: 0.020, ca: 0.22, grain: 0.034, vignette: 0.16, scan: 0.005,
      bloom: 0.060, threshold: 1.55, knee: 0.28,
      halation: 0.010, breath: 0.35, sCurve: 0.12,
      toe: 0.0, hiDesat: 0.18, soft: 0.035, roll: 0.78,
    },
    update,
    debug: { picks, dist, N, S, E, W, HALF, CELL },
  };
}

/* ====================================================================== */
/*  ZONE 1 · LEVEL 37 — POOLROOMS (*Pools* style)                          */
/* ====================================================================== */
const WATER_COMMON = `
float waveH(vec2 p, float t){
  return sin(p.x*1.1 + p.y*0.6 + t*1.15)*0.030
       + sin(p.x*-0.7 + p.y*1.3 + t*0.9)*0.022
       + sin(p.x*2.1 - p.y*1.7 + t*1.7)*0.011
       + sin(p.x*0.35 + p.y*0.28 - t*0.5)*0.045;
}
`;
const WATER_VERT = `
uniform float uTime;
uniform mat4 uReflectMatrix;
varying vec3 vWorld;
varying vec3 vPos;
varying vec4 vReflUv;
${WATER_COMMON}
void main(){
  vec3 p = position;
  p.y += waveH(p.xz, uTime) + 0.32;
  vPos = p;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vReflUv = uReflectMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const WATER_FRAG = `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uSunCol;
uniform vec3 uAbsorb;
uniform sampler2D tReflect;
uniform float uHasReflect;
varying vec3 vWorld;
varying vec3 vPos;
varying vec4 vReflUv;
${WATER_COMMON}
vec3 waveNormal(vec2 p, float t){
  float e = 0.045;
  float h = waveH(p, t);
  float hx = waveH(p + vec2(e, 0.0), t);
  float hz = waveH(p + vec2(0.0, e), t);
  return normalize(vec3(-(hx - h)/e, 1.0, -(hz - h)/e));
}
/* second octave — fine capillary ripples that catch the skylight (Gemini ③) */
float rippleH(vec2 p, float t){
  return sin(p.x*4.7 + p.y*1.3 + t*2.3)*0.0045
       + sin(p.x*-2.9 + p.y*5.1 - t*2.0)*0.0038
       + sin((p.x+p.y)*7.3 + t*3.1)*0.0016;
}
vec3 waterNormal(vec2 p, float t){
  float e = 0.035;
  float h = waveH(p, t) + rippleH(p, t);
  float hx = waveH(p + vec2(e, 0.0), t) + rippleH(p + vec2(e, 0.0), t);
  float hz = waveH(p + vec2(0.0, e), t) + rippleH(p + vec2(0.0, e), t);
  return normalize(vec3(-(hx - h)/e, 1.0, -(hz - h)/e));
}
void main(){
  vec3 n = waterNormal(vWorld.xz, uTime);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(n, V), 0.0);
  /* Schlick fresnel, water F0 = 0.02 (IOR 1.333) */
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  fres = clamp(fres, 0.03, 0.88);
  vec3 R = reflect(-V, n);
  R.y = abs(R.y);
  vec3 L = normalize(uSunDir);

  /* sky gradient reflection (v5: muted desaturated teal-grey, no cyan neon) */
  vec3 skyCol = mix(vec3(0.22, 0.36, 0.38), uSky * 0.62, smoothstep(0.0, 0.75, R.y));
  /* procedural skylight reflection (fallback when planar reflection is off, and a subtle brightener otherwise) */
  float tHit = (8.66 - vWorld.y) / max(R.y, 0.06);
  vec2 hp = vWorld.xz + R.xz * tHit;
  float inX = 1.0 - smoothstep(1.7, 2.15, abs(hp.x));
  float inZ = 0.0;
  for (int i = 0; i < 4; i++) {
    float zc = -15.0 + float(i) * 10.0;
    inZ = max(inZ, 1.0 - smoothstep(2.45, 3.05, abs(hp.y - zc)));
  }
  float skyMask = inX * inZ * smoothstep(0.02, 0.18, R.y);
  skyCol += vec3(0.95, 0.97, 0.94) * skyMask * 1.25;

  /* ---- planar mirror reflection (v6): half-res target rendered from the mirrored camera below the water line.
   * Dual-octave wave slopes distort the projected UV so arches, columns, frosted windows & skylights
   * wobble over the ripples; fresnel-weighted, never a hard chrome mirror. ---- */
  vec3 reflCol = skyCol;
  if (uHasReflect > 0.5) {
    vec2 ruv = vReflUv.xy / max(vReflUv.w, 1e-4);
    float ce = 0.03;
    float rx = (rippleH(vWorld.xz + vec2(ce, 0.0), uTime) - rippleH(vWorld.xz - vec2(ce, 0.0), uTime)) / (2.0 * ce);
    float rz = (rippleH(vWorld.xz + vec2(0.0, ce), uTime) - rippleH(vWorld.xz - vec2(0.0, ce), uTime)) / (2.0 * ce);
    ruv += n.xz * 0.14 + vec2(rx, rz) * 0.34;
    float inb = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
    vec3 refl = texture2D(tReflect, clamp(ruv, vec2(0.001), vec2(0.999))).rgb;
    reflCol = mix(skyCol, refl, inb);
    /* light that bounces off the reflected sky/skylights lifts the body color a touch */
    reflCol += skyCol * 0.05;
  }

  /* sun specular — restrained high-gloss glint (v5: 1.4 instead of 4.0 so the pool does not blow out) */
  float sd = max(dot(R, L), 0.0);
  float spec = pow(sd, 256.0) * 2.2 + pow(sd, 40.0) * 0.22 + pow(sd, 8.0) * 0.035;
  float ripples = sin(vWorld.x*3.1 + uTime*1.05 + sin(vWorld.z*2.3 + uTime*0.5)*1.7)
                * sin(vWorld.z*3.7 - uTime*0.8 + sin(vWorld.x*1.9 + 0.4)*1.5);
  float glint = smoothstep(0.86, 1.0, ripples);

  /* Beer-Lambert depth absorption — red absorbed first (Gemini: vec3(0.85, 0.22, 0.14)) */
  float shade = 0.5 + 0.5*sin(vWorld.x*0.35 + vWorld.z*0.27 + uTime*0.2);
  vec3 base = mix(uDeep, uShallow, 0.14 + 0.30*shade + 0.42*ndv);
  vec3 trans = exp(-uAbsorb * (0.40 + 0.65 * shade));
  vec3 body = base * clamp(trans * 1.35, 0.30, 1.0);

  float reflMix = clamp(fres * 1.58 + 0.045, 0.0, 0.92);
  vec3 col = mix(body, reflCol, reflMix);
  col += uSunCol * (spec + glint * (0.025 + 0.18 * fres));
  float alpha = mix(0.32, 0.96, reflMix) + glint * 0.05;
  if (uHasReflect > 0.5) alpha = max(alpha, smoothstep(0.25, 0.05, R.y) * 0.0 + alpha);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.985));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* world-space caustics + wet waterline injected into the standard tile materials
   (zero extra draw calls: floor, perimeter walls, arch panels and columns all pick it up) */
const CAUSTIC_GLSL = `
uniform sampler2D uCausticTex;
uniform float uTime;
uniform vec3 uCausticCol;
uniform float uCausticStr;
float poolCaustic(vec2 p, float t) {
  float a = texture2D(uCausticTex, p * 0.92 + vec2(t * 0.016, t * 0.010)).g;
  float b = texture2D(uCausticTex, mat2(0.8, -0.6, 0.6, 0.8) * p * 1.37 + vec2(-t * 0.013, t * 0.017)).g;
  float c = texture2D(uCausticTex, mat2(0.6, 0.8, -0.8, 0.6) * p * 0.57 + vec2(t * 0.009, -t * 0.011)).g;
  return pow(a * b, 0.8) * 1.6 + c * 0.28 * (a + b) * 0.5;
}
`;
let poolFxKey = 0;
function addPoolWaterFX(mat, shared) {
  const key = `pool-water-fx-${++poolFxKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCausticTex = shared.uCausticTex;
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uCausticCol = shared.uCausticCol;
    shader.uniforms.uCausticStr = shared.uCausticStr;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPWPos;\nvarying vec3 vPWNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvPWNormal = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPWPos;\nvarying vec3 vPWNormal;\n${CAUSTIC_GLSL}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        /*LMK_ROUGH*/
        float poolWallWet = smoothstep(0.30, 0.88, vPWPos.y + 0.07 * sin(vPWPos.x * 2.7 + vPWPos.z * 2.1));
        float poolFloorMul = mix(0.70, 1.0, smoothstep(0.0, 0.30, vPWPos.y));
        diffuseColor.rgb *= mix(0.50, 1.0, poolWallWet) * poolFloorMul;
        roughnessFactor *= mix(0.30, 1.0, smoothstep(0.30, 1.05, vPWPos.y));
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        /*LMK_EMIS*/
        {
          float wy = vPWPos.y;
          float wallMask = smoothstep(0.08, 0.34, wy) * (1.0 - smoothstep(1.15, 2.0, wy));
          float floorMask = 1.0 - smoothstep(0.04, 0.30, wy);
          float cm = wallMask * 0.36 + floorMask;
          if (cm > 0.001) {
            vec2 cpp = (abs(vPWNormal.y) > 0.5) ? vPWPos.xz : vec2(vPWPos.x + vPWPos.z, wy);
            float ca = poolCaustic(cpp * 0.105, uTime);
            totalEmissiveRadiance += uCausticCol * ca * min(cm, 1.0) * uCausticStr;
          }
        }
      `);
  };
  mat.customProgramCacheKey = () => 'pool-water-fx-v1';
  return mat;
}

function buildPool(tex, opts = {}) {
  const full = !opts.soft;
  const origin = new THREE.Vector3(220, 0, 0);
  const group = new THREE.Group(); group.name = 'zone1'; group.position.copy(origin);
  const COLL = [];
  const H = 7.5, XW = 13, ZL = 24;
  const TU = 1.0; // photo tile texture covers 1.0 m (10 cm mosaic on walls, 5 cm on floor)
  const poolStats = { decals: 0 };

  const shared = {
    uCausticTex: { value: tex.caustic },
    uTime: { value: 0 },
    uCausticCol: { value: new THREE.Color().setRGB(0.52, 0.84, 0.78) },
    uCausticStr: { value: 0.195 },
  };

  /* ---- photoreal glazed ceramic (AI mosaic photo + tangent normal + roughness + caustic/wet FX + macro FX)
   * v5 — matched to the Gemini Pro target: deep, muted sea-green/grey-teal tile (much darker than the pale aqua photo),
   * heavy relief on the mosaics; so the hall reads like a real indoor pool, not neon cyan. ---- */
  const wallMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolWall.map, normalMap: tex.poolWall.normal, normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: tex.poolWall.rough, roughness: 1.0, metalness: 0.0, color: 0x94aea7, envMapIntensity: 0.36,
  }), shared);
  const floorMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolFloor.map, normalMap: tex.poolFloor.normal, normalScale: new THREE.Vector2(1.20, 1.20),
    roughnessMap: tex.poolFloor.rough, roughness: 1.0, metalness: 0.0, color: 0x86a49e, envMapIntensity: 0.32,
  }), shared);
  const ceilMat = new THREE.MeshStandardMaterial({
    map: tex.poolCeil.map, normalMap: tex.poolCeil.normal, normalScale: new THREE.Vector2(1.30, 1.30),
    roughnessMap: tex.poolCeil.rough, roughness: 1.0, metalness: 0.0, color: 0x6a7c78, emissive: 0x2c4240, emissiveIntensity: 0.36, envMapIntensity: 0.10,
  });
  const colMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolCol.map, normalMap: tex.poolCol.normal, normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: tex.poolCol.rough, roughness: 1.0, metalness: 0.0, color: 0x95aaa0, envMapIntensity: 0.30,
  }), shared);
  const archMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolWall.map, normalMap: tex.poolWall.normal, normalScale: new THREE.Vector2(1.50, 1.50),
    roughnessMap: tex.poolWall.rough, roughness: 1.0, metalness: 0.0, color: 0xa0b5ac, envMapIntensity: 0.34,
  }), shared);
  /* world-space macro breakup + contact AO + cool water bounce (stacked on the pool caustic FX)
   * v6 — grime runnels from the damp ceiling & waterline, mossy damp staining, stronger vertical streak breakup */
  const poolGrime = `
    /* vertical damp runnels running down the tiled walls & columns */
    float sy = mp.y;
    float st1 = mwFbm(vec2((mp.x + mp.z) * 0.80, sy * 0.15));
    float st2 = mwFbm(vec2((mp.x - mp.z) * 2.2 + 4.0, sy * 0.38) + 3.0);
    float dampTop = smoothstep(7.6, 2.2, sy) * (1.0 - smoothstep(0.30, 1.3, sy) * 0.0);
    float run1 = smoothstep(0.50, 0.78, st1) * dampTop;
    diffuseColor.rgb *= 1.0 - 0.30 * run1;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.70, 0.86, 0.78), smoothstep(0.52, 0.80, st2) * 0.50);
    /* damp waterline band: darker + slightly mossy just above the water (0.35..1.5 m) */
    float dampLow = 1.0 - smoothstep(0.35, 1.55, sy + 0.16 * (st1 - 0.5));
    diffuseColor.rgb *= mix(1.0, 0.66, dampLow);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.90, 0.80), dampLow * 0.55);
  `;
  const poolMacro = {
    origin: [220, 0], height: H, aoFloor: 0.62, aoFloorSpan: 0.85, aoCeil: 0.74, aoCeilSpan: 1.0,
    freq: 0.24, macro: 0.86, tintA: [0.80, 0.92, 0.94], tintB: [1.04, 1.02, 0.92],
    damp: 1.0, dampFreq: 0.15, roughVar: 0.20,
    bounceColor: [0.42, 0.72, 0.74], bounce: 0.055, bounceSpan: 1.9,
    custom: poolGrime,
  };
  addMacroFX(wallMat, { ...poolMacro, tag: 'pool-wall' });
  addMacroFX(archMat, { ...poolMacro, tag: 'pool-arch' });
  addMacroFX(colMat, { ...poolMacro, tag: 'pool-col' });
  addMacroFX(floorMat, {
    tag: 'pool-floor', origin: [220, 0], height: 0,
    poolEdge: { x: XW, z: ZL, span: 1.4, strength: 0.62 },
    freq: 0.22, macro: 0.78, tintA: [0.80, 0.93, 0.93], tintB: [1.05, 1.02, 0.90],
    damp: 0.95, dampFreq: 0.13, roughVar: 0.24,
  });
  addMacroFX(ceilMat, {
    tag: 'pool-ceil', origin: [220, 0], height: 0,
    freq: 0.24, macro: 0.74, tintA: [0.82, 0.92, 0.94], tintB: [1.05, 1.02, 0.92],
    damp: 0.95, dampFreq: 0.16, roughVar: 0.18,
  });

  /* ---- floor ---- */
  {
    const geo = new THREE.PlaneGeometry(XW * 2, ZL * 2, 1, 1);
    geo.rotateX(-Math.PI / 2); scaleUV(geo, (XW * 2) / TU, (ZL * 2) / TU);
    const floor = new THREE.Mesh(geo, floorMat); floor.receiveShadow = true; group.add(floor);
  }
  /* ---- lane lines (deep teal tile strips under water) ---- */
  {
    const laneMat = new THREE.MeshBasicMaterial({ color: 0x1f8e9e, transparent: true, opacity: 0.30, depthWrite: false });
    for (const lx of [-4.6, 4.6]) {
      const g = new THREE.PlaneGeometry(0.35, 44); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, laneMat); m.position.set(lx, 0.015, 0); group.add(m);
    }
  }

  /* ---- wet waterline band (meniscus) on perimeter walls ---- */
  const wetMat = new THREE.MeshBasicMaterial({ map: tex.wetBand, color: 0x0d3a44, transparent: true, opacity: 0.78, depthWrite: false });
  {
    const bandH = 0.62, bandY = 0.32 + bandH / 2;
    const gNS = new THREE.PlaneGeometry(XW * 2, bandH);
    const gEW = new THREE.PlaneGeometry(ZL * 2, bandH);
    const bN = new THREE.Mesh(gNS, wetMat); bN.position.set(0, bandY, -ZL + 0.02); group.add(bN);
    const bS = new THREE.Mesh(gNS, wetMat); bS.position.set(0, bandY, ZL - 0.02); bS.rotation.y = Math.PI; group.add(bS);
    const bW = new THREE.Mesh(gEW, wetMat); bW.position.set(-XW + 0.02, bandY, 0); bW.rotation.y = Math.PI / 2; group.add(bW);
    const bE = new THREE.Mesh(gEW, wetMat); bE.position.set(XW - 0.02, bandY, 0); bE.rotation.y = -Math.PI / 2; group.add(bE);
  }

  /* ---- perimeter walls ---- */
  {
    const mk = (w, d, x, z, uvW) => {
      const geo = new THREE.BoxGeometry(w, H, d);
      scaleUV(geo, uvW / TU, H / TU);
      const m = new THREE.Mesh(geo, wallMat); m.position.set(x, H / 2, z);
      m.castShadow = true; m.receiveShadow = true; group.add(m);
    };
    mk(XW * 2 + 1.0, 0.5, 0, -ZL - 0.25, XW * 2 + 1.0);
    mk(XW * 2 + 1.0, 0.5, 0, ZL + 0.25, XW * 2 + 1.0);
    mk(0.5, ZL * 2 + 1.0, -XW - 0.25, 0, ZL * 2 + 1.0);
    mk(0.5, ZL * 2 + 1.0, XW + 0.25, 0, ZL * 2 + 1.0);
    COLL.push({ x1: -XW - 2, z1: -ZL - 2, x2: XW + 2, z2: -ZL });
    COLL.push({ x1: -XW - 2, z1: ZL, x2: XW + 2, z2: ZL + 2 });
    COLL.push({ x1: -XW - 2, z1: -ZL - 2, x2: -XW, z2: ZL + 2 });
    COLL.push({ x1: XW, z1: -ZL - 2, x2: XW + 2, z2: ZL + 2 });
  }

  /* ---- arcade: 2 rows of arch panels + columns (with 3D plinths, capitals, impost blocks, arch trim) ---- */
  const columnPos = [];
  const pierPos = [];
  {
    const BW = 3.0, OPEN = 2.0, SPRING = 4.0;
    const shape = new THREE.Shape();
    shape.moveTo(-BW, 0); shape.lineTo(-BW, H); shape.lineTo(BW, H); shape.lineTo(BW, 0);
    shape.lineTo(OPEN, 0); shape.lineTo(OPEN, SPRING);
    shape.absarc(0, SPRING, OPEN, 0, Math.PI, false);
    shape.lineTo(-OPEN, 0); shape.lineTo(-BW, 0);
    const archGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 2, curveSegments: 22 });
    archGeo.rotateY(Math.PI / 2);
    scaleUV(archGeo, 1 / TU, 1 / TU);
    const bayCenters = [-21, -15, -9, -3, 3, 9, 15, 21];
    /* v6 — chamfered column: extruded rounded square section so vertical edges catch a soft bevel highlight */
    const colGeo = roundedBoxGeo(1.12, 1.12, H, 0.065, 2);
    colGeo.rotateX(-Math.PI / 2);
    colGeo.computeVertexNormals();
    /* glazed ceramic trim material (plain, shares the pool wet / caustic FX) */
    const trimCeramic = addPoolWaterFX(new THREE.MeshStandardMaterial({ color: 0x93a59b, roughness: 0.38, metalness: 0.0, envMapIntensity: 0.45 }), shared);
    const trimWhite = addPoolWaterFX(new THREE.MeshStandardMaterial({ color: 0xb9beb4, roughness: 0.60, metalness: 0.0, envMapIntensity: 0.30 }), shared);
    const plinth1 = [], plinth2 = [], impost1 = [], impost2 = [], coping = [], jambs = [], arcs = [];
    const colBase1 = [], colBase2 = [], colCap1 = [], colCap2 = [];
    for (const sign of [-1, 1]) {
      const ax = sign * 8.5;
      for (const zc of bayCenters) {
        const m = new THREE.Mesh(archGeo, archMat);
        m.position.set(ax - 0.25, 0, zc);
        m.castShadow = true; m.receiveShadow = true;
        group.add(m);
        COLL.push({ x1: ax - 0.62, x2: ax + 0.62, z1: zc - 3.05, z2: zc - OPEN });
        COLL.push({ x1: ax - 0.62, x2: ax + 0.62, z1: zc + OPEN, z2: zc + 3.05 });
        pierPos.push([ax, zc - 2.5], [ax, zc + 2.5]);
        for (const sz of [-1, 1]) {
          const pz = zc + sz * 2.5;
          plinth1.push(composeM(ax, 0.05, pz, 0, 0, 0, 1.26, 0.30, 1.20));
          plinth2.push(composeM(ax, 0.36, pz, 0, 0, 0, 1.14, 0.32, 1.08));
          impost1.push(composeM(ax, SPRING - 0.19, pz, 0, 0, 0, 1.14, 0.22, 1.08));
          impost2.push(composeM(ax, SPRING + 0.065, pz, 0, 0, 0, 1.28, 0.13, 1.22));
          for (const sx of [-1, 1]) jambs.push(composeM(ax + sx * 0.28, SPRING / 2, zc + sz * OPEN, 0, 0, 0, 0.12, SPRING, 0.15));
        }
        for (const sx of [-1, 1]) arcs.push(composeM(ax + sx * 0.28, SPRING, zc, 0, Math.PI / 2, 0, 1, 1, 1));
        coping.push(composeM(ax, H + 0.09, zc, 0, 0, 0, 0.82, 0.18, 6.10));
      }
      for (let k = 0; k <= 8; k++) {
        const zb = -24 + k * 6;
        const col = new THREE.Mesh(colGeo, colMat); col.position.set(ax, H / 2, zb);
        col.castShadow = true; col.receiveShadow = true; group.add(col);
        colBase1.push(composeM(ax, 0.08, zb, 0, 0, 0, 1.56, 0.16, 1.56));
        colBase2.push(composeM(ax, 0.34, zb, 0, 0, 0, 1.40, 0.36, 1.40));
        colCap1.push(composeM(ax, 7.02, zb, 0, 0, 0, 1.40, 0.34, 1.40));
        colCap2.push(composeM(ax, H - 0.10, zb, 0, 0, 0, 1.58, 0.20, 1.58));
        columnPos.push([ax, zb]);
      }
    }
    addInstanced(group, UNIT_BEVEL, trimCeramic, [...plinth1, ...plinth2, ...colBase1, ...colBase2], { cast: true });
    addInstanced(group, UNIT_BEVEL, trimWhite, [...impost1, ...impost2, ...colCap1, ...colCap2, ...coping], { cast: true });
    addInstanced(group, UNIT_BEVEL, trimWhite, jambs, { cast: true });
    const arcGeo = new THREE.TorusGeometry(OPEN + 0.045, 0.085, 8, 30, Math.PI);
    addInstanced(group, arcGeo, trimWhite, arcs, { cast: true });
  }

  /* ---- v6 wet tiled deck & entry steps (target photo): stepped terrazzo benches around the right-hand pier row,
   * plus low stepped pool-edge decks under the frosted windows ---- */
  {
    const deckMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
      map: tex.poolFloor.map, normalMap: tex.poolFloor.normal, normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: tex.poolFloor.rough, roughness: 1.0, metalness: 0.0, color: 0x93a79e, envMapIntensity: 0.30,
    }), shared);
    addMacroFX(deckMat, {
      tag: 'pool-deck', origin: [220, 0], height: 0, freq: 0.32, macro: 0.80, dampFreq: 0.26, damp: 1.0, roughVar: 0.22,
      tintA: [0.80, 0.92, 0.90], tintB: [1.05, 1.02, 0.92],
      custom: `
        float top = smoothstep(0.30, 0.52, mp.y);
        diffuseColor.rgb *= mix(0.80, 1.0, top);
        float grime = mwFbm(mp.xz * 0.55 + vec2(5.0, 9.0));
        diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.50, 0.80, grime);
        /* v7 wetness — leftover films of water on the deck: darker, mirror-glossy patches catching the skylight */
        float wetN = mwFbm(mp.xz * 0.95 + vec2(13.0, 5.0));
        float wet = smoothstep(0.44, 0.68, wetN) * smoothstep(0.30, 0.48, mp.y);
        diffuseColor.rgb *= mix(1.0, 0.78, wet);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.84, 0.96, 1.0), wet * 0.40);
        roughnessFactor = mix(roughnessFactor, 0.16, wet * 0.88);
      `,
    });
    const bayC = [-21, -15, -9, -3, 3, 9, 15, 21];
    const lowM = [], highM = [];
    for (const zc of bayC) {
      for (const sz of [-1, 1]) {
        const pz = zc + sz * 2.5;
        lowM.push(composeM(8.5, 0.185, pz, 0, 0, 0, 2.42, 0.37, 1.72));
        highM.push(composeM(8.5, 0.30, pz, 0, 0, 0, 1.80, 0.60, 1.34));
      }
    }
    /* left-hand pier row: a lower single-course wet ledge only (target has the stepped benches on the right) */
    for (const zc of bayC) {
      for (const sz of [-1, 1]) {
        lowM.push(composeM(-8.5, 0.185, zc + sz * 2.5, 0, 0, 0, 2.20, 0.37, 1.60));
      }
    }
    const deckGeoLow = new THREE.BoxGeometry(1, 1, 1); scaleUV(deckGeoLow, 2.3, 1.9);
    const deckGeoHigh = new THREE.BoxGeometry(1, 1, 1); scaleUV(deckGeoHigh, 1.7, 1.5);
    addInstanced(group, deckGeoLow, deckMat, lowM, { cast: true, receive: true });
    addInstanced(group, deckGeoHigh, deckMat, highM, { cast: true, receive: true });
    /* stepped pool-edge decks under the window walls: long low terrace + narrower upper step */
    for (const sx of [1, -1]) {
      const t1 = new THREE.BoxGeometry(1.25, 0.40, 44); scaleUV(t1, 3.6, 28);
      const m1 = new THREE.Mesh(t1, deckMat); m1.position.set(sx * 12.36, 0.20, 0); m1.castShadow = true; m1.receiveShadow = true; group.add(m1);
      const t2 = new THREE.BoxGeometry(0.62, 0.22, 44); scaleUV(t2, 2.0, 28);
      const m2 = new THREE.Mesh(t2, deckMat); m2.position.set(sx * 11.42, 0.11, 0); m2.receiveShadow = true; group.add(m2);
    }
  }

  /* ---- soft AO contact shadows under columns & piers (instanced decals on the floor) ---- */
  {
    const decalGeo = new THREE.PlaneGeometry(1, 1); decalGeo.rotateX(-Math.PI / 2);
    const decalMat = new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.80, depthWrite: false });
    const all = columnPos.map(([x, z]) => ({ x, z, s: 2.35 })).concat(pierPos.map(([x, z]) => ({ x, z, s: 1.9 })));
    const inst = new THREE.InstancedMesh(decalGeo, decalMat, all.length);
    inst.frustumCulled = false;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    all.forEach((d, i) => {
      P.set(d.x, 0.012, d.z); S.set(d.s, 1, d.s); M.compose(P, Q, S); inst.setMatrixAt(i, M);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  /* ---- outer-wall arched windows (emissive sky panels) ---- */
  {
    const winMat = new THREE.MeshBasicMaterial({ map: tex.window, color: hdr(1.10, 1.13, 1.10) });
    const winGeo = new THREE.PlaneGeometry(2.5, 4.2);
    for (const zc of [-18, -6, 6, 18]) {
      const w1 = new THREE.Mesh(winGeo, winMat);
      w1.position.set(-XW + 0.03, 3.75, zc); w1.rotation.y = Math.PI / 2; group.add(w1);
      const w2 = new THREE.Mesh(winGeo, winMat);
      w2.position.set(XW - 0.03, 3.75, zc); w2.rotation.y = -Math.PI / 2; group.add(w2);
      for (const sx of [-1, 1]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.62, 0.70, 0.70), transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.scale.set(5.6, 6.2, 1); sp.position.set(sx * (XW - 0.5), 3.8, zc); group.add(sp);
      }
    }
  }

  /* ---- ceiling with 4 deep recessed skylight wells (1.16 m real shafts, not flat glow panels) ---- */
  const skylights = [-15, -5, 5, 15];
  const SKY_Y = 8.66; // top plane of the 1.16 m deep light wells
  {
    const slab = (w, d, x, z) => {
      const geo = new THREE.BoxGeometry(w, 0.36, d);
      scaleUV(geo, w / TU, d / TU);
      const m = new THREE.Mesh(geo, ceilMat);
      m.position.set(x, H + 0.18, z); group.add(m);
    };
    slab(11, 48, -7.5, 0);
    slab(11, 48, 7.5, 0);
    slab(4, 6, 0, -21); slab(4, 4, 0, -10); slab(4, 4, 0, 0); slab(4, 4, 0, 10); slab(4, 6, 0, 21);
    // blazing sky seen through the top of the shafts (HDR → strong bloom)
    const skyGeo = new THREE.PlaneGeometry(5.4, 44); skyGeo.rotateX(Math.PI / 2);
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: tex.skyHole, color: hdr(1.0, 1.01, 0.99), toneMapped: false }));
    sky.position.set(0, SKY_Y + 0.02, 0); group.add(sky);
    // white concrete/tiled shaft lining + cove ledge at the ceiling opening + dim inner rim bounce light (v5: weathered pale grey)
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xbcc4bd, roughness: 0.55, metalness: 0.0, emissive: 0x4c5a58, emissiveIntensity: 0.10, envMapIntensity: 0.42 });
    const coveMat = new THREE.MeshStandardMaterial({ color: 0xc2c9c1, roughness: 0.50, metalness: 0.0, emissive: 0x52615f, emissiveIntensity: 0.08, envMapIntensity: 0.50 });
    const rimMat = new THREE.MeshBasicMaterial({ color: hdr(0.92, 0.96, 0.94), toneMapped: false });
    /* painted steel glazing bars across the top of each light well (real skylight frame, seen against the sky) */
    const mullionMat = new THREE.MeshStandardMaterial({ color: 0xc9cdc6, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.3 });
    const mulX = new THREE.BoxGeometry(4.04, 0.075, 0.11), mulZ = new THREE.BoxGeometry(0.11, 0.075, 5.0);
    const sunDirM = new THREE.Vector3(0.42, -1, -0.18).normalize();
    const SH_D = SKY_Y - H; // 1.16 m deep well
    const wallX = new THREE.BoxGeometry(0.12, SH_D, 6.24), wallZ = new THREE.BoxGeometry(4.24, SH_D, 0.12);
    const coveX = new THREE.BoxGeometry(0.22, 0.12, 6.30), coveZ = new THREE.BoxGeometry(4.18, 0.12, 0.22);
    const rimX = new THREE.BoxGeometry(0.045, 0.10, 6.04), rimZ = new THREE.BoxGeometry(4.04, 0.10, 0.045);
    const cy = H + SH_D / 2;
    for (const zc of skylights) {
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(wallX, shaftMat); w.position.set(sx * 2.06, cy, zc); group.add(w);
        const c = new THREE.Mesh(coveX, coveMat); c.position.set(sx * 1.92, H + 0.07, zc); c.castShadow = true; group.add(c);
        const r = new THREE.Mesh(rimX, rimMat); r.position.set(sx * 1.995, SKY_Y - 0.12, zc); group.add(r);
      }
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wallZ, shaftMat); w.position.set(0, cy, zc + sz * 3.06); group.add(w);
        const c = new THREE.Mesh(coveZ, coveMat); c.position.set(0, H + 0.07, zc + sz * 2.92); c.castShadow = true; group.add(c);
        const r = new THREE.Mesh(rimZ, rimMat); r.position.set(0, SKY_Y - 0.12, zc + sz * 2.995); group.add(r);
      }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.86, 0.86, 0.80), transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.scale.set(4.6, 5.8, 1); sp.position.set(0, H + 0.3, zc); group.add(sp);
      // skylight glazing bars (3 across, 2 lengthwise) just below the sky plane
      for (const dz of [-1.7, 0.0, 1.7]) {
        const b = new THREE.Mesh(mulX, mullionMat); b.position.set(0, SKY_Y - 0.07, zc + dz); b.castShadow = true; group.add(b);
      }
      for (const dx of [-0.9, 0.9]) {
        const b = new THREE.Mesh(mulZ, mullionMat); b.position.set(dx, SKY_Y - 0.07, zc); b.castShadow = true; group.add(b);
      }
    }
  }

  /* ---- volumetric god-ray shafts + sun patches on the water ---- */
  const sunDir = new THREE.Vector3(0.42, -1, -0.18).normalize();
  const godrayMats = [];
  const lightPatchGeo = new THREE.PlaneGeometry(3.8, 6.8); lightPatchGeo.rotateX(-Math.PI / 2);
  const lightPatchMat = new THREE.MeshBasicMaterial({
    map: tex.sunPatch, color: hdr(1.0, 0.98, 0.90), transparent: true, opacity: 0.075,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  {
    const L = 10.2;
    const rayGeo = new THREE.PlaneGeometry(3.7, L);
    const upLight = sunDir.clone().negate().normalize();
    const qBase = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), upLight);
    const qA = qBase.clone();
    const qB = qBase.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
    const qC = qBase.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4));
    for (const zc of skylights) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex.godray, color: hdr(1.0, 0.99, 0.94), transparent: true, opacity: 0.075,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      godrayMats.push(mat);
      for (const q of [qA, qB]) {
        const ray = new THREE.Mesh(rayGeo, mat);
        ray.quaternion.copy(q);
        ray.position.set(0, 7.45, zc).addScaledVector(sunDir, L / 2 - 0.35);
        ray.renderOrder = 2;
        group.add(ray);
      }
      const patch = new THREE.Mesh(lightPatchGeo, lightPatchMat);
      patch.rotation.y = Math.atan2(sunDir.x, sunDir.z);
      patch.position.set(0, 0.385, zc).addScaledVector(sunDir, 6.6);
      patch.renderOrder = 4;
      group.add(patch);
    }
  }
  /* ---- water surface (custom shader + optional planar mirror reflection target) ---- */
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.42, 1, 0.18).normalize() },
    uDeep: { value: new THREE.Color(0x093b46) },
    uShallow: { value: new THREE.Color(0x36999c) },
    uSky: { value: new THREE.Color(0xb2c6c0) },
    uSunCol: { value: new THREE.Color(0xfff6e8) },
    uAbsorb: { value: new THREE.Vector3(0.85, 0.22, 0.14) },
    uReflectMatrix: { value: new THREE.Matrix4() },
    tReflect: { value: null },
    uHasReflect: { value: 0.0 },
  };
  let reflection = null;
  {
    const geo = new THREE.PlaneGeometry(XW * 2 - 0.06, ZL * 2 - 0.06, 56, 96);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: waterUniforms, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG,
      transparent: true, depthWrite: false, side: THREE.FrontSide,
    });
    const water = new THREE.Mesh(geo, mat);
    water.renderOrder = 3;
    group.add(water);
    if (opts.reflect) {
      /* half-resolution HDR target for the mirrored-camera pass (rendered by engine.renderReflection) */
      const rt = new THREE.WebGLRenderTarget(640, 360, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
        type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
      });
      waterUniforms.tReflect.value = rt.texture;
      waterUniforms.uHasReflect.value = 1.0;
      reflection = {
        rt, mesh: water, planeY: 0.35, textureMatrix: waterUniforms.uReflectMatrix.value,
        virtualCamera: new THREE.PerspectiveCamera(), origin,
      };
    }
  }

  /* ---- waterline foam: perimeter froth strips + rings around every column base ---- */
  {
    const foamMat = new THREE.MeshBasicMaterial({
      map: tex.foam, color: hdr(0.75, 0.85, 0.83), transparent: true, opacity: 0.26,
      depthWrite: false, toneMapped: false,
    });
    const mkStrip = (len, x, z, ry, rep) => {
      const g = new THREE.PlaneGeometry(len, 0.58); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * rep);
      const m = new THREE.Mesh(g, foamMat);
      m.position.set(x, 0.356, z); m.rotation.y = ry; m.renderOrder = 4; group.add(m);
    };
    mkStrip(XW * 2, 0, -ZL + 0.30, 0, 16);
    mkStrip(XW * 2, 0, ZL - 0.30, 0, 16);
    mkStrip(ZL * 2, -XW + 0.30, 0, Math.PI / 2, 28);
    mkStrip(ZL * 2, XW - 0.30, 0, Math.PI / 2, 28);
    const ringGeo = new THREE.PlaneGeometry(1, 1); ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      map: tex.foamRing, color: hdr(0.75, 0.85, 0.83), transparent: true, opacity: 0.28,
      depthWrite: false, toneMapped: false,
    });
    const ri = new THREE.InstancedMesh(ringGeo, ringMat, columnPos.length);
    ri.frustumCulled = false; ri.renderOrder = 4;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    columnPos.forEach(([x, z], i) => { P.set(x, 0.362, z); S.set(3.0, 1, 3.0); M.compose(P, Q, S); ri.setMatrixAt(i, M); });
    ri.instanceMatrix.needsUpdate = true;
    group.add(ri);
  }

  /* ---- dust motes drifting through the skylight beams (Gemini: light haze / volumetric feel) ---- */
  const moteArr = [];
  const moteGeo = new THREE.BufferGeometry();
  const MOTE_N = 150;
  {
    const rng = mulberry32(7373);
    const pos = new Float32Array(MOTE_N * 3);
    for (let i = 0; i < MOTE_N; i++) {
      pos[i * 3] = (rng() - 0.5) * 9.0;
      pos[i * 3 + 1] = 0.6 + rng() * 6.6;
      pos[i * 3 + 2] = (rng() - 0.5) * 44;
      moteArr.push({ vx: (rng() - 0.5) * 0.05, vy: 0.015 + rng() * 0.045, vz: (rng() - 0.5) * 0.05, ph: rng() * TAU });
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: tex.glow, color: hdr(0.9, 0.88, 0.80), size: 0.070, transparent: true, opacity: 0.32,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, fog: false,
    });
    const pts = new THREE.Points(moteGeo, mat);
    pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = full; group.add(pts);
  }

  /* ---- drifting mist near the water ---- */
  const mists = [];
  {
    const mpos = [[-2.7, -15], [-2.7, -5], [-2.7, 5], [-2.7, 15], [1.5, -10], [1.5, 10]];
    for (let i = 0; i < mpos.length; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex.glow, color: hdr(0.70, 0.80, 0.79), transparent: true, opacity: 0.030,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      m.scale.set(11, 2.8, 1);
      m.position.set(mpos[i][0], 0.62, mpos[i][1]);
      group.add(m);
      mists.push({ sp: m, bx: mpos[i][0], bz: mpos[i][1], ph: i * 1.7 });
    }
  }

  /* ---- props: glossy pool rings + ladder + float shadows ---- */
  const floatShadowMat = new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.6, depthWrite: false });
  const floatShadowGeo = new THREE.PlaneGeometry(1, 1); floatShadowGeo.rotateX(-Math.PI / 2);
  const floats = [];
  function addFloat(fx, fz, fc, ph, r, tube) {
    const fm = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 18, 48), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.28 }));
    fm.rotation.x = Math.PI / 2; fm.position.set(fx, 0.375, fz); fm.castShadow = true; group.add(fm);
    const sh = new THREE.Mesh(floatShadowGeo, floatShadowMat);
    sh.scale.set(r * 4.4, 1, r * 4.4); sh.position.set(fx, 0.02, fz); group.add(sh);
    floats.push({ mesh: fm, shadow: sh, bx: fx, bz: fz, ph });
  }
  /* v5 — real faded rubber pool rings (no glowing neon tubes), moved out of the hero camera's lap */
  addFloat(3.4, -2.0, 0xd08a99, 0, 0.44, 0.14);
  addFloat(-2.0, 5.6, 0xb9b193, 1.7, 0.38, 0.12);
  addFloat(-2.2, -9.5, 0x86ab9e, 3.1, 0.38, 0.12);
  addFloat(-6.2, 2.5, 0xcfc8b8, 4.4, 0.38, 0.12);
  /* ---- stainless pool ladders: rails, curved return bends, step treads, wall escutcheons ---- */
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0xdbe8ea, roughness: 0.16, metalness: 0.92, envMapIntensity: 0.9 });
    const makeLadder = () => {
      const lg = new THREE.Group();
      for (const dz of [-0.24, 0.24]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 1.10, 12), metal);
        rail.position.set(0.34, 0.37, dz); rail.castShadow = true; lg.add(rail);
        // quarter-circle return bend connecting the rail top back to the wall
        const bend = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.030, 8, 18, Math.PI / 2), metal);
        bend.position.set(0.17, 0.92, dz); lg.add(bend);
        const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.20, 10), metal);
        topBar.rotation.z = Math.PI / 2; topBar.position.set(0.07, 1.09, dz); lg.add(topBar);
        const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.022, 16), metal);
        fl.rotation.z = Math.PI / 2; fl.position.set(0.012, 1.09, dz); lg.add(fl);
      }
      for (const dy of [0.30, 0.15, 0.02]) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.48, 10), metal);
        rung.rotation.x = Math.PI / 2; rung.position.set(0.34, dy, 0); lg.add(rung);
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.46), metal);
        tread.position.set(0.34, dy + 0.022, 0); lg.add(tread);
      }
      return lg;
    };
    const lad1 = makeLadder(); lad1.position.set(-XW + 0.01, 0, 7.5); group.add(lad1);
    const lad2 = makeLadder(); lad2.rotation.y = Math.PI; lad2.position.set(XW - 0.01, 0, -8.0); group.add(lad2);
  }

  /* ---- stainless overflow drain grates along the waterline ---- */
  {
    const grateMat = new THREE.MeshStandardMaterial({ map: tex.grate, color: 0xd7e0de, roughness: 0.30, metalness: 0.78, envMapIntensity: 0.6 });
    const mkGrate = (len, x, z, ry) => {
      const g = new THREE.PlaneGeometry(len, 0.19);
      scaleUV(g, len / 0.34, 1);
      const m = new THREE.Mesh(g, grateMat);
      m.position.set(x, 0.352, z); m.rotation.y = ry; group.add(m);
    };
    for (const gx of [-9.2, 0, 9.2]) { mkGrate(8.2, gx, -ZL + 0.012, 0); mkGrate(8.2, gx, ZL - 0.012, Math.PI); }
    for (const gz of [-16.2, -5.4, 5.4, 16.2]) { mkGrate(10.2, -XW + 0.012, gz, Math.PI / 2); mkGrate(10.2, XW - 0.012, gz, -Math.PI / 2); }
  }

  /* ---- round tile-wall exhaust vents high on the perimeter walls ---- */
  {
    const rvMat = new THREE.MeshStandardMaterial({ map: tex.roundVent, transparent: true, alphaTest: 0.35, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.35 });
    const rvGeo = new THREE.PlaneGeometry(0.62, 0.62);
    const put = (x, z, ry) => { const m = new THREE.Mesh(rvGeo, rvMat); m.position.set(x, 5.55, z); m.rotation.y = ry; group.add(m); };
    put(-5.5, -ZL + 0.012, 0); put(5.5, -ZL + 0.012, 0); put(-5.5, ZL - 0.012, Math.PI); put(5.5, ZL - 0.012, Math.PI);
    put(-XW + 0.012, -11.5, Math.PI / 2); put(-XW + 0.012, 11.5, Math.PI / 2);
    put(XW - 0.012, -11.5, -Math.PI / 2); put(XW - 0.012, 11.5, -Math.PI / 2);
  }

  /* ---- v7 decals — limescale & damp run stains bleeding down the tiled perimeter walls (reel ①) ---- */
  {
    const stainM = [];
    const srng = mulberry32(6161);
    const addWallStain = (x, z, ry, y, w, h) => stainM.push(composeM(x, y, z, 0, ry, 0, w, h, 1));
    for (const [sx, sz, sry] of [[-9.0, -ZL + 0.03, 0], [-4.4, -ZL + 0.03, 0], [5.6, -ZL + 0.03, 0], [9.6, -ZL + 0.03, 0],
                                  [-8.4, ZL - 0.03, Math.PI], [-2.2, ZL - 0.03, Math.PI], [4.4, ZL - 0.03, Math.PI], [9.6, ZL - 0.03, Math.PI]]) {
      const w = 1.1 + srng() * 0.9, h = 1.9 + srng() * 1.4;
      addWallStain(sx, sz, sry, 6.95 - h / 2, w, h);
    }
    for (const [sx, sry] of [[-XW + 0.03, Math.PI / 2], [XW - 0.03, -Math.PI / 2]]) {
      for (const zc of [-12, 0, 12]) {
        const w = 1.2 + srng() * 0.8, h = 2.0 + srng() * 1.4;
        addWallStain(sx, zc, sry, 6.95 - h / 2, w, h);
      }
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    const im = addInstanced(group, geo, makeDecalMat(tex.waterStain, { opacity: 0.62, color: 0x9fc0b4, roughness: 0.55 }), stainM, { receive: true });
    if (im) im.renderOrder = 1;
    poolStats.decals = stainM.length;
  }

  /* ---- exit door (white, glowing) at north wall ---- */
  const doorGroup = makeExitDoor(tex, { w: 1.2, h: 2.55, frameColor: 0xb9c2bc, emissive: 0x7fbfb4, emissiveIntensity: 0.30 });
  doorGroup.position.set(0, 0.02, -ZL + 0.08);
  group.add(doorGroup);
  const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.43), new THREE.MeshBasicMaterial({ map: tex.exitSign, color: hdr(0.9, 0.9, 0.9), toneMapped: false }));
  doorSign.position.set(0, 3.12, -ZL + 0.06); group.add(doorSign);
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.5, 0.85, 0.78), transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false }));
  doorGlow.scale.set(3.0, 3.6, 1); doorGlow.position.set(0, 1.5, -ZL + 0.35); group.add(doorGlow);

  /* ---- lights (v5: soft overcast skylight fill + neutral sun — deep but readable shadows like a real pool photo) ---- */
  const hemi = new THREE.HemisphereLight(0xbccbc5, 0x627975, 0.52); group.add(hemi);
  const amb = new THREE.AmbientLight(0x5a7a78, 0.15); group.add(amb);
  const sun = new THREE.DirectionalLight(0xfff7ee, 1.42);
  sun.position.set(-0.42 * 48, 48, 0.18 * 48); group.add(sun);
  const sunTarget = new THREE.Object3D(); sunTarget.position.set(0, 0, 0); group.add(sunTarget); sun.target = sunTarget;
  /* PCFSoft shadow-mapped key light: columns, arches, skylight frames and floats throw soft sun shadows */
  sun.castShadow = full;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  sun.shadow.camera.updateProjectionMatrix();
  const doorLight = new THREE.PointLight(0xdcfff2, 2.0, 9, 2); doorLight.position.set(0, 2.4, -ZL + 1.2); group.add(doorLight);
  doorGroup.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  /* ---- fragments (in the side aisles) ---- */
  const fragSpec = [[-10.8, -16], [10.8, -5], [-10.8, 11], [10.8, 18]];
  const fragments = fragSpec.map(([x, z], i) => {
    const g = makeTape(tex, 0xa8f0ff);
    const y = 0.32 + 1.18;
    g.position.set(x, y, z);
    group.add(g);
    return { x, z, y, baseY: y, mesh: g, collected: false, id: `pool-${i}` };
  });

  /* ---- observer spots (archways + aisle ends) ---- */
  const observerSpots = [];
  for (const sign of [-1, 1]) {
    for (const zc of [-21, -9, 3, 15]) observerSpots.push({ x: sign * 8.5, z: zc });
    for (const z of [-21, 0, 17]) observerSpots.push({ x: sign * 11.6, z });
  }
  observerSpots.push({ x: 0, z: -21 }, { x: 0, z: 21 });

  function update(dt, t, ctx) {
    waterUniforms.uTime.value = t;
    shared.uTime.value = t;
    /* drifting dust motes — gentle Brownian drift, wrap vertically */
    if (full) {
      const pa = moteGeo.attributes.position;
      for (let i = 0; i < MOTE_N; i++) {
        const m = moteArr[i];
        let x = pa.getX(i) + (m.vx + Math.sin(t * 0.4 + m.ph) * 0.03) * dt;
        let y = pa.getY(i) + m.vy * dt;
        let z = pa.getZ(i) + (m.vz + Math.cos(t * 0.33 + m.ph) * 0.03) * dt;
        if (y > 7.2) { y = 0.5; }
        if (x > 4.6) x = -4.6; else if (x < -4.6) x = 4.6;
        if (z > 22) z = -22; else if (z < -22) z = 22;
        pa.setXYZ(i, x, y, z);
      }
      pa.needsUpdate = true;
    }
    for (const f of floats) {
      f.mesh.position.x = f.bx + Math.sin(t * 0.11 + f.ph) * 0.65;
      f.mesh.position.y = 0.375 + Math.sin(t * 0.9 + f.ph) * 0.02;
      f.mesh.position.z = f.bz + Math.cos(t * 0.09 + f.ph) * 0.5;
      f.mesh.rotation.z = Math.sin(t * 0.25 + f.ph) * 0.15;
      f.shadow.position.x = f.mesh.position.x;
      f.shadow.position.z = f.mesh.position.z;
    }
    for (const m of mists) {
      m.sp.position.x = m.bx + Math.sin(t * 0.07 + m.ph) * 0.9;
      m.sp.position.z = m.bz + Math.cos(t * 0.05 + m.ph) * 0.7;
      m.sp.material.opacity = 0.022 + 0.012 * (0.5 + 0.5 * Math.sin(t * 0.23 + m.ph));
    }
    doorGlow.material.opacity = 0.09 + Math.sin(t * 1.7) * 0.02;
    for (const m of godrayMats) m.opacity = 0.075 + Math.sin(t * 0.5) * 0.012;
    lightPatchMat.opacity = 0.075 + Math.sin(t * 0.6) * 0.012;
  }

  return {
    id: 1, kicker: 'LEVEL 37', name: '수영장 홀', sub: 'POOLROOMS · DREAMCORE',
    origin, group, colliders: COLL, surface: 'water', eyeY: EYE,
    spawn: { x: 0, z: 19.5, yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: -ZL + 1.25, r: 2.6, group: doorGroup, sign: doorSign },
    observerSpots, observerY: 0.34, sun, envMap: null, stats: poolStats,
    fog: { color: 0x6f8786, density: 0.014, viewDist: 62 },
    bg: 0x6f8786, exposure: 1.05, reflection,
    grade: {
      contrast: 1.17, sat: 0.70, gain: [1.01, 1.0, 1.0], lift: [0.030, 0.032, 0.034],
      shadowTint: [0.0, 0.003, 0.004], highTint: [0.010, 0.008, 0.004],
      /* v7 split toning — deep teal shadows × warm skylight amber */
      split: 0.54, splitS: [0.72, 0.99, 1.10], splitH: [1.10, 1.01, 0.84],
      barrel: 0.020, ca: 0.18, grain: 0.032, vignette: 0.18, scan: 0.005,
      bloom: 0.19, threshold: 1.30, knee: 0.25,
      halation: 0.05, breath: 0.28, sCurve: 0.14,
      toe: 0.0, hiDesat: 0.18, soft: 0.035, roll: 0.86,
    },
    update,
  };
}

/* ====================================================================== */
/*  ZONE 2 · DREAM FINALE — pastel field, liminal arches & the white door */
/* ====================================================================== */
function makeArchGeometry(halfW, height, openHalf, openTop, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(-halfW, height - halfW);
  shape.absarc(0, height - halfW, halfW, Math.PI, 0, true);
  shape.lineTo(halfW, 0);
  shape.lineTo(-halfW, 0);
  const hole = new THREE.Path();
  hole.moveTo(-openHalf, 0);
  hole.lineTo(-openHalf, openTop - openHalf);
  hole.absarc(0, openTop - openHalf, openHalf, Math.PI, 0, true);
  hole.lineTo(openHalf, 0);
  hole.lineTo(-openHalf, 0);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 22 });
  geo.translate(0, 0, -depth / 2);
  scaleUV(geo, 0.42, 0.42);
  geo.computeVertexNormals();
  return geo;
}

function makeWindowWallGeometry(w, h, ow, oy0, oy1, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); shape.lineTo(-w / 2, 0);
  const hole = new THREE.Path();
  hole.moveTo(-ow / 2, oy0); hole.lineTo(ow / 2, oy0); hole.lineTo(ow / 2, oy1); hole.lineTo(-ow / 2, oy1); hole.lineTo(-ow / 2, oy0);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  scaleUV(geo, 0.42, 0.42);
  geo.computeVertexNormals();
  return geo;
}

function makeBladeGeometry(w, h) {
  const segs = 3;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = h * t;
    const half = w * 0.5 * Math.pow(1 - t, 0.7) + 0.004;
    pos.push(-half, y, 0, half, y, 0);
    uv.push(0, t, 1, t);
    if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* v6 — a soft wildgrass CLUMP: 6 thin leaning blades fanned from one root so instanced tufts read as
 * fine natural meadow grass, never as fat dark spikes. Vertex normals point up (sky-lit translucent feel). */
function makeGrassClumpGeometry(blades = 6, h = 0.50) {
  const pos = [], uv = [], idx = [];
  const rng = mulberry32(8181);
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * TAU + rng() * 0.9;
    const dirX = Math.cos(ang), dirZ = Math.sin(ang);
    const px = -dirZ, pz = dirX;
    const bx = dirX * 0.030, bz = dirZ * 0.030;
    const len = h * (0.66 + rng() * 0.42);
    const lean = 0.09 + rng() * 0.15;
    const w0 = 0.020 + rng() * 0.008;
    const segs = 3;
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = len * t;
      const off = lean * t * t;
      const half = w0 * (1 - t * 0.92);
      pos.push(bx + dirX * off - px * half, y, bz + dirZ * off - pz * half);
      pos.push(bx + dirX * off + px * half, y, bz + dirZ * off + pz * half);
      uv.push(0, t, 1, t);
      if (i < segs) { const a = base + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  /* bias normals upward: sky-lit, no black back-facing blades */
  const nrm = g.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, nrm.getX(i) * 0.2, 0.96, nrm.getZ(i) * 0.2);
  nrm.needsUpdate = true;
  return g;
}

function makeCrossQuadGeometry(w, h) {
  const g = new THREE.BufferGeometry();
  const hw = w / 2;
  const pos = new Float32Array([
    -hw, 0, 0, hw, 0, 0, hw, h, 0, -hw, h, 0,
    0, 0, -hw, 0, 0, hw, 0, h, hw, 0, h, -hw,
  ]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  g.computeVertexNormals();
  return g;
}

const GRASS_VERT = `
uniform float uTime;
uniform float uSway;
varying float vH;
varying vec3 vCol;
varying float vFogDepth;
void main() {
  vH = uv.y;
  vec3 p = position;
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float s1 = sin(uTime * 1.35 + ip.x * 0.28 + ip.z * 0.21);
  float s2 = sin(uTime * 2.35 + ip.x * 0.9 + ip.z * 0.7);
  float sway = s1 * 0.65 + s2 * 0.35;
  float bend = vH * vH;
  p.x += sway * bend * 0.16 * uSway;
  p.z += cos(uTime * 1.1 + ip.z * 0.3) * bend * 0.07 * uSway;
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vCol = instanceColor;
  vFogDepth = length(wp.xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const GRASS_FRAG = `
precision highp float;
uniform vec3 uTip;
uniform vec3 uBase;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying float vH;
varying vec3 vCol;
varying float vFogDepth;
void main() {
  /* v6 — soft olive wildgrass: brighter base so tufts never read as black spikes; tips pick up a
     translucent sky-lit glow (backlit grass feel) instead of hard dark silhouettes */
  vec3 c = mix(uBase, uTip, smoothstep(0.0, 1.0, vH * vH * 0.55 + vH * 0.45)) * vCol;
  c *= 0.84 + 0.34 * vH;
  c = mix(c, c * 1.14 + vec3(0.045, 0.052, 0.026), smoothstep(0.50, 1.0, vH) * 0.42);
  float f = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  c = mix(c, uFogColor, clamp(f, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
}
`;
const FLOWER_FRAG = `
precision highp float;
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying float vH;
varying vec2 vUv;
varying vec3 vCol;
varying float vFogDepth;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.45) discard;
  vec3 c = t.rgb * vCol * (0.72 + 0.40 * vH);
  float f = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  c = mix(c, uFogColor, clamp(f, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
}
`;
const FLOWER_VERT = `
uniform float uTime;
varying float vH;
varying vec2 vUv;
varying vec3 vCol;
varying float vFogDepth;
void main() {
  vH = uv.y;
  vUv = uv;
  vec3 p = position;
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float sway = sin(uTime * 1.6 + ip.x * 0.4 + ip.z * 0.3) * 0.7 + sin(uTime * 2.7 + ip.x * 0.9) * 0.3;
  float bend = vH * vH;
  p.x += sway * bend * 0.17;
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vCol = instanceColor;
  vFogDepth = length(wp.xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

function buildField(tex, opts = {}) {
  const full = !opts.soft;
  const origin = new THREE.Vector3(440, 0, 0);
  const group = new THREE.Group(); group.name = 'zone2'; group.position.copy(origin);
  const fieldStats = { decals: 0, mist: 0 };
  const sstepJS = (a, b, x) => { let t = (x - a) / (b - a); t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const terrainH = (x, z) =>
    1.25 * Math.sin(x * 0.036 + 0.4) * Math.cos(z * 0.032 + 0.2)
    + 0.80 * Math.sin((x + z) * 0.022 + 1.1)
    + 0.42 * Math.sin((x - z) * 0.047 + 0.6) * Math.cos(z * 0.040 + 0.3)
    + 0.20 * Math.sin(x * 0.088 + 2.1) * Math.sin(z * 0.079 + 0.9)
    + 0.08 * Math.sin(x * 0.19 + 0.5) * Math.cos(z * 0.17 + 1.7)
    /* v6 — grassy hill rising on the right / back-right like the target photo */
    + 4.3 * sstepJS(7, 31, x) * (0.42 + 0.58 * (1 - sstepJS(-26, 10, z)))
    + 2.4 * sstepJS(26, 58, x) * (1 - sstepJS(-44, -4, z));
  const groundY = (x, z) => terrainH(x, z);
  /* height of the RENDERED terrain mesh (128×128 plane over 260 m, bilinear between its vertices) so
   * path ribbons / flagstones sit exactly on the visible ground surface instead of poking through */
  const TER_N = 128, TER_SIZE = 260, TER_CELL = TER_SIZE / TER_N;
  const terrainMeshH = (x, z) => {
    const gx = Math.max(0, Math.min(TER_N - 0.0001, (x + TER_SIZE / 2) / TER_CELL));
    const gz = Math.max(0, Math.min(TER_N - 0.0001, (z + TER_SIZE / 2) / TER_CELL));
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const x0 = -TER_SIZE / 2 + ix * TER_CELL, z0 = -TER_SIZE / 2 + iz * TER_CELL;
    const h00 = terrainH(x0, z0), h10 = terrainH(x0 + TER_CELL, z0);
    const h01 = terrainH(x0, z0 + TER_CELL), h11 = terrainH(x0 + TER_CELL, z0 + TER_CELL);
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  };

  const fogColor = new THREE.Color(0xa89c90);
  const fogDensity = 0.0100;

  /* ---- terrain (smoother rolling hills, 128×128 grid) + photoreal grass / moss ground ---- */
  {
    const geo = new THREE.PlaneGeometry(260, 260, 128, 128);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, terrainH(pos.getX(i), pos.getZ(i)) - 0.012);
    }
    geo.computeVertexNormals();
    scaleUV(geo, 260 / 3.0, 260 / 3.0);
    const mat = new THREE.MeshStandardMaterial({
      map: tex.grass.map, color: 0xd6dabd,
      normalMap: tex.grass.normal, normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: tex.grass.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.06,
    });
    /* world-space macro breakup + moss/dry-patch blending + slope shading (photo tile repetition destroyer)
     * v5 — low-chroma natural meadow: olive-green base, straw-dry patches, darker moss (not fluorescent green) */
    addMacroFX(mat, {
      tag: 'field-ground', origin: [440, 0], height: 0,
      freq: 0.055, macro: 0.95, dampFreq: 0.028, damp: 0.55, roughVar: 0.26,
      tintA: [0.84, 0.90, 0.76], tintB: [1.22, 1.12, 0.80],
      custom: `
        float slope = clamp(1.0 - mwN.y, 0.0, 1.0);
        diffuseColor.rgb *= mix(1.0, 0.72, smoothstep(0.02, 0.22, slope));
        float moss = smoothstep(0.46, 0.72, mwFbm(mp.xz * 0.042 + vec2(31.0, 7.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.70, 0.82, 0.56), moss * 0.62);
        float dry = smoothstep(0.46, 0.74, mwFbm(mp.xz * 0.062 + vec2(5.0, 19.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.34, 1.16, 0.80), dry * 0.55);
        roughnessFactor = clamp(roughnessFactor + moss * 0.06 - dry * 0.10, 0.35, 1.0);
      `,
    });
    const ground = new THREE.Mesh(geo, mat); ground.receiveShadow = true; group.add(ground);
  }

  /* ---- sky dome (deeper dusk gradient) ---- */
  {
    const geo = new THREE.SphereGeometry(330, 32, 16);
    const mat = new THREE.MeshBasicMaterial({ map: tex.skyGradient, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false, color: hdr(1.0, 0.98, 1.0) });
    const dome = new THREE.Mesh(geo, mat); dome.renderOrder = -10; group.add(dome);
  }

  /* ---- sun glow sprite (v5: overcast dusk — barely-there warm glow, no blown sun disc) ---- */
  {
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(1.05, 0.95, 0.90), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sun.scale.set(36, 36, 1); sun.position.set(-125, 22, -178); group.add(sun);
  }

  /* ---- soft horizon haze band ---- */
  {
    const hazeMat = new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.95, 0.88, 0.84), transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const sp = new THREE.Sprite(hazeMat);
      sp.scale.set(150, 34, 1);
      sp.position.set(Math.cos(a) * 200, 10, Math.sin(a) * 200);
      group.add(sp);
    }
  }

  /* ---- drifting translucent clouds ---- */
  const clouds = [];
  {
    const rng = mulberry32(2024);
    /* v5 — low grey-violet stratus cloud sprites drifting against the pale dusk sky (not white cartoon puffs) */
    const palette = [0x8e91a6, 0x9b9db0, 0x85889d, 0xa7a4b4, 0x7e8296];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.cloud, color: palette[i % palette.length], transparent: true,
        opacity: 0.16 + rng() * 0.20, depthWrite: false, fog: false, toneMapped: false,
      });
      const sp = new THREE.Sprite(mat);
      const a = rng() * Math.PI * 2, r = 70 + rng() * 140;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 25;
      const y = 24 + rng() * 34;
      sp.position.set(x, y, z);
      sp.scale.set(48 + rng() * 62, 14 + rng() * 11, 1);
      group.add(sp);
      clouds.push({ sp, speed: (0.5 + rng() * 0.8) * (rng() > 0.5 ? 1 : 0.7), baseY: y, ph: rng() * 10 });
    }
  }

  /* ---- giant dream eyeball ---- */
  const eyeball = new THREE.Group();
  let eyeBaseYaw = 0;
  {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(3.0, 32, 24), new THREE.MeshStandardMaterial({ color: 0xcfc9c6, roughness: 0.5, envMapIntensity: 0.25 }));
    ball.castShadow = true;
    eyeball.add(ball);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(1.38, 40), new THREE.MeshBasicMaterial({ map: tex.iris, color: hdr(0.80, 0.82, 0.86) }));
    iris.position.z = 3.02; eyeball.add(iris);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.07, 8, 40), new THREE.MeshStandardMaterial({ color: 0xa8a4b0, roughness: 0.5 }));
    rim.position.z = 3.0; eyeball.add(rim);
    group.add(eyeball);
    eyeball.position.set(-17, 11.5, -27);
    eyeball.lookAt(new THREE.Vector3(origin.x + 0, 4, origin.z + 6));
    const dir = new THREE.Vector3(0 - (-17), 0, 6 - (-27)).normalize();
    eyeBaseYaw = Math.atan2(dir.x, dir.z);
  }

  /* ---- floating clock — DOUBLE-SIDED (digits read correctly from either side); v6 lit + slightly emissive so it sits in the dusk air instead of reading as a flat sticker ---- */
  const clock = new THREE.Group();
  const clockHands = [];
  {
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex.clock, transparent: true, alphaTest: 0.35, roughness: 0.62, metalness: 0.0,
      emissive: 0xffffff, emissiveMap: tex.clock, emissiveIntensity: 0.20, envMapIntensity: 0.28,
    });
    addMacroFX(faceMat, {
      tag: 'field-clock', origin: [440, 0], height: 0, freq: 1.4, macro: 0.7, dampFreq: 1.1, damp: 0.55, roughVar: 0.22,
      tintA: [0.90, 0.90, 0.92], tintB: [1.05, 1.01, 0.94],
    });
    const geo = new THREE.CircleGeometry(2.7, 48);
    const faceF = new THREE.Mesh(geo, faceMat); faceF.position.z = 0.05; clock.add(faceF);
    const faceB = new THREE.Mesh(geo, faceMat); faceB.position.z = -0.05; faceB.rotation.y = Math.PI; clock.add(faceB);
    // inner backing disc so the middle isn't see-through
    const back = new THREE.Mesh(new THREE.CircleGeometry(2.35, 40), new THREE.MeshStandardMaterial({ color: 0xc9c0b0, roughness: 0.68, envMapIntensity: 0.22 }));
    back.position.z = 0; clock.add(back);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.17, 12, 56), new THREE.MeshStandardMaterial({ color: 0xa9a08e, roughness: 0.58, envMapIntensity: 0.25 }));
    clock.add(rim);
    const hm = new THREE.MeshStandardMaterial({ color: 0x33333c, roughness: 0.55 });
    const hGeo = new THREE.BoxGeometry(0.15, 1.45, 0.05); hGeo.translate(0, 0.62, 0);
    const mGeo = new THREE.BoxGeometry(0.10, 2.05, 0.05); mGeo.translate(0, 0.92, 0);
    for (const s of [1, -1]) {
      const h = new THREE.Group(); h.add(new THREE.Mesh(hGeo, hm)); h.position.z = 0.10 * s;
      const min = new THREE.Group(); min.add(new THREE.Mesh(mGeo, hm)); min.position.z = 0.125 * s;
      clock.add(h, min);
      clockHands.push({ hour: h, minute: min, side: s });
    }
    clock.position.set(18, 11, -30);
    clock.lookAt(new THREE.Vector3(origin.x + 0, 5, origin.z + 8));
    group.add(clock);
  }

  /* ---- liminal arch gates: an avenue receding toward the white door, plus side & distant ones ---- */
  /* v5 — weathered travertine/limestone arches: darker, warm-grey, heavy rain streaks and damp (not bright pastel cream) */
  const archMat = new THREE.MeshStandardMaterial({
    map: tex.marble.map, color: 0xc3bcae,
    normalMap: tex.marble.normal, normalScale: new THREE.Vector2(1.50, 1.50),
    roughnessMap: tex.marble.rough, roughness: 1.0, metalness: 0.0,
    emissive: 0x2a2722, emissiveIntensity: 0.02, envMapIntensity: 0.20,
  });
  addMacroFX(archMat, {
    tag: 'field-marble', origin: [440, 0], height: 0,
    freq: 0.42, macro: 0.92, dampFreq: 0.30, damp: 0.70, roughVar: 0.28,
    tintA: [0.86, 0.88, 0.92], tintB: [1.06, 1.00, 0.88],
    /* v6 — ashlar block courses (staggered joints + per-block tone + bevelled seam edges) + mossy damp foot */
    ashlar: { h: 0.62, w: 0.92, joint: 0.026, depth: 0.46, tint: 0.10 },
    groundMoss: { y0: 0.16, y1: 1.04, dark: 0.36, mossy: 0.58, color: [0.40, 0.48, 0.28] },
    custom: `
      float streak = mwFbm(vec2(mp.x * 1.6 + mp.z * 1.2, mp.y * 0.24));
      diffuseColor.rgb *= 0.84 + 0.24 * streak;
      /* rain-washed drip streaks running down the blocks */
      float drip = mwFbm(vec2((mwL.x + mwL.z) * 2.6, mp.y * 0.32) + 8.0);
      diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.52, 0.80, drip);
    `,
  });
  {
    const gateGeo = makeArchGeometry(2.5, 5.6, 1.55, 4.3, 0.72);
    const specs = [
      // central avenue framing the path to the white door
      { x: 0, z: 6.5, s: 1.0, rotY: 0 },
      { x: 0, z: -6.5, s: 1.0, rotY: 0 },
      { x: 0, z: -19.3, s: 1.08, rotY: 0 },
      { x: 0, z: -31.0, s: 1.18, rotY: 0 },
      // side gates
      { x: -9.8, z: -12.5, s: 0.95, rotY: Math.PI / 2 },
      { x: 9.8, z: -12.5, s: 0.95, rotY: -Math.PI / 2 },
      { x: -12.8, z: 3.5, s: 0.9, rotY: Math.PI / 2 + 0.28 },
      { x: 12.2, z: 4.5, s: 0.9, rotY: -Math.PI / 2 - 0.28 },
      // leaning arches sunk in the grass
      { x: -22.5, z: -7, s: 1.05, rotY: 0.55, tiltZ: 0.30 },
      { x: 21.5, z: -16, s: 0.95, rotY: -0.45, tiltZ: -0.24 },
      { x: -17.5, z: 16, s: 0.9, rotY: 0.9, tiltZ: -0.2 },
      // monumental arches lost in the haze
      { x: -34, z: -50, s: 2.4, rotY: 0.2 },
      { x: 28, z: -58, s: 2.1, rotY: -0.25 },
      { x: 3, z: -82, s: 2.9, rotY: 0 },
      { x: -54, z: -22, s: 2.2, rotY: 0.75 },
      { x: 50, z: -30, s: 2.1, rotY: -0.6 },
      { x: -30, z: 28, s: 1.9, rotY: 2.4 },
      { x: 34, z: 26, s: 1.8, rotY: -2.5 },
      { x: -46, z: -46, s: 2.5, rotY: 0.5 },
      { x: 46, z: 6, s: 1.9, rotY: -1.3 },
    ];
    /* 3D masonry detail: stepped plinths, impost capitals, keystone, convex arch trim (instanced) */
    const marbleTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc2b8a2, roughness: 0.70, metalness: 0.0, envMapIntensity: 0.18,
    });
    addMacroFX(marbleTrimMat, {
      tag: 'field-trim', origin: [440, 0], height: 0, freq: 0.75, macro: 0.80, dampFreq: 0.55, damp: 0.65, roughVar: 0.22,
      tintA: [0.85, 0.87, 0.90], tintB: [1.05, 1.00, 0.90],
    });
    const trimGeo = new THREE.TorusGeometry(1.61, 0.080, 8, 30, Math.PI);
    const dPl1 = [], dPl2 = [], dImp = [], dKey = [], dTrim = [];
    const archCrackM = [], archPeelM = [];
    for (const sp of specs) {
      const m = new THREE.Mesh(gateGeo, archMat);
      const yl = terrainH(-2.5 * sp.s, sp.z), yr = terrainH(2.5 * sp.s, sp.z);
      m.position.set(sp.x, Math.min(yl, yr, terrainH(sp.x, sp.z)) - 0.22, sp.z);
      m.scale.setScalar(sp.s);
      m.rotation.y = sp.rotY;
      if (sp.tiltZ) m.rotation.z = sp.tiltZ;
      const near = Math.abs(sp.x) < 34 && sp.z > -44 && sp.z < 28;
      if (near) { m.castShadow = true; m.receiveShadow = true; }
      group.add(m);
      if (near) {
        const baseM = new THREE.Matrix4().compose(
          new THREE.Vector3(sp.x, m.position.y, sp.z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sp.rotY, sp.tiltZ || 0)),
          new THREE.Vector3(sp.s, sp.s, sp.s));
        const put = (arr, lx, ly, lz, sx, sy, sz) => arr.push(baseM.clone().multiply(composeM(lx, ly, lz, 0, 0, 0, sx, sy, sz)));
        /* v7 decals — weathered plaster cracks & flaking patches on the avenue arches facing the player */
        if (Math.abs(sp.rotY) < 0.01 && !sp.tiltZ) {
          archCrackM.push(baseM.clone().multiply(composeM(2.02, 1.55, 0.372, 0, 0, 0, 0.78, 1.05, 1)));
          archPeelM.push(baseM.clone().multiply(composeM(-2.02, 2.02, 0.372, 0, 0, 0, 0.70, 0.72, 1)));
          archCrackM.push(baseM.clone().multiply(composeM(-2.02, 1.05, 0.372, 0, 0, 0, 0.60, 0.80, 1)));
        }
        for (const sd of [-1, 1]) {
          put(dPl1, sd * 2.025, 0.03, 0, 1.18, 0.26, 0.98);
          put(dPl2, sd * 2.025, 0.31, 0, 1.08, 0.30, 0.88);
          put(dImp, sd * 2.025, 2.64, 0, 1.02, 0.24, 0.90);
          put(dImp, sd * 2.025, 2.81, 0, 1.08, 0.10, 0.94);
        }
        put(dKey, 0, 5.22, 0, 0.44, 0.66, 0.82);
        dTrim.push(baseM.clone().multiply(composeM(0, 2.75, 0.345, 0, Math.PI / 2, 0, 1, 1, 1)));
        dTrim.push(baseM.clone().multiply(composeM(0, 2.75, -0.345, 0, Math.PI / 2, 0, 1, 1, 1)));
      }
      // soft ground shadow decal beneath each near gate
      if (near) {
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.22, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2;
        sh.scale.set(6.5 * sp.s, 2.4 * sp.s, 1);
        sh.rotation.z = -sp.rotY;
        sh.position.set(sp.x, terrainH(sp.x, sp.z) + 0.03, sp.z);
        group.add(sh);
      }
    }
    addInstanced(group, UNIT_BEVEL, marbleTrimMat, [...dPl1, ...dPl2, ...dImp, ...dKey], { cast: true, receive: true });
    addInstanced(group, trimGeo, marbleTrimMat, dTrim, { cast: true, receive: true });
    if (archCrackM.length) {
      const dgeo = new THREE.PlaneGeometry(1, 1);
      const im1 = addInstanced(group, dgeo, makeDecalMat(tex.crack, { opacity: 0.86, color: new THREE.Color().setRGB(1.10, 1.06, 0.96) }), archCrackM, { receive: true });
      const im2 = addInstanced(group, dgeo, makeDecalMat(tex.peel, { opacity: 0.58, color: new THREE.Color().setRGB(1.20, 1.12, 0.98) }), archPeelM, { receive: true });
      if (im1) im1.renderOrder = 1; if (im2) im2.renderOrder = 1;
      fieldStats.decals += archCrackM.length + archPeelM.length;
    }
  }

  /* ---- lone window walls: white plaster structures with glowing sky panes ---- */
  {
    const glassMat = new THREE.MeshBasicMaterial({ map: tex.window, color: hdr(0.84, 0.85, 0.83), side: THREE.DoubleSide });
    const specs = [
      { x: -13.8, z: -2.5, w: 3.8, h: 5.0, ow: 1.5, oy0: 1.35, oy1: 3.7, rotY: 0.42 },
      { x: 14.6, z: 0.5, w: 3.4, h: 4.4, ow: 1.4, oy0: 1.2, oy1: 3.3, rotY: -0.52 },
      { x: -19.5, z: -25, w: 4.4, h: 5.6, ow: 1.8, oy0: 1.5, oy1: 4.2, rotY: 0.85 },
      { x: 24.5, z: -32, w: 4.0, h: 5.0, ow: 1.6, oy0: 1.4, oy1: 3.8, rotY: -0.72 },
      { x: -8.8, z: -32.5, w: 3.2, h: 4.6, ow: 1.3, oy0: 1.3, oy1: 3.4, rotY: 0.22 },
      { x: 9.2, z: -30.5, w: 3.2, h: 4.4, ow: 1.3, oy0: 1.25, oy1: 3.3, rotY: -0.3 },
      { x: 37, z: -7, w: 5.0, h: 6.5, ow: 2.0, oy0: 1.8, oy1: 4.8, rotY: -1.15 },
      { x: -41, z: -11, w: 5.0, h: 6.5, ow: 2.0, oy0: 1.8, oy1: 4.8, rotY: 1.2 },
      { x: 20, z: 20, w: 3.6, h: 4.6, ow: 1.5, oy0: 1.3, oy1: 3.5, rotY: -2.2 },
    ];
    for (const sp of specs) {
      const wg = makeWindowWallGeometry(sp.w, sp.h, sp.ow, sp.oy0, sp.oy1, 0.42);
      const wall = new THREE.Mesh(wg, archMat);
      wall.position.set(sp.x, terrainH(sp.x, sp.z) - 0.15, sp.z);
      wall.rotation.y = sp.rotY;
      wall.castShadow = true; wall.receiveShadow = true;
      group.add(wall);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(sp.ow, sp.oy1 - sp.oy0), glassMat);
      pane.position.set(0, (sp.oy0 + sp.oy1) / 2, 0.0);
      wall.add(pane);
    }
  }

  /* ---- instanced wind-swept wildgrass clumps & wildflowers ---- */
  const grassUniforms = { uTime: { value: 0 }, uSway: { value: 1.0 } };
  {
    const rng = mulberry32(5151);
    const bladeGeo = makeGrassClumpGeometry(6, 0.50);
    const grassMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: grassUniforms.uTime, uSway: grassUniforms.uSway,
        uTip: { value: new THREE.Vector3(0.58, 0.63, 0.35) },
        uBase: { value: new THREE.Vector3(0.18, 0.205, 0.10) },
        uFogColor: { value: fogColor.clone() },
        uFogDensity: { value: fogDensity },
      },
      vertexShader: GRASS_VERT, fragmentShader: GRASS_FRAG, side: THREE.DoubleSide,
    });
    const N_GRASS = 1500;
    const gInst = new THREE.InstancedMesh(bladeGeo, grassMat, N_GRASS);
    gInst.frustumCulled = false;
    const colors = [0x66743f, 0x707d46, 0x7a864c, 0x5e6c3b, 0x838b55, 0x55633a, 0x8b9058];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const pathX = (z) => { const i = (15 - z) / 3.2; return Math.sin(i * 0.9) * 1.9; };
    let placed = 0, guard = 0;
    while (placed < N_GRASS && guard++ < 9000) {
      let x, z;
      if (placed < 1100) { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 27; x = Math.cos(a) * r; z = -8 + Math.sin(a) * r; }
      else { const a = rng() * Math.PI * 2, r = 27 + rng() * 30; x = Math.cos(a) * r; z = -8 + Math.sin(a) * r; }
      if (z > -35 && z < 16 && Math.abs(x - pathX(z)) < 1.05) continue; // keep the stone path clear
      if (Math.hypot(x - 0, z + 36) < 2.6) continue; // keep the white door base clear
      P.set(x, terrainH(x, z) - 0.02, z);
      Q.setFromAxisAngle(up, rng() * Math.PI * 2);
      const sc = 0.66 + rng() * 0.62;
      S.set(0.85 + rng() * 0.50, sc, 0.85 + rng() * 0.50);
      M.compose(P, Q, S);
      gInst.setMatrixAt(placed, M);
      col.setHex(colors[Math.floor(rng() * colors.length)]);
      const v = 0.80 + rng() * 0.34;
      col.multiplyScalar(v);
      gInst.setColorAt(placed, col);
      placed++;
    }
    gInst.count = placed;
    gInst.instanceMatrix.needsUpdate = true;
    if (gInst.instanceColor) gInst.instanceColor.needsUpdate = true;
    group.add(gInst);

    /* flowers — fuller white daisy colonies spread across the meadow */
    const flowerGeoL = makeCrossQuadGeometry(0.30, 0.46);
    const flowerMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: grassUniforms.uTime, uMap: { value: tex.flower },
        uFogColor: { value: fogColor.clone() }, uFogDensity: { value: fogDensity },
      },
      vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, side: THREE.DoubleSide,
    });
    const N_FL = 320;
    const fInst = new THREE.InstancedMesh(flowerGeoL, flowerMat, N_FL);
    fInst.frustumCulled = false;
    const tints = [[1.10, 1.04, 0.98], [1.12, 0.94, 1.04], [1.08, 1.02, 0.9], [0.92, 0.98, 1.14], [1.08, 1.08, 1.08], [1.12, 0.9, 1.0]];
    /* a few daisy colonies (clusters of 5-9) plus scattered singles */
    const colonies = [];
    for (let i = 0; i < 22; i++) {
      const a = rng() * Math.PI * 2, r = 2.5 + Math.sqrt(rng()) * 24;
      colonies.push([Math.cos(a) * r, -8 + Math.sin(a) * r]);
    }
    let fp = 0; guard = 0;
    while (fp < N_FL && guard++ < 6000) {
      let x, z;
      if (fp < 150) {
        const c = colonies[fp % colonies.length];
        x = c[0] + (rng() - 0.5) * 2.4; z = c[1] + (rng() - 0.5) * 2.4;
      } else {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 34;
        x = Math.cos(a) * r; z = -8 + Math.sin(a) * r;
      }
      if (z > -35 && z < 16 && Math.abs(x - pathX(z)) < 1.0) continue;
      if (Math.hypot(x - 0, z + 36) < 2.6) continue;
      P.set(x, terrainH(x, z) - 0.02, z);
      Q.setFromAxisAngle(up, rng() * Math.PI * 2);
      const sc = 0.55 + rng() * 0.55;
      S.set(sc, sc, sc);
      M.compose(P, Q, S);
      fInst.setMatrixAt(fp, M);
      const tt = tints[Math.floor(rng() * tints.length)];
      col.setRGB(tt[0], tt[1], tt[2]);
      fInst.setColorAt(fp, col);
      fp++;
    }
    fInst.instanceMatrix.needsUpdate = true;
    if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
    group.add(fInst);
  }

  /* ---- v6 natural flagstone path: soil/moss bed ribbon + irregular polygonal stone slabs packed tightly ---- */
  {
    const pathX = (z) => { const i = (15 - z) / 3.2; return Math.sin(i * 0.9) * 1.9; };
    const soilMat = new THREE.MeshStandardMaterial({
      map: tex.grass.map, color: 0xd6d3b4, normalMap: tex.grass.normal, normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 1.0, metalness: 0.0, envMapIntensity: 0.05,
    });
    addMacroFX(soilMat, {
      tag: 'field-pathbed', origin: [440, 0], height: 0, freq: 0.5, macro: 0.85, dampFreq: 0.4, damp: 0.9, roughVar: 0.2,
      tintA: [0.88, 0.92, 0.80], tintB: [1.20, 1.12, 0.86],
      custom: `
        /* trampled earth showing through the grass along the path */
        float earth = smoothstep(0.46, 0.76, mwFbm(mp.xz * 0.85 + vec2(11.0, 4.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.28, 1.05, 0.74), earth * 0.55);
        diffuseColor.rgb *= 0.92 + 0.18 * mwFbm(mp.xz * 2.1 + vec2(3.0, 8.0));
      `,
    });
    {
      const segs = 44, z0 = 15.5, z1 = -34.5, halfW = 0.84;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const z = z0 + (z1 - z0) * i / segs;
        const cx = pathX(z);
        const wob = 0.08 * Math.sin(z * 0.9 + 1.3);
        for (const sx of [-1, 1]) {
          const x = cx + sx * (halfW + wob);
          pos.push(x, terrainMeshH(x, z) + 0.012, z);
          uv.push((sx + 1) * 0.5 * 1.1, i * 0.5);
        }
        if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const ribbon = new THREE.Mesh(g, soilMat); ribbon.receiveShadow = true; ribbon.name = 'pathBed'; group.add(ribbon);
    }
    const stoneMat = new THREE.MeshStandardMaterial({
      map: tex.marble.map, color: 0xd9cfbb, roughness: 0.93,
      normalMap: tex.marble.normal, normalScale: new THREE.Vector2(1.3, 1.3), envMapIntensity: 0.07,
    });
    addMacroFX(stoneMat, {
      tag: 'field-flagstone', origin: [440, 0], height: 0, freq: 0.85, macro: 0.75, dampFreq: 0.6, damp: 0.8, roughVar: 0.24,
      tintA: [0.92, 0.93, 0.90], tintB: [1.08, 1.04, 0.95],
      custom: `
        float em = mwFbm(mp.xz * 3.1 + vec2(2.0, 7.0));
        diffuseColor.rgb *= 0.96 + 0.12 * em;
        float moss = smoothstep(0.52, 0.82, mwFbm(mp.xz * 1.7 + vec2(19.0, 3.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.88, 0.64), moss * 0.32);
        /* v7 wetness — rain-damp films on the flagstones: darker and glossier where water pools */
        float wet = smoothstep(0.50, 0.72, mwFbm(mp.xz * 1.3 + vec2(33.0, 8.0)));
        diffuseColor.rgb *= mix(1.0, 0.80, wet);
        roughnessFactor = mix(roughnessFactor, 0.30, wet * 0.75);
      `,
    });
    const frng = mulberry32(9090);
    const makeFlagstoneGeo = () => {
      const n = 7 + Math.floor(frng() * 3);
      const pts = [];
      const radius = 0.46;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (frng() - 0.5) * 0.36;
        const r = radius * (0.80 + frng() * 0.32);
        pts.push([Math.cos(a) * r * 1.14, Math.sin(a) * r * 0.90]);
      }
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, steps: 1, curveSegments: 1 });
      geo.rotateX(-Math.PI / 2);
      scaleUV(geo, 0.42, 0.42);
      geo.computeVertexNormals();
      return geo;
    };
    const NV = 5;
    const buckets = [];
    const decalM = [];
    for (let i = 0; i < NV; i++) buckets.push([]);
    const variants = [];
    for (let i = 0; i < NV; i++) variants.push(makeFlagstoneGeo());
    const pushStone = (x, z, sc, rot, sq) => {
      const v = Math.floor(frng() * NV);
      const gy = terrainMeshH(x, z);
      buckets[v].push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, gy + 0.002, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((frng() - 0.5) * 0.03, rot, (frng() - 0.5) * 0.03)),
        new THREE.Vector3(sc, 0.85 + frng() * 0.20, sc * sq)));
      decalM.push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, gy + 0.016, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot),
        new THREE.Vector3(1.08 * sc, 1, 0.94 * sc * sq)));
    };
    let row = 0;
    for (let z = 14.2; z > -34.0; z -= 0.54) {
      const cx = pathX(z);
      const side = (row % 2 === 0) ? 1 : -1;
      const jit = (frng() - 0.5) * 0.12;
      pushStone(cx - 0.36 + jit, z + (frng() - 0.5) * 0.08, 0.86 + frng() * 0.20, frng() * Math.PI, 0.82 + frng() * 0.22);
      pushStone(cx + 0.38 + jit, z - 0.26 + (frng() - 0.5) * 0.08, 0.86 + frng() * 0.20, frng() * Math.PI, 0.82 + frng() * 0.22);
      if (frng() < 0.45) pushStone(cx + side * (1.0 + frng() * 0.14), z + 0.18, 0.44 + frng() * 0.18, frng() * Math.PI, 0.8 + frng() * 0.2);
      row++;
    }
    buckets.forEach((mats, i) => {
      const im = addInstanced(group, variants[i], stoneMat, mats, { cast: false, receive: true });
      if (im) { im.frustumCulled = false; im.name = 'flagstone'; }
    });
    /* (v6) no stacked black contact sprites under the stones — overlapping radial decals turned the gaps
     * between slabs into dark mud bands. The damp soil ribbon + bevel shading ground the stones naturally instead. */
  }

  /* ---- pollen / petal bokeh drifting over the meadow (Gemini ④·⑥: floating light particles) ---- */
  const pollenArr = [];
  const pollenGeo = new THREE.BufferGeometry();
  const POLLEN_N = 170;
  {
    const rng = mulberry32(6262);
    const pos = new Float32Array(POLLEN_N * 3);
    for (let i = 0; i < POLLEN_N; i++) {
      const a = rng() * TAU, r = 2 + Math.sqrt(rng()) * 34;
      const x = Math.cos(a) * r, z = -8 + Math.sin(a) * r;
      const y = terrainH(x, z) + 0.4 + rng() * 5.2;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      pollenArr.push({ vx: (rng() - 0.5) * 0.35, vy: 0.06 + rng() * 0.18, vz: (rng() - 0.5) * 0.35, ph: rng() * TAU });
    }
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: tex.glow, color: hdr(1.30, 1.12, 0.96), size: 0.17, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false, fog: false,
    });
    const pts = new THREE.Points(pollenGeo, mat);
    pts.frustumCulled = false; pts.renderOrder = 6; pts.visible = full; group.add(pts);
  }

  /* ---- v7 ground decals (damp earth patches along the path) + low drifting meadow mist ---- */
  const fieldMist = [];
  {
    const grng = mulberry32(4747);
    const dustM = [];
    const spots = [
      [1.9, 12.0, 3.4], [-2.2, 6.5, 3.8], [2.6, 0.5, 3.6], [-1.8, -5.0, 4.2], [2.2, -11.5, 3.8],
      [-2.4, -17.0, 4.4], [0.8, -23.0, 3.6], [-1.5, -28.5, 3.2], [11.5, 4.5, 5.0], [-12.5, -8.0, 4.6], [6.8, -16.5, 4.0], [-7.4, 6.0, 4.2],
    ];
    for (const [gx, gz, gs] of spots) {
      const y = terrainMeshH(gx, gz) + 0.022;
      dustM.push(floorDecalM(gx, y, gz, grng() * TAU, gs, gs * (0.75 + grng() * 0.4)));
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    const im = addInstanced(group, geo, makeDecalMat(tex.dust, { opacity: 0.72, color: 0x7a6a4e, roughness: 1.0 }), dustM, { receive: true });
    if (im) im.renderOrder = 1;
    fieldStats.decals += dustM.length;
    const mrng = mulberry32(5858);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.4;
      const r = 12 + mrng() * 24;
      const mx = Math.cos(a) * r, mz = -8 + Math.sin(a) * r;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.mist, color: hdr(0.80, 0.84, 0.90), transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      sp.scale.set(20 + mrng() * 12, 4.4 + mrng() * 2.2, 1);
      sp.position.set(mx, terrainH(mx, mz) + 1.0, mz); sp.renderOrder = 3; group.add(sp);
      fieldMist.push({ sp, bx: mx, bz: mz, ph: mrng() * 6.28, base: 0.045 + mrng() * 0.035 });
    }
    fieldStats.mist = fieldMist.length;
  }

  /* ---- final white door on the hill (cinematic glow, v6: matte weathered paint + surface breakup so it belongs to the dusk light) ---- */
  const DOOR_Z = -36;
  const doorY = terrainH(0, DOOR_Z);
  const doorGroup = new THREE.Group();
  {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xfdf8f0, roughness: 0.62, metalness: 0.0, emissive: 0xfff0d8, emissiveIntensity: 0.30, envMapIntensity: 0.30 });
    addMacroFX(frameMat, {
      tag: 'field-door-frame', origin: [440, 0], height: 0, freq: 2.2, macro: 0.75, dampFreq: 1.4, damp: 0.6, roughVar: 0.25,
      tintA: [0.93, 0.94, 0.95], tintB: [1.03, 1.0, 0.95],
      custom: `float gr = mwFbm(mp.xz * 3.0 + vec2(mp.y * 2.0, 4.0)); diffuseColor.rgb *= 0.90 + 0.16 * gr;`,
    });
    const jambL = new THREE.Mesh(roundedBoxGeo(0.16, 2.64, 0.22, 0.022, 2), frameMat); jambL.position.set(-0.68, 1.32, 0);
    const jambR = jambL.clone(); jambR.position.x = 0.68;
    const lintel = new THREE.Mesh(roundedBoxGeo(1.52, 0.16, 0.22, 0.022, 2), frameMat); lintel.position.set(0, 2.6, 0);
    const panelMat = new THREE.MeshStandardMaterial({ map: tex.door.map, normalMap: tex.door.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.64, color: 0xffffff, emissive: 0xfff2da, emissiveIntensity: 0.36, envMapIntensity: 0.30 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.5, 0.1), panelMat);
    panel.position.set(0, 1.25, 0.02);
    const step = new THREE.Mesh(roundedBoxGeo(2.2, 0.16, 1.2, 0.025, 2), new THREE.MeshStandardMaterial({ color: 0xe9e0d2, roughness: 0.84, envMapIntensity: 0.12 }));
    step.position.set(0, 0.02, 0.35);
    doorGroup.add(jambL, jambR, lintel, panel, step);
    // dream halo ring
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.045, 8, 64), new THREE.MeshBasicMaterial({ color: hdr(1.9, 1.5, 1.85), transparent: true, opacity: 0.85, toneMapped: false }));
    halo.position.set(0, 1.55, -0.1);
    doorGroup.add(halo);
    doorGroup.userData.halo = halo;
    // blazing doorway light (HDR → bloom)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 2.62), new THREE.MeshBasicMaterial({ color: hdr(1.9, 1.62, 1.25), toneMapped: false }));
    glow.position.set(0, 1.27, -0.09); doorGroup.add(glow);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(1.25, 1.02, 0.78), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(7.5, 7.5, 1); sp.position.set(0, 1.5, -0.28); doorGroup.add(sp);
    doorGroup.userData.glow = sp;
    const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.godray, color: hdr(1.25, 1.0, 0.8), transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp2.scale.set(3.4, 9.5, 1); sp2.position.set(0, 3.2, -0.3); doorGroup.add(sp2);
    const light = new THREE.PointLight(0xfff0cc, 26, 24, 2);
    light.position.set(0, 2.3, 1.3); doorGroup.add(light);
    doorGroup.position.set(0, doorY + 0.08, DOOR_Z);
    group.add(doorGroup);
  }

  /* ---- fragments ---- */
  const fragSpec = [[-15, 8], [13, -6], [-25, -25], [23, -19]];
  const fragments = fragSpec.map(([x, z], i) => {
    const g = makeTape(tex, 0xffdcf2);
    const y = terrainH(x, z) + 1.45;
    g.position.set(x, y, z);
    group.add(g);
    return { x, z, y, baseY: y, mesh: g, collected: false, id: `field-${i}` };
  });

  /* ---- observer spots ---- */
  const observerSpots = [
    { x: -30, z: -42 }, { x: 32, z: -46 }, { x: -46, z: 2 }, { x: 46, z: -12 },
    { x: 0, z: -56 }, { x: -20, z: 30 }, { x: 25, z: 34 }, { x: -40, z: -18 }, { x: 40, z: -32 },
  ];

  /* ---- lights (v7: low golden-hour backlight from the dusk sun in the north-west + cool grey-blue sky fill) ---- */
  const hemi = new THREE.HemisphereLight(0xa9b8d0, 0x5e624c, 0.60); group.add(hemi);
  const amb = new THREE.AmbientLight(0x625a52, 0.045); group.add(amb);
  const sun = new THREE.DirectionalLight(0xffe2c2, 2.44);
  sun.position.set(-82, 40, -84); group.add(sun);
  const sunT = new THREE.Object3D(); sunT.position.set(0, 0, -8); group.add(sunT); sun.target = sunT;
  /* PCFSoft shadow-mapped dusk sun: arches & lone window walls throw long soft shadows across the grass */
  sun.castShadow = full;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -52; sun.shadow.camera.right = 52;
  sun.shadow.camera.top = 52; sun.shadow.camera.bottom = -52;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 210;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  sun.shadow.camera.updateProjectionMatrix();

  function update(dt, t, ctx) {
    grassUniforms.uTime.value = t;
    if (full) {
      const pa = pollenGeo.attributes.position;
      for (let i = 0; i < POLLEN_N; i++) {
        const m = pollenArr[i];
        const x = pa.getX(i) + (m.vx + Math.sin(t * 0.5 + m.ph) * 0.22) * dt;
        let y = pa.getY(i) + m.vy * dt;
        const z = pa.getZ(i) + (m.vz + Math.cos(t * 0.43 + m.ph) * 0.22) * dt;
        if (y > terrainH(x, z) + 6.2) y = terrainH(x, z) + 0.3;
        pa.setXYZ(i, x, y, z);
      }
      pa.needsUpdate = true;
    }
    // clouds drift
    for (const c of clouds) {
      c.sp.position.x += c.speed * dt;
      if (c.sp.position.x > 190) c.sp.position.x = -190;
      c.sp.position.y = c.baseY + Math.sin(t * 0.12 + c.ph) * 1.5;
    }
    // eyeball looks around
    eyeball.position.y = 11.5 + Math.sin(t * 0.4) * 0.5;
    eyeball.rotation.y = eyeBaseYaw + Math.sin(t * 0.27) * 0.32;
    eyeball.rotation.x = -0.06 + Math.sin(t * 0.19) * 0.06;
    // clock
    clock.position.y = 11 + Math.sin(t * 0.33 + 1.2) * 0.55;
    clock.rotation.z = Math.sin(t * 0.21) * 0.06;
    const mA = t * 0.35, hA = t * 0.03;
    for (const hd of clockHands) {
      // both faces show the same time: back face is mirrored so its hand rotation flips sign
      hd.minute.rotation.z = -mA * hd.side;
      hd.hour.rotation.z = -hA * hd.side;
    }
    // door breathing glow
    const g = doorGroup.userData.glow;
    g.material.opacity = 0.55 + Math.sin(t * 1.4) * 0.08;
    doorGroup.userData.halo.rotation.z = t * 0.15;
    /* low meadow mist drifts and breathes */
    for (const m of fieldMist) {
      m.sp.position.x = m.bx + Math.sin(t * 0.05 + m.ph) * 1.8;
      m.sp.position.z = m.bz + Math.cos(t * 0.04 + m.ph) * 1.2;
      m.sp.material.opacity = m.base * (0.75 + 0.25 * Math.sin(t * 0.18 + m.ph));
    }
    ctx = ctx;
  }

  return {
    id: 2, kicker: 'DREAM FINALE', name: '파스텔 들판', sub: 'THE WHITE DOOR',
    origin, group, colliders: [], surface: 'grass', eyeY: EYE,
    spawn: { x: 0, z: 20, yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: DOOR_Z + 1.6, r: 2.9, group: doorGroup, sign: null },
    observerSpots, observerY: null, // computed per-position from terrain
    boundary: { cx: 0, cz: -6, r: 64 },
    groundY, observerGround: terrainH, sun, envMap: null, stats: fieldStats,
    fog: { color: 0xa89c90, density: 0.0100, viewDist: 70 },
    bg: 0xa89c90, exposure: 0.85,
    grade: {
      contrast: 1.10, sat: 0.82, gain: [1.01, 0.995, 0.985], lift: [0.050, 0.050, 0.054],
      shadowTint: [0.000, 0.004, 0.012], highTint: [0.012, 0.008, 0.004],
      /* v7 split toning — cool lavender shadows × soft peach dusk highlights (gentler than the interiors) */
      split: 0.34, splitS: [0.90, 0.95, 1.10], splitH: [1.08, 0.99, 0.90],
      barrel: 0.018, ca: 0.16, grain: 0.030, vignette: 0.16, scan: 0.005,
      bloom: 0.14, threshold: 1.40, knee: 0.25,
      halation: 0.04, breath: 0.22, sCurve: 0.14,
      toe: 0.0, hiDesat: 0.22, soft: 0.035, roll: 0.86,
    },
    update,
  };
}

/* ====================================================================== */
export function buildAllZones(renderer, opts = {}) {
  const photo = opts.photo || null;
  const tex = {
    /* AI photoreal PBR sets (loaded locally by THREE.TextureLoader) — procedural fallbacks if unavailable */
    wallpaper: photo?.wallpaper || createWallpaperSet(),
    carpet: photo?.carpet || createCarpetSet(),
    ceiling: photo?.ceiling || createCeilingSet(),
    poolWall: photo?.poolWall || createPoolWallSet(),
    poolFloor: photo?.poolFloor || createPoolFloorSet(),
    poolCeil: createPoolCeilingSet(),
    poolCol: createPoolColumnSet(),
    caustic: createCausticTexture(),
    grass: photo?.grass || createGrassSet(),
    cloud: createCloudTexture(),
    iris: createIrisTexture(),
    clock: createClockTexture(),
    door: createDoorTexture(),
    cardboard: createCardboardTexture(),
    grimeStreak: createGrimeStreakTexture(),
    soil: createSoilTexture(),
    exitSign: createExitSignTexture(),
    tape: createTapeTexture(),
    godray: createGodrayTexture(),
    glow: createGlowTexture(),
    window: createWindowTexture(),
    skyHole: createSkyHoleTexture(),
    skyGradient: createSkyGradientTexture(),
    marble: photo?.marble || createMarbleSet(),
    flower: createFlowerTexture(),
    shadow: createShadowTexture(),
    wetBand: createWetBandTexture(),
    lampGlow: createLampGlowTexture(),
    foam: createFoamTexture(),
    foamRing: createFoamRingTexture(),
    /* architectural detail props */
    outletPlate: createOutletPlateTexture(),
    switchPlate: createSwitchPlateTexture(),
    ventGrille: createVentGrilleTexture(),
    grate: createGrateTexture(),
    roundVent: createRoundVentTexture(),
    lensDiffuser: createLensDiffuserTexture(),
    /* v7 — reel 10-tech decal / trigger / fog textures */
    crack: createCrackDecalTexture(),
    peel: createPeelPaintDecalTexture(),
    waterStain: createWaterStainDecalTexture(),
    paperDebris: createPaperDebrisTexture(),
    tileShard: createTileShardTexture(),
    dust: createDustDecalTexture(),
    doorwayGlow: createDoorwayGlowTexture(),
    roomPlate: {
      '3-1': createRoomPlateTexture('3-1'), '3-2': createRoomPlateTexture('3-2'),
      '3-3': createRoomPlateTexture('3-3'), '3-4': createRoomPlateTexture('3-4'),
    },
    mist: createMistTexture(),
  };
  tex.silhouette = createSilhouetteTexture();
  tex.sunPatch = createSunPatchTexture();
  const zones = [buildLobby(tex, opts), buildPool(tex, opts), buildField(tex, opts)];
  /* procedural HDR IBL per zone — PMREMGenerator.fromScene (HalfFloat HDR, values > 1 survive) */
  if (renderer && !opts.soft) {
    try {
      for (const z of zones) z.envMap = buildEnvMap(renderer, z.id);
    } catch (err) {
      console.warn('IBL environment generation skipped:', err);
    }
  }
  return { zones, tex };
}
