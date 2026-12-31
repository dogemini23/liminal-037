/* textures.js — photoreal PBR texture sets (AI-generated, seamless, locally bundled under
 * /assets/textures) + procedural HTML5 Canvas textures for props, FX and fallbacks.
 * All assets are served from the same origin — zero external CDN requests. */
import * as THREE from '../vendor/three.module.js';

export const TAU = Math.PI * 2;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTex(c, { repeat = true, aniso = 8, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/* Height (grayscale canvas) → tangent-space Normal Map via 3x3 Sobel with seamless wrap.
 * Adopted from Gemini Pro's recommendation: bumpMap only fakes normal distortion, while a
 * Sobel-derived normalMap gives sharp grazing-angle highlights. Strength ~1.2 (wallpaper)
 * to ~4.5 (ceramic tile grout). Normal maps are linear data (NoColorSpace). */
export function createNormalMapFromHeight(heightCanvas, strength = 2.5) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h), octx = out.getContext('2d');
  const img = octx.createImageData(w, h), dst = img.data;
  const getH = (x, y) => {
    const wx = ((x % w) + w) % w, wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = getH(x - 1, y - 1), tc = getH(x, y - 1), tr = getH(x + 1, y - 1);
      const ml = getH(x - 1, y), mr = getH(x + 1, y);
      const bl = getH(x - 1, y + 1), bc = getH(x, y + 1), br = getH(x + 1, y + 1);
      const dX = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
      const dY = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
      let nx = -dX * strength, ny = -dY * strength, nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= len; ny /= len; nz /= len;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace; // normal data must stay linear
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/* draw a radial blob at all 9 wrap offsets so the texture tiles seamlessly */
function wrapBlob(g, W, H, x, y, r, c0, c1) {
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const cx = x + ox * W, cy = y + oy * H;
    if (cx + r < 0 || cx - r > W || cy + r < 0 || cy - r > H) continue;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, c0); gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  }
}

/* soft organic blotch built from a few overlapping blobs */
function wrapBlotch(g, W, H, rng, x, y, r, colorStop0, colorStop1, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, d = rng() * r * 0.55;
    wrapBlob(g, W, H, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.5 + rng() * 0.55), colorStop0, colorStop1);
  }
}

/* ============================================================ ZONE 0 · Lobby (Kane Pixels style) */
/* 1024×1024 maps to 2.8m wide × 3.0m tall wall (v spans floor→ceiling: canvas bottom = floor) */
function drawWallpaperAlbedo() {
  const W = 1024, H = 1024, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(101);
  // aged mustard / olive-yellow base, darker toward ceiling & floor
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0.00, '#6f6130');
  grd.addColorStop(0.07, '#8d7c3d');
  grd.addColorStop(0.22, '#ab984c');
  grd.addColorStop(0.45, '#b5a253');
  grd.addColorStop(0.68, '#b19d50');
  grd.addColorStop(0.86, '#9a8844');
  grd.addColorStop(0.95, '#83723a');
  grd.addColorStop(1.00, '#6a5b2e');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);

  // vertical wallpaper stripes (16 per tile = 17.5cm each, seamless)
  const SW = W / 16;
  for (let i = 0; i < 16; i++) {
    const x = i * SW;
    g.fillStyle = i % 2 ? 'rgba(255,243,175,0.075)' : 'rgba(52,44,14,0.085)';
    g.fillRect(x, 0, SW, H);
    // thin pinstripes at each stripe seam
    g.fillStyle = 'rgba(255,240,160,0.12)'; g.fillRect(x + 1, 0, 2, H);
    g.fillStyle = 'rgba(60,50,18,0.16)'; g.fillRect(x + SW - 2, 0, 2, H);
  }

  // damask motif: leafy diamond medallions, 8 columns × 8 rows
  const CW = W / 8, CH = H / 8;
  for (let ry = 0; ry < 8; ry++) for (let rx = 0; rx < 8; rx++) {
    const px = rx * CW + CW / 2 + (ry % 2 ? CW / 2 : 0), py = ry * CH + CH / 2;
    g.save(); g.translate(px, py);
    // outer diamond
    g.strokeStyle = 'rgba(78,64,22,0.30)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -26); g.lineTo(18, 0); g.lineTo(0, 26); g.lineTo(-18, 0); g.closePath(); g.stroke();
    // inner solid leaf core
    g.fillStyle = 'rgba(88,72,26,0.24)';
    g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 0); g.lineTo(0, 13); g.lineTo(-9, 0); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,244,180,0.14)';
    g.beginPath(); g.ellipse(0, 0, 4, 8, 0, 0, TAU); g.fill();
    // corner dots
    g.fillStyle = 'rgba(80,66,24,0.22)';
    for (const [ox, oy] of [[-CW / 2, -CH / 2], [CW / 2, -CH / 2], [-CW / 2, CH / 2], [CW / 2, CH / 2]]) {
      g.beginPath(); g.arc(ox, oy, 3.2, 0, TAU); g.fill();
    }
    g.restore();
  }
  // horizontal paper seam
  g.fillStyle = 'rgba(56,46,16,0.22)'; g.fillRect(0, 508, W, 3);
  g.fillStyle = 'rgba(255,244,180,0.10)'; g.fillRect(0, 511, W, 2);

  // water leakage from the ceiling: darker streaks running down
  for (let i = 0; i < 16; i++) {
    const x = rng() * W, w = 18 + rng() * 70, bot = 120 + rng() * 300;
    const dg = g.createLinearGradient(0, 0, 0, bot);
    dg.addColorStop(0, `rgba(46,38,12,${0.28 + rng() * 0.2})`);
    dg.addColorStop(0.6, `rgba(58,48,16,${0.14 + rng() * 0.1})`);
    dg.addColorStop(1, 'rgba(58,48,16,0)');
    g.fillStyle = dg; g.fillRect(x, 0, w, bot);
    // tide line
    g.fillStyle = 'rgba(44,36,10,0.20)'; g.fillRect(x, bot - 2, w, 2);
  }
  // damp rising from the baseboard
  for (let i = 0; i < 16; i++) {
    const x = 12 + rng() * (W - 120), w = 24 + rng() * 90, top = 700 + rng() * 180;
    const dg = g.createLinearGradient(0, top, 0, H);
    dg.addColorStop(0, 'rgba(50,42,14,0)'); dg.addColorStop(1, `rgba(44,36,12,${0.24 + rng() * 0.22})`);
    g.fillStyle = dg; g.fillRect(x, top, w, H - top);
  }
  // big mould blotches near the skirting & corners
  for (let i = 0; i < 12; i++) {
    const x = rng() * W, y = 860 + rng() * 110, r = 50 + rng() * 80;
    wrapBlotch(g, W, H, rng, x, y, r, 'rgba(38,30,10,0.36)', 'rgba(38,30,10,0)', 4);
  }
  // fine vertical paper texture (fibres)
  for (let i = 0; i < 9000; i++) {
    const x = rng() * W, y = rng() * H;
    g.fillStyle = rng() > 0.5 ? 'rgba(255,244,180,0.045)' : 'rgba(54,44,14,0.055)';
    g.fillRect(x, y, 1 + rng() * 2, 3 + rng() * 14);
  }

  // ---- baked contact AO: floor + ceiling ----
  const aoB = g.createLinearGradient(0, H - 150, 0, H);
  aoB.addColorStop(0, 'rgba(18,14,4,0)'); aoB.addColorStop(0.72, 'rgba(18,14,4,0.30)'); aoB.addColorStop(1, 'rgba(14,10,2,0.62)');
  g.fillStyle = aoB; g.fillRect(0, H - 150, W, 150);
  const aoT = g.createLinearGradient(0, 0, 0, 96);
  aoT.addColorStop(0, 'rgba(16,12,4,0.55)'); aoT.addColorStop(0.5, 'rgba(16,12,4,0.20)'); aoT.addColorStop(1, 'rgba(16,12,4,0)');
  g.fillStyle = aoT; g.fillRect(0, 0, W, 96);

  // ---- skirting board (bottom 5.5%) ----
  const bh = 58;
  g.fillStyle = '#5f5227'; g.fillRect(0, H - bh, W, bh);
  g.fillStyle = '#7b6a35'; g.fillRect(0, H - bh, W, 22);
  g.fillStyle = 'rgba(20,16,4,0.55)'; g.fillRect(0, H - bh - 5, W, 6);
  g.fillStyle = 'rgba(255,238,160,0.28)'; g.fillRect(0, H - bh + 1, W, 3);
  g.fillStyle = 'rgba(20,16,4,0.35)'; g.fillRect(0, H - bh + 22, W, 3);
  g.fillStyle = 'rgba(255,238,160,0.10)'; g.fillRect(0, H - bh + 25, W, 3);
  g.fillStyle = 'rgba(12,10,2,0.40)'; g.fillRect(0, H - 10, W, 10);
  // scuffed paint on the board
  for (let i = 0; i < 60; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,240,170,0.10)' : 'rgba(30,24,8,0.22)';
    g.fillRect(rng() * W, H - bh + rng() * bh, 3 + rng() * 16, 1 + rng() * 2);
  }
  // ---- cornice strip at the ceiling ----
  g.fillStyle = 'rgba(40,32,10,0.55)'; g.fillRect(0, 0, W, 16);
  g.fillStyle = 'rgba(255,240,160,0.18)'; g.fillRect(0, 16, W, 4);
  return c;
}

function drawWallpaperBump() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(111);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  // embossed stripes
  const SW = S / 16;
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
    g.fillRect(i * SW, 0, SW, S);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(i * SW + 1, 0, 2, S);
    g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(i * SW + SW - 2, 0, 2, S);
  }
  // embossed damask
  const CW = S / 8, CH = S / 8;
  for (let ry = 0; ry < 8; ry++) for (let rx = 0; rx < 8; rx++) {
    const px = rx * CW + CW / 2 + (ry % 2 ? CW / 2 : 0), py = ry * CH + CH / 2;
    g.save(); g.translate(px, py);
    g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 0); g.lineTo(0, 13); g.lineTo(-9, 0); g.closePath(); g.stroke();
    g.fillStyle = 'rgba(30,30,30,0.35)';
    g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 0); g.lineTo(0, 6); g.lineTo(-4, 0); g.closePath(); g.fill();
    g.restore();
  }
  // paper grain
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    g.fillRect(rng() * S, rng() * S, 1, 2 + rng() * 5);
  }
  // baseboard raised, groove recessed
  g.fillStyle = '#d2d2d2'; g.fillRect(0, S - 29, S, 29);
  g.fillStyle = '#1a1a1a'; g.fillRect(0, S - 31, S, 3);
  g.fillStyle = '#eeeeee'; g.fillRect(0, S - 28, S, 3);
  g.fillStyle = '#4a4a4a'; g.fillRect(0, S - 18, S, 2);
  g.fillStyle = '#dcdcdc'; g.fillRect(0, S - 16, S, 2);
  // ceiling trim
  g.fillStyle = '#2c2c2c'; g.fillRect(0, 0, S, 8);
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 8, S, 2);
  return c;
}

function drawWallpaperRough() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(121);
  // G channel is used by MeshStandardMaterial.roughnessMap; draw grey so G = value.
  g.fillStyle = 'rgb(0,236,0)'; g.fillRect(0, 0, S, S);
  // damp stains are glossier
  for (let i = 0; i < 14; i++) {
    wrapBlotch(g, S, S, rng, rng() * S, S * (0.6 + rng() * 0.4), 40 + rng() * 90, 'rgb(0,110,0)', 'rgb(0,236,0)', 4);
  }
  for (let i = 0; i < 8; i++) {
    wrapBlotch(g, S, S, rng, rng() * S, rng() * S * 0.3, 30 + rng() * 70, 'rgb(0,150,0)', 'rgb(0,236,0)', 4);
  }
  // semi-gloss paint on the skirting & trim
  g.fillStyle = 'rgb(0,120,0)'; g.fillRect(0, S - 29, S, 29);
  g.fillStyle = 'rgb(0,90,0)'; g.fillRect(0, S - 8, S, 8);
  g.fillStyle = 'rgb(0,130,0)'; g.fillRect(0, 0, S, 8);
  return c;
}

