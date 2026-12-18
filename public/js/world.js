// Voxel "floating island" scenery: grass-topped dirt blocks, stone paths, round trees,
// clouds and butterflies. Everything repeated is drawn with InstancedMesh so long
// stages stay fast. Shared textures/materials are flagged `keep` so clearing a stage
// doesn't dispose them.
import * as THREE from 'three';

// Deterministic 0..1 hash for per-block variation.
export function hash(a, b, c = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- pixel textures ----------
function tex(draw, size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData.keep = true;
  return t;
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function speckle(g, x0, y0, w, h, base, shades, amount = 0.4, px = 2) {
  g.fillStyle = base; g.fillRect(x0, y0, w, h);
  for (let i = 0; i < (w * h * amount) / (px * px); i++) {
    g.fillStyle = pick(shades);
    g.fillRect(x0 + Math.floor(Math.random() * (w / px)) * px, y0 + Math.floor(Math.random() * (h / px)) * px, px, px);
  }
}
const GREEN = ['#3fa632', '#55bf43', '#48b238', '#5fc94b'];
const DIRT = ['#7a4e2b', '#9a6a3f', '#6e4526', '#a87648'];

const grassTop = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#4cb83c', GREEN, 0.5);
  for (let i = 0; i < 3; i++) { // tiny flowers
    const x = 2 + Math.floor(Math.random() * 13) * 2, y = 2 + Math.floor(Math.random() * 13) * 2;
    g.fillStyle = pick(['#ffffff', '#ffe066', '#ff9ecb']); g.fillRect(x, y, 2, 2);
  }
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s);
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, s - 2, s, 2); g.fillRect(s - 2, 0, 2, s);
});
const grassSide = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#8a5a33', DIRT, 0.45);
  speckle(g, 0, 0, s, 8, '#4cb83c', GREEN, 0.5);
  for (let x = 0; x < s; x += 2) { g.fillStyle = pick(GREEN); g.fillRect(x, 8, 2, Math.floor(Math.random() * 3) * 2); }
});
const dirt = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#86562f', DIRT, 0.5);
  g.fillStyle = '#5e3b20'; for (let i = 0; i < 3; i++) g.fillRect(Math.floor(Math.random() * 15) * 2, Math.floor(Math.random() * 15) * 2, 4, 2);
});
const stoneTop = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#b9b3a7', ['#aaa498', '#c6c0b4', '#a39d91'], 0.4);
  g.fillStyle = '#8d877c';
  g.fillRect(0, 15, s, 2); g.fillRect(15, 0, 2, 15); g.fillRect(7, 17, 2, 15); g.fillRect(23, 17, 2, 15);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, s, 2);
});
const stoneSide = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#9e988c', ['#8f897e', '#aaa498', '#857f74'], 0.45);
  g.fillStyle = '#7b7569'; g.fillRect(0, 10, s, 2); g.fillRect(0, 22, s, 2);
});
const goldTop = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#ffcf3f', ['#ffd95e', '#f5c22c', '#ffe27a'], 0.35);
  g.strokeStyle = '#fff3b0'; g.lineWidth = 2; g.strokeRect(3, 3, s - 6, s - 6);
});
const blockTex = () => tex((g, s) => { // light block for shape walls (tinted per shape)
  speckle(g, 0, 0, s, s, '#efefef', ['#e6e6e6', '#f7f7f7', '#e0e0e0'], 0.3);
  g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(0, 0, s, 3); g.fillRect(0, 0, 3, s);
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, s - 3, s, 3); g.fillRect(s - 3, 0, 3, s);
});
const crateTex = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#c98a4b', ['#b97b3e', '#d6995a', '#bf8245'], 0.35);
  g.fillStyle = '#8a5629';
  g.fillRect(0, 0, s, 3); g.fillRect(0, s - 3, s, 3); g.fillRect(0, 0, 3, s); g.fillRect(s - 3, 0, 3, s);
  for (let i = 0; i < s; i += 2) { g.fillRect(i, i, 3, 3); }
});

