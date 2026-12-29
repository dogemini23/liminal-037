/* textures.js — 100% procedural HTML5 Canvas textures (no external assets, no CDN) */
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

function toTex(c, { repeat = true, aniso = 8, nearest = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  if (nearest) { t.magFilter = THREE.NearestFilter; }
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

/* ============================================================ ZONE 0 · Lobby */
/* 512×512 maps to 2.8m wide × 3.0m tall wall (v spans floor→ceiling) */
export function createWallpaperTexture() {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(101);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#d2bd66'); grd.addColorStop(0.55, '#c9b45e'); grd.addColorStop(1, '#bfa955');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);

  // vertical wallpaper stripes (16 per tile, seamless)
  for (let i = 0; i < 16; i++) {
    const x = i * 32;
    g.fillStyle = i % 2 ? 'rgba(255,246,180,0.17)' : 'rgba(104,84,26,0.10)';
    g.fillRect(x, 0, 32, H);
    g.fillStyle = 'rgba(255,240,160,0.20)'; g.fillRect(x + 15, 0, 2, H);
    g.fillStyle = 'rgba(90,72,22,0.12)'; g.fillRect(x, 0, 1, H);
  }
  // faint damask diamonds
  for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) {
    const px = xx * 64 + (yy % 2 ? 32 : 0) + 16, py = yy * 64 + 32;
    g.save(); g.translate(px, py); g.rotate(Math.PI / 4);
    g.strokeStyle = 'rgba(102,82,30,0.26)'; g.lineWidth = 2; g.strokeRect(-6, -6, 12, 12);
    g.strokeStyle = 'rgba(255,244,170,0.22)'; g.lineWidth = 1.2; g.strokeRect(-10, -10, 20, 20);
    g.restore();
  }
  // horizontal seam
  g.fillStyle = 'rgba(80,64,20,0.16)'; g.fillRect(0, 252, W, 2);
  g.fillStyle = 'rgba(255,244,170,0.10)'; g.fillRect(0, 254, W, 1);

  // damp streaks from below
  for (let i = 0; i < 16; i++) {
    const x = 12 + rng() * (W - 80), w = 12 + rng() * 46, top = 150 + rng() * 220;
    const dg = g.createLinearGradient(0, top, 0, H);
    dg.addColorStop(0, 'rgba(72,60,22,0)'); dg.addColorStop(1, `rgba(72,60,22,${0.12 + rng() * 0.20})`);
    g.fillStyle = dg; g.fillRect(x, top, w, H - top);
  }
  // mold spots near the skirting
  for (let i = 0; i < 26; i++) {
    const x = 6 + rng() * (W - 12), y = 440 + rng() * 44, r = 3 + rng() * 10;
    wrapBlob(g, W, H, x, y, r, 'rgba(58,48,18,0.55)', 'rgba(58,48,18,0)');
  }
  // paper grain
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,246,190,0.05)' : 'rgba(70,56,18,0.06)';
    g.fillRect(rng() * W, rng() * H, 1 + rng() * 2, 1 + rng() * 2);
  }
  // skirting board (bottom)
  g.fillStyle = '#8a7943'; g.fillRect(0, H - 28, W, 28);
  g.fillStyle = 'rgba(40,32,10,0.45)'; g.fillRect(0, H - 30, W, 3);
  g.fillStyle = 'rgba(255,240,170,0.20)'; g.fillRect(0, H - 27, W, 2);
  g.fillStyle = 'rgba(40,32,10,0.28)'; g.fillRect(0, H - 8, W, 8);
  // cornice
  g.fillStyle = 'rgba(70,58,22,0.35)'; g.fillRect(0, 0, W, 10);
  g.fillStyle = 'rgba(255,244,176,0.16)'; g.fillRect(0, 10, W, 3);

  return toTex(c, { aniso: 16 });
}

