// Mini map and world map, drawn on a 2D canvas. The land is painted once (with shading, so walls,
// ledges and mountains stand out), then markers go on top every frame: gems, chests, villagers,
// enemies, friends, and you, with a pulsing ring and a cone showing where you are looking.
// Areas you have not discovered yet stay hidden in the clouds.
import { TOWNS } from './stages.js';
const TILE = {
  ' ': null, '#': '#7d8796', R: '#b5835a', T: '#3f8f3a', '~': '#4cc3ff', n: '#ffd6a5', '^': '#e85d6a',
  c: '#c08a52', o: '#3a86ff', p: '#2fbf71', s: '#ffc93c', h: '#9b5de5', g: '#ff5a5f', D: '#ffb703', H: '#ffb703',
  Y: '#ffc93c', '=': '#c9ced6', X: '#c08a52', F: '#ffd23f', K: '#f2c14e',
  Z: '#ffd23f', L: '#d9c7a7', j: '#b07a47', k: '#b388ff',
  m: '#8d877c', t: '#b9b3a7', w: '#2f8fd8', r: '#6e6a62', x: '#a39d91', q: '#7d8796', v: '#bfd88f', u: '#9fc46b',
};
const RAISED = new Set(['#', 'm', 'r', 'R', 'Z', 'L', 'j', 'x', 'q', 'X', 'n']); // drawn as blocks that stand up
const WATER = new Set(['~', 'w']);
const FLOOR = '#cfe8a9', FOG = '#c9d6e0';
const K = 6; // pixels per cell in the painted land

