// Worn equipment drawn on the player's piece: hats, vests and capes, gloves, boots and belts.
// The piece faces -z; everything here is built around its bounding box.
import * as THREE from 'three';
import { ITEMS } from './items.js';

const mats = new Map();
const mat = (color, kind = 'cloth') => {
  const k = color + kind;
  if (!mats.has(k)) {
    const m = new THREE.MeshStandardMaterial(kind === 'metal' ? { color, metalness: 0.75, roughness: 0.3 }
      : kind === 'band' ? { color, metalness: 0.75, roughness: 0.3, side: THREE.DoubleSide }
      : kind === 'gem' ? { color, emissive: color, emissiveIntensity: 0.45, roughness: 0.2 }
      : { color, roughness: 0.8 });
    m.userData.keep = true;
    mats.set(k, m);
  }
  return mats.get(k);
};
const geos = new Map();
const geo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const box = (w, h, d) => geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const ball = (r) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12));
const dome = (r) => geo(`d${r}`, () => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const cone = (r, h, n = 16) => geo(`c${r}|${h}|${n}`, () => new THREE.ConeGeometry(r, h, n));
const tube = (r, h) => geo(`t${r}|${h}`, () => new THREE.CylinderGeometry(r, r, h, 20, 1, true));
const disc = (r, h) => geo(`k${r}|${h}`, () => new THREE.CylinderGeometry(r, r, h, 24));
const ring = (r, t) => geo(`r${r}|${t}`, () => new THREE.TorusGeometry(r, t, 8, 24));

// how wide each shape is around its middle, compared with its bounding box
const WAIST = { cube: 1, sphere: 1, hex: 0.95, prism: 0.72, star: 0.62, gem: 0.62 };
const FOOT = { cube: 0.24, sphere: 0.2, hex: 0.22, prism: 0.3, star: 0.3, gem: 0.12 };

function add(g, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  g.add(m);
  return m;
}

const HEAD = {
  leafcap(g, b, it) {
    add(g, dome(0.34), mat(it.color), 0, b.top - 0.08, 0);
    add(g, disc(0.42, 0.04), mat('#4e9a36'), 0, b.top - 0.07, -0.08);
    add(g, cone(0.07, 0.2, 6), mat('#8fd16a'), 0.05, b.top + 0.3, 0, 0, 0, -0.5);
  },
  ironhelm(g, b, it) {
    add(g, dome(0.44), mat(it.color, 'metal'), 0, b.top - 0.18, 0);
    add(g, box(0.07, 0.16, 0.56), mat('#d64545'), 0, b.top + 0.24, 0);
  },
  sagehood(g, b, it) {
    add(g, cone(0.42, 0.62), mat(it.color), 0, b.top + 0.2, 0.02);
    add(g, ball(0.07), mat('#ffd23f', 'gem'), 0, b.top + 0.52, 0.02);
  },
  titancrown(g, b, it) {
    const gold = mat(it.color, 'metal');
    add(g, tube(0.3, 0.14), mat(it.color, 'band'), 0, b.top + 0.02, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(g, cone(0.06, 0.16, 4), gold, Math.sin(a) * 0.3, b.top + 0.17, Math.cos(a) * 0.3);
    }
    add(g, ball(0.05), mat('#ff2e63', 'gem'), 0, b.top + 0.02, -0.31);
  },
};

const BODY = {
  vest(g, b, it) {
    const w = b.w * 0.72 * WAIST[b.shape], h = b.chest - b.bottom - 0.12, y = b.chest - h / 2;
    add(g, box(w, h, 0.05), mat(it.color), 0, y, b.front - 0.03);
    add(g, box(w, h, 0.05), mat(it.color), 0, y, b.back + 0.03);
    add(g, box(0.05, h * 0.9, 0.05), mat('#6b4a2a'), 0, y, b.front - 0.06);
  },
  plating(g, b, it) {
    const m = mat(it.color, 'metal'), w = b.w * 0.76 * WAIST[b.shape], h = b.chest - b.bottom - 0.1, y = b.chest - h / 2;
    add(g, box(w, h, 0.07), m, 0, y, b.front - 0.04);
    add(g, box(w, h, 0.07), m, 0, y, b.back + 0.04);
    for (const s of [-1, 1]) add(g, ball(0.12), m, s * (w / 2 + 0.04), 0.14, 0);
  },
  cloak(g, b, it) {
    const w = b.w * 0.8 * WAIST[b.shape], h = (b.top - b.bottom) * 0.78;
    add(g, box(w, h, 0.04), mat(it.color), 0, b.top * 0.45 - h / 2, b.back + 0.07, 0.12);
    add(g, box(w * 0.8, 0.08, 0.1), mat('#8a6fb0'), 0, b.top * 0.45, b.back + 0.03);
  },
};

// hands float at both sides, cartoon style
const hands = (g, b, material, size = 0.12) => [-1, 1].map((s) => add(g, ball(size), material, s * (b.w * 0.5 * WAIST[b.shape] + 0.16), -0.12, -0.02));
const HAND = {
  powerring(g, b, it) {
    const [, right] = hands(g, b, mat('#ffffff'));
    const r = add(g, ring(0.1, 0.03), mat(it.color, 'metal'), right.position.x, right.position.y, right.position.z, Math.PI / 2);
    add(g, ball(0.045), mat(it.color, 'gem'), r.position.x, r.position.y + 0.12, r.position.z);
  },
  gauntlet(g, b, it) {
    for (const h of hands(g, b, mat(it.color, 'metal'), 0.13)) add(g, disc(0.12, 0.1), mat('#6b7785', 'metal'), h.position.x, h.position.y + 0.12, h.position.z);
  },
  quickgloves(g, b, it) {
    for (const h of hands(g, b, mat(it.color), 0.12)) add(g, ring(0.1, 0.03), mat('#ffffff'), h.position.x, h.position.y + 0.08, h.position.z, Math.PI / 2);
  },
};

const FEET = {
  boot(g, b, it, kind = 'cloth', extra) {
    for (const s of [-1, 1]) {
      const x = s * FOOT[b.shape];
      // the toes poke out in front of the shape so the boots show
      add(g, box(0.22, 0.18, 0.34), mat(it.color, kind), x, b.bottom + 0.07, b.front + 0.1);
      extra?.(x);
    }
  },
  swiftboots(g, b, it) { FEET.boot(g, b, it, 'cloth', (x) => add(g, box(0.04, 0.12, 0.14), mat('#ffffff'), x + Math.sign(x) * 0.12, b.bottom + 0.1, b.front + 0.2, 0.3)); },
  springboots(g, b, it) { FEET.boot(g, b, it, 'cloth', (x) => add(g, ring(0.07, 0.025), mat('#c0c8d0', 'metal'), x, b.bottom + 0.15, b.front - 0.02)); },
  greaves(g, b, it) { FEET.boot(g, b, it, 'metal', (x) => add(g, box(0.24, 0.08, 0.06), mat('#6b7785', 'metal'), x, b.bottom + 0.17, b.front - 0.08)); },
};

const strap = (g, b, color) => {
  const y = Math.min(-0.2, b.chest - 0.12), w = b.w * WAIST[b.shape] + 0.06, d = b.back - b.front + 0.06, m = mat(color), t = 0.11;
  if (b.shape === 'sphere') { add(g, ring(Math.sqrt(0.36 - y * y) + 0.01, 0.045), m, 0, y, 0, Math.PI / 2); return { y, front: -Math.sqrt(0.36 - y * y) - 0.05 }; }
  add(g, box(w, t, 0.04), m, 0, y, b.front - 0.02);
  add(g, box(w, t, 0.04), m, 0, y, b.back + 0.02);
  for (const s of [-1, 1]) add(g, box(0.04, t, d), m, s * w / 2, y, (b.front + b.back) / 2);
  return { y, front: b.front - 0.05 };
};
const BELT = {
  hunterbelt(g, b, it) { const s = strap(g, b, it.color); add(g, box(0.16, 0.14, 0.04), mat('#ffd23f', 'metal'), 0, s.y, s.front); },
  luckycharm(g, b, it) {
    const s = strap(g, b, '#6b4a2a');
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) add(g, ball(0.05), mat(it.color), dx * 0.05, s.y + dy * 0.05, s.front);
  },
  heartstone(g, b, it) { const s = strap(g, b, '#3c2f4a'); add(g, geo('oct', () => new THREE.OctahedronGeometry(0.09)), mat(it.color, 'gem'), 0, s.y, s.front - 0.02); },
};
HEAD.stonehelm = HEAD.ironhelm; // crafted gear looks like its shop cousins, in its own colour
BODY.logvest = BODY.vest;
const BUILDERS = { head: HEAD, body: BODY, hand: HAND, feet: FEET, belt: BELT };

// Build a group with every worn item for this shape. bbox is the piece geometry's bounding box.
export function buildGear(equip, shape, bbox) {
  const g = new THREE.Group();
  g.name = 'gear';
  // chest: the line just under the eyes, so vests and belts never cover them
  const b = { shape, chest: (shape === 'prism' ? -0.14 : 0.1) - 0.12, top: bbox.max.y, bottom: bbox.min.y, w: bbox.max.x - bbox.min.x, front: bbox.min.z, back: bbox.max.z };
  for (const [slot, id] of Object.entries(equip || {})) {
    const it = id && ITEMS[id], make = it && BUILDERS[slot]?.[id];
    if (make) make(g, b, it);
  }
  return g;
}
