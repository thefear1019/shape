// Voxel "floating island" scenery: grass-topped dirt blocks, stone paths, round trees,
// clouds and butterflies. Everything repeated is drawn with InstancedMesh so long
// stages stay fast. Shared textures/materials are flagged `keep` so clearing a stage
// doesn't dispose them.
import * as THREE from 'three';
import { CELL, WALL, SHRINES, HEIGHT, TOWNS } from './stages.js';
import { pieceGeometry, outlinePoints } from './shapes.js';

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
const crackTex = () => tex((g, s) => {
  speckle(g, 0, 0, s, s, '#a39d91', ['#958f84', '#b0aa9e', '#8b857a'], 0.45);
  g.fillStyle = '#4a4540';
  for (const [x, y, w, h] of [[14, 2, 2, 6], [12, 8, 2, 5], [14, 13, 2, 4], [16, 16, 2, 6], [10, 17, 4, 2], [18, 22, 2, 7], [6, 19, 4, 2], [20, 10, 6, 2]]) g.fillRect(x, y, w, h);
});
const snowTop = () => tex((g, s) => { speckle(g, 0, 0, s, s, '#f4f8ff', ['#e6eefc', '#ffffff', '#dbe6f7'], 0.35); });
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
  const ck = std({ map: crackTex() }), snow = std({ map: snowTop() });
  M = {
    grass: [gSide, gSide, gTop, d, gSide, gSide],
    crack: [ck, ck, sTop, d, ck, ck],
    mtn: [sSide, sSide, sTop, sSide, sSide, sSide],
    snow: [sSide, sSide, snow, sSide, sSide, sSide],
    river: keep(new THREE.MeshStandardMaterial({ color: '#2f8fd8', transparent: true, opacity: 0.88, roughness: 0.1, metalness: 0.15 })),
    dirt: d,
    stone: [sSide, sSide, sTop, d, sSide, sSide],
    gold: [gold, gold, gold, d, gold, gold],
    trunk: std({ color: '#7a4a28' }),
    leaf: std({ color: '#ffffff', flatShading: true, roughness: 0.8 }),
    rock: std({ color: '#9b958a', flatShading: true }),
    cloud: std({ color: '#ffffff', flatShading: true, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25 }),
    water: keep(new THREE.MeshStandardMaterial({ color: '#3aa7e0', transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.1 })),
    crate: std({ map: crateTex(), roughness: 0.7 }),
    blockTex: blockTex(),
    tile: (() => { const b = std({ map: blockTex(), roughness: 0.7 }); const d2 = std({ map: dirt() }); return [b, b, b, d2, b, b]; })(),
    paint: std({ color: '#ffffff', roughness: 0.55 }),
    shine: std({ color: '#ffffff', roughness: 0.25, metalness: 0.2, emissive: '#222222' }),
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

function instanced(geo, mat, items, parent, { cast = false, receive = true, reg = null } = {}) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    if (it.id && reg) { if (!reg.has(it.id)) reg.set(it.id, []); reg.get(it.id).push([im, i]); }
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

// Same, split into square chunks so the parts of a big world that are off screen (or outside the
// shadow area) are skipped instead of drawn every frame.
const CHUNK = 24;
function chunked(geo, mat, items, parent, opts) {
  const parts = new Map();
  for (const it of items) {
    const k = Math.floor(it.x / CHUNK) + ',' + Math.floor(it.z / CHUNK);
    if (!parts.has(k)) parts.set(k, []);
    parts.get(k).push(it);
  }
  for (const list of parts.values()) instanced(geo, mat, list, parent, opts);
}
// Things on the map that can go away (chopped trees, broken rocks, opened secret hedges): their
// instances are found by id and shrunk to nothing.
export class Breakables {
  constructor() { this.reg = new Map(); }
  hide(id) {
    for (const [im, i] of this.reg.get(id) || []) { im.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); im.instanceMatrix.needsUpdate = true; }
    this.reg.delete(id);
  }
}

