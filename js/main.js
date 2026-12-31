/* main.js — DOM / HUD / input wiring for LIMINAL : 037 */
import { DreamEngine } from './engine.js';
import { DreamAudio } from './audio.js';
import { loadPhotoTextures } from './textures.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const params = new URLSearchParams(location.search);
const touch = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760 || params.get('touch') === '1';
if (touch) document.body.classList.add('touch');

/* film grain, scanlines, vignette, chroma & VHS tracking are now rendered in the WebGL post shader (js/post.js) */

const els = {
  loading: $('loading'), fade: $('fade'), prompt: $('prompt'), toast: $('toast'),
  zoneKicker: $('zoneKicker'), zoneName: $('zoneName'), zoneSub: $('zoneSub'),
  fragPips: $('fragPips'), fragCount: $('fragCount'), objective: $('objective'), hintArrow: $('hintArrow'),
  timecode: $('timecode'), batteryBars: $('batteryBars'), batteryPct: $('batteryPct'), flashState: $('flashState'),
  sanBar: $('sanBar'), sanBarWrap: $('sanBarWrap'), sanPct: $('sanPct'),
  zoneBanner: $('zoneBanner'), zbKicker: $('zbKicker'), zbTitle: $('zbTitle'), zbSub: $('zbSub'),
  endStats: $('endStats'), btnLight: $('btnLight'), btnRun: $('btnRun'), btnInteract: $('btnInteract'),
  joyBase: $('joyBase'), joyKnob: $('joyKnob'), canvas: $('scene'),
  btnStart: $('btnStart'), btnPool: $('btnPool'), btnField: $('btnField'), btnAgain: $('btnAgain'), btnTitle: $('btnTitle'),
};
const pipEls = Array.from(els.fragPips.children);

let engine = null, audio = null;
let pendingBanner = null, bannerTimer = null, toastTimer = null;
let lastPrompt = '';

function pad2(n) { return String(n).padStart(2, '0'); }
function timecode(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60), f = Math.floor((sec % 1) * 25);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}:${pad2(f)}`;
}
function fmtDuration(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${pad2(m)}:${pad2(s)}`;
}

function showBanner(idx) {
  if (!engine) return;
  const z = engine.zones[idx];
  els.zbTitle.textContent = z.kicker;
  els.zbSub.textContent = `${z.name} · ${z.sub}`;
  els.zoneBanner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => els.zoneBanner.classList.remove('show'), 3400);
  pendingBanner = null;
}
function hideBanner() { els.zoneBanner.classList.remove('show'); clearTimeout(bannerTimer); }