const hash = (a, b, s = 0) => { const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };
const shade = (hex, f) => { // f > 0 lighter, f < 0 darker
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = (v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
};

const cache = new WeakMap();
// the land, painted once (again only when you discover a new area or the map changes)
function base(st, visited) {
  const sig = [...visited].sort().join('|');
  let c = cache.get(st);
  if (c && c.sig === sig) return c.cv;
  const cv = c?.cv || document.createElement('canvas');
  cv.width = st.W * K; cv.height = st.H * K;
  const x = cv.getContext('2d');
  x.clearRect(0, 0, cv.width, cv.height);
  const hid = (r, col) => { const reg = st.regionAt(r, col); return reg && !visited.has(reg); };
  const colorAt = (r, col) => {
    const ch = st.at(r, col);
    const town = (ch === '#' || ch === 'R') && st.townShape?.(r, col);
    if (town) return TOWNS[town].color;
    if (ch === 'T' || ch === 'k') return st.tintAt?.(r, col) || FLOOR; // drawn on top
    return ch in TILE ? TILE[ch] : st.tintAt?.(r, col) || FLOOR;
  };
  const H = (r, col) => (st.height ? st.height(r, col) : 0);
  for (let r = 0; r < st.H; r++) for (let col = 0; col < st.W; col++) {
    const ch = st.at(r, col), px = col * K, py = r * K;
    if (ch === ' ') continue;
    if (hid(r, col)) continue; // clouds go on later
    let color = colorAt(r, col);
    if (!color) continue;
    // hill shading: lighter where the ground rises towards the top left, darker where it falls away
    const h = H(r, col), dh = h - Math.max(H(r - 1, col), H(r, col - 1));
    const f = dh > 0.05 ? 0.16 : dh < -0.05 ? -0.14 : 0;
    x.fillStyle = f ? shade(color, f) : color;
    x.fillRect(px, py, K, K);
    if (RAISED.has(ch) || (ch === '#' && st.townShape?.(r, col))) {
      // a block: light top-left edge, shadow on the bottom-right
      x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(px, py, K, 1.5); x.fillRect(px, py, 1.5, K);
      x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(px, py + K - 1.5, K, 1.5); x.fillRect(px + K - 1.5, py, 1.5, K);
    } else if (WATER.has(ch)) {
      if (hash(r, col, 3) < 0.35) { x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(px + K * 0.2, py + K * (0.3 + hash(r, col) * 0.4), K * 0.5, 1); }
    } else if (ch === 'T') {
      const tc = st.townShape?.(r, col) ? '#4fa35a' : TILE.T;
      x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.arc(px + K * 0.58, py + K * 0.62, K * 0.46, 0, 7); x.fill();
      x.fillStyle = tc; x.beginPath(); x.arc(px + K / 2, py + K / 2, K * 0.46, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(px + K * 0.38, py + K * 0.36, K * 0.16, 0, 7); x.fill();
    } else if (ch === 'k') {
      x.fillStyle = TILE.k; x.beginPath(); x.moveTo(px + K / 2, py + 0.5); x.lineTo(px + K - 1, py + K / 2); x.lineTo(px + K / 2, py + K - 0.5); x.lineTo(px + 1, py + K / 2); x.fill();
    } else if (ch === '^') {
      x.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 3; i++) x.fillRect(px + 1 + i * 1.8, py + 1.5, 1, K - 3);
    }
    // a ledge edge: a dark line where the ground drops to something lower
    if (st.height && (H(r + 1, col) < h - 0.05 && st.at(r + 1, col) !== ' ')) { x.fillStyle = 'rgba(40,30,20,.35)'; x.fillRect(px, py + K - 1.2, K, 1.2); }
    if (st.height && (H(r, col + 1) < h - 0.05 && st.at(r, col + 1) !== ' ')) { x.fillStyle = 'rgba(40,30,20,.25)'; x.fillRect(px + K - 1.2, py, 1.2, K); }
  }
  // coast: a soft dark rim where the land meets the sky below
  x.fillStyle = 'rgba(16,40,56,.45)';
  for (let r = 0; r < st.H; r++) for (let col = 0; col < st.W; col++) {
    if (st.at(r, col) !== ' ' || hid(r, col)) continue;
    const px = col * K, py = r * K;
    if (st.at(r - 1, col) !== ' ' && !hid(r - 1, col)) x.fillRect(px, py, K, 2.5);
    if (st.at(r, col - 1) !== ' ' && !hid(r, col - 1)) x.fillRect(px, py, 1.5, K);
    if (st.at(r, col + 1) !== ' ' && !hid(r, col + 1)) x.fillRect(px + K - 1.5, py, 1.5, K);
  }
  // clouds over undiscovered areas: soft puffs
  for (let r = 0; r < st.H; r++) for (let col = 0; col < st.W; col++) {
    if (!hid(r, col)) continue;
    const px = col * K, py = r * K;
    x.fillStyle = FOG; x.fillRect(px, py, K, K);
  }
  for (let r = 0; r < st.H; r += 2) for (let col = 0; col < st.W; col += 2) {
    if (!hid(r, col)) continue;
    const rad = K * (1.2 + hash(r, col, 5) * 1.4);
    x.fillStyle = hash(r, col, 9) < 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(176,192,206,.5)';
    x.beginPath(); x.arc(col * K + hash(r, col, 1) * K * 2, r * K + hash(r, col, 2) * K * 2, rad, 0, 7); x.fill();
  }
  cache.set(st, { sig, cv });
  return cv;
}

const pill = (x, text, cx, cy, size, { bg = 'rgba(16,28,36,.78)', fg = '#ffffff', dot = null } = {}) => {
  x.font = `700 ${size}px Fredoka, Nunito, sans-serif`;
  const w = x.measureText(text).width + size * (dot ? 1.9 : 1.1), h = size * 1.55;
  x.fillStyle = bg; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); x.fill();
  if (dot) { x.fillStyle = dot; x.beginPath(); x.arc(cx - w / 2 + size * 0.75, cy, size * 0.32, 0, 7); x.fill(); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, cx + (dot ? size * 0.4 : 0), cy + size * 0.05);
  return w;
};

