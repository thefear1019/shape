import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHAPES, ACTIVE_SHAPES, SHAPE_INFO, R, pieceGeometry, wallShape, frameShape } from './shapes.js';
import { buildStage, buildWorld, parseMap, CELL, SOLID, WORLD, SHRINES, KEYS, KEY_FOR, TOWNS, MOVES as MOVE_LIST } from './stages.js';

// Saves from the old Shapetown map: keep money, gear, skills and stats; the map itself is new,
// so positions, gems, chests and errands start over.
export function migrateSave(sv) {
  if (!sv || sv.map === WORLD.version) return sv;
  const out = { ...sv, map: WORLD.version };
  for (const f of ['x', 'z', 'check', 'gems', 'pressed', 'filled', 'talked', 'chests', 'crates', 'shrines', 'visited', 'errands', 'broken', 'bridges', 'revealed', 'drops', 'buddy', 'crown', 'portals', 'pearls']) delete out[f];
  return out;
}
import { buildGear, buildOutfit, buildCar, CAR_LIFT } from './gear3d.js';
import { ERRANDS } from './errands.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx } from './audio.js';
import { Combat, buildGun, setDifficulty, getDifficulty, REGION_DIFF } from './combat.js';
import { FX_SHAPES, solidGeo, ringGeo } from './fxshapes.js';
import { Sky, discTex } from './sky.js';
import { envMods, landAt } from './traits.js';
import { is, keyLabel } from './controls.js';
import { mats, buildMapScenery, buildShowroomScenery, Butterflies, hash } from './world.js';
import { PET, CARS, HOMES } from './items.js';

const HOLE_Y = 0.7;          // centre height of every gate hole
const PR = 0.5;              // half-size of the player's collision box
const SPEED = 6, GRAVITY = 26, JUMP = 7, WADE = 0.7;
export const ZOOM_MIN = 0.45, ZOOM_MAX = 2.2; // a jump clears one empty cell, not two
const RUN = 1.55;            // Shift: run this much faster
const MOVES = ['up', 'down', 'left', 'right', 'jump', 'run', 'crouch', 'fire'];
const SPIKE_PERIOD = 2.4, SPIKE_UP = 1.0;
const BOULDER_SPEED = 3.6, BOULDER_R = 0.8;
const TOWN_NAMES = new Set(Object.values(TOWNS).map((t) => t.name));
const GATES = { c: 'cube', o: 'sphere', p: 'prism', s: 'star', h: 'hex', g: 'gem' };
const idx = (v) => Math.floor(v / CELL + 0.5);   // world coordinate -> cell index
// a key (or, with lock = true, a padlock) in a colour
function keyMesh(color, lock = false) {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: lock ? 0.25 : 0.6, metalness: 0.5, roughness: 0.3 });
  const g = new THREE.Group();
  if (lock) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.2), new THREE.MeshStandardMaterial({ color: '#ffd23f', metalness: 0.6, roughness: 0.3 }));
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16, Math.PI), body.material);
    shackle.position.y = 0.25;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1b2030' }));
    hole.position.set(0, -0.02, 0.02);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.21), m);
    band.position.y = -0.18;
    g.add(body, shackle, hole, band);
    return g;
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 10, 20), m);
  ring.position.y = 0.35;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.12), m);
  shaft.position.y = -0.2;
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.12), m); t1.position.set(0.15, -0.5, 0);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), m); t2.position.set(0.12, -0.32, 0);
  g.add(ring, shaft, t1, t2);
  return g;
}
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
// what someone wears, holds and has with them, as one string (to tell when it changes)
export const lookSig = (prof) => JSON.stringify(prof?.look || null) + '|' + (prof?.color || '') + (prof?.color2 || '') + (prof?.color3 || '') + (prof?.mix || '') + (prof?.finish || '') + (prof?.eyes ? 1 : 0);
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

// a log raft with a curved sail (Palm Island's beach and the dock in Circle Town)
// cells on the cross of paths through a cosy town's middle (kept clear of bushes and rocks)
const crossCell = (r, c) => { const R = Math.round(r), C = Math.round(c); return (R >= 13 && R <= 16) || (C >= 18 && C <= 21); };
// a hot-air balloon: a wicker basket, ropes and a striped balloon
function makeBalloon(colors = ['#ff7aa8', '#ffd23f', '#7bdff2']) {
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...o }), g = new THREE.Group();
  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.4), M('#b5864f')); basket.castShadow = true; g.add(basket);
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const rp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.8, 0.04), M('#5a3a1e')); rp.position.set(dx, 1.3, dz); g.add(rp); }
  for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.SphereGeometry(1.9, 6, 10, (i / 6) * Math.PI * 2, Math.PI / 3), M(colors[i % colors.length], { side: THREE.DoubleSide })); seg.scale.y = 1.25; seg.position.y = 3.7; seg.castShadow = true; g.add(seg); }
  return g;
}
function makeRaft() {
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o });
  const raft = new THREE.Group(), logM = M('#b8814a');
  for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.2, 7).rotateZ(Math.PI / 2), logM); l.position.z = (i - 2.5) * 0.44; l.castShadow = true; raft.add(l); }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.2, 6), M('#8a5a2e')); mast.position.set(0.3, 1.7, 0); raft.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.9, 4, 1), M('#f1e3c2', { side: THREE.DoubleSide }));
  sail.geometry.attributes.position.array.forEach((v, i, a) => { if (i % 3 === 2) a[i] = Math.sin(((a[i - 2] + 0.8) / 1.6) * Math.PI) * 0.3; });
  sail.geometry.computeVertexNormals(); sail.rotation.y = Math.PI / 2; sail.position.set(0.3, 2.1, 0); raft.add(sail);
  return raft;
}