export function createWallpaperSet() {
  const bumpC = drawWallpaperBump();
  return {
    map: toTex(drawWallpaperAlbedo(), { aniso: 16 }),
    bump: toTex(bumpC, { repeat: true, aniso: 8, srgb: false }),
    normal: createNormalMapFromHeight(bumpC, 1.2),   // embossed paper — gentle (Gemini: 1.2)
    rough: toTex(drawWallpaperRough(), { repeat: true, aniso: 8, srgb: false }),
  };
}

/* ---------- damp, worn carpet ---------- */
export function createCarpetSet() {
  const S = 1024, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(202);
  // wet patches shared between albedo / bump / rough
  const wet = [];
  for (let i = 0; i < 4; i++) wet.push({ x: rng() * S, y: rng() * S, r: 170 + rng() * 150, seed: Math.floor(rng() * 1e6) });

  // ---- albedo ----
  g.fillStyle = '#7d6e3c'; g.fillRect(0, 0, S, S);
  // mottled lighter / darker patches
  for (let i = 0; i < 30; i++) {
    const light = rng() > 0.45;
    wrapBlotch(g, S, S, rng, rng() * S, rng() * S, 60 + rng() * 150,
      light ? 'rgba(176,158,94,0.20)' : 'rgba(40,34,12,0.24)', 'rgba(0,0,0,0)', 4);
  }
  // wet patches: darker, slightly more saturated mud tone
  for (const w of wet) {
    wrapBlob(g, S, S, w.x, w.y, w.r, 'rgba(38,32,12,0.26)', 'rgba(38,32,12,0)');
    wrapBlob(g, S, S, w.x + w.r * 0.25, w.y - w.r * 0.15, w.r * 0.6, 'rgba(28,24,8,0.16)', 'rgba(28,24,8,0)');
  }
  // vacuum cleaner bands
  for (let i = 0; i < 24; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,238,160,0.035)' : 'rgba(46,38,12,0.045)';
    g.fillRect(i * (S / 24), 0, S / 24, S);
  }
  // carpet fibres
  for (let i = 0; i < 16000; i++) {
    const x = rng() * S, y = rng() * S, len = 4 + rng() * 10, a = (rng() - 0.5) * 1.2;
    const light = rng() > 0.45;
    g.strokeStyle = light ? `rgba(214,196,128,${0.05 + rng() * 0.12})` : `rgba(46,38,12,${0.07 + rng() * 0.15})`;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); g.stroke();
  }
  for (let i = 0; i < 6000; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(224,208,146,0.05)' : 'rgba(34,28,10,0.06)';
    g.fillRect(rng() * S, rng() * S, 2, 1);
  }
  // dusty traffic wear near seams
  const seam = g.createLinearGradient(0, 0, S, 0);
  seam.addColorStop(0, 'rgba(30,24,8,0.0)'); seam.addColorStop(0.5, 'rgba(30,24,8,0.10)'); seam.addColorStop(1, 'rgba(30,24,8,0.0)');
  g.fillStyle = seam; g.fillRect(0, 0, S, S);
  const map = toTex(c, { aniso: 16 });

  // ---- bump (512) ----
  const BS = 512, bc = canvas(BS, BS), bg = bc.getContext('2d');
  const brng = mulberry32(212);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, BS, BS);
  for (let i = 0; i < 14000; i++) {
    const x = brng() * BS, y = brng() * BS, a = (brng() - 0.5) * 1.4, len = 2 + brng() * 6;
    bg.strokeStyle = brng() > 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.20)';
    bg.lineWidth = 1;
    bg.beginPath(); bg.moveTo(x, y); bg.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); bg.stroke();
  }
  for (const w of wet) { // matted-down fibres in wet areas
    const r2 = mulberry32(w.seed + 3);
    wrapBlotch(bg, BS, BS, r2, w.x / 2, w.y / 2, w.r / 2, 'rgba(128,128,128,0.85)', 'rgba(128,128,128,0)', 6);
  }
  const bump = toTex(bc, { aniso: 8, srgb: false });

  // ---- roughness (512): dry 0.95, wet pools 0.18 ----
  const rc = canvas(BS, BS), rg = rc.getContext('2d');
  const rrng = mulberry32(222);
  rg.fillStyle = 'rgb(0,240,0)'; rg.fillRect(0, 0, BS, BS);
  for (const w of wet) {
    wrapBlob(rg, BS, BS, w.x / 2, w.y / 2, w.r / 2, 'rgb(0,110,0)', 'rgb(0,240,0)');
    wrapBlob(rg, BS, BS, w.x / 2 + w.r * 0.12, w.y / 2 - w.r * 0.07, w.r / 3, 'rgb(0,80,0)', 'rgb(0,110,0)');
  }
  for (let i = 0; i < 120; i++) {
    wrapBlob(rg, BS, BS, rrng() * BS, rrng() * BS, 10 + rrng() * 34, 'rgba(0,190,0,0.35)', 'rgba(0,240,0,0)');
  }
  const rough = toTex(rc, { aniso: 8, srgb: false });
  return { map, bump, normal: createNormalMapFromHeight(bc, 3.0), rough };  // wet carpet — strong fibre relief (Gemini: 3.0)
}

/* ---------- acoustic tile ceiling with dark T-bar grid ---------- */
export function createCeilingSet() {
  const W = 1024, H = 1024, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(303);
  // dark metal T-bar grid first (2×2 tiles of 512)
  g.fillStyle = '#4a4430'; g.fillRect(0, 0, W, H);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const x0 = tx * 512, y0 = ty * 512;
    // tile body slightly inset from the grid rail
    const v = 172 + Math.floor(rng() * 14);
    g.fillStyle = `rgb(${v},${v - 6},${v - 44})`;
    g.fillRect(x0 + 9, y0 + 9, 494, 494);
    // fibrous fissures
    for (let i = 0; i < 2600; i++) {
      const px = x0 + 12 + rng() * 488, py = y0 + 12 + rng() * 488;
      g.fillStyle = rng() > 0.42 ? 'rgba(74,66,40,0.34)' : 'rgba(238,230,190,0.20)';
      g.fillRect(px, py, 1 + rng() * 3, 1 + rng() * 1.6);
    }
    // pinhole perforations in a grid
    for (let yy = 26; yy < 490; yy += 18) for (let xx = 26; xx < 490; xx += 18) {
      const jx = (rng() - 0.5) * 2, jy = (rng() - 0.5) * 2;
      g.fillStyle = 'rgba(52,46,26,0.42)';
      g.fillRect(x0 + xx + jx, y0 + yy + jy, 3, 3);
      g.fillStyle = 'rgba(240,232,190,0.14)';
      g.fillRect(x0 + xx + jx, y0 + yy + jy + 3, 3, 1);
    }
    // yellowed water stains
    for (let k = 0; k < 2; k++) {
      if (rng() > 0.35) wrapBlob(g, W, H, x0 + 110 + rng() * 290, y0 + 110 + rng() * 290, 70 + rng() * 80, 'rgba(128,104,42,0.30)', 'rgba(128,104,42,0)');
    }
    // tile bevel: shadow under the grid rail
    g.fillStyle = 'rgba(24,20,8,0.55)'; g.fillRect(x0 + 9, y0 + 9, 494, 6); g.fillRect(x0 + 9, y0 + 9, 6, 494);
    g.fillStyle = 'rgba(250,242,200,0.16)'; g.fillRect(x0 + 9, y0 + 497, 494, 6); g.fillRect(x0 + 497, y0 + 9, 6, 494);
  }
  // T-bar rails: dark with a soft top highlight
  g.fillStyle = '#3b3624';
  g.fillRect(0, 0, W, 10); g.fillRect(0, 0, 10, H);
  g.fillRect(506, 0, 10, H); g.fillRect(0, 506, W, 10);
  g.fillStyle = 'rgba(214,204,160,0.32)';
  g.fillRect(0, 2, W, 2); g.fillRect(2, 0, 2, H);
  g.fillRect(508, 0, 2, H); g.fillRect(0, 508, W, 2);
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(0, 8, W, 2); g.fillRect(8, 0, 2, H);
  g.fillRect(514, 0, 2, H); g.fillRect(0, 514, W, 2);
  // rust
  for (let i = 0; i < 70; i++) {
    wrapBlob(g, W, H, rng() * W, rng() * H, 3 + rng() * 8, 'rgba(112,74,26,0.55)', 'rgba(112,74,26,0)');
  }
  const map = toTex(c, { aniso: 16 });

  // bump 512: rails raised, tile face pitted
  const BS = 512, bc = canvas(BS, BS), bg = bc.getContext('2d');
  const brng = mulberry32(313);
  bg.fillStyle = '#5a5a5a'; bg.fillRect(0, 0, BS, BS);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    bg.fillStyle = '#868686'; bg.fillRect(tx * 256 + 5, ty * 256 + 5, 246, 246);
    bg.fillStyle = '#343434'; bg.fillRect(tx * 256 + 5, ty * 256 + 5, 246, 5); bg.fillRect(tx * 256 + 5, ty * 256 + 5, 5, 246);
    for (let i = 0; i < 1600; i++) {
      bg.fillStyle = brng() > 0.5 ? 'rgba(200,200,200,0.28)' : 'rgba(30,30,30,0.32)';
      bg.fillRect(tx * 256 + 8 + brng() * 500, ty * 256 + 8 + brng() * 500, 1.5, 1.5);
    }
  }
  bg.fillStyle = '#f0f0f0';
  bg.fillRect(0, 0, BS, 6); bg.fillRect(0, 0, 6, BS);
  bg.fillRect(253, 0, 6, BS); bg.fillRect(0, 253, BS, 6);
  const bump = toTex(bc, { aniso: 8, srgb: false });
  const normal = createNormalMapFromHeight(bc, 2.0);   // T-bar raised, gypsum pitted (Gemini: 2.0)

  // roughness: gypsum board 235 (matte), aluminium T-bar rails 85 (semi-gloss sheen under IBL)
  const rc = canvas(BS, BS), rg = rc.getContext('2d');
  rg.fillStyle = 'rgb(0,235,0)'; rg.fillRect(0, 0, BS, BS);
  rg.fillStyle = 'rgb(0,88,0)';
  rg.fillRect(0, 0, BS, 6); rg.fillRect(0, 0, 6, BS);
  rg.fillRect(253, 0, 6, BS); rg.fillRect(0, 253, BS, 6);
  const rough = toTex(rc, { aniso: 8, srgb: false });
  return { map, bump, normal, rough };
}