// ---------- shared materials ----------
let M = null;
const keep = (m) => { m.userData.keep = true; return m; };
export function mats() {
  if (M) return M;
  const std = (o) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }));
  const gTop = std({ map: grassTop() }), gSide = std({ map: grassSide() }), d = std({ map: dirt() });
  const sTop = std({ map: stoneTop() }), sSide = std({ map: stoneSide() });
  const gold = std({ map: goldTop(), emissive: '#ffb703', emissiveIntensity: 0.35, roughness: 0.5 });
  M = {
    grass: [gSide, gSide, gTop, d, gSide, gSide],
    dirt: d,
    stone: [sSide, sSide, sTop, d, sSide, sSide],
    gold: [gold, gold, gold, d, gold, gold],
    trunk: std({ color: '#7a4a28' }),
    leaf: std({ color: '#ffffff', flatShading: true, roughness: 0.8 }),
    rock: std({ color: '#9b958a', flatShading: true }),
    cloud: std({ color: '#ffffff', flatShading: true, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25 }),
    crate: std({ map: crateTex(), roughness: 0.7 }),
    blockTex: blockTex(),
  };
  return M;
}

const keepGeo = (g) => { g.userData.keep = true; return g; };
const UNIT = keepGeo(new THREE.BoxGeometry(1, 1, 1));
const TRUNK = keepGeo(new THREE.BoxGeometry(0.28, 1, 0.28).translate(0, 0.5, 0));
const BLOB = keepGeo(new THREE.IcosahedronGeometry(0.6, 1));
const PUFF = keepGeo(new THREE.IcosahedronGeometry(1, 1));
const ROCK = keepGeo(new THREE.DodecahedronGeometry(0.35, 0));

// ---------- instanced batches ----------
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

function instanced(geo, mat, items, parent, { cast = false, receive = true } = {}) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    q.setFromEuler(new THREE.Euler(it.rx || 0, it.ry || 0, it.rz || 0));
    m4.compose(v.set(it.x, it.y, it.z), q, sc.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1));
    im.setMatrixAt(i, m4);
    im.setColorAt(i, it.c ? col.set(it.c) : col.setRGB(it.t ?? 1, it.t ?? 1, it.t ?? 1));
  });
  im.castShadow = cast;
  im.receiveShadow = receive;
  parent.add(im);
  return im;
}

// Collects blocks, trees, rocks and clouds, then builds a few InstancedMeshes.
export class Scenery {
  constructor() { this.blocks = {}; this.trees = []; this.rocks = []; this.clouds = []; }
  block(type, x, y, z, t = 1) { (this.blocks[type] ||= []).push({ x, y, z, t }); }
  // a column: top block at y (centre), then `depth` dirt blocks under it
  column(type, x, y, z, depth, k = 0) {
    this.block(type, x, y, z, 0.92 + hash(x * 7, z * 3, k) * 0.14);
    for (let d = 1; d <= depth; d++) this.block('dirt', x, y - d, z, 0.82 + hash(x, z, d + k) * 0.2);
  }
  tree(x, y, z, s = 1) { this.trees.push({ x, y, z, s }); }
  rock(x, y, z, s = 1) { this.rocks.push({ x, y: y + 0.15 * s, z, s, ry: Math.random() * 6 }); }
  cloud(x, y, z, s = 1) { this.clouds.push({ x, y, z, s }); }

