// Combat for Shapetown: shape powers, shape skills, shape enemies, coins and chests.
// Every attack and effect is drawn as a shape (see fxshapes.js).
// One Combat lives inside the Game while you are in the open world.
import * as THREE from 'three';
import { CELL, SOLID, rng } from './stages.js';
import { sfx } from './audio.js';
import { solidGeo, ringGeo, randomShape } from './fxshapes.js';
import { ITEMS, SKILL_LEVELS, upgradeCost, NATURES, TREES, PERKS, OUTFITS, CARS, HOMES, sellPrice } from './items.js';

const idx = (v) => Math.floor(v / CELL + 0.5);
const key = (r, c) => r + ',' + c;
const GATE_CH = new Set(['c', 'o', 'p', 's', 'h', 'g', 'D', 'H', 'Y', '=']);

// Powers: what you attack with. Ids stay the same as old saves (knife, pistol, ...).
// mag = energy per charge, reserve = spare energy, reload = seconds to recharge.
export const WEAPONS = {
  knife:   { name: 'Prism Edge', shape: 'prism', color: '#ffffff', desc: 'Close-range sweep of sharp prisms', price: 0, dmg: 34, rate: 0.38, melee: true, range: 2.1 },
  pistol:  { name: 'Cube Shot', shape: 'cube', color: '#4cc9f0', desc: 'Quick cube bolts', speed: 60, price: 0, dmg: 24, rate: 0.2, mag: 12, reserve: 60, reload: 1.1, spread: 0.025, kick: 0.04, range: 18 },
  shotgun: { name: 'Prism Burst', shape: 'prism', color: '#ffb703', desc: 'A close spray of prisms', speed: 45, price: 450, dmg: 13, pellets: 7, rate: 0.75, mag: 6, reserve: 30, reload: 2.0, spread: 0.17, kick: 0, range: 10 },
  rifle:   { name: 'Star Stream', shape: 'star', color: '#ff4fa3', desc: 'Hold to stream stars', speed: 65, price: 750, dmg: 19, rate: 0.1, mag: 30, reserve: 90, reload: 2.2, spread: 0.02, kick: 0.022, range: 22, auto: true },
  sniper:  { name: 'Gem Lance', shape: 'gem', color: '#7bdff2', desc: 'A long gem that pierces everything', speed: 110, price: 1100, dmg: 110, rate: 1.2, mag: 5, reserve: 20, reload: 2.6, spread: 0, kick: 0, range: 34, pierce: true },
};
export const WEAPON_ORDER = ['knife', 'pistol', 'shotgun', 'rifle', 'sniper'];

export const SKILLS = {
  cube:   { name: 'Shove', cd: 2, desc: 'Only the Cube can shove crates. {skill}: shockwave that knocks enemies back.' },
  sphere: { name: 'Slide', cd: 1.1, desc: '{skill}: roll at top speed. Only a sliding Ball fits under low bars.' },
  prism:  { name: 'Spike burst', cd: 3, desc: '{skill}: fire spikes in every direction. Passive: your power bolts pierce.' },
  star:   { name: 'Star spin', cd: 2.2, desc: 'Only the Star opens star doors. {skill}: spin and slash all around you.' },
  hex:    { name: 'Shield', cd: 6, desc: '{skill}: a penta shield that blocks every hit for 3 seconds.' },
  gem:    { name: 'Blink', cd: 2.5, desc: '{skill}: teleport up to 4 cells ahead, even across pits and sinkholes.' },
};

export const ENEMIES = {
  blob:   { name: 'Bouncer', shape: 'sphere', shot: 'sphere', hp: 40, speed: 3.3, dmg: 12, reward: 40, r: 0.6, color: '#8ac926', aggro: 9 },
  spiker: { name: 'Spiky Star', shape: 'star', shot: 'star', hp: 60, speed: 0, dmg: 14, reward: 80, r: 0.65, color: '#9d4edd', aggro: 11, fire: 1.7 },
  brute:  { name: 'Block Brute', shape: 'cube', shot: 'cube', hp: 260, speed: 2.5, dmg: 30, reward: 220, r: 0.9, color: '#e63946', aggro: 10, charge: true },
  titan:  { name: 'Titan', shape: 'gem', shot: 'gem', hp: 3000, speed: 2.8, dmg: 34, reward: 2500, r: 2.0, color: '#ffb703', aggro: 40, boss: true },
};
const SPAWNS = {
  'Whisper Woods': { blob: 9, spiker: 3, brute: 1 }, 'Misty Mountains': { blob: 6, spiker: 4, brute: 2 },
  'Ember Fields': { blob: 6, spiker: 4, brute: 3 },
};
export const MAX_HP = 100;

// Difficulty changes enemies (health, damage, how far they notice you, fire rate, speed),
// your health regeneration and how much money they drop.
export const DIFFICULTY = {
  easy:   { label: 'Easy', desc: 'Weaker enemies, faster healing, more loot', hp: 0.7, dmg: 0.5, aggro: 0.8, fire: 1.4, speed: 0.9, regen: 12, money: 1.3 },
  normal: { label: 'Normal', desc: 'The intended challenge', hp: 1, dmg: 1, aggro: 1, fire: 1, speed: 1, regen: 6, money: 1 },
  hard:   { label: 'Hard', desc: 'Tough, fast enemies that hit hard; slow healing', hp: 1.5, dmg: 1.6, aggro: 1.3, fire: 0.7, speed: 1.15, regen: 2.5, money: 0.85 },
};
// There is no difficulty setting: every area and every map has its own (REGION_DIFF, and diff on each map).
let diffName = 'normal';
export const getDifficulty = () => diffName;
const D = () => DIFFICULTY[diffName];
export function setDifficulty(name) { if (DIFFICULTY[name]) diffName = name; }
export const REGION_DIFF = {
  'Square Town': 'easy', 'Circle Town': 'easy', 'Triangle Town': 'easy', 'Star Town': 'easy', 'Penta Town': 'easy', 'Gem Town': 'easy',
  'The Meadows': 'easy', 'Shape Race': 'easy', 'DIY Workshop': 'easy', 'Shape Mart': 'easy',
  'Whisper Woods': 'normal', 'Misty Mountains': 'normal', 'Ember Fields': 'hard', "Titan's Ring": 'hard',
};

// moves everyone has in Shapetown (shown in tooltips and settings)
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