/* ============================================================ ZONE 1 · Poolrooms ceramic tile */
function makeTileSet({ size = 1024, n = 12, palette, grout, seed, gap = 3, dirt = 10, accent = null, accentChance = 0.02, groutRough = 205, tileRough = [24, 78] }) {
  const rng = mulberry32(seed);
  const t = size / n;

  /* ---------- albedo ---------- */
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = grout; g.fillRect(0, 0, size, size);
  const total = palette.reduce((a, p) => a + p[1], 0);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let col;
    if (accent && rng() < accentChance) col = accent[Math.floor(rng() * accent.length)];
    else {
      let r = rng() * total; col = palette[0][0];
      for (const p of palette) { r -= p[1]; if (r <= 0) { col = p[0]; break; } }
    }
    const px = x * t + gap / 2, py = y * t + gap / 2, w = t - gap, h = t - gap;
    // slight per-tile tint
    const dv = Math.floor((rng() - 0.5) * 10);
    g.fillStyle = col; g.fillRect(px, py, w, h);
    // glazed gradient (lighter top-left, deeper bottom-right) — kept gentle so tiles read square
    const lg = g.createLinearGradient(px, py, px + w, py + h);
    lg.addColorStop(0, `rgba(255,255,255,${0.13 + rng() * 0.06})`);
    lg.addColorStop(0.5, 'rgba(255,255,255,0)');
    lg.addColorStop(1, `rgba(8,52,64,${0.07 + rng() * 0.05})`);
    g.fillStyle = lg; g.fillRect(px, py, w, h);
    if (dv !== 0) { g.fillStyle = dv > 0 ? `rgba(255,255,255,${dv / 120})` : `rgba(0,40,50,${-dv / 140})`; g.fillRect(px, py, w, h); }
    // soft specular sheen band
    const sh = g.createLinearGradient(px, py, px + w * 0.7, py + h * 0.7);
    sh.addColorStop(0, 'rgba(255,255,255,0.10)'); sh.addColorStop(0.32, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(px, py, w, h);
    // bevel: light top/left, dark bottom/right
    g.fillStyle = 'rgba(255,255,255,0.30)'; g.fillRect(px, py, w, 1.4); g.fillRect(px, py, 1.4, h);
    g.fillStyle = 'rgba(14,66,78,0.30)'; g.fillRect(px, py + h - 1.4, w, 1.4); g.fillRect(px + w - 1.4, py, 1.4, h);
    // occasional chips / wear
    if (rng() < 0.16) {
      const cx = px + rng() * w, cy = py + rng() * h;
      g.fillStyle = 'rgba(40,86,92,0.22)';
      g.beginPath(); g.arc(cx, cy, 1.5 + rng() * 3.5, 0, TAU); g.fill();
    }
    // hairline cracks on a few tiles
    if (rng() < 0.05) {
      g.strokeStyle = 'rgba(30,76,84,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(px + rng() * w, py); g.lineTo(px + rng() * w, py + h); g.stroke();
    }
  }
  // grime / mineral stains
  for (let i = 0; i < dirt; i++) {
    wrapBlotch(g, size, size, rng, rng() * size, rng() * size, 50 + rng() * 110, 'rgba(42,86,92,0.13)', 'rgba(42,86,92,0)', 4);
  }
  // subtle mineral drips
  for (let i = 0; i < 14; i++) {
    const x = rng() * size, w = 6 + rng() * 18, top = rng() * size * 0.5, len = 60 + rng() * 200;
    const dg = g.createLinearGradient(0, top, 0, top + len);
    dg.addColorStop(0, 'rgba(70,120,120,0.0)'); dg.addColorStop(0.3, `rgba(70,120,120,${0.06 + rng() * 0.08})`); dg.addColorStop(1, 'rgba(70,120,120,0)');
    g.fillStyle = dg; g.fillRect(x, top, w, len);
  }
  const map = toTex(c, { aniso: 16 });

  /* ---------- bump (512): grout recessed, tile domed & beveled ---------- */
  const BS = 512, bt = BS / n;
  const bc = canvas(BS, BS), bg = bc.getContext('2d');
  const brng = mulberry32(seed + 5);
  bg.fillStyle = '#1e1e1e'; bg.fillRect(0, 0, BS, BS);   // deep grout
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = x * bt + gap * 0.5 * (BS / size), py = y * bt + gap * 0.5 * (BS / size);
    const w = bt - gap * (BS / size), h = bt - gap * (BS / size);
    // domed tile face
    const dg = bg.createLinearGradient(px, py, px + w, py + h);
    dg.addColorStop(0, '#d8d8d8'); dg.addColorStop(0.5, '#c4c4c4'); dg.addColorStop(1, '#a8a8a8');
    bg.fillStyle = dg; bg.fillRect(px, py, w, h);
    bg.fillStyle = 'rgba(255,255,255,0.35)'; bg.fillRect(px, py, w, 2); bg.fillRect(px, py, 2, h);
    bg.fillStyle = 'rgba(0,0,0,0.35)'; bg.fillRect(px, py + h - 2, w, 2); bg.fillRect(px + w - 2, py, 2, h);
    // glaze unevenness
    for (let i = 0; i < 10; i++) {
      bg.fillStyle = brng() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
      bg.fillRect(px + brng() * w, py + brng() * h, 6 + brng() * 18, 4 + brng() * 10);
    }
  }
  // grout grit
  for (let i = 0; i < 3000; i++) {
    bg.fillStyle = brng() > 0.5 ? 'rgba(120,120,120,0.25)' : 'rgba(0,0,0,0.25)';
    bg.fillRect(brng() * BS, brng() * BS, 2, 2);
  }
  const bump = toTex(bc, { aniso: 8, srgb: false });
  const normal = createNormalMapFromHeight(bc, 4.5);   // ceramic tiles + recessed grout (Gemini: 4.5)

  /* ---------- roughness (512): glossy wet glaze, rough grout ---------- */
  const rc = canvas(BS, BS), rg = rc.getContext('2d');
  const rrng = mulberry32(seed + 9);
  const g0 = Math.round(groutRough * 1.0);
  rg.fillStyle = `rgb(0,${g0},0)`; rg.fillRect(0, 0, BS, BS);
  const tr0 = tileRough[0], tr1 = tileRough[1];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = x * bt + gap * 0.5 * (BS / size), py = y * bt + gap * 0.5 * (BS / size);
    const w = bt - gap * (BS / size), h = bt - gap * (BS / size);
    // each tile slightly different gloss
    const v = Math.round(tr0 + rrng() * (tr1 - tr0));
    rg.fillStyle = `rgb(0,${v},0)`; rg.fillRect(px, py, w, h);
    // wet film streaks: very smooth
    const wg = rg.createLinearGradient(px, py, px + w, py + h);
    wg.addColorStop(0, `rgba(0,${Math.max(8, v - 20)},0,0.55)`); wg.addColorStop(0.6, 'rgba(0,0,0,0)');
    rg.fillStyle = wg; rg.fillRect(px, py, w, h);
  }
  const rough = toTex(rc, { aniso: 8, srgb: false });
  return { map, bump, normal, rough };
}

const WALL_PALETTE = [['#e6f5f2', 22], ['#d2eeed', 20], ['#c3e8ec', 18], ['#b3e0e9', 14], ['#a2d8e4', 10], ['#f2fbf8', 10], ['#8fd0dd', 6]];
const FLOOR_PALETTE = [['#d7f0ef', 22], ['#b9e5e6', 22], ['#a6dde2', 18], ['#95d5de', 16], ['#e6f7f4', 12], ['#84ccd9', 10]];
const CEIL_PALETTE = [['#f6f4ea', 34], ['#eceadc', 28], ['#e2ece7', 18], ['#d8e9e8', 12], ['#f3ecd6', 8]];
const COL_PALETTE = [['#f6faf6', 30], ['#e8f4f1', 28], ['#d6edeb', 22], ['#c2e4e8', 12], ['#aedae0', 8]];

export function createPoolWallSet() {
  return makeTileSet({ size: 1024, n: 12, palette: WALL_PALETTE, grout: '#8faeae', seed: 411, gap: 5, dirt: 10, accent: ['#d9ecea', '#f0e9da', '#ffffff'], accentChance: 0.007, tileRough: [20, 70] });
}
export function createPoolFloorSet() {
  const s = makeTileSet({ size: 1024, n: 12, palette: FLOOR_PALETTE, grout: '#86a6a8', seed: 422, gap: 5, dirt: 10, tileRough: [18, 60] });
  return s;
}
export function createPoolCeilingSet() {
  return makeTileSet({ size: 1024, n: 8, palette: CEIL_PALETTE, grout: '#b6c8c4', seed: 433, gap: 5, dirt: 8, tileRough: [90, 150], groutRough: 220 });
}
export function createPoolColumnSet() {
  return makeTileSet({ size: 1024, n: 8, palette: COL_PALETTE, grout: '#97b3b2', seed: 444, gap: 5, dirt: 8, accent: ['#a9dfe6', '#e6e0ea'], accentChance: 0.010, tileRough: [20, 62] });
}

/* caustic web texture — animated by the caustic shader (sampled with scrolling transforms) */
export function createCausticTexture() {
  const N = 256, c = canvas(N, N), g = c.getContext('2d');
  const img = g.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * TAU, v = (y / N) * TAU;
    const s1 = Math.sin(2 * u + 1.4 * Math.sin(2 * v + 0.7)) + Math.sin(3 * v + 1.3 * Math.sin(2 * u)) + 0.75 * Math.sin(2 * u - 3 * v + 1.2 * Math.sin(2 * v + u));
    let cc = Math.pow(Math.max(0, 1 - Math.abs(s1) / 2.55), 6) * 2.1;
    const s2 = Math.sin(4 * u + 2.2 * Math.sin(3 * v)) + Math.sin(4 * v + 2.0 * Math.sin(3 * u));
    cc += Math.pow(Math.max(0, 1 - Math.abs(s2) / 2.3), 10) * 1.1;
    cc = Math.min(1, cc);
    const i = (y * N + x) * 4;
    d[i] = 255 * cc * 0.6; d[i + 1] = 255 * cc; d[i + 2] = 255 * cc * 0.9; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTex(c, { aniso: 4, srgb: false });
}

/* ============================================================ ZONE 2 · Dream field */
export function createGrassSet() {
  const W = 1024, H = 1024, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(505);
  // deep dreamy green base
  g.fillStyle = '#639f78'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 34; i++) {
    const light = rng() > 0.42;
    wrapBlotch(g, W, H, rng, rng() * W, rng() * H, 60 + rng() * 170,
      light ? 'rgba(158,210,150,0.24)' : 'rgba(30,92,78,0.28)', 'rgba(0,0,0,0)', 4);
  }
  // pastel washes of wildflowers far below
  for (let i = 0; i < 10; i++) {
    wrapBlob(g, W, H, rng() * W, rng() * H, 50 + rng() * 90, 'rgba(250,214,234,0.16)', 'rgba(250,214,234,0)');
    wrapBlob(g, W, H, rng() * W, rng() * H, 50 + rng() * 90, 'rgba(255,240,190,0.14)', 'rgba(255,240,190,0)');
  }
  // dense grass blades
  for (let i = 0; i < 15000; i++) {
    const x = rng() * W, y = rng() * H, len = 7 + rng() * 14, a = (rng() - 0.5) * 0.9;
    const cols = ['rgba(92,158,110,0.42)', 'rgba(140,196,142,0.42)', 'rgba(176,220,164,0.38)', 'rgba(66,130,98,0.40)', 'rgba(120,184,150,0.36)'];
    g.strokeStyle = cols[Math.floor(rng() * cols.length)];
    g.lineWidth = 1 + rng() * 1.8;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(a) * len * 0.5, y - len * 0.5, x + Math.sin(a) * len, y - len); g.stroke();
  }
  // tiny flowers
  const petals = ['#fff8dc', '#ffd6e6', '#ffeaa6', '#d9e6ff', '#ffffff', '#ffc8d8'];
  for (let i = 0; i < 240; i++) {
    const x = rng() * W, y = rng() * H, r = 1.8 + rng() * 3.0;
    g.fillStyle = petals[Math.floor(rng() * petals.length)];
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, 0, TAU); g.fill(); }
    g.fillStyle = '#f5c95e'; g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.fill();
  }
  const map = toTex(c, { aniso: 16 });

  // bump 512
  const BS = 512, bc = canvas(BS, BS), bg = bc.getContext('2d');
  const brng = mulberry32(515);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, BS, BS);
  for (let i = 0; i < 12000; i++) {
    const x = brng() * BS, y = brng() * BS, len = 3 + brng() * 8, a = (brng() - 0.5) * 0.9;
    bg.strokeStyle = brng() > 0.45 ? 'rgba(255,255,255,0.26)' : 'rgba(0,0,0,0.26)';
    bg.lineWidth = 1.2;
    bg.beginPath(); bg.moveTo(x, y); bg.lineTo(x + Math.sin(a) * len, y - len); bg.stroke();
  }
  const bump = toTex(bc, { aniso: 8, srgb: false });
  return { map, bump, normal: createNormalMapFromHeight(bc, 2.0) };
}