  // small round floating island with an optional tree
  island(cx, cy, cz, r, withTree = true) {
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      const d = Math.hypot(x, z);
      if (d > r + 0.3) continue;
      this.column('grass', cx + x, cy, cz + z, Math.max(1, Math.round((r - d) * 1.4 + 1)));
    }
    if (withTree) this.tree(cx, cy + 0.5, cz, 0.9 + Math.random() * 0.5);
    if (r > 1 && Math.random() < 0.7) this.rock(cx + 1, cy + 0.5, cz - 1, 0.8);
  }

  build(parent) {
    const m = mats();
    for (const [type, items] of Object.entries(this.blocks)) instanced(UNIT, m[type], items, parent);
    instanced(TRUNK, m.trunk, this.trees.map((t) => ({ x: t.x, y: t.y, z: t.z, sx: t.s, sy: t.s * 0.9, sz: t.s })), parent, { cast: true });
    const leaves = [];
    for (const t of this.trees) {
      const c = ['#3fae3a', '#4cbb41', '#36a033', '#5cc94a'][Math.floor(hash(t.x * 5, t.z * 5) * 4)];
      leaves.push({ x: t.x, y: t.y + 1.25 * t.s, z: t.z, s: t.s * 1.05, c, ry: t.x });
      leaves.push({ x: t.x + 0.3 * t.s, y: t.y + 1.0 * t.s, z: t.z + 0.2 * t.s, s: t.s * 0.75, c, ry: t.z });
      leaves.push({ x: t.x - 0.28 * t.s, y: t.y + 1.05 * t.s, z: t.z - 0.22 * t.s, s: t.s * 0.7, c });
    }
    instanced(BLOB, m.leaf, leaves, parent, { cast: true });
    instanced(ROCK, m.rock, this.rocks, parent, { cast: true });
    const puffs = [];
    for (const c of this.clouds) {
      for (let i = 0; i < 5; i++) {
        puffs.push({ x: c.x + (i - 2) * 1.1 * c.s, y: c.y + (i % 2) * 0.35 * c.s, z: c.z + hash(i, c.x | 0) * c.s,
          s: c.s * (i === 2 ? 1.5 : 0.9 + hash(i, c.z | 0) * 0.4) });
      }
    }
    instanced(PUFF, m.cloud, puffs, parent, { receive: false });
  }
}

// Builds the stage's floating track, ledges with trees beside it, distant islands and clouds.
export function buildStageScenery(st, parent) {
  const sc = new Scenery();
  const ncol = Math.ceil(st.width), half = (ncol - 1) / 2;
  const inGap = (k) => st.gaps.some((g) => k + 0.5 > g.s0 && k + 0.5 < g.s1);
  const nearGate = (k) => st.gates.some((g) => Math.abs(g.s - k) < 3.5);

  for (let k = -8; k < st.length + 10; k++) {
    if (inGap(k)) continue;
    const z = -(k + 0.5);
    for (let c = 0; c < ncol; c++) {
      const x = c - half;
      const finish = k >= Math.floor(st.length) - 1 && k <= Math.floor(st.length) + 1;
      const start = k >= -2 && k <= 1;
      const path = hash(Math.floor(k / 3), Math.floor(c / 2), 3) < 0.13;
      const edge = Math.min(c, ncol - 1 - c);
      const depth = Math.min(6, 1 + Math.floor(edge * 1.3 + hash(k, c, 7) * 2.2));
      sc.column(finish ? 'gold' : start || path ? 'stone' : 'grass', x, -0.5, z, depth, k);
    }
  }

  // grassy ledges beside the track (some raised), with trees and rocks
  let seed = st.index * 977 + 13;
  const rnd = () => hash(seed++, 91, 7);
  for (let k = 2; k < st.length; k += 3 + Math.floor(rnd() * 4)) {
    for (const side of [-1, 1]) {
      if (rnd() > 0.6 || nearGate(k)) continue;
      const w = 1 + Math.floor(rnd() * 3), len = 2 + Math.floor(rnd() * 4), up = rnd() < 0.4 ? 1 : 0;
      for (let i = 0; i < w; i++) for (let j = 0; j < len; j++) {
        if (nearGate(k + j)) continue;
        const x = side * ((ncol + 1) / 2 + i);
        sc.column('grass', x, up - 0.5, -(k + j + 0.5), 2 + up + Math.floor(rnd() * 2), k);
        if (i === w - 1 && j === 1 && rnd() < 0.75) sc.tree(x, up, -(k + j + 0.5), 0.8 + rnd() * 0.6);
        else if (rnd() < 0.08) sc.rock(x, up, -(k + j + 0.5), 0.6 + rnd() * 0.6);
      }
    }
  }

  // distant floating islands and clouds
  for (let s = -20; s < st.length + 80; s += 14 + rnd() * 14) {
    const side = rnd() < 0.5 ? -1 : 1;
    sc.island(Math.round(side * (st.width / 2 + 9 + rnd() * 22)), Math.round(-6 + rnd() * 10), -Math.round(s), 1 + Math.floor(rnd() * 3));
  }
  for (let s = -30; s < st.length + 120; s += 10 + rnd() * 12) {
    const side = rnd() < 0.5 ? -1 : 1;
    sc.cloud(side * (6 + rnd() * 40), -14 + rnd() * 26 * (rnd() < 0.5 ? 1 : -0.3), -s, 1 + rnd() * 1.6);
  }
  sc.build(parent);
}

