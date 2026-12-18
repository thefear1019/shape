import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHAPES, SHAPE_INFO, R, pieceGeometry, wallShape, frameShape } from './shapes.js';
import { buildStage, buildWorld, CELL, SOLID, WORLD, SHRINES } from './stages.js';

// Saves from before the islands were made bigger point at cells of the old, smaller map.
function migrateSave(sv) {
  if (!sv || sv.map === WORLD.version || !Number.isFinite(sv.x)) return sv;
  const mk = (k) => { const [r, c] = String(k).split(',').map(Number); const [nr, nc] = WORLD.remap(r, c); return nr + ',' + nc; };
  const out = { ...sv, map: WORLD.version };
  for (const f of ['gems', 'pressed', 'filled', 'talked', 'chests']) if (Array.isArray(sv[f])) out[f] = sv[f].map(mk);
  if (Array.isArray(sv.crates)) out.crates = sv.crates.map(([r, c, s]) => [...WORLD.remap(r, c), s]);
  if (Array.isArray(sv.check)) out.check = WORLD.remap(sv.check[0], sv.check[1]);
  [out.x, out.z] = WORLD.remapPos(sv.x, sv.z);
  return out;
}
import { buildGear } from './gear3d.js';
import { ERRANDS } from './errands.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx } from './audio.js';
import { Combat } from './combat.js';
import { is } from './controls.js';
import { mats, buildMapScenery, buildShowroomScenery, Butterflies } from './world.js';

const HOLE_Y = 0.7;          // centre height of every gate hole
const PR = 0.5;              // half-size of the player's collision box
const SPEED = 6, GRAVITY = 26, JUMP = 7, WADE = 0.7;
export const ZOOM_MIN = 0.45, ZOOM_MAX = 2.2; // a jump clears one empty cell, not two
const RUN = 1.55;            // Shift: run this much faster
const MOVES = ['up', 'down', 'left', 'right', 'jump', 'run', 'crouch', 'fire'];
const SPIKE_PERIOD = 2.4, SPIKE_UP = 1.0;
const BOULDER_SPEED = 3.6, BOULDER_R = 0.8;
const GATES = { c: 'cube', o: 'sphere', p: 'prism', s: 'star', h: 'hex', g: 'gem' };
const idx = (v) => Math.floor(v / CELL + 0.5);   // world coordinate -> cell index
const key = (r, c) => r + ',' + c;

// ---------- textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  return t;
}
const skyTex = () => canvasTex(2, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#2f8fe0'); gr.addColorStop(0.5, '#7fc8f2'); gr.addColorStop(1, '#d8f1fb');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
// ---------- player pieces ----------
const hexOk = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
// the 1-3 colours a profile mixes, top to bottom
export function mixColors(p) {
  const n = Math.max(1, Math.min(3, p?.mix || 1)), main = hexOk(p?.color) ? p.color : '#ff5a5f';
  return [main, hexOk(p?.color2) ? p.color2 : '#3a86ff', hexOk(p?.color3) ? p.color3 : '#ffd23f'].slice(0, n);
}
// a copy of the shape's geometry with the colours blended from top to bottom (a slight diagonal makes it lively)
function mixedGeometry(geo, cols) {
  const g = geo.clone();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, pos = g.attributes.position, out = new Float32Array(pos.count * 3);
  const cs = cols.map((c) => new THREE.Color(c)), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    // 0 at the top, 1 at the bottom
    let t = (max.y - pos.getY(i)) / (max.y - min.y || 1) + ((pos.getX(i) - min.x) / (max.x - min.x || 1) - 0.5) * 0.18;
    t = Math.min(1, Math.max(0, t)) * (cs.length - 1);
    const k = Math.min(cs.length - 2, Math.floor(t)), f = t - k;
    // smooth but fairly crisp bands
    const e = f < 0.35 ? 0 : f > 0.65 ? 1 : (f - 0.35) / 0.3;
    tmp.copy(cs[k]).lerp(cs[k + 1], e * e * (3 - 2 * e));
    out.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  g.userData.own = true;
  return g;
}
export function makeMaterial(p, ghost = false) {
  const mixed = mixColors(p).length > 1;
  const color = new THREE.Color(mixed ? '#ffffff' : p.color);
  const base = { color, transparent: ghost, opacity: ghost ? 0.72 : 1, vertexColors: mixed };
  if (mixed && p.finish === 'neon') {
    // neon with several colours: each part glows in its own colour
    const m = new THREE.MeshStandardMaterial({ ...base, color: new THREE.Color(0.18, 0.18, 0.18), emissive: '#ffffff', emissiveIntensity: 0.95, roughness: 0.35, toneMapped: false });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;'); };
    m.customProgramCacheKey = () => 'neonmix';
    return m;
  }
  switch (p.finish) {
    case 'metal': return new THREE.MeshStandardMaterial({ ...base, metalness: 1, roughness: 0.28 });
    case 'glossy': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
    // neon: a dark core lit from inside by the colour itself; skips tone mapping so the hue stays bright instead of washing out to pastel
    case 'neon': return new THREE.MeshStandardMaterial({ ...base, color: color.clone().multiplyScalar(0.18), emissive: color, emissiveIntensity: 0.95, roughness: 0.35, toneMapped: false });
    default: return new THREE.MeshStandardMaterial({ ...base, roughness: 0.85 });
  }
}
const geoCache = {};
const pieceGeo = (s) => (geoCache[s] ||= pieceGeometry(s));
const eyeWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
const eyeBlack = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.2 });
const eyeGeo = new THREE.SphereGeometry(0.1, 16, 12), pupilGeo = new THREE.SphereGeometry(0.05, 12, 8);

function disposeMats(obj) {
  obj.traverse((o) => {
    if (o.geometry?.userData.own) o.geometry.dispose();
    for (const m of [o.material].flat()) {
      if (!m || m === eyeWhite || m === eyeBlack || m.userData.keep) continue;
      if (m.map && !m.map.userData.keep) m.map.dispose();
      m.dispose();
    }
  });
}

// Fills a group with a shape piece (eyes face -Z, its forward direction).
export function fillPiece(group, p, shape, ghost = false) {
  disposeMats(group);
  group.clear();
  const g = pieceGeo(shape), cols = mixColors(p);
  const m = new THREE.Mesh(cols.length > 1 ? mixedGeometry(g, cols) : g, makeMaterial(p, ghost));
  m.castShadow = true;
  group.add(m);
  if (p.finish === 'neon') {
    // soft halo around a neon shape
    const glow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cols[cols.length > 2 ? 1 : 0], transparent: true, opacity: ghost ? 0.12 : 0.22,
      side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.scale.setScalar(1.14);
    group.add(glow);
  }
  if (p.eyes) {
    g.computeBoundingBox();
    const ey = shape === 'prism' ? -0.14 : 0.1;
    for (const sx of [-1, 1]) {
      const z = shape === 'sphere' ? -Math.sqrt(R * R - (0.19 ** 2 + ey ** 2)) : g.boundingBox.min.z;
      const e = new THREE.Mesh(eyeGeo, eyeWhite);
      e.scale.z = 0.5; e.position.set(sx * 0.19, ey, z);
      const pu = new THREE.Mesh(pupilGeo, eyeBlack);
      pu.position.set(sx * 0.19, ey, z - 0.05);
      group.add(e, pu);
    }
  }
}