export function createCloudTexture() {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(606);
  // defined cumulus puffs: bright core with fairly crisp falloff
  for (let i = 0; i < 46; i++) {
    const x = 44 + rng() * (W - 88), y = 50 + rng() * (H - 86), r = 10 + rng() * 22;
    const gr = g.createRadialGradient(x, y - 3, r * 0.15, x, y, r);
    gr.addColorStop(0, 'rgba(255,253,255,0.96)');
    gr.addColorStop(0.62, 'rgba(252,246,255,0.82)');
    gr.addColorStop(0.85, 'rgba(244,238,255,0.28)');
    gr.addColorStop(1, 'rgba(240,236,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // grey-violet underside (photographic overcast dusk, not pastel lavender)
  for (let i = 0; i < 10; i++) {
    const x = 60 + rng() * (W - 120), y = 82 + rng() * 16, r = 14 + rng() * 18;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(112,116,136,0.40)'); gr.addColorStop(1, 'rgba(112,116,136,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // soft elliptical mask so the sprite never shows a rectangular edge
  g.globalCompositeOperation = 'destination-in';
  g.save(); g.translate(W / 2, H / 2); g.scale(1, H / W);
  const mg = g.createRadialGradient(0, 0, W * 0.10, 0, 0, W * 0.48);
  mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(0.55, 'rgba(0,0,0,0.92)'); mg.addColorStop(0.8, 'rgba(0,0,0,0.42)'); mg.addColorStop(0.94, 'rgba(0,0,0,0.10)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mg; g.beginPath(); g.arc(0, 0, W * 0.48, 0, TAU); g.fill();
  g.restore();
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createIrisTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(707), cx = S / 2, cy = S / 2, R = S * 0.44;
  const sg = g.createRadialGradient(cx, cy, R, cx, cy, S * 0.7);
  sg.addColorStop(0, '#f6f8ff'); sg.addColorStop(1, '#d8dcf5');
  g.fillStyle = sg; g.fillRect(0, 0, S, S);
  const ig = g.createRadialGradient(cx, cy, R * 0.36, cx, cy, R);
  ig.addColorStop(0, '#12132a'); ig.addColorStop(0.36, '#12132a');
  ig.addColorStop(0.40, '#a9c9ff'); ig.addColorStop(0.62, '#7d93ee');
  ig.addColorStop(0.86, '#5560c4'); ig.addColorStop(1, '#333c8f');
  g.fillStyle = ig; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  for (let i = 0; i < 90; i++) {
    const a = rng() * TAU, r0 = R * (0.42 + rng() * 0.1), r1 = R * (0.82 + rng() * 0.14);
    g.strokeStyle = `rgba(220,240,255,${0.10 + rng() * 0.22})`; g.lineWidth = 1 + rng() * 1.5;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a + (rng() - 0.5) * 0.12) * r1, cy + Math.sin(a + (rng() - 0.5) * 0.12) * r1); g.stroke();
  }
  g.strokeStyle = 'rgba(40,44,110,0.85)'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R - 3, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(220,205,255,0.55)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R + 5, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(cx - 34, cy - 40, 20, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(cx + 30, cy + 36, 9, 0, TAU); g.fill();
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createClockTexture() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#9a9184'; g.beginPath(); g.arc(cx, cy, 250, 0, TAU); g.fill();
  const fg = g.createRadialGradient(cx - 40, cy - 50, 20, cx, cy, 232);
  fg.addColorStop(0, '#efe6d6'); fg.addColorStop(0.7, '#ddd3c2'); fg.addColorStop(1, '#c2b8a8');
  g.fillStyle = fg; g.beginPath(); g.arc(cx, cy, 230, 0, TAU); g.fill();
  g.strokeStyle = '#b3a998'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 186, 0, TAU); g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60 - Math.PI / 2, major = i % 5 === 0;
    const r0 = major ? 186 : 190, r1 = major ? 222 : 206;
    g.strokeStyle = '#4a463e'; g.lineWidth = major ? 9 : 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  g.fillStyle = '#4a463e'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 64px Georgia, "Times New Roman", serif';
  const nums = [['12', 0], ['3', 90], ['6', 180], ['9', 270]];
  for (const [txt, deg] of nums) {
    const a = deg * Math.PI / 180 - Math.PI / 2;
    g.fillText(txt, cx + Math.cos(a) * 150, cy + Math.sin(a) * 150);
  }
  g.font = '600 20px "Courier New", monospace'; g.fillStyle = '#8a8172';
  g.fillText('D R E A M T I M E', cx, cy + 86);
  g.fillStyle = '#4a463e'; g.beginPath(); g.arc(cx, cy, 14, 0, TAU); g.fill();
  return toTex(c, { repeat: false, aniso: 8 });
}

/* marble / chalk-white plaster for the liminal arches and lone window walls */
export function createMarbleSet() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(818);
  g.fillStyle = '#efece4'; g.fillRect(0, 0, S, S);
  // soft tonal clouds
  for (let i = 0; i < 14; i++) {
    wrapBlob(g, S, S, rng() * S, rng() * S, 60 + rng() * 140, rng() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(190,186,176,0.18)', 'rgba(0,0,0,0)');
  }
  // delicate grey veins
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    let x = rng() * S, y = rng() * S;
    g.strokeStyle = `rgba(146,142,150,${0.05 + rng() * 0.10})`;
    g.lineWidth = 0.8 + rng() * 2.2;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      const nx = x + (rng() - 0.42) * 70, ny = y + (rng() - 0.3) * 50;
      g.quadraticCurveTo(x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 40, nx, ny);
      x = nx; y = ny;
    }
    g.stroke();
  }
  // weathering streaks from the top & damp base
  for (let i = 0; i < 14; i++) {
    const x = rng() * S, w = 8 + rng() * 30, len = 80 + rng() * 220;
    const dg = g.createLinearGradient(0, 0, 0, len);
    dg.addColorStop(0, `rgba(150,146,132,${0.12 + rng() * 0.10})`); dg.addColorStop(1, 'rgba(150,146,132,0)');
    g.fillStyle = dg; g.fillRect(x, 0, w, len);
  }
  const dg = g.createLinearGradient(0, S * 0.72, 0, S);
  dg.addColorStop(0, 'rgba(110,106,96,0)'); dg.addColorStop(1, 'rgba(102,98,86,0.32)');
  g.fillStyle = dg; g.fillRect(0, S * 0.72, S, S * 0.28);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(120,116,104,0.05)';
    g.fillRect(rng() * S, rng() * S, 2, 2);
  }
  const map = toTex(c, { aniso: 8 });
  // bump
  const bc = canvas(256, 256), bg = bc.getContext('2d');
  const brng = mulberry32(828);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    bg.fillStyle = brng() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
    bg.fillRect(brng() * 256, brng() * 256, 1 + brng() * 3, 1 + brng() * 3);
  }
  const bump = toTex(bc, { aniso: 4, srgb: false });
  return { map, bump, normal: createNormalMapFromHeight(bc, 1.5) };
}

/* single flower sprite (stem + pastel blossom) for the instanced meadow flowers */
export function createFlowerTexture() {
  const W = 64, H = 128, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  // stem
  g.strokeStyle = '#6fae82'; g.lineWidth = 3.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(32, 126); g.quadraticCurveTo(28, 80, 32, 46); g.stroke();
  // leaves
  g.fillStyle = '#86c093';
  g.beginPath(); g.ellipse(22, 96, 11, 4.5, -0.6, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(42, 78, 10, 4, 0.6, 0, TAU); g.fill();
  // petals (white so instanceColor can tint them)
  g.fillStyle = 'rgba(255,255,255,0.98)';
  for (let k = 0; k < 6; k++) {
    const a = k * TAU / 6 + 0.2;
    g.beginPath(); g.ellipse(32 + Math.cos(a) * 11, 34 + Math.sin(a) * 11, 9, 6.5, a, 0, TAU); g.fill();
  }
  g.fillStyle = '#f7cf6a'; g.beginPath(); g.arc(32, 34, 6, 0, TAU); g.fill();
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createShadowTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0.72)');
  gr.addColorStop(0.45, 'rgba(0,0,0,0.46)');
  gr.addColorStop(0.8, 'rgba(0,0,0,0.12)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 4 });
}

/* warm radial glow laid under the ceiling troffers (additive light spill, Gemini ⑤) */
export function createLampGlowTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0.0, 'rgba(255,244,196,0.95)');
  gr.addColorStop(0.28, 'rgba(255,236,170,0.52)');
  gr.addColorStop(0.62, 'rgba(255,226,146,0.20)');
  gr.addColorStop(1.0, 'rgba(255,220,130,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 4 });
}

/* horizontal foam / froth streaks for the pool waterline (tiles along X) */
export function createFoamTexture() {
  const W = 256, H = 64, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(4848);
  g.clearRect(0, 0, W, H);
  for (let i = 0; i < 240; i++) {
    const x = rng() * W, y = H * (0.35 + rng() * 0.5), rx = 3 + rng() * 14, ry = 1 + rng() * 3.2;
    const a = 0.10 + rng() * 0.45;
    const gr = g.createRadialGradient(x, y, 0, x, y, rx * 1.9);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    for (const ox of [-W, 0, W]) { g.save(); g.translate(ox, 0); g.scale(1.9, ry / rx * 1.6); g.beginPath(); g.arc(x, y / (ry / rx * 1.6), rx, 0, TAU); g.fill(); g.restore(); }
  }
  return toTex(c, { repeat: true, aniso: 4 });
}