// Menu backdrop: a little island with the player's shape on top.
export function buildShowroomScenery(parent) {
  const sc = new Scenery();
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const d = Math.hypot(x, z);
    if (d > 3.4) continue;
    const top = d < 1.2 ? 'stone' : 'grass';
    sc.column(top, x, -0.5, z, Math.max(1, Math.round((3.4 - d) * 1.5)), 5);
  }
  sc.tree(-2.6, 0, -2.2, 1.3); sc.tree(2.6, 0, -1.6, 1);
  sc.rock(2, 0, 2, 0.9); sc.rock(-2.2, 0, 1.6, 0.6);
  const spots = [[-14, 2, -12, 2], [15, -4, -8, 3], [9, 6, -20, 1], [-12, -8, 6, 2], [18, 3, 10, 2], [-20, 4, -2, 1], [4, -9, 14, 2]];
  for (const [x, y, z, r] of spots) sc.island(x, y, z, r);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sc.cloud(Math.cos(a) * (22 + (i % 3) * 6), -10 + (i % 4) * 7, Math.sin(a) * (22 + (i % 3) * 6), 1.2 + (i % 3) * 0.5);
  }
  sc.build(parent);
}

// ---------- butterflies ----------
const WING = keepGeo(new THREE.CircleGeometry(0.08, 8).scale(1, 0.75, 1).translate(0.08, 0, 0));
export class Butterflies {
  constructor(parent, n = 10) {
    this.list = [];
    const colors = ['#fff1a8', '#ffffff', '#ffd23f', '#ffb3d9'];
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide });
      const l = new THREE.Mesh(WING, mat), r = new THREE.Mesh(WING, mat);
      r.scale.x = -1;
      g.add(l, r);
      parent.add(g);
      this.list.push({ g, l, r, home: new THREE.Vector3(), phase: Math.random() * 10, speed: 0.6 + Math.random() * 0.6, placed: false });
    }
  }
  // keep butterflies around `center`; area = half-width of the zone
  update(dt, t, center, area, ahead = 0) {
    for (const b of this.list) {
      if (!b.placed || b.home.z > center.z + 6 || b.home.z < center.z - ahead - area * 2) {
        b.home.set(center.x + (Math.random() - 0.5) * area * 2, 0.6 + Math.random() * 1.6, center.z - Math.random() * (ahead + area));
        b.placed = true;
        b.g.position.copy(b.home);
      }
      const p = b.phase + t * b.speed;
      b.g.position.set(b.home.x + Math.sin(p) * 1.2, b.home.y + Math.sin(p * 2.3) * 0.4, b.home.z + Math.cos(p * 0.8) * 1.2);
      b.g.rotation.y = -p;
      const flap = Math.sin(t * 22 + b.phase) * 1.1;
      b.l.rotation.y = flap; b.r.rotation.y = -flap;
    }
  }
}