export function createCarpetTexture() {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(202);
  g.fillStyle = '#93834a'; g.fillRect(0, 0, W, H);
  // mottled patches
  for (let i = 0; i < 26; i++) {
    const light = rng() > 0.5;
    wrapBlob(g, W, H, rng() * W, rng() * H, 50 + rng() * 120,
      light ? 'rgba(190,176,110,0.20)' : 'rgba(48,42,16,0.26)', 'rgba(0,0,0,0)');
  }
  // dark wet patches
  for (let i = 0; i < 7; i++) {
    wrapBlob(g, W, H, rng() * W, rng() * H, 40 + rng() * 90, 'rgba(34,30,10,0.42)', 'rgba(34,30,10,0)');
  }
  // vacuum bands
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,240,170,0.045)' : 'rgba(50,40,15,0.05)';
    g.fillRect(i * 32, 0, 32, H);
  }
  // fibres
  for (let i = 0; i < 9000; i++) {
    const x = rng() * W, y = rng() * H, len = 3 + rng() * 7, a = (rng() - 0.5) * 1.2;
    const light = rng() > 0.45;
    g.strokeStyle = light ? `rgba(222,206,140,${0.06 + rng() * 0.14})` : `rgba(52,44,16,${0.08 + rng() * 0.16})`;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); g.stroke();
  }
  // fine noise
  for (let i = 0; i < 3500; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(230,214,150,0.05)' : 'rgba(40,34,12,0.06)';
    g.fillRect(rng() * W, rng() * H, 2, 1);
  }
  return toTex(c, { aniso: 16 });
}

export function createCeilingTexture() {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(303);
  // 2×2 acoustic tiles (each 1.2m → texture covers 2.4m)
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const x0 = tx * 256, y0 = ty * 256;
    const v = 200 + Math.floor(rng() * 14);
    g.fillStyle = `rgb(${v + 3},${v - 2},${v - 34})`;
    g.fillRect(x0 + 4, y0 + 4, 248, 248);
    // speckled fissures
    for (let i = 0; i < 900; i++) {
      const px = x0 + 8 + rng() * 240, py = y0 + 8 + rng() * 240;
      g.fillStyle = rng() > 0.4 ? 'rgba(92,86,58,0.30)' : 'rgba(244,240,214,0.22)';
      g.fillRect(px, py, 1 + rng() * 2.5, 1 + rng() * 1.5);
    }
    // pinholes
    for (let yy = 20; yy < 240; yy += 16) for (let xx = 20; xx < 240; xx += 16) {
      g.fillStyle = 'rgba(80,74,48,0.25)';
      g.fillRect(x0 + xx + (rng() - 0.5) * 2, y0 + yy + (rng() - 0.5) * 2, 2, 2);
    }
    // yellowed stain
    if (rng() > 0.3) wrapBlob(g, W, H, x0 + rng() * 256, y0 + rng() * 256, 40 + rng() * 50, 'rgba(150,128,60,0.22)', 'rgba(150,128,60,0)');
    // bevel
    g.fillStyle = 'rgba(255,250,220,0.25)'; g.fillRect(x0 + 4, y0 + 4, 248, 3); g.fillRect(x0 + 4, y0 + 4, 3, 248);
    g.fillStyle = 'rgba(60,54,30,0.25)'; g.fillRect(x0 + 4, y0 + 249, 248, 3); g.fillRect(x0 + 249, y0 + 4, 3, 248);
  }
  // grid rails
  g.fillStyle = '#8b8463';
  g.fillRect(0, 0, W, 6); g.fillRect(0, 0, 6, H);
  g.fillRect(250, 0, 6, H); g.fillRect(0, 250, W, 6);
  g.fillRect(0, 508, W, 4); g.fillRect(506, 0, 4, H);
  g.fillStyle = 'rgba(255,250,220,0.28)'; g.fillRect(0, 6, W, 2); g.fillRect(6, 0, 2, H);
  g.fillRect(250, 6, 2, H); g.fillRect(6, 250, W - 6, 2);
  // rust spots on the rails
  for (let i = 0; i < 40; i++) {
    wrapBlob(g, W, H, rng() * W, rng() * H, 3 + rng() * 7, 'rgba(110,80,30,0.5)', 'rgba(110,80,30,0)');
  }
  return toTex(c, { aniso: 16 });
}

