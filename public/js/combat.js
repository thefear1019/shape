// Combat for Shape Isles: weapons, shape skills, enemies, coins and chests.
// One Combat lives inside the Game while you are in the open world.
import * as THREE from 'three';
import { CELL, SOLID, rng } from './stages.js';
import { sfx } from './audio.js';

const idx = (v) => Math.floor(v / CELL + 0.5);
const key = (r, c) => r + ',' + c;
const GATE_CH = new Set(['c', 'o', 'p', 's', 'h', 'g', 'D', 'H', 'Y', '=']);

export const WEAPONS = {
  knife:   { name: 'Knife', price: 0, dmg: 34, rate: 0.38, melee: true, range: 2.1 },
  pistol:  { name: 'P9 Pistol', price: 0, dmg: 24, rate: 0.2, mag: 12, reserve: 60, reload: 1.1, spread: 0.025, kick: 0.04, range: 18 },
  shotgun: { name: 'Scatter-8', price: 450, dmg: 13, pellets: 7, rate: 0.75, mag: 6, reserve: 30, reload: 2.0, spread: 0.17, kick: 0, range: 10 },
  rifle:   { name: 'AR-Spark', price: 750, dmg: 19, rate: 0.1, mag: 30, reserve: 90, reload: 2.2, spread: 0.02, kick: 0.022, range: 22, auto: true },
  sniper:  { name: 'Longshot', price: 1100, dmg: 110, rate: 1.2, mag: 5, reserve: 20, reload: 2.6, spread: 0, kick: 0, range: 34, pierce: true },
};
export const WEAPON_ORDER = ['knife', 'pistol', 'shotgun', 'rifle', 'sniper'];
export const SHOP = [
  { id: 'shotgun', desc: '7 pellets per blast. Great up close.' },
  { id: 'rifle', desc: 'Fully automatic. Hold to spray, mind the recoil.' },
  { id: 'sniper', desc: 'One heavy shot that pierces every enemy in a line.' },
  { id: 'ammo', name: 'Ammo refill', price: 150, desc: 'Fill every gun you own.' },
  { id: 'medkit', name: 'Medkit', price: 120, desc: 'Back to full health.' },
  { id: 'armor', name: 'Shape plating', price: 400, desc: 'Take 40% less damage from everything.' },
];

export const SKILLS = {
  cube:   { name: 'Shove', cd: 2, desc: 'Only the Cube can shove crates. {skill}: shockwave that knocks enemies back.' },
  sphere: { name: 'Slide', cd: 1.1, desc: '{skill}: roll at top speed. Only a sliding Ball fits under low bars.' },
  prism:  { name: 'Spike burst', cd: 3, desc: '{skill}: fire spikes in every direction. Passive: your bullets pierce.' },
  star:   { name: 'Star spin', cd: 2.2, desc: 'Only the Star opens star doors. {skill}: spin and slash all around you.' },
  hex:    { name: 'Shield', cd: 6, desc: '{skill}: a hex shield that blocks every hit for 3 seconds.' },
  gem:    { name: 'Blink', cd: 2.5, desc: '{skill}: teleport up to 3 cells ahead, even across gaps.' },
};

export const ENEMIES = {
  blob:   { name: 'Blob', hp: 40, speed: 3.3, dmg: 12, reward: 40, r: 0.6, color: '#8ac926', aggro: 9 },
  spiker: { name: 'Spiker', hp: 60, speed: 0, dmg: 14, reward: 80, r: 0.65, color: '#9d4edd', aggro: 11, fire: 1.7 },
  brute:  { name: 'Brute', hp: 170, speed: 2.4, dmg: 26, reward: 160, r: 0.9, color: '#e63946', aggro: 10 },
};
const SPAWNS = {
  'Cube Maze': { blob: 4, spiker: 1 }, 'Hop Islands': { blob: 3, spiker: 2 }, 'Crate Garden': { blob: 3, spiker: 1 },
  'Spike Ruins': { blob: 3, spiker: 2, brute: 1 }, 'Sky Citadel': { blob: 2, spiker: 3, brute: 2 }, 'The Summit': { blob: 2, brute: 1 },
};
export const MAX_HP = 100;

// Difficulty changes enemies (health, damage, how far they notice you, fire rate, speed),
// your health regeneration and how much money they drop.
export const DIFFICULTY = {
  easy:   { label: 'Easy', desc: 'Weaker enemies, faster healing, more money', hp: 0.7, dmg: 0.5, aggro: 0.8, fire: 1.4, speed: 0.9, regen: 12, money: 1.3 },
  normal: { label: 'Normal', desc: 'The intended challenge', hp: 1, dmg: 1, aggro: 1, fire: 1, speed: 1, regen: 6, money: 1 },
  hard:   { label: 'Hard', desc: 'Tough, fast enemies that hit hard; slow healing', hp: 1.5, dmg: 1.6, aggro: 1.3, fire: 0.7, speed: 1.15, regen: 2.5, money: 0.85 },
};
let diffName = (() => { try { return localStorage.getItem('shape.difficulty') || 'normal'; } catch { return 'normal'; } })();
if (!DIFFICULTY[diffName]) diffName = 'normal';
export const getDifficulty = () => diffName;
const D = () => DIFFICULTY[diffName];
export function setDifficulty(name) {
  if (!DIFFICULTY[name]) return;
  diffName = name;
  try { localStorage.setItem('shape.difficulty', name); } catch { /* no storage */ }
}