function labelSprite(text, color) {
  const tex = canvasTex(256, 64, (g) => {
    g.font = '600 30px Fredoka, Nunito, sans-serif';
    const w = Math.min(248, g.measureText(text).width + 44);
    const x = (256 - w) / 2;
    g.fillStyle = 'rgba(16,24,32,.72)';
    g.beginPath(); g.roundRect(x, 8, w, 48, 24); g.fill();
    g.fillStyle = color;
    g.beginPath(); g.arc(x + 20, 32, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.fillText(text, x + 34, 34, w - 44);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(2, 0.5, 1);
  s.renderOrder = 10;
  return s;
}

// marks over villagers: a yellow '!' (errand), a green '?' (finish it), or the '…' speech bubble
const markTexs = {};
function markTex(mark) {
  if (markTexs[mark]) return markTexs[mark];
  if (mark === '…') return (markTexs[mark] = labelSprite('…', '#ffd23f').material.map);
  return (markTexs[mark] = canvasTex(64, 64, (g) => {
    g.fillStyle = mark === '!' ? '#ffd23f' : '#4ade80';
    g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
    g.lineWidth = 4; g.strokeStyle = '#1b2030'; g.stroke();
    g.fillStyle = '#1b2030'; g.font = '900 40px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(mark, 32, 35);
  }));
}
const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName);


// ---------- graphics quality ----------
// Low: sharp-enough pixels, no shadows, fewer effects. Auto picks for the device and steps down if it stutters.
export const GFX = {
  auto: { label: 'Auto', desc: 'Picks for your device, and steps down by itself if the game stutters' },
  low: { label: 'Low', desc: 'Smoothest: lower resolution, no shadows, fewer effects', ratio: 1, shadows: false, map: 0, fx: 0.4, far: 130 },
  medium: { label: 'Medium', desc: 'Balanced: simpler shadows, medium resolution', ratio: 1.5, shadows: true, map: 1024, fx: 0.7, far: 200 },
  high: { label: 'High', desc: 'Best looking: soft shadows, full resolution', ratio: 2, shadows: true, map: 2048, fx: 1, far: 200 },
};
const GFX_KEY = 'shape.gfx';
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;

// ---------- game ----------
export class Game {
  constructor(canvas, ui) {
    this.ui = ui;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;

    const sc = this.scene = new THREE.Scene();
    sc.background = skyTex();
    sc.fog = new THREE.Fog('#cdeefb', 60, 200);
    sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    sc.environmentIntensity = 0.3;

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    sc.add(new THREE.HemisphereLight('#e6f4ff', '#6f8f4f', 1.05));
    const sun = this.sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
    sun.shadow.bias = -0.0005;
    sc.add(sun, sun.target);
    this.gfxPick = (() => { try { return localStorage.getItem(GFX_KEY) || 'auto'; } catch { return 'auto'; } })();
    if (!GFX[this.gfxPick]) this.gfxPick = 'auto';
    this.fps = { t: 0, n: 0, slow: 0, value: 60 };
    // camera: 'third' (behind you, turn with the mouse or a drag) or 'top' (the 2D view from above)
    this.view = (() => { try { return localStorage.getItem('shape.view') || 'third'; } catch { return 'third'; } })();
    if (this.view !== 'top') this.view = 'third';
    // camera zoom: <1 is closer, >1 is further out (both views)
    this.zoom = (() => { try { const z = +localStorage.getItem('shape.zoom'); return z >= ZOOM_MIN && z <= ZOOM_MAX ? z : 1; } catch { return 1; } })();
    this.yaw = 0; this.pitch = 0.42; this.sens = 1;

    this.world = new THREE.Group();
    sc.add(this.world);
    this.playerGroup = new THREE.Group();
    this.pieceGroup = new THREE.Group();
    this.playerGroup.add(this.pieceGroup);
    sc.add(this.playerGroup);

    this.remotes = new Map();
    this.fx = [];
    this.input = { left: false, right: false, up: false, down: false, jump: false, fire: false, run: false, crouch: false };
    this.stick = { x: 0, y: 0 };
    this.tap = {}; // presses since the last step, so quick taps are never missed
    this.profile = { name: 'Player', shape: 'cube', color: '#ff5a5f', finish: 'glossy', eyes: true };
    this.shape = 'cube';
    this.mode = 'idle';
    this.pop = 0; this.shake = 0;
    this.combo = 0; this.comboAt = -99; this.gt = 0;
    this.sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.sparkGeo.userData.keep = true;
    this.sparkMats = new Map();

    this.bindKeys();
    this.applyGfx(this.gfxPick === 'auto' ? (coarse ? 'medium' : 'high') : this.gfxPick);
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.clock = new THREE.Clock();
    this.showroom();
    r.setAnimationLoop(() => this.frame());
  }

  setView(v) {
    this.view = v === 'top' ? 'top' : 'third';
    try { localStorage.setItem('shape.view', this.view); } catch { /* no storage */ }
    if (this.view === 'top' && document.pointerLockElement) document.exitPointerLock();
    this.resize();
  }
  get third() { return this.view === 'third'; }
  setZoom(z, quiet = false) {
    this.zoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
    try { localStorage.setItem('shape.zoom', this.zoom); } catch { /* no storage */ }
    this.ui.onZoom?.(this.zoom, quiet);
  }
  zoomBy(f, quiet) { this.setZoom(this.zoom * f, quiet); }
  // turn the camera (third person)
  turn(dx, dy) {
    this.yaw -= dx * 0.0042 * this.sens;
    this.pitch = Math.max(0.12, Math.min(1.15, this.pitch + dy * 0.003 * this.sens));
  }
  // joystick/keys -> a world direction (rotated by the camera; in 2D yaw stays 0 until you turn it)
  toWorld(ix, iz) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [ix * c + iz * s, -ix * s + iz * c];
  }
  // show worn equipment on the player's piece (rebuilt when gear or shape changes)
  dress() {
    const eq = this.combat?.equip;
    if (!eq) return;
    const sig = this.shape + '|' + Object.values(eq).join(','), old = this.pieceGroup.getObjectByName('gear');
    if (old && sig === this.gearSig) return;
    if (old) this.pieceGroup.remove(old);
    this.gearSig = sig;
    const geo = pieceGeo(this.shape);
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.pieceGroup.add(buildGear(eq, this.shape, geo.boundingBox));
  }
  forward() { return { dx: -Math.sin(this.yaw), dz: -Math.cos(this.yaw) }; }

  // graphics: 'auto', 'low', 'medium' or 'high'
  setGraphics(pick) {
    if (!GFX[pick]) return;
    this.gfxPick = pick;
    try { localStorage.setItem(GFX_KEY, pick); } catch { /* no storage */ }
    this.fps.slow = 0;
    this.applyGfx(pick === 'auto' ? (coarse ? 'medium' : 'high') : pick);
  }
  applyGfx(level) {
    const q = GFX[level], r = this.renderer;
    this.gfx = level; this.fxScale = q.fx;
    r.setPixelRatio(Math.min(devicePixelRatio, q.ratio));
    const shadowsChanged = r.shadowMap.enabled !== q.shadows;
    r.shadowMap.enabled = q.shadows;
    r.shadowMap.type = level === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.sun.castShadow = q.shadows;
    if (q.map && this.sun.shadow.mapSize.x !== q.map) {
      this.sun.shadow.mapSize.set(q.map, q.map);
      this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    }
    this.scene.fog.far = q.far; this.camera.far = q.far + 40; this.camera.updateProjectionMatrix();
    if (shadowsChanged) this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    if (this.butterflies) for (const b of this.butterflies.list) b.g.visible = level !== 'low';
    this.resize();
    this.ui.onGraphics?.(this.gfxPick, level);
  }
  // Auto: if the frame rate stays low, step down one level
  watchFps(raw) {
    const f = this.fps;
    f.t += raw; f.n++;
    if (f.t < 1) return;
    f.value = f.n / f.t; f.t = 0; f.n = 0;
    if (this.gfxPick !== 'auto' || document.hidden || this.mode === 'idle') { f.slow = 0; return; }
    f.slow = f.value < 40 ? f.slow + 1 : 0;
    if (f.slow >= 3 && this.gfx !== 'low') {
      f.slow = 0;
      this.applyGfx(this.gfx === 'high' ? 'medium' : 'low');
      this.ui.onMessage?.('Graphics lowered for smoother play', 'info', 1800);
    }
  }

  resize() {
    const c = this.renderer.domElement, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 0.8;
    this.camera.fov = this.portrait ? 62 : 50;
    this.camera.updateProjectionMatrix();
  }

  bindKeys() {
    addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      const playing = this.mode === 'play' || this.mode === 'countdown';
      let used = false;
      for (const a of MOVES) if (is(a, e.code)) { if (!e.repeat) this.tap[a] = true; this.input[a] = true; used = true; }
      if (used && playing) e.preventDefault();
      if (/^Digit[1-6]$/.test(e.code)) this.morph(SHAPES[+e.code.slice(5) - 1]);
      if (is('prevShape', e.code)) this.cycle(-1);
      if (playing && is('zoomIn', e.code)) { e.preventDefault(); this.zoomBy(1 / 1.15); }
      if (playing && is('zoomOut', e.code)) { e.preventDefault(); this.zoomBy(1.15); }
      if (is('nextShape', e.code)) this.cycle(1);
      const cb = this.combat;
      if (cb && this.mode === 'play' && !this.paused) {
        if (is('skill', e.code) && !e.repeat) cb.skill();
        if (is('reload', e.code)) cb.reload();
        if (is('prevWeapon', e.code)) cb.cycleWeapon(-1);
        if (is('nextWeapon', e.code)) cb.cycleWeapon(1);
        if (is('potion', e.code) && !e.repeat) cb.quickPotion();
        if (is('bomb', e.code) && !e.repeat) { const err = cb.useItem('bomb'); if (err) this.msg(err === 'You have none left' ? 'No bombs. Buy some at the shop' : err, 'bad'); }
      }
      if (cb && !e.repeat && (this.mode === 'play' || this.paused)) {
        if (is('inventory', e.code)) { e.preventDefault(); this.ui.onKey?.('inventory'); }
        if (is('tree', e.code)) { e.preventDefault(); this.ui.onKey?.('tree'); }
        if (is('map', e.code)) { e.preventDefault(); this.ui.onKey?.('map'); }
      }
    });
    addEventListener('keyup', (e) => { for (const a of MOVES) if (is(a, e.code)) this.input[a] = false; });
    // mouse: aim with the pointer, hold the left button to shoot
    const cv = this.renderer.domElement;
    const setMouse = (e) => {
      const r = cv.getBoundingClientRect();
      this.mouseNdc = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
      const cb = this.combat;
      if (cb) Object.assign(cb.mouse, { on: true, x: this.mouseNdc.x, y: this.mouseNdc.y, at: this.t });
    };
    const playing = () => (this.mode === 'play' || this.mode === 'countdown') && !this.paused && this.stage;
    const locked = () => document.pointerLockElement === cv;
    // third person: moving the mouse turns the camera; right click locks the mouse for full turns (right click or Esc frees it)
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        setMouse(e);
        if (this.third && playing() && (e.movementX || e.movementY)) this.turn(e.movementX, e.movementY);
        // 2D view: hold the right button and move to turn the view around you
        else if (!this.third && this.rdrag && playing() && (e.buttons & 2)) {
          this.rdrag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
          if (this.rdrag.moved > 6) this.yaw -= e.movementX * 0.006 * this.sens;
        }
      } else if (this.drag && e.pointerId === this.drag.id && this.third) {
        this.turn((e.clientX - this.drag.x) * 1.5, (e.clientY - this.drag.y) * 1.5);
        this.drag.x = e.clientX; this.drag.y = e.clientY;
      }
    });
    // phones: drag anywhere on the open screen to turn
    // two fingers on the open screen: pinch to zoom
    const touches = new Map(), spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { this.drag = null; this.pinch = spread(); }
      else if (!this.drag && touches.size === 1) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    cv.addEventListener('pointermove', (e) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2 && this.pinch && playing()) { const d = spread(); if (d > 10) { this.zoomBy(this.pinch / d, true); this.pinch = d; } }
    });
    const endDrag = (e) => { touches.delete(e.pointerId); if (touches.size < 2) this.pinch = 0; if (this.drag?.id === e.pointerId) this.drag = null; };
    addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
    document.addEventListener('pointerlockchange', () => {
      if (!locked()) this.unlockedAt = performance.now();
      else if (!this.third) document.exitPointerLock(); // the 2D view never holds the mouse
    });
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (this.third && playing() && e.button === 2) {
        e.preventDefault();
        if (locked()) document.exitPointerLock();
        else { try { cv.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here */ } }
        return;
      }
      if (!this.combat) return;
      setMouse(e);
      if (e.button === 0) this.combat.mouse.down = true;
    });
    // 2D view: a quick right click uses the skill; right click and drag turns the view
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 2 || this.third || !playing()) return;
      e.preventDefault();
      this.rdrag = { moved: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
    });
    cv.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 2 || !this.rdrag) return;
      const tap = this.rdrag.moved <= 6;
      this.rdrag = null;
      if (tap && this.combat && this.mode === 'play' && !this.paused) this.combat.skill();
    });
    cv.addEventListener('contextmenu', (e) => { if (this.combat || this.third) e.preventDefault(); });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && this.combat) this.combat.mouse.down = false; });
    cv.addEventListener('wheel', (e) => {
      if (!playing()) return;
      // the wheel zooms the camera (weapons swap with their keys or by tapping the weapon wheel)
      e.preventDefault();
      this.zoomBy(Math.exp(Math.max(-1, Math.min(1, e.deltaY / 100)) * 0.12), true);
    }, { passive: false });
    addEventListener('blur', () => { for (const k in this.input) this.input[k] = false; this.stick.x = this.stick.y = 0; });
  }

  setInput(name, down) { if (down && !this.input[name]) this.tap[name] = true; this.input[name] = down; }
  setStick(x, y) { this.stick.x = x; this.stick.y = y; }

  cycle(dir) {
    const i = SHAPES.indexOf(this.shape);
    this.morph(SHAPES[(i + dir + SHAPES.length) % SHAPES.length]);
  }

  morph(shape) {
    if (!SHAPES.includes(shape) || shape === this.shape || this.mode === 'showroom' || this.paused) return;
    if (this.isWorld && this.mode !== 'showroom') {
      this.ui.onCharPick?.(shape);
      return;
    }
    if (this.known && !this.known.has(shape)) {
      this.msg(`You haven't learned the ${SHAPE_INFO[shape].label} yet. Find its shrine!`, 'bad');
      return;
    }
    this.shape = shape;
    fillPiece(this.pieceGroup, this.profile, shape);
    this.pop = 1;
    sfx.morph();
    if (this.p && this.mode !== 'showroom') this.sparks(this.feet(0.6), [this.profile.color, '#ffffff'], 18, { speed: 3.5, up: 2.5, life: 0.5 });
    this.ui.onShape?.(shape);
  }

  // Shape Isles: change who you play as (each character keeps its own skill tree)
  switchCharacter(shape) {
    if (!SHAPES.includes(shape) || shape === this.shape) return;
    this.shape = shape;
    this.known = new Set([shape]);
    fillPiece(this.pieceGroup, this.profile, shape);
    this.pop = 1;
    this.combat?.recalc();
    sfx.morph();
    if (this.p) this.sparks(this.feet(0.6), [this.profile.color, '#ffffff'], 24, { speed: 4, up: 3, life: 0.6 });
    this.ui.onShape?.(shape);
  }

  setProfile(p) {
    this.profile = { ...p };
    if (this.mode === 'showroom') this.shape = p.shape;
    fillPiece(this.pieceGroup, this.profile, this.shape);
    this.pop = 1;
  }

  msg(text, kind) { this.ui.onMessage?.(text, kind); }

  // ---------- world building ----------
  clearWorld() {
    if (this.combat) { this.combat.dispose(); this.combat = null; }
    this.world.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.geometry.userData.keep && !Object.values(geoCache).includes(o.geometry)) o.geometry.dispose();
    });
    disposeMats(this.world);
    this.world.clear();
    this.fx = [];
    this.stage = null;
    this.lv = null;
    this.butterflies = new Butterflies(this.world, this.gfx === 'low' ? 0 : 14);
  }

  showroom() {
    this.clearWorld();
    this.mode = 'showroom';
    this.shape = this.profile.shape;
    fillPiece(this.pieceGroup, this.profile, this.shape);
    this.pieceGroup.rotation.set(0, 0, 0);
    this.playerGroup.position.set(0, 0, 0);
    buildShowroomScenery(this.world);
    this.orbit = 0.6;
    this.sun.position.set(8, 16, 10);
    this.sun.target.position.set(0, 0, 0);
  }

  // Arena level. opts: { online, shared (teammates share doors, crates and gems), countdown }
  start(index, opts = {}) {
    this.yaw = 0; this.pitch = 0.42; this.camD = null;
    this.isWorld = false;
    this.known = null;
    this.load(buildStage(index), opts);
    this.countdown = opts.countdown ?? 3;
    this.mode = 'countdown';
  }

  // The open world. save: what startWorld/getSave stored last time (or null for a new game).
  startWorld(save, opts = {}) {
    this.yaw = 0; this.pitch = 0.42; this.camD = null;
    this.isWorld = true;
    this.follower = null; this.npcMarks = {};
    const sv = migrateSave(save || {});
    this.known = new Set([this.profile.shape]);
    this.load(buildWorld(), opts);
    const lv = this.lv;
    this.combat = new Combat(this);
    // restore progress
    if (Array.isArray(sv.crates)) sv.crates.forEach(([r, c, sunk], i) => {
      const cr = lv.crates[i];
      if (!cr) return;
      cr.r = r; cr.c = c; cr.sunk = !!sunk;
      const p = this.center(cr);
      cr.mesh.position.set(p.x, sunk ? -1 : 0.9, p.z);
    });
    for (const k of sv.filled || []) lv.filled.add(k);
    for (const k of sv.pressed || []) lv.pressed.add(k);
    for (const k of sv.gems || []) {
      const i = this.stage.gems.findIndex((g) => key(g.r, g.c) === k);
      if (i >= 0) { lv.gems.add(k); this.gemObjs[i].visible = false; }
    }
    for (const id of sv.shrines || []) lv.shrines.add(String(id));
    for (const k of sv.talked || []) lv.talked.add(k);
    lv.visited = new Set(sv.visited || [this.stage.regionAt(idx(this.p.z), idx(this.p.x))].filter(Boolean));
    if (Number.isFinite(sv.x) && Number.isFinite(sv.z)) lv.region = this.stage.regionAt(idx(sv.z), idx(sv.x));
    lv.crown = !!sv.crown;
    lv.playTime = sv.playTime || 0;
    lv.errands = JSON.parse(JSON.stringify(sv.errands || {}));
    // rescued villagers live in Shape Village; a villager you were escorting waits where they were
    for (const e of ERRANDS) if (e.npc && lv.errands[e.id]?.s >= 3) this.moveNpc(e.npc, WORLD.remap(...e.home));
    for (const e of ERRANDS) if (e.kind === 'escort' && lv.errands[e.id]?.s === 1) this.follower = e.npc;
    if (Array.isArray(sv.check)) lv.check = { r: sv.check[0], c: sv.check[1] };
    if (Number.isFinite(sv.x) && Number.isFinite(sv.z) && !this.isVoid(idx(sv.z), idx(sv.x))) { this.p.x = sv.x; this.p.z = sv.z; }
    this.markFlag();
    this.combat.restore(sv);
    this.camera.position.set(this.p.x, 20, this.p.z + 18);
    this.mode = 'play';
    this.ui.onShape?.(this.shape);
  }

  // Everything needed to continue the adventure later.
  getSave() {
    if (!this.isWorld || !this.lv) return null;
    const lv = this.lv;
    return {
      v: 1, map: WORLD.version, x: +this.p.x.toFixed(2), z: +this.p.z.toFixed(2), check: [lv.check.r, lv.check.c],
      gems: [...lv.gems], shrines: [...lv.shrines], talked: [...lv.talked], visited: [...lv.visited], pressed: [...lv.pressed],
      filled: [...lv.filled], crates: lv.crates.map((k) => [k.r, k.c, k.sunk ? 1 : 0]),
      crown: lv.crown, playTime: Math.round(lv.playTime), errands: lv.errands, ...this.combat?.getSave(),
    };
  }

  load(st, opts) {
    this.clearWorld();
    this.stage = st;
    this.online = !!opts.online;
    this.shared = !!opts.shared;
    this.paused = false;
    buildMapScenery(st, this.world);
    this.lv = {
      crates: st.crates.map((c) => ({ r: c.r, c: c.c, sunk: false, mesh: null, anim: null })),
      filled: new Set(), pressed: new Set(), held: new Set(), gems: new Set(), check: st.start,
      shrines: new Set(), talked: new Set(), visited: new Set(), crown: false, playTime: 0, region: null, near: null,
      hintAt: 0, pushT: 0, open: new Map(),
    };
    this.buildObjects(st);
    this.shape = this.profile.shape;
    fillPiece(this.pieceGroup, this.profile, this.shape);
    const s = this.center(st.start);
    this.p = { x: s.x, z: s.z, y: 0, vx: 0, vz: 0, vy: 0, grounded: true, jumpLock: false, stun: 0, face: Math.PI, walk: 0 };
    this.pieceGroup.rotation.set(0, Math.PI, 0);
    this.t = 0;
    this.lastCount = null;
    this.hudTimer = 0; this.netTimer = 0;
    this.camera.position.set(s.x, 20, s.z + 18);
    this.ui.onShape?.(this.shape);
  }

  center({ r, c }) { return { x: c * CELL, z: r * CELL }; }

  buildObjects(st) {
    const M = mats(), lv = this.lv, W = this.world;
    const at = (cell, y = 0) => { const p = this.center(cell); return new THREE.Vector3(p.x, y, p.z); };
    const rotFor = (cell) => (cell.axis === 'x' ? Math.PI / 2 : 0);

    // shape gates: a block wall in the shape's colour with a shaped hole
    this.gateObjs = st.gates.map((g) => {
      const grp = new THREE.Group();
      const wall = new THREE.Mesh(
        new THREE.ExtrudeGeometry(wallShape(g.shape, CELL, CELL, HOLE_Y), { depth: CELL * 0.6, bevelEnabled: false, curveSegments: 24 }),
        new THREE.MeshStandardMaterial({ map: M.blockTex, color: SHAPE_INFO[g.shape].color, roughness: 0.75 }));
      wall.position.z = -CELL * 0.3;
      wall.castShadow = wall.receiveShadow = true;
      const frame = new THREE.Mesh(
        new THREE.ExtrudeGeometry(frameShape(g.shape, HOLE_Y), { depth: CELL * 0.65, bevelEnabled: false, curveSegments: 24 }),
        new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.6 }));
      frame.position.z = -CELL * 0.325;
      grp.add(wall, frame);
      grp.position.copy(at(g));
      grp.rotation.y = rotFor(g);
      W.add(grp);
      return grp;
    });

    // doors (B buttons open D doors; P plates hold H doors open)
    const doorMat = (color) => new THREE.MeshStandardMaterial({ map: M.blockTex, color, roughness: 0.6 });
    const mkDoor = (cell, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(CELL, CELL, CELL * 0.5), doorMat(color));
      m.position.copy(at(cell, CELL / 2));
      m.rotation.y = rotFor(cell);
      m.castShadow = m.receiveShadow = true;
      W.add(m);
      return m;
    };
    this.doorObjs = [...st.doors.map((d) => ({ d, m: mkDoor(d, '#e86a3a') })), ...st.holds.map((d) => ({ d, m: mkDoor(d, '#3a86ff') }))];
    this.buttonObjs = st.buttons.map((b) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.3, 24), new THREE.MeshStandardMaterial({ color: '#e86a3a', roughness: 0.4 }));
      m.position.copy(at(b, 0.15));
      m.castShadow = true;
      W.add(m);
      return m;
    });
    this.plateObjs = st.plates.map((pl) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 1.5), new THREE.MeshStandardMaterial({ color: '#3a86ff', roughness: 0.4 }));
      m.position.copy(at(pl, 0.08));
      m.receiveShadow = true;
      W.add(m);
      return m;
    });

    // crates
    for (const cr of lv.crates) {
      cr.mesh = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), M.crate);
      cr.mesh.position.copy(at(cr, 0.9));
      cr.mesh.castShadow = cr.mesh.receiveShadow = true;
      W.add(cr.mesh);
    }

    // gems
    const gemGeo = new THREE.OctahedronGeometry(0.4, 0);
    this.gemObjs = st.gems.map((g, i) => {
      const m = new THREE.Mesh(gemGeo, new THREE.MeshStandardMaterial({ color: ['#2ee6d6', '#ff4fa3', '#ffd23f'][i % 3], emissive: ['#0fb5a8', '#d6337f', '#e0a400'][i % 3], emissiveIntensity: 0.5, roughness: 0.2, flatShading: true }));
      m.scale.y = 1.4;
      m.position.copy(at(g, 0.9));
      m.castShadow = true;
      m.userData.cell = g;
      W.add(m);
      return m;
    });

    // checkpoint flags
    this.flagObjs = st.checks.map((cp) => {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#f6f3ec' }));
      pole.position.set(-0.6, 1.1, -0.6);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
      cloth.position.set(-0.15, 1.85, -0.6);
      grp.add(pole, cloth);
      grp.position.copy(at(cp));
      grp.userData = { cell: cp, cloth };
      grp.traverse((o) => { o.castShadow = true; });
      W.add(grp);
      return grp;
    });

    // spikes
    // one mesh for the nine tips of a spike tile, and one shared plate (big spike fields stay cheap to draw)
    const tipsGeo = mergeGeometries([...Array(9)].map((_, i) => new THREE.ConeGeometry(0.22, 0.7, 6).translate(((i % 3) - 1) * 0.6, 0.35, (Math.floor(i / 3) - 1) * 0.6)));
    const spikeMat = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.6, roughness: 0.3 });
    const plateGeo = new THREE.BoxGeometry(1.9, 0.08, 1.9), plateMat = new THREE.MeshStandardMaterial({ color: '#6b6359', roughness: 0.8 });
    this.spikeObjs = st.spikes.map((sp) => {
      const base = new THREE.Mesh(plateGeo, plateMat);
      base.position.copy(at(sp, 0.04));
      base.receiveShadow = true;
      const tips = new THREE.Mesh(tipsGeo, spikeMat);
      tips.castShadow = true;
      tips.position.copy(at(sp, -0.6));
      W.add(base, tips);
      return { tips, cell: sp };
    });

    // rolling boulders
    this.moverObjs = st.movers.map((mv) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(BOULDER_R, 1), M.rock);
      m.castShadow = true;
      W.add(m);
      return m;
    });

    // shrines: a stone pedestal with the shape it teaches floating in a beam of light
    this.shrineObjs = st.shrines.map((sh) => {
      const grp = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.7 }));
      ped.position.y = 0.25;
      ped.castShadow = ped.receiveShadow = true;
      const icon = new THREE.Group();
      fillPiece(icon, { color: SHAPE_INFO[sh.shape].color, finish: 'neon', eyes: false }, sh.shape);
      icon.position.y = 1.5;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 4, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: SHAPE_INFO[sh.shape].color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 2;
      grp.add(ped, icon, beam);
      grp.position.copy(at(sh));
      grp.userData = { icon, beam, sh };
      W.add(grp);
      return grp;
    });

    // villagers: friendly shapes you can talk to
    const villagerColors = ['#ffb703', '#8ac926', '#ff4fa3', '#3a86ff', '#1fb5a8', '#fb8500', '#c77dff', '#ff5a5f'];
    this.npcObjs = st.npcs.map((n, i) => {
      const grp = new THREE.Group(), body = new THREE.Group();
      n.look = { color: villagerColors[i % villagerColors.length], shape: SHAPES[(i * 5 + 1) % SHAPES.length] };
      n.obj = grp;
      fillPiece(body, { ...n.look, finish: 'matte', eyes: true }, n.look.shape);
      body.position.y = R;
      const bubble = labelSprite('…', '#ffd23f');
      bubble.position.y = 2;
      bubble.scale.set(1.2, 0.3, 1);
      grp.add(body, bubble);
      grp.position.copy(at(n));
      grp.userData = { body, bubble, n };
      W.add(grp);
      return grp;
    });

    // cottages
    const wallM = new THREE.MeshStandardMaterial({ map: M.blockTex, color: '#fff3dc', roughness: 0.8 });
    const roofM = new THREE.MeshStandardMaterial({ color: '#d9534f', roughness: 0.6, flatShading: true });
    const doorM = new THREE.MeshStandardMaterial({ color: '#7a4a28' });
    for (const h of st.houses) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), wallM);
      body.position.y = 0.7;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.1, 4), roofM);
      roof.position.y = 1.95; roof.rotation.y = Math.PI / 4;
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.8), doorM);
      door.position.set(0, 0.4, 0.91);
      grp.add(body, roof, door);
      grp.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      grp.position.copy(at(h));
      W.add(grp);
    }

    // star doors (only the Star opens them) and low bars (only a sliding Ball fits under)
    this.starDoorObjs = st.starDoors.map((d) => {
      const grp = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(CELL, CELL * 1.1, CELL * 0.4), new THREE.MeshStandardMaterial({ map: M.blockTex, color: '#ffd23f', roughness: 0.5, metalness: 0.3 }));
      slab.position.y = CELL * 0.55;
      const star = new THREE.Mesh(pieceGeo('star'), new THREE.MeshStandardMaterial({ color: SHAPE_INFO.star.color, emissive: SHAPE_INFO.star.color, emissiveIntensity: 0.7 }));
      star.scale.setScalar(0.55); star.position.set(0, CELL * 0.6, CELL * 0.22);
      const star2 = star.clone(); star2.position.z = -CELL * 0.22;
      const door = new THREE.Group(); door.add(slab, star, star2);
      door.traverse((o) => { o.castShadow = true; });
      grp.add(door);
      grp.position.copy(at(d));
      grp.rotation.y = rotFor(d);
      W.add(grp);
      return { d, door, open: 0 };
    });
    const barMat = new THREE.MeshStandardMaterial({ color: '#7a4a28', roughness: 0.7 }), stripe = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.5 });
    for (const b of st.bars) {
      const grp = new THREE.Group();
      const log = new THREE.Mesh(new THREE.BoxGeometry(CELL, 0.9, 0.5), barMat); log.position.y = 1.55;
      for (let i = -1; i <= 1; i += 2) { const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.92, 0.52), stripe); s2.position.set(i * 0.5, 1.55, 0); grp.add(s2); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(CELL, 0.6, CELL * 0.6), new THREE.MeshStandardMaterial({ map: M.blockTex, color: '#5c8a3a' })); top.position.y = 2.3;
      grp.add(log, top);
      grp.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      grp.position.copy(at(b));
      grp.rotation.y = rotFor(b);
      W.add(grp);
    }

    // exit portal / crown
    this.portalObjs = st.finish.map((f) => {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.12, 12, 40), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb703', emissiveIntensity: 0.8 }));
      ring.position.y = 1.2;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 1.5;
      grp.add(ring, beam);
      grp.position.copy(at(f));
      grp.userData.ring = ring;
      W.add(grp);
      return grp;
    });
  }

  // ---------- level rules ----------
  crateAt(r, c) { return this.lv.crates.find((k) => !k.sunk && k.r === r && k.c === c); }
  isVoid(r, c) { return this.stage.at(r, c) === ' ' && !this.lv.filled.has(key(r, c)); }
  spikeUp(cell) { return (this.t + cell.r * 0.35 + cell.c * 0.12) % SPIKE_PERIOD < SPIKE_UP; }

  moverPos(mv) {
    const L = (mv.to - mv.from) * CELL;
    let d = 0;
    if (L > 0) {
      const u = (this.t * BOULDER_SPEED + -mv.from * CELL) % (2 * L);
      d = (u < L ? u : 2 * L - u) + mv.from * CELL;
    }
    const base = this.center(mv);
    return mv.axis === 'x' ? { x: base.x + d, z: base.z, dir: 1 } : { x: base.x, z: base.z + d, dir: 1 };
  }

  // Shape Isles: you play one character. Each shrine gives a seal, and a seal lets any character
  // through that shape's gates (and, for the Star and Ball, star doors and low bars).
  hasSeal(shape) {
    if (!this.isWorld) return false;
    return shape === 'cube' || [...(this.lv?.shrines || [])].some((id) => SHRINES[id] === shape);
  }
  canPass(shape) { return this.shape === shape || this.hasSeal(shape); }

  // What stops the player entering cell (r,c)? false when free.
  blocker(r, c) {
    const ch = this.stage.at(r, c), lv = this.lv;
    if (ch === '~') return false; // ponds: you can wade in
    if (SOLID.has(ch)) return 'wall';
    if (this.crateAt(r, c)) return 'crate';
    if (GATES[ch]) return !this.canPass(GATES[ch]) ? 'gate' : this.p.y > 0.45 ? 'wall' : false;
    if ((ch === 'D' || ch === 'H') && !this.doorOpen(r, c)) return 'wall';
    if (ch === 'Y') return !this.canPass('star') ? 'star' : this.p.y > 0.45 ? 'wall' : false;
    // low bars: the Ball slides under; with the Ball seal any character's slide crush fits too
    if (ch === '=') return this.p.slide > 0 || (this.p.crush > 0 && this.hasSeal('sphere')) ? false : 'bar';
    return false;
  }

  doorOpen(r, c) {
    const d = this.stage.doorAt.get(key(r, c));
    if (!d) return true;
    return d.kind === 'D' ? this.lv.pressed.has(d.link) : this.lv.held.has(d.link);
  }

  cellsUnder(x, z) {
    const out = [];
    for (let r = idx(z - PR); r <= idx(z + PR); r++) for (let c = idx(x - PR); c <= idx(x + PR); c++) out.push([r, c]);
    return out;
  }

  // Move along one axis; returns what blocked us (or null).
  moveAxis(axis, delta) {
    if (!delta) return null;
    const p = this.p;
    const nx = axis === 'x' ? p.x + delta : p.x, nz = axis === 'z' ? p.z + delta : p.z;
    const inside = new Set(this.cellsUnder(p.x, p.z).map(([r, c]) => key(r, c)));
    for (const [r, c] of this.cellsUnder(nx, nz)) {
      if (inside.has(key(r, c))) continue; // already overlapping it: let the player walk out
      const b = this.blocker(r, c);
      if (b) return { r, c, b };
    }
    p.x = nx; p.z = nz;
    return null;
  }

  tryPush(cr, dr, dc, remote = false) {
    if (cr.anim) return false;
    const tr = cr.r + dr, tc = cr.c + dc, ch = this.stage.at(tr, tc), lv = this.lv;
    const fills = this.isVoid(tr, tc);
    if (!fills && (SOLID.has(ch) || GATES[ch] || this.crateAt(tr, tc) || ((ch === 'D' || ch === 'H') && !this.doorOpen(tr, tc)))) return false;
    const from = [cr.r, cr.c];
    cr.anim = { from: cr.mesh.position.clone(), t: 0, sink: fills };
    cr.r = tr; cr.c = tc;
    if (fills) { cr.sunk = true; lv.filled.add(key(tr, tc)); this.ui.onSave?.(); }
    if (!remote) {
      sfx.push?.();
      if (this.combat) { this.combat.stats.shoves++; this.ui.onSave?.(); }
      if (fills) this.msg('Crate bridge!', 'good');
      if (this.shared) this.ui.onAct?.({ a: 'push', f: from, to: [tr, tc] });
    }
    return true;
  }

  press(r, c, remote = false) {
    const k = key(r, c);
    if (this.lv.pressed.has(k)) return;
    this.lv.pressed.add(k);
    if (!remote) {
      sfx.pass();
      this.msg('Click! A door opened', 'good');
      if (this.shared) this.ui.onAct?.({ a: 'button', b: [r, c] });
      this.ui.onSave?.();
    }
  }

  collectGem(i, remote = false) {
    const g = this.stage.gems[i], k = key(g.r, g.c);
    if (this.lv.gems.has(k)) return;
    this.lv.gems.add(k);
    const m = this.gemObjs[i];
    m.visible = false;
    this.burst(m.position, '#ffffff');
    this.sparks(m.position, ['#7ff7ff', '#ffffff', '#4cc9f0', '#ffd23f'], 22, { speed: 4, up: 5, life: 0.8 });
    if (!remote) {
      this.combo = this.gt - this.comboAt < 4 ? this.combo + 1 : 1;
      this.comboAt = this.gt;
      sfx.gem?.(this.combo);
      this.pop = Math.max(this.pop, 0.6);
      this.ui.onGem?.({ combo: this.combo, at: this.screenPos(m.position) });
      if (this.shared) this.ui.onAct?.({ a: 'gem', i });
      this.ui.onSave?.();
    }
  }

  // actions from teammates in a shared (team) world
  applyAct(a) {
    if (!this.lv) return;
    if (a.a === 'button' && Array.isArray(a.b)) this.press(a.b[0], a.b[1], true);
    else if (a.a === 'gem' && this.stage.gems[a.i]) this.collectGem(a.i, true);
    else if (a.a === 'push' && Array.isArray(a.f) && Array.isArray(a.to)) {
      const cr = this.crateAt(a.f[0], a.f[1]);
      if (cr) { cr.anim = null; this.tryPush(cr, a.to[0] - a.f[0], a.to[1] - a.f[1], true); }
    }
  }

  markFlag() {
    const ck = this.lv.check;
    for (const f of this.flagObjs) f.userData.cloth.material.color.set(f.userData.cell.r === ck.r && f.userData.cell.c === ck.c ? '#ff5a5f' : '#ffffff');
  }

  // talk to a nearby villager (E key / Talk button)
  interact() {
    const n = this.lv?.near;
    if (!n || this.paused) return;
    this.ui.onTalk?.(n);
    this.lv.talked.add(key(n.r, n.c));
    this.ui.onSave?.();
  }

  // ---------- villagers (errands) ----------
  npc(id) { return this.stage?.npcs.find((n) => n.id === id); }
  moveNpc(id, [r, c]) {
    const n = this.npc(id);
    if (!n?.obj) return;
    const cc = this.center({ r, c });
    n.obj.position.set(cc.x, 0, cc.z);
  }
  setFollower(id) {
    this.follower = id;
    if (id && this.lv) this.lv.near = null;
  }

  claimShrine(sh) {
    const lv = this.lv;
    lv.shrines.add(sh.id);
    const learned = true; // a new seal
    sfx.fanfare?.();
    this.pop = 1;
    this.shake = 0.25;
    this.celebrate(90);
    this.ui.onShrine?.(sh.shape, learned);
    this.ui.onShape?.(this.shape);
    this.ui.onSave?.();
  }

  respawn(why) {
    const p = this.p, c = this.center(this.lv.check);
    p.x = c.x; p.z = c.z; p.y = 0; p.vx = p.vz = p.vy = 0; p.stun = 0.5; p.grounded = true; p.slide = 0;
    p.crush = 0; p.pound = false; p.long = false; p.dj = false;
    this.shake = 0.35;
    this.pop = 1;
    sfx.crash();
    this.msg(why, 'bad');
  }

  step(dt) {
    const p = this.p, st = this.stage, lv = this.lv, inp = this.input;

    // input -> velocity (camera looks north, so "up" is -z)
    let ix = (inp.right ? 1 : 0) - (inp.left ? 1 : 0) + this.stick.x;
    let iz = (inp.down ? 1 : 0) - (inp.up ? 1 : 0) + this.stick.y;
    if (this.paused) ix = iz = 0;
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    [ix, iz] = this.toWorld(ix, iz);
    if (p.stun > 0) { p.stun -= dt; ix = iz = 0; }
    const touchRun = Math.hypot(this.stick.x, this.stick.y) > 0.95;
    const spd = SPEED * ((inp.run || touchRun) && !this.paused ? RUN : 1) * (1 + (this.combat?.mod.speed || 0)) * (p.wet ? 0.6 : 1);
    const k = Math.min(1, dt * (p.long ? 1.5 : 14));
    if (p.pound) { p.vx = 0; p.vz = 0; }
    else {
      p.vx += (ix * spd - p.vx) * k;
      p.vz += (iz * spd - p.vz) * k;
    }
    if (p.crush > 0) {
      p.crush -= dt;
      p.vx = p.cdx * 12; p.vz = p.cdz * 12;
      if (Math.random() < 0.6) this.sparks(this.feet(0.1), ['#ffffff', '#e8e2d0'], 1, { speed: 1.5, up: 1, life: 0.3, gravity: 2 });
    }
    if (spd > SPEED && p.grounded && Math.hypot(p.vx, p.vz) > SPEED * 1.2 && Math.random() < dt * 12) this.sparks(this.feet(0.05), ['#ffffff', '#e8e2d0'], 1, { speed: 1, up: 0.8, life: 0.3, gravity: 2 });
    if (len > 0.15 && !(this.combat?.aimHold > 0)) p.face = Math.atan2(-ix, -iz);
    if (p.slide > 0) {
      p.slide -= dt;
      p.vx = p.sdx * 15; p.vz = p.sdz * 15;
      if (Math.random() < 0.5) this.sparks(this.feet(0.1), ['#ffffff', '#e8e2d0'], 1, { speed: 1, up: 1, life: 0.3, gravity: 2 });
    }

    // horizontal movement with collisions
    let pushing = false;
    for (const axis of ['x', 'z']) {
      const v = axis === 'x' ? p.vx : p.vz;
      const hit = this.moveAxis(axis, v * dt);
      if (!hit) continue;
      if (axis === 'x') p.vx = 0; else p.vz = 0;
      const want = axis === 'x' ? ix : iz;
      if (hit.b === 'crate' && Math.abs(want) > 0.5 && this.shape !== 'cube' && !this.isWorld) {
        if (this.t > lv.hintAt) { lv.hintAt = this.t + 1.6; this.msg('Only the Cube can shove crates', 'bad'); this.ui.onNeed?.('cube'); }
      } else if (hit.b === 'crate' && Math.abs(want) > 0.5) {
        const cr = this.crateAt(hit.r, hit.c), cc = this.center(cr);
        const off = axis === 'x' ? Math.abs(p.z - cc.z) : Math.abs(p.x - cc.x);
        if (off < 0.8) {
          pushing = true;
          lv.pushT += dt;
          if (lv.pushT > 0.15) {
            const s = Math.sign(want);
            if (this.tryPush(cr, axis === 'z' ? s : 0, axis === 'x' ? s : 0)) lv.pushT = -0.1;
          }
        }
      } else if ((hit.b === 'star' || hit.b === 'bar') && this.t > lv.hintAt) {
        lv.hintAt = this.t + 1.6;
        this.msg(hit.b === 'star' ? (this.isWorld ? 'A star door: it opens for the Star, or with the Star seal' : 'A star door: only the Star can open it')
          : this.shape === 'sphere' ? 'Too low! Press F to slide under'
          : this.isWorld ? (this.hasSeal('sphere') ? 'Too low! Run and crouch to slide crush under it' : 'Too low! The Ball seal lets you slide crush under it')
          : 'Too low! Only a sliding Ball fits under', 'bad');
        this.ui.onNeed?.(hit.b === 'star' ? 'star' : 'sphere');
      } else if (hit.b === 'gate' && this.t > lv.hintAt) {
        lv.hintAt = this.t + 1.6;
        const gl = SHAPE_INFO[GATES[st.at(hit.r, hit.c)]].label;
        this.msg(this.isWorld ? `A ${gl} gate: earn the ${gl} seal at its shrine to pass` : `Morph into a ${gl} to fit`, 'bad');
        this.ui.onNeed?.(GATES[st.at(hit.r, hit.c)]);
      }
    }
    if (!pushing) lv.pushT = 0;
    // gently centre the player in a gate's opening while passing through
    const r0 = idx(p.z), c0 = idx(p.x), here = st.at(r0, c0);
    if (GATES[here] || here === 'D' || here === 'H' || here === 'Y' || here === '=') {
      const g = st.gates.find((q) => q.r === r0 && q.c === c0) || st.doorAt.get(key(r0, c0)) ||
        st.starDoors.find((q) => q.r === r0 && q.c === c0) || st.bars.find((q) => q.r === r0 && q.c === c0);
      const cc = this.center({ r: r0, c: c0 });
      if (g?.axis === 'z') p.x += (cc.x - p.x) * Math.min(1, dt * 8);
      else p.z += (cc.z - p.z) * Math.min(1, dt * 8);
    }

    // jumping and falling
    // jumping: run + jump = long jump; jump again in the air = double jump (Shape Isles)
    const moves = !!this.combat, cb = this.combat;
    const pressed = ((inp.jump && !p.jumpLock) || this.tap.jump) && !this.paused;
    if (pressed && p.grounded) {
      const sp = Math.hypot(p.vx, p.vz);
      if (moves && (inp.run || touchRun) && sp > SPEED * 1.2) {
        p.vy = JUMP * 0.78; p.vx = (p.vx / sp) * 13.5; p.vz = (p.vz / sp) * 13.5; p.long = true;
        sfx.longjump?.(); cb.stats.longjumps = (cb.stats.longjumps || 0) + 1;
        this.sparks(this.feet(0.05), ['#ffffff', '#ffd23f'], 12, { speed: 3, up: 1, life: 0.4, gravity: 2 });
      } else { p.vy = JUMP * (1 + (cb?.mod.jump || 0)); sfx.jump(); this.sparks(this.feet(0.05), ['#ffffff', '#e8e2d0'], 6, { speed: 1.6, up: 0.8, life: 0.35, gravity: 2 }); }
      p.grounded = false; p.jumpLock = true;
    } else if (pressed && moves && !p.grounded && !p.dj && !p.pound && p.y > -1.5) {
      p.vy = JUMP * 0.95 * (1 + (cb?.mod.jump || 0)); p.dj = true; p.jumpLock = true; this.pop = 0.6;
      sfx.djump?.(); cb.stats.djumps = (cb.stats.djumps || 0) + 1;
      this.burst(this.feet(0.1), '#ffffff');
      this.sparks(this.feet(0.1), ['#ffffff', '#7fdcff'], 10, { speed: 2.5, up: -1, life: 0.4, gravity: 2 });
    }
    if (!inp.jump) p.jumpLock = false;
    // crouch: on the ground = slide crush, in the air = ground pound
    if (((inp.crouch && !p.crouchLock) || this.tap.crouch) && moves && !this.paused) {
      p.crouchLock = true;
      if (!p.grounded && p.y > 0.5 && !p.pound) { p.pound = true; p.long = false; p.vy = -32; sfx.poundStart?.(); }
      else if (p.grounded && !(p.crush > 0) && !(cb.cds.crush > 0)) {
        let dx = p.vx, dz = p.vz, l = Math.hypot(dx, dz);
        if (l < 1) { dx = -Math.sin(p.face); dz = -Math.cos(p.face); l = 1; }
        p.cdx = dx / l; p.cdz = dz / l; p.crush = 0.42; p.face = Math.atan2(-p.cdx, -p.cdz);
        cb.cds.crush = 0.9; cb.crushId = (cb.crushId || 0) + 1;
        sfx.crush?.();
      }
    }
    if (!inp.crouch) p.crouchLock = false;
    this.tap = {};
    const prevY = p.y;
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    const supported = !this.isVoid(r0, c0);
    // in a pond you stand lower, half under the water; walking out steps you back up
    const water = here === '~', floor = water ? -WADE : 0;
    if (supported && p.y <= floor && (p.y > floor - 0.6 || prevY >= floor - 0.01 || (p.wet && !water && p.y > -WADE - 0.5))) {
      if (!p.grounded && p.vy < -5) { this.pop = -0.5; this.sparks(this.feet(0.05), ['#ffffff', '#e8e2d0', '#d8cfb4'], 10, { speed: 2.4, up: 0.9, life: 0.4, gravity: 2 }); }
      if (p.pound) { p.pound = false; cb?.groundPound(); }
      p.y = floor; p.vy = 0; p.grounded = true; p.long = false; p.dj = false;
    } else p.grounded = false;
    const wet = water && p.y < -0.05;
    if (wet && !p.wet) {
      sfx.splash?.();
      this.sparks(this.feet(WADE), ['#bfeaff', '#ffffff', '#4cc3ff'], 18, { speed: 3, up: 4, life: 0.6 });
      if (this.combat && !lv.swam) { lv.swam = true; this.msg('Splash! Water slows you down', 'info'); }
    }
    if (wet && Math.hypot(p.vx, p.vz) > 1 && Math.random() < dt * 10) this.sparks(this.feet(WADE), ['#ffffff', '#bfeaff'], 1, { speed: 1.2, up: 1.2, life: 0.4, gravity: 3 });
    p.wet = wet;
    if (p.y < -6) return this.respawn('Whoops! Press Space to jump gaps');

    // things you touch
    const low = p.y < 0.5;
    const inSpecial = here === 'Y' || here === '=' ? here + key(r0, c0) : null;
    if (inSpecial && inSpecial !== lv.inSpecial && this.combat) {
      if (here === '=') { this.combat.stats.bars++; this.msg('Slid under!', 'good'); }
      else { this.combat.stats.stardoors++; this.msg('The star door opens for you', 'good'); }
      this.ui.onSave?.();
    }
    lv.inSpecial = inSpecial;
    if (low && here === 'B') this.press(r0, c0);
    if (here === 'C' && (lv.check.r !== r0 || lv.check.c !== c0)) {
      lv.check = { r: r0, c: c0 };
      this.markFlag();
      sfx.pass();
      this.sparks(this.feet(1), ['#ff5a5f', '#ffffff', '#ffd23f'], 30, { speed: 3.5, up: 6, life: 1 });
      this.msg('Checkpoint!', 'good');
      this.ui.onSave?.();
    }
    if (this.isWorld) {
      const sh = st.shrines.find((q) => q.r === r0 && q.c === c0);
      if (sh && !lv.shrines.has(sh.id)) this.claimShrine(sh);
      // villagers within reach
      let near = null;
      for (const n of st.npcs) { const o = n.obj?.position || this.center(n); if (Math.hypot(o.x - p.x, o.z - p.z) < 2.6) near = n; }
      if (near !== lv.near) { lv.near = near; this.ui.onNear?.(!!near); }
      const reg = st.regionAt(r0, c0);
      if (reg && reg !== lv.region) {
        lv.region = reg;
        if (!lv.visited.has(reg)) { lv.visited.add(reg); sfx.discover?.(); this.ui.onDiscover?.(reg); this.ui.onSave?.(); }
        else this.ui.onRegion?.(reg);
      }
    }
    st.gems.forEach((g, i) => {
      const c = this.center(g);
      if (!lv.gems.has(key(g.r, g.c)) && Math.hypot(p.x - c.x, p.z - c.z) < 0.95 && p.y < 1.6) this.collectGem(i);
    });
    if (low && here === '^' && this.spikeUp({ r: r0, c: c0 })) {
      if (!this.combat) return this.respawn('Ouch! Time the spikes');
      const cc = this.center({ r: r0, c: c0 });
      if (this.combat.hurt(22, cc.x - p.vx * 0.1, cc.z - p.vz * 0.1, 'Spikes')) this.msg('Ouch! Time the spikes', 'bad');
    }
    for (const mv of st.movers) {
      const m = this.moverPos(mv);
      if (Math.hypot(p.x - m.x, p.z - m.z) < BOULDER_R + 0.45 && p.y < 1.2) {
        if (!this.combat) return this.respawn('Bonk! Dodge the boulders');
        if (this.combat.hurt(30, m.x, m.z, 'Boulder')) this.msg('Bonk! Dodge the boulders', 'bad');
      }
    }
    if (this.combat && !this.paused) this.combat.update(dt);
    if (here === 'F') {
      if (this.isWorld) {
        if (!lv.crown) { lv.crown = true; sfx.fanfare?.(); this.celebrate(160); this.shake = 0.3; this.ui.onCrown?.({ gems: lv.gems.size, total: st.gems.length, time: lv.playTime }); this.ui.onSave?.(); }
      } else {
        this.mode = 'done';
        sfx.finish();
        this.celebrate(120);
        this.ui.onFinish?.({ time: this.t, index: st.index, gems: lv.gems.size, total: st.gems.length });
      }
    }
  }

  // plates are held by a crate, by you, or (in a shared team world) by a teammate
  updateHeld() {
    const st = this.stage, lv = this.lv;
    const on = (x, z, pl) => idx(z) === pl.r && idx(x) === pl.c;
    lv.held = new Set(st.plates.filter((pl) =>
      lv.crates.some((k) => !k.sunk && k.r === pl.r && k.c === pl.c) ||
      (this.p && on(this.p.x, this.p.z, pl)) ||
      (this.shared && [...this.remotes.values()].some((rm) => rm.has && on(rm.target.x, rm.target.z, pl)))).map((pl) => key(pl.r, pl.c)));
  }

  feet(y = 0) { return new THREE.Vector3(this.p.x, this.p.y + y, this.p.z); }

  // little cubes that fly out and fall: gems, morphs, landings, confetti
  sparks(pos, colors, n, { speed = 4, up = 4, life = 0.8, gravity = 14, size = 1 } = {}) {
    n = Math.max(1, Math.round(n * (this.fxScale ?? 1)));
    if (this.fx.length > 500 * (this.fxScale ?? 1)) return;
    for (let i = 0; i < n; i++) {
      const col = colors[i % colors.length];
      let mat = this.sparkMats.get(col);
      if (!mat) { mat = new THREE.MeshBasicMaterial({ color: col, transparent: true }); mat.userData.keep = true; this.sparkMats.set(col, mat); }
      const m = new THREE.Mesh(this.sparkGeo, mat);
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
      m.position.copy(pos);
      m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.world.add(m);
      this.fx.push({ m, spark: true, life: life * (0.7 + Math.random() * 0.5), max: life, g: gravity,
        v: new THREE.Vector3(Math.cos(a) * s, up * (0.5 + Math.random() * 0.7), Math.sin(a) * s) });
    }
  }
  celebrate(n = 120) {
    if (!this.p) return;
    this.sparks(this.feet(1.2), ['#ff5a5f', '#ffd23f', '#1fb5a8', '#3a86ff', '#c77dff', '#ffffff'], n, { speed: 6, up: 10, life: 1.8, gravity: 12, size: 1.3 });
  }
  screenPos(v) {
    const q = v.clone().project(this.camera), r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
  }

  burst(pos, color = '#ffffff') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos);
    m.rotation.x = Math.PI / 2;
    this.world.add(m);
    this.fx.push({ m, life: 0.5 });
  }

  // ---------- remote players ----------
  addRemote(id, info) {
    this.removeRemote(id);
    const g = new THREE.Group(), piece = new THREE.Group();
    piece.position.y = R;
    g.add(piece);
    fillPiece(piece, info.profile, info.profile.shape, true);
    const color = info.team === 'red' ? '#ff5a5f' : info.team === 'blue' ? '#3a86ff' : info.profile.color;
    const lab = labelSprite(info.name, color);
    lab.position.y = 2.1;
    g.add(lab);
    g.visible = false;
    this.scene.add(g);
    this.remotes.set(id, { g, piece, profile: info.profile, shape: info.profile.shape, target: new THREE.Vector3(), has: false });
  }

  updateRemote(id, [x, z, y, si]) {
    const r = this.remotes.get(id);
    if (!r) return;
    const dx = x - r.target.x, dz = z - r.target.z;
    if (r.has && Math.hypot(dx, dz) > 0.05) r.piece.rotation.y = Math.atan2(-dx, -dz);
    r.target.set(x, y, z);
    if (!r.has) { r.g.position.copy(r.target); r.has = true; r.g.visible = true; }
    const sh = SHAPES[si];
    if (sh && sh !== r.shape) { r.shape = sh; fillPiece(r.piece, r.profile, sh, true); }
  }

  removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    disposeMats(r.g);
    this.scene.remove(r.g);
    this.remotes.delete(id);
  }

  clearRemotes() { for (const id of [...this.remotes.keys()]) this.removeRemote(id); }

  // ---------- frame loop ----------
  animateLevel(dt) {
    const lv = this.lv, st = this.stage, t = this.t, now = this.clock.elapsedTime;
    this.updateHeld();
    for (const { d, m } of this.doorObjs) {
      const k = key(d.r, d.c), shut = this.doorOpen(d.r, d.c) ? 0 : 1;
      const v = (lv.open.get(k) ?? shut) + (shut - (lv.open.get(k) ?? shut)) * Math.min(1, dt * 5);
      lv.open.set(k, v);
      m.position.y = CELL / 2 - (1 - v) * (CELL + 0.05);
    }
    st.buttons.forEach((b, i) => { const on = lv.pressed.has(key(b.r, b.c)), m = this.buttonObjs[i]; m.scale.y = on ? 0.3 : 1; m.position.y = on ? 0.05 : 0.15; });
    st.plates.forEach((pl, i) => { this.plateObjs[i].position.y = lv.held.has(key(pl.r, pl.c)) ? 0.02 : 0.08; });
    for (const g of this.shrineObjs) {
      const done = lv.shrines.has(g.userData.sh.id);
      g.userData.icon.rotation.y = now * 1.2;
      g.userData.icon.position.y = 1.5 + Math.sin(now * 2) * 0.15;
      g.userData.beam.visible = !done;
      g.userData.icon.scale.setScalar(done ? 0.6 : 1);
    }
    for (const g of this.npcObjs) {
      const { body, bubble, n } = g.userData;
      body.position.y = R + Math.abs(Math.sin(now * 2 + n.c)) * 0.12;
      const dx = this.p.x - g.position.x, dz = this.p.z - g.position.z;
      if (Math.hypot(dx, dz) < 6) body.rotation.y += (Math.atan2(-dx, -dz) - body.rotation.y) * Math.min(1, dt * 4);
      // '!' an errand to offer, '?' an errand to finish, '…' not talked to yet
      const mark = this.npcMarks?.[n.id] || (lv.talked.has(key(n.r, n.c)) ? null : '…');
      if (mark !== g.userData.mark) {
        g.userData.mark = mark;
        if (mark) { bubble.material.map = markTex(mark); bubble.material.needsUpdate = true; }
        bubble.scale.set(mark === '…' ? 1.2 : 0.75, mark === '…' ? 0.3 : 0.75, 1);
      }
      bubble.visible = !!mark;
      bubble.position.y = 2 + (mark && mark !== '…' ? Math.sin(now * 4) * 0.12 + 0.2 : 0);
      // a villager you are escorting follows a step behind you
      if (this.follower === n.id) {
        const p = this.p, fa = p.face + 0.8, bx = p.x + Math.sin(fa) * 1.9, bz = p.z + Math.cos(fa) * 1.9, k = Math.min(1, dt * 4);
        g.position.x += (bx - g.position.x) * k; g.position.z += (bz - g.position.z) * k;
        g.position.y += (Math.max(0, p.y) - g.position.y) * k;
        if (Math.hypot(p.x - g.position.x, p.z - g.position.z) > 12) g.position.set(bx, Math.max(0, p.y), bz);
      }
    }
    for (const cr of lv.crates) {
      const to = this.center(cr);
      if (cr.anim) {
        cr.anim.t = Math.min(1, cr.anim.t + dt / 0.18);
        const y = cr.anim.sink ? 0.9 - cr.anim.t * 1.9 : 0.9;
        cr.mesh.position.set(cr.anim.from.x + (to.x - cr.anim.from.x) * cr.anim.t, y, cr.anim.from.z + (to.z - cr.anim.from.z) * cr.anim.t);
        if (cr.anim.t >= 1) cr.anim = null;
      }
    }
    this.gemObjs.forEach((m, i) => { m.rotation.y = now * 2 + i; m.position.y = 0.9 + Math.sin(now * 3 + i) * 0.15; });
    for (const s of this.spikeObjs) {
      const up = this.spikeUp(s.cell);
      const ph = (t + s.cell.r * 0.35 + s.cell.c * 0.12) % SPIKE_PERIOD;
      const warn = !up && ph > SPIKE_PERIOD - 0.35; // peek out just before rising
      const want = up ? 0 : warn ? -0.4 : -0.7;
      s.tips.position.y += (want - s.tips.position.y) * Math.min(1, dt * 20);
      s.tips.visible = s.tips.position.y > -0.68; // fully sunk tips are under the floor: skip drawing them
    }
    st.movers.forEach((mv, i) => {
      const m = this.moverPos(mv), o = this.moverObjs[i];
      const prev = o.position.clone();
      o.position.set(m.x, BOULDER_R, m.z);
      const d = o.position.clone().sub(prev);
      o.rotation.x += d.z / BOULDER_R;
      o.rotation.z -= d.x / BOULDER_R;
    });
    this.portalObjs.forEach((g) => { g.userData.ring.rotation.y = now * 1.5; });
    for (const sd of this.starDoorObjs) {
      const c = this.center(sd.d), near = this.shape === 'star' && Math.hypot(c.x - this.p.x, c.z - this.p.z) < 3.5;
      sd.open += ((near ? 1 : 0) - sd.open) * Math.min(1, dt * 6);
      sd.door.position.y = -CELL * 1.05 * sd.open;
    }
  }

  frame() {
    const raw = this.clock.getDelta();
    this.watchFps(raw);
    const dt = Math.min(raw, 0.05);
    const now = this.clock.elapsedTime;

    if (this.pop) this.pop += (0 - this.pop) * Math.min(1, dt * 10);
    if (Math.abs(this.pop) < 0.01) this.pop = 0;
    const sq = 1 + this.pop * 0.35;
    const low = this.p?.crush > 0 && this.mode === 'play';
    this.pieceGroup.scale.set(sq * (low ? 1.3 : 1), (2 - sq) * (low ? 0.5 : 1), sq * (low ? 1.3 : 1));

    if (this.mode === 'showroom') {
      this.orbit += dt * 0.25;
      this.pieceGroup.rotation.y += dt * 0.7;
      this.playerGroup.position.y = 0.25 + Math.sin(now * 2) * 0.1;
      const c = this.camera;
      if (document.pointerLockElement) document.exitPointerLock();
      const tf = this.portrait ? 62 : 50;
      if (c.fov !== tf) { c.fov = tf; c.updateProjectionMatrix(); }
      // frame the whole shape in the free part of the screen: narrow screens keep the bottom for Play
      // and the sheets (showroomLift), so the shape moves up
      const narrow = innerWidth <= 880, lift = narrow ? 0.35 + (this.showroomLift || 0) * 0.45 : 0;
      this.showLift = (this.showLift ?? lift) + (lift - (this.showLift ?? lift)) * Math.min(1, dt * 6);
      const dist = narrow ? (this.portrait ? 10.5 : 8.5) : 8.5;
      c.position.set(Math.sin(this.orbit) * dist, 5, Math.cos(this.orbit) * dist);
      // aim below the shape so it sits higher on screen (showLift 0.5 puts it about a quarter from the top)
      const tilt = THREE.MathUtils.degToRad(c.fov / 2) * this.showLift, dd = Math.hypot(dist, 4.7);
      c.lookAt(0, 0.3 - Math.tan(tilt) * dd, 0);
      this.butterflies.update(dt, now, new THREE.Vector3(0, 0, 0), 4);
    } else if (this.stage) {
      const p = this.p;
      if (this.mode === 'countdown') {
        this.countdown -= Math.min(raw, 0.5); // real time, so racers start together
        const n = Math.ceil(this.countdown);
        if (n !== this.lastCount) {
          this.lastCount = n;
          if (n > 0) { this.ui.onCount?.(String(n)); sfx.tick(); }
          else { this.ui.onCount?.('GO!'); sfx.go(); this.mode = 'play'; }
        }
      } else if (this.mode === 'play') {
        this.t += dt;
        if (this.isWorld && !this.paused) this.lv.playTime += dt;
        this.step(dt);
      }
      this.animateLevel(dt);
      if (this.combat) this.combat.animate(dt, now);

      // the player: face the walking direction, bob while walking
      this.playerGroup.position.set(p.x, p.y + R, p.z);
      const moving = Math.hypot(p.vx, p.vz);
      p.walk += moving * dt * 2.2;
      if (p.grounded && moving > 0.5) this.playerGroup.position.y += Math.abs(Math.sin(p.walk)) * 0.18;
      let dr = p.face - this.pieceGroup.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      this.pieceGroup.rotation.y += dr * Math.min(1, dt * 12);
      this.dress();

      const c = this.camera;
      const shake = this.shake > 0 ? (this.shake -= dt, this.shake * 0.4) : 0;
      if (this.paused && document.pointerLockElement) document.exitPointerLock();
      if (this.third) {
        // third person: behind you, turned by the mouse or a drag; the Longshot zooms in
        const zm = this.combat?.zoom || 0, f = this.forward();
        const fov = (this.portrait ? 72 : 60) * (1 - zm * 0.5);
        if (Math.abs(c.fov - fov) > 0.05) { c.fov = fov; c.updateProjectionMatrix(); }
        const tx = p.x + f.dx * zm * 3, ty = p.y + 1.2, tz = p.z + f.dz * zm * 3;
        let d = (this.portrait ? 8.5 : 7) * this.zoom;
        // a wall behind you: lift the camera over it rather than pressing it against your back
        const hitAt = (pt) => {
          const cp = Math.cos(pt), sp = Math.sin(pt), ox = Math.sin(this.yaw) * cp, oz = Math.cos(this.yaw) * cp;
          for (let t = 0.8; t < d; t += 0.25) {
            const y = ty - 1 + sp * t, ch = this.stage.at(idx(tz + oz * t), idx(tx + ox * t));
            if (y < 2.8 && (ch === '#' || ch === 'T' || ch === 'R' || ch === 'n')) return t;
          }
          return null;
        };
        let pt = this.pitch, hit = hitAt(pt);
        while (hit != null && pt < 1.4) { pt = Math.min(1.4, pt + 0.1); hit = hitAt(pt); }
        if (hit != null) d = Math.max(2.5, hit - 0.4);
        this.camPitch = this.camPitch == null ? pt : this.camPitch + (pt - this.camPitch) * Math.min(1, dt * (pt > this.camPitch ? 12 : 3));
        const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
        const ox = Math.sin(this.yaw) * cp, oy = sp, oz = Math.cos(this.yaw) * cp;
        this.camD = this.camD == null ? d : this.camD + (d - this.camD) * Math.min(1, dt * (d < this.camD ? 12 : 4));
        const jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
        c.position.set(tx + ox * this.camD + jx, ty + oy * this.camD + jy, tz + oz * this.camD);
        c.lookAt(tx, ty, tz);
      } else {
      const tf = this.portrait ? 62 : 50;
      if (c.fov !== tf) { c.fov = tf; c.updateProjectionMatrix(); }
      // camera: high three-quarter view that follows the player
      let [up, back] = this.portrait ? [19, 14] : [15, 11.5];
      // Longshot scope: pull back and look ahead along your aim
      const zm = this.combat?.zoom || 0, av = this.combat?.aimVec;
      up *= (1 + zm * 0.7) * this.zoom; back *= (1 + zm * 0.7) * this.zoom;
      const ax = av ? av.dx * zm * 9 : 0, az = av ? av.dz * zm * 9 : 0;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const want = new THREE.Vector3(p.x + ax + sy * back + (Math.random() - 0.5) * shake, up + p.y * 0.3, p.z + az + cy * back);
      // follow smoothly, but turn crisply when the view is rotated
      if (Math.abs(this.yaw - (this.camYaw ?? this.yaw)) > 1e-4) c.position.copy(want); else c.position.lerp(want, 1 - Math.exp(-dt * 6));
      this.camYaw = this.yaw;
      c.lookAt(c.position.x - sy * (back + 1), 0, c.position.z - cy * (back + 1));
      }
      this.ui.onReticle?.();
      this.sun.position.set(p.x + 10, 24, p.z + 12);
      this.sun.target.position.set(p.x, 0, p.z);
      this.butterflies.update(dt, now, new THREE.Vector3(p.x, 0, p.z), 9);

      if ((this.hudTimer -= dt) <= 0) {
        this.hudTimer = 0.1;
        let need = null, best = 4.5;
        for (const g of this.stage.gates) {
          const cc = this.center(g), d = Math.hypot(cc.x - p.x, cc.z - p.z);
          if (d < best) { best = d; need = g.shape; }
        }
        this.ui.onHud?.({ t: this.t, gems: this.lv.gems.size, total: this.stage.gems.length, need,
          shrines: this.lv.shrines.size, shrineTotal: this.stage.shrines.length, world: this.isWorld });
        if (this.combat) this.ui.onCombat?.(this.combat.hud());
      }
      if (this.online && this.mode !== 'countdown' && (this.netTimer -= dt) <= 0) {
        this.netTimer = 1 / 15;
        this.ui.onState?.([+p.x.toFixed(2), +p.z.toFixed(2), +p.y.toFixed(2), SHAPES.indexOf(this.shape)]);
      }
    }

    for (const r of this.remotes.values()) r.g.position.lerp(r.target, 1 - Math.exp(-dt * 12));

    this.gt += dt;
    this.fx = this.fx.filter((f) => {
      f.life -= dt;
      if (f.spark) {
        f.v.y -= f.g * dt;
        f.m.position.addScaledVector(f.v, dt);
        if (f.m.position.y < 0.05 && f.g > 4) { f.m.position.y = 0.05; f.v.multiplyScalar(0.6); f.v.y = Math.abs(f.v.y) * 0.3; }
        f.m.rotation.x += dt * 6; f.m.rotation.y += dt * 4;
        if (f.life < 0.3) f.m.scale.multiplyScalar(Math.max(0, 1 - dt * 6));
        if (f.life <= 0) { this.world.remove(f.m); return false; }
        return true;
      }
      f.m.scale.addScalar(dt * 5);
      f.m.material.opacity = Math.max(0, f.life / 0.5);
      if (f.life <= 0) { this.world.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; }
      return true;
    });

    this.renderer.render(this.scene, this.camera);
  }
}