/* ============================================================ ZONE 1 · Poolrooms mosaic */
function drawMosaic(g, size, n, palette, groutColor, seed, opts = {}) {
  const rng = mulberry32(seed);
  g.fillStyle = groutColor; g.fillRect(0, 0, size, size);
  const total = palette.reduce((a, p) => a + p[1], 0);
  const t = size / n, gap = opts.gap ?? 2.2;
  const accents = opts.accents || [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let col;
    if (accents.length && rng() < (opts.accentChance ?? 0.02)) {
      col = accents[Math.floor(rng() * accents.length)];
    } else {
      let r = rng() * total; col = palette[0][0];
      for (const p of palette) { r -= p[1]; if (r <= 0) { col = p[0]; break; } }
    }
    const px = x * t + gap * 0.5 + (opts.jitter ? (rng() - 0.5) * opts.jitter : 0);
    const py = y * t + gap * 0.5 + (opts.jitter ? (rng() - 0.5) * opts.jitter : 0);
    const w = t - gap, h = t - gap;
    // tile body with top-lit gradient
    const lg = g.createLinearGradient(0, py, 0, py + h);
    lg.addColorStop(0, col); lg.addColorStop(1, col);
    g.fillStyle = lg; g.fillRect(px, py, w, h);
    // shading
    g.fillStyle = `rgba(255,255,255,${0.05 + rng() * 0.12})`; g.fillRect(px, py, w, h * 0.42);
    g.fillStyle = `rgba(10,60,70,${0.04 + rng() * 0.10})`; g.fillRect(px, py + h * 0.62, w, h * 0.38);
    // glaze glint
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.fillRect(px + w * 0.10, py + h * 0.12, w * 0.30, Math.max(1, h * 0.07));
    // edge shadow
    g.strokeStyle = 'rgba(20,70,80,0.18)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
  }
  if (opts.dirt) {
    for (let i = 0; i < opts.dirt; i++) {
      wrapBlob(g, size, size, rng() * size, rng() * size, 30 + rng() * 70, 'rgba(60,90,90,0.14)', 'rgba(60,90,90,0)');
    }
  }
}

const WALL_PALETTE = [
  ['#9fe3d6', 20], ['#86d6dd', 20], ['#96d6f0', 16], ['#f2fbf8', 18],
  ['#b4ecdc', 12], ['#55b9bf', 7], ['#f3ecd8', 4], ['#6bcbd1', 3],
];
const FLOOR_PALETTE = [
  ['#e8f6f3', 24], ['#b3e4e1', 24], ['#c5ece4', 18], ['#a6def0', 16], ['#8fd0dd', 12], ['#6fbfcc', 6],
];
const CEIL_PALETTE = [
  ['#f6f3e8', 36], ['#ece9db', 28], ['#dfe8e2', 18], ['#d2e4e4', 10], ['#f6ecd2', 8],
];
const COL_PALETTE = [
  ['#fbfbf4', 30], ['#eef6f2', 30], ['#d6ebe8', 22], ['#bfe0e4', 12], ['#a9d5da', 6],
];

export function createPoolWallTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  drawMosaic(g, 512, 16, WALL_PALETTE, '#e8f3ef', 411, {
    accents: ['#f6bccb', '#ffe4a3', '#ffffff'], accentChance: 0.022, dirt: 8,
  });
  return toTex(c, { aniso: 16 });
}
export function createPoolFloorTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  drawMosaic(g, 512, 20, FLOOR_PALETTE, '#d7e8e4', 422, { gap: 2.0 });
  // soft depth tint so the pool floor reads cooler
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, 'rgba(60,150,165,0.06)'); gr.addColorStop(1, 'rgba(30,110,130,0.16)');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  return toTex(c, { aniso: 16 });
}
export function createPoolCeilingTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  drawMosaic(g, 512, 12, CEIL_PALETTE, '#e3ede7', 433, { gap: 2.4, dirt: 6 });
  return toTex(c, { aniso: 8 });
}
export function createPoolColumnTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  drawMosaic(g, 512, 10, COL_PALETTE, '#dcebe8', 444, { gap: 2.4, accents: ['#b3e2e2', '#f6d3dc'], accentChance: 0.03 });
  return toTex(c, { aniso: 8 });
}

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
    d[i] = 255 * cc * 0.70; d[i + 1] = 255 * cc; d[i + 2] = 255 * cc * 0.92; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTex(c, { aniso: 8 });
}

