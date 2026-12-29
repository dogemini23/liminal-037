/* zones.js — builds the three connected liminal zones (all procedural geometry + canvas textures) */
import * as THREE from '../vendor/three.module.js';
import {
  mulberry32,
  createWallpaperTexture, createCarpetTexture, createCeilingTexture,
  createPoolWallTexture, createPoolFloorTexture, createPoolCeilingTexture, createPoolColumnTexture,
  createCausticTexture, createGrassTexture, createCloudTexture, createIrisTexture, createClockTexture,
  createCheckerTexture, createDoorTexture, createExitSignTexture, createTvStatic, createTapeTexture,
  createGodrayTexture, createGlowTexture, createSilhouetteTexture, createWindowTexture,
  createSkyHoleTexture, createSkyGradientTexture, createPosterTexture, createSunPatchTexture,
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
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x1b1c26, roughness: 0.45, metalness: 0.2 });
  const faceMat = new THREE.MeshBasicMaterial({ map: tex.tape });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.08), [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
  g.add(box);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glow, color: glowColor, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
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
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.7, emissive, emissiveIntensity });
  const doorMat = new THREE.MeshStandardMaterial({ map: tex.door, roughness: 0.75, emissive, emissiveIntensity: emissiveIntensity * 0.4 });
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
/*  ZONE 0 · LEVEL 0 — THE LOBBY (yellow maze backrooms)                  */
/* ====================================================================== */
function buildLobby(tex) {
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

  /* ---- materials ---- */
  const wallMat = new THREE.MeshStandardMaterial({ map: tex.wallpaper, roughness: 0.94, metalness: 0.0 });
  const floorMat = new THREE.MeshStandardMaterial({ map: tex.carpet, roughness: 1.0, metalness: 0.0 });
  const ceilMat = new THREE.MeshStandardMaterial({ map: tex.ceiling, roughness: 0.95, metalness: 0.0 });

  /* ---- floor & ceiling ---- */
  {
    const fg = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
    fg.rotateX(-Math.PI / 2); scaleUV(fg, (HALF * 2) / 2.2, (HALF * 2) / 2.2);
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

  /* ---- ceiling fluorescent panels (81, shared 2 materials) ---- */
  const panelOnMat = new THREE.MeshBasicMaterial({ color: 0xfff4cc });
  const panelOffMat = new THREE.MeshBasicMaterial({ color: 0x554d2e });
  const panelGeo = new THREE.PlaneGeometry(1.18, 0.58); panelGeo.rotateX(Math.PI / 2);
  const panels = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = cellX(c), z = cellZ(r);
    const mesh = new THREE.Mesh(panelGeo, panelOnMat);
    mesh.position.set(x, H - 0.015, z);
    group.add(mesh);
    panels.push({ x, z, mesh, offUntil: 0, seed: rng() * 100, k: 1 });
  }

  /* ---- lights ---- */
  const hemi = new THREE.HemisphereLight(0xfff2c4, 0x5a4e22, 1.05); group.add(hemi);
  const amb = new THREE.AmbientLight(0xa5955a, 0.62); group.add(amb);

  /* ---- exit door on the north wall of cell (4,0) ---- */
  const doorZ = -HALF + WTH / 2 + 0.075;
  const doorGroup = makeExitDoor(tex, { frameColor: 0x7a6535 });
  doorGroup.position.set(0, 0, doorZ + 0.02);
  group.add(doorGroup);
  // EXIT sign
  const signMat = new THREE.MeshBasicMaterial({ map: tex.exitSign });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.41), signMat);
  sign.position.set(0, 2.52, doorZ + 0.07);
  group.add(sign);
  const exitGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0x7dffae, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  exitGlow.scale.set(2.0, 1.6, 1); exitGlow.position.set(0, 2.5, doorZ + 0.2); group.add(exitGlow);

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
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.62), new THREE.MeshStandardMaterial({ color: 0x5e472c, roughness: 0.85 }));
    table.position.y = 0.28; tg.add(table);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 0.52), new THREE.MeshStandardMaterial({ color: 0x2c2823, roughness: 0.55 }));
    body.position.y = 0.56 + 0.29; tg.add(body);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), new THREE.MeshBasicMaterial({ map: tvStatic.texture }));
    screen.position.set(0, 0.85, 0.262); tg.add(screen);
    const tvGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0x9fd8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    tvGlow.scale.set(1.7, 1.4, 1); tvGlow.position.set(0, 0.85, 0.36); tg.add(tvGlow);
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
    const posterTex = createPosterTexture(['LEVEL 0', 'THE LOBBY', 'if you are reading this,', 'you have already', 'noclipped out of reality'], '#efe6c8', '#4d4530', '#b5533f');
    // find an open wall face to place a poster: try one wall segment near start corridor
    const posterMat = new THREE.MeshBasicMaterial({ map: posterTex });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), posterMat);
    // place against the wall of the start cell on whichever side has a wall
    const sc = START.c, sr = START.r;
    if (N[sr][sc]) { poster.position.set(cellX(sc) - 0.9, 1.7, cellZ(sr) - CELL / 2 + WTH / 2 + 0.012); }
    else if (E[sr][sc]) { poster.position.set(cellX(sc) + CELL / 2 - WTH / 2 - 0.012, 1.7, cellZ(sr) + 0.7); poster.rotation.y = -Math.PI / 2; }
    else if (W[sr][sc]) { poster.position.set(cellX(sc) - CELL / 2 + WTH / 2 + 0.012, 1.7, cellZ(sr) + 0.7); poster.rotation.y = Math.PI / 2; }
    else { poster.visible = false; }
    group.add(poster);
  }
  {
    // decorative closed door on a wall near the maze center (purely visual)
    const dd = makeExitDoor(tex, { frameColor: 0x7a6535 });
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
    // light-pool assignment (6 nearest ceiling panels)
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
        L.position.set(p.x, 2.55, p.z);
        L.intensity = 17 * p.k;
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
      if (k !== p.k) { p.k = k; p.mesh.material = k ? panelOnMat : panelOffMat; }
    }
    // TV static
    if (tv) { tv.acc += dt; if (tv.acc > 0.11) { tv.acc = 0; tv.static.update(); } }
  }

  return {
    id: 0, kicker: 'LEVEL 0', name: '노란 복도', sub: 'THE LOBBY',
    origin, group, colliders: COLL, surface: 'carpet', eyeY: EYE,
    spawn: { x: cellX(START.c), z: cellZ(START.r), yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: -HALF + 0.95, r: 2.5, group: doorGroup, sign },
    observerSpots, observerY: 0.02,
    fog: { color: 0xa8954a, near: 7, far: 40 },
    bg: 0x1a1608, exposure: 1.08,
    update,
    debug: { picks, dist, N, S, E, W, HALF, CELL },
  };
}

