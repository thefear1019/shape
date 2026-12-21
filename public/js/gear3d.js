// Worn equipment drawn on the player's piece: hats, vests and capes, gloves, boots and belts.
// The piece faces -z; everything here is built around its bounding box.
import * as THREE from 'three';
import { ITEMS, OUTFITS, CARS } from './items.js';
import { R } from './shapes.js';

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

// ---------- outfits: hats, face things, neck things and things on your back (just for looks) ----------
const band = (g, b, y, color, t = 0.1, kind = 'cloth') => { // a band around the shape at height y; returns the front z there
  const m = mat(color, kind);
  if (b.shape === 'sphere') { const rr = Math.sqrt(Math.max(0.02, R * R - y * y)); add(g, ring(rr + 0.01, t / 2), m, 0, y, 0, Math.PI / 2); return -rr - 0.03; }
  const w = b.w * WAIST[b.shape] + 0.06, d = b.back - b.front + 0.06;
  add(g, box(w, t, 0.04), m, 0, y, b.front - 0.02);
  add(g, box(w, t, 0.04), m, 0, y, b.back + 0.02);
  for (const s of [-1, 1]) add(g, box(0.04, t, d), m, s * w / 2, y, (b.front + b.back) / 2);
  return b.front - 0.05;
};
const frontAt = (b, x, y) => (b.shape === 'sphere' ? -Math.sqrt(Math.max(0.01, R * R - x * x - y * y)) : b.front);
const WEAR = {
  hat: {
    tophat(g, b, it) {
      add(g, disc(0.4, 0.04), mat(it.color), 0, b.top - 0.04, 0);
      add(g, disc(0.25, 0.44), mat(it.color), 0, b.top + 0.18, 0);
      add(g, disc(0.255, 0.08), mat('#d62828'), 0, b.top + 0.02, 0);
    },
    partyhat(g, b, it) {
      const h = add(g, cone(0.22, 0.56, 16), mat(it.color), 0.04, b.top + 0.2, 0, 0, 0, -0.18);
      add(g, ball(0.08), mat('#ffd23f'), h.position.x + 0.05, b.top + 0.48, 0);
      add(g, ring(0.2, 0.025), mat('#ffd23f'), 0.02, b.top + 0.02, 0, Math.PI / 2);
    },
    beanie(g, b, it) {
      add(g, dome(0.36), mat(it.color), 0, b.top - 0.12, 0);
      add(g, tube(0.365, 0.12), mat('#ffffff'), 0, b.top - 0.08, 0);
      add(g, ball(0.11), mat('#ffffff'), 0, b.top + 0.26, 0);
    },
    sunhat(g, b, it) {
      add(g, disc(0.58, 0.03), mat(it.color), 0, b.top - 0.02, 0);
      add(g, dome(0.28), mat(it.color), 0, b.top - 0.02, 0);
      add(g, tube(0.285, 0.07), mat('#ff5a5f'), 0, b.top + 0.02, 0);
    },
    flowercrown(g, b, it) {
      add(g, ring(0.3, 0.035), mat(it.color), 0, b.top + 0.0, 0, Math.PI / 2);
      const cols = ['#ff4fa3', '#ffd23f', '#ffffff', '#ff8fa3', '#9b5de5', '#ffd23f', '#ff4fa3'];
      cols.forEach((c, i) => { const a = (i / cols.length) * Math.PI * 2; add(g, ball(0.075), mat(c), Math.sin(a) * 0.3, b.top + 0.04, Math.cos(a) * 0.3); });
    },
    ranchhat(g, b, it) {
      const brim = add(g, disc(0.52, 0.035), mat(it.color), 0, b.top - 0.02, 0); brim.scale.set(1, 1, 0.85);
      const crown = add(g, dome(0.27), mat(it.color), 0, b.top - 0.02, 0); crown.scale.y = 1.35;
      add(g, tube(0.275, 0.06), mat('#3c2f1e'), 0, b.top + 0.03, 0);
    },
  },
  face: {
    shades(g, b, it) {
      const m = mat(it.color, 'metal');
      for (const s of [-1, 1]) add(g, box(0.22, 0.13, 0.03), m, s * 0.19, b.eyeY, frontAt(b, s * 0.19, b.eyeY) - 0.1);
      add(g, box(0.18, 0.035, 0.03), m, 0, b.eyeY + 0.03, frontAt(b, 0, b.eyeY) - 0.1);
    },
    specs(g, b, it) {
      const m = mat(it.color, 'metal');
      for (const s of [-1, 1]) add(g, ring(0.105, 0.016), m, s * 0.19, b.eyeY, frontAt(b, s * 0.19, b.eyeY) - 0.09);
      add(g, box(0.14, 0.025, 0.02), m, 0, b.eyeY + 0.02, frontAt(b, 0, b.eyeY) - 0.09);
    },
    heromask(g, b, it) {
      add(g, box(0.66, 0.2, 0.03), mat(it.color), 0, b.eyeY, frontAt(b, 0, b.eyeY) - 0.01);
      band(g, b, b.eyeY + 0.02, it.color, 0.06);
    },
  },
  neck: {
    bowtie(g, b, it) {
      const y = b.neckY, z = frontAt(b, 0, y) - 0.05, m = mat(it.color);
      for (const s of [-1, 1]) add(g, cone(0.09, 0.17, 4), m, s * 0.085, y, z, 0, 0, s * Math.PI / 2);
      add(g, ball(0.05), m, 0, y, z - 0.01);
    },
    scarf(g, b, it) {
      const z = band(g, b, b.neckY, it.color, 0.13);
      add(g, box(0.14, 0.4, 0.05), mat(it.color), 0.14, b.neckY - 0.2, z, 0.1, 0, 0.08);
      for (const dy of [-0.12, -0.3]) add(g, box(0.15, 0.04, 0.06), mat('#ffffff'), 0.15, b.neckY + dy, z - 0.01, 0.1, 0, 0.08);
    },
    goldchain(g, b, it) {
      const z = band(g, b, b.neckY, it.color, 0.04, 'metal');
      const st = add(g, geo('oct', () => new THREE.OctahedronGeometry(0.09)), mat(it.color, 'gem'), 0, b.neckY - 0.1, z - 0.02);
      st.scale.z = 0.5;
    },
  },
  back: {
    backpack(g, b, it) {
      add(g, box(0.5, 0.56, 0.24), mat(it.color), 0, -0.06, b.back + 0.13);
      add(g, box(0.52, 0.22, 0.26), mat('#ffffff'), 0, 0.13, b.back + 0.14);
      add(g, box(0.3, 0.16, 0.06), mat('#ffd23f'), 0, -0.18, b.back + 0.26);
    },
    herocape(g, b, it) {
      const w = b.w * 0.86 * WAIST[b.shape], h = (b.top - b.bottom) * 0.85;
      const c = add(g, box(w, h, 0.04), mat(it.color), 0, b.neckY - h / 2 + 0.05, b.back + 0.1, 0.16); c.name = 'cape';
      for (const s of [-1, 1]) add(g, ball(0.06), mat('#ffd23f', 'metal'), s * w * 0.4, b.neckY, b.back + 0.04);
    },
    wings(g, b, it) {
      const m = new THREE.MeshStandardMaterial({ color: it.color, transparent: true, opacity: 0.7, roughness: 0.2, emissive: it.color, emissiveIntensity: 0.25, side: THREE.DoubleSide });
      m.userData.keep = true;
      for (const s of [-1, 1]) for (const [dy, sc] of [[0.12, 1], [-0.18, 0.7]]) {
        const w = add(g, ball(0.3), m, s * 0.32, dy, b.back + 0.12, 0, s * 0.5, s * 0.5);
        w.scale.set(1.1 * sc, 0.55 * sc, 0.08);
      }
    },
  },
};
// Build a group with every outfit piece worn (wear: slot -> outfit id).
export function buildOutfit(wear, shape, bbox) {
  const g = new THREE.Group();
  g.name = 'outfit';
  const eyeY = shape === 'prism' ? -0.14 : 0.1;
  const b = { shape, top: bbox.max.y, bottom: bbox.min.y, w: bbox.max.x - bbox.min.x, front: bbox.min.z, back: bbox.max.z, eyeY, neckY: eyeY - 0.24 };
  for (const [slot, id] of Object.entries(wear || {})) {
    const it = id && OUTFITS[id], make = it && WEAR[slot]?.[id];
    if (make) make(g, b, it);
  }
  return g;
}