/* ============================================================ ZONE 2 · Dream field */
export function createGrassTexture() {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(505);
  g.fillStyle = '#85c083'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    const light = rng() > 0.45;
    wrapBlob(g, W, H, rng() * W, rng() * H, 50 + rng() * 130,
      light ? 'rgba(190,230,158,0.34)' : 'rgba(54,126,92,0.26)', 'rgba(0,0,0,0)');
  }
  // soft pastel flower washes
  for (let i = 0; i < 8; i++) {
    wrapBlob(g, W, H, rng() * W, rng() * H, 40 + rng() * 70, 'rgba(250,220,236,0.16)', 'rgba(250,220,236,0)');
  }
  // blades
  for (let i = 0; i < 7000; i++) {
    const x = rng() * W, y = rng() * H, len = 5 + rng() * 10, a = (rng() - 0.5) * 0.9;
    const cols = ['rgba(110,170,110,0.35)', 'rgba(170,216,150,0.35)', 'rgba(196,232,176,0.30)', 'rgba(84,146,100,0.30)'];
    g.strokeStyle = cols[Math.floor(rng() * cols.length)];
    g.lineWidth = 1 + rng() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(a) * len * 0.5, y - len * 0.5, x + Math.sin(a) * len, y - len); g.stroke();
  }
  // tiny flowers
  const petals = ['#fff8dc', '#ffd6e6', '#ffeaa6', '#d9e6ff'];
  for (let i = 0; i < 140; i++) {
    const x = rng() * W, y = rng() * H, r = 1.4 + rng() * 2.2;
    g.fillStyle = petals[Math.floor(rng() * petals.length)];
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, 0, TAU); g.fill(); }
    g.fillStyle = '#f5c95e'; g.beginPath(); g.arc(x, y, r * 0.55, 0, TAU); g.fill();
  }
  return toTex(c, { aniso: 16 });
}

