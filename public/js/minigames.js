// Shapetown's outskirts: Shape Race and the Supermarket Sweep. (The DIY Workshop is in main.js:
// it is all conversation.) Both run inside the open world, ticked by the game every frame.
import * as THREE from 'three';
import { CELL, WORLD } from './stages.js';
import { fillPiece } from './game.js';
import { R } from './shapes.js';
import { sfx } from './audio.js';

const P = (r, c) => new THREE.Vector3(c * CELL, 0, r * CELL);
const RACERS = [
  { name: 'Zoom', shape: 'sphere', color: '#ff9f1c', speed: 8.5 },
  { name: 'Dash', shape: 'prism', color: '#2fbf71', speed: 7.9 },
  { name: 'Bolt', shape: 'star', color: '#9b5de5', speed: 7.3 },
];
export const PRODUCTS = [
  ['Apples', '#ff5a5f'], ['Milk', '#f4f8ff'], ['Bread', '#d9a66b'], ['Cheese', '#ffd23f'], ['Juice', '#ff9f1c'],
  ['Cookies', '#8b5a2b'], ['Soap', '#8fd3ff'], ['Grapes', '#9b5de5'], ['Lettuce', '#6fbf4a'], ['Candy', '#ff4fa3'],
];

function tag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(27,32,48,.75)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 22); g.fill();
  g.fillStyle = color; g.font = '700 30px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
  s.scale.set(1.6, 0.4, 1);
  return s;
}

export class MiniGames {
  constructor(game, ui) { this.g = game; this.ui = ui; this.race = null; this.sweep = null; }
  get busy() { return !!(this.race || this.sweep); }

  // ---------- Shape Race: two laps against three racers ----------
  startRace() {
    if (this.busy) return;
    const g = this.g, sp = WORLD.spots.race;
    const loop = [P(...sp.start), ...sp.path.map((x) => P(...x)), P(...sp.start)];
    const segs = [];
    let L = 0;
    for (let i = 0; i < loop.length - 1; i++) { const len = loop[i].distanceTo(loop[i + 1]); segs.push({ a: loop[i], b: loop[i + 1], s: L, len }); L += len; }
    const lanes = [-1.6, 1.6, 0];
    const racers = RACERS.map((d, i) => {
      const grp = new THREE.Group(), body = new THREE.Group();
      fillPiece(body, { color: d.color, finish: 'gloss', eyes: true }, d.shape);
      body.position.y = R;
      const label = tag(d.name, d.color); label.position.y = 1.75;
      grp.add(body, label);
      g.world.add(grp);
      return { ...d, grp, body, s: i === 2 ? -3.5 : 0, lane: lanes[i], done: null, speed: d.speed * (0.97 + Math.random() * 0.06) };
    });
    this.race = { segs, L, racers, t: -3.5, count: 4, cp: 0, lap: 0, done: false, place: 1, laps: 2 };
    // checkpoints: the middle of each straight, then the start line
    this.race.cps = [segs[1], segs[2], segs[3]].map((sg) => sg.a.clone().lerp(sg.b, 0.5)).concat([P(...sp.line)]);
    this.place(racers);
    this.ui.onMini?.({ kind: 'race', text: 'Get ready…' });
  }
  pointAt(s, lane = 0) {
    const r = this.race, L = r.L;
    s = ((s % L) + L) % L;
    const sg = r.segs.find((x) => s >= x.s && s <= x.s + x.len) || r.segs[0];
    const d = sg.b.clone().sub(sg.a).normalize();
    const p = sg.a.clone().addScaledVector(d, s - sg.s);
    p.x += -d.z * lane; p.z += d.x * lane;
    return { p, yaw: Math.atan2(d.x, d.z) };
  }
  place(racers) {
    for (const rc of racers) { const { p, yaw } = this.pointAt(rc.s, rc.lane); rc.grp.position.copy(p); rc.grp.rotation.y = yaw; }
  }
  // how far along the track the player is (laps included), for the place shown on screen
  playerS() {
    const r = this.race, gp = this.g.p;
    let best = null;
    for (const sg of r.segs) {
      const ab = sg.b.clone().sub(sg.a), t = Math.max(0, Math.min(1, ((gp.x - sg.a.x) * ab.x + (gp.z - sg.a.z) * ab.z) / ab.lengthSq()));
      const d = Math.hypot(sg.a.x + ab.x * t - gp.x, sg.a.z + ab.z * t - gp.z);
      if (!best || d < best.d) best = { d, s: sg.s + sg.len * t };
    }
    let s = best.s;
    if (r.cp === 0 && s > r.L * 0.6) s -= r.L; // just behind the line at the start
    if (r.cp === 3 && s < r.L * 0.3) s += r.L; // just over the line, not counted yet
    return r.lap * r.L + s;
  }
  updateRace(dt) {
    const r = this.race, g = this.g, gp = g.p;
    r.t += dt;
    if (r.t < 0) {
      // countdown: everyone waits on the line
      const s0 = P(...WORLD.spots.race.start);
      gp.x = s0.x; gp.z = s0.z; gp.vx = gp.vz = 0; g.p.face = Math.PI / 2;
      const n = Math.ceil(-r.t);
      if (n !== r.count && n <= 3) { r.count = n; this.ui.onCount?.(String(n)); sfx.tick(); }
      return;
    }
    if (r.count) { r.count = 0; this.ui.onCount?.('GO!'); sfx.go(); }
    for (const rc of r.racers) {
      if (rc.done != null) continue;
      rc.s += rc.speed * dt;
      rc.body.rotation.x += rc.speed * dt * 1.2;
      if (rc.s >= r.L * r.laps) { rc.done = r.t; rc.s = r.L * r.laps; }
    }
    this.place(r.racers);
    // the player's checkpoints
    const cp = r.cps[r.cp];
    if (Math.hypot(gp.x - cp.x, gp.z - cp.z) < 4.5) {
      r.cp++;
      if (r.cp === r.cps.length) {
        r.cp = 0; r.lap++;
        if (r.lap >= r.laps) return this.finishRace();
        this.ui.onMini?.({ kind: 'race', text: 'Final lap!' }); sfx.xp?.();
      }
    }
    const me = this.playerS();
    r.place = 1 + r.racers.filter((rc) => rc.s > me).length;
    this.ui.onMini?.({ kind: 'race', text: `Lap ${Math.min(r.laps, r.lap + 1)}/${r.laps} · ${ordinal(r.place)} · ${r.t.toFixed(1)}s` });
    // leaving the track area gives up the race
    if (g.stage.regionAt(Math.floor(gp.z / CELL + 0.5), Math.floor(gp.x / CELL + 0.5)) !== 'Shape Race' || r.t > 180) this.endRace(null);
  }
  finishRace() {
    const r = this.race, place = 1 + r.racers.filter((rc) => rc.done != null).length;
    this.endRace({ place, time: r.t });
  }
  endRace(result) {
    for (const rc of this.race.racers) { this.g.world.remove(rc.grp); }
    this.race = null;
    this.ui.onMini?.(null);
    this.ui.onRaceEnd?.(result);
  }