// draw the map; range = cells across (mini map, centred on you), or whole = the whole land
export function drawMap(cv, game, { whole = false, range = 26 } = {}) {
  const st = game.stage, lv = game.lv, p = game.p, cb = game.combat;
  if (!st || !lv) return;
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, now = performance.now() / 1000;
  const visited = lv.visited || new Set();
  const pad = whole ? 30 : 0;
  const s = whole ? Math.min((W - pad * 2) / st.W, (H - pad * 2) / st.H) : W / range; // pixels per cell
  const pc = p.x / 2, pr = p.z / 2;
  const ox = whole ? (W - st.W * s) / 2 : W / 2 - (pc + 0.5) * s;
  const oy = whole ? (H - st.H * s) / 2 : H / 2 - (pr + 0.5) * s;
  // sky below the island
  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#3f8fb0'); sky.addColorStop(1, '#245f7d');
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.06)';
  for (let i = 0; i < 18; i++) { const wx = ((hash(i, 1) * W + now * 6 * (1 + hash(i, 2))) % (W + 60)) - 30, wy = hash(i, 3) * H; x.fillRect(wx, wy, 18 + hash(i, 4) * 26, 2); }
  x.imageSmoothingEnabled = true;
  x.drawImage(base(st, visited), ox, oy, st.W * s, st.H * s);
  // what changed since: broken rocks, chopped trees, found passages, bridges
  const paint = (set, color) => { for (const kk of set || []) { const [r, c] = kk.split(',').map(Number); x.fillStyle = color; x.fillRect(ox + c * s, oy + r * s, s + 0.5, s + 0.5); } };
  paint(lv.broken, st.def.tint || FLOOR); paint(lv.revealed, FLOOR); paint(lv.bridges, '#a0632b');
  const seen = (r, c) => { const reg = st.regionAt(Math.round(r), Math.round(c)); return !reg || visited.has(reg); };
  const P = (r, c) => [ox + (c + 0.5) * s, oy + (r + 0.5) * s];
  const off = (px, py) => px < -14 || py < -14 || px > W + 14 || py > H + 14;
  const dot = (r, c, color, rad, ring, lw = 1.5) => {
    const [px, py] = P(r, c);
    if (off(px, py)) return;
    x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2);
    x.fillStyle = color; x.fill();
    if (ring) { x.lineWidth = lw; x.strokeStyle = ring; x.stroke(); }
  };
  const k = (r, c) => r + ',' + c;
  const unit = whole ? Math.max(3, s * 0.55) : Math.max(4, W / 60); // marker size: readable on small screens
  // gems: little diamonds
  for (const g of st.gems) {
    if (lv.gems.has(k(g.r, g.c)) || !seen(g.r, g.c)) continue;
    const [px, py] = P(g.r, g.c);
    if (off(px, py)) continue;
    const z = unit * 0.95;
    x.beginPath(); x.moveTo(px, py - z); x.lineTo(px + z * 0.7, py); x.lineTo(px, py + z); x.lineTo(px - z * 0.7, py); x.closePath();
    x.fillStyle = '#7fe8ff'; x.fill(); x.lineWidth = 1.2; x.strokeStyle = '#ffffff'; x.stroke();
  }
  for (const sh of st.shrines) if (seen(sh.r, sh.c)) dot(sh.r, sh.c, lv.shrines.has(sh.id) ? '#9aa6b2' : '#c77dff', unit * 1.2, '#ffffff', 2);
  if (cb) {
    for (const ch of st.chests) {
      if (cb.chests.has(k(ch.r, ch.c)) || !seen(ch.r, ch.c)) continue;
      const [px, py] = P(ch.r, ch.c), z = unit * 1.05;
      if (off(px, py)) continue;
      x.fillStyle = '#7a4a12'; x.beginPath(); x.roundRect(px - z, py - z * 0.75, z * 2, z * 1.5, z * 0.35); x.fill();
      x.fillStyle = '#ffb703'; x.beginPath(); x.roundRect(px - z + 1.2, py - z * 0.75 + 1.2, z * 2 - 2.4, z * 1.5 - 2.4, z * 0.3); x.fill();
      x.fillStyle = '#7a4a12'; x.fillRect(px - 0.8, py - z * 0.5, 1.6, z);
    }
    for (const e of cb.enemies) {
      if (!e.alive) continue;
      const r = e.z / 2, c = e.x / 2;
      if (!seen(r, c)) continue;
      if (e.def.boss) dot(r, c, '#ffd23f', unit * 2.2, '#e63946', 3);
      else if (Math.hypot(e.x - p.x, e.z - p.z) < 34 || whole) dot(r, c, '#ff4d5a', unit * 0.7, 'rgba(60,0,10,.7)', 1.2);
    }
  }
  for (const n of st.npcs) if (seen(n.r, n.c)) dot((n.obj?.position.z ?? n.r * 2) / 2, (n.obj?.position.x ?? n.c * 2) / 2, '#ffffff', unit * 0.8, '#1b2030', 1.6);
  for (const rm of game.remotes?.values() || []) if (rm.has) dot(rm.g.position.z / 2, rm.g.position.x / 2, '#3a86ff', unit * 1.1, '#ffffff', 2);
  // pins: a pinned quest and a pin you dropped on the map
  for (const gd of game.isWorld ? game.guides || [] : []) {
    let [px, py] = P(gd.z / 2, gd.x / 2);
    const z = whole ? Math.max(9, s * 1.6) : Math.max(8, W / 18);
    if (!whole) {
      const cx = W / 2, cy = H / 2, dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy), rim = W * 0.4;
      if (d > rim) { // off the mini map: an arrow on the rim points the way
        x.save(); x.translate(cx + (dx / d) * rim, cy + (dy / d) * rim); x.rotate(Math.atan2(dy, dx));
        x.beginPath(); x.moveTo(z * 0.9, 0); x.lineTo(-z * 0.5, z * 0.6); x.lineTo(-z * 0.2, 0); x.lineTo(-z * 0.5, -z * 0.6); x.closePath();
        x.fillStyle = gd.color; x.fill(); x.lineWidth = 2; x.strokeStyle = '#ffffff'; x.stroke(); x.restore();
        continue;
      }
    }
    // a map pin: a round head on a point
    x.beginPath(); x.moveTo(px, py); x.arc(px, py - z * 1.3, z * 0.75, Math.PI * 0.75, Math.PI * 2.25); x.closePath();
    x.fillStyle = gd.color; x.fill(); x.lineWidth = 2; x.strokeStyle = '#ffffff'; x.stroke();
    x.beginPath(); x.arc(px, py - z * 1.3, z * 0.3, 0, 7); x.fillStyle = '#ffffff'; x.fill();
    if (whole) pill(x, gd.label, px, py - z * 3, Math.max(12, Math.round(s * 1.1)), { bg: 'rgba(16,28,36,.8)', dot: gd.color });
  }
  // your pet
  if (game.petObj) dot(game.petObj.position.z / 2, game.petObj.position.x / 2, '#ff9ff3', unit * 0.6, '#ffffff', 1);

  // region names on the world map
  if (whole && !st.def.mini) { // (Shape Peak's areas are rings around one middle: its name says where you are)
    for (const g of st.def.regions || []) {
      if (g.kind === 'boss' && !visited.has(g.name)) continue;
      if (g.nolabel) continue;
      const cx = ox + ((g.c0 + g.c1 + 1) / 2) * s, cy = oy + ((g.r0 + g.r1 + 1) / 2) * s;
      const known = visited.has(g.name) || g.kind === 'town';
      const town = g.kind === 'town' && g.shape && TOWNS[g.shape];
      pill(x, known ? g.name : '???', cx, cy - s * 2, Math.max(12, Math.round(s * 1.25)), { dot: town ? town.color : null, bg: known ? 'rgba(16,28,36,.72)' : 'rgba(80,96,110,.6)' });
    }
  }

  // you: a cone where you look, a pulsing ring, and a big marker in your own colour
  const [px, py] = P(pr, pc), a = p.face ?? 0, me = game.profile?.color || '#3a86ff';
  const big = whole ? Math.max(12, s * 2) : Math.max(11, W / 22);
  const fx = -Math.sin(a), fz = -Math.cos(a); // facing on the map (x right, y down)
  const cone = big * (whole ? 4 : 3.4), ang = Math.atan2(fz, fx);
  const g1 = x.createRadialGradient(px, py, big * 0.5, px, py, cone);
  g1.addColorStop(0, 'rgba(255,255,255,.55)'); g1.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g1; x.beginPath(); x.moveTo(px, py); x.arc(px, py, cone, ang - 0.6, ang + 0.6); x.closePath(); x.fill();
  const ph = (now % 1.4) / 1.4;
  x.lineWidth = whole ? 3 : 3.5;
  x.strokeStyle = `rgba(255,255,255,${0.9 * (1 - ph)})`; x.beginPath(); x.arc(px, py, big * (1 + ph * 1.8), 0, 7); x.stroke();
  x.strokeStyle = `rgba(255,210,63,${0.8 * (1 - ((ph + 0.5) % 1))})`; x.beginPath(); x.arc(px, py, big * (1 + ((ph + 0.5) % 1) * 1.8), 0, 7); x.stroke();
  x.save(); x.translate(px, py); x.rotate(-a);
  x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 6; x.shadowOffsetY = 2;
  x.beginPath(); x.moveTo(0, -big * 1.45); x.lineTo(big * 0.62, -big * 0.55); x.lineTo(-big * 0.62, -big * 0.55); x.closePath();
  x.fillStyle = '#ffffff'; x.fill();
  x.beginPath(); x.arc(0, 0, big, 0, 7); x.fillStyle = '#ffffff'; x.fill();
  x.shadowColor = 'transparent';
  x.beginPath(); x.arc(0, 0, big * 0.68, 0, 7); x.fillStyle = me; x.fill();
  x.restore();
  if (whole) pill(x, 'You', px, py - big * 2.6, Math.max(13, Math.round(big * 0.95)), { bg: '#ff5a5f' });

  if (whole) {
    // compass and legend
    const cxp = W - 40, cyp = 42;
    x.fillStyle = 'rgba(16,28,36,.7)'; x.beginPath(); x.arc(cxp, cyp, 24, 0, 7); x.fill();
    x.fillStyle = '#ff5a5f'; x.beginPath(); x.moveTo(cxp, cyp - 18); x.lineTo(cxp + 6, cyp); x.lineTo(cxp - 6, cyp); x.fill();
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(cxp, cyp + 18); x.lineTo(cxp + 6, cyp); x.lineTo(cxp - 6, cyp); x.fill();
    x.font = '700 12px Fredoka, Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText('N', cxp, cyp - 32);
    const items = [['Pin', '#ff5a5f', 'dot'], ['Pinned quest', '#ffd23f', 'dot'], ['You', me, 'me'], ['Villager', '#ffffff', 'dot'], ['Gem', '#7fe8ff', 'gem'], ['Chest', '#ffb703', 'box'], ['Enemy', '#ff4d5a', 'dot'], ['Friend', '#3a86ff', 'dot'], ['Pet', '#ff9ff3', 'dot']];
    x.font = '700 13px Fredoka, Nunito, sans-serif';
    const lw = items.reduce((t, [n]) => t + x.measureText(n).width + 34, 14);
    const lx = 14, ly = H - 40;
    x.fillStyle = 'rgba(16,28,36,.72)'; x.beginPath(); x.roundRect(lx, ly, lw, 28, 14); x.fill();
    let cx = lx + 18;
    for (const [n, col, kind] of items) {
      x.fillStyle = col;
      if (kind === 'gem') { x.beginPath(); x.moveTo(cx, ly + 7); x.lineTo(cx + 5, ly + 14); x.lineTo(cx, ly + 21); x.lineTo(cx - 5, ly + 14); x.fill(); }
      else if (kind === 'box') { x.beginPath(); x.roundRect(cx - 6, ly + 9, 12, 10, 3); x.fill(); }
      else { x.beginPath(); x.arc(cx, ly + 14, kind === 'me' ? 6 : 4.5, 0, 7); x.fill(); if (kind === 'me') { x.lineWidth = 2; x.strokeStyle = '#ffffff'; x.stroke(); } }
      x.fillStyle = '#ffffff'; x.textAlign = 'left'; x.fillText(n, cx + 10, ly + 14.5);
      cx += x.measureText(n).width + 34;
    }
  } else {
    // north is always up on the mini map
    x.font = `800 ${Math.round(W / 13)}px Fredoka, Nunito, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top';
    x.lineWidth = 4; x.strokeStyle = 'rgba(16,28,36,.8)'; x.strokeText('N', W / 2, 6); x.fillStyle = '#ffffff'; x.fillText('N', W / 2, 6);
    // where you are, at the bottom
    const here = whereAmI(game);
    if (here) pill(x, here, W / 2, H - W * 0.13, Math.round(W / 15), { bg: 'rgba(16,28,36,.78)' });
    // a soft inner shadow around the edge
    const v = x.createRadialGradient(W / 2, H / 2, W * 0.32, W / 2, H / 2, W * 0.52);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
  }
}

// where you are, in words: the area name (and the town's colour)
export function whereAmI(game) {
  const st = game.stage, p = game.p;
  if (!st) return '';
  const g = st.regionInfo?.(Math.round(p.z / 2), Math.round(p.x / 2));
  return g?.name || st.def.name || '';
}
