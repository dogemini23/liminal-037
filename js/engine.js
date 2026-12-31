/* engine.js — renderer, first-person controller, zone logic, observer/sanity, transitions, ending */
import * as THREE from '../vendor/three.module.js';
import { buildAllZones, circleHits, segmentBlocked } from './zones.js';
import { PostFX } from './post.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* scratch objects for the planar-water reflection pass (no per-frame allocations) */
const _camPos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _target = new THREE.Vector3();
const _rot = new THREE.Matrix4();
const _up = new THREE.Vector3();
const _bufSize = new THREE.Vector2();

const PLAY_FOV = 68, TITLE_FOV = 58;

/* ---- The Observer: shader silhouette with animated noise edges & glitch (no rectangular panel) ---- */
const OBSERVER_VERT = /* glsl */`
varying vec2 vUv;
varying float vFogDepth;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const OBSERVER_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uMap;
uniform float uTime;
uniform float uGlitch;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uRim;
varying vec2 vUv;
varying float vFogDepth;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec2 uv = vUv;
  float t = uTime;
  /* organic edge shimmer */
  vec2 nUv = vec2(vnoise(uv * vec2(5.0, 9.0) + vec2(0.0, t * 0.30)), vnoise(uv * vec2(6.0, 8.0) + vec2(4.1, -t * 0.25))) - 0.5;
  uv += nUv * (0.016 + 0.022 * uGlitch);
  /* horizontal glitch slices while it stares at you */
  float slice = floor(vUv.y * 46.0);
  float tSlot = floor(t * 12.0);
  float sl = step(0.80, hash21(vec2(slice, tSlot))) * uGlitch;
  uv.x += (hash21(vec2(slice + 13.0, tSlot)) - 0.5) * 0.11 * sl;
  float ca = 0.004 + 0.020 * uGlitch;
  float aR = texture2D(uMap, uv + vec2(ca, 0.0)).a;
  float aC = texture2D(uMap, uv).a;
  float aB = texture2D(uMap, uv - vec2(ca, 0.0)).a;
  /* radial feather guarantees the panel edge can never show */
  vec2 m = (vUv - vec2(0.5, 0.50)) * vec2(1.0, 1.08);
  float rr = length(m) * 1.62;
  float feather = smoothstep(0.98, 0.42, rr);
  float er = fbm(vUv * vec2(9.0, 16.0) + vec2(t * 0.12, t * 0.05));
  float core = aC * feather;
  float alpha = core * (0.86 + 0.42 * er);
  float halo = smoothstep(0.86, 0.20, rr) * 0.22 * (0.55 + 0.9 * er) * (1.0 - core * 0.7);
  float A = clamp(alpha + halo, 0.0, 1.0);
  vec3 col = vec3(0.002, 0.003, 0.008);
  /* v7 — cold backlight rim: the feathered silhouette edge catches the light behind it
   * (teal-white rim around a pitch-black core = the reel's backlit shadow figure) */
  float rim = 4.0 * aC * (1.0 - aC) * feather;
  col += vec3(0.50, 0.88, 1.0) * rim * uRim * (0.45 + 0.55 * er);
  col += vec3(1.0, 0.12, 0.35) * max(0.0, aR - aC) * feather * uGlitch * 1.4;
  col += vec3(0.15, 0.80, 1.0) * max(0.0, aB - aC) * feather * uGlitch * 1.4;
  if (sl > 0.5) col += vec3(0.05, 0.08, 0.10) * (0.5 + 0.5 * hash21(vec2(slice, tSlot + 3.0)));
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, A);
}
`;

export class DreamEngine {
  constructor(canvas, cbs = {}, photo = null) {
    this.canvas = canvas;
    this.cbs = cbs;
    this.photo = photo;
    this.audio = null;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, active: false };
    this.runToggle = false;
    this.time = 0;
    this.frames = 0;
    this.ready = false;

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    this.lowPower = coarse || window.innerWidth < 760;
    const forceFull = new URLSearchParams(location.search).get('q') === 'high';