  // ---------- Supermarket Sweep: grab every product on the list in 45 seconds ----------
  startSweep() {
    if (this.busy) return;
    const g = this.g, st = g.stage, reg = WORLD.regions.find((x) => x.name === 'Shape Supermarket');
    const cells = [];
    for (let r = reg.r0 + 2; r < reg.r1 - 1; r++) for (let c = reg.c0 + 2; c < reg.c1 - 1; c++) {
      if (st.at(r, c) !== ',' || !(st.at(r - 1, c) === 'L' || st.at(r + 1, c) === 'L')) continue;
      cells.push([r, c]);
    }
    const picks = [...PRODUCTS].sort(() => Math.random() - 0.5).slice(0, 5);
    const used = [];
    const items = picks.map(([name, color]) => {
      let cell;
      for (let k = 0; k < 50; k++) { cell = cells[Math.floor(Math.random() * cells.length)]; if (!used.some((u) => Math.abs(u[0] - cell[0]) + Math.abs(u[1] - cell[1]) < 4)) break; }
      used.push(cell);
      const grp = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 }));
      box.position.y = 0.7; box.castShadow = true;
      const label = tag(name, '#ffffff'); label.position.y = 1.5;
      grp.add(box, label);
      grp.position.copy(P(...cell));
      g.world.add(grp);
      return { name, color, grp, box, got: false };
    });
    this.sweep = { items, t: 45 };
    sfx.go?.();
    this.showSweep();
  }
  showSweep() {
    const s = this.sweep;
    this.ui.onMini?.({ kind: 'sweep', text: `${Math.ceil(s.t)}s · ` + s.items.map((i) => (i.got ? '✔ ' : '') + i.name).join(' · ') });
  }
  updateSweep(dt) {
    const s = this.sweep, gp = this.g.p;
    s.t -= dt;
    for (const it of s.items) {
      if (it.got) continue;
      it.box.rotation.y += dt * 2;
      if (Math.hypot(gp.x - it.grp.position.x, gp.z - it.grp.position.z) < 1.2) {
        it.got = true; this.g.world.remove(it.grp); sfx.coin?.();
        this.g.sparks(it.grp.position.clone().setY(0.8), [it.color, '#ffffff'], 16, { speed: 3, up: 3, life: 0.5 });
      }
    }
    this.showSweep();
    const got = s.items.filter((i) => i.got).length;
    if (got === s.items.length || s.t <= 0) {
      for (const it of s.items) this.g.world.remove(it.grp);
      this.sweep = null;
      this.ui.onMini?.(null);
      this.ui.onSweepEnd?.({ got, total: s.items.length, left: Math.max(0, s.t) });
    }
  }

  update(dt) {
    if (this.race) this.updateRace(dt);
    if (this.sweep) this.updateSweep(dt);
  }
  cancel() {
    if (this.race) { for (const rc of this.race.racers) this.g.world.remove(rc.grp); this.race = null; }
    if (this.sweep) { for (const it of this.sweep.items) this.g.world.remove(it.grp); this.sweep = null; }
    this.ui.onMini?.(null);
  }
}
export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