// the power held in your hand: a glowing shape with a ring around it (also drawn for other players)
export function buildGun(gun, w) {
  gun.clear();
  const W = WEAPONS[w] || WEAPONS.pistol;
  const core = new THREE.Mesh(solidGeo(W.shape), new THREE.MeshStandardMaterial({ color: W.color, emissive: W.color, emissiveIntensity: 0.7, roughness: 0.3 }));
  core.scale.setScalar(w === 'knife' ? 0.3 : 0.34); core.position.set(0, 0.05, -0.28); core.name = 'core';
  const halo = new THREE.Mesh(ringGeo(W.shape), new THREE.MeshBasicMaterial({ color: W.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  halo.scale.setScalar(0.3); halo.position.copy(core.position); halo.name = 'halo';
  gun.add(core, halo);
  return gun;
}

export class Combat {
  constructor(game) {
    this.g = game;
    this.money = 400; this.hp = MAX_HP; this.maxHp = MAX_HP;
    this.bag = { potion: 2, bomb: 2 }; this.gear = new Set(); this.equip = { head: null, body: null, hand: null, feet: null, belt: null };
    // your own look, car and home (bought at the Shape Mart, the Car Show and the Property office)
    this.outfits = new Set(); this.wear = { hat: null, face: null, neck: null, back: null }; this.cars = new Set(); this.car = null; this.home = null;
    this.buffs = {}; this.skillLv = { cube: 1, sphere: 1, prism: 1, star: 1, hex: 1, gem: 1 }; this.tomes = 0; this.perks = new Set();
    this.fires = []; this.shots = []; this.rings = []; this.bombs = []; this.later = []; this.zoom = 0;
    this.recalc();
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
    this.shieldMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 5, 1, true), // a pentagon wall
      new THREE.MeshBasicMaterial({ color: '#7fb8ff', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    this.shieldMesh.visible = false;
    game.playerGroup.add(this.shieldMesh);
    this.laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.55 }));
    this.laser.visible = false;
    this.group.add(this.laser);
  }

  // ---------- stats from equipment and potions ----------
  recalc() {
    const m = { hp: 0, def: 0, speed: 0, jump: 0, dmg: 0, cd: 0, regen: 0, money: 0 };
    let keep = 1;
    // the character's nature and the perks it unlocked, then equipment
    const shape = this.g.shape, own = [NATURES[shape], ...[...this.perks].filter((id) => id.startsWith(shape + '.')).map((id) => PERKS[id])];
    for (const it of [...own, ...Object.values(this.equip).map((id) => id && ITEMS[id])]) {
      if (!it) continue;
      for (const k of ['hp', 'speed', 'jump', 'dmg', 'cd', 'regen', 'money']) m[k] += it[k] || 0;
      if (it.def) keep *= 1 - it.def;
    }
    for (const [k, b] of Object.entries(this.buffs)) if (b.t > 0) { if (k === 'def') keep *= 1 - b.amount; else m[k] += b.amount; }
    // the season, day or night and the land around you (see traits.js)
    for (const [k, v] of Object.entries(this.env || {})) { if (k === 'def') keep *= 1 - v; else if (k in m) m[k] += v; }
    m.def = 1 - keep;
    m.cd = Math.min(0.6, m.cd);
    this.mod = m;
    this.maxHp = MAX_HP + m.hp;
    this.hp = Math.min(this.hp, this.maxHp);
  }
  get armor() { return Object.values(this.equip).some((id) => ITEMS[id]?.def); }
  // unlock a perk in the current character's tree (points are checked by the caller)
  unlockPerk(id) {
    const shape = this.g.shape, tree = TREES[shape], br = tree?.find((b) => b.nodes.some((n) => n.id === id));
    if (!br || this.perks.has(id)) return 'Not available';
    const i = br.nodes.findIndex((n) => n.id === id);
    if (i > 0 && !this.perks.has(br.nodes[i - 1].id)) return `Unlock ${br.nodes[i - 1].name} first`;
    this.perks.add(id);
    this.recalc(); sfx.levelup?.();
    this.g.ui.onSave?.();
    return null;
  }
  equipItem(id) {
    const it = ITEMS[id];
    if (!it || it.kind !== 'gear' || !this.gear.has(id)) return 'You do not have that';
    this.equip[it.slot] = this.equip[it.slot] === id ? null : id;
    this.recalc(); sfx.equip?.();
    this.g.ui.onSave?.();
    return null;
  }
  useItem(id) {
    const it = ITEMS[id], g = this.g;
    if (!it || !(this.bag[id] > 0)) return 'You have none left';
    if (it.heal) {
      if (this.hp >= this.maxHp) return 'You are already at full health';
      this.hp = Math.min(this.maxHp, this.hp + it.heal); sfx.heal?.();
      g.sparks(g.feet(1), ['#ff4f6d', '#ffffff'], 16, { speed: 2, up: 4, life: 0.6 });
    } else if (it.buff) {
      this.buffs[it.buff] = { amount: it.amount, t: it.time, max: it.time, name: it.name, color: it.color };
      this.recalc(); sfx.heal?.();
      g.sparks(g.feet(1), [it.color, '#ffffff'], 16, { speed: 2, up: 4, life: 0.6 });
    } else if (id === 'bomb') {
      if (!this.throwBomb()) return 'Cannot throw now';
    } else if (id === 'tome') { this.tomes++; sfx.levelup?.(); }
    this.bag[id]--;
    if (!this.bag[id]) delete this.bag[id];
    g.ui.onSave?.();
    return null;
  }
  quickPotion() {
    const id = ['potion', 'bigpotion'].find((k) => this.bag[k] > 0);
    if (!id) { this.g.msg('No health potions. Buy some at the shop', 'bad'); sfx.dry?.(); return; }
    const err = this.useItem(id);
    if (err) this.g.msg(err, 'bad');
  }
  upgradeSkill(shape, avail) {
    const lv = this.skillLv[shape];
    if (lv >= 3) return 'Already at max level';
    if (avail < upgradeCost(lv)) return `Needs ${upgradeCost(lv)} skill point${upgradeCost(lv) > 1 ? 's' : ''}`;
    this.skillLv[shape] = lv + 1;
    sfx.levelup?.(); this.g.celebrate(60);
    this.g.ui.onSave?.();
    return null;
  }

  dispose() {
    this.g.playerGroup.remove(this.gun, this.shieldMesh);
    this.shieldMesh.geometry.dispose(); this.shieldMesh.material.dispose();
  }

  // ---------- save ----------
  getSave() {
    return { money: this.money, hp: Math.round(this.hp), owned: [...this.owned], ammo: this.ammo,
      weapon: this.weapon, chests: [...this.chests], stats: this.stats, bag: this.bag, gear: [...this.gear], equip: this.equip,
      skillLv: this.skillLv, tomes: this.tomes, perks: [...this.perks],
      outfits: [...this.outfits], wear: this.wear, cars: [...this.cars], car: this.car, home: this.home };
  }
  restore(sv) {
    if (!sv) return;
    if (Number.isFinite(sv.money)) this.money = sv.money;
    if (sv.bag) this.bag = { ...sv.bag };
    for (const id of sv.gear || []) if (ITEMS[id]) this.gear.add(id);
    // each item goes back to its own slot (older saves had a 'charm' slot)
    if (sv.equip) for (const id of Object.values(sv.equip)) { const it = ITEMS[id]; if (it?.kind === 'gear' && this.gear.has(id) && !this.equip[it.slot]) this.equip[it.slot] = id; }
    if (sv.armor && !this.gear.has('plating')) { this.gear.add('plating'); this.equip.body = 'plating'; } // older saves
    for (const id of sv.perks || []) if (PERKS[id]) this.perks.add(id);
    for (const id of sv.outfits || []) if (OUTFITS[id]) this.outfits.add(id);
    for (const [k, id] of Object.entries(sv.wear || {})) if (this.outfits.has(id) && OUTFITS[id].slot === k) this.wear[k] = id;
    for (const id of sv.cars || []) if (CARS[id]) this.cars.add(id);
    if (this.cars.has(sv.car)) this.car = sv.car;
    if (sv.home && HOMES[sv.home.id]) this.home = { id: sv.home.id, key: sv.home.key || null };
    if (sv.skillLv) for (const k in this.skillLv) this.skillLv[k] = Math.min(3, Math.max(1, sv.skillLv[k] || 1));
    this.tomes = sv.tomes || 0;
    this.recalc();
    if (Number.isFinite(sv.hp) && sv.hp > 0) this.hp = Math.min(this.maxHp, sv.hp);
    for (const w of sv.owned || []) if (WEAPONS[w]) this.owned.add(w);
    for (const w in sv.ammo || {}) if (this.ammo[w] && Array.isArray(sv.ammo[w])) this.ammo[w] = sv.ammo[w].slice(0, 2);
    if (this.owned.has(sv.weapon)) this.weapon = sv.weapon;
    if (sv.stats) this.stats = { ...this.stats, ...sv.stats, kills: { ...(sv.stats.kills || {}) } };
    for (const k of sv.chests || []) this.chests.add(k);
    for (const ch of this.chestObjs) if (this.chests.has(key(ch.cell.r, ch.cell.c))) this.openChestMesh(ch, true);
    if (this.stats.titan && this.boss) { this.boss.alive = false; this.boss.g.visible = false; this.boss.respawn = Infinity; }
    this.setGun();
  }
  get kills() { return Object.values(this.stats.kills).reduce((a, b) => a + b, 0); }

  // ---------- enemies ----------
  enemyCanEnter(r, c, base = 0) {
    const st = this.g.stage, ch = st.at(r, c);
    if (this.g.solidAt(r, c) || GATE_CH.has(ch) || ch === 'w' || Math.abs(this.g.heightAt(r, c) - base) > 0.05 || this.g.isVoid(r, c) || this.g.crateAt(r, c)) return false;
    const kind = st.regionInfo?.(r, c)?.kind;
    return kind === 'wild' || kind === 'boss';
  }

  buildEnemies() {
    const st = this.g.stage, rand = rng(4242);
    const avoid = [st.start, ...st.shrines, ...st.npcs, ...st.gates, ...st.doors, ...st.holds, ...st.checks, ...st.starDoors, ...st.bars, ...st.chests, ...st.crates, ...st.plates, ...st.buttons];
    const taken = [];
    this.enemies = [];
    for (const reg of st.def.regions || []) {
      const plan = st.def.spawns?.[reg.name] || SPAWNS[reg.name];
      if (!plan) continue;
      const cells = [];
      for (let r = reg.r0; r <= reg.r1; r++) for (let c = reg.c0; c <= reg.c1; c++) {
        const ch = st.at(r, c);
        if (ch !== '.' && ch !== ',' && ch !== '*' && ch !== '^') continue;
        if (st.regionAt(r, c) !== reg.name) continue; // not inside a smaller area (Titan's Ring)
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
    this.boss = null;
    if (st.boss) { this.boss = this.makeEnemy('titan', st.boss); this.enemies.push(this.boss); }
  }

  makeEnemy(type, cell) {
    const def = ENEMIES[type], g = new THREE.Group(), body = new THREE.Group();
    const eyeW = new THREE.MeshBasicMaterial({ color: '#ffffff' }), eyeB = new THREE.MeshBasicMaterial({ color: '#1b2030' });
    const mat = flat(def.color), mats = [mat];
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
    // every enemy is a shape with a face
    const part = (shape, m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(solidGeo(shape), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); return o; };
    if (type === 'blob') {
      // Bouncer: a bouncy ball
      const smooth = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.4 });
      mats[0] = smooth;
      body.add(part('sphere', smooth, 1.1, 1.1, 1.1, 0, 0.55, 0));
      eyes(0.62, 0.56, 1, false);
    } else if (type === 'spiker') {
      // Spiky Star: a spinning star on a hex post that throws little stars
      g.add(part('hex', flat('#5a4a6a'), 0.7, 0.7, 0.7, 0, 0.3, 0).rotateX(-Math.PI / 2));
      const spinner = part('star', mat, 1.5, 1.5, 1.1, 0, 1.15, 0); spinner.name = 'spinner'; body.add(spinner);
      const tip = part('prism', flat('#e0d4ff'), 0.32, 0.32, 0.32, 0, 1.15, 0.5); tip.rotation.x = Math.PI / 2; body.add(tip);
      eyes(1.15, 0.43, 0.8, true);
    } else if (type === 'titan') {
      // Titan: a giant gem with a crown of stars and cube fists
      body.add(part('gem', mat, 4.6, 3.6, 4.4, 0, 2.05, 0));
      const gold = flat('#ffd23f');
      for (let i = 0; i < 5; i++) body.add(part('star', gold, 0.7, 0.7, 0.5, -1.0 + i * 0.5, 4.25 + (i % 2 ? 0 : 0.15), 0));
      for (const sx of [-1, 1]) body.add(part('cube', flat('#e0a400'), 0.9, 0.9, 0.9, sx * 2.1, 1.3, 0.4));
      eyes(2.3, 1.62, 2.6, true);
    } else {
      // Block Brute: a big rounded block with prism horns
      body.add(part('cube', mat, 1.6, 1.5, 1.4, 0, 0.75, 0));
      for (const sx of [-1, 1]) { const h = part('prism', flat('#fff3dc'), 0.38, 0.5, 0.3, sx * 0.55, 1.68, 0); h.rotation.z = -sx * 0.35; body.add(h); }
      eyes(1.0, 0.71, 1.4, true);
    }
    g.add(body);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // health bar (shown once hurt)
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.16), new THREE.MeshBasicMaterial({ color: '#1b2030', transparent: true, opacity: 0.7, depthTest: false }));
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.11), new THREE.MeshBasicMaterial({ color: '#ff5a5f', depthTest: false }));
    fg.position.z = 0.001; bg.renderOrder = 10; fg.renderOrder = 11;
    bar.add(bg, fg); bar.position.y = type === 'titan' ? 4.6 : type === 'brute' ? 2.4 : type === 'spiker' ? 2.0 : 1.4;
    if (type === 'titan') bar.scale.set(2.5, 1.6, 1);
    g.add(bar);
    const p = this.g.center(cell), base = this.g.heightAt(cell.r, cell.c);
    g.position.set(p.x, base, p.z);
    this.group.add(g);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(def.name, def.color), depthTest: false, transparent: true }));
    label.scale.set(2.2, 0.55, 1); label.position.y = bar.position.y + 0.4; label.renderOrder = 12;
    g.add(label);
    const max = Math.round(def.hp * D().hp);
    return { type, def, hp: max, max, label, alive: true, x: p.x, z: p.z, hx: p.x, hz: p.z, g, body, bar, fg, mats, spinner: body.getObjectByName('spinner'),
      kx: 0, kz: 0, flash: 0, fireT: 1 + Math.random(), respawn: 0, los: false, losT: 0, hop: Math.random() * 6, slideHit: -1, spinHit: -1,
      stun: 0, atkT: 3, state: null, stateT: 0, chargeT: 2 + Math.random() * 3, y: 0, base };
  }

  // can a bullet travel through this cell?
  bulletStops(r, c) {
    const st = this.g.stage, ch = st.at(r, c);
    if (ch === '~') return false;
    if (this.g.solidAt(r, c)) return true;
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
      const p = this.g.center(cell); grp.position.set(p.x, this.g.heightAt(cell.r, cell.c), p.z);
      this.group.add(grp);
      return { cell, grp, lidPivot, open: 0 };
    });
  }
  openChestMesh(ch, instant) { ch.open = instant ? 1 : 0.001; if (instant) ch.lidPivot.rotation.x = -1.9; }

  // ---------- weapons ----------
  setGun() {
    buildGun(this.gun, this.weapon);
    this.gunLen = { knife: 0.6, pistol: 0.5, shotgun: 0.95, rifle: 1.2, sniper: 1.55 }[this.weapon];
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
    // third person with a mouse: shoot where the camera looks, nudged onto an enemy close to that line
    if (g.third && this.mouse.on && g.t - this.mouse.at < 30) {
      const f = g.forward(), range = WEAPONS[this.weapon].melee ? 4 : WEAPONS[this.weapon].range;
      let best = null, bs = 0.22;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez);
        if (d > range || d < 0.1) continue;
        const off = Math.acos(Math.max(-1, Math.min(1, (ex * f.dx + ez * f.dz) / d)));
        const slack = bs + Math.atan(e.def.r / d);
        if (off < slack && this.lineOfSight(p.x, p.z, e.x, e.z)) { bs = off - Math.atan(e.def.r / d) + 0.0001; best = e; }
      }
      if (best) { const dx = best.x - p.x, dz = best.z - p.z, d = Math.hypot(dx, dz) || 1; return { dx: dx / d, dz: dz / d, target: best }; }
      return f;
    }
    if (!g.third && this.mouse.on && this.g.t - this.mouse.at < 4) {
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
      if (!this.latch) { sfx.dry?.(); this.g.msg('Out of energy: it charges back up by itself in a moment', 'bad'); }
      this.cool = 0.3;
      return;
    }
    const { dx, dz } = this.aim();
    this.aimDir = { dx, dz }; this.aimHold = 0.6;
    p.face = Math.atan2(-dx, -dz);
    this.cool = W.rate;
    if (W.melee) {
      sfx.slash?.();
      this.slashFx(dx, dz, W.color);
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
      this.hitscan(ox, oz, cx, cz, W.range, W.dmg, pierce, W.color, W.shape, W.speed);
    }
    this.flashFx(ox, oz, W.shape, W.color);
    this.g.shake = Math.max(this.g.shake, this.weapon === 'shotgun' || this.weapon === 'sniper' ? 0.18 : 0.06);
    this.lastShot = this.t;
  }

  // an instant line test; the shape bolt flies along it and the hits land when it arrives
  hitscan(ox, oz, dx, dz, range, dmg, pierce, color, shape = this.g.shape, speed = 50) {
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
    for (const [t, e] of pierce ? hits : hits.slice(0, 1)) {
      this.later.push({ t: t / speed, fn: () => this.damage(e, dmg, dx * 3, dz * 3) });
      if (!pierce) end = t;
    }
    this.bolt(ox, oz, ox + dx * end, oz + dz * end, color, shape, speed, end === wall && wall < range);
    return { x: ox + dx * Math.max(0, end - 0.3), z: oz + dz * Math.max(0, end - 0.3) };
  }

  damage(e, dmg, kx = 0, kz = 0, stun = 0) {
    if (!e.alive) return;
    const crit = Math.random() < 0.12;
    const d = Math.round(dmg * (1 + this.mod.dmg) * (crit ? 1.6 : 1));
    e.hp -= d; e.flash = 0.12;
    if (e.def.boss) { kx *= 0.05; kz *= 0.05; stun = Math.min(stun, 0.3); }
    e.kx += kx; e.kz += kz; e.stun = Math.max(e.stun, stun);
    this.setBar(e);
    e.aggro = true;
    this.g.ui.onTarget?.({ name: e.def.name, hp: Math.max(0, e.hp), max: e.max, color: e.def.color });
    const at = this.g.screenPos(new THREE.Vector3(e.x, e.def.boss ? 3.5 : e.type === 'brute' ? 1.8 : 1.2, e.z));
    if (e.def.boss) this.g.ui.onBoss?.({ name: e.def.name, hp: Math.max(0, e.hp), max: e.max, phase: this.phase(e) });
    if (e.hp <= 0) {
      e.alive = false; e.g.visible = false; e.respawn = e.minion || this.g.stage.def.noRespawn ? Infinity : RESPAWN;
      if (e.def.boss) this.bossDefeated(e);
      this.stats.kills[e.type] = (this.stats.kills[e.type] || 0) + 1;
      this.g.ui.onKill?.(e);
      const pos = new THREE.Vector3(e.x, 0.8, e.z);
      this.g.sparks(pos, [e.def.color, '#ffffff', '#1b2030'], e.type === 'brute' ? 50 : 30, { speed: 5, up: 6, life: 0.9 });
      this.g.burst(pos, e.def.color, e.def.shape);
      const reward = e.def.reward * D().money * (1 + this.mod.money) * (e.minion ? 0.3 : 1), n = Math.min(40, Math.max(2, Math.round(reward / 20)));
      // enemies drop shape shards (sell them at the Shape Mart), never money
      const shards = Math.min(12, Math.max(1, Math.round(reward / 15)));
      for (let i = 0; i < shards; i++) this.dropCoin(e.x, e.z, 1);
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
      : new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: '#b388ff', emissive: '#7b2ff7', emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.25 }));
    if (!heart) m.scale.y = 1.6;
    m.position.set(x, 0.8 + this.g.floorAt(x, z), z);
    this.group.add(m);
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 2;
    this.coins.push({ m, value, heart, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 3, age: 0 });
  }

  // ---------- skills ----------
  skill() {
    const g = this.g, p = g.p, shape = g.shape, S = SKILLS[shape];
    if ((this.cds[shape] || 0) > 0 || g.paused || g.mode !== 'play') { if (this.cds[shape] > 0) sfx.dry?.(); return; }
    const fx = -Math.sin(p.face), fz = -Math.cos(p.face);
    const lv = this.skillLv[shape];
    this.stats.skills = (this.stats.skills || 0) + 1;
    let ok = true;
    if (shape === 'cube') {
      sfx.shove?.(); g.shake = 0.2 + lv * 0.08;
      const R = [3.2, 3.6, 4.6][lv - 1], dmg = [12, 28, 45][lv - 1], stun = [0, 1.5, 2][lv - 1];
      g.burst(new THREE.Vector3(p.x + fx, 0.5, p.z + fz), '#ffffff', 'cube');
      if (lv === 3) this.ringFx(p.x, p.z, R, '#ffd23f');
      g.sparks(new THREE.Vector3(p.x + fx * 1.2, 0.4, p.z + fz * 1.2), ['#ffffff', '#ffd23f'], 20 + lv * 10, { speed: 6, up: 2, life: 0.4 });
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez) || 1;
        if (d < R + e.def.r * 0.5 && (lv === 3 || (ex * fx + ez * fz) / d > 0.2 || d < 1.6)) this.damage(e, dmg, (ex / d) * 14, (ez / d) * 14, stun);
      }
      // shove a crate right in front of you
      const r = idx(p.z + fz * 1.6), c = idx(p.x + fx * 1.6), cr = g.crateAt(r, c);
      if (cr) {
        const [dr, dc] = Math.abs(fx) > Math.abs(fz) ? [0, Math.sign(fx)] : [Math.sign(fz), 0];
        g.tryPush(cr, dr, dc);
      }
    } else if (shape === 'sphere') {
      let [ix, iz] = g.toWorld((g.input.right ? 1 : 0) - (g.input.left ? 1 : 0) + g.stick.x, (g.input.down ? 1 : 0) - (g.input.up ? 1 : 0) + g.stick.y);
      const l = Math.hypot(ix, iz);
      if (l < 0.2) { ix = fx; iz = fz; } else { ix /= l; iz /= l; }
      p.slide = 0.42 + (lv - 1) * 0.08; p.sdx = ix; p.sdz = iz; p.face = Math.atan2(-ix, -iz);
      this.slideId = (this.slideId || 0) + 1;
      sfx.slide?.();
    } else if (shape === 'prism') {
      sfx.burstShot?.();
      const n = [6, 10, 16][lv - 1], dmg = [18, 28, 34][lv - 1], range = [7, 8, 10][lv - 1];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const end = this.hitscan(p.x, p.z, Math.cos(a), Math.sin(a), range, dmg, true, '#ffb703', 'prism', 40);
        if (lv === 3) this.later.push({ t: range / 40, fn: () => this.explode(end.x, end.z, 1.5, 14, '#ffb703', true, 'prism') });
      }
    } else if (shape === 'star') {
      this.spin = [0.55, 0.8, 0.8][lv - 1]; this.spinId = (this.spinId || 0) + 1;
      sfx.spin?.();
      if (lv === 3) this.later.push({ t: 0.7, fn: () => {
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + this.t; this.shoot(p.x, p.z, Math.cos(a), Math.sin(a), 14, 30, '#ff4fa3', 'star'); }
        sfx.burstShot?.();
      } });
    } else if (shape === 'hex') {
      this.shield = [2, 3, 4][lv - 1]; sfx.shield?.();
      if (lv === 3) { this.hp = Math.min(this.maxHp, this.hp + 25); this.shieldBurst = true; g.sparks(g.feet(1), ['#ff4f6d', '#ffffff'], 12, { speed: 2, up: 4, life: 0.5 }); }
    } else if (shape === 'gem') {
      const ox = p.x, oz = p.z;
      ok = this.blink(fx, fz, [8, 10, 12][lv - 1]);
      if (ok && lv >= 2) this.explode(p.x, p.z, 2.2, 30, '#8ac926', true);
      if (ok && lv === 3) this.later.push({ t: 0.6, fn: () => this.explode(ox, oz, 2.6, 45, '#c7f464') });
    }
    if (ok) { this.cds[shape] = S.cd * (1 - this.mod.cd); g.ui.onSkill?.(shape); }
  }

  blink(fx, fz, maxD = 6) {
    const g = this.g, p = g.p;
    const free = (x, z) => g.cellsUnder(x, z).every(([r, c]) => !g.blocker(r, c)) && !g.isVoid(idx(z), idx(x));
    for (let d = maxD; d >= 1.5; d -= 0.5) {
      const tx = p.x + fx * d, tz = p.z + fz * d;
      if (!free(tx, tz)) continue;
      let clear = true, gap = false;
      for (let s = 0.5; s < d; s += 0.5) {
        const r = idx(p.z + fz * s), c = idx(p.x + fx * s), ch = g.stage.at(r, c);
        if (g.solidAt(r, c) || GATE_CH.has(ch) || g.crateAt(r, c)) { clear = false; break; }
        if (g.isVoid(r, c)) gap = true;
      }
      if (!clear) continue;
      g.sparks(g.feet(0.8), ['#8ac926', '#ffffff', '#c7f464'], 20, { speed: 3, up: 3, life: 0.5 });
      p.x = tx; p.z = tz; p.vy = 0; p.y = g.floorAt(tx, tz); p.grounded = true;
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
      if (this.skillLv.hex >= 2 && fromX != null) this.reflectFrom = [fromX, fromZ];
      sfx.block?.();
      g.burst(new THREE.Vector3(p.x, 0.9, p.z), '#7fb8ff', 'hex');
      g.ui.onSave?.();
      return false;
    }
    const d = Math.max(1, Math.round(dmg * D().dmg * (1 - this.mod.def)));
    this.hp -= d; this.invuln = 0.6; this.lastHurt = this.t;
    const kx = p.x - fromX, kz = p.z - fromZ, kl = Math.hypot(kx, kz) || 1;
    p.vx = (kx / kl) * 9; p.vz = (kz / kl) * 9; p.stun = 0.15;
    g.shake = 0.3; g.pop = -0.4;
    sfx.hurt?.();
    g.ui.onHurt?.({ dmg: d, what });
    if (this.hp <= 0) {
      this.hp = this.maxHp;
      if (this.boss?.alive && this.boss.aggro) this.resetBoss();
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
    if (this.t - this.lastHurt > 5 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * D().regen);
    if (this.mod.regen && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * this.mod.regen);
    let buffChange = false;
    for (const k in this.buffs) { const b = this.buffs[k]; b.t -= dt; if (b.t <= 0) { delete this.buffs[k]; buffChange = true; } }
    if (buffChange) { this.recalc(); g.msg('A potion wore off', 'info'); }
    const wasShield = this.shield > 0;
    // no reloading: spare energy flows straight into the power, and it all charges back up while you aren't firing
    for (const [id, a] of Object.entries(this.ammo)) {
      const W = WEAPONS[id];
      if (!W?.mag) continue;
      if (a[0] < W.mag && a[1] > 0) { const n = Math.min(W.mag - a[0], a[1]); a[0] += n; a[1] -= n; }
      if (this.t - (this.lastShot ?? -9) > 1.5 && a[0] + a[1] < W.mag + W.reserve) {
        this.charge = (this.charge || 0) + dt * (W.mag + W.reserve) / 12; // empty to full in about 12 s
        while (this.charge >= 1 && a[0] + a[1] < W.mag + W.reserve) { this.charge -= 1; if (a[0] < W.mag) a[0]++; else a[1]++; }
      }
    }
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
      if (Math.hypot(c.x - p.x, c.z - p.z) < 1.4 && Math.abs(p.y - ch.grp.position.y) < 1.2) {
        this.chests.add(key(ch.cell.r, ch.cell.c));
        this.openChestMesh(ch, false);
        const val = g.stage.def.chestValue || 500;
        this.money += val; this.stats.chests++;
        sfx.chest?.(); g.celebrate(70);
        g.ui.onMoney?.({ amount: val, at: g.screenPos(new THREE.Vector3(c.x, 1.2 + ch.grp.position.y, c.z)) });
        g.msg(`Treasure! +$${val}`, 'good');
        g.ui.onSave?.();
      }
    }

    // delayed skill effects
    if (this.later.length) {
      const due = [];
      this.later = this.later.filter((l) => ((l.t -= dt) <= 0 ? (due.push(l), false) : true));
      for (const l of due) l.fn();
    }
    // level 3 slide: leave a burning trail
    if (p.slide > 0 && this.skillLv.sphere >= 3 && g.shape === 'sphere' && (this.fireDrop = (this.fireDrop || 0) - dt) <= 0) {
      this.fireDrop = 0.06;
      // flames are little prisms pointing up
      const m = new THREE.Mesh(solidGeo('prism'), new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? '#ff8f3f' : '#ffd23f', transparent: true, opacity: 0.85 }));
      m.position.set(p.x, 0.45, p.z); m.rotation.y = Math.random() * Math.PI; this.group.add(m);
      this.fires.push({ m, x: p.x, z: p.z, t: 2.5, tick: 0 });
    }
    this.fires = this.fires.filter((f) => {
      f.t -= dt; f.tick -= dt;
      f.m.scale.setScalar(0.6 * (0.7 + Math.sin(this.t * 20 + f.x) * 0.15 + Math.min(1, f.t) * 0.3));
      f.m.material.opacity = Math.min(0.85, f.t);
      if (f.tick <= 0) {
        f.tick = 0.4;
        for (const e of this.enemies) if (e.alive && Math.hypot(e.x - f.x, e.z - f.z) < 1.2 + e.def.r * 0.5) this.damage(e, 8, 0, 0);
      }
      if (f.t <= 0) { this.group.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; }
      return true;
    });
    // your thrown blades, reflected orbs
    this.shots = this.shots.filter((o) => {
      o.life -= dt;
      o.m.position.x += o.vx * dt; o.m.position.z += o.vz * dt; o.m.rotation.z += dt * 18;
      const x = o.m.position.x, z = o.m.position.z;
      let dead = o.life <= 0 || this.bulletStops(idx(z), idx(x));
      for (const e of this.enemies) {
        if (dead || !e.alive || o.hit.has(e)) continue;
        if (Math.hypot(e.x - x, e.z - z) < e.def.r + 0.35) { o.hit.add(e); this.damage(e, o.dmg, o.vx * 0.4, o.vz * 0.4); if (o.kind !== 'star') dead = true; }
      }
      if (dead) { this.group.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); g.sparks(o.m.position, [o.color, '#ffffff'], 6, { speed: 2, up: 2, life: 0.3 }); }
      return !dead;
    });
    // hex level 2+: reflect the shot that hit your shield
    if (this.reflectFrom) {
      const [fx, fz] = this.reflectFrom; this.reflectFrom = null;
      const dx = fx - p.x, dz = fz - p.z, d = Math.hypot(dx, dz) || 1;
      this.shoot(p.x, p.z, dx / d, dz / d, 12, 40, '#7fb8ff', 'orb');
    }
    // hex level 3: the shield bursts when it ends
    if (wasShield && this.shield <= 0 && this.shieldBurst) { this.shieldBurst = false; this.explode(p.x, p.z, 3, 40, '#7fb8ff'); }
    // Titan shockwaves: jump over them
    this.rings = this.rings.filter((rg) => {
      rg.r += dt * rg.speed; rg.t -= dt;
      rg.m.scale.set(rg.r, rg.r, 1); rg.m.material.opacity = Math.min(0.9, rg.t);
      const d = Math.hypot(p.x - rg.x, p.z - rg.z);
      if (!rg.hit && Math.abs(d - rg.r) < 0.7 && p.y < 0.7) { rg.hit = true; this.hurt(rg.dmg, rg.x, rg.z, 'Shockwave'); }
      if (rg.t <= 0 || rg.r > rg.max) { this.group.remove(rg.m); rg.m.geometry.dispose(); rg.m.material.dispose(); return false; }
      return true;
    });
    // bombs in the air
    this.bombs = this.bombs.filter((b) => {
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      b.m.position.set(b.x0 + (b.x1 - b.x0) * k, 0.4 + Math.sin(k * Math.PI) * 3, b.z0 + (b.z1 - b.z0) * k);
      b.m.rotation.x += dt * 8;
      if (k >= 1) { this.group.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); this.explode(b.x1, b.z1, 3.2, 70, '#ff8f3f'); this.g.smashAround(b.x1, b.z1, 2.6, { cracks: true }); return false; }
      return true;
    });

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
      const dx = p.x - e.x, dz = p.z - e.z, py = p.y - (e.base || 0), d = py < -1.5 || py > 4 ? Math.hypot(dx, dz) + 8 : Math.hypot(dx, dz);
      const aggro = e.def.aggro * D().aggro;
      let speed = e.def.speed * D().speed;
      let vx = 0, vz = 0;
      e.stun = Math.max(0, e.stun - dt);
      if (e.def.boss) {
        [vx, vz] = this.updateBoss(e, dt, d, dx, dz);
      } else {
        if ((e.losT -= dt) <= 0) { e.losT = 0.3; e.los = d < aggro + 2 && this.lineOfSight(e.x, e.z, p.x, p.z); }
        if (d < aggro && e.los) e.aggro = true;
        if ((Math.hypot(e.x - e.hx, e.z - e.hz) > 14 || d > 18) && !e.minion) e.aggro = false;
        // brutes charge when you keep your distance
        if (e.def.charge && e.aggro && !e.stun) {
          if (e.state === 'wind') { e.stateT -= dt; speed = 0; if (e.stateT <= 0) { e.state = 'charge'; e.stateT = 0.8; e.cdx = dx / (d || 1); e.cdz = dz / (d || 1); sfx.crush?.(); } }
          else if (e.state === 'charge') { e.stateT -= dt; if (e.stateT <= 0) { e.state = null; e.chargeT = 3 + Math.random() * 2; } }
          else if ((e.chargeT -= dt) <= 0 && d > 3 && d < 9) { e.state = 'wind'; e.stateT = 0.5; e.flash = 0.5; }
        }
        if (speed && !e.stun) {
          if (e.state === 'charge') { vx = e.cdx * 11 * D().speed; vz = e.cdz * 11 * D().speed; }
          else if (e.aggro && d > 0.3) { vx = (dx / d) * speed; vz = (dz / d) * speed; }
          else if (!e.aggro) {
            const hx = e.hx - e.x, hz = e.hz - e.z, hd = Math.hypot(hx, hz);
            if (hd > 0.3) { vx = (hx / hd) * speed * 0.6; vz = (hz / hd) * speed * 0.6; }
          }
        }
      }
      vx += e.kx; vz += e.kz;
      e.kx *= Math.exp(-dt * 6); e.kz *= Math.exp(-dt * 6);
      this.moveEnemy(e, vx * dt, vz * dt);
      // stomp: land on top of an enemy
      const top = e.type === 'blob' ? 0.9 : e.def.boss ? 3.2 : 1.6, reach = e.def.r + 0.5;
      if (p.vy < -1 && py > top * 0.4 && py < top + 1.3 && d < e.def.r + 0.6) {
        this.damage(e, p.pound ? 60 : 35, 0, 0);
        p.vy = 9.5; p.dj = false; p.pound = false; p.long = false; this.invuln = Math.max(this.invuln, 0.25);
        g.pop = 0.8; sfx.stomp?.(); this.stats.stomps++;
        g.sparks(new THREE.Vector3(e.x, top + (e.base || 0), e.z), ['#ffffff', e.def.color], 14, { speed: 3, up: 3, life: 0.4 });
        g.ui.onSave?.();
        continue;
      }
      if (p.crush > 0 && d < reach + 0.3 && e.crushHit !== this.crushId) {
        e.crushHit = this.crushId; this.stats.crushHits++;
        this.damage(e, 28, p.cdx * 12, p.cdz * 12);
        g.ui.onSave?.();
      }
      // touching you
      if (d < reach && py < 1.2 && py > -0.6 && !(p.crush > 0) && (e.y || 0) < 1) {
        if (p.slide > 0 && this.skillLv.sphere >= 2 && e.slideHit !== this.slideId) { e.slideHit = this.slideId; this.damage(e, 35, (dx / d) * -10, (dz / d) * -10); }
        else if (p.slide > 0) { /* level 1 slide: no hit, no harm */ }
        else if (e.def.speed && this.hurt(e.def.dmg, e.x, e.z, e.def.name)) { e.kx -= (dx / (d || 1)) * 6; e.kz -= (dz / (d || 1)) * 6; }
      }
      const spinR = this.skillLv.star >= 2 ? 3.2 : 2.6;
      if (this.spin > 0 && d < spinR + e.def.r * 0.5 && e.spinHit !== this.spinId) { e.spinHit = this.spinId; this.damage(e, this.skillLv.star >= 2 ? 45 : 30, (dx / d) * -12, (dz / d) * -12); }
      // spikers shoot
      if (e.type === 'spiker' && e.aggro && e.los && d < e.def.aggro && !e.stun) {
        e.fireT -= dt;
        if (e.fireT <= 0) { e.fireT = e.def.fire * D().fire; this.shootOrb(e, dx / d, dz / d); }
      }
      if (d > 0.1 && (e.aggro || e.type === 'spiker')) e.face = Math.atan2(dx, dz);
    }

    // enemy shots
    this.orbs = this.orbs.filter((o) => {
      o.life -= dt;
      o.m.position.x += o.vx * dt; o.m.position.z += o.vz * dt; o.m.rotation.z += dt * 12;
      const x = o.m.position.x, z = o.m.position.z;
      let dead = o.life <= 0 || this.bulletStops(idx(z), idx(x)) || this.g.heightAt(idx(z), idx(x)) > (o.base || 0) + 1;
      if (!dead && this.spin > 0 && Math.hypot(x - p.x, z - p.z) < 2.6) { dead = true; this.stats.blocks++; }
      if (!dead && Math.hypot(x - p.x, z - p.z) < (o.big ? 1 : 0.7) && p.y - (o.base || 0) < 1.5 && p.y > (o.base || 0) - 1) { dead = true; this.hurt(o.dmg, x - o.vx, z - o.vz, o.from || 'Spiky Star'); }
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
        m.position.y += (p.y + 0.8 - m.position.y) * Math.min(1, dt * 8);
      } else {
        c.vy -= 20 * dt;
        m.position.x += c.vx * dt; m.position.z += c.vz * dt; m.position.y += c.vy * dt;
        const fl = this.g.floorAt(m.position.x, m.position.z) + 0.3;
        if (m.position.y < fl && m.position.y > fl - 1.2) { m.position.y = fl; c.vy = Math.abs(c.vy) * 0.4; c.vx *= 0.6; c.vz *= 0.6; }
        else if (m.position.y < fl) { c.vx = -c.vx; c.vz = -c.vz; } // bounced off a cliff
      }
      m.rotation.z += dt * 6; m.rotation.y += dt * 4;
      if (c.age > 0.4 && d < 0.8 && Math.abs(m.position.y - p.y - 0.8) < 1.6) {
        this.group.remove(m); m.geometry.dispose(); m.material.dispose();
        if (c.heart) { this.hp = Math.min(this.maxHp, this.hp + 25); sfx.heal?.(); g.ui.onMoney?.({ heal: 25, at: g.screenPos(m.position) }); }
        else { this.bag.shard = (this.bag.shard || 0) + 1; this.stats.shards = (this.stats.shards || 0) + 1; sfx.coin?.(); g.ui.onMoney?.({ loot: 'shard', at: g.screenPos(m.position) }); }
        return false;
      }
      if (c.age > 30) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); return false; }
      return true;
    });
  }

  // ---------- the Titan ----------
  phase(e) { const f = e.hp / e.max; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }
  inRing() { const g = this.g; return g.stage.regionAt(idx(g.p.z), idx(g.p.x)) === "Titan's Ring"; }
  updateBoss(e, dt, d, dx, dz) {
    const g = this.g, p = g.p;
    if (!e.aggro) {
      if (this.inRing() && d < e.def.aggro) {
        e.aggro = true; e.atkT = 2; e.state = null; e.y = 0;
        g.ui.onBoss?.({ name: e.def.name, hp: e.hp, max: e.max, phase: this.phase(e), start: true });
        g.msg('The Titan wakes up! Jump over its shockwaves', 'info');
      } else {
        const hx = e.hx - e.x, hz = e.hz - e.z, hd = Math.hypot(hx, hz);
        return hd > 0.3 ? [(hx / hd) * 3, (hz / hd) * 3] : [0, 0];
      }
    }
    if (!this.inRing()) { this.resetBoss(); return [0, 0]; }
    const ph = this.phase(e), sp = D().speed, fast = 1 + (ph - 1) * 0.25;
    if (ph !== e.lastPhase) {
      if (e.lastPhase) { g.msg(ph === 2 ? 'The Titan is angry! It calls for help' : 'The Titan is furious!', 'bad'); g.shake = 0.5; sfx.pound?.(); e.atkT = 1; }
      e.lastPhase = ph;
    }
    e.face = Math.atan2(dx, dz);
    if (e.stun > 0) return [0, 0];
    // in the middle of an attack
    if (e.state === 'slam') {
      e.stateT -= dt;
      const k = 1 - e.stateT / 0.9; e.y = Math.sin(Math.min(1, k) * Math.PI) * 4;
      if (e.stateT <= 0) {
        e.y = 0; e.state = null; e.atkT = (2.4 - ph * 0.35) / fast;
        g.shake = 0.6; sfx.pound?.(); g.burst(new THREE.Vector3(e.x, 0.3, e.z), '#ffd23f', 'gem');
        const n = ph === 3 ? 3 : ph === 2 ? 2 : 1;
        for (let i = 0; i < n; i++) this.later.push({ t: i * 0.55, fn: () => this.ringWave(e.x, e.z, 7 + ph, 15, e.def.dmg * 0.8) });
        if (d < 3) this.hurt(e.def.dmg, e.x, e.z, 'Titan');
      }
      return [0, 0];
    }
    if (e.state === 'wind') { e.stateT -= dt; e.body.rotation.z = Math.sin(this.t * 40) * 0.05; if (e.stateT <= 0) { e.body.rotation.z = 0; e.state = 'charge'; e.stateT = 1.0; e.cdx = dx / (d || 1); e.cdz = dz / (d || 1); sfx.crush?.(); } return [0, 0]; }
    if (e.state === 'charge') {
      e.stateT -= dt;
      if (e.stateT <= 0) { e.state = null; e.atkT = 1.6 / fast; }
      return [e.cdx * 13 * sp * fast, e.cdz * 13 * sp * fast];
    }
    e.atkT -= dt;
    if (e.atkT <= 0) {
      const opts = ['volley', 'slam', 'charge'];
      if (ph >= 2 && this.enemies.filter((m) => m.minion && m.alive).length < 3) opts.push('summon');
      let pick = opts[Math.floor(Math.random() * opts.length)];
      if (pick === e.lastAtk) pick = opts[(opts.indexOf(pick) + 1) % opts.length];
      e.lastAtk = pick;
      if (pick === 'volley') {
        const n = 10 + ph * 4, waves = ph;
        for (let w = 0; w < waves; w++) this.later.push({ t: w * 0.45, fn: () => {
          if (!e.alive) return;
          for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + w * 0.2; this.shootOrb(e, Math.cos(a), Math.sin(a), { speed: 7, dmg: e.def.dmg * 0.6, color: '#ffb703', from: 'Titan', big: true }); }
        } });
        e.atkT = (2.6 - ph * 0.3) / fast;
      } else if (pick === 'slam') { e.state = 'slam'; e.stateT = 0.9; }
      else if (pick === 'charge') { e.state = 'wind'; e.stateT = 0.55; e.flash = 0.55; }
      else {
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2, cell = { r: idx(e.z + Math.sin(a) * 3), c: idx(e.x + Math.cos(a) * 3) };
          if (!this.enemyCanEnter(cell.r, cell.c)) continue;
          const m = this.makeEnemy('blob', cell); m.minion = true; m.aggro = true; m.respawn = Infinity;
          this.enemies.push(m);
          g.sparks(new THREE.Vector3(m.x, 0.6, m.z), ['#8ac926', '#ffffff'], 14, { speed: 3, up: 4, life: 0.5 });
        }
        sfx.shield?.();
        e.atkT = 2 / fast;
      }
    }
    // stomp towards you, but keep a little distance
    const speed = e.def.speed * sp * fast;
    return d > 3.5 ? [(dx / d) * speed, (dz / d) * speed] : [0, 0];
  }
  resetBoss() {
    const e = this.boss;
    if (!e) return;
    e.aggro = false; e.state = null; e.y = 0; e.lastPhase = 0; e.hp = e.max; e.x = e.hx; e.z = e.hz; this.setBar(e);
    this.clearMinions();
    this.g.ui.onBoss?.(null);
  }
  clearMinions() {
    for (const m of this.enemies) if (m.minion) { this.group.remove(m.g); m.alive = false; }
    this.enemies = this.enemies.filter((m) => !m.minion);
    this.rings.forEach((rg) => { this.group.remove(rg.m); rg.m.geometry.dispose(); }); this.rings = [];
  }
  bossDefeated(e) {
    const g = this.g;
    e.respawn = Infinity;
    this.stats.titan = (this.stats.titan || 0) + 1;
    this.later.push({ t: 0.1, fn: () => this.clearMinions() });
    for (const o of this.orbs) this.group.remove(o.m); this.orbs = [];
    for (let i = 0; i < 4; i++) this.later.push({ t: i * 0.25, fn: () => this.explode(e.x + (Math.random() - 0.5) * 3, e.z + (Math.random() - 0.5) * 3, 0, 0, '#ffd23f', true) });
    let gift = '';
    if (!this.gear.has('titancrown')) {
      this.gear.add('titancrown'); gift = ' You got the Titan crown!';
      if (!this.equip.head) { this.equip.head = 'titancrown'; this.recalc(); }
    }
    this.tomes++;
    g.celebrate(200); g.shake = 0.8;
    g.ui.onBossDefeated?.({ gift: 'Titan crown + skill tome' });
    g.msg('You beat the Titan!' + gift + ' +1 skill point', 'good');
  }
  ringWave(x, z, max, speed, dmg) {
    // a hexagon shockwave (close enough to a circle that the dodge feels fair)
    const m = new THREE.Mesh(ringGeo('hex'), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.25, z); this.group.add(m);
    this.rings.push({ m, x, z, r: 0.5, max: max * 2.2, speed, dmg, t: 3, hit: false });
  }

  // ---------- skill effects ----------
  ringFx(x, z, R, color, shape = this.g.shape) {
    const m = new THREE.Mesh(ringGeo(shape), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.3, z); m.scale.setScalar(0.3);
    this.group.add(m);
    this.fx.push({ m, life: 0.35, max: 0.35, grow: R * 2.6 });
  }
  explode(x, z, r, dmg, color, small = false, shape = this.g.shape) {
    const g = this.g, pos = new THREE.Vector3(x, 0.6, z);
    g.burst(pos, color, shape);
    g.sparks(pos, [color, '#ffffff', '#ffd23f'], small ? 12 : 26, { speed: small ? 3 : 6, up: 4, life: 0.5 });
    if (!small) { g.shake = Math.max(g.shake, 0.25); sfx.pound?.(); }
    if (r > 0) this.ringFx(x, z, r, color, shape);
    if (!dmg) return;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) || 1;
      if (d < r + e.def.r * 0.5) this.damage(e, dmg, (dx / d) * 8, (dz / d) * 8);
    }
  }
  shoot(x, z, dx, dz, speed, dmg, color, kind) {
    // thrown stars spin flat like a disc; reflected shots come back as hexagons
    const m = new THREE.Mesh(solidGeo(kind === 'star' ? 'star' : 'hex'), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x + dx * 0.6, 0.9, z + dz * 0.6); m.scale.set(0.6, 0.6, 0.3); m.rotation.x = -Math.PI / 2;
    this.group.add(m);
    this.shots.push({ m, vx: dx * speed, vz: dz * speed, life: 1.6, dmg, color, kind, hit: new Set() });
  }
  throwBomb() {
    const g = this.g, p = g.p;
    if (g.paused || g.mode !== 'play') return false;
    let tx, tz;
    const { dx, dz } = this.aim();
    if (!g.third && this.mouse.on && this.g.t - this.mouse.at < 4) {
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(this.mouse.x, this.mouse.y), g.camera);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) { tx = hit.x; tz = hit.z; }
    }
    if (tx == null) { tx = p.x + dx * 7; tz = p.z + dz * 7; }
    let ddx = tx - p.x, ddz = tz - p.z; const dd = Math.hypot(ddx, ddz);
    if (dd > 10) { tx = p.x + (ddx / dd) * 10; tz = p.z + (ddz / dd) * 10; }
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ color: '#2b2f3a', emissive: '#ff5a1f', emissiveIntensity: 0.3 }));
    this.group.add(m);
    this.bombs.push({ m, x0: p.x, z0: p.z, x1: tx, z1: tz, t: 0, dur: 0.7 });
    sfx.slash?.();
    return true;
  }

  moveEnemy(e, mx, mz) {
    const r = e.def.r * 0.8;
    const ok = (x, z) => {
      for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (!this.enemyCanEnter(idx(z + oz), idx(x + ox), e.base)) return false;
      return true;
    };
    if (ok(e.x + mx, e.z)) e.x += mx; else e.kx = 0;
    if (ok(e.x, e.z + mz)) e.z += mz; else e.kz = 0;
  }

  shootOrb(e, dx, dz, o = {}) {
    // enemies throw their own shape: stars from Spiky Stars, gem shards from the Titan
    const shape = o.shape || e.def.shot || 'sphere';
    const m = new THREE.Mesh(solidGeo(shape), new THREE.MeshBasicMaterial({ color: o.color || '#c77dff' }));
    m.scale.setScalar(o.big ? 0.75 : 0.48);
    if (shape === 'star') m.rotation.x = -Math.PI / 2; else m.rotation.y = Math.atan2(dx, dz);
    const off = e.def.r * 0.8 + 0.3;
    m.position.set(e.x + dx * off, (o.big ? 1.2 : 1.05) + (e.base || 0), e.z + dz * off);
    this.group.add(m);
    const sp = o.speed || 7.5;
    this.orbs.push({ m, vx: dx * sp, vz: dz * sp, life: 3.5, dmg: o.dmg || e.def.dmg, from: o.from, big: o.big, base: e.base || 0 });
    sfx.enemyShot?.();
  }

  // ---------- visuals ----------
  // a glowing shape that flies from (x1,z1) to (x2,z2), spinning, then pops
  bolt(x1, z1, x2, z2, color, shape, speed, wall) {
    const m = new THREE.Mesh(solidGeo(shape), new THREE.MeshBasicMaterial({ color, transparent: true }));
    const big = shape === 'gem' ? 0.55 : shape === 'star' ? 0.42 : 0.34;
    m.scale.setScalar(big); m.position.set(x1, 0.85, z1);
    m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
    if (shape === 'gem') m.rotation.x = Math.PI / 2; // the lance points where it flies
    this.group.add(m);
    const d = Math.hypot(x2 - x1, z2 - z1);
    const dur = d / speed + 0.001;
    this.fx.push({ m, life: dur, max: 1, bolt: { x1, z1, x2, z2, dur, color, shape, wall, spin: shape === 'gem' ? 0 : 16 } });
  }
  // a shape outline that pops at a point (the muzzle, a hit)
  popFx(x, y, z, shape, color, size = 0.3, life = 0.18, grow = 5) {
    const m = new THREE.Mesh(ringGeo(shape), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y, z); m.scale.setScalar(size);
    m.lookAt(this.g.camera.position);
    this.group.add(m);
    this.fx.push({ m, life, max: life, grow });
  }
  flashFx(x, z, shape, color) { this.popFx(x, 0.85, z, shape, color, 0.18, 0.1, 6); }
  // melee: a fan of prisms sweeping in front of you
  slashFx(dx, dz, color = '#ffffff') {
    const p = this.g.p, base = Math.atan2(dz, dx);
    for (let i = 0; i < 5; i++) {
      const a = base + (i - 2) * 0.32;
      const m = new THREE.Mesh(solidGeo('prism'), new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.scale.set(0.32, 0.32, 0.18);
      m.position.set(p.x + Math.cos(a) * 0.7, 0.8, p.z + Math.sin(a) * 0.7);
      m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); m.rotation.x = -Math.PI / 2;
      this.group.add(m);
      this.fx.push({ m, life: 0.16 + i * 0.015, max: 0.2, fly: { vx: Math.cos(a) * 9, vz: Math.sin(a) * 9 } });
    }
  }

  animate(dt, now) {
    const g = this.g, p = g.p;
    // gun follows the piece; point it at the aim while shooting
    this.gun.position.set(0.55, -0.05, 0);
    const core = this.gun.getObjectByName('core'), halo = this.gun.getObjectByName('halo');
    if (core) { core.rotation.z += dt * (this.reloading > 0 ? 9 : 2); core.position.y = 0.05 + Math.sin(now * 3) * 0.03; }
    if (halo) { halo.rotation.z -= dt * 1.5; halo.scale.setScalar(this.reloading > 0 ? 0.3 * (1 - this.reloading / (WEAPONS[this.weapon].reload || 1)) : 0.3); }
    this.gun.rotation.y = g.pieceGroup.rotation.y;
    this.gun.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), g.pieceGroup.rotation.y);
    this.gun.visible = g.mode === 'play';
    this.gun.rotation.x *= 0.8;
    this.shieldMesh.visible = this.shield > 0;
    if (this.shield > 0) { this.shieldMesh.rotation.y += dt * 2; this.shieldMesh.material.opacity = 0.2 + Math.sin(now * 12) * 0.06 + (this.shield < 0.8 ? Math.sin(now * 40) * 0.1 : 0); }
    if (this.spin > 0) g.pieceGroup.rotation.y += dt * 30;
    if (p.slide > 0) g.pieceGroup.rotation.x -= dt * 25; else g.pieceGroup.rotation.x *= 0.7;
    // Longshot: hold aim to look far, with a laser sight
    const scoped = this.weapon === 'sniper' && g.mode === 'play' && !g.paused && (this.mouse.on && this.g.t - this.mouse.at < 4 || this.aimHold > 0 || this.mouse.down || g.input.fire);
    this.zoom += ((scoped ? 1 : 0) - this.zoom) * Math.min(1, dt * 5);
    this.aimVec = scoped ? this.aim() : this.aimVec;
    this.laser.visible = scoped;
    if (scoped) {
      const a = this.aimVec, end = this.wallDist(p.x, p.z, a.dx, a.dz, WEAPONS.sniper.range);
      const pos = this.laser.geometry.attributes.position;
      pos.setXYZ(0, p.x + a.dx * 0.6, p.y + 0.85, p.z + a.dz * 0.6); pos.setXYZ(1, p.x + a.dx * end, 0.85, p.z + a.dz * end);
      pos.needsUpdate = true; this.laser.geometry.computeBoundingSphere();
      this.laser.material.opacity = 0.35 + Math.sin(now * 10) * 0.15;
    }
    if (this.invuln > 0 && this.hp < this.maxHp) g.pieceGroup.visible = Math.floor(now * 20) % 2 === 0; else g.pieceGroup.visible = true;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.g.position.set(e.x, (e.base || 0) + (e.y || 0), e.z);
      e.hop += dt * (e.aggro ? 9 : 4);
      if (e.type === 'blob') { const s = Math.abs(Math.sin(e.hop)); e.body.position.y = s * 0.35; e.body.scale.set(1 + (1 - s) * 0.15, 0.85 + s * 0.25, 1 + (1 - s) * 0.15); }
      else if (e.type === 'brute') { e.body.position.y = Math.abs(Math.sin(e.hop * 0.7)) * 0.12; e.body.scale.setScalar(e.state === 'wind' ? 1.12 : 1); }
      else if (e.type === 'titan') { e.body.position.y = Math.abs(Math.sin(e.hop * 0.4)) * 0.2; e.body.scale.setScalar(e.state === 'wind' ? 1.08 : 1); }
      else e.body.position.y = Math.sin(now * 2) * 0.05;
      if (e.spinner) e.spinner.rotation.z += dt * (e.aggro ? 6 : 1.5);
      if (e.face != null) {
        let dr = e.face - e.body.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        e.body.rotation.y += dr * Math.min(1, dt * 8);
      }
      e.flash = Math.max(0, e.flash - dt);
      for (const m of e.mats) m.emissive.set(e.flash > 0 ? '#ffffff' : '#000000');
      if (e.stun > 0) e.body.rotation.z = Math.sin(now * 30) * 0.08; else if (e.type !== 'titan') e.body.rotation.z = 0;
      const near = Math.hypot(e.x - p.x, e.z - p.z) < (e.def.boss ? 40 : 20);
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
      if (f.fly) { f.m.position.x += f.fly.vx * dt; f.m.position.z += f.fly.vz * dt; }
      if (f.bolt) {
        const b = f.bolt, q = 1 - Math.max(0, f.life) / b.dur;
        f.m.position.set(b.x1 + (b.x2 - b.x1) * q, 0.85, b.z1 + (b.z2 - b.z1) * q);
        f.m.rotation.z += dt * b.spin;
        f.m.material.opacity = 1;
        if (f.life <= 0) {
          this.popFx(b.x2, 0.85, b.z2, b.shape, b.color, 0.25, 0.2, 5);
          if (b.wall) this.g.sparks(f.m.position, [b.color, '#ffffff'], 4, { speed: 2, up: 2, life: 0.3 });
        }
      }
      if (f.life <= 0) { this.group.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; }
      return true;
    });
  }

  hud() {
    const W = WEAPONS[this.weapon], a = this.ammo[this.weapon];
    const sh = this.g.shape;
    return { hp: Math.ceil(this.hp), max: this.maxHp, money: this.money, armor: this.armor, weapon: this.weapon, name: W.name,
      mag: a ? a[0] : null, reserve: a ? a[1] : null, reloading: this.reloading > 0, reloadPct: W.reload ? 1 - this.reloading / W.reload : 1, shape: sh, level: this.skillLv[sh],
      skill: SKILLS[sh].name, cd: this.cds[sh] || 0, cdMax: SKILLS[sh].cd * (1 - this.mod.cd), shield: this.shield, owned: [...this.owned],
      potions: (this.bag.potion || 0) + (this.bag.bigpotion || 0), bombs: this.bag.bomb || 0,
      buffs: Object.entries(this.buffs).map(([k, b]) => ({ k, name: b.name, color: b.color, t: b.t, max: b.max })) };
  }

  // ---------- shop ----------
  ammoFull() { return [...this.owned].every((w) => !WEAPONS[w].mag || (this.ammo[w][0] >= WEAPONS[w].mag && this.ammo[w][1] >= WEAPONS[w].reserve)); }
  priceOf(id) { return WEAPONS[id] ? WEAPONS[id].price : ITEMS[id]?.price; }
  buy(id) {
    const W = WEAPONS[id], it = ITEMS[id];
    if (!W && !it) return 'Unknown item';
    const price = this.priceOf(id);
    if (W && this.owned.has(id)) { this.select(id); return 'Equipped'; }
    if (it?.kind === 'gear' && this.gear.has(id)) { return this.equip[it.slot] === id ? 'Already wearing it' : (this.equipItem(id), 'Equipped'); }
    if (id === 'ammo' && this.ammoFull()) return 'Energy is already full';
    if (this.money < price) return 'Not enough money';
    this.money -= price; this.stats.buys++;
    if (W) { this.owned.add(id); this.ammo[id] = [W.mag, W.reserve]; this.select(id); }
    else if (id === 'ammo') { for (const w of this.owned) if (WEAPONS[w].mag) this.ammo[w] = [WEAPONS[w].mag, WEAPONS[w].reserve]; }
    else if (it.kind === 'gear') { this.gear.add(id); if (!this.equip[it.slot]) { this.equip[it.slot] = id; this.recalc(); } }
    else this.bag[id] = (this.bag[id] || 0) + 1;
    sfx.buy?.();
    this.g.ui.onSave?.();
    return null;
  }
  // selling at the Shape Mart: things in your bag (one, or all of them), gear and outfits you own
  sell(id, all = false) {
    const it = ITEMS[id], o = OUTFITS[id];
    if (it && (it.kind === 'mat' || it.kind === 'use')) {
      const n = this.bag[id] || 0;
      if (!n) return 'You have none';
      const k = all ? n : 1, pay = sellPrice(id) * k;
      this.bag[id] = n - k; if (!this.bag[id]) delete this.bag[id];
      this.money += pay; this.stats.sold = (this.stats.sold || 0) + pay;
    } else if (it?.kind === 'gear') {
      if (!this.gear.has(id)) return 'You have none';
      this.gear.delete(id); if (this.equip[it.slot] === id) this.equip[it.slot] = null;
      this.recalc(); const pay = sellPrice(id); this.money += pay; this.stats.sold = (this.stats.sold || 0) + pay;
    } else if (o) {
      if (!this.outfits.has(id)) return 'You have none';
      this.outfits.delete(id); if (this.wear[o.slot] === id) this.wear[o.slot] = null;
      const pay = sellPrice(id, OUTFITS); this.money += pay; this.stats.sold = (this.stats.sold || 0) + pay;
    } else return 'You cannot sell that';
    sfx.coin?.(); this.g.ui.onSave?.();
    return null;
  }
  // outfits: buy one and put it on; tap one you own to put it on or take it off
  buyOutfit(id) {
    const it = OUTFITS[id];
    if (!it) return 'Unknown outfit';
    if (this.outfits.has(id)) { this.wear[it.slot] = this.wear[it.slot] === id ? null : id; sfx.equip?.(); this.g.ui.onSave?.(); return this.wear[it.slot] ? 'Wearing' : 'Taken off'; }
    if (this.money < it.price) return 'Not enough money';
    this.money -= it.price; this.stats.buys++;
    this.outfits.add(id); this.wear[it.slot] = id;
    sfx.buy?.(); this.g.ui.onSave?.();
    return null;
  }
  // cars: buy one and it is the one you drive; pick another one you own to drive that instead
  buyCar(id) {
    const it = CARS[id];
    if (!it) return 'Unknown car';
    if (this.cars.has(id)) { if (this.car === id) return 'Already your car'; this.car = id; sfx.equip?.(); this.g.ui.onSave?.(); return 'Picked'; }
    if (this.money < it.price) return 'Not enough money';
    this.money -= it.price; this.stats.buys++;
    this.cars.add(id); this.car = id;
    sfx.buy?.(); this.g.ui.onSave?.();
    return null;
  }
  // homes: the price of a bigger home, after trading in the one you have for half of its price
  homePrice(id) { const own = this.home && HOMES[this.home.id]; return Math.max(0, HOMES[id].price - (own ? Math.floor(own.price / 2) : 0)); }
  buyHome(id, key) {
    const it = HOMES[id], own = this.home && HOMES[this.home.id];
    if (!it) return 'Unknown home';
    if (own && own.tier >= it.tier) return own === it ? 'This is already your home' : 'Your home is already bigger';
    const price = this.homePrice(id);
    if (this.money < price) return 'Not enough money';
    this.money -= price; this.stats.buys++;
    this.home = { id, key: this.home?.key || key };
    sfx.buy?.(); this.g.ui.onSave?.();
    return null;
  }
}