// a speech bubble: the words wrap onto as many lines as they need, with a little tail pointing down at the speaker
function speechSprite(text, color = '#ffd23f') {
  const W = 512, font = '600 30px Fredoka, Nunito, sans-serif', meas = document.createElement('canvas').getContext('2d');
  meas.font = font;
  const lines = [];
  let cur = '';
  for (const w of String(text).split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (meas.measureText(t).width > 430 && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 6), lw = Math.min(470, Math.max(...shown.map((l) => meas.measureText(l).width)) + 56), H = shown.length * 38 + 46;
  const tex = canvasTex(W, H, (g) => {
    const x = (W - lw) / 2;
    g.fillStyle = 'rgba(16,24,32,.82)';
    g.beginPath(); g.roundRect(x, 4, lw, H - 22, 22); g.fill();
    g.beginPath(); g.moveTo(W / 2 - 12, H - 19); g.lineTo(W / 2, H - 4); g.lineTo(W / 2 + 12, H - 19); g.fill(); // the tail
    g.fillStyle = color; g.beginPath(); g.arc(x + 20, 26, 7, 0, Math.PI * 2); g.fill();
    g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center';
    shown.forEach((l, i) => g.fillText(l, W / 2 + 6, 24 + i * 38, lw - 50));
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  const k = 4.2 / W; s.scale.set(W * k, H * k, 1); s.center.set(0.5, 0); // a bit bigger, easy to read
  s.renderOrder = 11;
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
    sc.add(this.hemi = new THREE.HemisphereLight('#e6f4ff', '#6f8f4f', 1.05));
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
    this.moveLv = 1; // explorer level (main.js keeps it up to date): unlocks moves in Shapetown
    this.zoom = (() => { try { const z = +localStorage.getItem('shape.zoom'); return z >= ZOOM_MIN && z <= ZOOM_MAX ? z : 1; } catch { return 1; } })();
    this.yaw = 0; this.pitch = 0.42; this.sens = 1;

    this.world = new THREE.Group();
    sc.add(this.world);
    this.playerGroup = new THREE.Group();
    this.pieceGroup = new THREE.Group();
    this.playerGroup.add(this.pieceGroup);
    sc.add(this.playerGroup);
    this.sky = new Sky(this); // day, night and seasons
    // the Star shines in the dark: a light and a soft halo that grow as it gets darker
    this.starLight = new THREE.PointLight('#fff1a8', 0, 10, 1.6);
    this.starLight.position.y = 0.9;
    this.starHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex('rgba(255,245,180,.9)', 'rgba(255,220,90,.25)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.starHalo.scale.setScalar(2.4); this.starHalo.position.y = 0.7;
    this.playerGroup.add(this.starLight, this.starHalo);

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
    // sparks are tiny shapes of every kind
    this.sparkGeos = FX_SHAPES.map((sh) => solidGeo(sh));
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
  // (outfits on top: a hat hides the helmet; in your car the car goes round you)
  dress() {
    const sv = this.combat || this.worldSnap, eq = sv?.equip;
    if (!eq) return;
    const wear = sv.wear || {}, car = this.driving ? this.combat?.car : null;
    const sig = this.shape + '|' + Object.values(eq).join(',') + '|' + Object.values(wear).join(',') + '|' + car, old = this.pieceGroup.getObjectByName('gear');
    if (old && sig === this.gearSig) return;
    for (const n of ['gear', 'outfit', 'car']) { const o = this.pieceGroup.getObjectByName(n); if (o) this.pieceGroup.remove(o); }
    this.gearSig = sig;
    const geo = pieceGeo(this.shape);
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.pieceGroup.add(buildGear(wear.hat ? { ...eq, head: null } : eq, this.shape, geo.boundingBox), buildOutfit(wear, this.shape, geo.boundingBox));
    if (car) { const c = buildCar(car); c.position.y = -R - CAR_LIFT; this.pieceGroup.add(c); }
  }
  // get in or out of your car (open world only; cars can't go in the water)
  toggleCar() {
    const cb = this.combat;
    if (this.driving) { this.driving = false; this.msg('You hop out of your car', 'info'); sfx.click?.(); return; }
    if (!cb?.car) { this.msg('You have no car yet. Buy one at the Car Show 🚗 in town', 'bad'); return; }
    if (!this.isWorld || this.inMini || this.mode !== 'play') { this.msg('You can drive in the open world', 'bad'); return; }
    if (this.p.wet) { this.msg("Cars can't go in the water", 'bad'); return; }
    this.driving = true; this.pop = 0.8; sfx.click?.();
    this.msg(`Vroom! You are driving your ${CARS[cb.car].name}. ${keyLabel('car')} to hop out`, 'good');
  }
  // what the others see you wear, hold and have with you
  look() {
    const cb = this.combat;
    return { gear: { ...(cb?.equip || {}) }, wear: { ...(cb?.wear || {}) }, car: this.driving ? cb?.car || null : null, wpn: cb?.weapon || null, pet: this.pet || null };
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
      if (/^Digit[1-4]$/.test(e.code)) this.morph(ACTIVE_SHAPES[+e.code.slice(5) - 1]);
      if (is('prevShape', e.code)) this.cycle(-1);
      if (playing && is('zoomIn', e.code)) { e.preventDefault(); this.zoomBy(1 / 1.15); }
      if (playing && is('zoomOut', e.code)) { e.preventDefault(); this.zoomBy(1.15); }
      if (is('nextShape', e.code)) this.cycle(1);
      if (is('mouse', e.code) && !e.repeat && playing) this.toggleMouseLock();
      const cb = this.combat;
      if (cb && this.mode === 'play' && !this.paused) {
        if (is('skill', e.code) && !e.repeat) cb.skill();
        if (is('prevWeapon', e.code)) cb.cycleWeapon(-1);
        if (is('nextWeapon', e.code)) cb.cycleWeapon(1);
        if (is('potion', e.code) && !e.repeat) cb.quickPotion();
        if (is('car', e.code) && !e.repeat) this.toggleCar();
        if (is('bomb', e.code) && !e.repeat) { const err = cb.useItem('bomb'); if (err) this.msg(err === 'You have none left' ? 'No bombs. Buy some at the shop' : err, 'bad'); }
      }
      if (cb && !e.repeat && (this.mode === 'play' || this.paused)) {
        if (is('inventory', e.code)) { e.preventDefault(); this.ui.onKey?.('inventory'); }
        if (is('tree', e.code)) { e.preventDefault(); this.ui.onKey?.('tree'); }
        if (is('map', e.code)) { e.preventDefault(); this.ui.onKey?.('map'); }
        if (is('pets', e.code)) { e.preventDefault(); this.ui.onKey?.('pets'); }
        if (is('worlds', e.code)) { e.preventDefault(); this.ui.onKey?.('worlds'); }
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
    this.mouseLook = false; // the mouse starts free: point and click at anything; L locks it to the camera
    // third person: moving the mouse turns the camera; right click locks the mouse for full turns (right click or Esc frees it)
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        setMouse(e);
        if (this.third && playing() && (e.movementX || e.movementY) && (locked() || (e.buttons & 2))) this.turn(e.movementX, e.movementY);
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
      if (!locked()) { this.unlockedAt = performance.now(); this.mouseLook = false; }
      else if (!this.third) document.exitPointerLock(); // the 2D view never holds the mouse
    });
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (this.third && playing() && e.button === 2) { // hold the right button and drag to turn the camera
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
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
    const i = ACTIVE_SHAPES.indexOf(this.shape);
    this.morph(ACTIVE_SHAPES[(i + dir + ACTIVE_SHAPES.length) % ACTIVE_SHAPES.length]);
  }

  morph(shape) {
    if (!ACTIVE_SHAPES.includes(shape) || shape === this.shape || this.mode === 'showroom' || this.paused) return;
    if (this.isWorld && this.mode !== 'showroom') return; // Shapetown: you are your shape for good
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

  // Shapetown: change who you play as (each character keeps its own skill tree)
  switchCharacter(shape) {
    if (!ACTIVE_SHAPES.includes(shape) || shape === this.shape) return;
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
    this.petObj = null; // it lives in the world, which is cleared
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
    this.inMini = null; this.worldSnap = null;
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
    this.inMini = null; this.worldSnap = null;
    this.yaw = 0; this.pitch = 0.42; this.camD = null;
    this.isWorld = false;
    this.known = null;
    this.load(buildStage(index), opts);
    this.countdown = opts.countdown ?? 3;
    this.mode = 'countdown';
  }

  // The open world. save: what startWorld/getSave stored last time (or null for a new game).
  startWorld(save, opts = {}) {
    this.inMini = null;
    this.yaw = 0; this.pitch = 0.42; this.camD = null;
    this.isWorld = true;
    this.follower = null; this.buddy = null; this.npcMarks = {};
    const sv = migrateSave(save || {});
    this.known = new Set([this.profile.shape]);
    this.load(buildWorld(), opts);
    const lv = this.lv;
    // a new game starts in your own shape's town
    const home = WORLD.spawns[this.profile.shape];
    if (home) {
      lv.check = { r: home[0], c: home[1] };
      const hp = this.center(lv.check);
      this.p.x = hp.x; this.p.z = hp.z;
    }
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
    lv.visited = new Set((sv.visited || []).map((n) => n === 'Shape Supermarket' ? 'Shape Mart' : n).concat(sv.visited ? [] : [this.stage.regionAt(idx(this.p.z), idx(this.p.x))].filter(Boolean)));
    if (Number.isFinite(sv.x) && Number.isFinite(sv.z)) lv.region = this.stage.regionAt(idx(sv.z), idx(sv.x));
    lv.crown = !!sv.crown;
    lv.portals = new Set((sv.portals || []).filter((s) => SHAPE_INFO[s]));
    lv.portals.add(this.profile.shape); // your home town's portal is always on
    lv.playTime = sv.playTime || 0;
    lv.errands = JSON.parse(JSON.stringify(sv.errands || {}));
    // rescued villagers move to their new home town; a villager you were escorting waits where they were
    for (const e of ERRANDS) if (e.npc && e.home && lv.errands[e.id]?.s >= 3) this.moveNpc(e.npc, e.home);
    for (const e of ERRANDS) if (e.kind === 'escort' && lv.errands[e.id]?.s === 1) this.follower = e.npc;
    if (Array.isArray(sv.check)) lv.check = { r: sv.check[0], c: sv.check[1] };
    for (const k of sv.broken || []) this.breakCell(...k.split(',').map(Number), true);
    for (const k of sv.bridges || []) this.addBridge(...k.split(',').map(Number), true);
    for (const k of sv.revealed || []) this.revealCell(...k.split(',').map(Number), true);
    for (const [kind, x, z] of sv.drops || []) if (Number.isFinite(x) && Number.isFinite(z)) this.drop(kind, x, z, true);
    // opts.home: a new session always starts in your own shape's town (coming back from a mini game puts you where you were)
    if (opts.home && home) { lv.check = { r: home[0], c: home[1] }; }
    else if (Number.isFinite(sv.x) && Number.isFinite(sv.z) && !this.isVoid(idx(sv.z), idx(sv.x))) { this.p.x = sv.x; this.p.z = sv.z; }
    this.buildPads();
    this.buildDoors();
    this.buildFlowers();
    this.buildDock();
    this.buildGates();
    this.buildPearls(sv.pearls || []);
    this.markFlag();
    this.combat.restore(sv);
    this.buildShops();
    this.markHome();
    if (sv.buddy && this.npc(sv.buddy)?.buddy) this.setBuddy(sv.buddy);
    this.setPet(this.combat.stats.pet);
    this.camera.position.set(this.p.x, 20, this.p.z + 18);
    this.mode = 'play';
    this.ui.onShape?.(this.shape);
  }

  // A mini-game world (a race course, the inside of the Mart). The open world is saved
  // and rebuilt when you come back out.
  enterMini(def) {
    if (!this.isWorld && !this.inMini) return;
    if (!this.inMini) this.worldSnap = this.getSave();
    this.inMini = def; this.leaving = false; this.isleAnim = null; this.homeSpot = null; this.driving = false;
    setDifficulty(def.diff || 'normal');
    this.yaw = def.yaw ?? 0; this.pitch = 0.42; this.camD = null;
    this.isWorld = false; this.known = null;
    this.follower = null; this.buddy = null; this.npcMarks = {};
    this.load(parseMap(def, -2), { online: this.online, shared: !!def.shared });
    if (def.lava || def.sea) { // a sea of lava (or icy water) under the course
      const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: def.sea || '#ff6a1a' }));
      m.rotation.x = -Math.PI / 2; m.position.set(this.stage.W, -3.5, this.stage.H); this.world.add(m);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: def.seaGlow || '#ffd23f', transparent: true, opacity: 0.25 }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(this.stage.W, -3.45, this.stage.H); this.world.add(glow); this.lavaGlow = glow;
    }
    this.lv.visited = new Set((def.regions || []).map((g) => g.name)); // nothing hidden in the clouds here
    if (def.room) this.buildRoomShell();
    if (def.furnish) this.buildFurniture(def);
    if (def.decor === 'island') this.buildIsland();
    else if (def.decor === 'square') this.buildSquareLand();
    else if (def.decor === 'circle') this.buildCircleIsle();
    else if (def.decor === 'triangle') this.buildTrianglePeak();
    else if (def.decor === 'star') this.buildStarSky();
    if (def.combat) {
      this.combat = new Combat(this);
      this.combat.restore({ ...this.worldSnap, chests: [] }); // the chests here fill up again every climb
    }
    this.camera.position.set(this.p.x, 20, this.p.z + 18);
    this.mode = 'play';
    this.setPet?.(this.pet);
  }
  exitMini() {
    if (!this.inMini) return;
    const sv = this.worldSnap;
    // money, ammo, kills, loot and health earned in there go home with you
    if (this.combat && sv) Object.assign(sv, this.combat.getSave(), { chests: sv.chests });
    this.inMini = null; this.worldSnap = null;
    this.startWorld(sv, { online: this.online });
  }

  // Everything needed to continue the adventure later.
  getSave() {
    if (this.inMini) return this.worldSnap;
    if (!this.isWorld || !this.lv) return null;
    const lv = this.lv;
    return {
      v: 1, map: WORLD.version, x: +this.p.x.toFixed(2), z: +this.p.z.toFixed(2), check: [lv.check.r, lv.check.c],
      gems: [...lv.gems], shrines: [...lv.shrines], talked: [...lv.talked], visited: [...lv.visited], pressed: [...lv.pressed],
      filled: [...lv.filled], crates: lv.crates.map((k) => [k.r, k.c, k.sunk ? 1 : 0]),
      crown: lv.crown, playTime: Math.round(lv.playTime), errands: lv.errands, ...this.combat?.getSave(),
      broken: [...lv.broken], bridges: [...lv.bridges], revealed: [...lv.revealed], buddy: this.buddy || null,
      drops: lv.drops.map((d) => [d.kind, +d.x.toFixed(1), +d.z.toFixed(1)]), portals: [...lv.portals], pearls: [...(lv.pearls || [])],
    };
  }

  load(st, opts) {
    this.clearWorld();
    this.pads = null; this.envSig = null;
    this.stage = st;
    this.online = !!opts.online;
    this.shared = !!opts.shared;
    this.paused = false;
    this.brk = buildMapScenery(st, this.world);
    this.lv = {
      broken: new Set(), bridges: new Set(), revealed: new Set(), drops: [], safe: null, action: null, sparkT: 0,
      crates: st.crates.map((c) => ({ r: c.r, c: c.c, sunk: false, mesh: null, anim: null })),
      filled: new Set(), pressed: new Set(), held: new Set(), gems: new Set(), check: st.start,
      shrines: new Set(), talked: new Set(), visited: new Set(), crown: false, playTime: 0, region: null, near: null,
      hintAt: 0, pushT: 0, open: new Map(), portals: new Set(),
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

    // Shapetown: gates are locked doors in their key's colour (wooden ones are open arches)
    this.lockObjs = [];
    if (this.isWorld) {
      const woodM = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.8 });
      for (const g of st.gates) {
        const grp = new THREE.Group(), ch = st.at(g.r, g.c);
        if (ch === 'c') {
          for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, 0.3), woodM); post.position.set(sx * 0.85, 1.3, 0); grp.add(post); }
          const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 0.4), woodM); top.position.y = 2.6; grp.add(top);
        } else {
          const k = KEYS[KEY_FOR[ch]], door = new THREE.Group();
          const slab = new THREE.Mesh(new THREE.BoxGeometry(CELL, CELL * 1.1, CELL * 0.35), new THREE.MeshStandardMaterial({ map: M.blockTex, color: k.color, roughness: 0.55, metalness: 0.2 }));
          slab.position.y = CELL * 0.55;
          door.add(slab);
          for (const sz of [-1, 1]) {
            const lock = keyMesh(k.color, true);
            lock.position.set(0, CELL * 0.62, sz * CELL * 0.2);
            lock.rotation.y = sz < 0 ? Math.PI : 0;
            door.add(lock);
          }
          grp.add(door);
          this.lockObjs.push({ g, ch, door, open: 0 });
        }
        grp.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
        grp.position.copy(at(g));
        grp.rotation.y = rotFor(g);
        W.add(grp);
      }
    }
    // arena: shape gates, a block wall in the shape's colour with a shaped hole
    this.gateObjs = this.isWorld ? [] : st.gates.map((g) => {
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
    this.doorObjs = [...st.doors.map((d) => ({ d, m: mkDoor(d, '#e86a3a') })), ...st.holds.map((d) => ({ d, m: mkDoor(d, '#3a86ff') })),
      ...st.teamGates.map((d) => ({ d, m: mkDoor(d, '#ffc93c') }))];
    // team pads: a glowing ring with the shape that has to stand on it floating above
    this.padObjs = st.pads.map((pd) => {
      const grp = new THREE.Group(), col = pd.shape === 'any' ? '#ffffff' : SHAPE_INFO[pd.shape].color;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.16, 32), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.4 }));
      ring.position.y = 0.08; ring.receiveShadow = true;
      const icon = new THREE.Group();
      fillPiece(icon, { color: col, finish: 'neon', eyes: false }, pd.shape === 'any' ? 'sphere' : pd.shape);
      icon.scale.setScalar(0.45); icon.position.y = 1.5;
      grp.add(ring, icon);
      grp.position.copy(at(pd, 0));
      W.add(grp);
      return { pd, ring, icon };
    });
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
      m.userData.h = st.height ? st.height(g.r, g.c) : 0;
      m.position.copy(at(g, 0.9 + m.userData.h));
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
      grp.position.copy(at(cp, this.heightAt(cp.r, cp.c)));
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
      const sh = this.heightAt(sp.r, sp.c);
      base.position.copy(at(sp, 0.04 + sh));
      base.receiveShadow = true;
      const tips = new THREE.Mesh(tipsGeo, spikeMat);
      tips.castShadow = true;
      tips.position.copy(at(sp, -0.6 + sh));
      W.add(base, tips);
      return { tips, cell: sp, base: sh };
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
      const icon = new THREE.Group(), kc = this.isWorld ? KEYS[sh.id].color : SHAPE_INFO[sh.shape].color;
      if (this.isWorld) { const km = keyMesh(kc); km.scale.setScalar(1.3); icon.add(km); }
      else fillPiece(icon, { color: kc, finish: 'neon', eyes: false }, sh.shape);
      icon.position.y = 1.5;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 4, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: kc, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 2;
      grp.add(ped, icon, beam);
      grp.position.copy(at(sh));
      grp.userData = { icon, beam, sh };
      W.add(grp);
      return grp;
    });

    // villagers: friendly shapes you can talk to
    const villagerColors = ['#ffb703', '#8ac926', '#ff4fa3', '#3a86ff', '#1fb5a8', '#fb8500', '#c77dff', '#ff5a5f'];
    let vi = 0;
    this.npcObjs = st.npcs.map((n) => {
      const grp = new THREE.Group(), body = new THREE.Group();
      if (n.shape) n.look = { color: n.color || '#ffb703', shape: n.shape };
      else { const i = vi++; n.look = { color: villagerColors[i % villagerColors.length], shape: ACTIVE_SHAPES[(i * 5 + 1) % ACTIVE_SHAPES.length] }; }
      n.obj = grp;
      fillPiece(body, { ...n.look, finish: 'matte', eyes: true }, n.look.shape);
      body.position.y = R;
      const bubble = labelSprite('…', '#ffd23f');
      bubble.position.y = 2;
      bubble.scale.set(1.2, 0.3, 1);
      grp.add(body, bubble);
      if (n.elder) { // elders lean on a walking stick
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6), new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.8 }));
        stick.position.set(0.62, 0.75, 0.15); stick.rotation.z = -0.12; body.add(stick);
      }
      grp.position.copy(at(n));
      grp.userData = { body, bubble, n };
      W.add(grp);
      return grp;
    });

    // cottages
    const wallM = new THREE.MeshStandardMaterial({ map: M.blockTex, color: '#fff3dc', roughness: 0.8 });
    const roofM = new THREE.MeshStandardMaterial({ color: '#d9534f', roughness: 0.6, flatShading: true });
    const doorM = new THREE.MeshStandardMaterial({ color: '#7a4a28' });
    for (const h of this.isWorld || st.def.decor ? [] : st.houses) {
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

  // Shapetown: you play one character. Each shrine holds a key, and a key opens the locked gates of
  // its colour (the Gold key also opens star doors). Wooden gates are always open.
  hasKey(gate) { return this.isWorld && !!this.lv?.shrines.has(KEY_FOR[gate]); }
  // Shapetown: the red gate of Titan's Ring opens at explorer level 5; other gates are open
  gateOpen(ch) { return this.isWorld ? ch !== 'g' || this.moveLv >= 5 : this.shape === GATES[ch]; }
  starOpen() { return this.shape === 'star' || this.hasKey('s') || this.buddyShape() === 'star'; }
  // moves are learned with explorer levels (arena levels have no such moves at all)
  can(move) { return !this.isWorld || this.moveLv >= (MOVE_LIST.find((m) => m.id === move)?.lv ?? 1); }
  buddyShape() { return this.buddy ? this.npc(this.buddy)?.look?.shape : null; }
  canSmash() { return this.shape === 'cube' || this.buddyShape() === 'cube' || this.can('smash'); }
  canChop() { return this.shape === 'prism' || this.buddyShape() === 'prism' || this.can('chop'); }
  // solid cells, minus the ones that have been broken, chopped or found
  solidAt(r, c) {
    const ch = this.stage.at(r, c);
    if (ch === 'q') return !this.lv?.revealed.has(key(r, c));
    return SOLID.has(ch) && !this.lv?.broken.has(key(r, c));
  }
  heightAt(r, c) { return this.stage.height ? this.stage.height(r, c) : 0; }
  // ground height under a position (the highest cell under your feet)
  floorAt(x, z) { let h = 0; for (const [r, c] of this.cellsUnder(x, z)) h = Math.max(h, this.heightAt(r, c)); return h; }

  // What stops the player entering cell (r,c)? false when free.
  blocker(r, c) {
    const ch = this.stage.at(r, c), lv = this.lv;
    if (ch === '~' || ch === 'q') return false; // ponds: you can wade in; secret passages: walk through
    if (SOLID.has(ch) && !lv.broken.has(key(r, c))) return ch === 'r' ? 'rock' : ch === 'x' ? 'crack' : 'wall';
    if (this.heightAt(r, c) > this.p.y + 0.55) return 'ledge';
    if (this.crateAt(r, c)) return 'crate';
    if (GATES[ch]) return !this.gateOpen(ch) ? 'gate' : this.p.y > 0.45 ? 'wall' : false;
    if ((ch === 'D' || ch === 'H' || ch === 'W') && !this.doorOpen(r, c)) return ch === 'W' ? 'team' : 'wall';
    if (ch === 'Y') return !(this.isWorld ? this.starOpen() : this.shape === 'star') ? 'star' : this.p.y > 0.45 ? 'wall' : false;
    // low bars: the Ball slides under; so does anyone's slide crush
    if (ch === '=') return this.p.slide > 0 || this.p.crush > 0 ? false : 'bar';
    return false;
  }

  // ---------- breaking, building and finding things (Shapetown) ----------
  // a boulder or cracked wall breaks along with the copies next to it (one big rock is 2x2 cells)
  breakCell(r, c, silent = false, by = null) {
    const st = this.stage, lv = this.lv, ch = st.at(r, c);
    if (!'Trx'.includes(ch) || lv.broken.has(key(r, c))) return 0;
    const cells = [[r, c]];
    if (ch !== 'T') for (let i = 0; i < cells.length && cells.length < 6; i++) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = cells[i][0] + dr, nc = cells[i][1] + dc;
      if (st.at(nr, nc) === ch && !lv.broken.has(key(nr, nc)) && !cells.some(([a, b]) => a === nr && b === nc) && Math.abs(nr - r) + Math.abs(nc - c) <= 3) cells.push([nr, nc]);
    }
    for (const [a, b] of cells) {
      lv.broken.add(key(a, b));
      this.brk?.hide('b' + a + ',' + b);
      if (silent) continue;
      const cc = this.center({ r: a, c: b });
      const cols = ch === 'T' ? ['#7a4a28', '#4cbb41', '#36a033'] : ['#9b958a', '#c6c0b4', '#6e6a62'];
      this.sparks(new THREE.Vector3(cc.x, 1, cc.z), cols, 22, { speed: 4, up: 6, life: 0.9, size: 1.6 });
      if (ch === 'T') { this.drop('log', cc.x - 0.5, cc.z); this.drop('log', cc.x + 0.5, cc.z + 0.3); }
      if (ch === 'r') this.drop('stone', cc.x, cc.z);
    }
    if (!silent) {
      this.shake = Math.max(this.shake, 0.25); this.pop = Math.max(this.pop, 0.5);
      sfx.crash();
      const what = ch === 'T' ? 'tree' : ch === 'r' ? 'rock' : 'crack';
      this.ui.onBreak?.(what, by);
      if (this.shared && by !== 'remote') this.ui.onAct?.({ a: 'break', b: [r, c] });
      this.ui.onSave?.();
    }
    return cells.length;
  }
  // break every boulder (and with the Cube, cracked wall) near a point: ground pounds and bombs
  smashAround(x, z, rad, { rocks = true, cracks = false } = {}) {
    let n = 0;
    for (let r = idx(z - rad); r <= idx(z + rad); r++) for (let c = idx(x - rad); c <= idx(x + rad); c++) {
      const ch = this.stage.at(r, c), cc = this.center({ r, c });
      if (Math.hypot(cc.x - x, cc.z - z) > rad + 1) continue;
      if ((ch === 'r' && rocks) || (ch === 'x' && cracks)) n += this.breakCell(r, c);
    }
    return n;
  }
  addBridge(r, c, silent = false) {
    const lv = this.lv, k = key(r, c);
    if (this.stage.at(r, c) !== 'w' || lv.bridges.has(k)) return false;
    lv.bridges.add(k);
    const M = mats(), cc = this.center({ r, c }), grp = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.98, 0.16, CELL * 0.23), M.trunk);
      plank.position.set(0, -0.06 + (i % 2) * 0.03, -CELL * 0.375 + i * CELL * 0.25);
      plank.rotation.y = (i - 1.5) * 0.03;
      grp.add(plank);
    }
    grp.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    grp.position.set(cc.x, 0, cc.z);
    this.world.add(grp);
    if (!silent) {
      sfx.push?.(); this.sparks(new THREE.Vector3(cc.x, 0.3, cc.z), ['#bfeaff', '#ffffff', '#c08a52'], 14, { speed: 2.5, up: 3, life: 0.5 });
      this.ui.onBridge?.();
      if (this.shared) this.ui.onAct?.({ a: 'bridge', b: [r, c] });
      this.ui.onSave?.();
    }
    return true;
  }
  revealCell(r, c, silent = false) {
    const st = this.stage, lv = this.lv, todo = [[r, c]];
    let n = 0;
    while (todo.length) {
      const [a, b] = todo.pop();
      if (st.at(a, b) !== 'q' || lv.revealed.has(key(a, b))) continue;
      lv.revealed.add(key(a, b)); n++;
      this.brk?.hide('b' + a + ',' + b);
      todo.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
    if (n && !silent) {
      sfx.discover?.();
      this.sparks(this.feet(1), ['#ffd23f', '#ffffff', '#c77dff'], 30, { speed: 3, up: 5, life: 1 });
      this.ui.onSecret?.();
      if (this.shared) this.ui.onAct?.({ a: 'reveal', b: [r, c] });
      this.ui.onSave?.();
    }
  }
  // logs and stones lie on the ground until you walk over them
  drop(kind, x, z, silent = false) {
    const m = kind === 'log'
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 8).rotateZ(Math.PI / 2), mats().trunk)
      : new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mats().rock);
    m.castShadow = true;
    const y = this.floorAt(x, z);
    m.position.set(x, y + 0.3, z);
    m.rotation.y = Math.random() * 6;
    this.world.add(m);
    this.lv.drops.push({ kind, x, z, y, m, t: silent ? 1 : 0, vy: silent ? 0 : 4 });
  }
  // what you could do right here with E: chop, smash or bridge
  findAction() {
    const p = this.p, st = this.stage, lv = this.lv, fx = -Math.sin(p.face), fz = -Math.cos(p.face);
    let best = null;
    for (let r = idx(p.z) - 2; r <= idx(p.z) + 2; r++) for (let c = idx(p.x) - 2; c <= idx(p.x) + 2; c++) {
      const ch = st.at(r, c), k = key(r, c);
      if (!'Trxw'.includes(ch) || lv.broken.has(k) || lv.bridges.has(k)) continue;
      const cc = this.center({ r, c }), dx = cc.x - p.x, dz = cc.z - p.z, d = Math.hypot(dx, dz);
      const reach = ch === 'w' ? 2.3 : 2.5;
      if (d > reach || this.heightAt(idx(p.z), idx(p.x)) > 0.5) continue;
      if (ch === 'w' && this.stage.at(idx(p.z), idx(p.x)) === 'w' && !lv.bridges.has(key(idx(p.z), idx(p.x)))) continue;
      const score = d - (dx * fx + dz * fz) / Math.max(d, 0.01) * 0.8;
      if (best && score >= best.score) continue;
      const bud = this.buddy ? this.npc(this.buddy) : null, bs = bud?.look?.shape;
      let a;
      if (ch === 'T') { if (!this.canChop()) continue; a = { kind: 'chop', ok: true, label: 'Chop tree', by: this.shape !== 'prism' && !this.can('chop') ? bud?.name : null }; }
      else if (ch === 'r') a = this.canSmash() ? { kind: 'smash', ok: true, label: 'Smash rock', by: this.shape !== 'cube' && !this.can('smash') ? bud?.name : null }
        : { kind: 'smash', ok: false, label: 'Boulder', why: 'Rocks break at explorer level 6, for the Cube, for a Cube friend (team up with Rocky), or with a bomb' };
      else if (ch === 'x') a = this.shape === 'cube' || bs === 'cube' ? { kind: 'smash', ok: true, label: 'Smash wall', by: this.shape !== 'cube' ? bud?.name : null }
        : { kind: 'smash', ok: false, label: 'Cracked wall', why: this.can('rush') ? 'Run, then crouch to rush through it (or throw a bomb)' : 'Rush through it at explorer level 5, team up with a Cube, or throw a bomb' };
      else {
        const have = (this.combat?.bag.log || 0) + (this.combat?.bag.stone || 0);
        a = have ? { kind: 'bridge', ok: true, label: `Build bridge (${this.combat.bag.log ? 'log' : 'stone'})` }
          : { kind: 'bridge', ok: false, label: 'River', why: 'You need a log or a stone to build a bridge. Chop trees or smash rocks' };
      }
      best = { ...a, r, c, score };
    }
    if (this.isWorld && this.dock && Math.hypot(this.dock.x - p.x, this.dock.z - p.z) < 2.2) return { kind: 'dock', ok: true, label: 'Sail to Palm Island ⛵', score: 0 };
    if (this.isWorld) for (const gt of this.gates || []) if (Math.hypot(gt.x - p.x, gt.z - p.z) < 2.4) return { kind: 'gate', ok: true, label: gt.label, gate: gt, score: 0 };
    if (this.inMini?.mini === 'island' && this.homeSpot && Math.hypot(this.homeSpot.x - p.x, this.homeSpot.z - p.z) < 2.6) return { kind: 'sailhome', ok: true, label: this.homeSpot.label, score: 0 };
    if (this.isWorld) for (const sh of this.shops || []) if (Math.hypot(sh.x - p.x, sh.z - p.z) < 2.6) return { kind: 'dealer', ok: true, label: sh.label, shop: sh, score: 0 };
    const home = this.combat?.home?.key;
    if (this.isWorld) for (const d of this.doors || []) {
      const dist = Math.hypot(d.x - p.x, d.z - p.z), mine = home === d.r + ',' + d.c;
      if (dist < 1.7 && (!best || dist < best.score)) best = { kind: 'house', ok: true, label: mine ? 'Go home 🏡' : 'Go inside', door: d, mine, score: dist };
    }
    return best;
  }
  // some town houses have a door you can go through (about one in three)
  buildDoors() {
    const st = this.stage, D = { cube: 1.61, sphere: 1.66, prism: 1.62, star: 1.5, hex: 1.45, gem: 1.5 };
    this.doors = [];
    for (let r = 0; r < st.H; r++) for (let c = 0; c < st.W; c++) {
      if (st.at(r, c) !== 'R' || st.at(r - 1, c) === 'R' || st.at(r, c - 1) === 'R') continue;
      const shape = st.townShape(r, c), h = hash(r, c, 9);
      if (!shape || Math.floor(h * 97) % 3) continue;
      const a = Math.floor(h * 4) * Math.PI / 2, cx = c * CELL + CELL / 2, cz = r * CELL + CELL / 2;
      const x = cx + Math.sin(a) * (D[shape] + 0.9), z = cz + Math.cos(a) * (D[shape] + 0.9);
      if (!',.'.includes(st.at(idx(z), idx(x)))) continue; // the door must open onto the street
      this.doors.push({ r, c, x, z, shape });
      // a welcome mat and a lamp mark a door you can go through
      const mat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.7), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#c98a00', emissiveIntensity: 0.4 }));
      mat.position.set(cx + Math.sin(a) * (D[shape] + 0.45), 0.03, cz + Math.cos(a) * (D[shape] + 0.45)); mat.rotation.y = a;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff1a8', emissive: '#ffd23f', emissiveIntensity: 1.6 }));
      lamp.position.set(cx + Math.sin(a) * (D[shape] + 0.1) + Math.cos(a) * 0.6, 1.75, cz + Math.cos(a) * (D[shape] + 0.1) - Math.sin(a) * 0.6);
      this.world.add(mat, lamp);
    }
  }
  // a wooden pier on the lake round Circle Town's statue, with a raft that sails to Palm Island
  // ways out to the cosy towns: a hay wagon in Square Town, a raft on a pond in Circle Town,
  // a cable car in Triangle Town and a balloon in Star Town, each next to the town's pads
  buildGates() {
    this.gates = [];
    const st = this.stage, M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...o });
    const T = {
      cube: ['squareland', '🌾 Square Town farm', 'Ride out to the farm 🌾', '#3a86ff'],
      sphere: ['circleisle', '⛵ Circle Isle', 'Sail to Circle Isle ⛵', '#1fb5a8'],
      prism: ['trianglepeak', '🚡 Triangle Heights', 'Ride up to Triangle Heights 🚡', '#ff8c42'],
      star: ['starsky', '🎈 Star Sky Town', 'Float up to Star Sky Town 🎈', '#9b5de5'],
    };
    const npcAt = new Set(st.npcs.map((n) => key(n.r, n.c)));
    const free = (r, c, h) => { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const ch = st.at(r + dr, c + dc); if (!ch || !'.,'.includes(ch) || npcAt.has(key(r + dr, c + dc)) || this.heightAt(r + dr, c + dc) !== h) return false; } return true; };
    for (const [shape, [id, sign, label, color]] of Object.entries(T)) {
      const sp = WORLD.spawns[shape];
      if (!sp) continue;
      const [r0, c0] = sp, h = this.heightAt(r0, c0);
      let spot = null;
      for (let d = 3; d <= 14 && !spot; d++) for (let dr = -d; dr <= d && !spot; dr++) for (let dc = -d; dc <= d && !spot; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
        const r = r0 + dr, c = c0 + dc, x = c * CELL, z = r * CELL;
        if (!free(r, c, h) || (this.pads || []).some((pd) => Math.hypot(pd.x - x, pd.z - z) < 4.5) || (this.doors || []).some((dd) => Math.hypot(dd.x - x, dd.z - z) < 4)) continue;
        spot = [r, c];
      }
      if (!spot) continue;
      const x = spot[1] * CELL, z = spot[0] * CELL, y = h, grp = new THREE.Group(), anim = {};
      if (id === 'squareland') { // a hay wagon
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 1.1), M('#a0653a')); body.position.y = 0.6; grp.add(body);
        for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12).rotateX(Math.PI / 2), M('#5a3a1e')); w.position.set(dx, 0.32, dz); grp.add(w); }
        const hay = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 0.9), M('#f2cc5b')); hay.position.y = 1.2; grp.add(hay);
        grp.position.x = 0.9;
      } else if (id === 'circleisle') { // a raft on a little round pond
        const pond = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24).rotateX(-Math.PI / 2), M('#4fc3e8', { flatShading: false, roughness: 0.3 })); pond.position.y = 0.03; grp.add(pond);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 6, 24).rotateX(Math.PI / 2), M('#e8e1d4')); rim.position.y = 0.05; grp.add(rim);
        const raft = makeRaft(); raft.scale.setScalar(0.45); raft.position.y = 0.05; grp.add(raft); anim.raft = raft;
      } else if (id === 'trianglepeak') { // a cable car pylon with a gondola and a cable going up into the sky
        const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 0.3), M('#5c6370')); pyl.position.set(-0.8, 1.8, 0); grp.add(pyl);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 0.2), M('#5c6370')); arm.position.set(-0.1, 3.6, 0); grp.add(arm);
        const cable = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 40), M('#333a44')); cable.rotation.x = -0.5; cable.position.set(0.6, 3.6 + 9.6, -17.5); grp.add(cable);
        const gon = new THREE.Group(), cab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 1), M('#e63946')); cab.position.y = -1.1; gon.add(cab);
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.35, 0.8), M('#bfe6ff')); win.position.y = -0.95; gon.add(win);
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), M('#333a44')); rod.position.y = -0.3; gon.add(rod);
        gon.position.set(0.6, 3.6, 0); grp.add(gon); anim.gon = gon;
      } else { // a balloon, tied down and bobbing
        const b = makeBalloon(['#9b5de5', '#ffd23f', '#f15bb5']); b.position.y = 0.45; grp.add(b); anim.balloon = b;
      }
      grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      const tag = labelSprite(sign, color); tag.position.set(-1.4, 2.4, 1); tag.scale.set(2.8, 0.7, 1); grp.add(tag);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 6), M('#8a5a2e')); pole.position.set(-1.4, 1, 1); grp.add(pole);
      grp.position.set(x, y, z); this.world.add(grp);
      this.gates.push({ id, x, z, label, anim });
    }
  }
  // a free 3x3 spot of flat street near a town's pads, away from pads, doors, gates and other shops
  townSpot(shape, from = 3) {
    const st = this.stage, sp = WORLD.spawns[shape];
    if (!sp) return null;
    const npcAt = new Set(st.npcs.map((n) => key(n.r, n.c)));
    const [r0, c0] = sp, h = this.heightAt(r0, c0);
    const free = (r, c) => { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const ch = st.at(r + dr, c + dc); if (!ch || !'.,'.includes(ch) || npcAt.has(key(r + dr, c + dc)) || this.heightAt(r + dr, c + dc) !== h) return false; } return true; };
    const taken = [...(this.pads || []).map((o) => [o.x, o.z, 4.5]), ...(this.doors || []).map((o) => [o.x, o.z, 4]), ...(this.gates || []).map((o) => [o.x, o.z, 5]), ...(this.shops || []).map((o) => [o.x, o.z, 5])];
    for (let d = from; d <= 16; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
      const r = r0 + dr, c = c0 + dc, x = c * CELL, z = r * CELL;
      if (!free(r, c) || taken.some(([tx, tz, rad]) => Math.hypot(tx - x, tz - z) < rad)) continue;
      return { r, c, x, z, y: h };
    }
    return null;
  }
  // the Car Show (cars on turning stands) and the Property office (a little office with a For sale board)
  // stand near the pads of every town you can play
  buildShops() {
    this.shops = [];
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...o });
    for (const shape of ACTIVE_SHAPES) {
      for (const kind of ['cars', 'homes']) {
        const at = this.townSpot(shape);
        if (!at) continue;
        const grp = new THREE.Group(), color = TOWNS[shape]?.color || '#3a86ff';
        let spin = null;
        if (kind === 'cars') {
          const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.12, 32), M('#e8e2d0')); floor.position.y = 0.06; grp.add(floor);
          const stand = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 32), M('#2b2f3a', { metalness: 0.4, roughness: 0.4 })); stand.position.y = 0.18; grp.add(stand);
          spin = new THREE.Group(); spin.position.y = 0.24; grp.add(spin);
          const car = buildCar(['cruiser', 'buggy', 'wedge', 'rocket'][ACTIVE_SHAPES.indexOf(shape) % 4]); car.scale.setScalar(0.85); spin.add(car);
          for (const s of [-1, 1]) { const flag = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 3), M(s < 0 ? '#ff5a5f' : '#ffd23f')); flag.rotation.z = Math.PI / 2; flag.position.set(s * 2.2, 2.2, -1.2); grp.add(flag); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), M('#8a8f99')); pole.position.set(s * 2.2, 1.25, -1.2); grp.add(pole); }
        } else {
          const walls = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 1.8), M('#fbf3e4')); walls.position.y = 0.85; grp.add(walls);
          const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1, 4), M(color)); roof.rotation.y = Math.PI / 4; roof.position.y = 2.2; roof.scale.z = 0.8; grp.add(roof);
          const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1, 0.06), M('#8a5a2e')); door.position.set(0, 0.5, -0.92); grp.add(door);
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.06), M('#bfe6ff', { emissive: '#4a7a99', emissiveIntensity: 0.3 })); win.position.set(0.75, 1.05, -0.92); grp.add(win);
          const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.06), M('#ffffff')); board.position.set(-1.7, 1.1, -0.6); grp.add(board);
          const red = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.07), M('#e63946')); red.position.set(-1.7, 1.3, -0.6); grp.add(red);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), M('#8a5a2e')); post.position.set(-1.7, 0.55, -0.6); grp.add(post);
        }
        grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        const tag = labelSprite(kind === 'cars' ? '🚗 Car Show' : '🏡 Property', kind === 'cars' ? '#e63946' : '#2a9d8f');
        tag.position.set(0, kind === 'cars' ? 2.9 : 3.3, 0); tag.scale.set(2.6, 0.65, 1); grp.add(tag);
        grp.position.set(at.x, at.y, at.z); this.world.add(grp);
        this.shops.push({ kind, shape, x: at.x, z: at.z, label: kind === 'cars' ? 'Car Show 🚗' : 'Property office 🏡', spin });
      }
    }
  }
  // the house you bought: which door is yours (the one nearest your town's Property office), and a sign on it
  homeDoorKey() {
    const office = (this.shops || []).find((s) => s.kind === 'homes' && s.shape === this.shape) || { x: 0, z: 0 };
    const mine = (this.doors || []).filter((d) => d.shape === this.shape);
    const list = (mine.length ? mine : this.doors || []).slice().sort((a, b) => Math.hypot(a.x - office.x, a.z - office.z) - Math.hypot(b.x - office.x, b.z - office.z));
    return list[0] ? list[0].r + ',' + list[0].c : null;
  }
  markHome() {
    if (this.homeMark) { this.world.remove(this.homeMark); this.homeMark = null; }
    const h = this.combat?.home, d = h && (this.doors || []).find((o) => o.r + ',' + o.c === h.key);
    if (!d) return;
    const g = new THREE.Group(), color = this.profile.color || '#3a86ff';
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#8a8f99' })); pole.position.y = 1.3; g.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.04), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 })); flag.position.set(0.37, 2.35, 0); g.add(flag);
    const tag = labelSprite(`🏡 ${this.profile.name || 'My'}'s home`, color); tag.position.y = 3.1; tag.scale.set(2.6, 0.65, 1); g.add(tag);
    g.position.set(d.x + 0.9, 0, d.z); this.world.add(g); this.homeMark = g;
  }
  // furniture in your own home: def.furnish lists each piece and the cells it stands on
  buildFurniture(def) {
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
    const mine = def.color || '#3a86ff', wood = M('#a0653a'), dark = M('#5a3a1e'), white = M('#f4f1ea'), gold = M('#ffd23f', { metalness: 0.7, roughness: 0.3 });
    const B = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const C = (g, r1, r2, h, m, x, y, z, n = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const S = (g, r, m, x, y, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    for (const f of def.furnish) {
      const cs = f.cells, cx = cs.reduce((a, [, c]) => a + c, 0) / cs.length * CELL, cz = cs.reduce((a, [r]) => a + r, 0) / cs.length * CELL;
      const long = cs.length > 1 && cs[0][0] === cs[1][0] ? 'x' : 'z', L = cs.length * CELL - 0.3, g = new THREE.Group();
      const lw = long === 'x' ? L : 1.6, ld = long === 'z' ? L : 1.6;
      if (f.kind === 'bed') { B(g, lw, 0.4, ld, f.gold ? gold : wood, 0, 0.2, 0); B(g, lw - 0.1, 0.25, ld - 0.1, white, 0, 0.5, 0); B(g, lw - 0.1, 0.12, ld * 0.6, M(mine), 0, 0.66, ld * 0.18); S(g, 0.3, white, 0, 0.7, -ld / 2 + 0.4).scale.set(1.4, 0.5, 1); B(g, lw, 1, 0.12, f.gold ? gold : dark, 0, 0.5, -ld / 2); }
      else if (f.kind === 'table') { for (const [dx, dz] of [[-1.1, 0.4], [0.9, -0.5]]) { C(g, 0.28, 0.28, 0.08, wood, dx, 0.5, dz, 12); for (const a of [0, 2.1, 4.2]) B(g, 0.06, 0.5, 0.06, dark, dx + Math.sin(a) * 0.16, 0.25, dz + Math.cos(a) * 0.16); } B(g, 1.4, 0.1, 1.4, wood, 0, 0.8, 0); for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) B(g, 0.1, 0.8, 0.1, dark, dx, 0.4, dz); S(g, 0.16, M('#ff5a5f'), 0.2, 0.95, 0); S(g, 0.12, M('#ffd23f'), -0.2, 0.92, 0.2); }
      else if (f.kind === 'plant') { C(g, 0.35, 0.28, 0.5, M('#c46a3a'), 0, 0.25, 0); for (let i = 0; i < 5; i++) S(g, 0.32, M('#4caf50'), Math.sin(i * 1.3) * 0.25, 0.75 + (i % 2) * 0.3, Math.cos(i * 1.3) * 0.25); }
      else if (f.kind === 'lamp') { C(g, 0.25, 0.3, 0.1, dark, 0, 0.05, 0); C(g, 0.04, 0.04, 1.5, dark, 0, 0.8, 0); C(g, 0.2, 0.4, 0.4, M('#fff1a8', { emissive: '#ffd23f', emissiveIntensity: 0.8 }), 0, 1.6, 0); const l = new THREE.PointLight('#ffe08a', 4, 7, 1.6); l.position.y = 1.5; g.add(l); }
      else if (f.kind === 'sofa') { B(g, lw, 0.45, ld * 0.8, M(mine), 0, 0.25, 0.1); B(g, lw, 0.6, 0.25, M(mine), 0, 0.6, ld / 2 - 0.2); for (const s of [-1, 1]) B(g, 0.25, 0.6, ld * 0.8, M(mine), s * (lw / 2 - 0.12), 0.45, 0.1); B(g, lw - 0.6, 0.12, ld * 0.6, white, 0, 0.53, 0.05); }
      else if (f.kind === 'tv') { B(g, lw, 0.6, 0.6, dark, 0, 0.3, 0); B(g, lw - 0.3, 1.1, 0.1, M('#111'), 0, 1.2, 0); B(g, lw - 0.45, 0.95, 0.02, M('#3a86ff', { emissive: '#3a86ff', emissiveIntensity: 0.7 }), 0, 1.2, 0.06); }
      else if (f.kind === 'books') { B(g, lw, 2.2, ld * 0.5, wood, 0, 1.1, -ld * 0.2); const cols = ['#e63946', '#3a86ff', '#ffd23f', '#8ac926', '#9b5de5']; for (let sh = 0; sh < 3; sh++) for (let i = 0; i < 6; i++) B(g, (lw - 0.3) / 7, 0.45, 0.4, M(cols[(i + sh) % 5]), -lw / 2 + 0.3 + i * (lw - 0.3) / 6, 0.5 + sh * 0.65, -ld * 0.05); }
      else if (f.kind === 'kitchen') { B(g, lw, 1, ld * 0.7, white, 0, 0.5, -ld * 0.1); B(g, lw, 0.08, ld * 0.75, M('#8a8f99'), 0, 1.04, -ld * 0.1); C(g, 0.22, 0.22, 0.05, dark, -lw / 4, 1.1, -ld * 0.1); C(g, 0.22, 0.22, 0.05, dark, lw / 4, 1.1, -ld * 0.1); }
      else if (f.kind === 'fridge') { B(g, 1.2, 2.2, 1.1, M('#dfe7ef'), 0, 1.1, -0.1); B(g, 0.06, 0.5, 0.06, M('#8a8f99'), 0.4, 1.5, -0.68); }
      else if (f.kind === 'piano') { B(g, lw, 1.1, ld * 0.6, M('#16181d', { metalness: 0.3, roughness: 0.25 }), 0, 0.55, -ld * 0.15); B(g, lw - 0.2, 0.06, 0.3, white, 0, 1.12, ld * 0.15); for (let i = 0; i < 7; i++) B(g, 0.08, 0.05, 0.18, M('#111'), -lw / 2 + 0.4 + i * (lw - 0.8) / 6, 1.16, ld * 0.1); }
      else if (f.kind === 'fountain') { C(g, 0.95, 1.05, 0.5, white, 0, 0.25, 0, 24); C(g, 0.8, 0.8, 0.06, M('#4fc3e8', { emissive: '#4fc3e8', emissiveIntensity: 0.3 }), 0, 0.48, 0, 24); C(g, 0.15, 0.2, 1.2, white, 0, 0.9, 0); S(g, 0.3, M('#4fc3e8', { transparent: true, opacity: 0.7 }), 0, 1.6, 0); }
      else if (f.kind === 'arcade') { B(g, 1.1, 2, 1, M(mine), 0, 1, 0); B(g, 0.85, 0.65, 0.05, M('#111', { emissive: '#8ac926', emissiveIntensity: 0.5 }), 0, 1.45, -0.52); B(g, 0.9, 0.1, 0.4, dark, 0, 1, -0.6); S(g, 0.07, M('#e63946'), -0.2, 1.1, -0.65); }
      else if (f.kind === 'rug') { const o = C(g, 1.6, 1.6, 0.03, M(f.fur ? '#9fb59a' : mine, { roughness: 1, flatShading: true }), 0, 0.02, 0, f.fur ? 9 : 32); o.scale.z = 0.7; o.castShadow = false; if (f.fur) for (const [dx, dz] of [[-1.5, -0.6], [1.5, -0.6], [-1.4, 0.7], [1.4, 0.7], [0, -1.2]]) { const pw = C(g, 0.25, 0.25, 0.03, M('#9fb59a', { roughness: 1 }), dx, 0.02, dz, 6); pw.castShadow = false; } }
      else if (f.kind === 'fireplace') { // stone fireplace with a chimney, a fire and a pot hanging over it
        const stone = M('#b9c3c9', { flatShading: true }), warm = M('#e6c36a', { emissive: '#ffb347', emissiveIntensity: 0.35 });
        B(g, 3.2, 2.2, 1.1, stone, 0, 1.1, -0.45); B(g, 1.9, 1.3, 0.2, warm, 0, 0.75, 0.05); B(g, 1.6, 1.1, 0.3, M('#2b1d14'), 0, 0.65, 0.0);
        B(g, 3.5, 0.16, 1.3, wood, 0, 2.25, -0.35); B(g, 1.6, 3.2, 0.9, stone, 0, 3.9, -0.55);
        const hearth = C(g, 1.5, 1.5, 0.12, M('#d9c9a3', { flatShading: true }), 0, 0.06, 0.25, 10); hearth.scale.z = 0.55;
        for (const [dx, h] of [[-0.25, 0.55], [0.2, 0.7], [0, 0.45]]) { const fl = C(g, 0, 0.2, h, M('#ff8c42', { emissive: '#ff6a1a', emissiveIntensity: 1.6 }), dx, 0.25 + h / 2, 0.15, 6); fl.name = 'flame'; fl.castShadow = false; }
        for (const s2 of [-1, 1]) B(g, 0.9, 0.16, 0.16, wood, s2 * 0.2, 0.2, 0.2).rotation.y = s2 * 0.6;
        const pot = S(g, 0.32, M('#5f7f5a', { metalness: 0.3, roughness: 0.5 }), 0, 0.95, 0.15); pot.scale.y = 0.8;
        B(g, 1.8, 0.05, 0.05, dark, 0, 1.35, 0.15); B(g, 0.03, 0.3, 0.03, dark, 0, 1.2, 0.15);
        const fire = new THREE.PointLight('#ff9a3c', 8, 9, 1.5); fire.position.set(0, 1, 0.8); g.add(fire);
        (this.roomFx ||= []).push({ fire, flames: g.children.filter((m) => m.name === 'flame') });
      }
      else if (f.kind === 'logs') { for (let i = 0; i < 6; i++) { const lg = C(g, 0.17, 0.17, 1.2, M('#9c6644', { flatShading: true }), (i % 3 - 1) * 0.36 + (i >= 3 ? 0.18 : 0), 0.17 + (i >= 3 ? 0.3 : 0), -0.2, 8); lg.rotation.x = Math.PI / 2; if (i >= 5) lg.position.x = 0; } }
      else if (f.kind === 'chest') { B(g, 1.3, 0.7, 0.85, M('#b07a4a'), 0, 0.35, 0); const lid = C(g, 0.43, 0.43, 1.3, M('#a06a3a'), 0, 0.7, 0, 12); lid.rotation.z = Math.PI / 2; lid.scale.set(1, 1, 1); B(g, 1.34, 0.1, 0.9, M('#8a8f99', { metalness: 0.6 }), 0, 0.5, 0); B(g, 0.22, 0.26, 0.06, gold, 0, 0.62, -0.45); }
      else if (f.kind === 'pantry') { B(g, 1.6, 2, 0.7, M('#5c6b7a'), 0, 1, -0.3); for (let sh = 0; sh < 3; sh++) { B(g, 1.5, 0.06, 0.6, wood, 0, 0.45 + sh * 0.6, -0.22); for (let i = 0; i < 3; i++) { const jar = C(g, 0.15, 0.15, 0.32, M(['#9fc5a8', '#e9c46a', '#e07a5f', '#b5c99a'][(i + sh) % 4], { transparent: true, opacity: 0.85 }), -0.45 + i * 0.45, 0.65 + sh * 0.6, -0.15, 10); jar.castShadow = false; } } }
      else if (f.kind === 'window') { const fr = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 8, 24), wood); fr.position.set(0, 2.1, 0); g.add(fr); const gl = new THREE.Mesh(new THREE.CircleGeometry(0.58, 24), M('#fff6d8', { emissive: '#ffe9a8', emissiveIntensity: 0.6 })); gl.position.set(0, 2.1, -0.01); g.add(gl); for (const a of [0, Math.PI / 2]) B(g, 1.1, 0.05, 0.05, wood, 0, 2.1, 0.02).rotation.z = a; }
      else if (f.kind === 'tools') { B(g, 1.6, 0.25, 0.1, wood, 0, 2.3, 0); for (let i = 0; i < 4; i++) { B(g, 0.05, 0.5, 0.05, M('#8a8f99', { metalness: 0.6 }), -0.55 + i * 0.36, 1.95, 0.08); S(g, 0.1, M(['#8a8f99', '#c46a3a', '#8a8f99', '#ffffff'][i], { metalness: 0.4 }), -0.55 + i * 0.36, 1.68, 0.08); } }
      else if (f.kind === 'fish') { B(g, 1.1, 0.6, 0.08, wood, 0, 2.0, 0); const fsh = S(g, 0.25, M('#7fc8d6'), 0, 2.0, 0.08); fsh.scale.set(1.5, 0.7, 0.3); const tail = C(g, 0, 0.18, 0.3, M('#7fc8d6'), 0.42, 2.0, 0.08, 3); tail.rotation.z = Math.PI / 2; }
      else if (f.kind === 'ladder') { for (const s2 of [-0.4, 0.4]) B(g, 0.08, 3.2, 0.08, wood, s2, 1.55, 0).rotation.x = -0.12; for (let i = 0; i < 6; i++) B(g, 0.8, 0.06, 0.08, wood, 0, 0.35 + i * 0.5, -0.04 - i * 0.06); }
      else if (f.kind === 'picture') { B(g, 1.6, 1.1, 0.08, gold, 0, 2.2, 0); B(g, 1.4, 0.9, 0.04, M('#8fd3ff'), 0, 2.2, 0.05); B(g, 1.4, 0.3, 0.05, M('#6fbf4a'), 0, 1.9, 0.06); }
      g.position.set(cx, 0, cz); if (f.rot) g.rotation.y = f.rot;
      this.world.add(g);
    }
  }
  // a room inside a house as a cosy cottage: cream walls with wooden beams, low at the front so you can look in
  buildRoomShell() {
    const st = this.stage, plaster = new THREE.MeshStandardMaterial({ color: '#f3e6d3', roughness: 0.9 }), beam = new THREE.MeshStandardMaterial({ color: '#8a5a2e', roughness: 0.8, flatShading: true });
    const thatch = new THREE.MeshStandardMaterial({ color: '#d9a94e', roughness: 1, flatShading: true });
    const add = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; this.world.add(o); return o; };
    const HT = 3.6, W = st.W, H = st.H;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const front = r === H - 1;
      if (st.at(r, c) !== '#' && !(front && st.at(r, c) === 'U')) continue;
      const h = front ? 0.8 : HT, x = c * CELL, z = r * CELL;
      add(CELL + 0.04, h, CELL + 0.04, plaster, x, h / 2 - 0.02, z);
      add(CELL + 0.1, 0.24, CELL + 0.1, beam, x, h, z); // a beam along the top
      if (!front && (r + c) % 3 === 0) add(0.26, h, 0.26, beam, x + (c === 0 ? 1.02 : c === W - 1 ? -1.02 : 0), h / 2, z + (r === 0 ? 1.02 : 0)); // posts
    }
    // roof beams across the room and a thatched slope over the back, cut away so you can see in
    for (let r = 2; r < H - 2; r += 3) add((W - 1) * CELL, 0.22, 0.22, beam, (W - 1) * CELL / 2, HT + 0.3, r * CELL);
    for (const c of [0, W - 1]) add(0.3, 0.3, (H - 1) * CELL, beam, c * CELL, HT + 0.15, (H - 1) * CELL / 2);
    const roof = add((W + 0.5) * CELL, 0.35, 3.6, thatch, (W - 1) * CELL / 2, HT + 1.05, -0.3); roof.rotation.x = 0.55;
    add((W + 0.6) * CELL, 0.3, 0.3, beam, (W - 1) * CELL / 2, HT + 0.2, 1.3);
    this.roomFx = [];
  }
  buildDock() {
    const st = this.stage, reg = (st.def.regions || []).find((g) => g.name === 'Circle Town');
    this.dock = null;
    if (!reg) return;
    let zr = -1, zc = -1;
    for (let r = reg.r0; r <= reg.r1; r++) for (let c = reg.c0; c <= reg.c1; c++) if (st.at(r, c) === 'Z') { if (zr < 0) zc = c; zr = r; }
    if (zr < 0) return;
    let r = zr + 1;
    while (st.at(r, zc) === '~' && r < reg.r1) r++;
    if (r - zr < 2) return;
    const x = zc * CELL, shoreZ = r * CELL - CELL / 2, wood = new THREE.MeshStandardMaterial({ color: '#b8814a', roughness: 0.85, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#8a5a2e', roughness: 0.9, flatShading: true });
    const len = (r - zr - 1) * CELL - 0.6, grp = new THREE.Group();
    for (let i = 0; i < Math.floor(len / 0.5); i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.42), wood); p.position.set(0, 0.12, -0.3 - i * 0.5); p.castShadow = p.receiveShadow = true; grp.add(p); }
    for (const dz of [-0.4, -len + 0.2]) for (const dx of [-0.75, 0.75]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.3, 6), dark); post.position.set(dx, -0.2, dz); grp.add(post); }
    const sign = labelSprite('⛵ Palm Island', '#1fb5a8'); sign.position.set(-1.1, 2, -0.4); sign.scale.set(2.4, 0.6, 1); grp.add(sign);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 6), dark); pole.position.set(-1.1, 0.85, -0.4); grp.add(pole);
    grp.position.set(x, 0, shoreZ); this.world.add(grp);
    const raft = makeRaft(); raft.position.set(x + 1.9, 0, shoreZ - len + 0.6); raft.rotation.y = Math.PI / 2; raft.scale.setScalar(0.8); this.world.add(raft);
    this.dock = { x, z: shoreZ + 0.6, raft };
  }
  // spring flowers in every town, their heads in the town's own shape (a square, a circle, a star...)
  buildFlowers() {
    const st = this.stage, dummy = new THREE.Object3D(), col = new THREE.Color();
    const stems = [], heads = {};
    for (const g of st.def.regions || []) {
      if (g.kind !== 'town') continue;
      const tone = ['#ff8fc8', '#ffffff', '#ffd23f', '#c77dff', '#ff6b8b', TOWNS[g.shape].color];
      for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) {
        if (st.at(r, c) !== '.' || this.heightAt(r, c) > 0.1) continue;
        for (let k = 0; k < 2; k++) {
          const h = hash(r, c, 31 + k);
          if (h > 0.26) continue;
          const x = c * CELL + (hash(r, c, 41 + k) - 0.5) * 1.6, z = r * CELL + (hash(r, c, 51 + k) - 0.5) * 1.6, y = 0.25 + h * 0.6;
          stems.push({ x, z, y });
          (heads[g.shape] ||= []).push({ x, z, y, ry: h * 40, c: tone[Math.floor(hash(r, c, 61 + k) * tone.length)] });
        }
      }
    }
    this.flowers = new THREE.Group();
    const stemM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.03, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#3f8f3a' }), stems.length);
    stems.forEach((s, i) => { dummy.position.set(s.x, 0, s.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, s.y, 1); dummy.updateMatrix(); stemM.setMatrixAt(i, dummy.matrix); });
    this.flowers.add(stemM);
    for (const [shape, list] of Object.entries(heads)) {
      const m = new THREE.InstancedMesh(solidGeo(shape), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.08 }), list.length);
      list.forEach((f, i) => { dummy.position.set(f.x, f.y + 0.08, f.z); dummy.rotation.set(-0.6, f.ry, 0, 'YXZ'); dummy.scale.setScalar(0.4); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col.set(f.c)); });
      this.flowers.add(m);
    }
    this.flowers.visible = false;
    this.world.add(this.flowers);
  }
  // ---------- Palm Island: a low-poly island in a turquoise lagoon ----------
  buildIsland() {
    const W = this.world, anim = (this.isleAnim = { palms: [], raft: null, fire: null, light: null });
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o });
    const at = (r, c) => ({ x: c * CELL, z: r * CELL });
    const add = (m, x, y, z, cast = true) => { m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; W.add(m); return m; };
    // the sea all round, a lighter shallow ring round the beach, and a soft sandy shore
    const sea = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), M('#2fb4d6', { roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88, flatShading: false }));
    add(sea, 19 * CELL, -0.17, 14.5 * CELL, false);
    const shallow = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), M('#79e0dc', { transparent: true, opacity: 0.55, roughness: 0.3, flatShading: false }));
    shallow.scale.set(31, 1, 19); add(shallow, 19 * CELL, -0.16, 14.5 * CELL, false);
    // smooth sand over the whole island (it hides the square tiles), with a soft green on the grassy corner
    const shore = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.08, 0.6, 48), M('#f4e0a8', { flatShading: false, roughness: 0.95 }));
    shore.scale.set(27.2, 1, 15.6); add(shore, 19 * CELL, -0.29, 14.5 * CELL, false);
    const green = new THREE.Mesh(new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), M('#7cc95a', { flatShading: false }));
    green.scale.set(9.5, 1, 7.5); add(green, 12.7 * CELL, 0.02, 13 * CELL, false);
    // a few darker sand patches so the beach isn't flat
    for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), M('#e9d197', { flatShading: false })); d.scale.set(1.5 + hash(i, 4) * 2, 1, 1 + hash(i, 5) * 1.5); add(d, (14 + hash(i, 6) * 18) * CELL, 0.015, (10 + hash(i, 7) * 9) * CELL, false); }
    // palm trees: a curved trunk of rings, a crown of drooping fronds, coconuts
    const trunkM = [M('#a86f3c'), M('#8a5a2e')], frondM = [M('#4cae4f'), M('#3b9440')], nutM = M('#6b4423');
    const frondGeo = (() => { const g = new THREE.ConeGeometry(0.45, 2.6, 4, 1); g.scale(1, 1, 0.25); g.translate(0, 1.3, 0); return g; })();
    const palm = (r, c, h, lean, rot) => {
      const { x, z } = at(r, c), grp = new THREE.Group();
      let px = 0, py = 0;
      for (let i = 0; i < h; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.26 - i * 0.012, 0.3 - i * 0.012, 0.6, 7), trunkM[i % 2]);
        seg.position.set(px, py + 0.3, 0); seg.rotation.z = -lean * (i / h); seg.castShadow = true; grp.add(seg);
        px += Math.sin(lean * (i / h)) * 0.6; py += 0.56;
      }
      const crown = new THREE.Group(); crown.position.set(px, py, 0);
      for (let i = 0; i < 7; i++) {
        const f = new THREE.Mesh(frondGeo, frondM[i % 2]); f.rotation.set(0, (i / 7) * Math.PI * 2, 1.15 + (i % 2) * 0.25, 'YXZ'); f.castShadow = true; crown.add(f);
      }
      for (let i = 0; i < 3; i++) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 5), nutM); n.position.set(Math.cos(i * 2.1) * 0.25, -0.2, Math.sin(i * 2.1) * 0.25); crown.add(n); }
      grp.add(crown); grp.rotation.y = rot;
      add(grp, x, 0, z);
      anim.palms.push({ crown, ph: r + c });
    };
    palm(10, 10, 9, 0.35, 0.4); palm(8, 16, 11, 0.25, 2.2); palm(9, 25, 10, 0.4, 1.2); palm(13, 8, 7, 0.5, -0.3); palm(17, 11, 8, 0.3, 3.4); palm(19, 26, 9, 0.45, -1.4);
    // the hut on stilts: wooden walls, a green roof, steps down to the sand and a little porch
    {
      const hx = 20.5 * CELL, hz = 11.5 * CELL, wood = M('#d9a066'), dark = M('#9c6a3a'), roofM = M('#5cbf55');
      for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.2, 6), dark), hx + dx, 0.6, hz + dz);
      add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.25, 4.6), dark), hx, 1.25, hz + 0.3);
      add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.4), wood), hx, 2.45, hz - 0.2);
      for (let i = 0; i < 4; i++) add(new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.06, 3.45), dark), hx, 1.7 + i * 0.5, hz - 0.2, false); // plank lines
      const roof = add(new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.9, 4), roofM), hx, 4.5, hz - 0.2); roof.rotation.y = Math.PI / 4;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.08), M('#5a3a1e')), hx, 2.1, hz + 1.53, false); // door
      add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.08), M('#bfe6ff', { emissive: '#ffd27a', emissiveIntensity: 0.2 })), hx + 1.72, 2.6, hz - 0.2, false).rotation.y = Math.PI / 2;
      for (let i = 0; i < 4; i++) add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.45), wood), hx, 1.1 - i * 0.3, hz + 2.75 + i * 0.42); // steps
      for (const dx of [-1.9, 1.9]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 5), dark), hx + dx, 1.9, hz + 2.5);
      add(new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.08, 0.08), dark), hx, 2.4, hz + 2.5);
    }
    // a little frame of posts and beams by the grass, and a fence
    {
      const dark = M('#9c6a3a'), { x, z } = at(15, 15);
      for (const [dx, dz] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2, 0.16), dark), x + dx, 1, z + dz);
      for (const dz of [-0.8, 0.8]) add(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.16), dark), x, 2, z + dz);
      for (let i = 0; i < 6; i++) add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), dark), (7.5 + i * 0.9) * CELL / 1.6 + 6, 0.35, 18.6 * CELL);
    }
    // rocks: chunky low-poly boulders in a warm stone colour, on the beach and out in the water
    const rockM = [M('#c98a74'), M('#b97a66'), M('#d79c86')];
    const rock = (x, z, s, sy = 1, ry = 0) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockM[Math.floor(Math.abs(x * 7 + z) % 3)]); m.scale.set(s, s * sy, s * 0.9); m.rotation.set(0.3, ry, 0.2); add(m, x, s * sy * 0.45 - 0.2, z); };
    rock(29 * CELL, 10 * CELL, 1.5, 1.3, 0.4); rock(30 * CELL, 16 * CELL, 1.2, 1.1, 1.1); rock(9 * CELL, 9 * CELL, 0.8); rock(25 * CELL, 20.5 * CELL, 0.7);
    rock(35 * CELL, 19 * CELL, 1.3, 2.2, 0.3); rock(31 * CELL, 23 * CELL, 0.9, 2.6, 1.2); rock(5 * CELL, 12 * CELL, 1.1, 0.7); rock(12 * CELL, 23.5 * CELL, 0.6, 1.8);
    // the stone arch the waves carved, standing in the lagoon
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.2, 1.15, 5, 9, Math.PI), rockM[0]);
    arch.rotation.y = -0.5; arch.castShadow = true; add(arch, 35 * CELL, -0.3, 11 * CELL);
    // a raft with a sail, bobbing by the beach
    {
      const raft = makeRaft();
      raft.position.set(5.6 * CELL, 0, 15 * CELL); raft.rotation.y = 0.2; W.add(raft);
      anim.raft = raft;
      this.homeSpot = { x: 7 * CELL, z: 15 * CELL, label: 'Sail home ⛵' }; // stand by it on the beach to sail home
    }
    // the campfire: a ring of stones, crossed logs, flames and a warm flickering light
    {
      const { x, z } = at(16, 24);
      for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), rockM[2]); s.position.set(x + Math.cos(i * 0.9) * 0.6, 0.1, z + Math.sin(i * 0.9) * 0.6); W.add(s); }
      for (const a of [0.5, -0.5]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 6).rotateZ(Math.PI / 2), M('#8a5a2e')); l.rotation.y = a; l.position.set(x, 0.12, z); W.add(l); }
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 6), new THREE.MeshBasicMaterial({ color: '#ff9a2a' }));
      fire.position.set(x, 0.55, z); W.add(fire);
      const light = new THREE.PointLight('#ffb35a', 6, 8, 1.6); light.position.set(x, 1.2, z); W.add(light);
      anim.fire = fire; anim.light = light;
      // logs to sit on
      for (const [dx, dz, ry] of [[-1.5, 0.3, 0.3], [1.4, -0.4, -0.2]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 7).rotateZ(Math.PI / 2), M('#a5703c')); l.rotation.y = ry; add(l, x + dx, 0.2, z + dz); }
    }
    // grass tufts and flowers on the green, shells on the sand
    const tuft = new THREE.ConeGeometry(0.12, 0.45, 4), grassM = M('#3f9e3a');
    for (let i = 0; i < 60; i++) {
      const r = 9.5 + hash(i, 1) * 7.5, c = 8.5 + hash(i, 2) * 8.5;
      if (this.stage.at(Math.round(r), Math.round(c)) !== '.') continue;
      add(new THREE.Mesh(tuft, grassM), c * CELL, 0.2, r * CELL, false);
      if (i % 4 === 0) add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), M(['#ff6b8b', '#ffffff', '#ffd23f'][i % 3])), c * CELL + 0.2, 0.42, r * CELL, false);
    }
    // the far island on the horizon
    {
      const far = new THREE.Group();
      const sand = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 1.2, 16), M('#f2dca4')); far.add(sand);
      const green = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M('#3d9a4a')); green.scale.y = 0.45; green.position.y = 0.5; far.add(green);
      far.position.set(19 * CELL + 120, -0.3, 14.5 * CELL - 150); W.add(far);
    }
  }
  // ---------- the cosy towns: each shape's town as its own little low-poly world ----------
  cozyKit() {
    const W = this.world, anim = (this.isleAnim = { palms: [], raft: null, fire: null, light: null, trees: [], blades: null, statue: null, lamps: [], spin: [], bob: [] });
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...o });
    const add = (m, x, y, z, cast = true) => { m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; W.add(m); return m; };
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const at = (r, c) => ({ x: c * CELL, z: r * CELL });
    const glow = (color, k = 0.9) => M(color, { emissive: color, emissiveIntensity: k });
    const lay = this.stage.def.layout;
    const home = (label) => { this.homeSpot = { x: lay.home[1] * CELL, z: lay.home[0] * CELL, label }; };
    return { W, anim, M, add, box, at, glow, lay, home, cx: 19.5 * CELL, cz: 14.5 * CELL };
  }
  // a star outline (points alternate between R and r), squashed front to back by sq, for flat star shapes
  static starShape(R, r, sq = 1) {
    const s = new THREE.Shape();
    for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, -Math.sin(a) * k * sq); }
    return s;
  }
  // a flat shape lying on the ground (top at y = top), thickness d
  slab(shape, d, mat, top = 0.03) {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }).rotateX(-Math.PI / 2), mat);
    m.position.y = top - d; m.receiveShadow = true; return m;
  }

  // Square Town: cube cottages round a fountain plaza, out on open farmland
  buildSquareLand() {
    const { W, anim, M, add, box, at, glow, lay, home, cx, cz } = this.cozyKit();
    // the land goes on as far as you can see: a green plain, patchwork fields, rolling hills and a red barn
    add(new THREE.Mesh(new THREE.CircleGeometry(420, 48).rotateX(-Math.PI / 2), M('#8fd16a', { roughness: 0.95, flatShading: false })), cx, 0.012, cz, false);
    const fieldC = ['#e9c46a', '#a7d36b', '#c8945a', '#d9e27a', '#7fbf4d'];
    const fields = [[-24, 6, 30, 22], [-24, 34, 30, 26], [104, 8, 30, 24], [104, 40, 30, 24], [8, -26, 26, 22], [44, -26, 30, 22], [78, -26, 24, 22], [-20, 76, 34, 26], [96, 78, 34, 26]];
    fields.forEach(([x, z, w, d], i) => {
      add(box(w, 0.06, d, M(fieldC[i % 5], { roughness: 1 })), x, 0.03, z, false);
      for (let k = 1; k < w / 2.2; k++) add(box(0.5, 0.3, d - 2, M(fieldC[(i + 1) % 5])), x - w / 2 + k * 2.2, 0.15, z, false); // crop rows
    });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, d = 150 + hash(i, 31) * 70, s = 25 + hash(i, 32) * 30; const h = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), M(['#7cc95a', '#6bb84e', '#8fd16a'][i % 3])); h.scale.set(s, s * 0.35, s); add(h, cx + Math.cos(a) * d, -2, cz + Math.sin(a) * d, false); }
    { // the barn and silo
      const bx = cx + 70, bz = cz - 55;
      add(box(10, 6, 8, M('#d64545')), bx, 3, bz);
      const rf = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 8.4, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), M('#5a3a2e')); add(rf, bx, 7.2, bz).scale.set(1, 0.55, 1);
      add(box(3, 4, 0.2, M('#ffffff')), bx, 2, bz + 4.05, false);
      add(new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 10, 10), M('#cfd6dd')), bx + 8, 5, bz);
      add(new THREE.Mesh(new THREE.SphereGeometry(2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M('#9aa6b2')), bx + 8, 10, bz);
    }
    // cobbled paths through the village and a dirt road south to the signpost home
    const stoneM = [M('#d8ccb4'), M('#cbbda0'), M('#e4dac6')];
    add(box(30.2 * CELL, 0.05, 2 * CELL, stoneM[0]), 19 * CELL, 0.03, 14.5 * CELL, false);
    add(box(2 * CELL, 0.05, 15 * CELL, stoneM[0]), 19.5 * CELL, 0.03, 14.5 * CELL, false);
    add(box(2 * CELL, 0.04, 60, M('#c9a876')), 19.5 * CELL, 0.025, 22 * CELL + 30, false);
    for (let i = 0; i < 90; i++) {
      const across = hash(i, 11) < 0.6, x = across ? (4.5 + hash(i, 12) * 29.5) * CELL : (18.7 + hash(i, 13) * 1.6) * CELL, z = across ? (13.7 + hash(i, 14) * 1.6) * CELL : (7 + hash(i, 15) * 15) * CELL;
      const t = box(0.5 + hash(i, 16) * 0.4, 0.05, 0.5 + hash(i, 17) * 0.4, stoneM[1 + (i % 2)]); t.rotation.y = hash(i, 18) * 0.5; add(t, x, 0.06, z, false);
    }
    // cube cottages with pointy roofs, a door to the path, windows, a chimney and a flower box
    const white = M('#fff8ee'), doorM = M('#7a4b2a'), glass = M('#bfe6ff', { emissive: '#ffcf6e', emissiveIntensity: 0.15 });
    anim.lamps.push(glass);
    for (const [r, c, wall, roof, face] of lay.houses) {
      const g = new THREE.Group();
      const base = box(3.6, 0.35, 3.6, white); base.position.y = 0.17; g.add(base);
      const body = box(3.3, 2.5, 3.3, M(wall)); body.position.y = 1.55; body.castShadow = true; g.add(body);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.9, 4), M(roof)); rf.rotation.y = Math.PI / 4; rf.position.y = 3.75; rf.castShadow = true; g.add(rf);
      const ch = box(0.45, 0.9, 0.45, M('#a7a29a')); ch.position.set(0.8, 4.1, -0.5); g.add(ch);
      const d = box(0.8, 1.35, 0.08, doorM); d.position.set(0, 0.98, 1.66); g.add(d);
      for (const wx of [-1.05, 1.05]) { const w = box(0.6, 0.6, 0.08, glass); w.position.set(wx, 1.9, 1.66); g.add(w); const sill = box(0.75, 0.1, 0.18, white); sill.position.set(wx, 1.55, 1.72); g.add(sill); }
      for (const wz of [-0.6, 0.6]) { const w = box(0.08, 0.6, 0.6, glass); w.position.set(1.66, 1.9, wz); g.add(w); }
      const fb = box(1.6, 0.3, 0.4, M('#9c6a3a')); fb.position.set(-1.0, 0.15, 2.05); g.add(fb);
      for (let k = 0; k < 4; k++) { const f = box(0.18, 0.18, 0.18, M(['#ff6b8b', '#ffd23f', '#ffffff', '#c77dff'][(k + r) % 4])); f.position.set(-1.6 + k * 0.38, 0.42, 2.05); f.rotation.y = k; g.add(f); }
      g.rotation.y = face > 0 ? 0 : Math.PI;
      add(g, (c + 0.5) * CELL, 0, (r + 0.5) * CELL);
    }
    // the fountain: a square basin, a pillar and a golden cube spinning on top
    {
      const stone = M('#e8e1d4');
      for (const [dx, dz, w, d] of [[0, -1.9, 4, 0.4], [0, 1.9, 4, 0.4], [-1.9, 0, 0.4, 4], [1.9, 0, 0.4, 4]]) add(box(w, 0.7, d, stone), cx + dx, 0.35, cz + dz);
      add(box(3.5, 0.1, 3.5, M('#5fd3e8', { emissive: '#2a8fb0', emissiveIntensity: 0.15, roughness: 0.2 })), cx, 0.5, cz, false);
      add(box(0.8, 1.3, 0.8, stone), cx, 0.95, cz);
      anim.statue = add(box(1.1, 1.1, 1.1, M('#ffd23f', { metalness: 0.4, roughness: 0.35, emissive: '#7a5a00', emissiveIntensity: 0.15 })), cx, 2.4, cz);
    }
    // cube trees
    const leafM = [M('#5cbf55'), M('#4aa84a'), M('#79d16a')], trunkM = M('#9c6a3a');
    for (const [r, c] of lay.trees) {
      const g = new THREE.Group(), top = new THREE.Group();
      const tr = box(0.4, 1.5, 0.4, trunkM); tr.position.y = 0.75; tr.castShadow = true; g.add(tr);
      const a = box(1.7, 1.3, 1.7, leafM[(r + c) % 3]); a.position.y = 0.4; a.rotation.y = 0.3; a.castShadow = true; top.add(a);
      const b = box(1.15, 0.9, 1.15, leafM[(r + c + 1) % 3]); b.position.y = 1.35; b.rotation.y = 0.9; b.castShadow = true; top.add(b);
      top.position.y = 1.5; g.add(top); g.rotation.y = hash(r, c) * 3;
      add(g, c * CELL, 0, r * CELL); anim.trees.push({ top, ph: r * 0.7 + c });
    }
    // the windmill with four square sails
    {
      const x = 25.5 * CELL, z = 18.5 * CELL;
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 4.4, 4).rotateY(Math.PI / 4), M('#fff1dc')), x, 2.2, z);
      add(box(1.9, 1.3, 1.9, M('#d9536b')), x, 5, z);
      add(box(0.7, 1.1, 0.08, doorM), x, 0.55, z + 1.42, false);
      const hub = new THREE.Group(); hub.position.set(x, 5, z + 1.1);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group(); arm.rotation.z = (i * Math.PI) / 2;
        const bar = box(0.14, 2.6, 0.08, trunkM); bar.position.y = 1.3; arm.add(bar);
        const sail = box(0.75, 1.8, 0.04, M('#ffffff')); sail.position.set(0.45, 1.6, 0); arm.add(sail);
        hub.add(arm);
      }
      W.add(hub); anim.spin.push({ obj: hub, axis: 'z', speed: 0.9 });
    }
    // lamp posts, crates (three hide gems), cube bushes and white fences
    const lampM = glow('#fff3c4', 0.2); anim.lamps.push(lampM);
    for (const [r, c] of [[13, 9], [16, 13], [13, 25], [16, 29], [9, 18], [20, 21], [13, 17.5], [16, 21.5]]) {
      const { x, z } = at(r, c);
      add(box(0.14, 2.2, 0.14, M('#3d4a5c')), x, 1.1, z);
      add(box(0.45, 0.45, 0.45, lampM), x, 2.35, z, false);
      add(box(0.55, 0.1, 0.55, M('#3d4a5c')), x, 2.62, z, false);
    }
    for (const [r, c] of [[12, 10], [17, 29], [20, 10], [12, 12], [18, 28]]) { const { x, z } = at(r, c); add(box(0.9, 0.9, 0.9, M('#c8904f')), x + 0.6, 0.45, z - 0.6).rotation.y = hash(r, c); }
    for (let i = 0; i < 30; i++) {
      const r = 3 + hash(i, 21) * 24, c = 2 + hash(i, 22) * 36;
      if (this.stage.at(Math.round(r), Math.round(c)) !== '.' || crossCell(r, c)) continue;
      const s = 0.4 + hash(i, 23) * 0.35; add(box(s, s, s, leafM[i % 3]), c * CELL, s / 2, r * CELL).rotation.y = hash(i, 24) * 3;
    }
    const postM = M('#fff8ee');
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) add(box(0.16, 0.8, 0.16, postM), 19.5 * CELL + side * (2.6 + i * 2.1), 0.4, 23.6 * CELL);
      add(box(28, 0.1, 0.1, postM), 19.5 * CELL + side * 16.3, 0.6, 23.6 * CELL, false);
    }
    // the signpost home
    {
      const { x, z } = at(lay.home[0], lay.home[1] + 1.3);
      add(box(0.2, 2.4, 0.2, trunkM), x, 1.2, z);
      const sign = add(box(1.8, 0.5, 0.1, M('#e9c46a')), x - 0.4, 2.0, z, false); sign.rotation.y = 0.2;
      add(box(1.2, 0.4, 0.1, M('#f4a261')), x + 0.2, 1.4, z, false).rotation.y = -0.3;
      home('Walk home 🏡');
    }
  }

  // Circle Isle: dome houses in a ring round a round pond, on a round island
  buildCircleIsle() {
    const { W, anim, M, add, box, at, glow, lay, home, cx, cz } = this.cozyKit();
    const disc = (r, color, y, o = {}) => add(new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), M(color, { flatShading: false, ...o })), cx, y, cz, false);
    disc(420, '#2fb4d6', -0.17, { roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88 });
    disc(13.2 * CELL, '#79e0dc', -0.16, { transparent: true, opacity: 0.55, roughness: 0.3 });
    add(new THREE.Mesh(new THREE.CylinderGeometry(11.1 * CELL, 11.5 * CELL, 0.6, 64), M('#f4e0a8', { flatShading: false, roughness: 0.95 })), cx, -0.29, cz, false);
    add(new THREE.Mesh(new THREE.CylinderGeometry(9.4 * CELL, 9.4 * CELL, 0.62, 64), M('#8fd16a', { flatShading: false, roughness: 0.95 })), cx, -0.29, cz, false);
    add(new THREE.Mesh(new THREE.RingGeometry(2.8 * CELL, 4.4 * CELL, 64).rotateX(-Math.PI / 2), M('#d8ccb4', { flatShading: false })), cx, 0.035, cz, false); // the ring road
    add(box(2 * CELL, 0.05, 6 * CELL, M('#d8ccb4')), cx, 0.03, cz + 7 * CELL, false); // the path to the pier
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, rr = 3.6 * CELL + (hash(i, 3) - 0.5) * 2; add(new THREE.Mesh(new THREE.CylinderGeometry(0.35 + hash(i, 4) * 0.2, 0.4, 0.05, 10), M(i % 2 ? '#cbbda0' : '#e4dac6')), cx + Math.cos(a) * rr, 0.06, cz + Math.sin(a) * rr, false); }
    // the round pond with a ball fountain bobbing in the middle
    add(new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.3, 8, 32).rotateX(Math.PI / 2), M('#e8e1d4')), cx, 0.35, cz);
    add(new THREE.Mesh(new THREE.CircleGeometry(1.9, 32).rotateX(-Math.PI / 2), M('#5fd3e8', { emissive: '#2a8fb0', emissiveIntensity: 0.15, roughness: 0.2 })), cx, 0.3, cz, false);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.2, 12), M('#e8e1d4')), cx, 0.9, cz);
    anim.statue = add(new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 14), M('#4cc9f0', { metalness: 0.3, roughness: 0.25, emissive: '#1b6f8a', emissiveIntensity: 0.2 })), cx, 2.3, cz);
    // dome houses: round walls, a dome roof, a round door facing the pond and porthole windows
    const glass = M('#bfe6ff', { emissive: '#ffcf6e', emissiveIntensity: 0.15 }); anim.lamps.push(glass);
    for (const [r, c, color] of lay.houses) {
      const x = (c + 0.5) * CELL, z = (r + 0.5) * CELL, g = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 2, 20), M(color)); wall.position.y = 1; wall.castShadow = true; g.add(wall);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#fff8ee')); dome.position.y = 2; dome.castShadow = true; g.add(dome);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), M(color)); knob.position.y = 3.8; g.add(knob);
      const door = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), M('#7a4b2a')); door.position.set(0, 0.75, 1.68); g.add(door);
      for (const a of [-0.9, 0.9]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), glass); w.position.set(Math.sin(a) * 1.66, 1.3, Math.cos(a) * 1.66); w.rotation.y = a; g.add(w); }
      g.rotation.y = Math.atan2(cx - x, cz - z); // the door faces the pond
      add(g, x, 0, z);
    }
    // round trees: a trunk and a ball of leaves
    const leafM = [M('#5cbf55'), M('#4aa84a'), M('#79d16a')], trunkM = M('#9c6a3a');
    for (const [r, c] of lay.trees) {
      const g = new THREE.Group(), top = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.6, 8), trunkM); tr.position.y = 0.8; tr.castShadow = true; g.add(tr);
      const a = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), leafM[(r + c) % 3]); a.castShadow = true; top.add(a);
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), leafM[(r + c + 1) % 3]); b.position.set(0.6, 0.5, 0.3); top.add(b);
      top.position.y = 2.1; g.add(top);
      add(g, c * CELL, 0, r * CELL); anim.trees.push({ top, ph: r + c });
    }
    // the lighthouse: red and white rings, a glowing lamp and a beam sweeping round
    {
      const { x, z } = at(6, 26);
      for (let i = 0; i < 5; i++) add(new THREE.Mesh(new THREE.CylinderGeometry(0.95 - i * 0.08, 1.05 - i * 0.08, 1.2, 16), M(i % 2 ? '#ffffff' : '#e63946')), x, 0.6 + i * 1.2, z);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.8, 12), glow('#fff3a0', 1)), x, 6.4, z, false);
      add(new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.8, 12), M('#e63946')), x, 7.2, z);
      const beam = new THREE.Group(); beam.position.set(x, 6.4, z);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 10, 16, 1, true).rotateZ(Math.PI / 2).translate(5, 0, 0), new THREE.MeshBasicMaterial({ color: '#fff7c2', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
      beam.add(cone); W.add(beam); anim.spin.push({ obj: beam, axis: 'y', speed: 0.7 });
    }
    // buoys bobbing in the sea, round rocks, flowers
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, b = add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), M(i % 2 ? '#ff7aa8' : '#ffd23f')), cx + Math.cos(a) * 13 * CELL, 0, cz + Math.sin(a) * 12 * CELL); anim.bob.push({ obj: b, base: 0.05, amp: 0.12, sp: 1.4, ph: i }); }
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 2, m = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + hash(i, 5), 0), M(['#c98a74', '#b97a66', '#a7a29a'][i % 3])), cx + Math.cos(a) * (11.4 + hash(i, 6) * 3) * CELL, 0, cz + Math.sin(a) * (11 + hash(i, 7) * 3) * CELL); m.scale.y = 0.7; }
    for (let i = 0; i < 40; i++) { const a = hash(i, 8) * Math.PI * 2, rr = (5 + hash(i, 9) * 3.5) * CELL, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; if (this.stage.at(Math.round(z / CELL), Math.round(x / CELL)) !== '.') continue; add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), M(['#ff6b8b', '#ffffff', '#ffd23f', '#c77dff'][i % 4])), x, 0.14, z, false); }
    // the pier and the raft home
    {
      const plank = [M('#c89b63'), M('#b5864f')];
      for (let i = 0; i < 10; i++) add(box(2 * CELL, 0.12, 0.62, plank[i % 2]), cx, 0.06, (24.2 + i * 0.36) * CELL, false);
      for (const dx of [-1.9, 1.9]) for (const dz of [24.8, 27.4]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 8), M('#8a5a2e')), cx + dx, 0.1, dz * CELL);
      const raft = makeRaft(); raft.position.set(cx, 0, 28.7 * CELL); W.add(raft); anim.raft = raft;
      home('Sail home ⛵');
    }
    // a round far island
    { const far = new THREE.Group(); far.add(new THREE.Mesh(new THREE.CylinderGeometry(10, 12, 1.2, 24), M('#f2dca4'))); const t = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#4aa84a')); t.scale.y = 0.5; t.position.y = 0.5; far.add(t); far.position.set(cx + 120, -0.3, cz - 150); W.add(far); }
  }

  // Triangle Heights: A-frame houses, tents and pine trees on a mountain top above the clouds
  buildTrianglePeak() {
    const { W, anim, M, add, box, at, glow, lay, home, cx, cz } = this.cozyKit();
    const tri = (w, h, d, mat) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), mat); };
    // the plateau: grass on top of a big rocky block with cliffs, and a sea of clouds far below
    add(box(44 * CELL, 0.6, 34 * CELL, M('#9ccf6a', { roughness: 0.95 })), cx, -0.26, cz, false);
    const rock = M('#8d8f99'), rock2 = M('#a3a5ae');
    add(box(44 * CELL, 26, 34 * CELL, rock), cx, -13.6, cz, false);
    for (let i = 0; i < 26; i++) { const side = i % 4, t = hash(i, 41) - 0.5, x = side < 2 ? cx + t * 44 * CELL : cx + (side === 2 ? -1 : 1) * 22 * CELL, z = side < 2 ? cz + (side ? 1 : -1) * 17 * CELL : cz + t * 34 * CELL; const m = add(new THREE.Mesh(new THREE.DodecahedronGeometry(3 + hash(i, 42) * 4, 0), i % 2 ? rock : rock2), x, -4 - hash(i, 43) * 14, z, false); m.scale.y = 1.6; }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, d = 70 + hash(i, 44) * 120, c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), M('#ffffff', { transparent: true, opacity: 0.92 })); const s = 10 + hash(i, 45) * 16; c.scale.set(s * 1.6, s * 0.4, s); add(c, cx + Math.cos(a) * d, -24 - hash(i, 46) * 6, cz + Math.sin(a) * d, false); }
    for (let i = 0; i < 9; i++) { // snowy peaks all round
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 140 + hash(i, 47) * 60, h = 50 + hash(i, 48) * 40, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      add(new THREE.Mesh(new THREE.ConeGeometry(h * 0.6, h, 6), M(i % 2 ? '#7d8496' : '#8a90a2')), x, h / 2 - 30, z, false);
      add(new THREE.Mesh(new THREE.ConeGeometry(h * 0.6 * 0.3, h * 0.3, 6), M('#ffffff')), x, h - 30 - h * 0.15 + 0.5, z, false);
    }
    // dirt paths and little snow patches
    add(box(40 * CELL, 0.05, 2 * CELL, M('#cdb79a')), cx, 0.05, 14.5 * CELL, false);
    add(box(2 * CELL, 0.05, 28 * CELL, M('#cdb79a')), cx, 0.05, cz, false);
    for (let i = 0; i < 10; i++) add(new THREE.Mesh(new THREE.CircleGeometry(1.2 + hash(i, 49) * 1.5, 7).rotateX(-Math.PI / 2), M('#f4f8ff', { flatShading: false })), (2 + hash(i, 50) * 36) * CELL, 0.045, (2 + hash(i, 51) * 26) * CELL, false);
    // A-frame houses: a big triangle roof down to the ground, a wooden front with a door and a round window
    const wood = M('#e8c39e'), doorM = M('#7a4b2a'), glass = M('#bfe6ff', { emissive: '#ffcf6e', emissiveIntensity: 0.15 }); anim.lamps.push(glass);
    for (const [r, c, color] of lay.houses) {
      const g = new THREE.Group(), face = r < 14 ? 1 : -1;
      const roof = tri(3.9, 4.2, 3.4, M(color)); roof.castShadow = true; g.add(roof);
      const front = tri(3.1, 3.35, 0.1, wood); front.position.z = 1.72; g.add(front);
      const back = tri(3.1, 3.35, 0.1, wood); back.position.z = -1.72; g.add(back);
      const door = box(0.75, 1.25, 0.08, doorM); door.position.set(0, 0.62, 1.79); g.add(door);
      const win = new THREE.Mesh(new THREE.CircleGeometry(0.32, 3), glass); win.position.set(0, 2.15, 1.79); win.rotation.z = Math.PI / 2; g.add(win);
      g.rotation.y = face > 0 ? 0 : Math.PI;
      add(g, (c + 0.5) * CELL, 0, (r + 0.5) * CELL);
    }
    // the old pyramid in the middle, with a golden triangle spinning above it
    add(new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 4).rotateY(Math.PI / 4), M('#e0c48a')), cx, 1.6, cz);
    anim.statue = add(new THREE.Mesh(new THREE.TetrahedronGeometry(0.7), M('#ffd23f', { metalness: 0.4, roughness: 0.35, emissive: '#7a5a00', emissiveIntensity: 0.2 })), cx, 4, cz);
    // pine trees: stacked cones with a dusting of snow
    const pine = [M('#2f7d4f'), M('#3b9460')], trunkM = M('#7a4b2a'), snow = M('#ffffff');
    for (const [r, c] of lay.trees) {
      const g = new THREE.Group(), top = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1, 6), trunkM); tr.position.y = 0.5; g.add(tr);
      for (let k = 0; k < 3; k++) { const cn = new THREE.Mesh(new THREE.ConeGeometry(1.2 - k * 0.3, 1.4, 7), pine[k % 2]); cn.position.y = k * 0.8; cn.castShadow = true; top.add(cn); }
      const sc = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.45, 7), snow); sc.position.y = 2.35; top.add(sc);
      top.position.y = 1.3; g.add(top);
      add(g, c * CELL, 0, r * CELL); anim.trees.push({ top, ph: r + c });
    }
    // two tents, a campfire, triangle bunting round the plaza and rocks
    for (const [r, c, color] of [[20, 24, '#4cc9f0'], [20, 26, '#ff7aa8']]) { const t = tri(1.8, 1.5, 1.8, M(color)); add(t, c * CELL, 0, r * CELL); t.rotation.y = 0.4; }
    {
      const { x, z } = at(21.5, 25);
      for (let i = 0; i < 6; i++) add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), rock2), x + Math.cos(i) * 0.5, 0.1, z + Math.sin(i) * 0.5, false);
      const fire = add(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 5), new THREE.MeshBasicMaterial({ color: '#ff9a2a' })), x, 0.45, z, false);
      const light = new THREE.PointLight('#ffb35a', 5, 8, 1.6); light.position.set(x, 1.1, z); W.add(light);
      anim.fire = fire; anim.light = light;
    }
    const flagC = ['#e63946', '#ffd23f', '#4cc9f0', '#8ac926', '#ff7aa8'];
    for (const [x0, z0, x1, z1] of [[16, 11.5, 23, 11.5], [16, 17.5, 23, 17.5]]) {
      for (const [x, z] of [[x0, z0], [x1, z1]]) add(box(0.12, 2.6, 0.12, trunkM), x * CELL, 1.3, z * CELL);
      for (let k = 0; k < 10; k++) { const f = tri(0.45, 0.55, 0.03, M(flagC[k % 5])); f.rotation.x = Math.PI; f.position.set((x0 + ((x1 - x0) * (k + 0.5)) / 10) * CELL, 2.5 - Math.sin(((k + 0.5) / 10) * Math.PI) * 0.4, z0 * CELL); f.castShadow = false; W.add(f); }
    }
    for (let i = 0; i < 16; i++) { const r = 2 + hash(i, 52) * 26, c = 2 + hash(i, 53) * 36; if (this.stage.at(Math.round(r), Math.round(c)) !== '.' || crossCell(r, c)) continue; const m = add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 + hash(i, 54) * 0.5, 0), i % 2 ? rock : rock2), c * CELL, 0.2, r * CELL); m.scale.y = 0.7; }
    // the cable car down: a little station, cables over the edge and a gondola swinging
    {
      const { x, z } = at(lay.home[0], lay.home[1]);
      add(box(4.4, 0.3, 2.4, wood), x, 0.15, z + 1.4, false);
      for (const dx of [-1.9, 1.9]) add(box(0.25, 4, 0.25, M('#5c6370')), x + dx, 2, z + 2.4);
      add(box(4.2, 0.25, 0.25, M('#5c6370')), x, 4, z + 2.4);
      for (const dx of [-0.6, 0.6]) { const cable = box(0.05, 0.05, 90, M('#333a44')); cable.rotation.x = 0.28; add(cable, x + dx, 4 - 12.5, z + 2.4 + 43, false); }
      const gon = new THREE.Group();
      const cab = box(1.6, 1.3, 1.4, M('#e63946')); cab.position.y = -1.4; gon.add(cab);
      const winb = box(1.65, 0.5, 1.2, glass); winb.position.y = -1.2; gon.add(winb);
      const rod = box(0.08, 0.8, 0.08, M('#333a44')); rod.position.y = -0.4; gon.add(rod);
      gon.position.set(x, 4, z + 3.6); W.add(gon); anim.bob.push({ obj: gon, base: 4, amp: 0.05, sp: 1.2, ph: 0, sway: true });
      home('Ride down 🚡');
    }
  }

  // Star Sky Town: a star-shaped island floating in the night sky
  buildStarSky() {
    const { W, anim, M, add, box, at, glow, lay, home, cx, cz } = this.cozyKit();
    const star = (R, r, d, mat) => new THREE.Mesh(new THREE.ExtrudeGeometry(this.constructor.starShape(R, r), { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -d / 2), mat);
    // soft clouds you can walk on, and the star island on top of them, with rock underneath
    add(new THREE.Mesh(new THREE.CircleGeometry(23 * CELL, 40).rotateX(-Math.PI / 2), M('#e9e4ff', { flatShading: false, emissive: '#6a5fb0', emissiveIntensity: 0.25 })), cx, 0.025, cz, false);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2, d = 21 * CELL + hash(i, 61) * 6, c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), M('#e9e4ff', { emissive: '#6a5fb0', emissiveIntensity: 0.25 })); const s = 2.5 + hash(i, 62) * 2.5; c.scale.set(s, s * 0.5, s); add(c, cx + Math.cos(a) * d, -0.3, cz + Math.sin(a) * d * 0.8, false); }
    const isle = this.slab(this.constructor.starShape(13 * CELL, 6.5 * CELL, 0.81), 0.6, M('#b8a9e6', { flatShading: false, roughness: 0.9 }), 0.045);
    isle.position.x = cx; isle.position.z = cz; W.add(isle);
    const under = new THREE.Mesh(new THREE.ConeGeometry(11 * CELL, 26, 5).rotateX(Math.PI), M('#6c5ba7')); under.rotation.y = Math.PI / 10; under.scale.z = 0.81; add(under, cx, -13.6, cz, false);
    add(new THREE.Mesh(new THREE.RingGeometry(2.6 * CELL, 3.8 * CELL, 5, 1).rotateX(-Math.PI / 2), M('#e3dcff', { emissive: '#8f84d6', emissiveIntensity: 0.4 })), cx, 0.06, cz, false); // the star plaza
    // the big moon, little floating islands and clouds far below
    add(new THREE.Mesh(new THREE.SphereGeometry(26, 24, 16), M('#fff6d0', { emissive: '#fff1b0', emissiveIntensity: 0.9, flatShading: false })), cx - 140, 70, cz - 210, false);
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.5, d = 70 + hash(i, 63) * 40, g = new THREE.Group(); const top = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1, 6), M('#b8a9e6')); g.add(top); const rk = new THREE.Mesh(new THREE.ConeGeometry(4, 7, 6).rotateX(Math.PI), M('#6c5ba7')); rk.position.y = -4; g.add(rk); const st = star(1.2, 0.5, 0.3, glow(['#ffd23f', '#ff7aa8', '#7bdff2'][i % 3], 1.2)); st.position.y = 2.5; g.add(st); anim.spin.push({ obj: st, axis: 'y', speed: 0.6 + i * 0.1 }); g.position.set(cx + Math.cos(a) * d, -6 + hash(i, 64) * 18, cz + Math.sin(a) * d); W.add(g); anim.bob.push({ obj: g, base: g.position.y, amp: 0.8, sp: 0.4, ph: i }); }
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2, d = 60 + hash(i, 65) * 140, c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), M('#5d4f9a', { transparent: true, opacity: 0.85 })); const s = 12 + hash(i, 66) * 14; c.scale.set(s * 1.6, s * 0.35, s); add(c, cx + Math.cos(a) * d, -40 - hash(i, 67) * 10, cz + Math.sin(a) * d, false); }
    // star houses: a round tower, a pointy roof and a glowing star on top, with lit windows
    const glass = glow('#ffe8a3', 1); 
    for (const [r, c, color] of lay.houses) {
      const x = (c + 0.5) * CELL, z = (r + 0.5) * CELL, g = new THREE.Group();
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 3.2, 10), M('#f2ecff')); tower.position.y = 1.6; tower.castShadow = true; g.add(tower);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2, 10), M('#4b3f8f')); rf.position.y = 4.2; rf.castShadow = true; g.add(rf);
      const st = star(0.8, 0.35, 0.25, glow(color, 1.3)); st.position.y = 5.9; g.add(st); anim.spin.push({ obj: st, axis: 'y', speed: 1 });
      const door = box(0.8, 1.3, 0.1, M('#4b3f8f')); door.position.set(0, 0.65, 1.55); g.add(door);
      for (const [wy, a] of [[2.3, 0.7], [2.3, -0.7], [1.6, Math.PI]]) { const w = box(0.45, 0.6, 0.08, glass); w.position.set(Math.sin(a) * 1.48, wy, Math.cos(a) * 1.48); w.rotation.y = a; g.add(w); }
      g.rotation.y = Math.atan2(cx - x, cz - z);
      add(g, x, 0, z);
    }
    // the star statue in the middle, glowing gold
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 1.2, 5), M('#e3dcff')), cx, 0.6, cz);
    anim.statue = add(star(1.2, 0.5, 0.35, glow('#ffd23f', 1.2)), cx, 2.6, cz);
    { const l = new THREE.PointLight('#ffd27a', 8, 16, 1.5); l.position.set(cx, 3.5, cz); W.add(l); }
    // moon trees: thin trunks with glowing round crowns
    for (const [r, c] of lay.trees) {
      const g = new THREE.Group(), top = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.8, 6), M('#4b3f8f')); tr.position.y = 0.9; g.add(tr);
      const col = ['#7bdff2', '#ff7aa8', '#c77dff', '#b9fbc0'][(r + c) % 4];
      top.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), glow(col, 0.8)));
      top.position.y = 2.3; g.add(top);
      add(g, c * CELL, 0, r * CELL); anim.trees.push({ top, ph: r + c });
    }
    // star lamps round the plaza
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k + 0.5) * (Math.PI * 2 / 5), x = cx + Math.cos(a) * 4.6 * CELL, z = cz + Math.sin(a) * 4.6 * CELL * 0.81;
      add(box(0.12, 2, 0.12, M('#4b3f8f')), x, 1, z);
      const s = star(0.32, 0.14, 0.1, glow('#fff3a0', 1.4)); add(s, x, 2.2, z, false); anim.spin.push({ obj: s, axis: 'y', speed: 1.5 });
    }
    // the balloon home: a basket, ropes and a striped balloon, bobbing
    {
      const { x, z } = at(lay.home[0] + 1.6, lay.home[1]), g = makeBalloon();
      g.position.set(x, 0.5, z); W.add(g); anim.bob.push({ obj: g, base: 0.6, amp: 0.25, sp: 1, ph: 0 });
      home('Float home 🎈');
    }
  }
  tickIsland(dt, now) {
    const a = this.isleAnim;
    if (!a) return;
    for (const p of a.palms) p.crown.rotation.z = Math.sin(now * 1.2 + p.ph) * 0.05;
    if (a.raft) { a.raft.position.y = -0.05 + Math.sin(now * 1.3) * 0.08; a.raft.rotation.z = Math.sin(now * 1.1) * 0.04; }
    for (const t of a.trees || []) t.top.rotation.z = Math.sin(now * 1.1 + t.ph) * 0.04;
    for (const sp of a.spin || []) sp.obj.rotation[sp.axis] = now * sp.speed;
    for (const b of a.bob || []) { b.obj.position.y = b.base + Math.sin(now * b.sp + b.ph) * b.amp; if (b.sway) b.obj.rotation.z = Math.sin(now * 0.9 + b.ph) * 0.06; }
    if (a.statue) { a.statueY ??= a.statue.position.y; a.statue.rotation.y = now * 0.8; a.statue.position.y = a.statueY + Math.sin(now * 1.6) * 0.12; }
    if (a.lamps?.length) { const k = 0.2 + 1.3 * (this.sky?.darkness || 0); for (const m of a.lamps) m.emissiveIntensity = k; }
    if (a.fire) { const f = 0.85 + Math.sin(now * 13) * 0.08 + Math.sin(now * 7.3) * 0.07; a.fire.scale.set(f, 0.8 + f * 0.3, f); a.light.intensity = 5 + f * 2; }
    // the lagoon goes on as far as you can see, but you stay near the island
    if (this.inMini?.mini === 'island') { const p = this.p; p.x = Math.min(Math.max(p.x, 2), (this.stage.W - 3) * CELL); p.z = Math.min(Math.max(p.z, 2), (this.stage.H - 3) * CELL); }
  }
  updateHouse() {
    this.tickIsland(this.dt || 0.016, performance.now() / 1000);
    if (this.isWorld && this.gates?.length) {
      const t = performance.now() / 1000;
      for (const gt of this.gates) { const a = gt.anim; if (a.raft) a.raft.position.y = 0.05 + Math.sin(t * 1.4) * 0.04; if (a.gon) a.gon.rotation.z = Math.sin(t * 0.9) * 0.07; if (a.balloon) a.balloon.position.y = 0.45 + Math.sin(t) * 0.2; }
    }
    if (this.isWorld && this.shops) { const t = performance.now() / 1000; for (const sh of this.shops) if (sh.spin) sh.spin.rotation.y = t * 0.5; }
    if (this.isWorld && this.dock?.raft) { const t = performance.now() / 1000; this.dock.raft.position.y = -0.05 + Math.sin(t * 1.3) * 0.07; this.dock.raft.rotation.x = Math.sin(t * 1.1) * 0.04; }
    if (this.flowers) this.flowers.visible = this.isWorld && this.sky.clock?.season?.id === 'spring';
    if (this.inMini?.room && this.roomFx?.length) { const t = performance.now() / 1000; for (const f of this.roomFx) { f.fire.intensity = 7 + Math.sin(t * 9) * 1.2 + Math.sin(t * 23) * 0.8; for (const [i, m] of f.flames.entries()) m.scale.y = 0.8 + Math.abs(Math.sin(t * (6 + i * 2.3))) * 0.45; } }
    if (this.inMini?.mini !== 'house' || this.leaving) return;
    if (idx(this.p.z) >= this.stage.H - 1) { this.leaving = true; this.ui.onHouseExit?.(); }
  }
  doAction(a) {
    if (!a.ok) { this.msg(a.why, 'bad'); sfx.dry?.(); return; }
    if (a.kind === 'house') { this.ui.onHouse?.(a.door); return; }
    if (a.kind === 'dock') { this.ui.onDock?.(); return; }
    if (a.kind === 'gate') { this.ui.onGate?.(a.gate.id); return; }
    if (a.kind === 'dealer') { this.ui.onDealer?.(a.shop.kind); return; }
    if (a.kind === 'sailhome') { this.ui.onHouseExit?.(); return; }
    if (a.kind === 'bridge') {
      const cb = this.combat, kind = cb.bag.log ? 'log' : 'stone';
      if (!this.addBridge(a.r, a.c)) return;
      cb.bag[kind]--; if (!cb.bag[kind]) delete cb.bag[kind];
      this.msg(`Bridge built (${cb.bag.log || 0} logs, ${cb.bag.stone || 0} stones left)`, 'good');
      return;
    }
    if (a.by) {
      const n = this.npc(this.buddy), cc = this.center(a);
      if (n?.obj) { n.obj.position.x += (cc.x - n.obj.position.x) * 0.6; n.obj.position.z += (cc.z - n.obj.position.z) * 0.6; n.obj.userData.hop = 1; }
      this.msg(`${a.by} ${this.stage.at(a.r, a.c) === 'T' ? 'chops the tree' : 'smashes it'}!`, 'good');
    }
    this.breakCell(a.r, a.c, false, a.by);
  }
  setBuddy(id) {
    const old = this.buddy;
    this.buddy = id;
    if (old && old !== id) { const n = this.npc(old); if (n?.obj) n.obj.position.copy(new THREE.Vector3(n.c * CELL, 0, n.r * CELL)); }
    if (id) { const n = this.npc(id); if (n?.obj) n.obj.position.set(this.p.x + 1.5, Math.max(0, this.p.y), this.p.z + 1.5); this.lv.near = null; }
  }

  doorOpen(r, c) {
    const d = this.stage.doorAt.get(key(r, c));
    if (!d) return true;
    if (d.kind === 'W') return !!this.lv.teamOpen;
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
    if (!fills && (SOLID.has(ch) || GATES[ch] || this.crateAt(tr, tc) || ((ch === 'D' || ch === 'H' || ch === 'W') && !this.doorOpen(tr, tc)))) return false;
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

  // Your pet: a little shape that follows you, hops along and fetches gems near you.
  setPet(id) {
    if (this.petObj) { this.petObj.parent?.remove(this.petObj); disposeMats(this.petObj); this.petObj = null; }
    this.pet = id || null;
    const def = id && PET[id];
    if (!def || !this.lv) return;
    const grp = new THREE.Group(), body = new THREE.Group();
    fillPiece(body, { finish: 'gloss', eyes: true, ...def }, def.shape);
    body.scale.setScalar(0.42);
    grp.add(body);
    const p = this.p;
    grp.position.set(p.x - 1.2, 0, p.z + 1.2);
    this.world.add(grp);
    this.petObj = grp;
    this.petState = { body, hop: 0, fetch: null, y: 0 };
  }
  updatePet(dt) {
    const o = this.petObj, s = this.petState, p = this.p;
    if (!o || !this.lv) return;
    // fetch: a gem close to you (in Shapetown) that you have not picked up yet
    if (!s.fetch && this.isWorld && this.stage.gems.length) {
      let best = 5.5;
      this.stage.gems.forEach((g, i) => {
        if (this.lv.gems.has(key(g.r, g.c))) return;
        const c = this.center(g), d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < best && Math.abs(this.heightAt(g.r, g.c) - p.y) < 1.5) { best = d; s.fetch = i; }
      });
    }
    let tx, tz, speed;
    if (s.fetch != null) {
      const g = this.stage.gems[s.fetch], c = this.center(g);
      if (!g || this.lv.gems.has(key(g.r, g.c))) { s.fetch = null; return; }
      tx = c.x; tz = c.z; speed = 9;
      if (Math.hypot(o.position.x - tx, o.position.z - tz) < 0.7) { this.collectGem(s.fetch); s.fetch = null; }
      if (Math.hypot(o.position.x - p.x, o.position.z - p.z) > 9) s.fetch = null; // too far: come back
    } else {
      // trot behind you, a little to the side
      const f = p.face ?? 0;
      tx = p.x + Math.sin(f) * 1.5 + Math.cos(f) * 0.7; tz = p.z + Math.cos(f) * 1.5 - Math.sin(f) * 0.7;
      speed = 3 + Math.hypot(o.position.x - tx, o.position.z - tz) * 2.4;
    }
    const dx = tx - o.position.x, dz = tz - o.position.z, d = Math.hypot(dx, dz);
    if (d > 14) { o.position.set(tx, p.y, tz); return; } // fell behind (or you respawned): pop over
    const move = Math.min(d, speed * dt);
    if (d > 0.05) { o.position.x += (dx / d) * move; o.position.z += (dz / d) * move; o.rotation.y = Math.atan2(dx, dz); }
    // hop when moving, bob when still, and follow your height (ledges, the race course)
    s.hop += dt * (d > 0.3 ? 11 : 3);
    s.y += ((p.grounded ? p.y : s.y) - s.y) * Math.min(1, dt * 6);
    o.position.y = s.y + 0.3 + (d > 0.3 ? Math.abs(Math.sin(s.hop)) * 0.45 : Math.sin(s.hop) * 0.05);
    s.body.rotation.z = d > 0.3 ? Math.sin(s.hop) * 0.15 : 0;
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
    else if (a.a === 'break' && Array.isArray(a.b)) this.breakCell(a.b[0], a.b[1], false, 'remote');
    else if (a.a === 'bridge' && Array.isArray(a.b)) this.addBridge(a.b[0], a.b[1], true);
    else if (a.a === 'reveal' && Array.isArray(a.b)) this.revealCell(a.b[0], a.b[1], true);
    else if (a.a === 'team') this.openTeam(true);
    else if (a.a === 'done' && !a.replay) this.ui.onMateDone?.(a.name);
    else if (a.a === 'push' && Array.isArray(a.f) && Array.isArray(a.to)) {
      const cr = this.crateAt(a.f[0], a.f[1]);
      if (cr) { cr.anim = null; this.tryPush(cr, a.to[0] - a.f[0], a.to[1] - a.f[1], true); }
    }
  }

  markFlag() {
    const ck = this.lv.check;
    for (const f of this.flagObjs) f.userData.cloth.material.color.set(f.userData.cell.r === ck.r && f.userData.cell.c === ck.c ? '#ff5a5f' : '#ffffff');
  }

  // talk to a nearby villager, or chop / smash / build (E key / action button)
  interact() {
    if (this.paused || !this.lv) return;
    const n = this.lv.near;
    if (!n) { if (this.lv.action) this.doAction(this.lv.action); return; }
    this.ui.onTalk?.(n);
    this.lv.talked.add(key(n.r, n.c));
    this.ui.onSave?.();
  }

  // ---------- villagers (errands) ----------
  npc(id) { return this.stage?.npcs.find((n) => n.id === id); }
  // lock the mouse to the game (it turns the camera) or free it again
  // L: on = the mouse is locked to the game and turns the camera; off (the start) = a free cursor for quests, maps and buttons.
  // With the cursor free, hold the right button and drag to turn the camera.
  toggleMouseLock() {
    const cv = this.renderer.domElement;
    if (!this.third) { this.msg('Mouse lock works in the 3D view (V switches view)', 'info'); return; }
    if (document.pointerLockElement === cv) { document.exitPointerLock(); this.mouseLook = false; this.msg('Mouse free: point at quests and buttons. Right-drag turns the camera (L locks again)', 'info'); return; }
    this.mouseLook = true;
    try { cv.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here */ }
    this.msg('Mouse locked: move it to look around. Press L (or Esc) to free it and click on things', 'info');
  }
  moveNpc(id, [r, c]) {
    const n = this.npc(id);
    if (!n?.obj) return;
    const cc = this.center({ r, c });
    n.obj.position.set(cc.x, 0, cc.z);
    n.home = { x: cc.x, z: cc.z }; n.goal = null;
  }
  // Villagers stroll about near home, stop to face you, and now and then say something.
  wander(g, n, dt, now, dist) {
    const pos = g.position, ud = g.userData;
    n.home ||= { x: pos.x, z: pos.z };
    if (dist < 4) { ud.walk = 0; n.goal = null; }
    else {
      if (!n.goal && (ud.rest = (ud.rest ?? Math.random() * 3) - dt) <= 0) {
        // pick a nearby open cell at the same height as home
        const range = n.walker ? 3.5 : 1.5, hr = Math.round(n.home.z / CELL), hc = Math.round(n.home.x / CELL);
        for (let k = 0; k < 6 && !n.goal; k++) {
          const r = hr + Math.round((Math.random() * 2 - 1) * range), c = hc + Math.round((Math.random() * 2 - 1) * range), ch = this.stage.at(r, c);
          if ((ch === '.' || ch === ',' || ch === 'n') && this.heightAt(r, c) === this.heightAt(hr, hc) && !this.crateAt(r, c)) n.goal = { x: c * CELL, z: r * CELL };
        }
        ud.rest = 2 + Math.random() * 4;
      }
      if (n.goal) {
        const gx = n.goal.x - pos.x, gz = n.goal.z - pos.z, d = Math.hypot(gx, gz), sp = (n.walker ? 1.6 : 1.1) * dt;
        if (d < 0.1) { n.goal = null; ud.walk = 0; }
        else { pos.x += gx / d * Math.min(sp, d); pos.z += gz / d * Math.min(sp, d); ud.body.rotation.y += (Math.atan2(gx, gz) - ud.body.rotation.y) * Math.min(1, dt * 6); ud.walk = 1; }
      }
      if (ud.walk) ud.body.position.y = R + Math.abs(Math.sin(now * 9 + n.c)) * 0.18;
    }
    // chatter: a short line over their head (only when you are close enough to read it)
    if (ud.chat) this.tickSay(ud, dt);
    else if (dist < 16 && dist > 3 && (ud.chatIn = (ud.chatIn ?? 4 + Math.random() * 10) - dt) <= 0) {
      ud.chatIn = 10 + Math.random() * 14;
      this.say(n, this.chatter(n), 3.5);
    }
  }
  // speech over someone's head: a villager (n), or you (null). Talking puts the words here, like the chatter.
  say(n, text, secs = 4, color = null) {
    const g = n ? n.obj : this.playerGroup, ud = n ? g?.userData : (this.playerSay ||= {});
    if (!g || !ud) return;
    if (ud.chat) { (ud.chatOn || g).remove(ud.chat); ud.chat.material.map.dispose(); ud.chat.material.dispose(); }
    const sp = speechSprite(text, color || (n ? n.look?.color || '#ffd23f' : this.profile?.color || '#3a86ff'));
    sp.position.y = n ? 2.3 : 2.1;
    g.add(sp); ud.chat = sp; ud.chatOn = g; ud.chatT = secs;
    if (n) { ud.bubble.visible = false; ud.chatIn = Math.max(ud.chatIn || 0, 8); }
  }
  // where on screen a villager (or you, with null) stands, in page pixels; null when off camera
  screenOf(n, y = 0) {
    const g = n ? n.obj : this.playerGroup;
    if (!g || !this.camera) return null;
    const v = g.getWorldPosition(new THREE.Vector3()); v.y += y; v.project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }
  tickSay(ud, dt) {
    ud.chatT -= dt;
    ud.chat.material.opacity = Math.min(1, ud.chatT * 2);
    if (ud.chatT <= 0) { ud.chatOn.remove(ud.chat); ud.chat.material.map.dispose(); ud.chat.material.dispose(); ud.chat = null; }
  }
  chatter(n) {
    const sk = this.sky, ck = sk?.clock, region = this.stage.regionAt?.(n.r, n.c) || '';
    const pool = ['La la la ♪', 'What a day!', 'Hi there!', 'Hmm hmm…', 'Have you seen the portal?', 'I love this town.'];
    if (ck) {
      const by = { night: ['Sleepy time…', 'Look at all the stars!'], sunrise: ['Good morning, sun!', 'Up with the sunrise!'], morning: ['Fresh morning air!'], noon: ['Lunch time!', 'The sun is high.'], afternoon: ['Nice afternoon.'], sunset: ['Pretty sunset!', 'Nearly dark.'] };
      const se = { spring: ['The flowers are out!', 'Petals everywhere!'], summer: ['So warm today!', 'Pond time!'], autumn: ['Crunchy leaves!', 'The trees went orange.'], winter: ['Brrr, it is cold!', 'The ponds froze over!'] };
      pool.push(...(by[ck.phase] || []), ...(se[ck.season?.id || ck.season] || []));
    }
    if (region === 'Star Town') pool.push('It is always night here.', 'Shine on!');
    if (n.lines?.length && Math.random() < 0.3) return n.lines[0].length < 46 ? n.lines[0] : pool[0];
    return pool[Math.floor(Math.random() * pool.length)];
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
    this.ui.onShrine?.(sh.shape, learned, sh.id);
    this.ui.onShape?.(this.shape);
    this.ui.onSave?.();
  }

  respawn(why) {
    const p = this.p, c = this.center(this.lv.check);
    p.x = c.x; p.z = c.z; p.y = this.floorAt(c.x, c.z); p.vx = p.vz = p.vy = 0; p.stun = 0.5; p.grounded = true; p.slide = 0;
    this.lv.groundY = p.y;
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
    if (this.driving && (p.wet || !this.isWorld)) { this.driving = false; if (p.wet) this.msg("Splash! Cars can't swim, so you hop out", 'bad'); }
    const drive = this.driving && CARS[this.combat?.car];
    const spd = drive ? SPEED * drive.speed * (1 + (this.combat?.mod.speed || 0) * 0.5)
      : SPEED * ((inp.run || touchRun) && !this.paused ? RUN : 1) * (1 + (this.combat?.mod.speed || 0)) * (p.wet ? 0.6 : 1);
    const k = Math.min(1, dt * (p.long ? 1.5 : 14));
    if (p.pound) { p.vx = 0; p.vz = 0; }
    else {
      p.vx += (ix * spd - p.vx) * k;
      p.vz += (iz * spd - p.vz) * k;
    }
    if (p.crush > 0) {
      p.crush -= dt;
      p.vx = p.cdx * (p.rush ? 17 : 12); p.vz = p.cdz * (p.rush ? 17 : 12);
      if (p.crush <= 0) p.rush = false;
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
      // slides, crushes and rushes break what they can
      if ((hit.b === 'rock' && p.crush > 0 && this.canSmash()) || (hit.b === 'crack' && ((p.rush && p.crush > 0) || (p.crush > 0 && this.shape === 'cube')))) {
        this.breakCell(hit.r, hit.c);
        continue;
      }
      if ((hit.b === 'rock' || hit.b === 'crack' || hit.b === 'ledge') && this.isWorld && Math.abs(want) > 0.5 && this.t > lv.hintAt) {
        lv.hintAt = this.t + 2.2;
        const h = this.heightAt(hit.r, hit.c);
        this.msg(hit.b === 'ledge' ? (h - p.y > 1 ? (this.can('double') ? 'Too high: jump, then jump again in the air!' : 'Too high! You learn the double jump at explorer level 2') : 'A ledge: jump up onto it')
          : hit.b === 'rock' ? (this.canSmash() ? 'A boulder: press E to smash it' : 'A boulder blocks the way. Break it at level 6, as a Cube, with a Cube friend, or with a bomb')
          : this.can('rush') ? 'A cracked wall: run, then crouch to rush through it' : 'A cracked wall: rush through it (level 5), smash it with a Cube friend, or bomb it', 'info');
      }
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
        this.msg(hit.b === 'star' ? (this.isWorld ? 'A star door: it opens with the Gold key, for the Star, or with a Star friend' : 'A star door: only the Star can open it')
          : this.shape === 'sphere' ? 'Too low! Press F to slide under'
          : this.isWorld ? (this.can('slide') ? 'Too low! Run and crouch to slide under it' : 'Too low! You learn to slide at explorer level 3')
          : 'Too low! Only a sliding Ball fits under', 'bad');
        if (!this.isWorld) this.ui.onNeed?.(hit.b === 'star' ? 'star' : 'sphere');
      } else if (hit.b === 'gate' && this.t > lv.hintAt) {
        lv.hintAt = this.t + 1.6;
        const gch = st.at(hit.r, hit.c), gl = SHAPE_INFO[GATES[gch]].label;
        if (this.isWorld) this.msg('Locked! The red gate opens for explorers of level 5 and up', 'bad');
        else if (this.inMini) this.msg(`Only a ${gl} fits through here. Bring a ${gl} friend!`, 'bad');
        else { this.msg(`Morph into a ${gl} to fit`, 'bad'); this.ui.onNeed?.(GATES[gch]); }
      } else if (hit.b === 'team' && this.t > lv.hintAt) {
        lv.hintAt = this.t + 2;
        this.msg('The golden gate opens when every pad has its shape standing on it, all at once', 'info');
      }
    }
    if (!pushing) lv.pushT = 0;
    // gently centre the player in a gate's opening while passing through
    const r0 = idx(p.z), c0 = idx(p.x), here = st.at(r0, c0);
    if (GATES[here] || here === 'D' || here === 'H' || here === 'W' || here === 'Y' || here === '=') {
      const g = st.gates.find((q) => q.r === r0 && q.c === c0) || st.doorAt.get(key(r0, c0)) ||
        st.starDoors.find((q) => q.r === r0 && q.c === c0) || st.bars.find((q) => q.r === r0 && q.c === c0);
      const cc = this.center({ r: r0, c: c0 });
      if (g?.axis === 'z') p.x += (cc.x - p.x) * Math.min(1, dt * 8);
      else p.z += (cc.z - p.z) * Math.min(1, dt * 8);
    }

    // jumping and falling
    // jumping: run + jump = long jump; jump again in the air = double jump (Shapetown)
    const moves = !!this.combat, cb = this.combat;
    const pressed = ((inp.jump && !p.jumpLock) || this.tap.jump) && !this.paused;
    if (pressed && p.grounded) {
      const sp = Math.hypot(p.vx, p.vz);
      if (moves && (inp.run || touchRun) && sp > SPEED * 1.2) {
        p.vy = JUMP * 0.78; p.vx = (p.vx / sp) * 13.5; p.vz = (p.vz / sp) * 13.5; p.long = true;
        sfx.longjump?.(); cb.stats.longjumps = (cb.stats.longjumps || 0) + 1;
        this.sparks(this.feet(0.05), ['#ffffff', '#ffd23f'], 12, { speed: 3, up: 1, life: 0.4, gravity: 2 });
      } else { p.vy = JUMP * (1 + (cb?.mod.jump || 0) + (this.isWorld && this.can('high') ? 0.35 : 0)); sfx.jump(); this.sparks(this.feet(0.05), ['#ffffff', '#e8e2d0'], 6, { speed: 1.6, up: 0.8, life: 0.35, gravity: 2 }); }
      p.grounded = false; p.jumpLock = true;
    } else if (pressed && moves && !p.grounded && !p.dj && !p.pound && p.y > -1.5 && this.can('double')) {
      p.vy = JUMP * 0.95 * (1 + (cb?.mod.jump || 0)); p.dj = true; p.jumpLock = true; this.pop = 0.6;
      sfx.djump?.(); cb.stats.djumps = (cb.stats.djumps || 0) + 1;
      this.burst(this.feet(0.1), '#ffffff');
      this.sparks(this.feet(0.1), ['#ffffff', '#7fdcff'], 10, { speed: 2.5, up: -1, life: 0.4, gravity: 2 });
    }
    if (!inp.jump) p.jumpLock = false;
    // crouch: on the ground = slide crush, in the air = ground pound
    if (((inp.crouch && !p.crouchLock) || this.tap.crouch) && moves && !this.paused) {
      p.crouchLock = true;
      if (!this.can('slide')) { if (this.t > lv.hintAt) { lv.hintAt = this.t + 2; this.msg('You learn to slide and ground pound at explorer level 3', 'info'); } }
      else if (!p.grounded && p.y > this.floorAt(p.x, p.z) + 0.5 && !p.pound) { p.pound = true; p.long = false; p.vy = -32; sfx.poundStart?.(); }
      else if (p.grounded && !(p.crush > 0) && !(cb.cds.crush > 0)) {
        let dx = p.vx, dz = p.vz, l = Math.hypot(dx, dz);
        if (l < 1) { dx = -Math.sin(p.face); dz = -Math.cos(p.face); l = 1; }
        // running + crouch = rush: longer and faster, and it smashes cracked walls
        p.rush = this.isWorld && this.can('rush') && (inp.run || touchRun) && l > SPEED * 1.1;
        p.cdx = dx / l; p.cdz = dz / l; p.crush = p.rush ? 0.65 : 0.42; p.face = Math.atan2(-p.cdx, -p.cdz);
        cb.cds.crush = 0.9; cb.crushId = (cb.crushId || 0) + 1;
        sfx.crush?.();
        if (p.rush) { this.pop = 0.7; this.sparks(this.feet(0.3), ['#ffffff', '#ff8f3f', '#ffd23f'], 16, { speed: 3, up: 2, life: 0.4 }); }
      }
    }
    if (!inp.crouch) p.crouchLock = false;
    this.tap = {};
    const prevY = p.y;
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    const supported = !this.isVoid(r0, c0);
    // in a pond you stand lower, half under the water; walking out steps you back up.
    // Rivers sweep you back to the bank, unless you are the Ball (it floats) or there's a bridge.
    // The Ball floats on top of any water and glides (it can't dive). Others wade in, half under. In winter the water freezes and everyone walks on the ice.
    const frozen = this.isWorld && this.sky?.clock?.season?.id === 'winter', floats = this.shape === 'sphere';
    const river = !frozen && here === 'w' && !lv.bridges.has(key(r0, c0));
    const water = !frozen && (here === '~' || (river && floats)), floor = water ? (floats ? -0.18 : -WADE) : this.floorAt(p.x, p.z);
    if (supported && p.y <= floor && (p.y > floor - 0.6 || prevY >= floor - 0.01 || (p.wet && !water && p.y > -WADE - 0.5))) {
      if (!p.grounded && p.vy < -5) { this.pop = -0.5; this.sparks(this.feet(0.05), ['#ffffff', '#e8e2d0', '#d8cfb4'], 10, { speed: 2.4, up: 0.9, life: 0.4, gravity: 2 }); }
      if (p.pound) { p.pound = false; cb?.groundPound(); if (this.isWorld && this.canSmash()) this.smashAround(p.x, p.z, 2.4, { cracks: this.shape === 'cube' }); }
      p.y = floor; p.vy = 0; p.grounded = true; p.long = false; p.dj = false;
    } else p.grounded = false;
    const wet = water && p.y < -0.05 && !floats;
    if (water && floats && this.isWorld && !lv.floated) { lv.floated = true; this.msg('You float! The Ball glides over water, but it can\'t dive for pearls', 'info'); }
    if (frozen && (here === '~' || here === 'w') && !lv.iced) { lv.iced = true; this.msg('Winter: the water is frozen, so everyone can walk on the ice', 'info'); }
    if (wet && !p.wet) {
      sfx.splash?.();
      this.sparks(this.feet(WADE), ['#bfeaff', '#ffffff', '#4cc3ff'], 18, { speed: 3, up: 4, life: 0.6 });
      if (this.combat && !lv.swam) { lv.swam = true; this.msg('Splash! You wade in, half under: look for pearls on the bottom', 'info'); }
    }
    if (wet && Math.hypot(p.vx, p.vz) > 1 && Math.random() < dt * 10) this.sparks(this.feet(WADE), ['#ffffff', '#bfeaff'], 1, { speed: 1.2, up: 1.2, life: 0.4, gravity: 3 });
    p.wet = wet;
    if (p.grounded) lv.groundY = p.y;
    if (this.inMini?.lava && p.y < -3) return this.respawn('Into the lava! Back to your flag');
    if (p.y < -6 || (lv.groundY != null && p.y < lv.groundY - 8)) return this.respawn(this.inMini?.mini === 'climb' || this.inMini?.mini === 'gems' ? 'You fell! Back to your flag' : 'Whoops! Press Space to jump gaps');
    if (river && !water && p.y < 0.05) {
      sfx.splash?.();
      this.sparks(this.feet(0), ['#bfeaff', '#ffffff', '#4cc3ff'], 26, { speed: 3.5, up: 5, life: 0.7 });
      const back = lv.safe || this.center(lv.check);
      p.x = back.x; p.z = back.z; p.y = back.y || 0; p.vx = p.vz = p.vy = 0; p.stun = 0.4; p.slide = 0; p.crush = 0; p.rush = false;
      this.shake = 0.2;
      this.msg(this.isWorld ? 'The river swept you back! Build a bridge with logs or stones (E at the water)' : 'Splash!', 'bad');
      return;
    }
    // the last dry spot you stood on: where the river puts you back
    if (p.grounded && !river && here !== '~' && here !== 'w' && supported && !this.cellsUnder(p.x, p.z).some(([a, b]) => st.at(a, b) === 'w' && !lv.bridges.has(key(a, b)))) lv.safe = { x: p.x, z: p.z, y: p.y };

    // things you touch
    const low = p.y - this.heightAt(r0, c0) < 0.5;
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
    if (this.isWorld || ['house', 'island'].includes(this.inMini?.mini)) { // (houses and Palm Island have people to talk to too)
      const sh = st.shrines.find((q) => q.r === r0 && q.c === c0);
      if (sh && !lv.shrines.has(sh.id) && p.y < 1) this.claimShrine(sh);
      // secret passages open as you walk into them; a Star (you or a friend) sees them sparkle
      if (here === 'q' && !lv.revealed.has(key(r0, c0))) this.revealCell(r0, c0);
      if ((this.shape === 'star' || this.buddyShape() === 'star') && (lv.sparkT -= dt) < 0) {
        lv.sparkT = 0.25;
        for (const q of st.secrets) {
          if (lv.revealed.has(key(q.r, q.c))) continue;
          const cc = this.center(q);
          if (Math.hypot(cc.x - p.x, cc.z - p.z) < 14) this.sparks(new THREE.Vector3(cc.x + (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, cc.z + (Math.random() - 0.5) * 2), ['#ffd23f', '#ffffff'], 1, { speed: 0.5, up: 1.5, life: 0.8, gravity: 0 });
        }
      }
      // villagers within reach (a friend who follows you counts only when there is nothing else to do)
      let near = null, buddyNear = null;
      for (const n of st.npcs) {
        const o = n.obj?.position || this.center(n);
        if (Math.hypot(o.x - p.x, o.z - p.z) >= 2.6) continue;
        if (n.id === this.buddy || n.id === this.follower) buddyNear = n; else near = n;
      }
      const act = near ? null : this.findAction();
      if (!near && !act) near = buddyNear;
      const label = act ? (act.ok ? '' : '🔒 ') + act.label : near ? 'Talk' : '';
      lv.action = act;
      if (near !== lv.near || label !== lv.actLabel) { lv.near = near; lv.actLabel = label; this.ui.onNear?.(!!(near || act), label); }
      // logs and stones on the ground
      for (let i = lv.drops.length - 1; i >= 0; i--) {
        const d = lv.drops[i];
        if (Math.hypot(d.x - p.x, d.z - p.z) < 1.3 && Math.abs(p.y - d.y) < 1.5 && d.t > 0.4 && this.combat) {
          this.world.remove(d.m); d.m.geometry.dispose();
          lv.drops.splice(i, 1);
          this.combat.bag[d.kind] = (this.combat.bag[d.kind] || 0) + 1;
          sfx.coin?.();
          this.ui.onPickup?.(d.kind, this.combat.bag[d.kind]);
          this.ui.onSave?.();
        }
      }
      const reg = st.regionAt(r0, c0);
      if (reg && reg !== lv.region) {
        lv.region = reg;
        if (!lv.visited.has(reg)) { lv.visited.add(reg); sfx.discover?.(); this.ui.onDiscover?.(reg); this.ui.onSave?.(); }
        else this.ui.onRegion?.(reg);
      }
    }
    st.gems.forEach((g, i) => {
      const c = this.center(g);
      if (!lv.gems.has(key(g.r, g.c)) && Math.hypot(p.x - c.x, p.z - c.z) < 0.95 && p.y - this.heightAt(g.r, g.c) < 1.6 && p.y > this.heightAt(g.r, g.c) - 1) this.collectGem(i);
    });
    if (low && here === '^' && this.spikeUp({ r: r0, c: c0 })) {
      if (!this.combat) return this.respawn('Ouch! Time the spikes');
      const cc = this.center({ r: r0, c: c0 });
      if (this.combat.hurt(22, cc.x - p.vx * 0.1, cc.z - p.vz * 0.1, 'Spikes')) this.msg('Ouch! Time the spikes', 'bad');
    }
    for (const mv of st.movers) {
      const m = this.moverPos(mv);
      if (Math.hypot(p.x - m.x, p.z - m.z) < BOULDER_R + 0.45 && p.y - this.heightAt(mv.r, mv.c) < 1.2 && p.y > this.heightAt(mv.r, mv.c) - 0.5) {
        if (!this.combat) return this.respawn('Bonk! Dodge the boulders');
        if (this.combat.hurt(30, m.x, m.z, 'Boulder')) this.msg('Bonk! Dodge the boulders', 'bad');
      }
    }
    if (this.combat && !this.paused) this.combat.update(dt);
    if (here === 'F') {
      if (this.isWorld) {
        if (!lv.crown) { lv.crown = true; sfx.fanfare?.(); this.celebrate(160); this.shake = 0.3; this.ui.onCrown?.({ gems: lv.gems.size, total: st.gems.length, time: lv.playTime }); this.ui.onSave?.(); }
      } else if (this.inMini) {
        if (!lv.finished) { lv.finished = true; sfx.finish(); this.celebrate(120); this.ui.onMiniFinish?.(this.inMini); }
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
    // team pads: each needs a player of its shape on it, all at the same moment
    if (st.pads.length) {
      const who = [];
      if (this.p) who.push({ x: this.p.x, z: this.p.z, shape: this.shape });
      for (const rm of this.remotes.values()) if (rm.has) who.push({ x: rm.target.x, z: rm.target.z, shape: rm.shape });
      lv.padsOn = st.pads.map((pd) => who.some((w) => on(w.x, w.z, pd) && (pd.shape === 'any' || pd.shape === w.shape)));
      if (!lv.teamOpen && lv.padsOn.every(Boolean)) this.openTeam(false);
    }
  }
  // the golden team gate opens (for everyone: whoever sees all the pads held first tells the others)
  openTeam(remote) {
    if (!this.lv || this.lv.teamOpen) return;
    this.lv.teamOpen = true;
    sfx.fanfare?.(); this.celebrate(120); this.shake = 0.25;
    this.msg('Teamwork! The golden gate is open', 'good');
    if (!remote) this.ui.onAct?.({ a: 'team' });
    this.ui.onTeamOpen?.();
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
      const m = new THREE.Mesh(this.sparkGeos[i % this.sparkGeos.length], mat);
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
      m.position.copy(pos);
      m.scale.setScalar(0.2 * size * (0.6 + Math.random() * 0.8));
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

  // what the season, the time and the land do to your shape right now (traits.js); tells the HUD when it changes
  envTick() {
    if (!this.isWorld || !this.lv || !this.combat) return;
    const r = idx(this.p.z), c = idx(this.p.x), ck = this.sky.clock, region = this.stage.regionAt(r, c);
    const ctx = { season: ck.season.id, night: this.sky.darkness > 0.5, land: landAt(region, this.stage.at(r, c)) };
    const { mods, on } = envMods(this.shape, ctx);
    const diff = REGION_DIFF[region || 'The Meadows'] || 'normal';
    if (diff !== getDifficulty()) { setDifficulty(diff); this.combat.applyDifficulty(); }
    this.envView = mods.view || 0;
    const sig = JSON.stringify([ctx, region, ck.phase, ck.weather?.id]);
    if (sig === this.envSig) return;
    this.envSig = sig;
    this.combat.env = mods; this.combat.recalc();
    this.ui.onEnv?.({ region: region || 'The Meadows', clock: ck, dark: ctx.night, on, land: ctx.land, diff });
  }

  // ---------- game platforms: every town has a Solo pad and a Multiplayer pad by its spawn ----------
  // Step on one to open the mini game board in that mode.
  buildPads() {
    this.pads = [];
    const st = this.stage, npcAt = new Set(st.npcs.map((n) => key(n.r, n.c)));
    // room for a pad: the cell and its neighbours are open ground (strict: the whole 3x3)
    const ok = (r, c, h, strict) => {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!strict && dr && dc) continue;
        const ch = st.at(r + dr, c + dc);
        if (!ch || !'.,'.includes(ch) || npcAt.has(key(r + dr, c + dc)) || this.heightAt(r + dr, c + dc) !== h) return false;
      }
      return true;
    };
    for (const [shape, [r0, c0]] of Object.entries(WORLD.spawns)) {
      const h = this.heightAt(r0, c0);
      let spot = null;
      // the nearest place with room for both pads and the portal, 3 cells apart (side by side, else one above the other), not on the spawn
      for (const strict of [true, false]) for (const [vr, vc] of [[0, 3], [3, 0]])
        for (let d = 2; d <= 10 && !spot; d++) for (let dr = -d; dr <= d && !spot; dr++) for (let dc = -d; dc <= d && !spot; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
          const r = r0 + dr, c = c0 + dc;
          if ([0, 1, 2].some((i) => Math.abs(r + vr * i - r0) <= 1 && Math.abs(c + vc * i - c0) <= 1)) continue; // keep the spawn clear
          if ([0, 1, 2].every((i) => ok(r + vr * i, c + vc * i, h, strict))) spot = [r, c, vr, vc];
        }
      if (!spot) continue;
      for (const [i, kind] of [[0, 'solo'], [1, 'multi']]) this.pads.push(this.makePad(kind, shape, spot[0] + i * spot[2], spot[1] + i * spot[3], h));
      this.pads.push(this.makePortal(shape, spot[0] + 2 * spot[2], spot[1] + 2 * spot[3], h));
    }
    const p = this.p;
    for (const pd of this.pads) pd.inside = Math.hypot(p.x - pd.x, p.z - pd.z) < 1.4; // already standing on one (back from a game)
  }
  // a portal standing in the town's own shape: step in to activate it, then travel to any other active portal
  makePortal(shape, r, c, h) {
    const col = SHAPE_INFO[shape].color, grp = new THREE.Group();
    const { x, z } = this.center({ r, c });
    grp.position.set(x, h, z);
    const frame = new THREE.Mesh(ringGeo(shape), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
    frame.scale.setScalar(1.25); frame.position.y = 1.5;
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#b8f2ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    swirl.position.y = 1.5; swirl.scale.setScalar(0.95);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.14, 24), new THREE.MeshStandardMaterial({ color: '#e9e4ff', roughness: 0.5 }));
    base.position.y = 0.05;
    const label = labelSprite('Portal', col); label.position.y = 3.3; label.scale.set(2, 0.5, 1);
    grp.add(frame, swirl, base, label);
    grp.rotation.y = Math.PI / 4;
    this.world.add(grp);
    return { kind: 'portal', shape, x, z, grp, glow: swirl, top: frame, inside: false, portal: true };
  }
  // pearls lie on the bottom of the deeper ponds: wade in to pick them up (the floating Ball can't reach them)
  buildPearls(got) {
    const st = this.stage, lv = this.lv, mat = new THREE.MeshStandardMaterial({ color: '#fff8f0', emissive: '#ffe0f0', emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.3 });
    lv.pearls = new Set(got);
    this.pearls = [];
    for (let r = 1; r < st.H - 1; r++) for (let c = 1; c < st.W - 1; c++) {
      if (st.at(r, c) !== '~' || (r * 131 + c * 71) % 7) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dr, dc]) => st.at(r + dr, c + dc) === '~')) continue; // the middle of a pond
      const k = key(r, c);
      if (lv.pearls.has(k)) continue;
      const m = new THREE.Mesh(solidGeo('sphere'), mat); m.scale.setScalar(0.42);
      const { x, z } = this.center({ r, c }); m.position.set(x, -0.55, z);
      this.world.add(m);
      this.pearls.push({ k, m, x, z });
    }
  }
  updatePearls(now) {
    const p = this.p;
    for (const pl of this.pearls || []) {
      if (!pl.m.visible) continue;
      pl.m.position.y = -0.55 + Math.sin(now * 2 + pl.x) * 0.05;
      if (Math.hypot(p.x - pl.x, p.z - pl.z) > 1.1) continue;
      if (p.y < -0.4) {
        pl.m.visible = false; this.lv.pearls.add(pl.k);
        if (this.combat) this.combat.money += 40;
        sfx.coin?.(); this.ui.onMoney?.({ amount: 40, at: this.screenPos(pl.m.position) });
        this.msg('A pearl! +$40', 'good'); this.ui.onSave?.();
      } else if (this.shape === 'sphere' && !this.lv.pearlHint) { this.lv.pearlHint = true; this.msg('A pearl on the bottom... but the Ball floats and can\'t dive', 'info'); }
    }
  }
  portalList() { return (this.pads || []).filter((p) => p.portal); }
  // travel: appear in front of another town's portal
  travelTo(shape) {
    const pt = this.portalList().find((p) => p.shape === shape);
    if (!pt) return false;
    const p = this.p;
    p.x = pt.x; p.z = pt.z + CELL * 1.5; p.y = this.heightAt(idx(p.z), idx(p.x)); p.vx = p.vz = p.vy = 0; p.face = 0;
    for (const pd of this.pads) pd.inside = Math.hypot(p.x - pd.x, p.z - pd.z) < 1.4;
    this.lv.check = { r: idx(p.z), c: idx(p.x) };
    this.camera.position.set(p.x, p.y + 20, p.z + 18);
    this.burst(new THREE.Vector3(p.x, p.y + 0.8, p.z), SHAPE_INFO[shape].color, shape);
    sfx.portal?.(); sfx.go?.();
    return true;
  }
  makePad(kind, shape, r, c, h) {
    const col = kind === 'solo' ? '#4cc9f0' : '#ff8f3f', grp = new THREE.Group();
    const { x, z } = this.center({ r, c });
    grp.position.set(x, h + 0.02, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.14, 6), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.5 }));
    base.position.y = 0.05; base.receiveShadow = true;
    const glow = new THREE.Mesh(ringGeo(kind === 'solo' ? shape : 'star'), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.14; glow.scale.setScalar(1.15);
    const top = new THREE.Group(); top.position.y = 1.5;
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.35 });
    if (kind === 'solo') { const m = new THREE.Mesh(solidGeo(shape), mat); m.scale.setScalar(0.9); top.add(m); }
    else for (let i = 0; i < 3; i++) { // three shapes playing together
      const m = new THREE.Mesh(solidGeo(['cube', 'sphere', 'star'][i]), mat); m.scale.setScalar(0.6);
      const a = (i / 3) * Math.PI * 2; m.position.set(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.55); top.add(m);
    }
    const label = labelSprite(kind === 'solo' ? 'Solo games' : 'Multiplayer', col);
    label.position.y = 2.5; label.scale.set(2.6, 0.65, 1);
    grp.add(base, glow, top, label);
    this.world.add(grp);
    return { kind, shape, x, z, grp, glow, top, inside: false };
  }
  // ---------- guides: a pinned quest and a map pin. An arrow by your feet points the way, a beam marks the spot ----------
  setGuides(list) { this.guides = list; }
  updateGuides(dt, now) {
    this.updateHouse();
    if (this.playerSay?.chat) this.tickSay(this.playerSay, dt);
    const list = this.isWorld ? this.guides || [] : [];
    this.guideObjs ||= [];
    while (this.guideObjs.length < list.length) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.55); sh.lineTo(0.42, 0); sh.lineTo(0.16, 0.06); sh.lineTo(0.16, -0.4); sh.lineTo(-0.16, -0.4); sh.lineTo(-0.16, 0.06); sh.lineTo(-0.42, 0); sh.closePath();
      const arrow = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      arrow.renderOrder = 5;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      beam.position.y = 20;
      this.scene.add(arrow, beam);
      this.guideObjs.push({ arrow, beam });
    }
    const p = this.p;
    this.guideObjs.forEach((o, i) => {
      const gd = list[i];
      o.arrow.visible = o.beam.visible = !!gd;
      if (!gd) return;
      o.arrow.material.color.set(gd.color); o.beam.material.color.set(gd.color);
      const dx = gd.x - p.x, dz = gd.z - p.z, d = Math.hypot(dx, dz), near = d < 2.5;
      o.arrow.visible = !near;
      const ring = 1.7 + i * 0.55 + Math.sin(now * 4) * 0.12;
      o.arrow.position.set(p.x + (dx / (d || 1)) * ring, Math.max(0, p.y) + 0.12 + i * 0.02, p.z + (dz / (d || 1)) * ring);
      o.arrow.rotation.y = Math.atan2(-dx, -dz);
      o.beam.position.set(gd.x, 20, gd.z);
      o.beam.material.opacity = (near ? 0.12 : 0.28) * (0.8 + Math.sin(now * 3 + i) * 0.2);
    });
  }
  updatePads(dt, now) {
    this.updateGuides(dt, now);
    this.updatePearls(now);
    const p = this.p;
    for (const pd of this.pads) {
      if (pd.portal) { pd.top.rotation.z += dt * 0.8; pd.glow.material.opacity = 0.35 + Math.sin(now * 3) * 0.2; pd.glow.scale.setScalar(0.85 + Math.sin(now * 2) * 0.08); }
      else { pd.top.rotation.y += dt * 1.2; pd.top.position.y = 1.5 + Math.sin(now * 2 + pd.x) * 0.12; pd.glow.material.opacity = 0.6 + Math.sin(now * 3) * 0.3; }
      const inside = Math.hypot(p.x - pd.x, p.z - pd.z) < 1.4 && Math.abs(p.y - this.heightAt(idx(pd.z), idx(pd.x))) < 0.6;
      if (inside && !pd.inside && !this.paused) {
        if (pd.portal) {
          const fresh = !this.lv.portals.has(pd.shape);
          this.lv.portals.add(pd.shape);
          this.ui.onPortal?.(pd.shape, fresh);
        } else this.ui.onPad?.(pd.kind);
      }
      pd.inside = inside;
    }
  }

  // a flat shape outline that grows and fades (your shape unless told otherwise)
  burst(pos, color = '#ffffff', shape = this.shape || 'star') {
    const m = new THREE.Mesh(ringGeo(shape), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.scale.setScalar(0.5);
    m.position.copy(pos);
    m.rotation.x = -Math.PI / 2;
    this.world.add(m);
    this.fx.push({ m, life: 0.5 });
  }

  // ---------- remote players ----------
  addRemote(id, info) {
    const old = this.remotes.get(id);
    this.removeRemote(id);
    const g = new THREE.Group(), piece = new THREE.Group();
    piece.position.y = R;
    g.add(piece);
    // other players look just like they do on their own screen: solid, with their gear, weapon and pet
    const ghost = !!info.team; // arena team races keep see-through racers
    fillPiece(piece, info.profile, info.profile.shape, ghost);
    this.dressRemote(piece, info.profile, info.profile.shape);
    const color = info.team === 'red' ? '#ff5a5f' : info.team === 'blue' ? '#3a86ff' : info.profile.color;
    const lab = labelSprite(info.name, color);
    lab.position.y = 2.1;
    g.add(lab);
    g.visible = false;
    this.scene.add(g);
    const rm = { g, piece, profile: info.profile, shape: info.profile.shape, target: new THREE.Vector3(), has: false, ghost, name: info.name, sig: lookSig(info.profile) };
    this.remotes.set(id, rm);
    const pd = info.profile.look?.pet && PET[info.profile.look.pet];
    if (pd && !ghost) {
      const pg = new THREE.Group(), body = new THREE.Group();
      fillPiece(body, { finish: 'gloss', eyes: true, ...pd }, pd.shape);
      body.scale.setScalar(0.42);
      pg.add(body); pg.visible = false;
      this.scene.add(pg);
      rm.pet = { g: pg, body, hop: 0 };
    }
    // rebuilt (a new look): carry on from where they were
    if (old?.has) { rm.target.copy(old.target); g.position.copy(old.g.position); piece.rotation.y = old.piece.rotation.y; rm.has = true; g.visible = true; if (rm.pet) { rm.pet.g.position.copy(old.pet?.g.position || g.position); rm.pet.g.visible = true; } }
  }

  updateRemote(id, [x, z, y, si]) {
    const r = this.remotes.get(id);
    if (!r) return;
    const dx = x - r.target.x, dz = z - r.target.z;
    if (r.has && Math.hypot(dx, dz) > 0.05) r.piece.rotation.y = Math.atan2(-dx, -dz);
    r.target.set(x, y, z);
    if (!r.has) { r.g.position.copy(r.target); r.has = true; r.g.visible = true; }
    const sh = SHAPES[si];
    if (!r.has && r.pet) { r.pet.g.position.copy(r.target); r.pet.g.visible = true; }
    if (sh && sh !== r.shape) { r.shape = sh; fillPiece(r.piece, r.profile, sh, r.ghost); this.dressRemote(r.piece, r.profile, sh); }
  }
  // gear and the weapon in hand on another player's piece
  dressRemote(piece, prof, shape) {
    const look = prof.look;
    for (const n of ['gear', 'gun', 'outfit', 'car']) { const o = piece.getObjectByName(n); if (o) piece.remove(o); }
    piece.position.y = R;
    if (!look) return;
    const geo = pieceGeo(shape);
    if (!geo.boundingBox) geo.computeBoundingBox();
    const wear = look.wear || {};
    piece.add(buildGear(wear.hat ? { ...(look.gear || {}), head: null } : look.gear || {}, shape, geo.boundingBox), buildOutfit(wear, shape, geo.boundingBox));
    if (look.car && CARS[look.car]) { const c = buildCar(look.car); c.position.y = -R - CAR_LIFT; piece.add(c); piece.position.y = R + CAR_LIFT; }
    if (look.wpn) { const gun = buildGun(new THREE.Group(), look.wpn); gun.name = 'gun'; gun.position.set(0.55, -0.05, 0); piece.add(gun); }
  }

  removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    disposeMats(r.g);
    this.scene.remove(r.g);
    if (r.pet) { disposeMats(r.pet.g); this.scene.remove(r.pet.g); }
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
    (this.padObjs || []).forEach((o, i) => {
      const onp = lv.padsOn?.[i] || lv.teamOpen;
      o.icon.rotation.y = now * 1.5; o.icon.position.y = 1.5 + Math.sin(now * 2 + i) * 0.12;
      o.ring.material.emissiveIntensity = onp ? 1.3 : 0.25 + Math.sin(now * 3) * 0.1; o.ring.position.y = onp ? 0.03 : 0.08;
    });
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
      bubble.visible = !!mark && !g.userData.chat;
      bubble.position.y = 2 + (mark && mark !== '…' ? Math.sin(now * 4) * 0.12 + 0.2 : 0);
      if (g.userData.hop > 0) { g.userData.hop -= dt * 2.5; body.position.y += Math.sin(Math.max(0, g.userData.hop) * Math.PI) * 1.2; }
      if (this.follower !== n.id && this.buddy !== n.id) this.wander(g, n, dt, now, Math.hypot(dx, dz));
      else if (g.userData.chat) this.tickSay(g.userData, dt);
      // a villager you are escorting (or a friend you teamed up with) follows a step behind you
      if (this.follower === n.id || this.buddy === n.id) {
        const p = this.p, fa = p.face + (this.buddy === n.id ? -0.8 : 0.8), bx = p.x + Math.sin(fa) * 1.9, bz = p.z + Math.cos(fa) * 1.9, k = Math.min(1, dt * 4);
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
    this.gemObjs.forEach((m, i) => { m.rotation.y = now * 2 + i; m.position.y = 0.9 + m.userData.h + Math.sin(now * 3 + i) * 0.15; });
    // logs and stones pop out, then bob on the ground
    for (const d of lv.drops || []) {
      d.t += dt;
      if (d.vy) { d.vy -= 18 * dt; d.m.position.y += d.vy * dt; if (d.m.position.y <= d.y + 0.3) { d.m.position.y = d.y + 0.3; d.vy = 0; } }
      else d.m.position.y = d.y + 0.3 + Math.sin(now * 3 + d.x) * 0.06;
      d.m.rotation.y += dt * 0.8;
    }
    // tunnel roofs fade while you are under (or next to) them
    const roof = this.brk?.roof;
    if (roof?.mats.length && this.p) {
      const r0 = idx(this.p.z), c0 = idx(this.p.x);
      let inside = false;
      for (let r = r0 - 1; r <= r0 + 1 && !inside; r++) for (let c = c0 - 1; c <= c0 + 1; c++) if (st.at(r, c) === 't') { inside = true; break; }
      const want = inside ? 0.12 : 1;
      roof.a += (want - roof.a) * Math.min(1, dt * 6);
      for (const m of roof.mats) { m.opacity = roof.a; m.depthWrite = roof.a > 0.95; }
    }
    // locked gates sink into the ground when you hold their key
    for (const gt of this.lockObjs || []) {
      const c = this.center(gt.g), near = Math.hypot(c.x - this.p.x, c.z - this.p.z) < 4.5 && this.gateOpen(gt.ch);
      gt.open += ((near ? 1 : 0) - gt.open) * Math.min(1, dt * 5);
      gt.door.position.y = -CELL * 1.05 * gt.open;
    }
    for (const s of this.spikeObjs) {
      const up = this.spikeUp(s.cell);
      const ph = (t + s.cell.r * 0.35 + s.cell.c * 0.12) % SPIKE_PERIOD;
      const warn = !up && ph > SPIKE_PERIOD - 0.35; // peek out just before rising
      const want = (up ? 0 : warn ? -0.4 : -0.7) + s.base;
      s.tips.position.y += (want - s.tips.position.y) * Math.min(1, dt * 20);
      s.tips.visible = s.tips.position.y > s.base - 0.68; // fully sunk tips are under the floor: skip drawing them
    }
    st.movers.forEach((mv, i) => {
      const m = this.moverPos(mv), o = this.moverObjs[i];
      const prev = o.position.clone();
      o.position.set(m.x, BOULDER_R + this.heightAt(mv.r, mv.c), m.z);
      const d = o.position.clone().sub(prev);
      o.rotation.x += d.z / BOULDER_R;
      o.rotation.z -= d.x / BOULDER_R;
    });
    this.portalObjs.forEach((g) => { g.userData.ring.rotation.y = now * 1.5; });
    for (const sd of this.starDoorObjs) {
      const c = this.center(sd.d), near = (this.isWorld ? this.starOpen() : this.shape === 'star') && Math.hypot(c.x - this.p.x, c.z - this.p.z) < 3.5;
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
      this.playerGroup.position.y = R + 0.18 + Math.sin(now * 2) * 0.1; // hovers just above the stand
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
      this.sky.update(dt, now);
      this.starLight.intensity = 0; this.starHalo.visible = false;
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
        if (this.pads) this.updatePads(dt, now); else this.updateGuides(dt, now);
        if ((this.isWorld || this.inMini) && this.mode === 'play') this.onTick?.(dt);
      }
      this.animateLevel(dt);
      if (this.combat) this.combat.animate(dt, now);

      // the player: face the walking direction, bob while walking
      this.playerGroup.position.set(p.x, p.y + R, p.z);
      if (this.petObj && this.mode !== 'showroom') this.updatePet(dt);
      const moving = Math.hypot(p.vx, p.vz);
      p.walk += moving * dt * 2.2;
      if (this.driving) { this.playerGroup.position.y += CAR_LIFT + (p.grounded && moving > 0.5 ? Math.abs(Math.sin(p.walk * 2)) * 0.04 : 0); const fl = this.pieceGroup.getObjectByName('car'); if (fl) for (const m of fl.children) if (m.name === 'flame') m.scale.y = 0.7 + Math.random() * 0.6 * Math.min(1, moving / 6); }
      else if (p.grounded && moving > 0.5) this.playerGroup.position.y += Math.abs(Math.sin(p.walk)) * 0.18;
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
        const lvb = this.lv, inTunnel = this.stage.at(idx(p.z), idx(p.x)) === 't';
        const hitAt = (pt) => {
          if (inTunnel) return null;
          const cp = Math.cos(pt), sp = Math.sin(pt), ox = Math.sin(this.yaw) * cp, oz = Math.cos(this.yaw) * cp;
          for (let t = 0.8; t < d; t += 0.25) {
            const y = ty - 1 + sp * t, r = idx(tz + oz * t), cc = idx(tx + ox * t), ch = this.stage.at(r, cc);
            if (ch === 'm' && y < 6.3) return t;
            if (this.stage.def.levels && y < this.heightAt(r, cc) + 0.6) return t; // a mountain's cliffs
            if ((ch === 'R' || ch === 'Z' || ch === 'L' || ch === 'k') && y < 4.4) return t; // town houses, statues, shelves
            if (y < (ch === 'T' ? 3.6 : 2.8) && (ch === '#' || ch === 'R' || ((ch === 'T' || ch === 'r' || ch === 'x') && !lvb?.broken.has(key(r, cc))) || (ch === 'q' && !lvb?.revealed.has(key(r, cc))))) return t;
          }
          return null;
        };
        let pt = inTunnel ? Math.max(this.pitch, 1.15) : this.pitch, hit = hitAt(pt);
        while (hit != null && pt < 1.5) { pt = Math.min(1.5, pt + 0.1); hit = hitAt(pt); }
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
      this.sky.update(dt, now);
      if ((this.envT = (this.envT || 0) - dt) <= 0) { this.envT = 0.5; this.envTick(); }
      if (this.isWorld) { // how far you can see: grows with your explorer level, shrinks in the dark
        const lvView = Math.min(120, 48 + (this.moveLv - 1) * 6), dk = this.sky.darkness;
        const want = Math.min(GFX[this.gfx]?.far || 200, lvView * (1 - 0.25 * dk) * (1 + (this.envView || 0)));
        this.viewR = this.viewR ? this.viewR + (want - this.viewR) * Math.min(1, dt * 1.5) : want;
        this.scene.fog.far = this.viewR; this.scene.fog.near = this.viewR * 0.5;
      } else if (this.viewR) { this.viewR = 0; this.scene.fog.far = GFX[this.gfx]?.far || 200; this.scene.fog.near = 60; }
      const glow = this.shape === 'star' && this.isWorld ? this.sky.darkness : 0;
      this.starLight.intensity = glow * 9; // always in the scene (switching lights on and off recompiles every material)
      this.starHalo.visible = glow > 0.05; this.starHalo.material.opacity = glow * (0.75 + Math.sin(now * 3) * 0.15);
      this.butterflies.update(dt, now, new THREE.Vector3(p.x, 0, p.z), 9);

      if ((this.hudTimer -= dt) <= 0) {
        this.hudTimer = 0.1;
        let need = null, best = 4.5;
        for (const g of this.isWorld ? [] : this.stage.gates) {
          const cc = this.center(g), d = Math.hypot(cc.x - p.x, cc.z - p.z);
          if (d < best) { best = d; need = g.shape; }
        }
        this.ui.onHud?.({ t: this.t, gems: this.lv.gems.size, total: this.stage.gems.length, need,
          shrines: this.isWorld ? [...this.lv.visited].filter((v) => TOWN_NAMES.has(v)).length : this.lv.shrines.size,
          shrineTotal: this.isWorld ? TOWN_NAMES.size : this.stage.shrines.length, world: this.isWorld });
        if (this.combat) this.ui.onCombat?.(this.combat.hud());
      }
      if (this.online && this.mode !== 'countdown' && (this.netTimer -= dt) <= 0) {
        this.netTimer = 1 / 15;
        this.ui.onState?.([+p.x.toFixed(2), +p.z.toFixed(2), +p.y.toFixed(2), SHAPES.indexOf(this.shape)]);
      }
    }

    for (const r of this.remotes.values()) {
      r.g.position.lerp(r.target, 1 - Math.exp(-dt * 12));
      if (!r.pet || !r.has) continue;
      // their pet trots along behind them
      const o = r.pet.g, f = r.piece.rotation.y, p = r.g.position;
      const tx = p.x + Math.sin(f) * 1.5 + Math.cos(f) * 0.7, tz = p.z + Math.cos(f) * 1.5 - Math.sin(f) * 0.7;
      const dx = tx - o.position.x, dz = tz - o.position.z, d = Math.hypot(dx, dz);
      if (d > 14) o.position.set(tx, p.y, tz);
      else if (d > 0.05) { const mv = Math.min(d, (3 + d * 2.4) * dt); o.position.x += (dx / d) * mv; o.position.z += (dz / d) * mv; o.rotation.y = Math.atan2(dx, dz); }
      r.pet.hop += dt * (d > 0.3 ? 11 : 3);
      o.position.y = p.y + 0.3 + (d > 0.3 ? Math.abs(Math.sin(r.pet.hop)) * 0.45 : Math.sin(r.pet.hop) * 0.05);
    }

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