function showToast(msg, type = '') {
  els.toast.textContent = msg;
  els.toast.className = `show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.className = ''; }, 2500);
}

function toggleMute() {
  const m = !engine.state.muted;
  engine.state.muted = m;
  audio.setMuted(m);
  showToast(m ? '사운드 꺼짐 (M)' : '사운드 켜짐 (M)', '');
}

/* ================================================================ callbacks */
const callbacks = {
  onReady() {
    els.loading.classList.add('hide');
    setTimeout(() => { els.loading.style.display = 'none'; }, 700);
  },
  onMode(mode) {
    document.body.dataset.mode = mode;
    if (mode === 'title') { hideBanner(); els.prompt.classList.add('hidden'); }
    if (mode === 'play') {
      if (pendingBanner != null) showBanner(pendingBanner);
      // release any held keys / joystick between modes
      if (document.pointerLockElement === els.canvas) { /* keep lock across transitions */ }
    }
    if (mode === 'ended') {
      els.fade.style.opacity = 0;
      if (document.pointerLockElement === els.canvas && document.exitPointerLock) document.exitPointerLock();
    }
  },
  onZoneChange(idx) {
    document.body.dataset.zone = String(idx);
    pendingBanner = idx;
    if (engine && engine.state.mode === 'play') showBanner(idx);
  },
  onFade(alpha, color) {
    if (color) els.fade.style.backgroundColor = color;
    els.fade.style.opacity = String(alpha);
  },
  onPrompt(text) {
    if (text === lastPrompt) return;
    lastPrompt = text;
    if (text) { els.prompt.textContent = text; els.prompt.classList.remove('hidden'); }
    else els.prompt.classList.add('hidden');
  },
  onToast(msg, type) { showToast(msg, type); },
  onReset(active) {
    if (!active) { /* mode change handles hide */ }
  },
  onEnding(stats) {
    els.endStats.innerHTML = `
      <div><b>${fmtDuration(stats.time)}</b><span>꿈 속 체류 시간</span></div>
      <div><b>${stats.total}/12</b><span>기억의 조각</span></div>
      <div><b>${stats.sanity}</b><span>남은 안정도</span></div>
      <div><b>${stats.resets}</b><span>다시 꿈속으로</span></div>`;
  },
  onHud(hud) {
    els.timecode.textContent = timecode(hud.elapsed);
    els.zoneKicker.textContent = hud.kicker;
    els.zoneName.textContent = hud.name;
    els.zoneSub.textContent = hud.sub;
    for (let i = 0; i < pipEls.length; i++) pipEls[i].classList.toggle('on', i < hud.collected);
    els.fragCount.textContent = `${hud.collected}/4`;

    // objective + guide arrow
    let txt;
    if (hud.nearestDist != null) txt = `가까운 기억의 조각 · ${Math.max(0, Math.round(hud.nearestDist))}m`;
    else if (hud.targetDist != null) txt = hud.zoneIdx === 2 ? `하얀 문까지 · ${Math.max(0, Math.round(hud.targetDist))}m` : `비상구 문까지 · ${Math.max(0, Math.round(hud.targetDist))}m`;
    else txt = hud.zoneIdx === 2 ? '하얀 문으로 가라' : '비상구 문으로 가라';
    if (els.objective.textContent !== txt) els.objective.textContent = txt;
    if (hud.targetAngle != null) els.hintArrow.style.transform = `rotate(${(hud.targetAngle * 180 / Math.PI).toFixed(1)}deg)`;

    // sanity
    const san = clamp(hud.sanity, 0, 100);
    els.sanBar.style.width = san.toFixed(1) + '%';
    els.sanPct.textContent = String(Math.round(san));
    els.sanBarWrap.classList.toggle('low', san < 35);

    // battery (cosmetic camcorder drain)
    const bat = clamp(100 - hud.elapsed * 0.08, 12, 100);
    const barsOn = clamp(Math.ceil(bat / 25), 1, 4);
    els.batteryBars.textContent = '▮'.repeat(barsOn) + '▯'.repeat(4 - barsOn);
    els.batteryPct.textContent = Math.round(bat) + '%';
    els.flashState.textContent = hud.flashlight ? 'LIGHT ON' : 'LIGHT OFF';
    document.body.dataset.flash = hud.flashlight ? 'on' : 'off';
    els.btnLight.classList.toggle('on', hud.flashlight);

    // tension FX
    document.body.classList.toggle('tense', hud.tension > 0.28);
    document.body.classList.toggle('panic', hud.tension > 0.66);
  },
};

/* ================================================================ boot */
function enter(zoneIdx) {
  audio.init();
  audio.uiClick();
  engine.start(zoneIdx);
}

els.btnStart.addEventListener('click', () => enter(0));
els.btnPool.addEventListener('click', () => enter(1));
els.btnField.addEventListener('click', () => enter(2));
els.btnAgain.addEventListener('click', () => enter(0));
els.btnTitle.addEventListener('click', () => { audio.init(); audio.uiClick(); engine.toTitle(); });
for (const b of [els.btnStart, els.btnPool, els.btnField, els.btnAgain, els.btnTitle]) {
  b.addEventListener('mouseenter', () => { if (audio.ctx) audio.uiHover(); });
}

/* ---- keyboard ---- */
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyF') {
    if (!e.repeat && engine.state.mode === 'play') { audio.init(); engine.toggleFlashlight(); }
    return;
  }
  if (e.code === 'KeyE') {
    if (!e.repeat && engine.state.mode === 'play') { audio.init(); engine.interact(); }
    return;
  }
  if (e.code === 'KeyM') {
    if (!e.repeat) { audio.init(); toggleMute(); }
    return;
  }
  engine.keys.add(e.code);
});
window.addEventListener('keyup', (e) => engine.keys.delete(e.code));
window.addEventListener('blur', () => engine.keys.clear());

/* ---- pointer look (pointer lock on desktop click + drag fallback + touch drag) ---- */
let drag = null;
els.canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'touch' && !document.body.classList.contains('touch')) document.body.classList.add('touch');
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { els.canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
els.canvas.addEventListener('pointermove', (e) => {
  if (document.pointerLockElement === els.canvas) return; // handled by mousemove
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  engine.look(dx, dy, e.pointerType === 'touch' ? 0.0042 : 0.0032);
});
const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
els.canvas.addEventListener('pointerup', endDrag);
els.canvas.addEventListener('pointercancel', endDrag);
els.canvas.addEventListener('lostpointercapture', endDrag);

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === els.canvas) engine.look(e.movementX || 0, e.movementY || 0, 0.0023);
});
els.canvas.addEventListener('click', () => {
  if (touch) return;
  if (engine.state.mode !== 'play') return;
  audio.init();
  if (document.pointerLockElement !== els.canvas && els.canvas.requestPointerLock) {
    try { const p = els.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }
});

/* ---- virtual joystick ---- */
let joyId = null;
function joyMove(e) {
  const r = els.joyBase.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const max = r.width * 0.34;
  const len = Math.hypot(dx, dy);
  if (len > max) { dx = dx / len * max; dy = dy / len * max; }
  els.joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  engine.setJoystick(dx / max, dy / max, true);
}
els.joyBase.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  joyId = e.pointerId;
  try { els.joyBase.setPointerCapture(e.pointerId); } catch (_) {}
  joyMove(e);
});
els.joyBase.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyId) return;
  e.preventDefault(); joyMove(e);
});
const joyEnd = (e) => {
  if (e.pointerId !== joyId) return;
  joyId = null;
  els.joyKnob.style.transform = 'translate(0px, 0px)';
  engine.setJoystick(0, 0, false);
};
els.joyBase.addEventListener('pointerup', joyEnd);
els.joyBase.addEventListener('pointercancel', joyEnd);
els.joyBase.addEventListener('lostpointercapture', joyEnd);

/* ---- mobile buttons ---- */
els.btnRun.addEventListener('click', () => {
  engine.runToggle = !engine.runToggle;
  els.btnRun.classList.toggle('on', engine.runToggle);
  audio.init(); audio.uiClick();
});
els.btnLight.addEventListener('click', () => { audio.init(); engine.toggleFlashlight(); });
els.btnInteract.addEventListener('click', () => { audio.init(); engine.interact(); });

/* ---- test / debug hooks ---- */
window.__dream = {
  get engine() { return engine; },
  get audio() { return audio; },
  getState: () => engine.getState(),
  getHud: () => engine.getHud(),
  start: (z = 0) => enter(z),
  toTitle: () => engine.toTitle(),
  teleport: (x, z, yawDeg, pitchDeg) => engine.teleport(x, z, yawDeg, pitchDeg),
  teleportZone: (idx, x, z, yawDeg, pitchDeg) => engine.teleportZone(idx, x, z, yawDeg, pitchDeg),
  interact: () => engine.interact(),
  toggleFlash: () => engine.toggleFlashlight(),
  setGlitchBoost: (v) => engine.setGlitchBoost(v),
  getPost: () => ({ software: engine.post.software, msaa: engine.post.msaa, w: engine.post.w, h: engine.post.h, renderer: engine.post.rendererName }),
  look: (dx, dy, sens) => engine.look(dx, dy, sens || 0.0032),
  setSanity: (v) => { engine.state.sanity = v; },
  spawnObserverAt: (x, z) => engine.spawnObserverAt(x, z),
  lookAtObserver: () => engine.lookAtObserver(),
  despawnObserver: () => engine.despawnObserver(),
  setMuted: (m) => { engine.state.muted = !!m; audio.setMuted(!!m); },
  zoneMeta: () => engine.zones.map((z) => ({
    id: z.id, kicker: z.kicker, name: z.name, sub: z.sub,
    spawn: { ...z.spawn },
    fragments: z.fragments.map((f) => ({ x: f.x, z: f.z })),
    door: { x: z.door.x, z: z.door.z, r: z.door.r },
    observerSpots: z.observerSpots.map((s) => ({ ...s })),
    colliders: z.colliders.length,
    triggers: (z.triggers || []).map((t) => ({ id: t.id, x: t.x, z: t.z, r: t.r, angle: t.angle || 0, targetAngle: t.targetAngle || 0 })),
    stats: z.stats || null,
  })),
  getAudioState: () => ({ hasCtx: !!audio.ctx, state: audio.ctx ? audio.ctx.state : 'none', muted: audio.muted, zone: audio.zone, tension: audio.tension }),
};

/* ---- async boot: load the local photoreal PBR texture sets (THREE.TextureLoader) first,
 *      then construct the engine and start the render loop ---- */
(async function boot() {
  let photo = null;
  try {
    const note = document.querySelector('.load-sub');
    if (note) note.textContent = '실사 PBR 텍스처를 불러오는 중…';
    photo = await loadPhotoTextures({ aniso: 8 });
    if (note) note.textContent = '실사 텍스처로 복도를 구축하는 중…';
  } catch (err) {
    console.warn('photo textures unavailable — procedural fallback used:', err);
  }
  audio = new DreamAudio();
  engine = new DreamEngine(els.canvas, callbacks, photo);
  engine.audio = audio;
  audio.zoneWant = 1;

  /* ---- optional URL auto-start (?play=0|1|2) ---- */
  if (params.get('play') !== null) {
    const zi = clamp(parseInt(params.get('play'), 10) || 0, 0, 2);
    engine.start(zi);
    if (params.get('hud') === '0') document.body.classList.add('no-hud');
    if (params.get('x') != null && params.get('z') != null) {
      engine.teleport(parseFloat(params.get('x')), parseFloat(params.get('z')),
        params.get('yaw') != null ? parseFloat(params.get('yaw')) : 0,
        params.get('pitch') != null ? parseFloat(params.get('pitch')) : 0);
    }
  }
  engine.startLoop();
})();
