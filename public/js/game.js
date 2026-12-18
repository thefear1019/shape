import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHAPES, SHAPE_INFO, R, pieceGeometry, wallShape, frameShape } from './shapes.js';
import { buildStage, BOOST } from './stages.js';
import { sfx } from './audio.js';
import { mats, buildStageScenery, buildShowroomScenery, Butterflies } from './world.js';

const HOLE_Y = 0.7;   // centre height of every hole
const TOL = 0.42;     // how far off-centre you can be and still fit
const GRAVITY = 26, JUMP = 9.5, STEER = 9;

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
export function makeMaterial(p, ghost = false) {
  const color = new THREE.Color(p.color);
  const base = { color, transparent: ghost, opacity: ghost ? 0.72 : 1 };
  switch (p.finish) {
    case 'metal': return new THREE.MeshStandardMaterial({ ...base, metalness: 1, roughness: 0.28 });
    case 'glossy': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'neon': return new THREE.MeshStandardMaterial({ ...base, emissive: color, emissiveIntensity: 0.9, roughness: 0.4 });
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
    for (const m of [o.material].flat()) {
      if (!m || m === eyeWhite || m === eyeBlack || m.userData.keep) continue;
      if (m.map && !m.map.userData.keep) m.map.dispose();
      m.dispose();
    }
  });
}

// Fills a group with a shape piece (eyes face -Z, the direction of travel).
export function fillPiece(group, p, shape, ghost = false) {
  disposeMats(group);
  group.clear();
  const g = pieceGeo(shape);
  const m = new THREE.Mesh(g, makeMaterial(p, ghost));
  m.castShadow = true;
  group.add(m);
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

const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName);