/* ring of froth where a column meets the water surface */
export function createFoamRingTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(5150);
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    const a = rng() * TAU, r = S * (0.33 + rng() * 0.11);
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    const rr = 2 + rng() * 6;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    const al = 0.12 + rng() * 0.5;
    gr.addColorStop(0, `rgba(255,255,255,${al})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
  }
  return toTex(c, { repeat: false, aniso: 4 });
}

/* wet band: white with alpha gradient (bottom opaque = waterline, fading upward) */
export function createWetBandTexture() {
  const W = 8, H = 128, c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, H, 0, 0);
  gr.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.18, 'rgba(255,255,255,0.72)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.34)');
  gr.addColorStop(0.75, 'rgba(255,255,255,0.10)');
  gr.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const t = toTex(c, { repeat: true, aniso: 4 });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ============================================================ Props / FX */
/* aged painted interior door — cream-white paint with hand grime, scuffs, chipped paint & groove shading.
 * returns a PBR-ish set { map, normal } (normal derived from a paint-relief height canvas) */
export function createDoorTexture() {
  const W = 384, H = 768, c = canvas(W, H), g = c.getContext('2d');
  const hc = canvas(W, H), hg = hc.getContext('2d');
  const rng = mulberry32(909);
  /* --- height canvas (relief: raised panels, recessed grooves, flaked paint) --- */
  hg.fillStyle = '#8a8a8a'; hg.fillRect(0, 0, W, H);
  /* stile/rail frame slightly proud */
  hg.fillStyle = '#a8a8a8'; hg.fillRect(16, 14, W - 32, H - 16);
  /* base paint */
  g.fillStyle = '#c9c2ab'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ddd6bf'; g.fillRect(18, 14, W - 36, H - 14);
  // wood brush / paint strokes
  for (let i = 0; i < 320; i++) {
    g.strokeStyle = `rgba(120,110,82,${0.03 + rng() * 0.06})`; g.lineWidth = 1 + rng() * 1.5;
    const x = 20 + rng() * (W - 40);
    g.beginPath(); g.moveTo(x, 20); g.lineTo(x + (rng() - 0.5) * 10, H - 10); g.stroke();
  }
  /* panel layout scaled to 384x768 */
  const panels = [[56, 64, 118, 262], [210, 64, 118, 262], [56, 372, 118, 330], [210, 372, 118, 330]];
  for (const [x, y, w, h] of panels) {
    g.fillStyle = '#cfc7ae'; g.fillRect(x, y, w, h);
    /* deep groove shadow on top/left, soft catch light bottom/right */
    g.fillStyle = 'rgba(46,38,22,0.62)'; g.fillRect(x, y, w, 7); g.fillRect(x, y, 7, h);
    g.fillStyle = 'rgba(255,250,228,0.62)'; g.fillRect(x, y + h - 6, w, 6); g.fillRect(x + w - 6, y, 6, h);
    g.strokeStyle = 'rgba(66,56,34,0.34)'; g.lineWidth = 3; g.strokeRect(x + 13, y + 13, w - 26, h - 26);
    hg.fillStyle = '#6a6a6a'; hg.fillRect(x, y, w, 7); hg.fillRect(x, y, 7, h);
    hg.fillStyle = '#b6b6b6'; hg.fillRect(x, y + h - 6, w, 6); hg.fillRect(x + w - 6, y, 6, h);
  }
  /* --- wear: hand grime around the lever, vertical drip streaks, scuffs near the bottom --- */
  const hand = g.createRadialGradient(318, 430, 4, 318, 430, 95);
  hand.addColorStop(0, 'rgba(74,62,38,0.34)'); hand.addColorStop(0.55, 'rgba(74,62,38,0.14)'); hand.addColorStop(1, 'rgba(74,62,38,0)');
  g.fillStyle = hand; g.fillRect(200, 320, 184, 220);
  for (let i = 0; i < 26; i++) {
    const x = 24 + rng() * (W - 48), y0 = 30 + rng() * 300, len = 80 + rng() * 360;
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    const a = 0.06 + rng() * 0.10;
    gr.addColorStop(0, `rgba(86,72,44,${a})`); gr.addColorStop(1, 'rgba(86,72,44,0)');
    g.fillStyle = gr; g.fillRect(x, y0, 2 + rng() * 4, len);
  }
  /* chipped paint revealing bare wood/paint — more along the bottom & where hands hit */
  for (let i = 0; i < 46; i++) {
    const bx = rng() < 0.5 ? 20 + rng() * 40 : W - 60 + rng() * 40;
    const by = H - 20 - rng() * rng() * 250;
    const rx = 2 + rng() * 7, ry = 1.5 + rng() * 6;
    g.fillStyle = `rgba(108,92,62,${0.5 + rng() * 0.35})`;
    g.beginPath(); g.ellipse(bx, by, rx, ry, rng() * 3.14, 0, TAU); g.fill();
    g.fillStyle = 'rgba(250,246,230,0.45)';
    g.beginPath(); g.ellipse(bx - 1, by - 1.2, rx * 0.7, ry * 0.5, 0, 0, TAU); g.fill();
    hg.fillStyle = '#5a5a5a'; hg.beginPath(); hg.ellipse(bx, by, rx, ry, 0, 0, TAU); hg.fill();
  }
  /* a few chips on upper panels & around frame edges */
  for (let i = 0; i < 28; i++) {
    const bx = 20 + rng() * (W - 40), by = 20 + rng() * rng() * 300;
    g.fillStyle = `rgba(112,96,64,${0.35 + rng() * 0.3})`;
    g.beginPath(); g.ellipse(bx, by, 1.5 + rng() * 4, 1 + rng() * 3, rng() * 3.14, 0, TAU); g.fill();
  }
  /* dark scuff shadows around the bottom edge and frame rebate */
  let gr = g.createLinearGradient(0, H - 170, 0, H);
  gr.addColorStop(0, 'rgba(46,36,18,0)'); gr.addColorStop(1, 'rgba(40,30,12,0.58)');
  g.fillStyle = gr; g.fillRect(18, H - 170, W - 36, 156);
  gr = g.createLinearGradient(0, 14, 0, 110);
  gr.addColorStop(0, 'rgba(50,40,22,0.36)'); gr.addColorStop(1, 'rgba(50,40,22,0)');
  g.fillStyle = gr; g.fillRect(18, 14, W - 36, 96);
  /* lever handle hardware (baked) */
  g.fillStyle = '#8e7238'; g.beginPath(); g.arc(318, 430, 15, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,238,170,0.85)'; g.beginPath(); g.arc(313, 424, 5, 0, TAU); g.fill();
  g.fillStyle = '#634f24'; g.fillRect(310, 434, 16, 30);
  g.fillStyle = 'rgba(40,32,14,0.55)'; g.fillRect(318, 440, 10, 5);
  /* edge shadows & reveal */
  g.fillStyle = 'rgba(30,22,10,0.46)'; g.fillRect(18, 14, 6, H - 14);
  g.fillStyle = 'rgba(255,252,236,0.36)'; g.fillRect(W - 25, 14, 5, H - 14);
  hg.fillStyle = '#4a4a4a'; hg.fillRect(18, 14, 6, H - 14);
  const normal = createNormalMapFromHeight(hc, 1.9);
  return { map: toTex(c, { repeat: false, aniso: 8 }), normal };
}

/* worn corrugated-cardboard box (TV stand) — kraft fibre, packing tape, creased flaps, stains, edge wear */
export function createCardboardTexture() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(3361);
  g.fillStyle = '#9c7a52'; g.fillRect(0, 0, S, S);
  /* corrugation ribs */
  for (let y = 0; y < S; y += 4) {
    g.fillStyle = `rgba(60,42,22,${0.05 + rng() * 0.05})`; g.fillRect(0, y, S, 1.4);
  }
  /* fibre mottle */
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(130,100,64,0.16)' : 'rgba(58,40,20,0.14)';
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 4, 1 + rng() * 2);
  }
  /* water / damp stains */
  for (let i = 0; i < 9; i++) {
    const x = rng() * S, y = rng() * S, r = 24 + rng() * 80;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(62,44,24,0.28)'); gr.addColorStop(0.7, 'rgba(70,52,30,0.12)'); gr.addColorStop(1, 'rgba(70,52,30,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  /* box edges (darker fold lines) */
  g.fillStyle = 'rgba(54,36,18,0.55)'; g.fillRect(0, 0, S, 14); g.fillRect(0, S - 14, S, 14); g.fillRect(0, 0, 14, S); g.fillRect(S - 14, 0, 14, S);
  g.fillStyle = 'rgba(210,176,124,0.30)'; g.fillRect(0, 14, S, 4); g.fillRect(14, 0, 4, S);
  /* packing tape strip across the top / face */
  g.fillStyle = 'rgba(198,170,112,0.55)'; g.fillRect(S * 0.44, 0, S * 0.09, S);
  g.fillStyle = 'rgba(255,240,196,0.22)'; g.fillRect(S * 0.445, 0, 5, S);
  g.fillStyle = 'rgba(60,42,20,0.35)'; g.fillRect(S * 0.44, 0, 2, S); g.fillRect(S * 0.53 - 2, 0, 2, S);
  /* flap seam across the middle */
  g.fillStyle = 'rgba(46,30,14,0.50)'; g.fillRect(0, S * 0.47, S, 5);
  g.fillStyle = 'rgba(220,186,132,0.22)'; g.fillRect(0, S * 0.47 + 5, S, 2);
  /* scuffed corners & torn edge bits */
  for (let i = 0; i < 30; i++) {
    const x = rng() * S, y = rng() < 0.5 ? rng() * 30 : S - rng() * 30;
    g.fillStyle = `rgba(226,200,154,${0.25 + rng() * 0.35})`;
    g.beginPath(); g.ellipse(x, y, 3 + rng() * 10, 2 + rng() * 4, rng(), 0, TAU); g.fill();
  }
  return toTex(c, { repeat: false, aniso: 8 });
}

/* soft vertical grime / dust streak decal that hangs under a wall vent (RGBA, transparent ends) */
export function createGrimeStreakTexture() {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(7741);
  g.clearRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const x = W * (0.12 + rng() * 0.76), w = 2 + rng() * 9;
    const y0 = rng() * 26, len = H * (0.35 + rng() * 0.6);
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    const a = 0.10 + rng() * 0.26;
    gr.addColorStop(0, `rgba(40,32,18,${a})`); gr.addColorStop(0.65, `rgba(44,36,20,${a * 0.5})`); gr.addColorStop(1, 'rgba(44,36,20,0)');
    g.fillStyle = gr; g.fillRect(x, y0, w, len);
  }
  /* denser soot right under the louver */
  const top = g.createLinearGradient(0, 0, 0, 44);
  top.addColorStop(0, 'rgba(34,27,15,0.46)'); top.addColorStop(1, 'rgba(34,27,15,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 44);
  /* feathered horizontal ends so the decal never shows a hard edge */
  const edge = g.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, 'rgba(0,0,0,1)'); edge.addColorStop(0.12, 'rgba(0,0,0,0)'); edge.addColorStop(0.88, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

/* packed earth + moss path bed that the flagstones sit in */
export function createSoilTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(5519);
  g.fillStyle = '#4d4233'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4200; i++) {
    const v = rng();
    g.fillStyle = v < 0.4 ? 'rgba(96,86,64,0.22)' : v < 0.72 ? 'rgba(38,32,22,0.26)' : 'rgba(72,86,44,0.20)';
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 5, 1 + rng() * 3);
  }
  for (let i = 0; i < 22; i++) {
    const x = rng() * S, y = rng() * S, r = 10 + rng() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rng() > 0.5 ? 'rgba(74,88,46,0.34)' : 'rgba(34,28,18,0.30)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return toTex(c, { repeat: true, aniso: 8 });
}

export function createExitSignTexture() {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#031a0b'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#7dffa8'; g.lineWidth = 5; g.strokeRect(6, 6, W - 12, H - 12);
  g.shadowColor = '#63ff9c'; g.shadowBlur = 18;
  g.fillStyle = '#eafff2'; g.font = 'bold 66px "Liberation Sans", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('EXIT', 106, 68);
  g.beginPath(); g.moveTo(208, 40); g.lineTo(240, 64); g.lineTo(208, 88); g.lineTo(208, 74); g.lineTo(186, 74);
  g.lineTo(186, 54); g.lineTo(208, 54); g.closePath(); g.fill();
  g.shadowBlur = 8; g.fillText('EXIT', 106, 68);
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createTvStatic() {
  const W = 96, H = 72, c = canvas(W, H), g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
  const img = g.createImageData(W, H);
  function update() {
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = v * 0.82 | 0; d[i + 1] = v; d[i + 2] = v * 0.94 | 0; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const y = (Math.random() * H) | 0;
    g.fillStyle = 'rgba(240,255,245,0.28)'; g.fillRect(0, y, W, 5 + Math.random() * 5);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    for (let yy = 0; yy < H; yy += 3) g.fillRect(0, yy, W, 1);
    tex.needsUpdate = true;
  }
  update();
  return { texture: tex, update };
}

export function createTapeTexture() {
  const W = 256, H = 160, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#14151b'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#343747'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
  g.fillStyle = '#f1ead7'; g.fillRect(30, 16, W - 60, 76);
  g.strokeStyle = 'rgba(90,80,60,0.4)'; g.lineWidth = 1; g.strokeRect(30, 16, W - 60, 76);
  g.fillStyle = '#c9564c'; g.fillRect(30, 16, W - 60, 18);
  g.fillStyle = '#fff5ea'; g.font = 'bold 12px "Courier New", monospace'; g.textBaseline = 'middle';
  g.fillText('MEMORY  //  DREAM ARCHIVE', 38, 26);
  g.fillStyle = '#3b3529'; g.font = 'bold 22px "Courier New", monospace';
  g.fillText('TAPE  037', 42, 54);
  g.fillStyle = 'rgba(75,66,48,0.7)'; g.font = '11px "Courier New", monospace';
  g.fillText('do not wake up  ·  play me', 42, 76);
  for (const cx of [86, 170]) {
    g.fillStyle = '#0b0c10'; g.beginPath(); g.arc(cx, 122, 22, 0, TAU); g.fill();
    g.strokeStyle = '#4a4e60'; g.lineWidth = 3; g.beginPath(); g.arc(cx, 122, 22, 0, TAU); g.stroke();
    g.strokeStyle = '#8a90a8'; g.lineWidth = 2;
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; g.beginPath(); g.moveTo(cx, 122); g.lineTo(cx + Math.cos(a) * 16, 122 + Math.sin(a) * 16); g.stroke(); }
    g.fillStyle = '#d9dce8'; g.beginPath(); g.arc(cx, 122, 5, 0, TAU); g.fill();
  }
  g.fillStyle = '#262935'; g.fillRect(118, 108, 20, 28);
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createGodrayTexture() {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(255,248,228,0.95)');
  vg.addColorStop(0.30, 'rgba(255,246,220,0.55)');
  vg.addColorStop(0.72, 'rgba(255,242,210,0.16)');
  vg.addColorStop(1, 'rgba(255,240,205,0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const rng = mulberry32(111);
  for (let i = 0; i < 18; i++) {
    const x = 12 + rng() * (W - 24), w = 2 + rng() * 7;
    const sg = g.createLinearGradient(0, 0, 0, H);
    sg.addColorStop(0, 'rgba(255,255,250,0.22)'); sg.addColorStop(1, 'rgba(255,255,250,0)');
    g.fillStyle = sg; g.fillRect(x, 0, w, H);
  }
  g.globalCompositeOperation = 'destination-in';
  const hg = g.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.2, 'rgba(0,0,0,1)');
  hg.addColorStop(0.8, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createSunPatchTexture() {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  const r = 26, x = 12, y = 18, w = W - 24, h = H - 36;
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); g.fill();
  g.globalCompositeOperation = 'destination-in';
  const hg = g.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.2, 'rgba(0,0,0,1)'); hg.addColorStop(0.8, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hg; g.fillRect(0, 0, W, H);
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.16, 'rgba(0,0,0,1)'); vg.addColorStop(0.84, 'rgba(0,0,0,1)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createGlowTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, 'rgba(255,255,255,0.72)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.24)');
  gr.addColorStop(0.72, 'rgba(255,255,255,0.07)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 2 });
}

/* The Observer silhouette — fully feathered, no rectangular aura panel.
 * The shader multiplies this by a radial feather mask and animated noise. */
export function createSilhouetteTexture() {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  const body = '#02030a';

  function figure(blur) {
    g.save();
    g.shadowColor = 'rgba(2,3,10,0.95)'; g.shadowBlur = blur;
    g.fillStyle = body; g.strokeStyle = body;
    // head (slightly tilted)
    g.beginPath(); g.ellipse(128, 66, 19, 26, 0.06, 0, TAU); g.fill();
    // neck + narrow torso tapering to feet
    g.beginPath();
    g.moveTo(113, 92); g.quadraticCurveTo(128, 86, 143, 92);
    g.quadraticCurveTo(156, 110, 150, 168);
    g.quadraticCurveTo(146, 236, 138, 300);
    g.quadraticCurveTo(136, 380, 132, 470);
    g.lineTo(124, 470);
    g.quadraticCurveTo(124, 380, 126, 320);
    g.quadraticCurveTo(118, 390, 114, 470);
    g.lineTo(104, 470);
    g.quadraticCurveTo(104, 380, 108, 300);
    g.quadraticCurveTo(100, 236, 94, 168);
    g.quadraticCurveTo(88, 110, 113, 92);
    g.closePath(); g.fill();
    // unnaturally long arms
    g.lineWidth = 13; g.lineCap = 'round';
    g.beginPath(); g.moveTo(104, 112); g.quadraticCurveTo(84, 200, 80, 336); g.stroke();
    g.beginPath(); g.moveTo(152, 112); g.quadraticCurveTo(176, 200, 180, 340); g.stroke();
    g.restore();
  }
  // layered soft passes: smoky blurred aura + crisper core
  figure(46);
  figure(22);
  figure(8);
  figure(2);

  // break up the edge with organic noise holes (soft, only near the rim)
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const rng = mulberry32(9091);
  const n1 = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) n1[i] = rng();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const a = d[i + 3] / 255;
    if (a <= 0.01) continue;
    // radial distance from body axis
    const dx = (x - 128) / 92, dy = (y - 250) / 260;
    const rr = Math.min(1.25, Math.sqrt(dx * dx + dy * dy));
    const grain = n1[y * W + x];
    // erode only the fainter outer alpha so the core stays solid
    const keep = 0.72 + 0.28 * grain * (1.0 - rr * 0.45);
    d[i + 3] = Math.round(255 * Math.min(1, a * (a < 0.5 ? keep * 1.05 : 1.0)));
  }
  g.putImageData(img, 0, 0);

  // bottom fades into the floor; edges guaranteed transparent (radial feather)
  g.globalCompositeOperation = 'destination-out';
  const fg = g.createLinearGradient(0, 410, 0, 512);
  fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,0.95)');
  g.fillStyle = fg; g.fillRect(0, 410, W, 102);
  g.globalCompositeOperation = 'destination-in';
  g.save(); g.translate(W / 2, H * 0.5); g.scale(1, H / W);
  const mg = g.createRadialGradient(0, 0, W * 0.10, 0, 0, W * 0.49);
  mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(0.55, 'rgba(0,0,0,0.85)'); mg.addColorStop(0.85, 'rgba(0,0,0,0.28)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mg; g.beginPath(); g.arc(0, 0, W * 0.49, 0, TAU); g.fill();
  g.restore();
  g.globalCompositeOperation = 'source-over';
  const tex = toTex(c, { repeat: false, aniso: 4 });
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createWindowTexture() {
  /* v5 — real frosted swimming-pool glass: pale neutral grey-white daylight, dirty condensation film,
     painted stone mullions (no neon cyan) */
  const W = 256, H = 384, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(1717);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#e9ede8'); bg.addColorStop(0.35, '#d7ddd8'); bg.addColorStop(0.7, '#c3cbc6'); bg.addColorStop(1, '#aab4ae');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // blurred outdoor light shapes seen through the frosted glass
  for (let i = 0; i < 9; i++) {
    const x = 30 + rng() * (W - 60), y = 40 + rng() * (H - 90), r = 30 + rng() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rng() > 0.4 ? 'rgba(244,244,238,0.30)' : 'rgba(120,134,128,0.18)'); gr.addColorStop(1, 'rgba(220,224,220,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // condensation streaks and grime at the bottom edge
  for (let i = 0; i < 26; i++) {
    const x = rng() * W, top = rng() * H * 0.5, len = 60 + rng() * 200;
    const dg = g.createLinearGradient(0, top, 0, top + len);
    dg.addColorStop(0, 'rgba(110,120,116,0)'); dg.addColorStop(0.4, `rgba(110,120,116,${0.05 + rng() * 0.07})`); dg.addColorStop(1, 'rgba(110,120,116,0)');
    g.fillStyle = dg; g.fillRect(x, top, 2 + rng() * 5, len);
  }
  const low = g.createLinearGradient(0, H * 0.78, 0, H);
  low.addColorStop(0, 'rgba(84,96,90,0)'); low.addColorStop(1, 'rgba(84,96,90,0.42)');
  g.fillStyle = low; g.fillRect(0, H * 0.78, W, H * 0.22);
  // painted steel / stone muntins with shadow edges
  const bar = (x, y, w, h) => {
    g.fillStyle = '#b7bcb4'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, w, Math.min(2, h)); g.fillRect(x, y, Math.min(2, w), h);
    g.fillStyle = 'rgba(40,48,46,0.45)'; g.fillRect(x, y + h - Math.min(2, h), w, Math.min(2, h)); g.fillRect(x + w - Math.min(2, w), y, Math.min(2, w), h);
  };
  bar(0, 0, W, 12); bar(0, H - 14, W, 14); bar(0, 0, 13, H); bar(W - 13, 0, 13, H);
  bar(80, 0, 8, H); bar(168, 0, 8, H);
  bar(0, 90, W, 8); bar(0, 188, W, 8); bar(0, 286, W, 8);
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createSkyHoleTexture() {
  /* v5 — overcast neutral daylight seen at the top of the skylight wells (no cyan neon) */
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, '#f3f3ee'); bg.addColorStop(0.45, '#e4e7e2'); bg.addColorStop(1, '#c9cfca');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  const sun = g.createRadialGradient(44, 36, 0, 44, 36, 76);
  sun.addColorStop(0, 'rgba(255,253,244,1)'); sun.addColorStop(1, 'rgba(255,252,240,0)');
  g.fillStyle = sun; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 4 });
}

/* v5 — photographic overcast dusk: pale blue-grey zenith -> soft lavender-grey -> warm pale peach horizon,
   with real soft stratus cloud bands (replaces the painted purple/violet gradient) */
export function createSkyGradientTexture() {
  const W = 256, H = 1024, c = canvas(W, H), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.00, '#5e769f');
  bg.addColorStop(0.10, '#6c84aa');
  bg.addColorStop(0.22, '#7f94b6');
  bg.addColorStop(0.32, '#95a2be');
  bg.addColorStop(0.40, '#9897ac');
  bg.addColorStop(0.465, '#a8979e');
  bg.addColorStop(0.50, '#b5999a');
  bg.addColorStop(0.53, '#bfa093');
  bg.addColorStop(0.57, '#b7a293');
  bg.addColorStop(0.63, '#a89b8f');
  bg.addColorStop(0.75, '#96897e');
  bg.addColorStop(1.00, '#7f776d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const rng = mulberry32(31337);
  const blob = (x, y, rx, ry, col, a) => {
    for (const dx of [-W, 0, W]) {
      g.save(); g.translate(x + dx, y); g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
    }
  };
  /* broad soft cloud deck: cool grey-violet undersides + warm light tops */
  for (let i = 0; i < 16; i++) {
    const y = H * (0.13 + rng() * 0.30);
    blob(rng() * W, y, 46 + rng() * 80, 12 + rng() * 22, '96,102,126', 0.16 + rng() * 0.12);
  }
  for (let i = 0; i < 14; i++) {
    const y = H * (0.16 + rng() * 0.29);
    blob(rng() * W, y, 40 + rng() * 70, 10 + rng() * 16, '232,222,220', 0.14 + rng() * 0.12);
  }
  /* high haze near horizon: warm pale band */
  for (let i = 0; i < 10; i++) {
    const y = H * (0.435 + rng() * 0.075);
    blob(rng() * W, y, 70 + rng() * 90, 7 + rng() * 10, '246,224,206', 0.18 + rng() * 0.12);
  }
  for (let i = 0; i < 8; i++) {
    const y = H * (0.42 + rng() * 0.06);
    blob(rng() * W, y, 55 + rng() * 70, 5 + rng() * 8, '124,116,128', 0.10 + rng() * 0.08);
  }
  /* dither to hide 8-bit banding across the huge dome */
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,20,0.014)';
    g.fillRect(rng() * W, rng() * H, 2, 1);
  }
  return toTex(c, { repeat: false, aniso: 2 });
}

export function createCheckerTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const n = 8, t = S / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = (x + y) % 2 ? '#6a5d9f' : '#f8f1e4';
    g.fillRect(x * t, y * t, t, t);
  }
  return toTex(c, { aniso: 8 });
}

export function createPosterTexture(lines, bg = '#f3ecd8', fg = '#4a4232', accent = '#c8544a') {
  const W = 256, H = 320, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = accent; g.fillRect(0, 0, W, 54);
  g.fillStyle = '#fff6e8'; g.font = 'bold 30px "Liberation Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(lines[0], W / 2, 30);
  g.fillStyle = fg;
  let y = 96;
  for (let i = 1; i < lines.length; i++) {
    g.font = i === 1 ? 'bold 22px "Courier New", monospace' : '16px "Courier New", monospace';
    g.fillText(lines[i], W / 2, y); y += i === 1 ? 40 : 30;
  }
  g.strokeStyle = 'rgba(80,70,50,0.35)'; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12);
  return toTex(c, { repeat: false, aniso: 4 });
}

/* ============================================================ Photoreal AI photo PBR sets (local assets)
 * 6 core surfaces + bonus meadow grass, each with: 1024 albedo (seamless JPEG), 512 tangent-space
 * normal map and 256 roughness map, generated from real photographic AI images (images CLI) and
 * post-processed (grid-aligned / half-offset variance-preserving cross-blend) in tools/build_liminal_textures.py. */
export const PHOTO_TEXTURES = [
  ['wallpaper', 'wallpaper'],   // aged damp vintage yellow-beige damask wallpaper
  ['carpet', 'carpet'],         // worn mustard-brown low-pile loop office carpet
  ['ceiling', 'ceiling'],       // yellowed mineral-fiber acoustic tile (4x4 photo tiles)
  ['pool_wall', 'poolWall'],    // pale aqua mosaic ceramic 10x10 tiles
  ['pool_floor', 'poolFloor'],  // pale cyan mosaic 20x20 tiles
  ['marble', 'marble'],         // travertine limestone
  ['grass', 'grass'],           // clover / moss / grass meadow (Zone 2 ground)
];

function loadOneTexture(loader, file, srgb, aniso) {
  return new Promise((resolve, reject) => {
    const url = new URL(`../assets/textures/${file}`, import.meta.url).href;
    loader.load(url, (t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      resolve(t);
    }, undefined, () => reject(new Error(`texture load failed: ${url}`)));
  });
}

/** Loads every photoreal PBR set (albedo + normal + roughness) via THREE.TextureLoader.
 *  Returns { wallpaper:{map,normal,rough}, poolWall:{...}, ... } */
export async function loadPhotoTextures({ aniso = 8 } = {}) {
  const loader = new THREE.TextureLoader();
  const sets = {};
  await Promise.all(PHOTO_TEXTURES.map(async ([base, key]) => {
    const [map, normal, rough] = await Promise.all([
      loadOneTexture(loader, `${base}.jpg`, true, aniso),
      loadOneTexture(loader, `${base}_normal.jpg`, false, aniso),
      loadOneTexture(loader, `${base}_rough.jpg`, false, Math.max(2, Math.min(aniso, 4))),
    ]);
    sets[key] = { map, normal, rough };
  }));
  return sets;
}

/* ============================================================ Architectural detail props (canvas, tiny) */

export function createOutletPlateTexture() {
  /* US duplex outlet, ivory plastic — 128x160 */
  const W = 128, H = 160, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#d9d2b8'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#cfc7a8'; g.fillRect(8, 8, W - 16, H - 16);
  g.strokeStyle = 'rgba(70,60,36,0.55)'; g.lineWidth = 4; g.strokeRect(8, 8, W - 16, H - 16);
  g.fillStyle = '#c8bf9f'; g.beginPath(); g.roundRect(30, 28, 68, 46, 8); g.fill();
  g.beginPath(); g.roundRect(30, 86, 68, 46, 8); g.fill();
  g.fillStyle = '#2a2418';
  for (const oy of [0, 58]) {
    g.fillRect(48, 38 + oy, 6, 18); g.fillRect(72, 38 + oy, 6, 18);
    g.beginPath(); g.arc(64, 64 + oy, 5, 0, TAU); g.fill();
  }
  g.fillStyle = 'rgba(255,250,220,0.35)'; g.beginPath(); g.arc(64, 74, 5, 0, TAU); g.fill();
  // grime & yellowing
  for (let i = 0; i < 160; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(90,76,40,0.10)' : 'rgba(255,246,210,0.10)';
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createSwitchPlateTexture() {
  /* single toggle light switch, aged ivory — 128x160 */
  const W = 128, H = 160, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#d8d1b6'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#cec6a7'; g.fillRect(8, 8, W - 16, H - 16);
  g.strokeStyle = 'rgba(70,60,36,0.55)'; g.lineWidth = 4; g.strokeRect(8, 8, W - 16, H - 16);
  g.fillStyle = '#b8b093'; g.fillRect(52, 34, 24, 92);
  g.fillStyle = '#a39b7e'; g.fillRect(56, 40, 16, 40);
  g.fillStyle = '#e2dcc4'; g.fillRect(58, 44, 12, 14);
  g.fillStyle = 'rgba(40,32,16,0.55)'; g.fillRect(54, 86, 20, 4); g.fillRect(54, 120, 20, 4);
  for (const [sx, sy] of [[64, 26], [64, 134], [26, 80], [102, 80]]) {
    g.fillStyle = '#8d8468'; g.beginPath(); g.arc(sx, sy, 3.2, 0, TAU); g.fill();
  }
  for (let i = 0; i < 120; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(90,76,40,0.10)' : 'rgba(255,246,210,0.10)';
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createVentGrilleTexture() {
  /* steel return-air vent louver — 256x128. v6: crisper louver contrast, darker slot depth, bevel highlight on frame */
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(6161);
  g.fillStyle = '#9a9c8f'; g.fillRect(0, 0, W, H);
  /* slot cavity: deep near-black */
  g.fillStyle = '#0b0c0a'; g.fillRect(11, 11, W - 22, H - 22);
  for (let i = 0; i < 9; i++) {
    const y = 13 + i * 12;
    /* louver blade with top highlight, mid tone, and a crisp cast shadow under its lip */
    g.fillStyle = '#33352f'; g.fillRect(12, y + 8, W - 24, 5);
    g.fillStyle = '#9aa092'; g.fillRect(12, y, W - 24, 8);
    g.fillStyle = 'rgba(248,246,226,0.72)'; g.fillRect(12, y, W - 24, 2.4);
    g.fillStyle = 'rgba(20,22,18,0.85)'; g.fillRect(12, y + 7, W - 24, 2);
  }
  /* frame with bevel: top/left catch light, bottom/right shadow, inner rebate dark line */
  g.fillStyle = '#7c7e70'; g.fillRect(0, 0, W, 10); g.fillRect(0, 0, 10, H);
  g.fillStyle = 'rgba(250,246,224,0.55)'; g.fillRect(0, 0, W, 2.5); g.fillRect(0, 0, 2.5, H);
  g.fillStyle = '#5b5d52'; g.fillRect(0, H - 10, W, 10); g.fillRect(W - 10, 0, 10, H);
  g.fillStyle = 'rgba(16,16,12,0.8)'; g.fillRect(10, 10, W - 20, 2.5); g.fillRect(10, 10, 2.5, H - 20);
  g.strokeStyle = 'rgba(28,28,22,0.9)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
  /* dust & rust traces */
  for (let i = 0; i < 110; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(104,66,24,0.30)' : 'rgba(210,204,176,0.16)';
    g.fillRect(rng() * W, rng() * H, 3 + rng() * 6, 2);
  }
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createGrateTexture() {
  /* stainless overflow drain grate strip — tiles along X */
  const W = 128, H = 32, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#b8c4c2'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = '#1d2626'; g.fillRect(i * 16 + 5, 7, 7, H - 14);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(i * 16 + 2, 4, 2, H - 8);
  }
  g.fillStyle = 'rgba(30,36,36,0.7)'; g.fillRect(0, 0, W, 4); g.fillRect(0, H - 4, W, 4);
  const t = toTex(c, { repeat: true, aniso: 8 });
  return t;
}

export function createRoundVentTexture() {
  /* circular tile-wall exhaust louver — 256x256 RGBA with transparent outside */
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  g.fillStyle = '#8fa9a8'; g.beginPath(); g.arc(cx, cy, 118, 0, TAU); g.fill();
  g.fillStyle = '#2b3838'; g.beginPath(); g.arc(cx, cy, 98, 0, TAU); g.fill();
  for (let i = -4; i <= 4; i++) {
    const y = cy + i * 18;
    const hw = Math.sqrt(Math.max(0, 98 * 98 - (y - cy) * (y - cy)));
    g.fillStyle = '#93aaa9'; g.fillRect(cx - hw + 4, y - 5, hw * 2 - 8, 8);
    g.fillStyle = 'rgba(240,250,248,0.4)'; g.fillRect(cx - hw + 4, y - 5, hw * 2 - 8, 2);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(cx - hw + 4, y + 3, hw * 2 - 8, 4);
  }
  g.strokeStyle = '#c3d6d3'; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, 108, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(30,44,44,0.7)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 101, 0, TAU); g.stroke();
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8;
    g.fillStyle = '#6f8584'; g.beginPath(); g.arc(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108, 4.5, 0, TAU); g.fill();
  }
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createLensDiffuserTexture() {
  /* prismatic fluorescent troffer diffuser lens — subtle egg-crate lines */
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#fffbe8'; g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(140,128,86,0.22)';
  for (let i = 1; i < 8; i++) g.fillRect(Math.round(i * S / 8) - 1, 0, 2, S);
  for (let j = 1; j < 4; j++) g.fillRect(0, Math.round(j * S / 4) - 1, S, 2);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 8; i++) g.fillRect(Math.round(i * S / 8) + 1, 0, 3, S);
  // slight dust shading toward the edges
  const gr = g.createLinearGradient(0, 0, 0, S);
  gr.addColorStop(0, 'rgba(120,104,60,0.25)'); gr.addColorStop(0.12, 'rgba(120,104,60,0)');
  gr.addColorStop(0.88, 'rgba(120,104,60,0)'); gr.addColorStop(1, 'rgba(120,104,60,0.25)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 4 });
}

/* ============================================================ v7 — REEL 10-TECH DECAL / FX TEXTURES */
/* Wall crack decal (RGBA, transparent feathered border) — branching plaster fissures + chipped lips */
export function createCrackDecalTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(3131);
  g.clearRect(0, 0, S, S);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const branch = (x, y, ang, len, w, depth) => {
    let px = x, py = y;
    const steps = Math.max(3, Math.floor(len / 9));
    for (let i = 0; i < steps; i++) {
      const a = ang + (rng() - 0.5) * 0.85;
      const d = len / steps * (0.7 + rng() * 0.7);
      const nx = px + Math.cos(a) * d, ny = py + Math.sin(a) * d;
      /* soft pale chipped lip beside the fissure */
      g.strokeStyle = `rgba(226,214,180,${0.10 + rng() * 0.10})`;
      g.lineWidth = w * 2.6 + 1.5;
      g.beginPath(); g.moveTo(px + 1.4, py + 1.4); g.lineTo(nx + 1.4, ny + 1.4); g.stroke();
      /* dark fissure core */
      g.strokeStyle = `rgba(24,20,12,${0.52 + rng() * 0.34})`;
      g.lineWidth = Math.max(0.7, w * (1 - i / steps * 0.55));
      g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (depth < 2 && rng() < 0.24) branch(nx, ny, a + (rng() > 0.5 ? 1 : -1) * (0.5 + rng() * 0.6), len * (0.35 + rng() * 0.3), w * 0.72, depth + 1);
      px = nx; py = ny;
    }
  };
  for (let k = 0; k < 4; k++) branch(24 + rng() * 40, 24 + rng() * (S * 0.55), 0.35 + rng() * 0.9, 150 + rng() * 70, 2.6 + rng() * 1.6, 0);
  for (let k = 0; k < 3; k++) branch(S - 20 - rng() * 50, 40 + rng() * (S * 0.5), Math.PI - 0.35 - rng() * 0.9, 110 + rng() * 70, 2.0 + rng() * 1.4, 1);
  /* chipped flakes along the cracks */
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(238,228,198,${0.16 + rng() * 0.22})`;
    g.beginPath(); g.ellipse(rng() * S, rng() * S, 1 + rng() * 3.2, 0.8 + rng() * 2.0, rng() * 3, 0, TAU); g.fill();
  }
  /* feathered border so the decal never shows a square edge */
  const edge = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.52);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(0.72, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Peeled / flaking paint patch decal — ragged plaster patch exposed under lifted wallpaper paint */
export function createPeelPaintDecalTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(5151);
  g.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  /* irregular blob outline from summed harmonics */
  const blob = (k = 1, seedA = 0) => {
    const pts = [];
    const n = 54;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      const r = S * 0.275 * k * (1 + 0.13 * Math.sin(a * 3 + seedA) + 0.10 * Math.sin(a * 5 + seedA * 2.1) + 0.085 * Math.sin(a * 9 + seedA * 0.7) + 0.06 * Math.sin(a * 15 + seedA * 1.3) + (rng() - 0.5) * 0.05);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };
  const trace = (pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
  /* lifted paint edge: pale outline slightly larger */
  trace(blob(1.09, 1.7)); g.fillStyle = 'rgba(250,244,222,0.30)'; g.fill();
  trace(blob(1.05, 1.4)); g.fillStyle = 'rgba(64,54,36,0.14)'; g.fill();
  /* exposed plaster / backing paper core — pale, just a shade duller than the wallpaper paint */
  trace(blob(1.0, 1.1)); g.fillStyle = 'rgba(218,208,180,0.80)'; g.fill();
  /* plaster speckle + hairline cracks inside the patch */
  g.save(); trace(blob(0.98, 1.1)); g.clip();
  for (let i = 0; i < 420; i++) {
    const v = rng();
    g.fillStyle = v < 0.45 ? 'rgba(150,140,112,0.30)' : v < 0.8 ? 'rgba(236,226,198,0.34)' : 'rgba(102,92,70,0.32)';
    g.fillRect(cx + (rng() - 0.5) * S * 0.72, cy + (rng() - 0.5) * S * 0.72, 1 + rng() * 5, 1 + rng() * 4);
  }
  g.strokeStyle = 'rgba(70,60,40,0.42)'; g.lineWidth = 1.1;
  for (let k = 0; k < 5; k++) {
    let px = cx + (rng() - 0.5) * 80, py = cy + (rng() - 0.5) * 80, ang = rng() * TAU;
    g.beginPath(); g.moveTo(px, py);
    for (let s = 0; s < 7; s++) { ang += (rng() - 0.5) * 1.1; px += Math.cos(ang) * 12; py += Math.sin(ang) * 12; g.lineTo(px, py); }
    g.stroke();
  }
  g.restore();
  /* ragged rim shadow just inside the peeled edge */
  trace(blob(0.88, 0.4)); g.strokeStyle = 'rgba(50,42,26,0.10)'; g.lineWidth = 4; g.stroke();
  /* feather outer border */
  const edge = g.createRadialGradient(cx, cy, S * 0.30, cx, cy, S * 0.50);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(0.8, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Water / damp stain decal — tide-ring blotch with dark drips running downward */
export function createWaterStainDecalTexture() {
  const W = 192, H = 256, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(6262);
  g.clearRect(0, 0, W, H);
  /* main damp blotch near the top (source) */
  const gx = W * 0.5, gy = H * 0.24;
  const gr = g.createRadialGradient(gx, gy, 4, gx, gy, W * 0.44);
  gr.addColorStop(0, 'rgba(46,40,22,0.74)'); gr.addColorStop(0.55, 'rgba(52,46,28,0.40)'); gr.addColorStop(1, 'rgba(52,46,28,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(gx, gy, W * 0.42, H * 0.22, 0, 0, TAU); g.fill();
  /* mineral tide ring */
  g.strokeStyle = 'rgba(28,24,12,0.42)'; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(gx, gy, W * 0.34, H * 0.16, 0.08, 0.2, TAU - 0.4); g.stroke();
  g.strokeStyle = 'rgba(210,196,150,0.16)'; g.lineWidth = 1.6;
  g.beginPath(); g.ellipse(gx + 2, gy + 1, W * 0.31, H * 0.145, 0.05, 0.4, TAU - 0.2); g.stroke();
  /* drips running down the wall */
  for (let i = 0; i < 16; i++) {
    const x = W * (0.24 + rng() * 0.52), y0 = H * (0.30 + rng() * 0.14), len = H * (0.28 + rng() * 0.5), w = 2 + rng() * 7;
    const dg = g.createLinearGradient(0, y0, 0, y0 + len);
    const a = 0.14 + rng() * 0.30;
    dg.addColorStop(0, `rgba(40,34,18,${a})`); dg.addColorStop(0.7, `rgba(44,38,22,${a * 0.55})`); dg.addColorStop(1, 'rgba(44,38,22,0)');
    g.fillStyle = dg; g.fillRect(x, y0, w, len);
    /* droplet bead at the end of some drips */
    if (rng() < 0.4) { g.fillStyle = `rgba(40,34,18,${a * 0.9})`; g.beginPath(); g.ellipse(x + w / 2, y0 + len * 0.94, w * 0.7, w * 0.9, 0, 0, TAU); g.fill(); }
  }
  /* feathered edges */
  const fx = g.createLinearGradient(0, 0, W, 0);
  fx.addColorStop(0, 'rgba(0,0,0,1)'); fx.addColorStop(0.16, 'rgba(0,0,0,0)'); fx.addColorStop(0.84, 'rgba(0,0,0,0)'); fx.addColorStop(1, 'rgba(0,0,0,1)');
  const fy = g.createLinearGradient(0, 0, 0, H);
  fy.addColorStop(0, 'rgba(0,0,0,0)'); fy.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = fx; g.fillRect(0, 0, W, H);
  g.fillStyle = fy; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Floor paper debris — an old crumpled sheet with creases, faint print lines and torn corners (RGBA) */
export function createPaperDebrisTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(7171);
  g.clearRect(0, 0, S, S);
  /* torn quadrilateral sheet */
  g.save(); g.translate(S / 2, S / 2); g.rotate(-0.08);
  g.beginPath();
  g.moveTo(-46, -54); g.lineTo(40, -58); g.lineTo(52, 16); g.lineTo(34, 56); g.lineTo(-18, 52); g.lineTo(-52, 30); g.lineTo(-40, -6); g.closePath();
  const pg = g.createLinearGradient(-50, -50, 50, 50);
  pg.addColorStop(0, '#e7e0c9'); pg.addColorStop(0.55, '#d4cdb4'); pg.addColorStop(1, '#b9b298');
  g.fillStyle = pg; g.fill();
  g.save(); g.clip();
  /* faint printed text lines */
  g.fillStyle = 'rgba(74,68,54,0.30)';
  for (let i = 0; i < 11; i++) g.fillRect(-34 + rng() * 6, -44 + i * 8.4, 44 + rng() * 26, 1.5);
  /* crease shading */
  for (let i = 0; i < 5; i++) {
    const a = rng() * TAU;
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(60,54,40,0.24)'; g.lineWidth = 1.2 + rng() * 2;
    g.beginPath(); g.moveTo(-52 + rng() * 30, -52 + rng() * 104); g.lineTo(52 - rng() * 26, -52 + rng() * 104); g.stroke();
  }
  /* dirty grime smudges */
  for (let i = 0; i < 6; i++) {
    const x = -40 + rng() * 80, y = -44 + rng() * 88, r = 8 + rng() * 16;
    const gg = g.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, 'rgba(78,66,44,0.26)'); gg.addColorStop(1, 'rgba(78,66,44,0)');
    g.fillStyle = gg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();
  g.restore();
  /* heavier sheet edge shadow bottom-right */
  g.strokeStyle = 'rgba(30,24,14,0.35)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(S / 2 - 46, S / 2 - 8); g.lineTo(S / 2 - 40, S / 2 + 28); g.lineTo(S / 2 - 16, S / 2 + 52); g.stroke();
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Fallen acoustic ceiling tile shard — broken pale tile fragment with pinholes and dark fractured edge */
export function createTileShardTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(8181);
  g.clearRect(0, 0, S, S);
  g.save(); g.translate(S / 2, S / 2);
  g.beginPath(); g.moveTo(-48, -30); g.lineTo(-10, -46); g.lineTo(38, -38); g.lineTo(52, -2); g.lineTo(30, 30); g.lineTo(4, 44); g.lineTo(-34, 36); g.lineTo(-52, 8); g.closePath();
  g.fillStyle = '#cfc9b4'; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 420; i++) { g.fillStyle = rng() < 0.5 ? 'rgba(96,90,70,0.35)' : 'rgba(240,234,214,0.30)'; g.fillRect(-52 + rng() * 104, -48 + rng() * 96, 1.6, 1.6); }
  /* damp stain corner */
  const dg = g.createRadialGradient(-30, 24, 2, -30, 24, 44);
  dg.addColorStop(0, 'rgba(88,78,46,0.55)'); dg.addColorStop(1, 'rgba(88,78,46,0)');
  g.fillStyle = dg; g.fillRect(-60, -50, 120, 110);
  /* fracture lines */
  g.strokeStyle = 'rgba(40,34,22,0.55)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(-20, -46); g.lineTo(-6, -8); g.lineTo(18, 6); g.lineTo(52, -2); g.stroke();
  g.beginPath(); g.moveTo(-6, -8); g.lineTo(-14, 36); g.stroke();
  g.restore();
  /* rough broken edge highlight + dark bevel */
  g.lineWidth = 3.2; g.strokeStyle = 'rgba(60,54,38,0.65)'; g.stroke();
  g.restore();
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Soft dust / dirt accumulation patch for floors (dark feathered blotch) */
export function createDustDecalTexture() {
  const S = 192, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(9292);
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * S * 0.34;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r, rr = 14 + rng() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, `rgba(40,34,22,${0.07 + rng() * 0.09})`); gr.addColorStop(1, 'rgba(40,34,22,0)');
    g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  const edge = g.createRadialGradient(S / 2, S / 2, S * 0.22, S / 2, S / 2, S * 0.5);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Cold light spilling out of a doorway when a side door swings open (behind the door panel) */
export function createDoorwayGlowTexture() {
  const W = 128, H = 192, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(2025);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#c8edf6'); bg.addColorStop(0.35, '#9ad8ea'); bg.addColorStop(0.72, '#63b6cc'); bg.addColorStop(1, '#347f96');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  /* drifting interior haze blooms */
  for (let i = 0; i < 22; i++) {
    const x = rng() * W, y = rng() * H, r = 14 + rng() * 44;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${0.10 + rng() * 0.16})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  /* brighter ceiling light bar inside the room */
  const bar = g.createLinearGradient(0, 6, 0, 44);
  bar.addColorStop(0, 'rgba(235,252,255,0.85)'); bar.addColorStop(1, 'rgba(235,252,255,0)');
  g.fillStyle = bar; g.fillRect(W * 0.24, 8, W * 0.52, 36);
  /* darker floor line at the bottom */
  const fl = g.createLinearGradient(0, H - 40, 0, H);
  fl.addColorStop(0, 'rgba(20,40,46,0)'); fl.addColorStop(1, 'rgba(20,40,46,0.55)');
  g.fillStyle = fl; g.fillRect(0, H - 40, W, 40);
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Small room-number plate above a side door ("3-2" etc. — reel homage) */
export function createRoomPlateTexture(label = '3-2') {
  const W = 192, H = 96, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#d8d2bd'; g.fillRect(0, 0, W, H);
  /* brushed enamel shading + grime */
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, 'rgba(255,250,235,0.30)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(60,50,30,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#3a4a6a'; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12);
  g.fillStyle = '#1c2740';
  g.font = 'bold 58px "Liberation Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, W / 2, H / 2 + 4);
  /* small header tick like the school plates */
  g.fillStyle = '#3c5a9a'; g.fillRect(16, 14, 46, 7);
  const rng = mulberry32(label.length * 77 + label.charCodeAt(0));
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(70,60,40,0.18)'; g.beginPath(); g.ellipse(rng() * W, rng() * H, 2 + rng() * 8, 1 + rng() * 4, rng(), 0, TAU); g.fill(); }
  return toTex(c, { repeat: false, aniso: 4 });
}

/* Soft drifting mist puff (RGBA white on transparent) for low-lying ground / doorway fog layers */
export function createMistTexture() {
  const S = 192, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(4040);
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 30; i++) {
    const x = S * (0.2 + rng() * 0.6), y = S * (0.34 + rng() * 0.34), r = 22 + rng() * 52;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${0.05 + rng() * 0.07})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const edge = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.5);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 2 });
}