// moves everyone has in Shape Isles (shown in tooltips and settings)
export const MOVES_INFO = [
  ['Run', 'Hold {run} (or push the joystick all the way) to run faster.'],
  ['Long jump', 'Run and jump to leap two gaps at once.'],
  ['Double jump', 'Press {jump} again in the air for a second jump.'],
  ['Slide crush', 'Press {crouch} (or Crush) while moving to slide low and bowl enemies over.'],
  ['Ground pound', 'Press {crouch} in the air to slam down and shock everything nearby.'],
  ['Stomp', 'Land on an enemy to squash it and bounce (refreshes your double jump).'],
];
const RESPAWN = 45;

const nameTexCache = {};
function nameTex(text, color) {
  if (nameTexCache[text]) return nameTexCache[text];
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = '600 38px Fredoka, Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = 'rgba(16,28,36,.85)'; x.strokeText(text, 128, 34);
  x.fillStyle = '#ffffff'; x.fillText(text, 128, 34);
  x.fillStyle = color; x.fillRect(128 - x.measureText(text).width / 2, 56, x.measureText(text).width, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
  return (nameTexCache[text] = t);
}
const flat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, flatShading: true });

export class Combat {
  constructor(game) {
    this.g = game;
    this.money = 400; this.hp = MAX_HP; this.armor = false;
    this.owned = new Set(['knife', 'pistol']);
    this.ammo = {}; for (const w of WEAPON_ORDER) if (WEAPONS[w].mag) this.ammo[w] = [WEAPONS[w].mag, WEAPONS[w].reserve];
    this.weapon = 'pistol';
    this.stats = { kills: {}, shoves: 0, bars: 0, stardoors: 0, blocks: 0, blinkGaps: 0, chests: 0, buys: 0,
      stomps: 0, poundHits: 0, crushHits: 0, longjumps: 0, djumps: 0 };
    this.chests = new Set();
    this.cool = 0; this.reloading = 0; this.bloom = 0; this.cds = {};
    this.shield = 0; this.spin = 0; this.invuln = 0; this.lastHurt = -99; this.t = 0;
    this.latch = false; this.mouse = { on: false, x: 0, y: 0, down: false, at: -99 };
    this.aimDir = null; this.aimHold = 0;
    this.fx = []; this.orbs = []; this.coins = [];
    this.group = new THREE.Group();
    game.world.add(this.group);
    this.buildEnemies();
    this.buildChests();
    this.gun = new THREE.Group();
    game.playerGroup.add(this.gun);
    this.setGun();
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshBasicMaterial({ color: '#7fb8ff', transparent: true, opacity: 0.28, wireframe: false, depthWrite: false }));
    this.shieldMesh.visible = false;
    game.playerGroup.add(this.shieldMesh);
  }

  dispose() {
    this.g.playerGroup.remove(this.gun, this.shieldMesh);
    this.shieldMesh.geometry.dispose(); this.shieldMesh.material.dispose();
  }

  // ---------- save ----------
  getSave() {
    return { money: this.money, hp: Math.round(this.hp), armor: this.armor, owned: [...this.owned], ammo: this.ammo,
      weapon: this.weapon, chests: [...this.chests], stats: this.stats };
  }
  restore(sv) {
    if (!sv) return;
    if (Number.isFinite(sv.money)) this.money = sv.money;
    if (Number.isFinite(sv.hp) && sv.hp > 0) this.hp = Math.min(MAX_HP, sv.hp);
    this.armor = !!sv.armor;
    for (const w of sv.owned || []) if (WEAPONS[w]) this.owned.add(w);
    for (const w in sv.ammo || {}) if (this.ammo[w] && Array.isArray(sv.ammo[w])) this.ammo[w] = sv.ammo[w].slice(0, 2);
    if (this.owned.has(sv.weapon)) this.weapon = sv.weapon;
    if (sv.stats) this.stats = { ...this.stats, ...sv.stats, kills: { ...(sv.stats.kills || {}) } };
    for (const k of sv.chests || []) this.chests.add(k);
    for (const ch of this.chestObjs) if (this.chests.has(key(ch.cell.r, ch.cell.c))) this.openChestMesh(ch, true);
    this.setGun();
  }
  get kills() { return Object.values(this.stats.kills).reduce((a, b) => a + b, 0); }

  // ---------- enemies ----------
  enemyCanEnter(r, c) {
    const st = this.g.stage, ch = st.at(r, c);
    if (SOLID.has(ch) || GATE_CH.has(ch) || this.g.isVoid(r, c) || this.g.crateAt(r, c)) return false;
    const reg = st.regionAt(r, c);
    return !!reg && reg !== 'Shape Village';
  }

  buildEnemies() {
    const st = this.g.stage, rand = rng(4242);
    const avoid = [st.start, ...st.shrines, ...st.npcs, ...st.gates, ...st.doors, ...st.holds, ...st.checks, ...st.starDoors, ...st.bars, ...st.chests, ...st.crates, ...st.plates, ...st.buttons];
    const taken = [];
    this.enemies = [];
    for (const reg of st.def.regions || []) {
      const plan = SPAWNS[reg.name];
      if (!plan) continue;
      const cells = [];
      for (let r = reg.r0; r <= reg.r1; r++) for (let c = reg.c0; c <= reg.c1; c++) {
        const ch = st.at(r, c);
        if (ch !== '.' && ch !== ',' && ch !== '*' && ch !== '^') continue;
        if (avoid.some((a) => Math.abs(a.r - r) + Math.abs(a.c - c) <= 2)) continue;
        cells.push({ r, c });
      }
      for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      for (const [type, n] of Object.entries(plan)) {
        let placed = 0;
        for (const cell of cells) {
          if (placed >= n) break;
          if (taken.some((t) => Math.abs(t.r - cell.r) + Math.abs(t.c - cell.c) < 4)) continue;
          if (type === 'spiker' && st.at(cell.r, cell.c) === '^') continue;
          taken.push(cell); placed++;
          this.enemies.push(this.makeEnemy(type, cell));
        }
      }
    }
  }

  makeEnemy(type, cell) {
    const def = ENEMIES[type], g = new THREE.Group(), body = new THREE.Group();
    const eyeW = new THREE.MeshBasicMaterial({ color: '#ffffff' }), eyeB = new THREE.MeshBasicMaterial({ color: '#1b2030' });
    const mat = flat(def.color);
    const eyes = (y, z, s, angry) => {
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.2 * s, 0.2 * s, 0.05), eyeW);
        w.position.set(sx * 0.2 * s, y, z);
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.1 * s, 0.06), eyeB);
        b.position.set(sx * 0.2 * s, y - 0.02, z + 0.01);
        body.add(w, b);
        if (angry) { const br = new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, 0.06 * s, 0.06), eyeB); br.position.set(sx * 0.2 * s, y + 0.16 * s, z + 0.01); br.rotation.z = sx * 0.4; body.add(br); }
      }
    };
    if (type === 'blob') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.1), mat); m.position.y = 0.43; body.add(m);
      eyes(0.55, 0.56, 1, false);
    } else if (type === 'spiker') {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 0.6, 8), flat('#5a4a6a')); post.position.y = 0.3; g.add(post);
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), mat); ball.position.y = 1.05; body.add(ball);
      const spikeGeo = new THREE.ConeGeometry(0.12, 0.45, 5);
      for (let i = 0; i < 8; i++) {
        const s = new THREE.Mesh(spikeGeo, flat('#e0d4ff'));
        const a = (i / 8) * Math.PI * 2, y = i % 2 ? 0.25 : -0.15;
        s.position.set(Math.sin(a) * 0.6, 1.05 + y, Math.cos(a) * 0.6);
        s.lookAt(Math.sin(a) * 2, 1.05 + y * 2, Math.cos(a) * 2); s.rotateX(Math.PI / 2);
        body.add(s);
      }
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 8), flat('#3c2f4a'));
      barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 1.05, 0.6); body.add(barrel);
      eyes(1.2, 0.5, 0.9, true);
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 1.4), mat); m.position.y = 0.75; body.add(m);
      for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), flat('#fff3dc')); h.position.set(sx * 0.6, 1.7, 0); h.rotation.z = -sx * 0.4; body.add(h); }
      eyes(1.0, 0.71, 1.4, true);
    }
    g.add(body);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // health bar (shown once hurt)
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.16), new THREE.MeshBasicMaterial({ color: '#1b2030', transparent: true, opacity: 0.7, depthTest: false }));
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.11), new THREE.MeshBasicMaterial({ color: '#ff5a5f', depthTest: false }));
    fg.position.z = 0.001; bg.renderOrder = 10; fg.renderOrder = 11;
    bar.add(bg, fg); bar.position.y = type === 'brute' ? 2.4 : type === 'spiker' ? 2.0 : 1.4;
    g.add(bar);
    const p = this.g.center(cell);
    g.position.set(p.x, 0, p.z);
    this.group.add(g);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(def.name, def.color), depthTest: false, transparent: true }));
    label.scale.set(2.2, 0.55, 1); label.position.y = bar.position.y + 0.4; label.renderOrder = 12;
    g.add(label);
    const max = Math.round(def.hp * D().hp);
    return { type, def, hp: max, max, label, alive: true, x: p.x, z: p.z, hx: p.x, hz: p.z, g, body, bar, fg, mats: [mat],
      kx: 0, kz: 0, flash: 0, fireT: 1 + Math.random(), respawn: 0, los: false, losT: 0, hop: Math.random() * 6, slideHit: -1, spinHit: -1 };
  }

  // can a bullet travel through this cell?
  bulletStops(r, c) {
    const st = this.g.stage, ch = st.at(r, c);
    if (ch === '~') return false;
    if (SOLID.has(ch)) return true;
    if ('copshg'.includes(ch) || ch === 'Y') return true;
    if ((ch === 'D' || ch === 'H') && !this.g.doorOpen(r, c)) return true;
    return !!this.g.crateAt(r, c);
  }
  wallDist(ox, oz, dx, dz, range) {
    for (let t = 0.4; t < range; t += 0.25) if (this.bulletStops(idx(oz + dz * t), idx(ox + dx * t))) return t;
    return range;
  }
  lineOfSight(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    return d < 0.01 || this.wallDist(ax, az, (bx - ax) / d, (bz - az) / d, d) >= d - 0.01;
  }

  // ---------- chests ----------
  buildChests() {
    const st = this.g.stage;
    const wood = flat('#a0632b'), gold = flat('#ffd23f');
    this.chestObjs = st.chests.map((cell) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), wood); base.position.y = 0.35;
      const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.7, -0.4);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.3, 0.82), wood); lid.position.set(0, 0.15, 0.4);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 0.84), gold); band.position.set(0, 0.15, 0.4);
      lidPivot.add(lid, band);
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.06), gold); lock.position.set(0, 0.6, 0.42);
      grp.add(base, lidPivot, lock);
      grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      const p = this.g.center(cell); grp.position.set(p.x, 0, p.z);
      this.group.add(grp);
      return { cell, grp, lidPivot, open: 0 };
    });
  }
  openChestMesh(ch, instant) { ch.open = instant ? 1 : 0.001; if (instant) ch.lidPivot.rotation.x = -1.9; }

  // ---------- weapons ----------
  setGun() {
    const gun = this.gun;
    gun.clear();
    const dark = flat('#2b2f3a'), metal = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.8, roughness: 0.3 });
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; gun.add(b); };
    const w = this.weapon;
    if (w === 'knife') { box(0.06, 0.12, 0.55, metal, 0, 0, -0.3); box(0.09, 0.14, 0.2, dark, 0, 0, 0.05); }
    else if (w === 'pistol') { box(0.14, 0.16, 0.5, dark, 0, 0, -0.2); box(0.12, 0.26, 0.12, dark, 0, -0.16, 0); }
    else if (w === 'shotgun') { box(0.16, 0.16, 1.0, flat('#7a4a28'), 0, 0, -0.35); box(0.1, 0.1, 0.9, metal, 0, 0.11, -0.5); }
    else if (w === 'rifle') { box(0.14, 0.2, 1.05, dark, 0, 0, -0.4); box(0.1, 0.3, 0.14, flat('#ff8f3f'), 0, -0.2, -0.3); box(0.06, 0.06, 0.4, metal, 0, 0.02, -1.0); }
    else { box(0.12, 0.16, 1.4, flat('#4a5a3a'), 0, 0, -0.55); box(0.1, 0.1, 0.35, metal, 0, 0.16, -0.3); box(0.05, 0.05, 0.4, metal, 0, 0.02, -1.35); }
    this.gunLen = { knife: 0.6, pistol: 0.5, shotgun: 0.95, rifle: 1.2, sniper: 1.55 }[w];
  }
  select(w) {
    if (!this.owned.has(w) || w === this.weapon) return;
    this.weapon = w; this.reloading = 0; this.cool = Math.max(this.cool, 0.25); this.bloom = 0;
    this.setGun(); sfx.equip?.();
    this.g.ui.onCombat?.(this.hud());
  }
  cycleWeapon(dir) {
    const list = WEAPON_ORDER.filter((w) => this.owned.has(w));
    this.select(list[(list.indexOf(this.weapon) + dir + list.length) % list.length]);
  }
  reload() {
    const W = WEAPONS[this.weapon], a = this.ammo[this.weapon];
    if (!W.mag || this.reloading || a[0] >= W.mag || a[1] <= 0) return;
    this.reloading = W.reload; sfx.reload?.();
  }

  aim() {
    const g = this.g, p = g.p;
    if (this.mouse.on && this.g.t - this.mouse.at < 4) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(this.mouse.x, this.mouse.y), g.camera);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit)) {
        const dx = hit.x - p.x, dz = hit.z - p.z, d = Math.hypot(dx, dz);
        if (d > 0.2) return { dx: dx / d, dz: dz / d };
      }
    }
    // auto-aim: the nearest enemy you can see
    const range = WEAPONS[this.weapon].melee ? 4 : Math.min(WEAPONS[this.weapon].range, 14);
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bd && this.lineOfSight(p.x, p.z, e.x, e.z)) { bd = d; best = e; }
    }
    if (best) { const dx = best.x - p.x, dz = best.z - p.z, d = Math.hypot(dx, dz) || 1; return { dx: dx / d, dz: dz / d }; }
    return { dx: -Math.sin(p.face), dz: -Math.cos(p.face) };
  }

  fire() {
    const W = WEAPONS[this.weapon], p = this.g.p;
    if (this.cool > 0 || this.reloading > 0) return;
    const a = this.ammo[this.weapon];
    if (W.mag && a[0] <= 0) {
      if (a[1] > 0) this.reload(); else if (!this.latch) { sfx.dry?.(); this.g.msg('Out of ammo! Buy more in Shape Village (B)', 'bad'); }
      this.cool = 0.3;
      return;
    }
    const { dx, dz } = this.aim();
    this.aimDir = { dx, dz }; this.aimHold = 0.6;
    p.face = Math.atan2(-dx, -dz);
    this.cool = W.rate;
    if (W.melee) {
      sfx.slash?.();
      this.slashFx(dx, dz);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez);
        if (d < W.range + e.def.r && (ex * dx + ez * dz) / (d || 1) > 0.35) this.damage(e, W.dmg, dx * 6, dz * 6);
      }
      return;
    }
    a[0]--;
    sfx.shot?.(this.weapon);
    const moving = Math.hypot(p.vx, p.vz) > 1 ? 0.04 : 0;
    const spread = W.spread + this.bloom + moving + (p.grounded ? 0 : 0.05);
    this.bloom = Math.min(0.18, this.bloom + W.kick);
    const ox = p.x + dx * this.gunLen, oz = p.z + dz * this.gunLen;
    const pierce = W.pierce || this.g.shape === 'prism';
    for (let i = 0; i < (W.pellets || 1); i++) {
      const ang = (Math.random() - 0.5) * 2 * spread;
      const cx = dx * Math.cos(ang) - dz * Math.sin(ang), cz = dx * Math.sin(ang) + dz * Math.cos(ang);
      this.hitscan(ox, oz, cx, cz, W.range, W.dmg, pierce, this.weapon === 'sniper' ? '#fff3a0' : '#ffe9a8');
    }
    this.flashFx(ox, oz);
    this.g.shake = Math.max(this.g.shake, this.weapon === 'shotgun' || this.weapon === 'sniper' ? 0.18 : 0.06);
    if (a[0] === 0 && a[1] > 0) setTimeout(() => this.reload(), 150);
  }

  hitscan(ox, oz, dx, dz, range, dmg, pierce, color) {
    const wall = this.wallDist(ox, oz, dx, dz, range);
    const hits = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ex = e.x - ox, ez = e.z - oz, t = ex * dx + ez * dz;
      if (t < 0 || t > wall) continue;
      if (Math.abs(ex * dz - ez * dx) < e.def.r) hits.push([t, e]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    let end = wall;
    for (const [t, e] of pierce ? hits : hits.slice(0, 1)) { this.damage(e, dmg, dx * 3, dz * 3); if (!pierce) end = t; }
    this.tracer(ox, oz, ox + dx * end, oz + dz * end, color);
    if (end === wall && wall < range) this.g.sparks(new THREE.Vector3(ox + dx * end, 0.8, oz + dz * end), ['#c9ced6', '#ffffff'], 4, { speed: 2, up: 2, life: 0.3 });
  }

  damage(e, dmg, kx = 0, kz = 0) {
    if (!e.alive) return;
    const crit = Math.random() < 0.12;
    const d = Math.round(dmg * (crit ? 1.6 : 1));
    e.hp -= d; e.flash = 0.12; e.kx += kx; e.kz += kz;
    this.setBar(e);
    e.aggro = true;
    this.g.ui.onTarget?.({ name: e.def.name, hp: Math.max(0, e.hp), max: e.max, color: e.def.color });
    const at = this.g.screenPos(new THREE.Vector3(e.x, e.type === 'brute' ? 1.8 : 1.2, e.z));
    if (e.hp <= 0) {
      e.alive = false; e.g.visible = false; e.respawn = RESPAWN;
      this.stats.kills[e.type] = (this.stats.kills[e.type] || 0) + 1;
      const pos = new THREE.Vector3(e.x, 0.8, e.z);
      this.g.sparks(pos, [e.def.color, '#ffffff', '#1b2030'], e.type === 'brute' ? 50 : 30, { speed: 5, up: 6, life: 0.9 });
      this.g.burst(pos, e.def.color);
      const reward = e.def.reward * D().money, n = Math.max(2, Math.round(reward / 20));
      for (let i = 0; i < n; i++) this.dropCoin(e.x, e.z, reward / n);
      if (Math.random() < 0.25) this.dropCoin(e.x, e.z, 0, true);
      sfx.kill?.();
      this.g.ui.onHit?.({ at, dmg: d, crit, kill: true, name: e.def.name });
      this.g.ui.onSave?.();
    } else {
      sfx.hit?.();
      this.g.ui.onHit?.({ at, dmg: d, crit, kill: false });
    }
  }

  setBar(e) {
    const f = Math.max(0.001, e.hp / e.max);
    e.fg.scale.x = f; e.fg.position.x = -0.58 * (1 - f);
    e.fg.material.color.set(f > 0.55 ? '#4ade80' : f > 0.25 ? '#ffd23f' : '#ff5a5f');
  }
  applyDifficulty() {
    for (const e of this.enemies) {
      const max = Math.round(e.def.hp * D().hp);
      e.hp = Math.max(1, Math.round((e.hp / e.max) * max)); e.max = max;
      this.setBar(e);
    }
  }

  // landing a ground pound: a shockwave around you
  groundPound() {
    const g = this.g, p = g.p;
    sfx.pound?.(); g.shake = 0.4; g.pop = -0.8;
    g.burst(g.feet(0.2), '#ffffff');
    g.sparks(g.feet(0.1), ['#ffffff', '#e8e2d0', '#ffd23f'], 30, { speed: 6, up: 2.5, life: 0.5, gravity: 6 });
    let n = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d < 3.4) { this.damage(e, 30, (dx / d) * 13, (dz / d) * 13); n++; }
    }
    if (n) { this.stats.poundHits += n; g.ui.onSave?.(); }
  }

  dropCoin(x, z, value, heart = false) {
    const m = heart
      ? new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshStandardMaterial({ color: '#ff4f6d', emissive: '#d6335a', emissiveIntensity: 0.6 }))
      : new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 14), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#e0a400', emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.3 }));
    if (!heart) m.rotation.x = Math.PI / 2;
    m.position.set(x, 0.8, z);
    this.group.add(m);
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 2;
    this.coins.push({ m, value, heart, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 3, age: 0 });
  }

  // ---------- skills ----------
  skill() {
    const g = this.g, p = g.p, shape = g.shape, S = SKILLS[shape];
    if ((this.cds[shape] || 0) > 0 || g.paused || g.mode !== 'play') { if (this.cds[shape] > 0) sfx.dry?.(); return; }
    const fx = -Math.sin(p.face), fz = -Math.cos(p.face);
    let ok = true;
    if (shape === 'cube') {
      sfx.shove?.(); g.shake = 0.2;
      g.burst(new THREE.Vector3(p.x + fx, 0.5, p.z + fz), '#ffffff');
      g.sparks(new THREE.Vector3(p.x + fx * 1.2, 0.4, p.z + fz * 1.2), ['#ffffff', '#ffd23f'], 20, { speed: 6, up: 2, life: 0.4 });
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez) || 1;
        if (d < 3.2 && ((ex * fx + ez * fz) / d > 0.2 || d < 1.6)) this.damage(e, 20, (ex / d) * 14, (ez / d) * 14);
      }
      // shove a crate right in front of you
      const r = idx(p.z + fz * 1.6), c = idx(p.x + fx * 1.6), cr = g.crateAt(r, c);
      if (cr) {
        const [dr, dc] = Math.abs(fx) > Math.abs(fz) ? [0, Math.sign(fx)] : [Math.sign(fz), 0];
        g.tryPush(cr, dr, dc);
      }
    } else if (shape === 'sphere') {
      let ix = (g.input.right ? 1 : 0) - (g.input.left ? 1 : 0) + g.stick.x, iz = (g.input.down ? 1 : 0) - (g.input.up ? 1 : 0) + g.stick.y;
      const l = Math.hypot(ix, iz);
      if (l < 0.2) { ix = fx; iz = fz; } else { ix /= l; iz /= l; }
      p.slide = 0.42; p.sdx = ix; p.sdz = iz; p.face = Math.atan2(-ix, -iz);
      this.slideId = (this.slideId || 0) + 1;
      sfx.slide?.();
    } else if (shape === 'prism') {
      sfx.burstShot?.();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        this.hitscan(p.x, p.z, Math.cos(a), Math.sin(a), 8, 26, true, '#ffb703');
      }
    } else if (shape === 'star') {
      this.spin = 0.55; this.spinId = (this.spinId || 0) + 1;
      sfx.spin?.();
    } else if (shape === 'hex') {
      this.shield = 3; sfx.shield?.();
    } else if (shape === 'gem') {
      ok = this.blink(fx, fz);
    }
    if (ok) { this.cds[shape] = S.cd; g.ui.onSkill?.(shape); }
  }

  blink(fx, fz) {
    const g = this.g, p = g.p;
    const free = (x, z) => g.cellsUnder(x, z).every(([r, c]) => !g.blocker(r, c)) && !g.isVoid(idx(z), idx(x));
    for (let d = 6; d >= 1.5; d -= 0.5) {
      const tx = p.x + fx * d, tz = p.z + fz * d;
      if (!free(tx, tz)) continue;
      let clear = true, gap = false;
      for (let s = 0.5; s < d; s += 0.5) {
        const r = idx(p.z + fz * s), c = idx(p.x + fx * s), ch = g.stage.at(r, c);
        if (SOLID.has(ch) || GATE_CH.has(ch) || g.crateAt(r, c)) { clear = false; break; }
        if (g.isVoid(r, c)) gap = true;
      }
      if (!clear) continue;
      g.sparks(g.feet(0.8), ['#8ac926', '#ffffff', '#c7f464'], 20, { speed: 3, up: 3, life: 0.5 });
      p.x = tx; p.z = tz; p.vy = 0; p.y = 0; p.grounded = true;
      g.sparks(g.feet(0.8), ['#8ac926', '#ffffff', '#c7f464'], 24, { speed: 3, up: 3, life: 0.5 });
      this.invuln = Math.max(this.invuln, 0.3);
      g.pop = 1;
      sfx.blink?.();
      if (gap) { this.stats.blinkGaps++; g.ui.onSave?.(); }
      return true;
    }
    g.msg('Nowhere to blink that way', 'bad');
    return false;
  }

  // ---------- getting hurt ----------
  hurt(dmg, fromX, fromZ, what = 'hit') {
    const g = this.g, p = g.p;
    if (this.invuln > 0 || p.slide > 0) return false;
    if (this.shield > 0) {
      this.stats.blocks++;
      sfx.block?.();
      g.burst(new THREE.Vector3(p.x, 0.9, p.z), '#7fb8ff');
      g.ui.onSave?.();
      return false;
    }
    const d = Math.max(1, Math.round(dmg * D().dmg * (this.armor ? 0.6 : 1)));
    this.hp -= d; this.invuln = 0.6; this.lastHurt = this.t;
    const kx = p.x - fromX, kz = p.z - fromZ, kl = Math.hypot(kx, kz) || 1;
    p.vx = (kx / kl) * 9; p.vz = (kz / kl) * 9; p.stun = 0.15;
    g.shake = 0.3; g.pop = -0.4;
    sfx.hurt?.();
    g.ui.onHurt?.({ dmg: d, what });
    if (this.hp <= 0) {
      this.hp = MAX_HP;
      this.money = Math.max(0, this.money - Math.min(100, Math.floor(this.money * 0.1)));
      for (const e of this.enemies) { e.aggro = false; e.x = e.hx; e.z = e.hz; }
      this.orbs.forEach((o) => this.group.remove(o.m)); this.orbs = [];
      g.respawn('Knocked out! Back to your flag');
      this.invuln = 1.5;
    }
    g.ui.onCombat?.(this.hud());
    return true;
  }

  // ---------- per-frame ----------
  update(dt) {
    const g = this.g, p = g.p;
    this.t += dt;
    this.cool -= dt; for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt); this.invuln -= dt;
    this.shield = Math.max(0, this.shield - dt); this.spin = Math.max(0, this.spin - dt);
    this.bloom = Math.max(0, this.bloom - dt * 0.35);
    if (this.t - this.lastHurt > 5 && this.hp < MAX_HP) this.hp = Math.min(MAX_HP, this.hp + dt * D().regen);
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        this.reloading = 0;
        const W = WEAPONS[this.weapon], a = this.ammo[this.weapon], n = Math.min(W.mag - a[0], a[1]);
        a[0] += n; a[1] -= n; sfx.reloaded?.();
      }
    }
    // trigger
    const want = !g.paused && (this.mouse.down || g.input.fire);
    if (want) this.fire();
    this.latch = want;
    this.aimHold -= dt;

    // chests
    for (const ch of this.chestObjs) {
      if (ch.open) continue;
      const c = g.center(ch.cell);
      if (Math.hypot(c.x - p.x, c.z - p.z) < 1.4) {
        this.chests.add(key(ch.cell.r, ch.cell.c));
        this.openChestMesh(ch, false);
        this.money += 500; this.stats.chests++;
        sfx.chest?.(); g.celebrate(70);
        g.ui.onMoney?.({ amount: 500, at: g.screenPos(new THREE.Vector3(c.x, 1.2, c.z)) });
        g.msg('Treasure! +$500', 'good');
        g.ui.onSave?.();
      }
    }

    // enemies
    for (const e of this.enemies) {
      if (!e.alive) {
        e.respawn -= dt;
        if (e.respawn <= 0 && Math.hypot(e.hx - p.x, e.hz - p.z) > 16) {
          e.alive = true; e.max = Math.round(e.def.hp * D().hp); e.hp = e.max; e.x = e.hx; e.z = e.hz; e.aggro = false;
          this.setBar(e); e.g.visible = true;
        }
        continue;
      }
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      const aggro = e.def.aggro * D().aggro, speed = e.def.speed * D().speed;
      if ((e.losT -= dt) <= 0) { e.losT = 0.3; e.los = d < aggro + 2 && this.lineOfSight(e.x, e.z, p.x, p.z); }
      if (d < aggro && e.los) e.aggro = true;
      if (Math.hypot(e.x - e.hx, e.z - e.hz) > 14 || d > 18) e.aggro = false;
      let vx = 0, vz = 0;
      if (speed) {
        if (e.aggro && d > 0.3) { vx = (dx / d) * speed; vz = (dz / d) * speed; }
        else if (!e.aggro) {
          const hx = e.hx - e.x, hz = e.hz - e.z, hd = Math.hypot(hx, hz);
          if (hd > 0.3) { vx = (hx / hd) * speed * 0.6; vz = (hz / hd) * speed * 0.6; }
        }
      }
      vx += e.kx; vz += e.kz;
      e.kx *= Math.exp(-dt * 6); e.kz *= Math.exp(-dt * 6);
      this.moveEnemy(e, vx * dt, vz * dt);
      // stomp: land on top of an enemy
      const top = e.type === 'blob' ? 0.9 : 1.6, reach = e.def.r + 0.5;
      if (p.vy < -1 && p.y > top * 0.4 && p.y < top + 1.3 && d < e.def.r + 0.6) {
        this.damage(e, p.pound ? 60 : 35, 0, 0);
        p.vy = 9.5; p.dj = false; p.pound = false; p.long = false; this.invuln = Math.max(this.invuln, 0.25);
        g.pop = 0.8; sfx.stomp?.(); this.stats.stomps++;
        g.sparks(new THREE.Vector3(e.x, top, e.z), ['#ffffff', e.def.color], 14, { speed: 3, up: 3, life: 0.4 });
        g.ui.onSave?.();
        continue;
      }
      if (p.crush > 0 && d < reach + 0.3 && e.crushHit !== this.crushId) {
        e.crushHit = this.crushId; this.stats.crushHits++;
        this.damage(e, 28, p.cdx * 12, p.cdz * 12);
        g.ui.onSave?.();
      }
      // touching you
      if (d < reach && p.y < 1.2 && !(p.crush > 0)) {
        if (p.slide > 0 && e.slideHit !== this.slideId) { e.slideHit = this.slideId; this.damage(e, 30, (dx / d) * -10, (dz / d) * -10); }
        else if (e.def.speed && this.hurt(e.def.dmg, e.x, e.z, e.def.name)) { e.kx -= (dx / (d || 1)) * 6; e.kz -= (dz / (d || 1)) * 6; }
      }
      if (this.spin > 0 && d < 2.6 && e.spinHit !== this.spinId) { e.spinHit = this.spinId; this.damage(e, 40, (dx / d) * -12, (dz / d) * -12); }
      // spikers shoot
      if (e.type === 'spiker' && e.aggro && e.los && d < e.def.aggro) {
        e.fireT -= dt;
        if (e.fireT <= 0) { e.fireT = e.def.fire * D().fire; this.shootOrb(e, dx / d, dz / d); }
      }
      if (d > 0.1 && (e.aggro || e.type === 'spiker')) e.face = Math.atan2(dx, dz);
    }

    // enemy shots
    this.orbs = this.orbs.filter((o) => {
      o.life -= dt;
      o.m.position.x += o.vx * dt; o.m.position.z += o.vz * dt;
      const x = o.m.position.x, z = o.m.position.z;
      let dead = o.life <= 0 || this.bulletStops(idx(z), idx(x));
      if (!dead && this.spin > 0 && Math.hypot(x - p.x, z - p.z) < 2.6) { dead = true; this.stats.blocks++; }
      if (!dead && Math.hypot(x - p.x, z - p.z) < 0.7 && p.y < 1.5) { dead = true; this.hurt(o.dmg, x - o.vx, z - o.vz, 'Spiker'); }
      if (dead) { this.group.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); g.sparks(o.m.position, ['#c77dff', '#ffffff'], 6, { speed: 2, up: 2, life: 0.3 }); }
      return !dead;
    });

    // coins and hearts
    this.coins = this.coins.filter((c) => {
      c.age += dt;
      const m = c.m;
      const dx = p.x - m.position.x, dz = p.z - m.position.z, d = Math.hypot(dx, dz);
      if (c.age > 0.5 && d < 4.5) {
        const s = 14 * dt;
        m.position.x += (dx / d) * s * Math.max(1, 4 - d); m.position.z += (dz / d) * s * Math.max(1, 4 - d);
        m.position.y += (0.8 - m.position.y) * Math.min(1, dt * 8);
      } else {
        c.vy -= 20 * dt;
        m.position.x += c.vx * dt; m.position.z += c.vz * dt; m.position.y += c.vy * dt;
        if (m.position.y < 0.3) { m.position.y = 0.3; c.vy = Math.abs(c.vy) * 0.4; c.vx *= 0.6; c.vz *= 0.6; }
      }
      m.rotation.z += dt * 6; m.rotation.y += dt * 4;
      if (c.age > 0.4 && d < 0.8) {
        this.group.remove(m); m.geometry.dispose(); m.material.dispose();
        if (c.heart) { this.hp = Math.min(MAX_HP, this.hp + 25); sfx.heal?.(); g.ui.onMoney?.({ heal: 25, at: g.screenPos(m.position) }); }
        else { const v = Math.round(c.value); this.money += v; sfx.coin?.(); g.ui.onMoney?.({ amount: v, at: g.screenPos(m.position) }); }
        return false;
      }
      if (c.age > 30) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); return false; }
      return true;
    });
  }

  moveEnemy(e, mx, mz) {
    const r = e.def.r * 0.8;
    const ok = (x, z) => {
      for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (!this.enemyCanEnter(idx(z + oz), idx(x + ox))) return false;
      return true;
    };
    if (ok(e.x + mx, e.z)) e.x += mx; else e.kx = 0;
    if (ok(e.x, e.z + mz)) e.z += mz; else e.kz = 0;
  }

  shootOrb(e, dx, dz) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: '#c77dff' }));
    m.position.set(e.x + dx * 0.8, 1.05, e.z + dz * 0.8);
    this.group.add(m);
    this.orbs.push({ m, vx: dx * 7.5, vz: dz * 7.5, life: 3, dmg: e.def.dmg });
    sfx.enemyShot?.();
  }

  // ---------- visuals ----------
  tracer(x1, z1, x2, z2, color) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x1, 0.85, z1), new THREE.Vector3(x2, 0.85, z2)]);
    const m = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    this.group.add(m);
    this.fx.push({ m, life: 0.08, max: 0.08 });
  }
  flashFx(x, z) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true }));
    m.position.set(x, 0.85, z);
    this.group.add(m);
    this.fx.push({ m, life: 0.06, max: 0.06, grow: 6 });
  }
  slashFx(dx, dz) {
    const p = this.g.p;
    const m = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 6, 20, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true }));
    m.position.set(p.x, 0.8, p.z);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.atan2(-dz, dx) - Math.PI * 0.4;
    this.group.add(m);
    this.fx.push({ m, life: 0.15, max: 0.15 });
  }

  animate(dt, now) {
    const g = this.g, p = g.p;
    // gun follows the piece; point it at the aim while shooting
    this.gun.position.set(0.55, -0.05, 0);
    this.gun.rotation.y = g.pieceGroup.rotation.y;
    this.gun.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), g.pieceGroup.rotation.y);
    this.gun.visible = g.mode === 'play';
    if (this.reloading > 0) this.gun.rotation.x = Math.sin((this.reloading / WEAPONS[this.weapon].reload) * Math.PI) * 0.8;
    else this.gun.rotation.x *= 0.8;
    this.shieldMesh.visible = this.shield > 0;
    if (this.shield > 0) { this.shieldMesh.rotation.y += dt * 2; this.shieldMesh.material.opacity = 0.2 + Math.sin(now * 12) * 0.06 + (this.shield < 0.8 ? Math.sin(now * 40) * 0.1 : 0); }
    if (this.spin > 0) g.pieceGroup.rotation.y += dt * 30;
    if (p.slide > 0) g.pieceGroup.rotation.x -= dt * 25; else g.pieceGroup.rotation.x *= 0.7;
    if (this.invuln > 0 && this.hp < MAX_HP) g.pieceGroup.visible = Math.floor(now * 20) % 2 === 0; else g.pieceGroup.visible = true;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.g.position.set(e.x, 0, e.z);
      e.hop += dt * (e.aggro ? 9 : 4);
      if (e.type === 'blob') { const s = Math.abs(Math.sin(e.hop)); e.body.position.y = s * 0.35; e.body.scale.set(1 + (1 - s) * 0.15, 0.85 + s * 0.25, 1 + (1 - s) * 0.15); }
      else if (e.type === 'brute') { e.body.position.y = Math.abs(Math.sin(e.hop * 0.7)) * 0.12; }
      else e.body.position.y = Math.sin(now * 2) * 0.05;
      if (e.face != null) {
        let dr = e.face - e.body.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        e.body.rotation.y += dr * Math.min(1, dt * 8);
      }
      e.flash = Math.max(0, e.flash - dt);
      for (const m of e.mats) m.emissive.set(e.flash > 0 ? '#ffffff' : '#000000');
      const near = Math.hypot(e.x - p.x, e.z - p.z) < 20;
      e.bar.visible = near; e.label.visible = near;
      e.bar.quaternion.copy(g.camera.quaternion);
    }
    for (const ch of this.chestObjs) {
      if (ch.open > 0 && ch.open < 1) { ch.open = Math.min(1, ch.open + dt * 3); ch.lidPivot.rotation.x = -1.9 * ch.open; }
      else if (!ch.open) ch.grp.rotation.y = Math.sin(now * 2 + ch.cell.c) * 0.08;
    }
    this.fx = this.fx.filter((f) => {
      f.life -= dt;
      f.m.material.opacity = Math.max(0, f.life / f.max);
      if (f.grow) f.m.scale.addScalar(dt * f.grow);
      if (f.life <= 0) { this.group.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; }
      return true;
    });
  }

  hud() {
    const W = WEAPONS[this.weapon], a = this.ammo[this.weapon];
    return { hp: Math.ceil(this.hp), max: MAX_HP, money: this.money, armor: this.armor, weapon: this.weapon, name: W.name,
      mag: a ? a[0] : null, reserve: a ? a[1] : null, reloading: this.reloading > 0,
      skill: SKILLS[this.g.shape].name, cd: this.cds[this.g.shape] || 0, cdMax: SKILLS[this.g.shape].cd, shield: this.shield, owned: [...this.owned] };
  }

  // ---------- shop ----------
  buy(id) {
    const item = SHOP.find((s) => s.id === id);
    if (!item) return 'Unknown item';
    const W = WEAPONS[id], price = W ? W.price : item.price;
    if (W && this.owned.has(id)) { this.select(id); return 'Equipped'; }
    if (id === 'armor' && this.armor) return 'You already have plating';
    if (id === 'medkit' && this.hp >= MAX_HP) return 'You are already at full health';
    if (this.money < price) return 'Not enough money';
    this.money -= price; this.stats.buys++;
    if (W) { this.owned.add(id); this.ammo[id] = [W.mag, W.reserve]; this.select(id); }
    else if (id === 'ammo') { for (const w of this.owned) if (WEAPONS[w].mag) this.ammo[w] = [WEAPONS[w].mag, WEAPONS[w].reserve]; }
    else if (id === 'medkit') this.hp = MAX_HP;
    else if (id === 'armor') this.armor = true;
    sfx.buy?.();
    this.g.ui.onSave?.();
    return null;
  }
}