/* ====================================================================== */
/*  ZONE 1 · LEVEL 37 — POOLROOMS                                         */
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
varying vec3 vWorld;
varying vec3 vPos;
#include <common>
${WATER_COMMON}
vec3 waveNormal(vec2 p, float t){
  float e = 0.06;
  float h = waveH(p, t);
  float hx = waveH(p + vec2(e, 0.0), t);
  float hz = waveH(p + vec2(0.0, e), t);
  return normalize(vec3(-(hx - h)/e, 1.0, -(hz - h)/e));
}
void main(){
  vec3 n = waveNormal(vPos.xz, uTime);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(n, V), 0.0);
  float fres = pow(1.0 - ndv, 3.0);
  fres = mix(0.04, 0.42, fres);
  vec3 R = reflect(-V, n);
  float up = clamp(R.y, 0.0, 1.0);
  vec3 skyCol = mix(uSky, vec3(0.90, 1.0, 1.0), pow(up, 1.8) * 0.6);
  vec3 L = normalize(uSunDir);
  float sd = max(dot(R, L), 0.0);
  float spec = pow(sd, 190.0) * 3.2 + pow(sd, 24.0) * 0.30;
  float ripples = sin(vWorld.x*2.3 + uTime*0.8 + sin(vWorld.z*1.7 + uTime*0.3)*1.6)
                * sin(vWorld.z*2.7 - uTime*0.6 + sin(vWorld.x*1.3)*1.4);
  float glint = smoothstep(0.88, 1.0, ripples) * 0.10;
  float shade = 0.5 + 0.5*sin(vWorld.x*0.35 + vWorld.z*0.27 + uTime*0.2);
  vec3 base = mix(uDeep, uShallow, 0.12 + 0.30*shade + 0.30*ndv);
  vec3 col = mix(base, skyCol, fres);
  col += uSunCol * (spec + glint * (0.35 + 0.65*fres));
  float alpha = mix(0.84, 0.98, fres);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function buildPool(tex) {
  const origin = new THREE.Vector3(220, 0, 0);
  const group = new THREE.Group(); group.name = 'zone1'; group.position.copy(origin);
  const COLL = [];
  const H = 7.5, XW = 13, ZL = 24;
  const TU = 1.28; // mosaic texture covers 1.28m

  /* ---- materials ---- */
  const wallMat = new THREE.MeshStandardMaterial({ map: tex.poolWall, roughness: 0.3, metalness: 0.04, color: 0xf4fffd });
  const floorMat = new THREE.MeshStandardMaterial({ map: tex.poolFloor, roughness: 0.32, metalness: 0.02, color: 0xa4d0cf });
  const ceilMat = new THREE.MeshStandardMaterial({ map: tex.poolCeil, roughness: 0.8, metalness: 0.0, color: 0xffffff, emissive: 0x5aa6a6, emissiveIntensity: 0.55 });
  const colMat = new THREE.MeshStandardMaterial({ map: tex.poolCol, roughness: 0.28, metalness: 0.04, color: 0xf6fffe });
  const archMat = new THREE.MeshStandardMaterial({ map: tex.poolWall, roughness: 0.3, metalness: 0.04, color: 0xf4fffd });

  /* ---- floor ---- */
  {
    const geo = new THREE.PlaneGeometry(XW * 2, ZL * 2, 1, 1);
    geo.rotateX(-Math.PI / 2); scaleUV(geo, (XW * 2) / 1.6, (ZL * 2) / 1.6);
    const floor = new THREE.Mesh(geo, floorMat); group.add(floor);
  }
  /* ---- lane lines (deep teal tile strips under water) ---- */
  {
    const laneMat = new THREE.MeshBasicMaterial({ color: 0x2f9eac, transparent: true, opacity: 0.55, depthWrite: false });
    for (const lx of [-4.6, 4.6]) {
      const g = new THREE.PlaneGeometry(0.35, 44); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, laneMat); m.position.set(lx, 0.02, 0); group.add(m);
    }
  }
  /* ---- caustic light web projected on the pool floor ---- */
  const causticTex = tex.caustic;
  {
    const geo = new THREE.PlaneGeometry(XW * 2 - 0.8, ZL * 2 - 0.8);
    geo.rotateX(-Math.PI / 2); scaleUV(geo, (XW * 2) / 6.2, (ZL * 2) / 6.2);
    const mat = new THREE.MeshBasicMaterial({
      map: causticTex, color: 0x7fffe0, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat); m.position.y = 0.03; m.renderOrder = 1; group.add(m);
  }

  /* ---- waterline tile band around the perimeter walls ---- */
  {
    const bandMat = new THREE.MeshStandardMaterial({ map: tex.poolCol, color: 0x2f9fae, roughness: 0.3 });
    const gNS = new THREE.PlaneGeometry(XW * 2, 0.34); scaleUV(gNS, (XW * 2) / 1.0, 0.34);
    const gEW = new THREE.PlaneGeometry(ZL * 2, 0.34); scaleUV(gEW, (ZL * 2) / 1.0, 0.34);
    const bN = new THREE.Mesh(gNS, bandMat); bN.position.set(0, 0.62, -ZL + 0.012); group.add(bN);
    const bS = new THREE.Mesh(gNS, bandMat); bS.position.set(0, 0.62, ZL - 0.012); bS.rotation.y = Math.PI; group.add(bS);
    const bW = new THREE.Mesh(gEW, bandMat); bW.position.set(-XW + 0.012, 0.62, 0); bW.rotation.y = Math.PI / 2; group.add(bW);
    const bE = new THREE.Mesh(gEW, bandMat); bE.position.set(XW - 0.012, 0.62, 0); bE.rotation.y = -Math.PI / 2; group.add(bE);
  }

  /* ---- perimeter walls ---- */
  {
    const mk = (w, d, x, z, uvW) => {
      const geo = new THREE.BoxGeometry(w, H, d);
      scaleUV(geo, uvW / TU, H / TU);
      const m = new THREE.Mesh(geo, wallMat); m.position.set(x, H / 2, z); group.add(m);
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
    const colGeo = new THREE.BoxGeometry(1.12, H, 1.12); scaleUV(colGeo, 1.12 / 1.0, H / 1.0);
    const capGeo = new THREE.BoxGeometry(1.34, 0.36, 1.34); scaleUV(capGeo, 1.3, 0.4);
    const baseGeo = new THREE.BoxGeometry(1.34, 0.5, 1.34); scaleUV(baseGeo, 1.3, 0.5);
    for (const sign of [-1, 1]) {
      const ax = sign * 8.5;
      for (const zc of bayCenters) {
        const m = new THREE.Mesh(archGeo, archMat);
        m.position.set(ax - 0.25, 0, zc);
        group.add(m);
        // pier colliders
        COLL.push({ x1: ax - 0.62, x2: ax + 0.62, z1: zc - 3.05, z2: zc - OPEN });
        COLL.push({ x1: ax - 0.62, x2: ax + 0.62, z1: zc + OPEN, z2: zc + 3.05 });
      }
      for (let k = 0; k <= 8; k++) {
        const zb = -24 + k * 6;
        const col = new THREE.Mesh(colGeo, colMat); col.position.set(ax, H / 2, zb); group.add(col);
        const cap = new THREE.Mesh(capGeo, colMat); cap.position.set(ax, H - 0.18, zb); group.add(cap);
        const base = new THREE.Mesh(baseGeo, colMat); base.position.set(ax, 0.25, zb); group.add(base);
      }
    }
  }

  /* ---- outer-wall arched windows (emissive sky panels) ---- */
  {
    const winMat = new THREE.MeshBasicMaterial({ map: tex.window, color: 0xc4e9ec });
    const winGeo = new THREE.PlaneGeometry(2.5, 4.2);
    for (const zc of [-18, -6, 6, 18]) {
      const w1 = new THREE.Mesh(winGeo, winMat);
      w1.position.set(-XW + 0.03, 3.75, zc); w1.rotation.y = Math.PI / 2; group.add(w1);
      const w2 = new THREE.Mesh(winGeo, winMat);
      w2.position.set(XW - 0.03, 3.75, zc); w2.rotation.y = -Math.PI / 2; group.add(w2);
      // soft glow sprites in front of the windows
      for (const sx of [-1, 1]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xdffcff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.scale.set(5.2, 5.8, 1); sp.position.set(sx * (XW - 0.5), 3.8, zc); group.add(sp);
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
    // bright sky above the openings
    const skyGeo = new THREE.PlaneGeometry(7, 44); skyGeo.rotateX(Math.PI / 2);
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: tex.skyHole, color: 0xb8edf1 }));
    sky.position.set(0, 10.6, 0); group.add(sky);
    // glowing rim / bloom at each opening
    for (const zc of skylights) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xfff6dc, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.scale.set(5.0, 6.2, 1); sp.position.set(0, 7.55, zc); group.add(sp);
    }
  }

  /* ---- volumetric god-ray shafts ---- */
  const sunDir = new THREE.Vector3(0.42, -1, -0.18).normalize();
  const godrayMats = [];
  const lightPatchGeo = new THREE.PlaneGeometry(3.8, 6.8); lightPatchGeo.rotateX(-Math.PI / 2);
  const lightPatchMat = new THREE.MeshBasicMaterial({
    map: tex.sunPatch, color: 0xffedb8, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  {
    const L = 10.2;
    const rayGeo = new THREE.PlaneGeometry(3.5, L);
    const upLight = sunDir.clone().negate().normalize();
    const qBase = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), upLight);
    const qA = qBase.clone();
    const qB = qBase.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
    for (const zc of skylights) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex.godray, color: 0xffe9b8, transparent: true, opacity: 0.21,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      godrayMats.push(mat);
      for (const q of [qA, qB]) {
        const ray = new THREE.Mesh(rayGeo, mat);
        ray.quaternion.copy(q);
        ray.position.set(0, 7.45, zc).addScaledVector(sunDir, L / 2 - 0.35);
        ray.renderOrder = 2;
        group.add(ray);
      }
      // warm sunlight patch where the shaft meets the water
      const patch = new THREE.Mesh(lightPatchGeo, lightPatchMat);
      patch.rotation.y = Math.atan2(sunDir.x, sunDir.z);
      patch.position.set(0, 0.385, zc).addScaledVector(sunDir, 6.6);
      patch.renderOrder = 4;
      group.add(patch);
    }
  }
  // skylight frames
  {
    const fMat = new THREE.MeshStandardMaterial({ color: 0xf8fcfa, roughness: 0.45 });
    const fx = new THREE.BoxGeometry(0.18, 0.52, 6.36), fz = new THREE.BoxGeometry(4.36, 0.52, 0.18);
    for (const zc of skylights) {
      const a = new THREE.Mesh(fx, fMat); a.position.set(-2.06, H + 0.02, zc); group.add(a);
      const b = new THREE.Mesh(fx, fMat); b.position.set(2.06, H + 0.02, zc); group.add(b);
      const c1 = new THREE.Mesh(fz, fMat); c1.position.set(0, H + 0.02, zc - 3.06); group.add(c1);
      const d1 = new THREE.Mesh(fz, fMat); d1.position.set(0, H + 0.02, zc + 3.06); group.add(d1);
    }
  }

  /* ---- water surface (custom shader) ---- */
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.42, 1, 0.18).normalize() },
    uDeep: { value: new THREE.Color(0x033f58) },
    uShallow: { value: new THREE.Color(0x0f93a8) },
    uSky: { value: new THREE.Color(0x7fe0ee) },
    uSunCol: { value: new THREE.Color(0xffeecb) },
  };
  {
    const geo = new THREE.PlaneGeometry(XW * 2 - 0.06, ZL * 2 - 0.06, 96, 170);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: waterUniforms, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG,
      transparent: true, depthWrite: false, side: THREE.FrontSide,
    });
    const water = new THREE.Mesh(geo, mat);
    water.renderOrder = 3;
    group.add(water);
  }

  /* ---- props: pink pool ring + ladder ---- */
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.14, 14, 40),
    new THREE.MeshStandardMaterial({ color: 0xf5a9bb, roughness: 0.45, metalness: 0.0 })
  );
  ringMesh.rotation.x = Math.PI / 2; ringMesh.position.set(3.6, 0.38, -1.5); group.add(ringMesh);
  const floats = [
    { mesh: ringMesh, bx: 3.6, bz: -1.5, ph: 0 },
  ];
  for (const [fx, fz, fc, ph] of [[1.5, 8.6, 0xffe08a, 1.7], [-2.2, -9.5, 0x9fe6d2, 3.1], [-6.2, 2.5, 0xfff3e0, 4.4]]) {
    const fm = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 14, 36), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.45 }));
    fm.rotation.x = Math.PI / 2; fm.position.set(fx, 0.375, fz); group.add(fm);
    floats.push({ mesh: fm, bx: fx, bz: fz, ph });
  }
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0xd6e6ea, roughness: 0.22, metalness: 0.85 });
    const lg = new THREE.Group();
    for (const dz of [-0.22, 0.22]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 10), metal);
      rail.position.set(0, 0.52, dz); lg.add(rail);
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
  const doorGroup = makeExitDoor(tex, { w: 1.2, h: 2.55, frameColor: 0xf3fbff, emissive: 0x86e6dc, emissiveIntensity: 0.55 });
  doorGroup.position.set(0, 0.02, -ZL + 0.08);
  group.add(doorGroup);
  const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.43), new THREE.MeshBasicMaterial({ map: tex.exitSign }));
  doorSign.position.set(0, 3.12, -ZL + 0.06); group.add(doorSign);
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xb9fff0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  doorGlow.scale.set(3.4, 4.0, 1); doorGlow.position.set(0, 1.5, -ZL + 0.35); group.add(doorGlow);

  /* ---- lights ---- */
  const hemi = new THREE.HemisphereLight(0xe2faff, 0x1a6f80, 0.62); group.add(hemi);
  const amb = new THREE.AmbientLight(0x63c4cc, 0.28); group.add(amb);
  const sun = new THREE.DirectionalLight(0xffeecb, 2.9);
  sun.position.set(-0.42 * 48, 48, 0.18 * 48); group.add(sun);
  const sunTarget = new THREE.Object3D(); sunTarget.position.set(0, 0, 0); group.add(sunTarget); sun.target = sunTarget;
  const doorLight = new THREE.PointLight(0xa8ffe6, 9, 8, 2); doorLight.position.set(0, 2.4, -ZL + 1.2); group.add(doorLight);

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
    causticTex.offset.set(t * 0.011, t * 0.007);
    for (const f of floats) {
      f.mesh.position.x = f.bx + Math.sin(t * 0.11 + f.ph) * 0.65;
      f.mesh.position.y = 0.375 + Math.sin(t * 0.9 + f.ph) * 0.02;
      f.mesh.position.z = f.bz + Math.cos(t * 0.09 + f.ph) * 0.5;
      f.mesh.rotation.z = Math.sin(t * 0.25 + f.ph) * 0.15;
    }
    doorGlow.material.opacity = 0.46 + Math.sin(t * 1.7) * 0.08;
    for (const m of godrayMats) m.opacity = 0.205 + Math.sin(t * 0.5) * 0.025;
    lightPatchMat.opacity = 0.58 + Math.sin(t * 0.6) * 0.06;
  }

  return {
    id: 1, kicker: 'LEVEL 37', name: '수영장 홀', sub: 'POOLROOMS · DREAMCORE',
    origin, group, colliders: COLL, surface: 'water', eyeY: EYE,
    spawn: { x: 0, z: 19.5, yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: -ZL + 1.25, r: 2.6, group: doorGroup, sign: doorSign },
    observerSpots, observerY: 0.34,
    fog: { color: 0x8fe0e2, near: 28, far: 118 },
    bg: 0x8fe0e2, exposure: 1.06,
    update,
  };
}