// Collects blocks, trees, rocks and clouds, then builds a few InstancedMeshes.
export class Scenery {
  // size: edge length of one block (1 for the menu island, CELL for level maps)
  constructor(size = 1) { this.size = size; this.blocks = {}; this.trees = []; this.rocks = []; this.clouds = []; this.boulders = []; }
  block(type, x, y, z, t = 1, id) { (this.blocks[type] ||= []).push({ x, y, z, t, s: this.size, id }); }
  // a column: top block at y (centre), then `depth` dirt blocks under it
  column(type, x, y, z, depth, k = 0) {
    this.block(type, x, y, z, 0.92 + hash(x * 7, z * 3, k) * 0.14);
    for (let d = 1; d <= depth; d++) this.block('dirt', x, y - d * this.size, z, 0.82 + hash(x, z, d + k) * 0.2);
  }
  tree(x, y, z, s = 1, id) { this.trees.push({ x, y, z, s, id }); }
  rock(x, y, z, s = 1) { this.rocks.push({ x, y: y + 0.15 * s, z, s, ry: Math.random() * 6 }); }
  cloud(x, y, z, s = 1) { this.clouds.push({ x, y, z, s }); }

  // small round floating island with an optional tree
  island(cx, cy, cz, r, withTree = true) {
    const k = this.size;
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
      const d = Math.hypot(x, z);
      if (d > r + 0.3) continue;
      this.column('grass', cx + x * k, cy, cz + z * k, Math.max(1, Math.round((r - d) * 1.4 + 1)));
    }
    if (withTree) this.tree(cx, cy + k / 2, cz, (0.9 + Math.random() * 0.5) * k);
    if (r > 1 && Math.random() < 0.7) this.rock(cx + k, cy + k / 2, cz - k, 0.8 * k);
  }

  build(parent, reg = null) {
    const m = mats();
    for (const [type, items] of Object.entries(this.blocks)) chunked(UNIT, m[type], items, parent, { reg });
    chunked(TRUNK, m.trunk, this.trees.map((t) => ({ x: t.x, y: t.y, z: t.z, sx: t.s, sy: t.s * 0.9, sz: t.s, id: t.id })), parent, { cast: true, reg });
    const leaves = [];
    for (const t of this.trees) {
      const c = ['#3fae3a', '#4cbb41', '#36a033', '#5cc94a'][Math.floor(hash(t.x * 5, t.z * 5) * 4)];
      leaves.push({ x: t.x, y: t.y + 1.25 * t.s, z: t.z, s: t.s * 1.05, c, ry: t.x, id: t.id });
      leaves.push({ x: t.x + 0.3 * t.s, y: t.y + 1.0 * t.s, z: t.z + 0.2 * t.s, s: t.s * 0.75, c, ry: t.z, id: t.id });
      leaves.push({ x: t.x - 0.28 * t.s, y: t.y + 1.05 * t.s, z: t.z - 0.22 * t.s, s: t.s * 0.7, c, id: t.id });
    }
    chunked(BLOB, m.leaf, leaves, parent, { cast: true, reg });
    chunked(ROCK, m.rock, [...this.rocks, ...this.boulders], parent, { cast: true, reg });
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

// Builds a level map as a floating voxel island: hedge walls, grass/stone floors,
// dirt underneath that gets deeper away from the edges, trees on some hedges,
// plus distant islands and clouds.
export function buildMapScenery(st, parent) {
  const sc = new Scenery(CELL), roof = new Scenery(CELL), brk = new Breakables(), town3d = [];
  // ground in a town's (or race course's) own colour: a light block, tinted, over dirt
  const under = st.def.cliff || 'dirt'; // what the ground is made of below the top (Shape Peak: mountain stone)
  const tinted = (x, y, z, depth, color, r, c) => {
    (sc.blocks.tile ||= []).push({ x, y, z, s: CELL, c: color.clone().offsetHSL(0, 0, (hash(r, c, 7) - 0.5) * 0.06) });
    for (let d = 1; d <= depth; d++) sc.block(under, x, y - d * CELL, z, 0.82 + hash(x, z, d) * 0.2);
  };
  const { W, H, at } = st;
  // distance (in cells) from the island edge, so the underside tapers like a floating rock
  const dist = Array.from({ length: H }, () => Array(W).fill(99));
  const q = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (at(r, c) === ' ') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => at(r + dr, c + dc) === ' ')) { dist[r][c] = 0; q.push([r, c]); }
  }
  while (q.length) {
    const [r, c] = q.shift();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (at(nr, nc) !== ' ' && dist[nr]?.[nc] > dist[r][c] + 1) { dist[nr][nc] = dist[r][c] + 1; q.push([nr, nc]); }
    }
  }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(r, c);
    if (ch === ' ') continue;
    const x = c * CELL, z = r * CELL;
    const depth = 1 + Math.min(4, dist[r][c] + (hash(r, c, 3) < 0.4 ? 1 : 0));
    const town = st.townShape?.(r, c);
    if (ch === WALL && town) {
      // town wall: painted blocks in the town's colour, topped with the town's shape
      const tc = new THREE.Color(TOWNS[town].color).lerp(new THREE.Color('#ffffff'), 0.55 + hash(r, c, 2) * 0.1);
      (sc.blocks.tile ||= []).push({ x, y: CELL / 2, z, s: CELL, c: tc });
      for (let d = 1; d <= depth + 1; d++) sc.block('dirt', x, CELL / 2 - d * CELL, z, 0.82 + hash(x, z, d) * 0.2);
      if ((r + c) % 2 === 0) town3d.push({ kind: 'cap', shape: town, x, z, c: TOWNS[town].color });
    } else if (ch === WALL) {
      sc.column('grass', x, CELL / 2, z, depth + 1, r * 31 + c);
      // trees on hedges at the island's far/side edges (never facing the camera, so they don't hide you)
      const h = hash(r, c, 11);
      const edge = at(r - 1, c) === ' ' || at(r, c - 1) === ' ' || at(r, c + 1) === ' ';
      if (st.def.room) { /* a room inside a house: no trees or rocks on its walls */ }
      else if (edge && at(r + 1, c) !== ' ' && h < 0.4) sc.tree(x, CELL, z, 1.3 + hash(r, c, 5) * 0.5);
      else if (h < 0.08) sc.rock(x, CELL, z, 0.9 + hash(r, c, 6) * 0.5);
    } else if (ch === '~') {
      (sc.blocks.water ||= []).push({ x, y: -0.45, z, sx: CELL, sy: 0.5, sz: CELL });
      sc.column('dirt', x, -CELL / 2 - CELL * 0.5, z, depth - 1, r * 31 + c);
    } else if (ch === 'w') {
      // river: deeper, faster water
      (sc.blocks.river ||= []).push({ x, y: -0.6, z, sx: CELL, sy: 0.4, sz: CELL });
      sc.column('dirt', x, -CELL / 2 - CELL * 0.9, z, depth - 1, r * 31 + c);
    } else if (ch === 'm') {
      // mountain: a stack of stone, taller in the middle of a range, snow on the highest peaks
      let inner = 0;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (at(r + dr, c + dc) === 'm') inner++;
      const n = 1 + (inner >= 5 ? 1 : 0);
      sc.column('mtn', x, CELL / 2, z, depth + 1, r * 31 + c);
      for (let i = 1; i <= n; i++) sc.block(i === 2 && inner === 8 && hash(r, c, 9) < 0.6 ? 'snow' : 'mtn', x, CELL / 2 + i * CELL, z, 0.9 + hash(r, c, i) * 0.15);
    } else if (ch === 't') {
      // tunnel: stone floor, mountain overhead (the roof fades while you are inside)
      sc.column('stone', x, -CELL / 2, z, depth, r * 31 + c);
      roof.block('mtn', x, CELL * 1.5 + 0.4, z, 0.95);
      roof.block('mtn', x, CELL * 2.5 + 0.4, z, 0.9);
    } else if (ch === 'x') {
      sc.column('grass', x, -CELL / 2, z, depth, r * 31 + c);
      sc.block('crack', x, CELL / 2, z, 0.95 + hash(r, c, 2) * 0.1, 'b' + r + ',' + c);
    } else if (ch === 'q') {
      // secret passage: a hedge block over normal ground
      sc.column('grass', x, -CELL / 2, z, depth, r * 31 + c);
      sc.block('grass', x, CELL / 2, z, 0.92 + hash(x * 7, z * 3, r * 31 + c) * 0.14, 'b' + r + ',' + c);
    } else if (HEIGHT[ch] || st.height?.(r, c)) {
      // raised ground: a step of stone, or a grassy cliff (in a coloured town: its own ground colour)
      const h = st.height(r, c), tint = st.tintAt?.(r, c);
      // tall ground (a mountain's ledges) reaches down to the ledge below, so cliffs have no holes
      let low = h - (depth + 1) * CELL;
      if (st.def.levels) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(r + dr, c + dc) !== ' ') low = Math.min(low, st.height(r + dr, c + dc) - CELL);
      const n = Math.max(depth + 1, Math.ceil((h - low) / CELL));
      if (tint) tinted(x, h - CELL / 2, z, n, new THREE.Color(tint).offsetHSL(0, 0, st.def.levels ? (hash(r, c, 2) - 0.5) * 0.05 - Math.min(0.12, h * 0.002) : h < 1 ? -0.06 : -0.12), r, c);
      else sc.column(h < 1 ? 'stone' : 'grass', x, h - CELL / 2, z, n, r * 31 + c);
    } else {
      const top = ch === ',' || ch === 'S' || ch === 'U' || SHRINES[ch] ? 'stone' : ch === 'F' ? 'gold' : 'grass';
      const tint = top === 'grass' && st.tintAt?.(r, c);
      if (tint) tinted(x, -CELL / 2, z, depth, new THREE.Color(tint), r, c);
      else sc.column(top, x, -CELL / 2, z, depth, r * 31 + c);
      if (ch === 'k') town3d.push({ kind: 'crystal', x, z, h: hash(r, c, 3) });
      if (ch === 'T' && town) town3d.push({ kind: 'tree', shape: town, x, z, id: 'b' + r + ',' + c, h: hash(r, c, 5) });
      else if (ch === 'T') sc.tree(x, 0, z, 1.5 + hash(r, c, 5) * 0.4, 'b' + r + ',' + c);
      // houses and statues fill 2x2 blocks: one building on the top-left cell of each block
      if ((ch === 'R' || ch === 'Z') && town && at(r - 1, c) !== ch && at(r, c - 1) !== ch) town3d.push({ kind: ch === 'R' ? 'house' : 'statue', shape: town, x: x + CELL / 2, z: z + CELL / 2, c: TOWNS[town].color, h: hash(r, c, 9) });
      if (ch === 'L') town3d.push({ kind: 'shelf', x, z, r, c });
      if (ch === 'j') town3d.push({ kind: 'bench', x, z });
      if (ch === 'r') sc.boulders.push({ x, y: 0.75, z, s: 2.9 + hash(r, c, 4) * 0.5, ry: hash(r, c, 8) * 6, rx: hash(r, c, 7), id: 'b' + r + ',' + c });
    }
  }
  // distant islands and clouds around the map
  const cx = ((W - 1) * CELL) / 2, cz = ((H - 1) * CELL) / 2, rad = Math.max(W, H) * CELL * 0.75;
  for (let i = 0; i < (st.def.decor || st.def.room ? 0 : 12); i++) { // (Palm Island has its own sea and far island)
    const a = (i / 12) * Math.PI * 2 + hash(i, 1) * 0.4, d = rad + 8 + hash(i, 2) * 18;
    sc.island(Math.round(cx + Math.cos(a) * d), Math.round(-8 + hash(i, 3) * 10), Math.round(cz + Math.sin(a) * d), 1 + Math.floor(hash(i, 4) * 2));
  }
  for (let i = 0; i < (st.def.decor ? 0 : 16); i++) {
    const a = (i / 16) * Math.PI * 2, d = rad + hash(i, 7) * 30;
    sc.cloud(cx + Math.cos(a) * d, -16 + hash(i, 8) * 14, cz + Math.sin(a) * d, 1.5 + hash(i, 9) * 1.5);
  }
  sc.build(parent, brk.reg);
  if (town3d.length) buildTowns(town3d, parent, brk.reg);
  // tunnel roofs live in their own group with their own materials, so they can fade out
  const roofGroup = new THREE.Group(), m = mats(), fade = [...new Set(m.mtn)].map((x) => { const c = x.clone(); c.userData = {}; c.transparent = true; return c; });
  if (roof.blocks.mtn) chunked(UNIT, [fade[0], fade[0], fade[1] || fade[0], fade[0], fade[0], fade[0]], roof.blocks.mtn, roofGroup);
  parent.add(roofGroup);
  brk.roof = { group: roofGroup, mats: fade, a: 1 };
  return brk;
}