    /* ---- renderer (scene renders to an HDR target; post.js composites to screen) ---- */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: forceFull });
    this.dpr = Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.5 : 1.75);
    renderer.setPixelRatio(this.dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.post = new PostFX(renderer, { lowPower: this.lowPower });
    this.post.setSize(window.innerWidth, window.innerHeight, this.dpr);
    this.fxBoost = 0;
    /* software WebGL (SwiftShader / llvmpipe): keep the game playable by skipping the heaviest
     * per-pixel passes (IBL cube sampling, shadow mapping, additive light-fill particles).
     * ?q=high forces the full quality path even on software (used for preview capture). */
    this.soft = this.post.software && !forceFull;
    /* planar water reflections render at full quality (real GPU or ?q=high); skipped on the plain software path for speed.
     * `&refl=0` forces them off (diagnostics / very slow software captures). */
    this.reflections = !this.soft && new URLSearchParams(location.search).get('refl') !== '0';
    /* v6 — soft natural shadows: high-res shadow maps + wide filtered penumbra (PCF + radius) on full-quality paths */
    renderer.shadowMap.type = (this.soft || this.lowPower) ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (this.soft) {
      /* software rasteriser is fill-rate bound: render the 3D scene at a lower internal resolution
       * (the HDR post pipeline still composites to the full canvas) so the game stays playable */
      this.dpr = Math.min(this.dpr, 0.6);
      renderer.setPixelRatio(this.dpr);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.post.setSize(window.innerWidth, window.innerHeight, this.dpr);
    }

    /* ---- scene / camera ---- */
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(PLAY_FOV, window.innerWidth / window.innerHeight, 0.06, 560);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    /* ---- camcorder flashlight ---- */
    this.flash = new THREE.SpotLight(0xfff1cf, 0, 30, 0.64, 0.72, 1.3);
    this.flash.position.set(0.14, -0.1, 0.05);
    this.flash.target.position.set(0, -0.12, -3.2);
    this.camera.add(this.flash);
    this.camera.add(this.flash.target);
    /* soft warm light-scatter halo right in front of the lens — reads as dust catching the beam */
    this.flashHaze = new THREE.Sprite(new THREE.SpriteMaterial({
      map: null, color: 0xffe6b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: true, toneMapped: false, fog: false,
    }));
    this.flashHaze.scale.set(0.95, 0.95, 1);
    this.flashHaze.position.set(0.02, -0.06, -0.75);
    this.flashHaze.renderOrder = 6;
    this.camera.add(this.flashHaze);

    /* ---- zones (also builds per-zone procedural HDR IBL via PMREM) ---- */
    const built = buildAllZones(renderer, { soft: this.soft, photo: this.photo, reflect: this.reflections });
    this.zones = built.zones;
    this.tex = built.tex;
    this.flashHaze.material.map = this.tex.glow;
    this.flashHaze.material.needsUpdate = true;
    /* global clipping plane (kept at +1e6 = clip nothing; during the mirror pass it becomes the water plane) */
    this._clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6);
    if (this.reflections) renderer.clippingPlanes = [this._clipPlane];
    /* keep shadow maps light on software / mobile renderers; sharper, higher-res maps on full quality */
    const shSize = (this.lowPower || this.soft) ? 1024 : 2048;
    for (const z of this.zones) {
      if (z.sun && z.sun.shadow) {
        z.sun.shadow.mapSize.set(shSize, shSize);
        if (!this.soft && !this.lowPower) {
          z.sun.shadow.radius = z.id === 2 ? 3.2 : z.id === 0 ? 2.4 : 2.6;
          z.sun.shadow.bias *= 0.65;
          z.sun.shadow.normalBias *= 0.8;
        }
      }
      z.group.visible = false;
      this.scene.add(z.group);
    }
    this.setReflectionSize();

    /* ---- pooled ceiling point lights (zone 0) ---- */
    this.poolLights = [];
    for (let i = 0; i < 6; i++) {
      const L = new THREE.PointLight(0xfff3e2, 0, 9.5, 2);
      L.visible = false;
      this.scene.add(L);
      this.poolLights.push(L);
    }

    /* ---- the Observer silhouette (soft-feathered shader figure) ---- */
    const obsGeo = new THREE.PlaneGeometry(1.18, 2.72);
    obsGeo.translate(0, 1.36, 0);
    this.observerMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.tex.silhouette },
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uFogColor: { value: new THREE.Color(0x000000) },
        uFogDensity: { value: 0.02 },
        uRim: { value: 0 },
      },
      vertexShader: OBSERVER_VERT, fragmentShader: OBSERVER_FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.observerMesh = new THREE.Mesh(obsGeo, this.observerMat);
    this.observerMesh.visible = false;
    this.observerMesh.renderOrder = 5;
    this.scene.add(this.observerMesh);

    /* v7 — Observer backlight: a cold cyan-white halo sprite hangs just behind the figure and a real
     * point light sits behind it (away from the viewer), so walls, fog and the wet floor catch the glow
     * while the figure itself reads as a solid pitch-black silhouette. Animated per frame in updatePlay. */
    this.observerHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.tex.glow, color: new THREE.Color().setRGB(0.42, 1.08, 1.30), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false, fog: false,
    }));
    this.observerHalo.scale.set(4.4, 5.6, 1);
    this.observerHalo.visible = false;
    this.observerHalo.renderOrder = 4;
    this.scene.add(this.observerHalo);
    this.observerBacklight = new THREE.PointLight(0x9fe4ff, 0, 11, 2);
    this.observerBacklight.visible = false;
    this.scene.add(this.observerBacklight);

    /* ---- state ---- */
    this.state = {
      mode: 'title',
      zoneIdx: 1,
      px: 0, pz: 0, yaw: 0, pitch: 0, vx: 0, vz: 0,
      bobPhase: 0, bobAmp: 0, stepAcc: 0,
      sanity: 100, tension: 0, lastDrain: -10,
      flashlight: true, muted: false,
      elapsed: 0, totalCollected: 0, resets: 0,
      observer: { active: false, x: 0, z: 0, timer: 5, lookTimer: 0, unseenTimer: 0, mesh: this.observerMesh },
      trans: null, ending: null, reset: null,
    };
    this.activeZone = this.zones[1];
    this.promptText = '';
    this.interactTarget = null;
    this.nearestFrag = null;
    this.observerSeen = false;
    this.observerDrain = 0;
    this.observerDist = 999;
    this.shake = 0;
    this._hudAcc = 0;
    this._promptAcc = 0;
    this._titleAngle = 0;

    this.clock = new THREE.Clock();
    window.addEventListener('resize', () => this.onResize());
    this.toTitle();
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, this.dpr);
    this.setReflectionSize();
  }

  /* half-resolution planar reflection target, matched to the current drawing buffer (Zone 0 wet corridor + Zone 1 pool) */
  setReflectionSize() {
    if (!this.zones) return;
    this.renderer.getDrawingBufferSize(_bufSize);
    for (const z of this.zones) {
      const rf = z.reflection;
      if (!rf) continue;
      rf.rt.setSize(Math.max(64, Math.floor(_bufSize.x * 0.6)), Math.max(64, Math.floor(_bufSize.y * 0.6)));
    }
  }

  /* planar mirror pass for the pool water: mirror camera below the water line (y = planeY), clip everything
   * under the surface, render the hall into the half-res HDR target that the water shader projects & distorts */
  renderReflection() {
    const z = this.activeZone;
    const rf = z && z.reflection;
    if (!rf || !this.reflections) return;
    const cam = this.camera, rcam = rf.virtualCamera, r = this.renderer;
    const planeY = rf.planeY;
    cam.updateMatrixWorld();
    _camPos.setFromMatrixPosition(cam.matrixWorld);
    if (_camPos.y <= planeY + 0.02) return;       // camera at/below the surface: no reflection
    _rot.extractRotation(cam.matrixWorld);
    /* mirrored eye + mirrored look point + mirrored up vector (handedness stays valid so culling is correct) */
    rcam.position.set(_camPos.x, 2 * planeY - _camPos.y, _camPos.z);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_camPos);
    _target.set(_look.x, 2 * planeY - _look.y, _look.z);
    _up.set(0, 1, 0).applyMatrix4(_rot);
    _up.y = -_up.y;
    rcam.up.copy(_up);
    rcam.lookAt(_target);
    rcam.near = cam.near; rcam.far = cam.far;
    rcam.updateMatrixWorld();
    rcam.projectionMatrix.copy(cam.projectionMatrix);
    rcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    /* clip-space projection matrix used by the water shader to read the mirror texture */
    rf.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    rf.textureMatrix.multiply(rcam.projectionMatrix);
    rf.textureMatrix.multiply(rcam.matrixWorldInverse);
    /* clip everything below the water plane; hide the water surface itself from its own mirror view */
    this._clipPlane.constant = -(planeY - 0.015);
    const hideList = rf.hide || [rf.mesh];
    for (const m of hideList) m.visible = false;
    r.setRenderTarget(rf.rt);
    r.clear();
    r.render(this.scene, rcam);
    r.setRenderTarget(null);
    for (const m of hideList) m.visible = true;
    this._clipPlane.constant = 1e6;
  }

  /* ================================================================ modes */
  toTitle() {
    const s = this.state;
    s.mode = 'title';
    s.observer.active = false; this.observerMesh.visible = false;
    this.observerHalo.visible = false; this.observerBacklight.visible = false;
    this.observerHalo.material.opacity = 0; this.observerBacklight.intensity = 0;
    this.flash.intensity = 0;
    if (this.flashHaze) this.flashHaze.material.opacity = 0;
    this.setActiveZone(1, true);
    this.camera.fov = TITLE_FOV; this.camera.updateProjectionMatrix();
    this._titleAngle = 0;
    this.cbs.onMode?.('title');
    this.cbs.onPrompt?.('');
  }

  start(zoneIdx = 0) {
    const s = this.state;
    // fresh dream: reset all fragments
    for (const z of this.zones) for (const f of z.fragments) { f.collected = false; f.mesh.visible = true; }
    s.totalCollected = 0; s.elapsed = 0; s.resets = 0; s.sanity = 100; s.tension = 0; s.lastDrain = -10;
    s.trans = null; s.ending = null; s.reset = null;
    s.mode = 'play';
    s.flashlight = true;
    this.despawnObserver();
    for (const zz of this.zones) zz.resetTriggers?.();
    s.observer.timer = 5.5;
    this.camera.fov = PLAY_FOV; this.camera.updateProjectionMatrix();
    this.setActiveZone(zoneIdx);
    this.placeAtSpawn();
    this.promptText = '__'; this.interactTarget = null;
    this.audio?.setZone(zoneIdx);
    this.cbs.onFade?.(0, '#05040a');
    this.cbs.onMode?.('play');
    this.emitHud(true);
  }

  setActiveZone(idx, silent = false) {
    this.state.zoneIdx = idx;
    for (let i = 0; i < this.zones.length; i++) this.zones[i].group.visible = (i === idx);
    const z = this.zones[idx];
    this.scene.fog = new THREE.FogExp2(z.fog.color, z.fog.density);
    this.scene.background = new THREE.Color(z.fog.color);
    /* swap the zone's procedural HDR environment map (IBL reflections on wet tile / marble / water) */
    this.scene.environment = (this.soft ? null : z.envMap) || null;
    this.activeZone = z;
    /* software path: skip the micro lens-diffusion taps (4 extra full-screen samples) to protect test fps */
    this._softGrade = this.soft ? { ...z.grade, soft: 0 } : null;
    this.poolLights.forEach((l) => { l.visible = false; });
    if (!silent) this.cbs.onZoneChange?.(idx);
  }

  placeAtSpawn() {
    const z = this.activeZone, sp = z.spawn, s = this.state;
    s.px = sp.x; s.pz = sp.z; s.yaw = sp.yaw; s.pitch = sp.pitch;
    s.vx = 0; s.vz = 0; s.bobPhase = 0; s.bobAmp = 0; s.stepAcc = 0;
    s.observer.active = false; this.observerMesh.visible = false; s.observer.timer = 5.5;
    s.observer.lookTimer = 0; s.observer.unseenTimer = 0;
    this.updateCamera(0);
  }

  /* ================================================================ input helpers */
  look(dx, dy, sens = 0.0032) {
    const s = this.state;
    if (s.mode !== 'play') return;
    s.yaw -= dx * sens;
    s.pitch = clamp(s.pitch - dy * sens * 0.9, -1.12, 1.12);
  }

  setJoystick(x, y, active) {
    this.joy.x = x; this.joy.y = y; this.joy.active = !!active;
  }

  teleport(x, z, yawDeg, pitchDeg) {
    const s = this.state;
    s.px = x; s.pz = z;
    if (yawDeg != null) s.yaw = yawDeg * Math.PI / 180;
    if (pitchDeg != null) s.pitch = clamp(pitchDeg * Math.PI / 180, -1.12, 1.12);
    s.vx = 0; s.vz = 0;
    this.updateCamera(0);
  }

  teleportZone(zoneIdx, x, z, yawDeg, pitchDeg) {
    this.setActiveZone(zoneIdx);
    const sp = this.activeZone.spawn;
    this.teleport(x ?? sp.x, z ?? sp.z, yawDeg ?? (sp.yaw * 180 / Math.PI), pitchDeg ?? 0);
    this.audio?.setZone(zoneIdx);
  }

  /** debug/test hook: face the observer */
  lookAtObserver() {
    const s = this.state, ob = s.observer, z = this.activeZone;
    if (!ob.active) return false;
    const dx = ob.x - s.px, dz = ob.z - s.pz;
    s.yaw = Math.atan2(-dx, -dz);
    const oy = (z.observerGround ? z.observerGround(ob.x, ob.z) : (z.observerY || 0)) + 1.4;
    const camY = this.camera.position.y;
    s.pitch = clamp(Math.atan2(oy - camY, Math.max(0.5, Math.hypot(dx, dz))), -1.1, 1.1);
    return true;
  }

  toggleFlashlight() {
    const s = this.state;
    s.flashlight = !s.flashlight;
    this.audio?.uiClick();
    return s.flashlight;
  }

  blockedAt(x, z) {
    const zz = this.activeZone;
    if (circleHits(zz.colliders, x, z, 0.34)) return true;
    if (zz.boundary) {
      const b = zz.boundary;
      if (Math.hypot(x - b.cx, z - b.cz) > b.r) return true;
    }
    return false;
  }

  countCollected(z = this.activeZone) {
    let n = 0; for (const f of z.fragments) if (f.collected) n++;
    return n;
  }

  /* ================================================================ interaction */
  interact() {
    const s = this.state;
    if (s.mode !== 'play') return null;
    const z = this.activeZone;
    // nearest uncollected fragment
    let best = null, bd = 2.5;
    for (const f of z.fragments) {
      if (f.collected) continue;
      const d = Math.hypot(f.x - s.px, f.z - s.pz);
      if (d < bd) { bd = d; best = f; }
    }
    if (best) {
      best.collected = true; best.mesh.visible = false;
      s.totalCollected++;
      s.sanity = Math.min(100, s.sanity + 4);
      this.audio?.collect();
      const c = this.countCollected(z);
      this.cbs.onToast?.(`기억의 조각을 얻었다 · ${c}/4`, 'good');
      this.emitHud(true);
      return 'collect';
    }
    const dd = Math.hypot(z.door.x - s.px, z.door.z - s.pz);
    if (dd < z.door.r) {
      const c = this.countCollected(z);
      if (c >= 4) {
        if (z.id === 2) { this.startEnding(); return 'ending'; }
        this.startTransition(z.id + 1);
        return 'door';
      }
      this.audio?.doorLocked();
      this.cbs.onToast?.(`아직 기억의 조각이 부족하다 · ${c}/4`, 'locked');
      return 'locked';
    }
    return null;
  }

  startTransition(toZone) {
    const s = this.state;
    s.mode = 'transition';
    s.trans = { t: 0, to: toZone, switched: false };
    this.despawnObserver();
    this.audio?.doorOpen();
    this.audio?.transition();
    this.promptText = ''; this.interactTarget = null;
    this.cbs.onPrompt?.('');
  }

  startEnding() {
    const s = this.state;
    s.mode = 'ending';
    s.ending = { t: 0, shown: false };
    this.despawnObserver();
    this.audio?.ending();
    this.keys.clear(); s.vx = 0; s.vz = 0; this.joy.active = false;
    this.promptText = ''; this.interactTarget = null;
    this.cbs.onPrompt?.('');
    this.cbs.onMode?.('ending');
  }

  triggerReset() {
    const s = this.state;
    s.mode = 'reset';
    s.reset = { t: 0, switched: false };
    s.resets++;
    this.despawnObserver();
    this.audio?.resetSfx();
    this.cbs.onReset?.(true);
    this.promptText = ''; this.interactTarget = null;
    this.cbs.onPrompt?.('');
    this.cbs.onMode?.('reset');
  }

  /* ================================================================ observer */
  spotVisible(x, z) {
    const s = this.state, zz = this.activeZone;
    const dx = x - s.px, dz = z - s.pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) return true;
    if (dist > (zz.fog.viewDist || 40)) return false;
    const gy = zz.observerGround ? zz.observerGround(x, z) : (zz.observerY || 0);
    const dy = (gy + 1.45) - this.camera.position.y;
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const cosHalf = Math.cos(THREE.MathUtils.degToRad(this.camera.fov * 0.5 * 0.88));
    if (dir.dot(fwd) < cosHalf) return false;
    if (segmentBlocked(zz.colliders, s.px, s.pz, x, z)) return false;
    return true;
  }

  spawnObserverAt(x, z) {
    const s = this.state, zz = this.activeZone, ob = s.observer;
    if (this.blockedAt(x, z)) return false;
    ob.active = true; ob.x = x; ob.z = z; ob.lookTimer = 0; ob.unseenTimer = 0;
    ob.mesh.visible = true;
    const gy = zz.observerGround ? zz.observerGround(x, z) : (zz.observerY || 0);
    ob.mesh.position.set(zz.origin.x + x, gy, zz.origin.z + z);
    this.cbs.onObserver?.(true);
    return true;
  }

  despawnObserver() {
    const s = this.state, ob = s.observer;
    const was = ob.active;
    ob.active = false; ob.mesh.visible = false;
    ob.timer = 5 + Math.random() * 4; ob.lookTimer = 0; ob.unseenTimer = 0;
    this.observerHalo.visible = false; this.observerBacklight.visible = false;
    this.observerHalo.material.opacity = 0; this.observerBacklight.intensity = 0;
    if (was) this.cbs.onObserver?.(false);
  }

  trySpawnObserver() {
    const s = this.state, z = this.activeZone;
    const cands = z.observerSpots.filter((sp) => {
      const d = Math.hypot(sp.x - s.px, sp.z - s.pz);
      if (d < 8.5 || d > 32) return false;
      if (this.blockedAt(sp.x, sp.z)) return false;
      return !this.spotVisible(sp.x, sp.z);
    });
    if (!cands.length) return false;
    const pick = cands[Math.floor(Math.random() * cands.length)];
    return this.spawnObserverAt(pick.x, pick.z);
  }

  relocateObserver() {
    const s = this.state, z = this.activeZone, ob = s.observer;
    const curD = Math.hypot(ob.x - s.px, ob.z - s.pz);
    const cands = z.observerSpots.filter((sp) => {
      const d = Math.hypot(sp.x - s.px, sp.z - s.pz);
      if (d < 6 || d > 24 || d > curD + 3) return false;
      if (this.blockedAt(sp.x, sp.z)) return false;
      return !this.spotVisible(sp.x, sp.z);
    });
    if (!cands.length) { this.despawnObserver(); return; }
    const pick = cands[Math.floor(Math.random() * cands.length)];
    ob.x = pick.x; ob.z = pick.z; ob.unseenTimer = 0;
    const gy = z.observerGround ? z.observerGround(ob.x, ob.z) : (z.observerY || 0);
    ob.mesh.position.set(z.origin.x + ob.x, gy, z.origin.z + ob.z);
  }

  /* ================================================================ camera */
  updateCamera(dt) {
    const s = this.state, z = this.activeZone;
    const gy = z.groundY ? z.groundY(s.px, s.pz) : 0;
    const step = clamp(s.bobAmp / 0.045, 0, 1);
    const camY = gy + z.eyeY + Math.sin(s.bobPhase * 2) * 0.012 * step + Math.sin(s.bobPhase) * 0.008 * (0.35 + 0.65 * step);
    this.camera.position.set(z.origin.x + s.px, camY, z.origin.z + s.pz);
    const sh = s.tension * 0.010;
    const shX = Math.sin(this.time * 37.1) * sh, shY = Math.cos(this.time * 29.3) * sh * 0.6;
    /* v7 — handheld camcorder: three incommensurate sine stacks on roll / pitch / yaw, scaled by
     * walking speed (running sways more, footsteps add a step-synced roll) plus a quiet breathing
     * drift while standing still. Amplitudes stay tiny (<= ~1.1deg) so it reads as a held camera, not motion sickness. */
    const t = this.time;
    const moveK = clamp(Math.hypot(s.vx, s.vz) / 5.5, 0, 1.25);
    const wR = Math.sin(t * 1.31) * 0.55 + Math.sin(t * 2.17 + 1.2) * 0.30 + Math.sin(t * 3.71 + 0.4) * 0.15;
    const wP = Math.sin(t * 1.67 + 0.8) * 0.50 + Math.sin(t * 2.63 + 2.1) * 0.32 + Math.sin(t * 4.33) * 0.18;
    const wY = Math.sin(t * 1.93 + 2.2) * 0.50 + Math.sin(t * 2.87 + 0.3) * 0.30 + Math.sin(t * 5.11 + 1.0) * 0.20;
    const rollA = (0.0050 + 0.0115 * moveK) * (z.id === 1 ? 0.85 : 1);
    const pitchA = 0.0032 + 0.0060 * moveK;
    const yawA = 0.0038 + 0.0052 * moveK;
    const breath = (Math.sin(t * 1.05) * 0.4 + Math.sin(t * 1.6 + 0.7) * 0.25) * 0.0012 * (1 - Math.min(1, moveK));
    const handRoll = wR * rollA + Math.sin(s.bobPhase) * 0.020 * step;
    const handPitch = wP * pitchA + Math.sin(s.bobPhase * 2 + 0.7) * 0.0075 * step + breath;
    const handYaw = wY * yawA + Math.sin(s.bobPhase) * 0.007 * step;
    this.camera.rotation.set(s.pitch + shX + handPitch, s.yaw + shY + handYaw, Math.sin(t * 23.7) * sh * 0.5 + handRoll);
  }

  updateTitle(dt, t) {
    this._titleAngle += dt * 0.145;
    const th = this._titleAngle;
    const z = this.zones[1];
    const x = 3.3 * Math.sin(th);
    const pz = 2.2 + 13.2 * Math.cos(th);
    const y = 2.08 + 0.28 * Math.sin(th * 2 + 0.5);
    this.camera.position.set(z.origin.x + x, y, z.origin.z + pz);
    const tx = z.origin.x + Math.sin(th + 1.15) * 3.0;
    const ty = 2.25 + Math.sin(th * 1.5) * 0.42;
    const tz = z.origin.z + pz - 11.5;
    this.camera.lookAt(tx, ty, tz);
    this.flash.intensity = 0;
  }

  animateFragments(t) {
    const z = this.activeZone;
    for (let i = 0; i < z.fragments.length; i++) {
      const f = z.fragments[i];
      if (f.collected) continue;
      f.mesh.rotation.y = t * 0.9 + i * 1.3;
      f.mesh.position.y = f.baseY + Math.sin(t * 1.7 + i * 1.1) * 0.085;
      if (f.mesh.userData.ring) f.mesh.userData.ring.rotation.z = t * 1.4;
    }
  }

  /* ================================================================ main update */
  update(dt) {
    this.time += dt;
    const t = this.time, s = this.state;

    if (s.mode === 'title') {
      this.updateTitle(dt, t);
      this.activeZone.update(dt, t, this.ctx());
      this.animateFragments(t);
      this.emitHud(dt);
      this.audio?.update(dt, { tension: 0, mode: 'title', zone: 1 });
      return;
    }

    if (s.mode === 'transition') {
      const tr = s.trans; tr.t += dt;
      let a;
      if (tr.t < 0.85) a = tr.t / 0.85;
      else if (tr.t < 1.15) a = 1;
      else if (tr.t < 1.85) a = 1 - (tr.t - 1.15) / 0.7;
      else a = 0;
      this.cbs.onFade?.(clamp(a, 0, 1), '#05040a');
      if (!tr.switched && tr.t >= 1.0) {
        tr.switched = true;
        this.setActiveZone(tr.to);
        this.placeAtSpawn();
        s.tension = 0; s.sanity = Math.min(100, s.sanity + 10);
        this.audio?.setZone(tr.to);
      }
      if (tr.t >= 1.9) {
        s.mode = 'play'; s.trans = null;
        this.cbs.onFade?.(0, '#05040a');
        this.cbs.onMode?.('play');
      }
      this.updateCamera(dt);
      this.activeZone.update(dt, t, this.ctx());
      this.animateFragments(t);
      this.emitHud(dt);
      this.audio?.update(dt, { tension: 0, mode: 'transition', zone: s.zoneIdx });
      return;
    }

    if (s.mode === 'ending') {
      const e = s.ending; e.t += dt;
      // gentle camera pull toward the white door
      const z = this.activeZone;
      const k = Math.min(1, e.t / 1.6);
      this.camera.position.y += Math.sin(k * Math.PI * 0.5) * 0.0;
      this.camera.rotation.set(s.pitch, s.yaw, Math.sin(e.t * 0.7) * 0.01);
      z.update(dt, t, this.ctx());
      this.animateFragments(t);
      this.cbs.onFade?.(clamp((e.t - 0.25) / 1.25, 0, 1), '#f7f0e7');
      if (e.t >= 1.55 && !e.shown) {
        e.shown = true;
        s.mode = 'ended';
        this.cbs.onEnding?.({ time: s.elapsed, total: s.totalCollected, sanity: Math.round(s.sanity), resets: s.resets });
        this.cbs.onMode?.('ended');
      }
      this.emitHud(dt);
      this.audio?.update(dt, { tension: 0, mode: 'ended', zone: s.zoneIdx });
      return;
    }

    if (s.mode === 'ended') {
      const z = this.activeZone;
      z.update(dt, t, this.ctx());
      this.animateFragments(t);
      return;
    }

    if (s.mode === 'reset') {
      const r = s.reset; r.t += dt;
      let a;
      if (r.t < 1.15) a = clamp(r.t / 0.35, 0, 1);
      else if (r.t < 1.9) a = 1 - clamp((r.t - 1.15) / 0.7, 0, 1);
      else a = 0;
      this.cbs.onFade?.(clamp(a, 0, 1), '#000000');
      if (!r.switched && r.t >= 1.05) {
        r.switched = true;
        this.placeAtSpawn();
        s.sanity = 100; s.tension = 0; s.lastDrain = t - 10; s.resets = s.resets;
      }
      if (r.t >= 1.9) {
        s.mode = 'play'; s.reset = null;
        this.cbs.onFade?.(0, '#000000');
        this.cbs.onReset?.(false);
        this.cbs.onMode?.('play');
      }
      this.updateCamera(dt);
      this.activeZone.update(dt, t, this.ctx());
      this.animateFragments(t);
      this.emitHud(dt);
      this.audio?.update(dt, { tension: 0, mode: 'reset', zone: s.zoneIdx });
      return;
    }

    if (s.mode === 'play') this.updatePlay(dt, t);
  }

  updatePlay(dt, t) {
    const s = this.state, z = this.activeZone;
    s.elapsed += dt;

    /* ---- movement ---- */
    let f = 0, st = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) f += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) f -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) st += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) st -= 1;
    if (this.joy.active) { f += -this.joy.y; st += this.joy.x; }
    const mag = Math.hypot(f, st);
    if (mag > 1) { f /= mag; st /= mag; }
    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.runToggle;
    const baseSpeed = running ? 5.9 : 3.35;
    const speed = baseSpeed * (z.id === 1 ? 0.86 : 1) * (s.tension > 0.6 ? 0.88 : 1);
    const sinY = Math.sin(s.yaw), cosY = Math.cos(s.yaw);
    const dirX = (-sinY) * f + cosY * st;
    const dirZ = (-cosY) * f + (-sinY) * st;
    const k = 1 - Math.exp(-dt * 11);
    s.vx += (dirX * speed - s.vx) * k;
    s.vz += (dirZ * speed - s.vz) * k;
    if (Math.abs(s.vx) < 0.002) s.vx = 0;
    if (Math.abs(s.vz) < 0.002) s.vz = 0;

    const moveDist = Math.hypot(s.vx, s.vz) * dt;
    const sub = Math.max(1, Math.ceil(moveDist / 0.13));
    const dx = (s.vx * dt) / sub, dz = (s.vz * dt) / sub;
    for (let i = 0; i < sub; i++) {
      if (dx !== 0) { const nx = s.px + dx; if (!this.blockedAt(nx, s.pz)) s.px = nx; else s.vx *= 0.15; }
      if (dz !== 0) { const nz = s.pz + dz; if (!this.blockedAt(s.px, nz)) s.pz = nz; else s.vz *= 0.15; }
    }

    /* ---- head bob + footsteps ---- */
    const spd = Math.hypot(s.vx, s.vz);
    if (spd > 0.25) {
      s.bobPhase += dt * (4.2 + spd * 0.95);
      s.bobAmp += (Math.min(1, spd / 5.5) * 0.045 - s.bobAmp) * Math.min(1, dt * 6);
      s.stepAcc += spd * dt;
      const stride = running ? 1.45 : 1.0;
      if (s.stepAcc > stride) {
        s.stepAcc = 0;
        this.audio?.footstep(z.surface, running);
        // walking stirs ripples in the pool (extra tension beats) — handled by visual water
      }
    } else {
      s.bobAmp += (0 - s.bobAmp) * Math.min(1, dt * 6);
    }

    /* ---- flashlight (v7: in the lobby the camcorder light is only a gentle fill (11) so the dead/lit troffer
     * pools, the cool moon-directional key + its shadows and the trigger-door light carry the low-key scene) ---- */
    const targetI = s.flashlight ? (z.id === 0 ? 4.5 : 60) : 0;
    this.flash.intensity += (targetI - this.flash.intensity) * Math.min(1, dt * 9);
    if (this.flashHaze) {
      const fl = clamp(this.flash.intensity / 60, 0, 1);
      const flick = 1 + Math.sin(t * 13.7) * 0.04 + Math.sin(t * 37.1) * 0.025;
      this.flashHaze.material.opacity = fl * (0.085 + s.tension * 0.05) * flick;
    }

    /* ---- camera ---- */
    this.updateCamera(dt);

    /* ---- zone animation ---- */
    z.update(dt, t, this.ctx());
    this.animateFragments(t);

    /* ---- nearest fragment + prompt ---- */
    let near = null, nearD = 1e9;
    for (const fr of z.fragments) {
      if (fr.collected) continue;
      const d = Math.hypot(fr.x - s.px, fr.z - s.pz);
      if (d < nearD) { nearD = d; near = fr; }
    }
    this.nearestFrag = near ? { frag: near, dist: nearD } : null;
    const doorDist = Math.hypot(z.door.x - s.px, z.door.z - s.pz);
    const c = this.countCollected(z);
    let prompt = '', target = null;
    if (near && nearD < 2.5) { prompt = 'E · 기억의 조각 줍기'; target = 'frag'; }
    else if (doorDist < z.door.r) {
      if (c >= 4) { prompt = z.id === 2 ? 'E · 문을 열고 깨어나기' : 'E · 문 열기'; target = 'door'; }
      else { prompt = `E · 잠긴 문 (기억의 조각 ${c}/4)`; target = 'doorLocked'; }
    }
    this.interactTarget = target;
    if (prompt !== this.promptText) {
      this.promptText = prompt;
      this.cbs.onPrompt?.(prompt);
    }

    /* ---- observer ---- */
    const ob = s.observer;
    let drain = 0;
    if (!ob.active) {
      ob.timer -= dt;
      if (ob.timer <= 0) { ob.timer = 5.5 + Math.random() * 5; this.trySpawnObserver(); }
      this.observerSeen = false; this.observerDrain = 0; this.observerDist = 999;
    } else {
      const od = Math.hypot(ob.x - s.px, ob.z - s.pz);
      this.observerDist = od;
      const seen = this.spotVisible(ob.x, ob.z);
      this.observerSeen = seen;
      if (seen) { ob.lookTimer += dt; ob.unseenTimer = 0; }
      else { ob.unseenTimer += dt; ob.lookTimer = Math.max(0, ob.lookTimer - dt * 2.5); }

      if (seen) drain = 4.5 + (ob.lookTimer > 2.2 ? 8.5 : 0) + (od < 8 ? 10 : 0);
      else if (od < 5.5) drain = 9;

      if (ob.unseenTimer > 1.1) {
        ob.unseenTimer = 0;
        if (Math.random() < 0.5) this.despawnObserver(); else this.relocateObserver();
      }
      if (ob.active && od < 1.75) {
        // it reached you — hard sanity hit, vanishes in a burst of static
        drain = Math.max(drain, 30);
        s.sanity = Math.max(0, s.sanity - 8);
        this.audio?.glitch?.();
        this.despawnObserver();
        ob.timer = 4.5;
      }
      if (ob.active) {
        const gy = z.observerGround ? z.observerGround(ob.x, ob.z) : (z.observerY || 0);
        ob.mesh.position.set(z.origin.x + ob.x, gy + Math.sin(t * 0.9) * 0.02, z.origin.z + ob.z);
        ob.mesh.rotation.y = Math.atan2(s.px - ob.x, s.pz - ob.z);
        ob.mesh.scale.setScalar(z.id === 1 ? 1.06 : 1.0);
        /* v7 backlight — halo just behind the figure, cold point light behind it (away from the viewer) */
        const bx = s.px - ob.x, bz = s.pz - ob.z;
        const bl = Math.hypot(bx, bz) || 1;
        const ux = bx / bl, uz = bz / bl; // observer → player
        const ox = z.origin.x + ob.x, oz = z.origin.z + ob.z;
        this.observerHalo.visible = true;
        this.observerHalo.position.set(ox - ux * 0.62, gy + 1.52, oz - uz * 0.62);
        const hs = (3.4 + Math.min(3.4, ob.lookTimer * 0.55) + (seen ? 0.7 : 0)) * (z.id === 1 ? 1.15 : 1.0);
        this.observerHalo.scale.set(hs, hs * 1.32, 1);
        const haloA = seen ? (0.50 + 0.34 * clamp(ob.lookTimer / 2.2, 0, 1) + (od < 8 ? 0.14 : 0)) : 0.24;
        this.observerHalo.material.opacity += (haloA - this.observerHalo.material.opacity) * Math.min(1, dt * 4.5);
        this.observerBacklight.visible = true;
        this.observerBacklight.position.set(ox - ux * 0.66, gy + 1.58, oz - uz * 0.66);
        const lg = seen ? (7.2 + 3.2 * clamp(ob.lookTimer / 2.2, 0, 1)) : 3.2;
        this.observerBacklight.intensity += (lg - this.observerBacklight.intensity) * Math.min(1, dt * 4.5);
      } else {
        this.observerHalo.visible = false;
        this.observerBacklight.visible = false;
        this.observerHalo.material.opacity = 0;
        this.observerBacklight.intensity = 0;
      }
    }
    this.observerDrain = drain;

    /* ---- sanity & tension ---- */
    if (drain > 0) {
      s.sanity = Math.max(0, s.sanity - drain * dt);
      s.lastDrain = t;
      if (Math.random() < dt * 1.2) this.audio?.glitch?.();
    } else if (t - s.lastDrain > 0.8) {
      s.sanity = Math.min(100, s.sanity + 8.5 * dt);
    }
    let targetT = 0;
    if (ob.active) {
      if (this.observerSeen) targetT = clamp(0.30 + Math.min(0.55, ob.lookTimer / 4.5) + (this.observerDist < 8 ? 0.25 : 0), 0, 1);
      else targetT = this.observerDist < 7 ? 0.45 : 0.14;
    }
    s.tension += (targetT - s.tension) * Math.min(1, dt * (targetT > s.tension ? 3.2 : 1.3));

    if (s.sanity <= 0) { this.triggerReset(); }

    this.emitHud(dt);
    this.audio?.update(dt, { tension: s.tension, mode: 'play', zone: z.id });
  }

  ctx() {
    return {
      px: this.state.px, pz: this.state.pz,
      poolLights: this.poolLights, audio: this.audio,
      camera: this.camera,
      mode: this.state.mode,
    };
  }

  /* ================================================================ HUD */
  getHud() {
    const s = this.state, z = this.activeZone;
    let nd = 1e9, ndx = 0, ndz = 0;
    for (const f of z.fragments) {
      if (f.collected) continue;
      const dx = f.x - s.px, dz = f.z - s.pz, d = Math.hypot(dx, dz);
      if (d < nd) { nd = d; ndx = dx; ndz = dz; }
    }
    const ddx = z.door.x - s.px, ddz = z.door.z - s.pz;
    const doorDist = Math.hypot(ddx, ddz);
    // guide target: nearest fragment while any remain, otherwise the door
    let tdx = ddx, tdz = ddz;
    if (nd < 1e8) { tdx = ndx; tdz = ndz; }
    const targetDist = Math.hypot(tdx, tdz);
    let relCss = null;
    if (targetDist > 0.001) {
      const yawT = Math.atan2(-tdx, -tdz);
      let rel = yawT - s.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      relCss = -rel;
    }
    return {
      mode: s.mode, zoneIdx: z.id, kicker: z.kicker, name: z.name, sub: z.sub,
      collected: this.countCollected(z), total: 4, totalCollected: s.totalCollected,
      sanity: s.sanity, tension: s.tension, elapsed: s.elapsed,
      flashlight: s.flashlight, muted: s.muted,
      prompt: this.promptText,
      nearestDist: nd < 1e8 ? nd : null, nearestAngle: relCss,
      targetDist, targetAngle: relCss, doorDist,
      observerActive: s.observer.active, observerSeen: this.observerSeen,
      target: this.interactTarget,
      resets: s.resets,
    };
  }

  emitHud(dtOrForce) {
    if (dtOrForce === true) { this.cbs.onHud?.(this.getHud()); this._hudAcc = 0; return; }
    this._hudAcc += dtOrForce;
    if (this._hudAcc >= 0.08) { this._hudAcc = 0; this.cbs.onHud?.(this.getHud()); }
  }

  /* ================================================================ loop */
  startLoop() {
    this.clock.start();
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, this.clock.getDelta());
      /* warm-up: render the Observer once on frame 0 so its shader compiles up front (no hitch on first sighting) */
      if (this.frames === 0) this.observerMesh.visible = true;
      try { this.update(dt); } catch (err) { console.error(err); }
      try { this.renderFrame(); } catch (err) { console.error(err); }
      this.frames++;
      if (this.frames === 1) this.observerMesh.visible = false;
      if (!this.ready && this.frames >= 3) {
        this.ready = true;
        window.__ready = true;
        this.cbs.onReady?.();
      }
    };
    tick();
  }

  /* ================================================================ render (HDR → post pipeline) */
  setGlitchBoost(v) { this.fxBoost = clamp(v || 0, 0, 1); }

  renderFrame() {
    const s = this.state, z = this.activeZone, t = this.time;
    let tension = s.tension;
    let glitch = tension * 0.58;
    if (s.mode === 'title') { tension = 0; glitch = 0; }
    if (s.mode === 'reset') glitch = Math.max(glitch, 0.55);
    if (s.mode === 'ending' || s.mode === 'ended') glitch *= 0.4;
    if (this.fxBoost > 0) glitch = Math.max(glitch, this.fxBoost);
    glitch = clamp(glitch, 0, 1);

    const om = this.observerMat.uniforms;
    om.uTime.value = t;
    /* v7 — the RGB-slice glitch is no longer constant: the figure stays a clean black silhouette
     * while far/just noticed; it only tears when you keep staring (lookTimer > ~1.4 s) or get close (< ~7 m). */
    const ob = s.observer;
    let obsGlitch = 0;
    if (ob.active && s.mode === 'play') {
      const lookP = clamp((ob.lookTimer - 1.4) / 2.4, 0, 1);
      const nearP = clamp((7.0 - this.observerDist) / 4.0, 0, 1);
      obsGlitch = clamp(Math.max(lookP, nearP * 0.9) + glitch * 0.10, 0, 1);
    }
    om.uGlitch.value = obsGlitch;
    om.uRim.value = ob.active ? (0.55 + 0.45 * clamp(ob.lookTimer / 2.5, 0, 1)) : 0;
    om.uFogColor.value.set(z.fog.color);
    om.uFogDensity.value = z.fog.density;

    this.renderReflection();
    this.post.render(this.scene, this.camera, {
      time: t, exposure: z.exposure, tension, glitch, grade: this.soft ? this._softGrade : z.grade,
    });
  }

  /* ================================================================ test hooks */
  getState() {
    const s = this.state;
    return {
      mode: s.mode, zoneIdx: s.zoneIdx, px: s.px, pz: s.pz, yaw: s.yaw, pitch: s.pitch,
      sanity: s.sanity, tension: s.tension, flashlight: s.flashlight, muted: s.muted,
      elapsed: s.elapsed, totalCollected: s.totalCollected, resets: s.resets,
      collected: this.activeZone.fragments.map((f) => f.collected),
      door: { ...this.activeZone.door, group: undefined, sign: undefined },
      observer: { active: s.observer.active, x: s.observer.x, z: s.observer.z, seen: this.observerSeen, dist: this.observerDist, lookTimer: s.observer.lookTimer },
      cam: this.camera.position.toArray(),
      frames: this.frames,
      prompt: this.promptText, target: this.interactTarget,
      spawn: { ...this.activeZone.spawn },
      fragments: this.activeZone.fragments.map((f) => ({ x: f.x, z: f.z, collected: f.collected })),
      triggers: (this.activeZone.triggers || []).map((tr) => ({ id: tr.id, x: tr.x, z: tr.z, r: tr.r, triggered: !!tr.triggered, angle: tr.angle || 0, target: tr.targetAngle || 0 })),
      wet: this.activeZone.reflection ? { planeY: this.activeZone.reflection.planeY, active: !!this.reflections } : null,
      hand: { roll: this.camera.rotation.z, pitch: this.camera.rotation.x, yaw: this.camera.rotation.y },
    };
  }
}