/* ====================================================================== */
/*  ZONE 2 · DREAM FINALE — pastel field & the white door                 */
/* ====================================================================== */
function buildField(tex) {
  const origin = new THREE.Vector3(440, 0, 0);
  const group = new THREE.Group(); group.name = 'zone2'; group.position.copy(origin);
  const terrainH = (x, z) =>
    1.6 * Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.04 + 0.2)
    + 0.9 * Math.sin((x + z) * 0.026)
    + 0.35 * Math.sin(x * 0.12 + 1.0) * Math.sin(z * 0.1);
  const groundY = (x, z) => terrainH(x, z);

  /* ---- terrain ---- */
  {
    const geo = new THREE.PlaneGeometry(260, 260, 104, 104);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, terrainH(pos.getX(i), pos.getZ(i)) - 0.01);
    }
    geo.computeVertexNormals();
    scaleUV(geo, 260 / 5.2, 260 / 5.2);
    const mat = new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 1.0, metalness: 0.0 });
    const ground = new THREE.Mesh(geo, mat); group.add(ground);
  }

  /* ---- sky dome ---- */
  {
    const geo = new THREE.SphereGeometry(330, 32, 16);
    const mat = new THREE.MeshBasicMaterial({ map: tex.skyGradient, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
    const dome = new THREE.Mesh(geo, mat); dome.renderOrder = -10; group.add(dome);
  }

  /* ---- sun glow sprite ---- */
  {
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xfff0cc, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sun.scale.set(56, 56, 1); sun.position.set(95, 92, -170); group.add(sun);
  }

  /* ---- drifting clouds ---- */
  const clouds = [];
  {
    const rng = mulberry32(2024);
    const palette = [0xffffff, 0xfff4fa, 0xf4efff, 0xeefcff];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex.cloud, color: palette[i % palette.length], transparent: true,
        opacity: 0.72 + rng() * 0.24, depthWrite: false, fog: false, toneMapped: false,
      });
      const sp = new THREE.Sprite(mat);
      const a = rng() * Math.PI * 2, r = 55 + rng() * 120;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 25;
      const y = 24 + rng() * 32;
      sp.position.set(x, y, z);
      sp.scale.set(36 + rng() * 32, 18 + rng() * 12, 1);
      group.add(sp);
      clouds.push({ sp, speed: (0.5 + rng() * 0.8) * (rng() > 0.5 ? 1 : 0.7), baseY: y, ph: rng() * 10 });
    }
  }

  /* ---- giant dream eyeball ---- */
  const eyeball = new THREE.Group();
  {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(3.0, 32, 24), new THREE.MeshStandardMaterial({ color: 0xf7f3f6, roughness: 0.35 }));
    eyeball.add(ball);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(1.38, 40), new THREE.MeshBasicMaterial({ map: tex.iris }));
    iris.position.z = 3.02; eyeball.add(iris);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.07, 8, 40), new THREE.MeshStandardMaterial({ color: 0xdfe2f8, roughness: 0.4 }));
    rim.position.z = 3.0; eyeball.add(rim);
    group.add(eyeball);
    eyeball.position.set(-17, 11.5, -27);
    eyeball.lookAt(new THREE.Vector3(origin.x + 0, 4, origin.z + 6));
  }

  /* ---- floating clock ---- */
  const clock = new THREE.Group();
  let clockHour, clockMinute;
  {
    const face = new THREE.Mesh(new THREE.CircleGeometry(2.7, 48), new THREE.MeshBasicMaterial({ map: tex.clock, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
    clock.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.16, 10, 48), new THREE.MeshStandardMaterial({ color: 0xb7a3dd, roughness: 0.5 }));
    clock.add(rim);
    const hm = new THREE.MeshBasicMaterial({ color: 0x5b5088 });
    clockHour = new THREE.Group();
    const hGeo = new THREE.BoxGeometry(0.15, 1.45, 0.06); hGeo.translate(0, 0.62, 0);
    clockHour.add(new THREE.Mesh(hGeo, hm)); clockHour.position.z = 0.1;
    clockMinute = new THREE.Group();
    const mGeo = new THREE.BoxGeometry(0.10, 2.05, 0.06); mGeo.translate(0, 0.92, 0);
    clockMinute.add(new THREE.Mesh(mGeo, hm)); clockMinute.position.z = 0.12;
    clock.add(clockHour, clockMinute);
    clock.position.set(18, 11, -30);
    clock.lookAt(new THREE.Vector3(origin.x + 0, 5, origin.z + 8));
    group.add(clock);
  }

  /* ---- floating checkerboards & pastel spheres ---- */
  const cubes = [];
  {
    const specs = [
      [9, 14, -48, 4.5, 0.2], [26, 18, -42, 6, 1.4], [-31, 16, -46, 5.5, 2.6],
      [38, 10, -20, 3.5, 3.3], [-38, 13, -14, 4, 4.1], [15, 22, -62, 8, 5.2],
    ];
    for (const [x, y, z, s, ph] of specs) {
      const geo = new THREE.BoxGeometry(s, s, s);
      const mat = new THREE.MeshStandardMaterial({ map: tex.checker, roughness: 0.65 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      group.add(m);
      cubes.push({ mesh: m, baseY: y, ph, rs: 0.5 + (ph % 1) * 0.6 });
    }
  }
  const orbs = [];
  {
    const specs = [[11, 7.5, -13, 1.4, 0xf6b6cd], [-12, 8.5, -15, 1.1, 0xbce8d8], [24, 6.5, 5, 1.7, 0xd9c2f2], [-26, 9, -2, 1.3, 0xffe6a8]];
    for (const [x, y, z, r, col] of specs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, emissive: col, emissiveIntensity: 0.12 }));
      m.position.set(x, y, z); group.add(m);
      orbs.push({ mesh: m, baseY: y, ph: x * 0.7 });
    }
  }
  /* ---- lollipop trees on the edges ---- */
  {
    const rng = mulberry32(4242);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa38b7c, roughness: 0.9 });
    const leafCols = [0x9fd6a5, 0xb2dfae, 0x8fcfa0, 0xc4e6b8, 0xa8d8c0];
    const leafMats = leafCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rng() * 0.4, r = 34 + rng() * 28;
      const x = Math.cos(a) * r, z = Math.sin(a) * r - 8;
      if (Math.hypot(x, z + 36) < 13) continue; // keep the white door's hill clear
      const sc = 0.8 + rng() * 0.7;
      const y = terrainH(x, z);
      const tg = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.4, 8), trunkMat); trunk.position.y = 1.2; tg.add(trunk);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 14), leafMats[i % leafMats.length]);
      leaf.position.y = 3.7; leaf.scale.set(1, 0.92, 1); tg.add(leaf);
      const leaf2 = leaf.clone(); leaf2.scale.set(0.62, 0.6, 0.62); leaf2.position.set(0.9, 3.0, 0.5); tg.add(leaf2);
      tg.position.set(x, y, z); tg.scale.setScalar(sc); tg.rotation.y = rng() * 6.28;
      group.add(tg);
    }
  }
  /* ---- stepping-stone path from spawn toward the door ---- */
  {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xebdfce, roughness: 0.85 });
    const stoneGeo = new THREE.CircleGeometry(0.95, 18); stoneGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const z = 15 - i * 3.2;
      const x = Math.sin(i * 0.9) * 1.9;
      const m = new THREE.Mesh(stoneGeo, stoneMat);
      m.position.set(x, terrainH(x, z) + 0.035, z);
      m.scale.set(1, 1, 0.7 + (i % 3) * 0.1);
      group.add(m);
    }
  }

  /* ---- final white door on the hill ---- */
  const DOOR_Z = -36;
  const doorY = terrainH(0, DOOR_Z);
  const doorGroup = new THREE.Group();
  {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xfdf8f0, roughness: 0.55, emissive: 0xfff0d8, emissiveIntensity: 0.25 });
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.64, 0.22), frameMat); jambL.position.set(-0.68, 1.32, 0);
    const jambR = jambL.clone(); jambR.position.x = 0.68;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 0.22), frameMat); lintel.position.set(0, 2.6, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.5, 0.1), new THREE.MeshStandardMaterial({ map: tex.door, roughness: 0.6, color: 0xffffff }));
    panel.position.set(0, 1.25, 0.02);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.2), new THREE.MeshStandardMaterial({ color: 0xf5ecdf, roughness: 0.8 }));
    step.position.set(0, 0.02, 0.35);
    doorGroup.add(jambL, jambR, lintel, panel, step);
    // dream halo ring
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.045, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffe1fb, transparent: true, opacity: 0.8 }));
    halo.position.set(0, 1.55, -0.1);
    doorGroup.add(halo);
    doorGroup.userData.halo = halo;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 2.6), new THREE.MeshBasicMaterial({ color: 0xfffdf2 }));
    glow.position.set(0, 1.27, -0.08); doorGroup.add(glow);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xfff0cf, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(5.4, 5.4, 1); sp.position.set(0, 1.5, -0.28); doorGroup.add(sp);
    doorGroup.userData.glow = sp;
    const light = new THREE.PointLight(0xfff0cc, 22, 22, 2);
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
  const hemi = new THREE.HemisphereLight(0xd2e6ff, 0x86c98b, 1.05); group.add(hemi);
  const amb = new THREE.AmbientLight(0xc9b6f2, 0.30); group.add(amb);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
  sun.position.set(70, 88, -95); group.add(sun);
  const sunT = new THREE.Object3D(); sunT.position.set(0, 0, -12); group.add(sunT); sun.target = sunT;

  let eyeBaseYaw = 0;
  {
    const dir = new THREE.Vector3(0 - (-17), 0, 6 - (-27)).normalize();
    eyeBaseYaw = Math.atan2(dir.x, dir.z);
  }

  function update(dt, t, ctx) {
    // clouds drift
    for (const c of clouds) {
      c.sp.position.x += c.speed * dt;
      if (c.sp.position.x > 165) c.sp.position.x = -165;
      c.sp.position.y = c.baseY + Math.sin(t * 0.12 + c.ph) * 1.5;
    }
    // eyeball looks around
    eyeball.position.y = 11.5 + Math.sin(t * 0.4) * 0.5;
    eyeball.rotation.y = eyeBaseYaw + Math.sin(t * 0.27) * 0.32;
    eyeball.rotation.x = -0.06 + Math.sin(t * 0.19) * 0.06;
    // clock
    clock.position.y = 11 + Math.sin(t * 0.33 + 1.2) * 0.55;
    clock.rotation.z = Math.sin(t * 0.21) * 0.06;
    clockMinute.rotation.z = -t * 0.35;
    clockHour.rotation.z = -t * 0.03;
    // cubes + orbs
    for (const c of cubes) {
      c.mesh.position.y = c.baseY + Math.sin(t * 0.4 + c.ph) * 0.9;
      c.mesh.rotation.x = t * 0.07 * c.rs + c.ph;
      c.mesh.rotation.y = t * 0.11 * c.rs + c.ph;
    }
    for (const o of orbs) {
      o.mesh.position.y = o.baseY + Math.sin(t * 0.5 + o.ph) * 0.5;
    }
    // door breathing glow
    const g = doorGroup.userData.glow;
    g.material.opacity = 0.46 + Math.sin(t * 1.4) * 0.07;
    doorGroup.userData.halo.rotation.z = t * 0.15;
    ctx = ctx; // unused
  }

  return {
    id: 2, kicker: 'DREAM FINALE', name: '파스텔 들판', sub: 'THE WHITE DOOR',
    origin, group, colliders: [], surface: 'grass', eyeY: EYE,
    spawn: { x: 0, z: 20, yaw: 0, pitch: 0 },
    fragments, door: { x: 0, z: DOOR_Z + 1.6, r: 2.9, group: doorGroup, sign: null },
    observerSpots, observerY: null, // computed per-position from terrain
    boundary: { cx: 0, cz: -6, r: 64 },
    groundY, observerGround: terrainH,
    fog: { color: 0xe6c9f2, near: 34, far: 165 },
    bg: 0xe6c9f2, exposure: 1.0,
    update,
  };
}

/* ====================================================================== */
export function buildAllZones() {
  const tex = {
    wallpaper: createWallpaperTexture(),
    carpet: createCarpetTexture(),
    ceiling: createCeilingTexture(),
    poolWall: createPoolWallTexture(),
    poolFloor: createPoolFloorTexture(),
    poolCeil: createPoolCeilingTexture(),
    poolCol: createPoolColumnTexture(),
    caustic: createCausticTexture(),
    grass: createGrassTexture(),
    cloud: createCloudTexture(),
    iris: createIrisTexture(),
    clock: createClockTexture(),
    checker: createCheckerTexture(),
    door: createDoorTexture(),
    exitSign: createExitSignTexture(),
    tape: createTapeTexture(),
    godray: createGodrayTexture(),
    glow: createGlowTexture(),
    window: createWindowTexture(),
    skyHole: createSkyHoleTexture(),
    skyGradient: createSkyGradientTexture(),
  };
  tex.silhouette = createSilhouetteTexture();
  tex.sunPatch = createSunPatchTexture();
  const zones = [buildLobby(tex), buildPool(tex), buildField(tex)];
  return { zones, tex };
}