// ---------- cars: you sit in the middle, the car is built around you. y 0 is the ground ----------
export const CAR_LIFT = 0.3; // how far a driver sits above the ground
export function buildCar(id) {
  const it = CARS[id], g = new THREE.Group();
  g.name = 'car';
  if (!it) return g;
  const body = mat(it.color), dark = mat('#2b2f3a'), chrome = mat('#d8dee6', 'metal'), lamp = mat('#fff1a8', 'gem'), red = mat('#ff2e63', 'gem');
  const wheels = (x, z, r = 0.3) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = add(g, disc(r, 0.2), dark, sx * x, r, sz * z, 0, 0, Math.PI / 2); add(g, disc(r * 0.45, 0.22), chrome, w.position.x, r, w.position.z, 0, 0, Math.PI / 2); } };
  const lights = (z, y = 0.45, x = 0.45) => { for (const s of [-1, 1]) { add(g, box(0.18, 0.1, 0.04), lamp, s * x, y, z); add(g, box(0.16, 0.09, 0.04), red, s * x, y, -z); } };
  if (id === 'cruiser') {
    add(g, box(1.6, 0.5, 2.3), body, 0, 0.5, 0);
    add(g, box(1.62, 0.12, 0.3), chrome, 0, 0.32, -1.2);
    add(g, box(1.62, 0.12, 0.3), chrome, 0, 0.32, 1.2);
    for (const s of [-1, 1]) add(g, box(0.06, 0.6, 0.06), dark, s * 0.75, 1.05, -0.55);
    add(g, box(1.56, 0.06, 0.06), dark, 0, 1.35, -0.55);
    add(g, disc(0.3, 0.16), dark, 0, 0.9, 1.2, Math.PI / 2); // a spare wheel on the back
    wheels(0.82, 0.78, 0.32); lights(-1.16, 0.55, 0.5);
  } else if (id === 'buggy') {
    const sh = add(g, ball(1), body, 0, 0.55, 0); sh.scale.set(0.85, 0.36, 1.2);
    add(g, ring(0.62, 0.06), mat('#ffffff'), 0, 0.82, 0, Math.PI / 2);
    for (const s of [-1, 1]) add(g, ball(0.14), lamp, s * 0.4, 0.62, -1.08);
    wheels(0.78, 0.72, 0.3);
  } else if (id === 'wedge') {
    add(g, box(1.45, 0.34, 2.1), body, 0, 0.42, 0.1);
    add(g, box(1.45, 0.22, 0.95), body, 0, 0.38, -1.25, -0.28); // a sloping nose
    add(g, box(1.0, 0.3, 0.5), mat('#bfe6ff', 'gem'), 0, 0.72, -0.45, -0.5); // the windscreen
    add(g, box(1.5, 0.06, 0.34), dark, 0, 1.0, 1.08);
    for (const s of [-1, 1]) add(g, box(0.06, 0.42, 0.08), dark, s * 0.6, 0.78, 1.08);
    add(g, box(0.3, 0.36, 2.2), mat('#ffffff'), 0, 0.43, 0.1).scale.set(1, 1.02, 1);
    wheels(0.76, 0.75, 0.28); lights(-0.95, 0.5, 0.5);
  } else { // rocket
    add(g, box(1.3, 0.3, 2.0), body, 0, 0.38, 0);
    const nose = add(g, cone(0.5, 0.7, 12), body, 0, 0.38, -1.3, -Math.PI / 2); nose.scale.set(1, 1, 0.6);
    for (const s of [-1, 1]) { const fin = add(g, cone(0.32, 0.6, 5), mat('#ffd23f', 'metal'), s * 0.72, 0.6, 0.75, 0, 0, s * 0.6); fin.scale.z = 0.25; }
    for (const s of [-1, 1]) {
      add(g, disc(0.16, 0.5), chrome, s * 0.35, 0.5, 1.1, Math.PI / 2);
      const fl = add(g, cone(0.14, 0.5, 10), mat('#ff8c42', 'gem'), s * 0.35, 0.5, 1.55, Math.PI / 2); fl.name = 'flame';
    }
    wheels(0.7, 0.72, 0.26);
  }
  g.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
  return g;
}