// ---------- Shapetown: every town is built from its own shape ----------
const townGeo = {};
const tg = (k, make) => (townGeo[k] ||= keepGeo(make()));
// a prism of a 2D outline (from shapes.js) standing up: the outline lies on the ground
function flatPrism(shape, r, h) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outlinePoints(shape, r).map(([a, b]) => new THREE.Vector2(a, b))), { depth: h, bevelEnabled: false, curveSegments: 16 });
  g.rotateX(-Math.PI / 2);
  return g;
}
// house body, roof and where the door goes, per shape (a house is about 3.4 wide: two cells)
const HOUSE = {
  cube: () => ({ body: new THREE.BoxGeometry(3.2, 2.4, 3.2).translate(0, 1.2, 0), roof: new THREE.ConeGeometry(2.6, 1.7, 4).rotateY(Math.PI / 4).translate(0, 3.25, 0), door: 1.61 }),
  sphere: () => ({ body: new THREE.CylinderGeometry(1.65, 1.65, 2.2, 28).translate(0, 1.1, 0), roof: new THREE.SphereGeometry(1.75, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 2.2, 0), door: 1.66 }),
  prism: () => {
    const tri = new THREE.Shape([new THREE.Vector2(-1.85, 0), new THREE.Vector2(1.85, 0), new THREE.Vector2(0, 3.6)]);
    return { body: new THREE.BoxGeometry(3.0, 0.9, 3.0).translate(0, 0.45, 0), roof: new THREE.ExtrudeGeometry(tri, { depth: 3.2, bevelEnabled: false }).translate(0, 0.6, -1.6), door: 1.62 };
  },
  star: () => ({ body: flatPrism('star', 1.45, 2.2), roof: flatPrism('star', 1.6, 0.35).translate(0, 2.2, 0), door: 1.5, rot: Math.PI }),
  hex: () => ({ body: new THREE.CylinderGeometry(1.8, 1.8, 2.3, 5).translate(0, 1.15, 0), roof: new THREE.ConeGeometry(2.1, 1.5, 5).translate(0, 3.05, 0), door: 1.45 }), // five-sided Penta houses
  gem: () => ({ body: new THREE.CylinderGeometry(1.35, 1.6, 2.0, 8).translate(0, 1.0, 0), roof: new THREE.ConeGeometry(1.5, 2.6, 8).translate(0, 3.3, 0), door: 1.5 }),
};
function buildTowns(items, parent, reg) {
  const m = mats(), by = (k) => items.filter((i) => i.kind === k);
  const white = new THREE.Color('#ffffff');
  for (const shape of Object.keys(TOWNS)) {
    const houses = by('house').filter((h) => h.shape === shape);
    if (houses.length) {
      const H = (townGeo['h' + shape] ||= (() => { const o = HOUSE[shape](); keepGeo(o.body); keepGeo(o.roof); return o; })());
      const rot = (h) => Math.floor(h.h * 4) * Math.PI / 2;
      instanced(H.body, m.paint, houses.map((h) => ({ x: h.x, y: 0, z: h.z, ry: rot(h) + (H.rot || 0), c: new THREE.Color(h.c).lerp(white, 0.72 + h.h * 0.12) })), parent, { cast: true });
      instanced(H.roof, m.paint, houses.map((h) => ({ x: h.x, y: 0, z: h.z, ry: rot(h) + (H.rot || 0), c: new THREE.Color(h.c).offsetHSL(h.h * 0.06 - 0.03, 0, -0.05 + h.h * 0.1) })), parent, { cast: true });
      const DOOR = tg('door', () => new THREE.BoxGeometry(0.75, 1.3, 0.12).translate(0, 0.65, 0));
      instanced(DOOR, m.paint, houses.map((h) => { const a = rot(h); return { x: h.x + Math.sin(a) * H.door, y: 0, z: h.z + Math.cos(a) * H.door, ry: a, c: '#7a4a28' }; }), parent);
      const WIN = tg('win', () => new THREE.BoxGeometry(0.55, 0.55, 0.1).translate(0, 1.55, 0));
      instanced(WIN, m.shine, houses.flatMap((h) => { const a = rot(h); return [-1, 1].map((sd) => ({ x: h.x + Math.sin(a) * H.door * 0.97 + Math.cos(a) * sd * 0.95, y: shape === 'prism' ? -0.75 : 0, z: h.z + Math.cos(a) * H.door * 0.97 - Math.sin(a) * sd * 0.95, ry: a, c: '#bfe6ff' })); }), parent);
    }
    const geo = tg('p' + shape, () => pieceGeometry(shape, true)); // the shape itself, about 1.2 across
    const trees = by('tree').filter((t) => t.shape === shape);
    instanced(TRUNK, m.trunk, trees.map((t) => ({ x: t.x, y: 0, z: t.z, sx: 1.4, sy: 1.3, sz: 1.4, id: t.id })), parent, { cast: true, reg });
    instanced(geo, m.paint, trees.map((t) => ({ x: t.x, y: 2.1, z: t.z, s: 1.6 + t.h * 0.4, ry: t.h * 6, c: new THREE.Color('#3fae3a').lerp(new THREE.Color(TOWNS[shape].color), 0.25), id: t.id })), parent, { cast: true, reg });
    const caps = by('cap').filter((t) => t.shape === shape);
    instanced(geo, m.paint, caps.map((t) => ({ x: t.x, y: CELL + 0.55, z: t.z, s: 0.9, ry: (t.x + t.z) * 0.3, c: t.c })), parent, { cast: true });
    for (const st of by('statue').filter((t) => t.shape === shape)) {
      const ped = new THREE.Mesh(tg('ped', () => new THREE.CylinderGeometry(1.9, 2.1, 0.8, 24)), new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.7 }));
      ped.position.set(st.x, 0.4, st.z);
      const fig = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: st.c, roughness: 0.3, metalness: 0.35, emissive: st.c, emissiveIntensity: 0.15 }));
      fig.scale.setScalar(2.0); fig.position.set(st.x, 2.05, st.z);
      fig.userData.spin = true;
      ped.castShadow = fig.castShadow = true; ped.receiveShadow = true;
      parent.add(ped, fig);
    }
  }
  // crystals: clusters of glowing spikes
  const crystals = by('crystal');
  if (crystals.length) {
    const CRY = tg('cry', () => new THREE.OctahedronGeometry(0.5, 0).scale(0.6, 2.2, 0.6));
    const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, metalness: 0.1, emissive: '#6a4fd0', emissiveIntensity: 0.35, flatShading: true });
    const cols = ['#b388ff', '#7fdcff', '#ff9ecb', '#8affc1'];
    instanced(CRY, cm, crystals.flatMap((k) => [0, 1, 2].map((i) => ({ x: k.x + Math.cos(i * 2.1 + k.h * 6) * 0.45 * (i ? 1 : 0), y: i ? 0.8 : 1.2, z: k.z + Math.sin(i * 2.1 + k.h * 6) * 0.45 * (i ? 1 : 0), s: i ? 0.8 : 1.15, rz: i ? (i === 1 ? 0.35 : -0.35) : 0, ry: k.h * 6 + i, c: cols[Math.floor(k.h * 4 + i) % 4] }))), parent, { cast: true });
  }
  // mart shelves with products, and workshop benches
  const shelves = by('shelf');
  if (shelves.length) {
    instanced(tg('shelf', () => new THREE.BoxGeometry(CELL * 0.98, 1.7, CELL * 0.8).translate(0, 0.85, 0)), m.paint, shelves.map((s) => ({ x: s.x, y: 0, z: s.z, c: '#d9c7a7' })), parent, { cast: true });
    const goods = [];
    const cols = ['#ff5a5f', '#ffd23f', '#3a86ff', '#8ac926', '#ff9f1c', '#c77dff', '#1fb5a8'];
    for (const s of shelves) for (let i = 0; i < 3; i++) for (const y of [0.55, 1.2, 1.75]) goods.push({ x: s.x - 0.6 + i * 0.6, y, z: s.z, sx: 0.42, sy: 0.4 + hash(s.r, s.c, i) * 0.2, sz: 0.6, c: cols[Math.floor(hash(s.r * 3 + i, s.c, y * 10) * cols.length)] });
    instanced(UNIT, m.paint, goods, parent);
  }
  const benches = by('bench');
  if (benches.length) {
    instanced(tg('bench', () => new THREE.BoxGeometry(CELL * 0.9, 0.2, CELL * 0.7).translate(0, 1.0, 0)), m.paint, benches.map((b) => ({ x: b.x, y: 0, z: b.z, c: '#b07a47' })), parent, { cast: true });
    instanced(tg('legs', () => new THREE.BoxGeometry(CELL * 0.8, 0.9, CELL * 0.55).translate(0, 0.45, 0)), m.paint, benches.map((b) => ({ x: b.x, y: 0, z: b.z, c: '#7a4a28' })), parent);
    instanced(tg('tool', () => new THREE.BoxGeometry(0.5, 0.25, 0.25).translate(0, 1.22, 0)), m.paint, benches.map((b, i) => ({ x: b.x + 0.3, y: 0, z: b.z, ry: i, c: '#9aa6b2' })), parent);
  }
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
  // keep butterflies fluttering around `center`; area = half-width of the zone
  update(dt, t, center, area) {
    for (const b of this.list) {
      if (!b.placed || Math.abs(b.home.x - center.x) > area * 1.6 || Math.abs(b.home.z - center.z) > area * 1.6) {
        b.home.set(center.x + (Math.random() - 0.5) * area * 2, 0.6 + Math.random() * 1.6, center.z + (Math.random() - 0.5) * area * 2);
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
