// Mini map and world map for Shapetown, drawn on a 2D canvas.
// Areas you have not discovered yet stay hidden in the clouds.
import { TOWNS } from './stages.js';
const TILE = {
  ' ': null, '#': '#7d8796', R: '#b5835a', T: '#3f8f3a', '~': '#4cc3ff', n: '#ffd6a5', '^': '#e85d6a',
  c: '#c08a52', o: '#3a86ff', p: '#2fbf71', s: '#ffc93c', h: '#9b5de5', g: '#ff5a5f', D: '#ffb703', H: '#ffb703',
  Y: '#ffc93c', '=': '#c9ced6', X: '#c08a52', F: '#ffd23f', K: '#f2c14e',
  Z: '#ffd23f', L: '#d9c7a7', j: '#b07a47', k: '#b388ff',
  m: '#8d877c', t: '#b9b3a7', w: '#2f8fd8', r: '#6e6a62', x: '#a39d91', q: '#7d8796', v: '#bfd88f', u: '#9fc46b',
};
const FLOOR = '#cfe8a9', SEA = '#2f6f8f', FOG = '#9fb3c2';

const cache = new WeakMap();
// the static part (tiles), redrawn only when you discover a new area
function base(st, visited) {
  const sig = [...visited].sort().join('|');
  let c = cache.get(st);
  if (c && c.sig === sig) return c.cv;
  const cv = c?.cv || document.createElement('canvas');
  cv.width = st.W; cv.height = st.H;
  const x = cv.getContext('2d');
  x.clearRect(0, 0, st.W, st.H);
  for (let r = 0; r < st.H; r++) for (let col = 0; col < st.W; col++) {
    const ch = st.at(r, col);
    const reg = st.regionAt(r, col);
    if (reg && !visited.has(reg)) { x.fillStyle = FOG; x.fillRect(col, r, 1, 1); continue; }
    const town = (ch === '#' || ch === 'R') && st.townShape?.(r, col);
    const t = town ? TOWNS[town].color : ch in TILE ? TILE[ch] : (ch === '.' || ch === 'v' || ch === 'u') && st.tintAt?.(r, col) || FLOOR;
    if (!t) continue;
    x.fillStyle = t; x.fillRect(col, r, 1, 1);
  }
  cache.set(st, { sig, cv });
  return cv;
}

// draw the map; view = { cx, cz } centre in cells and range (cells across), or whole = true
export function drawMap(cv, game, { whole = false, range = 26 } = {}) {
  const st = game.stage, lv = game.lv, p = game.p, cb = game.combat;
  if (!st || !lv) return;
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  const visited = lv.visited || new Set();
  const cellsAcross = whole ? Math.max(st.W, st.H * (W / H)) : range;
  const s = W / cellsAcross; // pixels per cell
  const pc = p.x / 2, pr = p.z / 2;
  const ox = whole ? (W - st.W * s) / 2 : W / 2 - (pc + 0.5) * s;
  const oy = whole ? (H - st.H * s) / 2 : H / 2 - (pr + 0.5) * s;
  x.fillStyle = SEA; x.fillRect(0, 0, W, H);
  x.imageSmoothingEnabled = false;
  x.drawImage(base(st, visited), ox, oy, st.W * s, st.H * s);
  // what changed since: broken rocks, chopped trees, found passages, bridges
  const paint = (set, color) => { for (const kk of set || []) { const [r, c] = kk.split(',').map(Number); x.fillStyle = color; x.fillRect(ox + c * s, oy + r * s, s + 0.5, s + 0.5); } };
  paint(lv.broken, FLOOR); paint(lv.revealed, FLOOR); paint(lv.bridges, '#a0632b');
  const seen = (r, c) => { const reg = st.regionAt(r, c); return !reg || visited.has(reg); };
  const dot = (r, c, color, rad, ring) => {
    const px = ox + (c + 0.5) * s, py = oy + (r + 0.5) * s;
    if (px < -10 || py < -10 || px > W + 10 || py > H + 10) return;
    x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2);
    x.fillStyle = color; x.fill();
    if (ring) { x.lineWidth = 1.5; x.strokeStyle = ring; x.stroke(); }
  };
  const k = (r, c) => r + ',' + c;
  const small = Math.max(1.6, s * 0.32);
  for (const g of st.gems) if (!lv.gems.has(k(g.r, g.c)) && seen(g.r, g.c)) dot(g.r, g.c, '#7fdcff', small, '#ffffff');
  for (const sh of st.shrines) if (seen(sh.r, sh.c)) dot(sh.r, sh.c, lv.shrines.has(sh.id) ? '#9aa6b2' : '#c77dff', Math.max(3, s * 0.6), '#ffffff');
  if (cb) {
    for (const ch of st.chests) if (!cb.chests.has(k(ch.r, ch.c)) && seen(ch.r, ch.c)) dot(ch.r, ch.c, '#ffb703', Math.max(2.5, s * 0.45), '#7a4a12');
    for (const e of cb.enemies) {
      if (!e.alive) continue;
      const r = e.z / 2, c = e.x / 2;
      if (!seen(Math.round(r), Math.round(c))) continue;
      if (e.def.boss) dot(r, c, '#ffd23f', Math.max(5, s * 1.2), '#e63946');
      else if (Math.hypot(e.x - p.x, e.z - p.z) < 30 || whole) dot(r, c, '#ff4d5a', Math.max(1.8, s * 0.3));
    }
  }
  for (const n of st.npcs) if (seen(n.r, n.c)) dot(n.r, n.c, '#ffffff', Math.max(1.8, s * 0.3), '#1b2030');
  for (const rm of game.remotes?.values() || []) if (rm.has) dot(rm.g.position.z / 2, rm.g.position.x / 2, '#3a86ff', Math.max(3, s * 0.45), '#ffffff');
  // you: an arrow pointing where you face
  const px = ox + (pc + 0.5) * s, py = oy + (pr + 0.5) * s, a = p.face, L = Math.max(6, s * 1.1);
  x.save(); x.translate(px, py); x.rotate(-a);
  x.beginPath(); x.moveTo(0, -L); x.lineTo(L * 0.62, L * 0.6); x.lineTo(0, L * 0.25); x.lineTo(-L * 0.62, L * 0.6); x.closePath();
  x.fillStyle = '#ffffff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1b2030'; x.stroke();
  x.restore();
  if (whole) {
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const g of st.def.regions || []) {
      const cx = ox + ((g.c0 + g.c1 + 1) / 2) * s, cy = oy + ((g.r0 + g.r1 + 1) / 2) * s;
      if (g.kind === 'boss' && !visited.has(g.name)) continue;
      const name = visited.has(g.name) || g.kind === 'town' ? g.name : '???';
      x.font = `600 ${Math.max(11, Math.round(s * 1.15))}px Fredoka, Nunito, sans-serif`;
      x.lineWidth = 4; x.strokeStyle = 'rgba(16,28,36,.8)'; x.strokeText(name, cx, cy);
      x.fillStyle = visited.has(g.name) ? '#ffffff' : '#dfe7ee'; x.fillText(name, cx, cy);
    }
  }
}
