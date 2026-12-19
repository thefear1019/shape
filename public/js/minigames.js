// Shapetown's outskirts: Shape Race and the Supermarket Sweep. (The DIY Workshop is in main.js:
// it is all conversation.) Each one takes you into its own little world: a race course, the inside
// of the supermarket. The game ticks them every frame.
import * as THREE from 'three';
import { CELL, COURSES, MARKET_INSIDE } from './stages.js';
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

  // ---------- Shape Race: two laps of a course, against three racers ----------
  // course: one of COURSES. The race happens in the course's own world.
  startRace(course = COURSES[0]) {
    if (this.busy) return;
    const g = this.g, w = course.world;
    g.enterMini(w);
    const loop = w.path.map((x) => P(...x));
    const segs = [];
    let L = 0;
    for (let i = 0; i < loop.length - 1; i++) { const len = loop[i].distanceTo(loop[i + 1]); segs.push({ a: loop[i], b: loop[i + 1], s: L, len }); L += len; }
    const lanes = [-1.1, 1.1, 0];
    const pace = { ponds: 0.92, dunes: 0.95, gaps: 0.97, spikes: 0.96, boulders: 0.95, hedges: 0.97 }[course.theme] || 1;
    const racers = RACERS.map((d, i) => {
      const grp = new THREE.Group(), body = new THREE.Group();
      fillPiece(body, { color: d.color, finish: 'gloss', eyes: true }, d.shape);
      body.position.y = R;
      const label = tag(d.name, d.color); label.position.y = 1.75;
      grp.add(body, label);
      g.world.add(grp);
      return { ...d, grp, body, s: i === 2 ? -3 : 0, lane: lanes[i], done: null, speed: d.speed * pace * (0.97 + Math.random() * 0.06) };
    });
    this.race = { course, segs, L, racers, t: -3.5, count: 4, cp: 0, lap: 0, done: false, place: 1, laps: w.laps, leave: 0 };
    // checkpoints: the middle of each side, then the start line
    this.race.cps = w.cps.map((x) => P(...x)).concat([loop[0]]);
    const d0 = loop[1].clone().sub(loop[0]);
    g.yaw = Math.atan2(-d0.x, -d0.z); // the camera looks down the track
    this.place(racers);
    this.ui.onMini?.({ kind: 'race', text: `${course.name} · get ready…` });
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
    for (const rc of racers) {
      const { p, yaw } = this.pointAt(rc.s, rc.lane);
      rc.grp.position.copy(p); rc.grp.rotation.y = yaw;
      rc.body.position.y = R + Math.abs(Math.sin(rc.s * 0.9)) * 0.7; // racers hop along (over gaps, spikes and dunes)
    }
  }
  // how far along the track the player is (laps included), for the place shown on screen
  playerS() {
    const r = this.race, gp = this.g.p, n = r.cps.length;
    let best = null;
    for (const sg of r.segs) {
      const ab = sg.b.clone().sub(sg.a), t = Math.max(0, Math.min(1, ((gp.x - sg.a.x) * ab.x + (gp.z - sg.a.z) * ab.z) / ab.lengthSq()));
      const d = Math.hypot(sg.a.x + ab.x * t - gp.x, sg.a.z + ab.z * t - gp.z);
      if (!best || d < best.d) best = { d, s: sg.s + sg.len * t };
    }
    let s = best.s;
    if (r.cp === 0 && s > r.L * 0.7) s -= r.L; // just behind the line at the start
    if (r.cp === n - 1 && s < r.L * 0.2) s += r.L; // just over the line, not counted yet
    return r.lap * r.L + s;
  }
  updateRace(dt) {
    const r = this.race, g = this.g, gp = g.p;
    if (r.leave) { // finished: a moment to celebrate, then back to Shapetown
      if ((r.leave -= dt) <= 0) this.endRace(r.result);
      return;
    }
    r.t += dt;
    if (r.t < 0) {
      // countdown: everyone waits on the line
      const s0 = r.segs[0].a, d = r.segs[0].b.clone().sub(s0);
      gp.x = s0.x; gp.z = s0.z; gp.vx = gp.vz = 0; g.p.face = Math.atan2(-d.x, -d.z);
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
    if (Math.hypot(gp.x - cp.x, gp.z - cp.z) < 4.2) {
      r.cp++;
      sfx.pass?.();
      if (r.cp === r.cps.length) {
        r.cp = 0; r.lap++;
        if (r.lap >= r.laps) return this.finishRace();
        this.ui.onMini?.({ kind: 'race', text: 'Final lap!' }); sfx.xp?.();
      }
    }
    const me = this.playerS();
    r.place = 1 + r.racers.filter((rc) => rc.s > me).length;
    this.ui.onMini?.({ kind: 'race', text: `${r.course.name} · Lap ${Math.min(r.laps, r.lap + 1)}/${r.laps} · ${ordinal(r.place)} · ${r.t.toFixed(1)}s` });
    if (r.t > 240) this.endRace(null);
  }
  finishRace() {
    const r = this.race, place = 1 + r.racers.filter((rc) => rc.done != null).length;
    r.result = { place, time: r.t, course: r.course };
    r.leave = 2.2;
    this.ui.onCount?.(place === 1 ? '1st!' : ordinal(place));
    if (place === 1) { this.g.celebrate(140); sfx.fanfare?.(); } else sfx.finish?.();
    this.ui.onMini?.({ kind: 'race', text: `${r.course.name} · finished ${ordinal(place)} in ${r.t.toFixed(2)}s` });
  }
  endRace(result) {
    const course = this.race.course;
    this.race = null;
    this.ui.onMini?.(null);
    this.g.exitMini(); // the course world (racers and all) is cleared
    this.ui.onRaceEnd?.(result, course);
  }

  // ---------- Supermarket Sweep: grab every product on the list in 45 seconds ----------
  startSweep() {
    if (this.busy) return;
    const g = this.g;
    g.enterMini(MARKET_INSIDE);
    const st = g.stage, cells = [];
    for (let r = 1; r < st.H - 1; r++) for (let c = 1; c < st.W - 1; c++) {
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
      this.sweep = null;
      this.ui.onMini?.(null);
      this.g.exitMini();
      this.ui.onSweepEnd?.({ got, total: s.items.length, left: Math.max(0, s.t) });
    }
  }

  update(dt) {
    if (this.race) this.updateRace(dt);
    if (this.sweep) this.updateSweep(dt);
  }
  // leaving the game altogether: nothing to clean up, the world is cleared anyway
  cancel() {
    this.race = null; this.sweep = null;
    this.ui.onMini?.(null);
  }
  // give up and go back to Shapetown
  quit() {
    if (this.race) this.endRace(null);
    else if (this.sweep) { const got = this.sweep.items.filter((i) => i.got).length, total = this.sweep.items.length; this.sweep = null; this.ui.onMini?.(null); this.g.exitMini(); this.ui.onSweepEnd?.({ got, total, left: 0, quit: true }); }
    else this.g.exitMini();
  }
}
export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