// ---------- game ----------
export class Game {
  constructor(canvas, ui) {
    this.ui = ui;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.localClippingEnabled = true; // walls are clipped to the track's edges

    const sc = this.scene = new THREE.Scene();
    sc.background = skyTex();
    sc.fog = new THREE.Fog('#cdeefb', 55, 190);
    sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    sc.environmentIntensity = 0.3;

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
    sc.add(new THREE.HemisphereLight('#e6f4ff', '#6f8f4f', 1.05));
    const sun = this.sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 });
    sun.shadow.bias = -0.0005;
    sc.add(sun, sun.target);

    this.world = new THREE.Group();
    sc.add(this.world);
    this.playerGroup = new THREE.Group();
    this.pieceGroup = new THREE.Group();
    this.playerGroup.add(this.pieceGroup);
    sc.add(this.playerGroup);

    this.remotes = new Map();
    this.fx = [];
    this.input = { left: false, right: false, up: false, down: false, jump: false };
    this.profile = { name: 'Player', shape: 'cube', color: '#ff5a5f', finish: 'glossy', eyes: true };
    this.shape = 'cube';
    this.mode = 'idle';
    this.pop = 0; this.shake = 0;

    this.bindKeys();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.clock = new THREE.Clock();
    this.showroom();
    r.setAnimationLoop(() => this.frame());
  }

  resize() {
    const c = this.renderer.domElement, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 72 : 52;
    this.camera.updateProjectionMatrix();
  }

  bindKeys() {
    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'jump' };
    addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      const playing = this.mode === 'play' || this.mode === 'countdown';
      const k = map[e.code];
      if (k) { this.input[k] = true; if (playing) e.preventDefault(); }
      if (/^Digit[1-6]$/.test(e.code)) this.morph(SHAPES[+e.code.slice(5) - 1]);
      if (e.code === 'KeyQ') this.cycle(-1);
      if (e.code === 'KeyE') this.cycle(1);
    });
    addEventListener('keyup', (e) => { const k = map[e.code]; if (k) this.input[k] = false; });
    addEventListener('blur', () => { for (const k in this.input) this.input[k] = false; });
  }

  setInput(name, down) { this.input[name] = down; }

  cycle(dir) {
    const i = SHAPES.indexOf(this.shape);
    this.morph(SHAPES[(i + dir + SHAPES.length) % SHAPES.length]);
  }

  morph(shape) {
    if (!SHAPES.includes(shape) || shape === this.shape) return;
    if (this.mode === 'showroom') return;
    this.shape = shape;
    fillPiece(this.pieceGroup, this.profile, shape);
    this.pieceGroup.rotation.x = 0;
    this.pop = 1;
    sfx.morph();
    this.ui.onShape?.(shape);
  }

  setProfile(p) {
    this.profile = { ...p };
    if (this.mode === 'showroom') this.shape = p.shape;
    fillPiece(this.pieceGroup, this.profile, this.shape);
    this.pop = 1;
  }

  // ---------- world building ----------
  clearWorld() {
    this.world.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.geometry.userData.keep && !Object.values(geoCache).includes(o.geometry)) o.geometry.dispose();
    });
    disposeMats(this.world);
    this.world.clear();
    this.fx = [];
    this.stage = null;
    this.gateObjs = [];
    this.blockObjs = [];
    this.butterflies = new Butterflies(this.world, 12);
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

  start(index, opts = {}) {
    this.clearWorld();
    const st = this.stage = buildStage(index);
    this.online = !!opts.online;
    this.buildTrack(st);
    this.shape = this.profile.shape;
    fillPiece(this.pieceGroup, this.profile, this.shape);
    this.pieceGroup.rotation.set(0, 0, 0);
    this.p = { s: 0, x: 0, y: 0, vx: 0, vy: 0, v: 0, stun: 0, kb: 0, grounded: true, gate: 0, jumpLock: false };
    this.t = 0;
    this.countdown = opts.countdown ?? 3;
    this.lastCount = null;
    this.mode = 'countdown';
    this.hudTimer = 0; this.netTimer = 0;
    this.camera.position.set(0, 9, 13);
    this.ui.onShape?.(this.shape);
  }

  buildTrack(st) {
    const W = st.width, M = mats();
    buildStageScenery(st, this.world);

    // shape walls: block walls tinted with the shape's colour, clipped to the track edges
    const edge = Math.ceil(W) / 2;
    const clip = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), edge), new THREE.Plane(new THREE.Vector3(1, 0, 0), edge)];
    this.gateObjs = st.gates.map((g) => {
      const w = g.amp ? W + 2 * g.amp + 4 : W + 2;
      const grp = new THREE.Group();
      const wall = new THREE.Mesh(
        new THREE.ExtrudeGeometry(wallShape(g.shape, w, 3, HOLE_Y), { depth: 1, bevelEnabled: false, curveSegments: 24 }),
        new THREE.MeshStandardMaterial({ map: M.blockTex, color: SHAPE_INFO[g.shape].color, roughness: 0.75, clippingPlanes: clip, clipShadows: true }));
      wall.position.z = -0.5;
      wall.castShadow = wall.receiveShadow = true;
      const frame = new THREE.Mesh(
        new THREE.ExtrudeGeometry(frameShape(g.shape, HOLE_Y), { depth: 1.1, bevelEnabled: false, curveSegments: 24 }),
        new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.6, clippingPlanes: clip }));
      frame.position.z = -0.55;
      grp.add(wall, frame);
      grp.position.set(g.x, 0, -g.s);
      this.world.add(grp);
      return grp;
    });

    // sliding crates
    this.blockObjs = st.blocks.map((b) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.size, b.size, b.size), M.crate);
      m.position.set(0, b.size / 2, -b.s);
      m.castShadow = m.receiveShadow = true;
      this.world.add(m);
      return m;
    });

    // finish: a glowing gate of gold light over the gold tiles
    const glow = new THREE.Mesh(new THREE.BoxGeometry(Math.ceil(W), 4, 0.2),
      new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.28, depthWrite: false }));
    glow.position.set(0, 2, -st.length);
    this.world.add(glow);
  }

  // ---------- simulation ----------
  holeX(g) { return g.x + g.amp * Math.sin(this.t * g.freq + g.phase); }
  blockX(b) { return b.x + b.amp * Math.sin(this.t * b.freq + b.phase); }
  msg(text, kind) { this.ui.onMessage?.(text, kind); }

  knock(toS, why) {
    const p = this.p;
    p.s = toS; p.kb = 9; p.stun = 0.45; p.v = 0;
    this.shake = 0.35;
    sfx.crash();
    this.msg(why, 'bad');
  }

  step(dt) {
    const p = this.p, st = this.stage, d = st.def, inp = this.input;
    const half = st.width / 2 - R;

    let target = d.speed * (inp.up ? BOOST : inp.down ? 0.55 : 1);
    if (p.stun > 0) { p.stun -= dt; target = 0; }
    p.v += (target - p.v) * Math.min(1, dt * (p.stun > 0 ? 10 : 3));
    let ds = p.v * dt;
    if (p.kb > 0) { ds -= p.kb * dt; p.kb = Math.max(0, p.kb - dt * 30); }
    const prevS = p.s;
    p.s += ds;
    this.ds = ds;

    const steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    p.vx += (steer * STEER - p.vx) * Math.min(1, dt * 12);
    p.x = Math.max(-half, Math.min(half, p.x + p.vx * dt));

    if (inp.jump && p.grounded && !p.jumpLock) { p.vy = JUMP; p.grounded = false; p.jumpLock = true; sfx.jump(); }
    if (!inp.jump) p.jumpLock = false;
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    const overGap = st.gaps.some((g) => p.s > g.s0 + 0.35 && p.s < g.s1 - 0.35);
    if (!overGap && p.y <= 0 && p.y > -0.6) {
      if (!p.grounded && p.vy < -6) this.pop = -0.6; // squash on landing
      p.y = 0; p.vy = 0; p.grounded = true;
    } else p.grounded = false;

    if (p.y < -7) {
      const g = st.gaps.find((g) => p.s > g.s0 - 2 && p.s < g.s1 + 2) || { s0: p.s };
      p.s = g.s0 - 5; p.y = 0; p.vy = 0; p.v = 0; p.stun = 0.4; p.grounded = true;
      sfx.crash();
      this.msg('Fell! Jump the gaps (Space)', 'bad');
      return;
    }

    // sliding blocks: bump into them, or land on top
    for (const b of st.blocks) {
      const bx = this.blockX(b), h = b.size / 2 + 0.55;
      if (Math.abs(p.s - b.s) < h && Math.abs(p.x - bx) < h) {
        if (p.y > b.size - 0.45 && p.vy <= 0) { p.y = b.size; p.vy = 0; p.grounded = true; }
        else if (p.y < b.size) this.knock(b.s - h - 0.05, 'Bonk! Dodge or hop the blocks');
      }
    }

    // shape walls
    const g = st.gates[p.gate];
    if (g && prevS < g.s && p.s >= g.s) {
      const fitShape = this.shape === g.shape;
      const fitPos = Math.abs(p.x - this.holeX(g)) < TOL && p.y < 0.45;
      if (fitShape && fitPos) {
        p.gate++;
        this.burst(g);
        sfx.pass();
        this.msg(['Nice!', 'Perfect fit!', 'Shape on!', 'Smooth!', 'Clean!'][p.gate % 5], 'good');
      } else {
        this.knock(g.s - 0.6, fitShape ? 'Missed the hole!' : `Wrong shape: be a ${SHAPE_INFO[g.shape].label}`);
      }
    }

    if (p.s >= st.length) {
      this.mode = 'done';
      sfx.finish();
      this.ui.onFinish?.({ time: this.t, index: st.index });
    }
  }

  burst(g) {
    const m = new THREE.Mesh(
      new THREE.ExtrudeGeometry(frameShape(g.shape, 0), { depth: 0.1, bevelEnabled: false }),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1 }));
    m.position.set(this.holeX(g), HOLE_Y, -g.s);
    this.world.add(m);
    this.fx.push({ m, life: 0.5 });
  }

  // ---------- remote players ----------
  addRemote(id, info) {
    this.removeRemote(id);
    const g = new THREE.Group(), piece = new THREE.Group();
    g.add(piece);
    fillPiece(piece, info.profile, info.profile.shape, true);
    const color = info.team === 'red' ? '#ff5a5f' : info.team === 'blue' ? '#3a86ff' : info.profile.color;
    const lab = labelSprite(info.name, color);
    lab.position.y = 1.5;
    g.add(lab);
    g.visible = false;
    this.scene.add(g);
    this.remotes.set(id, { g, piece, lab, profile: info.profile, shape: info.profile.shape, target: new THREE.Vector3(), has: false, s: 0 });
  }

  updateRemote(id, [s, x, y, si]) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.s = s;
    r.target.set(x, y, -s);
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
  frame() {
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    const now = this.clock.elapsedTime;

    if (this.pop) this.pop += (0 - this.pop) * Math.min(1, dt * 10);
    if (Math.abs(this.pop) < 0.01) this.pop = 0;
    const sq = 1 + this.pop * 0.35;
    this.pieceGroup.scale.set(sq, 2 - sq, sq);

    if (this.mode === 'showroom') {
      this.orbit += dt * 0.25;
      this.pieceGroup.rotation.y += dt * 0.7;
      this.playerGroup.position.y = 0.25 + Math.sin(now * 2) * 0.1;
      const c = this.camera;
      c.position.set(Math.sin(this.orbit) * 8.5, 5, Math.cos(this.orbit) * 8.5);
      c.lookAt(0, 0.3, 0);
      this.butterflies.update(dt, now, new THREE.Vector3(0, 0, 2), 3.5, 2);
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
        this.step(dt);
      } else if (this.mode === 'done') {
        p.v *= 0.98; p.s += p.v * dt * 0.5; this.ds = p.v * dt * 0.5;
      }

      this.stage.gates.forEach((g, i) => { if (g.amp) this.gateObjs[i].position.x = this.holeX(g); });
      this.stage.blocks.forEach((b, i) => { this.blockObjs[i].position.x = this.blockX(b); });

      this.playerGroup.position.set(p.x, p.y + R, -p.s);
      this.pieceGroup.rotation.z = -p.vx * 0.035;
      if (this.shape === 'sphere') this.pieceGroup.rotation.x -= (this.ds || 0) / R;

      const c = this.camera;
      const shake = this.shake > 0 ? (this.shake -= dt, this.shake * 0.4) : 0;
      // high three-quarter view, looking down over the walls at the track ahead
      const want = new THREE.Vector3(p.x * 0.45 + (Math.random() - 0.5) * shake, 7.2 + p.y * 0.3, -p.s + 8.5);
      c.position.lerp(want, 1 - Math.exp(-dt * 8));
      c.lookAt(p.x * 0.6, 0, -p.s - 7);
      this.butterflies.update(dt, now, new THREE.Vector3(0, 0, -p.s), this.stage.width / 2 + 2, 25);
      this.sun.position.set(p.x + 8, 20, -p.s + 8);
      this.sun.target.position.set(p.x, 0, -p.s - 6);

      if ((this.hudTimer -= dt) <= 0) {
        this.hudTimer = 0.1;
        const g = this.stage.gates[p.gate];
        this.ui.onHud?.({ t: this.t, prog: Math.min(1, p.s / this.stage.length), next: g?.shape, dist: g ? Math.max(0, g.s - p.s) : 0, s: p.s });
      }
      if (this.online && this.mode !== 'countdown' && (this.netTimer -= dt) <= 0) {
        this.netTimer = 1 / 15;
        this.ui.onState?.([+p.s.toFixed(2), +p.x.toFixed(2), +p.y.toFixed(2), SHAPES.indexOf(this.shape)]);
      }
    }

    for (const r of this.remotes.values()) {
      r.g.position.lerp(r.target, 1 - Math.exp(-dt * 12));
      // hide racers between you and the camera so they don't block the view
      const me = this.p?.s ?? 0;
      r.g.visible = r.has && !(r.s < me - 1.2 && r.s > me - 9);
    }

    this.fx = this.fx.filter((f) => {
      f.life -= dt;
      f.m.scale.addScalar(dt * 5);
      f.m.material.opacity = Math.max(0, f.life / 0.5);
      if (f.life <= 0) { this.world.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; }
      return true;
    });

    this.renderer.render(this.scene, this.camera);
  }
}
