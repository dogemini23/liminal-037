/* zones.js — builds the three connected liminal zones (all procedural geometry + canvas textures) */
import * as THREE from '../vendor/three.module.js';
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
} from './textures.js';

export const EYE = 1.62;

/* ---------------------------------------------------------------- helpers */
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
    /* Level 37 — turquoise tiled hall, blazing HDR skylight above, bright side windows */
    envScene.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: hdr(0.05, 0.16, 0.18), side: THREE.BackSide })));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: hdr(0.08, 0.30, 0.33) }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -5.9; envScene.add(floor);
    const skyMat = new THREE.MeshBasicMaterial({ color: hdr(0.78, 0.94, 1.0).multiplyScalar(3.4), toneMapped: false });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), skyMat);
    sky.position.set(0, 5.95, 0); sky.rotation.x = Math.PI / 2; envScene.add(sky);
    const winMat = new THREE.MeshBasicMaterial({ color: hdr(0.65, 0.95, 1.0).multiplyScalar(1.6), toneMapped: false });
    for (const sx of [-1, 1]) for (const z of [-5, 5]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), winMat);
      w.position.set(sx * 9.9, 1.0, z); w.rotation.y = -sx * Math.PI / 2; envScene.add(w);
    }
  } else {
    /* Dream Finale — dusk pastel sky dome + low sun */
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 horizon = vec3(1.4, 0.72, 0.55) * 0.75;
          vec3 zenith = vec3(0.32, 0.38, 0.65) * 0.55;
          vec3 ground = vec3(0.30, 0.52, 0.40) * 0.45;
          vec3 sunDir = normalize(vec3(0.6, 0.18, -0.7));
          float sun = pow(max(dot(vDir, sunDir), 0.0), 120.0) * 4.5;
          vec3 c = mix(horizon, zenith, pow(max(h, 0.0), 0.6));
          c = mix(ground, c, smoothstep(-0.05, 0.08, vDir.y));
          gl_FragColor = vec4(c + vec3(1.0, 0.85, 0.6) * sun, 1.0);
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

/* exit door assembly */
function makeExitDoor(tex, { w = 1.04, h = 2.1, frameColor = 0x6b5a33, emissive = 0x000000, emissiveIntensity = 0 } = {}) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.62, emissive, emissiveIntensity });
  const doorMat = new THREE.MeshStandardMaterial({ map: tex.door, roughness: 0.62, emissive, emissiveIntensity: emissiveIntensity * 0.55 });
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.11, h + 0.12, 0.14), frameMat);
  jambL.position.set(-(w / 2 + 0.055), (h + 0.12) / 2, 0);
  const jambR = jambL.clone(); jambR.position.x = w / 2 + 0.055;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.12, 0.14), frameMat);
  lintel.position.set(0, h + 0.06, 0);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), doorMat);
  panel.position.set(0, h / 2, 0.01);
  g.add(jambL, jambR, lintel, panel);
  return g;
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

  /* ---- PBR materials (albedo + Sobel normal + roughness + baked IBL sheen) ---- */
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.wallpaper.map, normalMap: tex.wallpaper.normal, normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: tex.wallpaper.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.07,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.carpet.map, normalMap: tex.carpet.normal, normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: tex.carpet.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.12,
  });
  const ceilMat = new THREE.MeshStandardMaterial({
    map: tex.ceiling.map, normalMap: tex.ceiling.normal, normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: tex.ceiling.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.04,
  });

  /* ---- floor & ceiling ---- */
  {
    const fg = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
    fg.rotateX(-Math.PI / 2); scaleUV(fg, (HALF * 2) / 2.3, (HALF * 2) / 2.3);
    const floor = new THREE.Mesh(fg, floorMat); floor.position.y = 0; group.add(floor);
    const cg = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
    cg.rotateX(Math.PI / 2); scaleUV(cg, (HALF * 2) / 2.4, (HALF * 2) / 2.4);
    const ceil = new THREE.Mesh(cg, ceilMat); ceil.position.y = H; group.add(ceil);
  }

  /* ---- walls ---- */
  const WTH = 0.24;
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
      group.add(m);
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
      group.add(m);
      COLL.push({ x1: x - WTH / 2, z1: z1 - 0.03, x2: x + WTH / 2, z2: z2 + 0.03 });
      r = r2 + 1;
    }
  }

  /* ---- ceiling troffers: 3D metal trays + HDR emissive panels (instanced, 2 draw calls) ---- */
  const trayGeo = new THREE.BoxGeometry(1.44, 0.05, 0.84);
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x3c3520, roughness: 0.5, metalness: 0.45 });
  const trayMesh = new THREE.InstancedMesh(trayGeo, trayMat, COLS * ROWS);
  const panelGeo = new THREE.PlaneGeometry(1.22, 0.62); panelGeo.rotateX(Math.PI / 2);
  const panelMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const panelMesh = new THREE.InstancedMesh(panelGeo, panelMat, COLS * ROWS);
  trayMesh.frustumCulled = false; panelMesh.frustumCulled = false;
  const ON_COL = hdr(1.28, 1.12, 0.72);
  const OFF_COL = hdr(0.10, 0.085, 0.05);
  const tmpM = new THREE.Matrix4();
  const panels = [];
  /* additive warm light-spill plane under every troffer (Gemini ⑤: baked bloom without volumetrics) */
  const lampGlowGeo = new THREE.PlaneGeometry(2.5, 1.65); lampGlowGeo.rotateX(Math.PI / 2);
  const lampGlowMat = new THREE.MeshBasicMaterial({
    map: tex.lampGlow, color: hdr(1.0, 0.9, 0.62), transparent: true, opacity: 0.24,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const lampGlowMesh = new THREE.InstancedMesh(lampGlowGeo, lampGlowMat, COLS * ROWS);
  lampGlowMesh.frustumCulled = false; lampGlowMesh.renderOrder = 1;
  lampGlowMesh.visible = full;
  {
    let idx = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = cellX(c), z = cellZ(r);
      tmpM.makeTranslation(x, H - 0.026, z); trayMesh.setMatrixAt(idx, tmpM);
      tmpM.makeTranslation(x, H - 0.058, z); panelMesh.setMatrixAt(idx, tmpM);
      panelMesh.setColorAt(idx, ON_COL);
      tmpM.makeTranslation(x, H - 0.072, z); lampGlowMesh.setMatrixAt(idx, tmpM);
      panels.push({ x, z, idx, offUntil: 0, seed: rng() * 100, k: 1 });
      idx++;
    }
    trayMesh.instanceMatrix.needsUpdate = true;
    panelMesh.instanceMatrix.needsUpdate = true;
    panelMesh.instanceColor.needsUpdate = true;
    lampGlowMesh.instanceMatrix.needsUpdate = true;
    group.add(trayMesh, panelMesh, lampGlowMesh);
  }

  /* ---- moody lighting: dim ambient + pools of warm fluorescent light ---- */
  const hemi = new THREE.HemisphereLight(0xffe9b0, 0x241f0c, 0.16); group.add(hemi);
  const amb = new THREE.AmbientLight(0x6b5d30, 0.07); group.add(amb);

  /* ---- exit door on the north wall of cell (4,0) ---- */
  const doorZ = -HALF + WTH / 2 + 0.075;
  const doorGroup = makeExitDoor(tex, { frameColor: 0x6b5a2e });
  doorGroup.position.set(0, 0, doorZ + 0.02);
  group.add(doorGroup);
  // EXIT sign (HDR green → bloom)
  const signMat = new THREE.MeshBasicMaterial({ map: tex.exitSign, color: hdr(1.7, 1.7, 1.7), toneMapped: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.41), signMat);
  sign.position.set(0, 2.52, doorZ + 0.07);
  group.add(sign);
  const exitGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.45, 1.0, 0.62), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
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
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.62), new THREE.MeshStandardMaterial({ color: 0x513c25, roughness: 0.8 }));
    table.position.y = 0.28; tg.add(table);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 0.52), new THREE.MeshStandardMaterial({ color: 0x24211d, roughness: 0.5 }));
    body.position.y = 0.56 + 0.29; tg.add(body);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), new THREE.MeshBasicMaterial({ map: tvStatic.texture, color: hdr(1.6, 1.75, 1.85), toneMapped: false }));
    screen.position.set(0, 0.85, 0.262); tg.add(screen);
    const tvGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.5, 0.8, 1.0), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    tvGlow.scale.set(1.9, 1.5, 1); tvGlow.position.set(0, 0.85, 0.36); tg.add(tvGlow);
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
    const dd = makeExitDoor(tex, { frameColor: 0x6b5a2e });
    dd.scale.set(0.95, 0.95, 1);
    let placed = false;
    for (const [c, r, side] of [[4, 5, 'W'], [3, 4, 'N'], [5, 4, 'N'], [4, 3, 'E']]) {
      if (side === 'W' && W[r][c]) { dd.position.set(cellX(c) - CELL / 2 + WTH / 2 + 0.05, 0, cellZ(r)); dd.rotation.y = Math.PI / 2; placed = true; break; }
      if (side === 'E' && E[r][c]) { dd.position.set(cellX(c) + CELL / 2 - WTH / 2 - 0.05, 0, cellZ(r)); dd.rotation.y = -Math.PI / 2; placed = true; break; }
      if (side === 'N' && N[r][c]) { dd.position.set(cellX(c), 0, cellZ(r) - CELL / 2 + WTH / 2 + 0.05); placed = true; break; }
    }
    if (placed) group.add(dd);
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
    // light-pool assignment (6 nearest ceiling troffers)
    lightAcc += dt;
    if (lightAcc > 0.15) {
      lightAcc = 0;
      const px = ctx.px, pz = ctx.pz;
      const sorted = panels.slice().sort((a, b) => {
        const da = (a.x - px) * (a.x - px) + (a.z - pz) * (a.z - pz);
        const db = (b.x - px) * (b.x - px) + (b.z - pz) * (b.z - pz);
        return da - db;
      });
      for (let i = 0; i < ctx.poolLights.length; i++) {
        const L = ctx.poolLights[i], p = sorted[i];
        if (!p) { L.visible = false; continue; }
        L.visible = true;
        L.position.set(p.x, 2.58, p.z);
        L.intensity = 10 * p.k;
      }
    }
    // random fluorescent flicker event
    if (t > nextEvent) {
      nextEvent = t + 1.1 + Math.random() * 2.6;
      let best = null, bd = 1e9;
      for (const p of panels) {
        const d = (p.x - ctx.px) ** 2 + (p.z - ctx.pz) ** 2;
        if (d < 28 * 28 && Math.random() < 0.35 && d < bd) { bd = d; best = p; }
      }
      if (best) { best.offUntil = t + 0.25 + Math.random() * 1.15; ctx.audio?.flickerBuzz?.(); }
    }
    for (const p of panels) {
      const k = t < p.offUntil ? ((Math.floor(t * 26 + p.seed) % 3) === 0 ? 1 : 0) : 1;
      if (k !== p.k) {
        p.k = k;
        panelMesh.setColorAt(p.idx, k ? ON_COL : OFF_COL);
        panelMesh.instanceColor.needsUpdate = true;
      }
    }
    // TV static
    if (tv) { tv.acc += dt; if (tv.acc > 0.11) { tv.acc = 0; tv.static.update(); } }
  }

  return {
    id: 0, kicker: 'LEVEL 0', name: '노란 복도', sub: 'THE LOBBY',
    origin, group, colliders: COLL, surface: 'carpet', eyeY: EYE,
    spawn: { x: cellX(START.c), z: cellZ(START.r), yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: -HALF + 0.95, r: 2.5, group: doorGroup, sign },
    observerSpots, observerY: 0.02, envMap: null,
    fog: { color: 0x5a4b22, density: 0.054, viewDist: 34 },
    bg: 0x2b2410, exposure: 0.90,
    grade: {
      contrast: 1.20, sat: 0.74, gain: [1.03, 0.985, 0.80], lift: [0.012, 0.014, 0.026],
      shadowTint: [-0.014, 0.002, 0.028], highTint: [0.040, 0.022, -0.02],
      barrel: 0.024, ca: 0.50, grain: 0.026, vignette: 0.58, scan: 0.022,
      bloom: 0.42, threshold: 0.88, knee: 0.4,
      halation: 0.22, breath: 1.1, sCurve: 0.20,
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
varying vec3 vWorld;
varying vec3 vPos;
${WATER_COMMON}
void main(){
  vec3 p = position;
  p.y += waveH(p.xz, uTime) + 0.32;
  vPos = p;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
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
varying vec3 vWorld;
varying vec3 vPos;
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
  fres = clamp(fres, 0.03, 0.80);
  vec3 R = reflect(-V, n);
  R.y = abs(R.y);
  vec3 L = normalize(uSunDir);

  /* sky gradient reflection (kept moderate so the teal water body reads through) */
  vec3 skyCol = mix(vec3(0.24, 0.42, 0.46), uSky * 0.62, smoothstep(0.0, 0.75, R.y));
  /* procedural skylight reflection: trace the reflected ray up to the ceiling (y = 7.5)
     and test whether it lands inside one of the 4 skylight openings */
  float tHit = (7.5 - vWorld.y) / max(R.y, 0.06);
  vec2 hp = vWorld.xz + R.xz * tHit;
  float inX = 1.0 - smoothstep(1.7, 2.15, abs(hp.x));
  float inZ = 0.0;
  for (int i = 0; i < 4; i++) {
    float zc = -15.0 + float(i) * 10.0;
    inZ = max(inZ, 1.0 - smoothstep(2.45, 3.05, abs(hp.y - zc)));
  }
  float skyMask = inX * inZ * smoothstep(0.02, 0.18, R.y);
  skyCol += vec3(1.0, 0.97, 0.88) * skyMask * 1.7;

  /* sun specular — pow 256 * 4.0 (Gemini ③) + soft sheen + sparkle crests */
  float sd = max(dot(R, L), 0.0);
  float spec = pow(sd, 256.0) * 4.0 + pow(sd, 40.0) * 0.30 + pow(sd, 8.0) * 0.04;
  float ripples = sin(vWorld.x*3.1 + uTime*1.05 + sin(vWorld.z*2.3 + uTime*0.5)*1.7)
                * sin(vWorld.z*3.7 - uTime*0.8 + sin(vWorld.x*1.9 + 0.4)*1.5);
  float glint = smoothstep(0.88, 1.0, ripples);

  /* Beer-Lambert depth absorption — red absorbed first (Gemini: vec3(0.85, 0.22, 0.14)) */
  float shade = 0.5 + 0.5*sin(vWorld.x*0.35 + vWorld.z*0.27 + uTime*0.2);
  vec3 base = mix(uDeep, uShallow, 0.14 + 0.30*shade + 0.42*ndv);
  vec3 trans = exp(-uAbsorb * (0.40 + 0.65 * shade));
  vec3 body = base * clamp(trans * 1.5, 0.28, 1.0);

  vec3 col = mix(body, skyCol, fres);
  col += uSunCol * (spec + glint * (0.04 + 0.26 * fres));
  float alpha = mix(0.24, 0.82, fres) + glint * 0.10 + skyMask * 0.24;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.97));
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
        float poolWallWet = smoothstep(0.30, 0.88, vPWPos.y + 0.07 * sin(vPWPos.x * 2.7 + vPWPos.z * 2.1));
        float poolFloorMul = mix(0.70, 1.0, smoothstep(0.0, 0.30, vPWPos.y));
        diffuseColor.rgb *= mix(0.50, 1.0, poolWallWet) * poolFloorMul;
        roughnessFactor *= mix(0.30, 1.0, smoothstep(0.30, 1.05, vPWPos.y));
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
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
  const TU = 1.44; // tile texture covers 1.44m (12cm tiles)

  const shared = {
    uCausticTex: { value: tex.caustic },
    uTime: { value: 0 },
    uCausticCol: { value: new THREE.Color().setRGB(0.55, 1.0, 0.95) },
    uCausticStr: { value: 0.30 },
  };

  /* ---- materials (glazed ceramic + Sobel normalMap + HDR IBL reflections) ---- */
  const wallMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolWall.map, normalMap: tex.poolWall.normal, normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: tex.poolWall.rough, roughness: 1.0, metalness: 0.0, color: 0xd2e2e0, envMapIntensity: 0.24,
  }), shared);
  const floorMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolFloor.map, normalMap: tex.poolFloor.normal, normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: tex.poolFloor.rough, roughness: 1.0, metalness: 0.0, color: 0x9ec6c6, envMapIntensity: 0.24,
  }), shared);
  const ceilMat = new THREE.MeshStandardMaterial({
    map: tex.poolCeil.map, normalMap: tex.poolCeil.normal, normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: tex.poolCeil.rough, roughness: 1.0, metalness: 0.0, color: 0xc6d6d2, emissive: 0x3f8e96, emissiveIntensity: 0.15, envMapIntensity: 0.07,
  });
  const colMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolCol.map, normalMap: tex.poolCol.normal, normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: tex.poolCol.rough, roughness: 1.0, metalness: 0.0, color: 0xd8e6e4, envMapIntensity: 0.20,
  }), shared);
  const archMat = addPoolWaterFX(new THREE.MeshStandardMaterial({
    map: tex.poolWall.map, normalMap: tex.poolWall.normal, normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: tex.poolWall.rough, roughness: 1.0, metalness: 0.0, color: 0xd2e2e0, envMapIntensity: 0.24,
  }), shared);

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
  const wetMat = new THREE.MeshBasicMaterial({ map: tex.wetBand, color: 0x0a3742, transparent: true, opacity: 0.9, depthWrite: false });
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

  /* ---- arcade: 2 rows of arch panels + columns ---- */
  const columnPos = [];
  const pierPos = [];
  {
    const BW = 3.0, OPEN = 2.0, SPRING = 4.0;
    const shape = new THREE.Shape();
    shape.moveTo(-BW, 0); shape.lineTo(-BW, H); shape.lineTo(BW, H); shape.lineTo(BW, 0);
    shape.lineTo(OPEN, 0); shape.lineTo(OPEN, SPRING);
    shape.absarc(0, SPRING, OPEN, 0, Math.PI, false);
    shape.lineTo(-OPEN, 0); shape.lineTo(-BW, 0);
    const archGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 22 });
    archGeo.rotateY(Math.PI / 2);
    scaleUV(archGeo, 1 / TU, 1 / TU);
    const bayCenters = [-21, -15, -9, -3, 3, 9, 15, 21];
    const colGeo = new THREE.BoxGeometry(1.12, H, 1.12); scaleUV(colGeo, 1.12 / TU, H / TU);
    const capGeo = new THREE.BoxGeometry(1.34, 0.36, 1.34); scaleUV(capGeo, 1.3 / TU, 0.4 / TU);
    const baseGeo = new THREE.BoxGeometry(1.34, 0.5, 1.34); scaleUV(baseGeo, 1.3 / TU, 0.5 / TU);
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
      }
      for (let k = 0; k <= 8; k++) {
        const zb = -24 + k * 6;
        const col = new THREE.Mesh(colGeo, colMat); col.position.set(ax, H / 2, zb);
        col.castShadow = true; col.receiveShadow = true; group.add(col);
        const cap = new THREE.Mesh(capGeo, colMat); cap.position.set(ax, H - 0.18, zb); cap.castShadow = true; group.add(cap);
        const base = new THREE.Mesh(baseGeo, colMat); base.position.set(ax, 0.25, zb); base.castShadow = true; base.receiveShadow = true; group.add(base);
        columnPos.push([ax, zb]);
      }
    }
  }

  /* ---- soft AO contact shadows under columns & piers (instanced decals on the floor) ---- */
  {
    const decalGeo = new THREE.PlaneGeometry(1, 1); decalGeo.rotateX(-Math.PI / 2);
    const decalMat = new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.72, depthWrite: false });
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
    const winMat = new THREE.MeshBasicMaterial({ map: tex.window, color: hdr(0.80, 0.96, 1.0) });
    const winGeo = new THREE.PlaneGeometry(2.5, 4.2);
    for (const zc of [-18, -6, 6, 18]) {
      const w1 = new THREE.Mesh(winGeo, winMat);
      w1.position.set(-XW + 0.03, 3.75, zc); w1.rotation.y = Math.PI / 2; group.add(w1);
      const w2 = new THREE.Mesh(winGeo, winMat);
      w2.position.set(XW - 0.03, 3.75, zc); w2.rotation.y = -Math.PI / 2; group.add(w2);
      for (const sx of [-1, 1]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.5, 0.78, 0.84), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.scale.set(5.6, 6.2, 1); sp.position.set(sx * (XW - 0.5), 3.8, zc); group.add(sp);
      }
    }
  }

  /* ---- ceiling with 4 skylight openings ---- */
  const skylights = [-15, -5, 5, 15];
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
    // blazing sky above the openings (HDR → strong bloom)
    const skyGeo = new THREE.PlaneGeometry(7, 44); skyGeo.rotateX(Math.PI / 2);
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: tex.skyHole, color: hdr(0.95, 1.06, 1.06), toneMapped: false }));
    sky.position.set(0, 10.6, 0); group.add(sky);
    for (const zc of skylights) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.8, 0.8, 0.7), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.scale.set(4.6, 5.8, 1); sp.position.set(0, 7.5, zc); group.add(sp);
    }
  }

  /* ---- volumetric god-ray shafts + sun patches on the water ---- */
  const sunDir = new THREE.Vector3(0.42, -1, -0.18).normalize();
  const godrayMats = [];
  const lightPatchGeo = new THREE.PlaneGeometry(3.8, 6.8); lightPatchGeo.rotateX(-Math.PI / 2);
  const lightPatchMat = new THREE.MeshBasicMaterial({
    map: tex.sunPatch, color: hdr(1.15, 1.0, 0.76), transparent: true, opacity: 0.20,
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
        map: tex.godray, color: hdr(1.10, 1.0, 0.78), transparent: true, opacity: 0.072,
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
  // skylight frames
  {
    const fMat = new THREE.MeshStandardMaterial({ color: 0xf8fcfa, roughness: 0.4, envMapIntensity: 1.0 });
    const fx = new THREE.BoxGeometry(0.18, 0.52, 6.36), fz = new THREE.BoxGeometry(4.36, 0.52, 0.18);
    for (const zc of skylights) {
      const a = new THREE.Mesh(fx, fMat); a.position.set(-2.06, H + 0.02, zc); a.castShadow = true; group.add(a);
      const b = new THREE.Mesh(fx, fMat); b.position.set(2.06, H + 0.02, zc); b.castShadow = true; group.add(b);
      const c1 = new THREE.Mesh(fz, fMat); c1.position.set(0, H + 0.02, zc - 3.06); c1.castShadow = true; group.add(c1);
      const d1 = new THREE.Mesh(fz, fMat); d1.position.set(0, H + 0.02, zc + 3.06); d1.castShadow = true; group.add(d1);
    }
  }

  /* ---- water surface (custom shader) ---- */
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.42, 1, 0.18).normalize() },
    uDeep: { value: new THREE.Color(0x07465c) },
    uShallow: { value: new THREE.Color(0x1c9ab0) },
    uSky: { value: new THREE.Color(0x8adbe6) },
    uSunCol: { value: new THREE.Color(0xffeecb) },
    uAbsorb: { value: new THREE.Vector3(0.85, 0.22, 0.14) },
  };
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
  }

  /* ---- waterline foam: perimeter froth strips + rings around every column base ---- */
  {
    const foamMat = new THREE.MeshBasicMaterial({
      map: tex.foam, color: hdr(0.90, 0.99, 0.98), transparent: true, opacity: 0.58,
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
      map: tex.foamRing, color: hdr(0.90, 0.99, 0.98), transparent: true, opacity: 0.62,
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
      map: tex.glow, color: hdr(1.0, 0.92, 0.74), size: 0.095, transparent: true, opacity: 0.5,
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
        map: tex.glow, color: hdr(0.75, 0.95, 0.95), transparent: true, opacity: 0.032,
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
    const fm = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 18, 48), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.22, metalness: 0.0, envMapIntensity: 0.45 }));
    fm.rotation.x = Math.PI / 2; fm.position.set(fx, 0.375, fz); fm.castShadow = true; group.add(fm);
    const sh = new THREE.Mesh(floatShadowGeo, floatShadowMat);
    sh.scale.set(r * 4.4, 1, r * 4.4); sh.position.set(fx, 0.02, fz); group.add(sh);
    floats.push({ mesh: fm, shadow: sh, bx: fx, bz: fz, ph });
  }
  addFloat(3.6, -1.5, 0xf5a9bb, 0, 0.44, 0.14);
  addFloat(1.5, 8.6, 0xffe08a, 1.7, 0.38, 0.12);
  addFloat(-2.2, -9.5, 0x9fe6d2, 3.1, 0.38, 0.12);
  addFloat(-6.2, 2.5, 0xfff3e0, 4.4, 0.38, 0.12);
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0xd6e6ea, roughness: 0.18, metalness: 0.9 });
    const lg = new THREE.Group();
    for (const dz of [-0.22, 0.22]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 10), metal);
      rail.position.set(0, 0.52, dz); rail.castShadow = true; lg.add(rail);
      const bend = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 16, Math.PI), metal);
      bend.position.set(-0.13, 1.05, dz); bend.rotation.y = Math.PI / 2; bend.rotation.z = 0; lg.add(bend);
    }
    for (const dy of [0.45, 0.75]) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 8), metal);
      rung.rotation.x = Math.PI / 2; rung.position.set(0, dy, 0); lg.add(rung);
    }
    lg.position.set(-12.55, 0.05, 7.5);
    group.add(lg);
  }

  /* ---- exit door (white, glowing) at north wall ---- */
  const doorGroup = makeExitDoor(tex, { w: 1.2, h: 2.55, frameColor: 0xf3fbff, emissive: 0x86e6dc, emissiveIntensity: 0.62 });
  doorGroup.position.set(0, 0.02, -ZL + 0.08);
  group.add(doorGroup);
  const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.43), new THREE.MeshBasicMaterial({ map: tex.exitSign, color: hdr(1.25, 1.25, 1.25), toneMapped: false }));
  doorSign.position.set(0, 3.12, -ZL + 0.06); group.add(doorSign);
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(0.5, 0.85, 0.78), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  doorGlow.scale.set(3.0, 3.6, 1); doorGlow.position.set(0, 1.5, -ZL + 0.35); group.add(doorGlow);

  /* ---- lights ---- */
  const hemi = new THREE.HemisphereLight(0xd8f6ff, 0x0b4a58, 0.16); group.add(hemi);
  const amb = new THREE.AmbientLight(0x4fb4c0, 0.04); group.add(amb);
  const sun = new THREE.DirectionalLight(0xfff2d6, 1.70);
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
  const doorLight = new THREE.PointLight(0xa8ffe6, 5, 9, 2); doorLight.position.set(0, 2.4, -ZL + 1.2); group.add(doorLight);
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
      m.sp.material.opacity = 0.026 + 0.014 * (0.5 + 0.5 * Math.sin(t * 0.23 + m.ph));
    }
    doorGlow.material.opacity = 0.19 + Math.sin(t * 1.7) * 0.03;
    for (const m of godrayMats) m.opacity = 0.072 + Math.sin(t * 0.5) * 0.010;
    lightPatchMat.opacity = 0.20 + Math.sin(t * 0.6) * 0.025;
  }

  return {
    id: 1, kicker: 'LEVEL 37', name: '수영장 홀', sub: 'POOLROOMS · DREAMCORE',
    origin, group, colliders: COLL, surface: 'water', eyeY: EYE,
    spawn: { x: 0, z: 19.5, yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: -ZL + 1.25, r: 2.6, group: doorGroup, sign: doorSign },
    observerSpots, observerY: 0.34, sun, envMap: null,
    fog: { color: 0x86d6da, density: 0.010, viewDist: 62 },
    bg: 0x86d6da, exposure: 0.90,
    grade: {
      contrast: 1.14, sat: 1.02, gain: [0.97, 1.01, 1.035], lift: [0.0, 0.008, 0.013],
      shadowTint: [-0.014, 0.006, 0.024], highTint: [0.02, 0.016, 0.0],
      barrel: 0.022, ca: 0.45, grain: 0.018, vignette: 0.42, scan: 0.018,
      bloom: 0.44, threshold: 0.95, knee: 0.4,
      halation: 0.24, breath: 0.8, sCurve: 0.15,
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
  p.x += sway * bend * 0.30 * uSway;
  p.z += cos(uTime * 1.1 + ip.z * 0.3) * bend * 0.13 * uSway;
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
  vec3 c = mix(uBase, uTip, vH * vH) * vCol;
  c *= 0.78 + 0.34 * vH;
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
  const terrainH = (x, z) =>
    1.6 * Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.04 + 0.2)
    + 0.9 * Math.sin((x + z) * 0.026)
    + 0.35 * Math.sin(x * 0.12 + 1.0) * Math.sin(z * 0.1);
  const groundY = (x, z) => terrainH(x, z);

  const fogColor = new THREE.Color(0xefc9de);
  const fogDensity = 0.0044;

  /* ---- terrain ---- */
  {
    const geo = new THREE.PlaneGeometry(260, 260, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, terrainH(pos.getX(i), pos.getZ(i)) - 0.012);
    }
    geo.computeVertexNormals();
    scaleUV(geo, 260 / 5.2, 260 / 5.2);
    const mat = new THREE.MeshStandardMaterial({
      map: tex.grass.map, normalMap: tex.grass.normal, normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 1.0, metalness: 0.0, envMapIntensity: 0.06,
    });
    const ground = new THREE.Mesh(geo, mat); ground.receiveShadow = true; group.add(ground);
  }

  /* ---- sky dome (deeper dusk gradient) ---- */
  {
    const geo = new THREE.SphereGeometry(330, 32, 16);
    const mat = new THREE.MeshBasicMaterial({ map: tex.skyGradient, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false, color: hdr(1.0, 0.98, 1.0) });
    const dome = new THREE.Mesh(geo, mat); dome.renderOrder = -10; group.add(dome);
  }

  /* ---- sun glow sprite ---- */
  {
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: hdr(1.6, 1.12, 0.78), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sun.scale.set(58, 58, 1); sun.position.set(-125, 30, -178); group.add(sun);
  }

  /* ---- soft horizon haze band ---- */
  {
    const hazeMat = new THREE.SpriteMaterial({ map: tex.glow, color: hdr(1.0, 0.8, 0.76), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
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
    const palette = [0xffffff, 0xfff4fa, 0xf4efff, 0xeefcff, 0xffe9f2];
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.cloud, color: palette[i % palette.length], transparent: true,
        opacity: 0.42 + rng() * 0.26, depthWrite: false, fog: false, toneMapped: false,
      });
      const sp = new THREE.Sprite(mat);
      const a = rng() * Math.PI * 2, r = 70 + rng() * 140;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 25;
      const y = 20 + rng() * 38;
      sp.position.set(x, y, z);
      sp.scale.set(34 + rng() * 42, 15 + rng() * 13, 1);
      group.add(sp);
      clouds.push({ sp, speed: (0.5 + rng() * 0.8) * (rng() > 0.5 ? 1 : 0.7), baseY: y, ph: rng() * 10 });
    }
  }

  /* ---- giant dream eyeball ---- */
  const eyeball = new THREE.Group();
  let eyeBaseYaw = 0;
  {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(3.0, 32, 24), new THREE.MeshStandardMaterial({ color: 0xf7f3f6, roughness: 0.28, envMapIntensity: 0.3 }));
    ball.castShadow = true;
    eyeball.add(ball);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(1.38, 40), new THREE.MeshBasicMaterial({ map: tex.iris, color: hdr(1.05, 1.05, 1.1) }));
    iris.position.z = 3.02; eyeball.add(iris);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.07, 8, 40), new THREE.MeshStandardMaterial({ color: 0xdfe2f8, roughness: 0.4 }));
    rim.position.z = 3.0; eyeball.add(rim);
    group.add(eyeball);
    eyeball.position.set(-17, 11.5, -27);
    eyeball.lookAt(new THREE.Vector3(origin.x + 0, 4, origin.z + 6));
    const dir = new THREE.Vector3(0 - (-17), 0, 6 - (-27)).normalize();
    eyeBaseYaw = Math.atan2(dir.x, dir.z);
  }

  /* ---- floating clock — DOUBLE-SIDED (digits read correctly from either side) ---- */
  const clock = new THREE.Group();
  const clockHands = [];
  {
    const faceMat = new THREE.MeshBasicMaterial({ map: tex.clock, transparent: true, alphaTest: 0.35 });
    const geo = new THREE.CircleGeometry(2.7, 48);
    const faceF = new THREE.Mesh(geo, faceMat); faceF.position.z = 0.05; clock.add(faceF);
    const faceB = new THREE.Mesh(geo, faceMat); faceB.position.z = -0.05; faceB.rotation.y = Math.PI; clock.add(faceB);
    // inner backing disc so the middle isn't see-through
    const back = new THREE.Mesh(new THREE.CircleGeometry(2.35, 40), new THREE.MeshStandardMaterial({ color: 0xf3ece2, roughness: 0.5 }));
    back.position.z = 0; clock.add(back);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.17, 12, 56), new THREE.MeshStandardMaterial({ color: 0xc7b4e8, roughness: 0.42, emissive: 0x4a3a70, emissiveIntensity: 0.22 }));
    clock.add(rim);
    const hm = new THREE.MeshBasicMaterial({ color: 0x5b5088 });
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
  const archMat = new THREE.MeshStandardMaterial({
    map: tex.marble.map, normalMap: tex.marble.normal, normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.62, metalness: 0.0, color: 0xfffcf6, emissive: 0x4a4450, emissiveIntensity: 0.05, envMapIntensity: 0.18,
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
    for (const sp of specs) {
      const m = new THREE.Mesh(gateGeo, archMat);
      const yl = terrainH(-2.5 * sp.s, sp.z), yr = terrainH(2.5 * sp.s, sp.z);
      m.position.set(sp.x, Math.min(yl, yr, terrainH(sp.x, sp.z)) - 0.22, sp.z);
      m.scale.setScalar(sp.s);
      m.rotation.y = sp.rotY;
      if (sp.tiltZ) m.rotation.z = sp.tiltZ;
      if (Math.abs(sp.x) < 34 && sp.z > -44 && sp.z < 28) { m.castShadow = true; m.receiveShadow = true; }
      group.add(m);
      // soft ground shadow decal beneath each near gate
      if (Math.abs(sp.x) < 30 && sp.z > -40 && sp.z < 25) {
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, opacity: 0.22, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2;
        sh.scale.set(6.5 * sp.s, 2.4 * sp.s, 1);
        sh.rotation.z = -sp.rotY;
        sh.position.set(sp.x, terrainH(sp.x, sp.z) + 0.03, sp.z);
        group.add(sh);
      }
    }
  }

  /* ---- lone window walls: white plaster structures with glowing sky panes ---- */
  {
    const glassMat = new THREE.MeshBasicMaterial({ map: tex.window, color: hdr(1.05, 1.25, 1.3), side: THREE.DoubleSide });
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

  /* ---- instanced wind-swept grass tufts & wildflowers ---- */
  const grassUniforms = { uTime: { value: 0 }, uSway: { value: 1.0 } };
  {
    const rng = mulberry32(5151);
    const bladeGeo = makeBladeGeometry(0.10, 0.5);
    const grassMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: grassUniforms.uTime, uSway: grassUniforms.uSway,
        uTip: { value: new THREE.Vector3(0.96, 1.04, 0.92) },
        uBase: { value: new THREE.Vector3(0.16, 0.22, 0.18) },
        uFogColor: { value: fogColor.clone() },
        uFogDensity: { value: fogDensity },
      },
      vertexShader: GRASS_VERT, fragmentShader: GRASS_FRAG, side: THREE.DoubleSide,
    });
    const N_GRASS = 860;
    const gInst = new THREE.InstancedMesh(bladeGeo, grassMat, N_GRASS);
    gInst.frustumCulled = false;
    const colors = [0x4f9a72, 0x5aa87e, 0x66b386, 0x74bc8e, 0x47916a, 0x60ad82, 0x82c698];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const pathX = (z) => { const i = (15 - z) / 3.2; return Math.sin(i * 0.9) * 1.9; };
    let placed = 0, guard = 0;
    while (placed < N_GRASS && guard++ < 8000) {
      let x, z;
      if (placed < 640) { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 27; x = Math.cos(a) * r; z = -8 + Math.sin(a) * r; }
      else { const a = rng() * Math.PI * 2, r = 27 + rng() * 30; x = Math.cos(a) * r; z = -8 + Math.sin(a) * r; }
      if (z > -35 && z < 16 && Math.abs(x - pathX(z)) < 0.85) continue; // keep stepping stones clear
      if (Math.hypot(x - 0, z + 36) < 2.6) continue; // keep the white door base clear
      P.set(x, terrainH(x, z) - 0.02, z);
      Q.setFromAxisAngle(up, rng() * Math.PI * 2);
      const sc = 0.48 + rng() * 0.62;
      S.set(0.8 + rng() * 0.6, sc, 1);
      M.compose(P, Q, S);
      gInst.setMatrixAt(placed, M);
      col.setHex(colors[Math.floor(rng() * colors.length)]);
      const v = 0.8 + rng() * 0.4;
      col.multiplyScalar(v);
      gInst.setColorAt(placed, col);
      placed++;
    }
    gInst.count = placed;
    gInst.instanceMatrix.needsUpdate = true;
    if (gInst.instanceColor) gInst.instanceColor.needsUpdate = true;
    group.add(gInst);

    /* flowers */
    const flowerGeoL = makeCrossQuadGeometry(0.30, 0.46);
    const flowerMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: grassUniforms.uTime, uMap: { value: tex.flower },
        uFogColor: { value: fogColor.clone() }, uFogDensity: { value: fogDensity },
      },
      vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, side: THREE.DoubleSide,
    });
    const N_FL = 190;
    const fInst = new THREE.InstancedMesh(flowerGeoL, flowerMat, N_FL);
    fInst.frustumCulled = false;
    const tints = [[1.10, 1.04, 0.98], [1.12, 0.94, 1.04], [1.08, 1.02, 0.9], [0.92, 0.98, 1.14], [1.08, 1.08, 1.08], [1.12, 0.9, 1.0]];
    let fp = 0; guard = 0;
    while (fp < N_FL && guard++ < 4000) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 34;
      const x = Math.cos(a) * r, z = -8 + Math.sin(a) * r;
      if (z > -35 && z < 16 && Math.abs(x - pathX(z)) < 0.9) continue;
      if (Math.hypot(x - 0, z + 36) < 2.6) continue;
      P.set(x, terrainH(x, z) - 0.02, z);
      Q.setFromAxisAngle(up, rng() * Math.PI * 2);
      const sc = 0.65 + rng() * 0.62;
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

  /* ---- stepping-stone path from spawn toward the door ---- */
  {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xece0cf, roughness: 0.82 });
    const stoneGeo = new THREE.CircleGeometry(0.95, 18); stoneGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const z = 15 - i * 3.2;
      const x = Math.sin(i * 0.9) * 1.9;
      const m = new THREE.Mesh(stoneGeo, stoneMat);
      m.position.set(x, terrainH(x, z) + 0.035, z);
      m.scale.set(1, 1, 0.7 + (i % 3) * 0.1);
      m.receiveShadow = true;
      group.add(m);
    }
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

  /* ---- final white door on the hill (cinematic glow) ---- */
  const DOOR_Z = -36;
  const doorY = terrainH(0, DOOR_Z);
  const doorGroup = new THREE.Group();
  {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xfdf8f0, roughness: 0.5, emissive: 0xfff0d8, emissiveIntensity: 0.5 });
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.64, 0.22), frameMat); jambL.position.set(-0.68, 1.32, 0);
    const jambR = jambL.clone(); jambR.position.x = 0.68;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 0.22), frameMat); lintel.position.set(0, 2.6, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.5, 0.1), new THREE.MeshStandardMaterial({ map: tex.door, roughness: 0.5, color: 0xffffff, emissive: 0xfff2da, emissiveIntensity: 0.55 }));
    panel.position.set(0, 1.25, 0.02);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.2), new THREE.MeshStandardMaterial({ color: 0xf5ecdf, roughness: 0.8 }));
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

  /* ---- lights ---- */
  const hemi = new THREE.HemisphereLight(0xd6e4ff, 0x6fb07a, 0.26); group.add(hemi);
  const amb = new THREE.AmbientLight(0xc9b6f2, 0.03); group.add(amb);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.9);
  sun.position.set(-70, 74, 46); group.add(sun);
  const sunT = new THREE.Object3D(); sunT.position.set(0, 0, -12); group.add(sunT); sun.target = sunT;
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
    ctx = ctx;
  }

  return {
    id: 2, kicker: 'DREAM FINALE', name: '파스텔 들판', sub: 'THE WHITE DOOR',
    origin, group, colliders: [], surface: 'grass', eyeY: EYE,
    spawn: { x: 0, z: 20, yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: DOOR_Z + 1.6, r: 2.9, group: doorGroup, sign: null },
    observerSpots, observerY: null, // computed per-position from terrain
    boundary: { cx: 0, cz: -6, r: 64 },
    groundY, observerGround: terrainH, sun, envMap: null,
    fog: { color: 0xefc9de, density: fogDensity, viewDist: 70 },
    bg: 0xefc9de, exposure: 0.86,
    grade: {
      contrast: 1.11, sat: 1.04, gain: [1.0, 0.985, 1.02], lift: [0.010, 0.006, 0.016],
      shadowTint: [-0.010, 0.004, 0.030], highTint: [0.024, 0.012, 0.0],
      barrel: 0.020, ca: 0.30, grain: 0.016, vignette: 0.34, scan: 0.016,
      bloom: 0.38, threshold: 1.05, knee: 0.45,
      halation: 0.22, breath: 0.7, sCurve: 0.14,
    },
    update,
  };
}

/* ====================================================================== */
export function buildAllZones(renderer, opts = {}) {
  const tex = {
    wallpaper: createWallpaperSet(),
    carpet: createCarpetSet(),
    ceiling: createCeilingSet(),
    poolWall: createPoolWallSet(),
    poolFloor: createPoolFloorSet(),
    poolCeil: createPoolCeilingSet(),
    poolCol: createPoolColumnSet(),
    caustic: createCausticTexture(),
    grass: createGrassSet(),
    cloud: createCloudTexture(),
    iris: createIrisTexture(),
    clock: createClockTexture(),
    door: createDoorTexture(),
    exitSign: createExitSignTexture(),
    tape: createTapeTexture(),
    godray: createGodrayTexture(),
    glow: createGlowTexture(),
    window: createWindowTexture(),
    skyHole: createSkyHoleTexture(),
    skyGradient: createSkyGradientTexture(),
    marble: createMarbleSet(),
    flower: createFlowerTexture(),
    shadow: createShadowTexture(),
    wetBand: createWetBandTexture(),
    lampGlow: createLampGlowTexture(),
    foam: createFoamTexture(),
    foamRing: createFoamRingTexture(),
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