export function createCloudTexture() {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(606);
  for (let i = 0; i < 30; i++) {
    const x = 34 + rng() * (W - 68), y = 42 + rng() * (H - 72), r = 18 + rng() * 36;
    const gr = g.createRadialGradient(x, y - 6, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,252,255,0.98)');
    gr.addColorStop(0.58, 'rgba(250,244,255,0.72)');
    gr.addColorStop(1, 'rgba(240,236,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // lavender underside
  for (let i = 0; i < 8; i++) {
    const x = 60 + rng() * (W - 120), y = 86 + rng() * 18, r = 20 + rng() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(196,186,240,0.34)'); gr.addColorStop(1, 'rgba(196,186,240,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // soft elliptical mask so the sprite never shows a rectangular edge
  g.globalCompositeOperation = 'destination-in';
  g.save(); g.translate(W / 2, H / 2); g.scale(1, H / W);
  const mg = g.createRadialGradient(0, 0, W * 0.18, 0, 0, W * 0.5);
  mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(0.62, 'rgba(0,0,0,0.85)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mg; g.beginPath(); g.arc(0, 0, W * 0.5, 0, TAU); g.fill();
  g.restore();
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createIrisTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(707), cx = S / 2, cy = S / 2, R = S * 0.44;
  // sclera
  const sg = g.createRadialGradient(cx, cy, R, cx, cy, S * 0.7);
  sg.addColorStop(0, '#f6f8ff'); sg.addColorStop(1, '#d8dcf5');
  g.fillStyle = sg; g.fillRect(0, 0, S, S);
  // iris
  const ig = g.createRadialGradient(cx, cy, R * 0.36, cx, cy, R);
  ig.addColorStop(0, '#12132a'); ig.addColorStop(0.36, '#12132a');
  ig.addColorStop(0.40, '#a9c9ff'); ig.addColorStop(0.62, '#7d93ee');
  ig.addColorStop(0.86, '#5560c4'); ig.addColorStop(1, '#333c8f');
  g.fillStyle = ig; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  // iris fibres
  for (let i = 0; i < 90; i++) {
    const a = rng() * TAU, r0 = R * (0.42 + rng() * 0.1), r1 = R * (0.82 + rng() * 0.14);
    g.strokeStyle = `rgba(220,240,255,${0.10 + rng() * 0.22})`; g.lineWidth = 1 + rng() * 1.5;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a + (rng() - 0.5) * 0.12) * r1, cy + Math.sin(a + (rng() - 0.5) * 0.12) * r1); g.stroke();
  }
  // limbal ring
  g.strokeStyle = 'rgba(40,44,110,0.85)'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R - 3, 0, TAU); g.stroke();
  // pastel rim glow
  g.strokeStyle = 'rgba(220,205,255,0.55)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R + 5, 0, TAU); g.stroke();
  // highlights
  g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(cx - 34, cy - 40, 20, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(cx + 30, cy + 36, 9, 0, TAU); g.fill();
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createClockTexture() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#b7a3dd'; g.beginPath(); g.arc(cx, cy, 250, 0, TAU); g.fill();
  const fg = g.createRadialGradient(cx - 40, cy - 50, 20, cx, cy, 232);
  fg.addColorStop(0, '#fffaf0'); fg.addColorStop(0.7, '#f3ebe0'); fg.addColorStop(1, '#e4d9f0');
  g.fillStyle = fg; g.beginPath(); g.arc(cx, cy, 230, 0, TAU); g.fill();
  g.strokeStyle = '#d4c2ec'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 186, 0, TAU); g.stroke();
  // ticks
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60 - Math.PI / 2, major = i % 5 === 0;
    const r0 = major ? 186 : 190, r1 = major ? 222 : 206;
    g.strokeStyle = '#6d6199'; g.lineWidth = major ? 9 : 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  g.fillStyle = '#6d6199'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 64px Georgia, "Times New Roman", serif';
  const nums = [['12', 0], ['3', 90], ['6', 180], ['9', 270]];
  for (const [txt, deg] of nums) {
    const a = deg * Math.PI / 180 - Math.PI / 2;
    g.fillText(txt, cx + Math.cos(a) * 150, cy + Math.sin(a) * 150);
  }
  g.font = '600 20px "Courier New", monospace'; g.fillStyle = '#a08fc9';
  g.fillText('D R E A M T I M E', cx, cy + 86);
  g.fillStyle = '#6d6199'; g.beginPath(); g.arc(cx, cy, 14, 0, TAU); g.fill();
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createCheckerTexture() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const n = 8, t = S / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = (x + y) % 2 ? '#6a5d9f' : '#f8f1e4';
    g.fillRect(x * t, y * t, t, t);
  }
  const rng = mulberry32(808);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,50,90,0.05)';
    g.fillRect(rng() * S, rng() * S, 2, 2);
  }
  return toTex(c, { aniso: 8 });
}

/* ============================================================ Props / FX */
export function createDoorTexture() {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(909);
  g.fillStyle = '#b7ae97'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e9e3d0'; g.fillRect(16, 14, W - 32, H - 14);
  // grain
  for (let i = 0; i < 200; i++) {
    g.strokeStyle = `rgba(120,110,86,${0.04 + rng() * 0.06})`; g.lineWidth = 1;
    const x = 20 + rng() * (W - 40);
    g.beginPath(); g.moveTo(x, 20); g.lineTo(x + (rng() - 0.5) * 8, H - 8); g.stroke();
  }
  // 4 inset panels
  const panels = [[38, 44, 78, 176], [142, 44, 78, 176], [38, 250, 78, 220], [142, 250, 78, 220]];
  for (const [x, y, w, h] of panels) {
    g.fillStyle = '#ded7c3'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(70,62,44,0.38)'; g.fillRect(x, y, w, 4); g.fillRect(x, y, 4, h);
    g.fillStyle = 'rgba(255,252,238,0.65)'; g.fillRect(x, y + h - 4, w, 4); g.fillRect(x + w - 4, y, 4, h);
    g.strokeStyle = 'rgba(80,70,50,0.28)'; g.lineWidth = 2; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
  }
  // handle
  g.fillStyle = '#a4884a'; g.beginPath(); g.arc(212, 286, 11, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,246,200,0.7)'; g.beginPath(); g.arc(208, 282, 4, 0, TAU); g.fill();
  g.fillStyle = '#7c6636'; g.fillRect(206, 288, 12, 22);
  // grime at bottom
  const gr = g.createLinearGradient(0, 380, 0, H);
  gr.addColorStop(0, 'rgba(60,50,30,0)'); gr.addColorStop(1, 'rgba(60,50,30,0.35)');
  g.fillStyle = gr; g.fillRect(16, 380, W - 32, H - 380);
  // edge shadows
  g.fillStyle = 'rgba(40,32,20,0.30)'; g.fillRect(16, 14, 4, H - 14);
  g.fillStyle = 'rgba(255,252,240,0.40)'; g.fillRect(W - 22, 14, 4, H - 14);
  return toTex(c, { repeat: false, aniso: 8 });
}

export function createExitSignTexture() {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#05200e'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#7dffa8'; g.lineWidth = 5; g.strokeRect(6, 6, W - 12, H - 12);
  g.shadowColor = '#63ff9c'; g.shadowBlur = 18;
  g.fillStyle = '#eafff2'; g.font = 'bold 66px "Liberation Sans", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('EXIT', 106, 68);
  // arrow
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
    // rolling bright bar
    const y = (Math.random() * H) | 0;
    g.fillStyle = 'rgba(240,255,245,0.28)'; g.fillRect(0, y, W, 5 + Math.random() * 5);
    // scanlines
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
  // label
  g.fillStyle = '#f1ead7'; g.fillRect(30, 16, W - 60, 76);
  g.strokeStyle = 'rgba(90,80,60,0.4)'; g.lineWidth = 1; g.strokeRect(30, 16, W - 60, 76);
  g.fillStyle = '#c9564c'; g.fillRect(30, 16, W - 60, 18);
  g.fillStyle = '#fff5ea'; g.font = 'bold 12px "Courier New", monospace'; g.textBaseline = 'middle';
  g.fillText('MEMORY  //  DREAM ARCHIVE', 38, 26);
  g.fillStyle = '#3b3529'; g.font = 'bold 22px "Courier New", monospace';
  g.fillText('TAPE  037', 42, 54);
  g.fillStyle = 'rgba(75,66,48,0.7)'; g.font = '11px "Courier New", monospace';
  g.fillText('do not wake up  ·  play me', 42, 76);
  // reels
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
  vg.addColorStop(0, 'rgba(255,246,220,0.95)');
  vg.addColorStop(0.35, 'rgba(255,244,214,0.58)');
  vg.addColorStop(0.75, 'rgba(255,240,205,0.20)');
  vg.addColorStop(1, 'rgba(255,238,200,0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  // vertical streaks
  const rng = mulberry32(111);
  for (let i = 0; i < 16; i++) {
    const x = 14 + rng() * (W - 28), w = 2 + rng() * 6;
    const sg = g.createLinearGradient(0, 0, 0, H);
    sg.addColorStop(0, 'rgba(255,255,250,0.18)'); sg.addColorStop(1, 'rgba(255,255,250,0)');
    g.fillStyle = sg; g.fillRect(x, 0, w, H);
  }
  // horizontal soft mask
  g.globalCompositeOperation = 'destination-in';
  const hg = g.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.18, 'rgba(0,0,0,1)');
  hg.addColorStop(0.82, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createSunPatchTexture() {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  const r = 18, x = 14, y = 20, w = W - 28, h = H - 40;
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); g.fill();
  g.globalCompositeOperation = 'destination-in';
  const hg = g.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.16, 'rgba(0,0,0,1)'); hg.addColorStop(0.84, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hg; g.fillRect(0, 0, W, H);
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.14, 'rgba(0,0,0,1)'); vg.addColorStop(0.86, 'rgba(0,0,0,1)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createGlowTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.22, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 2 });
}

export function createSilhouetteTexture() {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#03040a'; g.strokeStyle = '#03040a';
  g.shadowColor = 'rgba(3,4,10,0.95)'; g.shadowBlur = 16;
  // smoky aura
  const ag = g.createRadialGradient(128, 250, 20, 128, 250, 190);
  ag.addColorStop(0, 'rgba(6,8,16,0.55)'); ag.addColorStop(1, 'rgba(6,8,16,0)');
  g.fillStyle = ag; g.fillRect(0, 40, W, 470);
  g.fillStyle = '#03040a';
  // head
  g.beginPath(); g.ellipse(128, 68, 24, 31, 0, 0, TAU); g.fill();
  // torso + legs
  g.beginPath();
  g.moveTo(105, 100); g.quadraticCurveTo(128, 90, 151, 100);
  g.quadraticCurveTo(168, 114, 162, 164);
  g.quadraticCurveTo(158, 232, 146, 296);
  g.lineTo(142, 506); g.lineTo(126, 506); g.lineTo(128, 336);
  g.lineTo(118, 506); g.lineTo(102, 506); g.lineTo(96, 296);
  g.quadraticCurveTo(84, 232, 92, 164);
  g.quadraticCurveTo(88, 114, 105, 100); g.closePath(); g.fill();
  // long arms
  g.lineWidth = 19; g.lineCap = 'round';
  g.beginPath(); g.moveTo(97, 122); g.quadraticCurveTo(72, 220, 68, 372); g.stroke();
  g.beginPath(); g.moveTo(159, 122); g.quadraticCurveTo(186, 220, 188, 376); g.stroke();
  // fade the bottom into the floor
  g.globalCompositeOperation = 'destination-out';
  const fg = g.createLinearGradient(0, 440, 0, 512);
  fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,0.85)');
  g.fillStyle = fg; g.fillRect(0, 440, W, 72);
  g.globalCompositeOperation = 'source-over';
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createWindowTexture() {
  const W = 256, H = 384, c = canvas(W, H), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f4feff'); bg.addColorStop(0.55, '#d6f4f4'); bg.addColorStop(1, '#aee6e8');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // soft sun bloom
  const sun = g.createRadialGradient(190, 70, 0, 190, 70, 120);
  sun.addColorStop(0, 'rgba(255,252,230,0.95)'); sun.addColorStop(0.4, 'rgba(255,248,220,0.5)'); sun.addColorStop(1, 'rgba(255,248,220,0)');
  g.fillStyle = sun; g.fillRect(0, 0, W, H);
  // mullions
  g.fillStyle = '#f2fbfa';
  g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12); g.fillRect(0, 0, 12, H); g.fillRect(W - 12, 0, 12, H);
  g.fillRect(82, 0, 8, H); g.fillRect(166, 0, 8, H);
  g.fillRect(0, 92, W, 8); g.fillRect(0, 188, W, 8); g.fillRect(0, 284, W, 8);
  g.fillStyle = 'rgba(70,120,120,0.20)';
  g.fillRect(12, 12, 3, H - 24); g.fillRect(85, 0, 2, H); g.fillRect(169, 0, 2, H);
  g.fillRect(0, 95, W, 2); g.fillRect(0, 191, W, 2); g.fillRect(0, 287, W, 2);
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createSkyHoleTexture() {
  const S = 128, c = canvas(S, S), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, '#fffdf2'); bg.addColorStop(0.5, '#f0fbff'); bg.addColorStop(1, '#c9f0f6');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  const sun = g.createRadialGradient(44, 36, 0, 44, 36, 70);
  sun.addColorStop(0, 'rgba(255,255,245,1)'); sun.addColorStop(1, 'rgba(255,255,245,0)');
  g.fillStyle = sun; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false, aniso: 4 });
}

export function createSkyGradientTexture() {
  const W = 64, H = 1024, c = canvas(W, H), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, '#5f95ee');
  bg.addColorStop(0.22, '#7db7f3');
  bg.addColorStop(0.42, '#9bd4f4');
  bg.addColorStop(0.58, '#b8dcf2');
  bg.addColorStop(0.72, '#cbbcf2');
  bg.addColorStop(0.84, '#e6b6ee');
  bg.addColorStop(0.93, '#f9c4de');
  bg.addColorStop(1.0, '#ffd6cf');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // dither to hide 8-bit banding across the huge dome
  const rng = mulberry32(31337);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,20,0.018)';
    g.fillRect(rng() * W, rng() * H, 2, 1);
  }
  return toTex(c, { repeat: false, aniso: 2 });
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
