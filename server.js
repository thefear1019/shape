// Shape game server: serves the web client and runs rooms, races and chat over WebSockets.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { STAGES, SHAPES, minTime } from './public/js/stages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOM = 8;
const FINISH_GRACE = 45_000;       // race ends this long after the first finisher
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const FINISHES = ['matte', 'glossy', 'metal', 'neon'];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
};

// ---------- static files ----------
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- helpers ----------
const clients = new Map(); // id -> client
const explorers = new Set(); // ids of players in the shared open world
const rooms = new Map();   // code -> room
let nextId = 1;

const clean = (t, max) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

function cleanProfile(p = {}) {
  return {
    name: clean(p.name, 16) || 'Player',
    shape: SHAPES.includes(p.shape) ? p.shape : 'cube',
    color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color.toLowerCase() : '#ff5a5f',
    finish: FINISHES.includes(p.finish) ? p.finish : 'glossy',
    eyes: !!p.eyes,
    // colour mix: 1-3 colours blended top to bottom
    mix: [1, 2, 3].includes(p.mix) ? p.mix : 1,
    color2: /^#[0-9a-f]{6}$/i.test(p.color2) ? p.color2.toLowerCase() : '#3a86ff',
    color3: /^#[0-9a-f]{6}$/i.test(p.color3) ? p.color3.toLowerCase() : '#ffd23f',
  };
}

function send(c, msg) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
function sendAll(list, msg) {
  const s = JSON.stringify(msg);
  for (const c of list) if (c.ws.readyState === 1) c.ws.send(s);
}
const members = (room) => [...room.players].map((id) => clients.get(id)).filter(Boolean);

function roomInfo(room) {
  return {
    code: room.code, mode: room.mode, stage: room.stage, hostId: room.hostId, status: room.status,
    players: members(room).map((c) => ({ id: c.id, name: c.profile.name, profile: c.profile, team: c.team })),
  };
}
function roomList() {
  return [...rooms.values()].map((r) => ({ code: r.code, mode: r.mode, stage: r.stage, count: r.players.size, status: r.status }));
}
const pushRooms = () => sendAll(clients.values(), { t: 'rooms', rooms: roomList() });
const pushRoom = (room) => sendAll(members(room), { t: 'room', room: roomInfo(room) });
const sysChat = (room, text) => sendAll(members(room), { t: 'chat', scope: 'room', from: 0, name: 'Shapetown', color: '#ffd23f', text, ts: Date.now() });

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do code = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); while (rooms.has(code));
  return code;
}

function smallerTeam(room) {
  const ms = members(room);
  return ms.filter((c) => c.team === 'red').length <= ms.filter((c) => c.team === 'blue').length ? 'red' : 'blue';
}

// ---------- the shared open world ----------
function worldRoster() {
  return [...explorers].map((id) => clients.get(id)).filter(Boolean).map((c) => ({ id: c.id, name: c.profile.name, profile: c.profile }));
}
const pushWorld = () => sendAll([...explorers].map((id) => clients.get(id)).filter(Boolean), { t: 'wroster', players: worldRoster() });
function leaveWorld(c) {
  if (!explorers.delete(c.id)) return;
  c.state = null;
  pushWorld();
}

// ---------- rooms ----------
function joinRoom(c, room) {
  if (room.players.size >= MAX_ROOM) return send(c, { t: 'error', text: 'That room is full.' });
  if (room.status !== 'lobby') return send(c, { t: 'error', text: 'That race already started. Try again in a moment.' });
  leaveRoom(c);
  leaveWorld(c);
  room.players.add(c.id);
  c.room = room.code;
  c.team = room.mode === 'team' ? smallerTeam(room) : null;
  c.state = null;
  pushRoom(room);
  sysChat(room, `${c.profile.name} joined.`);
  pushRooms();
}

function leaveRoom(c) {
  const room = rooms.get(c.room);
  c.room = null; c.team = null; c.state = null;
  if (!room) return;
  room.players.delete(c.id);
  if (!room.players.size) { clearTimeout(room.countTimer); rooms.delete(room.code); pushRooms(); return; }
  if (room.hostId === c.id) room.hostId = [...room.players][0];
  sysChat(room, `${c.profile.name} left.`);
  pushRoom(room);
  pushRooms();
  checkRaceEnd(room);
}

function startRace(room) {
  room.status = 'countdown';
  room.race = { finishes: new Map(), firstAt: 0, startAt: Date.now() + 3000 };
  for (const c of members(room)) c.state = null;
  pushRoom(room);
  sendAll(members(room), { t: 'start', stage: room.stage, mode: room.mode });
  pushRooms();
  room.countTimer = setTimeout(() => {
    if (!rooms.has(room.code)) return;
    room.status = 'racing';
    // hard limit: a generous multiple of the level's par time
    room.race.deadline = Date.now() + STAGES[room.stage].par * 5000 + 30_000;
    pushRoom(room);
  }, 3000);
}

function checkRaceEnd(room) {
  if (room.status !== 'racing') return;
  const ms = members(room);
  const allDone = ms.every((c) => room.race.finishes.has(c.id));
  const now = Date.now();
  if (allDone || now > room.race.deadline || (room.race.firstAt && now > room.race.firstAt + FINISH_GRACE)) endRace(room);
}

function endRace(room) {
  const ms = members(room);
  const fin = room.race.finishes;
  const ranking = ms
    .map((c) => ({ id: c.id, name: c.profile.name, color: c.profile.color, shape: c.profile.shape, team: c.team, time: fin.get(c.id) ?? null }))
    .sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
  ranking.forEach((r, i) => { r.points = r.time != null ? POINTS[i] ?? 0 : 0; });
  let teams = null;
  if (room.mode === 'team') {
    teams = { red: 0, blue: 0 };
    for (const r of ranking) if (r.team) teams[r.team] += r.points;
    teams.winner = teams.red === teams.blue ? 'tie' : teams.red > teams.blue ? 'red' : 'blue';
  }
  room.status = 'lobby';
  room.race = null;
  sendAll(ms, { t: 'results', stage: room.stage, mode: room.mode, ranking, teams });
  pushRoom(room);
  pushRooms();
}

// ---------- sockets ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });

wss.on('connection', (ws) => {
  const c = { id: nextId++, ws, profile: cleanProfile(), room: null, team: null, state: null, chatTimes: [], alive: true };
  clients.set(c.id, c);
  ws.on('pong', () => { c.alive = true; });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const room = rooms.get(c.room);
    const isHost = room && room.hostId === c.id;

    switch (m.t) {
      case 'hello':
        c.profile = cleanProfile(m.profile);
        send(c, { t: 'welcome', id: c.id, stages: STAGES.length });
        send(c, { t: 'rooms', rooms: roomList() });
        break;
      case 'profile':
        c.profile = cleanProfile(m.profile);
        if (room && room.status === 'lobby') pushRoom(room);
        if (explorers.has(c.id)) pushWorld();
        break;
      case 'world':
        if (m.join) { leaveRoom(c); explorers.add(c.id); c.state = null; pushWorld(); }
        else leaveWorld(c);
        break;
      case 'create': {
        const code = makeCode();
        const r = { code, mode: m.mode === 'team' ? 'team' : 'race', stage: 0, hostId: c.id, players: new Set(), status: 'lobby', race: null };
        const st = Number(m.stage);
        if (Number.isInteger(st) && st >= 0 && st < STAGES.length) r.stage = st;
        rooms.set(code, r);
        joinRoom(c, r);
        break;
      }
      case 'join': {
        const r = rooms.get(clean(m.code, 4).toUpperCase());
        if (!r) send(c, { t: 'error', text: 'No room with that code.' });
        else joinRoom(c, r);
        break;
      }
      case 'leave':
        leaveRoom(c);
        send(c, { t: 'left' });
        break;
      case 'team':
        if (room && room.mode === 'team' && room.status === 'lobby' && (m.team === 'red' || m.team === 'blue')) {
          c.team = m.team;
          pushRoom(room);
        }
        break;
      case 'stage': {
        const st = Number(m.stage);
        if (isHost && room.status === 'lobby' && Number.isInteger(st) && st >= 0 && st < STAGES.length) {
          room.stage = st;
          pushRoom(room);
          pushRooms();
        }
        break;
      }
      case 'start':
        if (isHost && room.status === 'lobby') startRace(room);
        break;
      case 'state':
        if (((room && room.status !== 'lobby') || explorers.has(c.id)) && Array.isArray(m.p) && m.p.length === 4 && m.p.every(Number.isFinite)) c.state = m.p;
        break;
      case 'act': {
        // Team mode: teammates share one world, so pass doors, crate pushes and gems on to them.
        if (!room || room.mode !== 'team' || room.status === 'lobby') break;
        const cell = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && Math.abs(n) < 100);
        let act = null;
        if (m.a === 'button' && cell(m.b)) act = { a: 'button', b: m.b };
        else if (m.a === 'gem' && Number.isInteger(m.i) && m.i >= 0 && m.i < 100) act = { a: 'gem', i: m.i };
        else if (m.a === 'push' && cell(m.f) && cell(m.to)) act = { a: 'push', f: m.f, to: m.to };
        if (act) sendAll(members(room).filter((o) => o !== c && o.team === c.team), { t: 'act', ...act });
        break;
      }
      case 'finish': {
        if (!room || room.status !== 'racing' || room.race.finishes.has(c.id)) break;
        const time = Number(m.time);
        const elapsed = (Date.now() - room.race.startAt) / 1000;
        if (!Number.isFinite(time) || time < minTime(room.stage) || time > elapsed + 2) break; // reject impossible times
        room.race.finishes.set(c.id, Math.round(time * 100) / 100);
        if (!room.race.firstAt) room.race.firstAt = Date.now();
        sysChat(room, `${c.profile.name} finished in ${time.toFixed(2)}s!`);
        checkRaceEnd(room);
        break;
      }
      case 'chat': {
        const text = clean(m.text, 200);
        if (!text) break;
        const now = Date.now();
        c.chatTimes = c.chatTimes.filter((t) => now - t < 5000);
        if (c.chatTimes.length >= 5) { send(c, { t: 'error', text: 'Slow down a little: max 5 messages every 5 seconds.' }); break; }
        c.chatTimes.push(now);
        const msg = { t: 'chat', from: c.id, name: c.profile.name, color: c.profile.color, text, ts: now };
        if (m.scope === 'room' && room) sendAll(members(room), { ...msg, scope: 'room' });
        else sendAll(clients.values(), { ...msg, scope: 'global' });
        break;
      }
    }
  });

  ws.on('close', () => {
    leaveRoom(c);
    leaveWorld(c);
    clients.delete(c.id);
  });
});

// position relay (15 Hz) + race timeouts
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.status === 'lobby') continue;
    const p = {};
    for (const c of members(room)) if (c.state) p[c.id] = c.state;
    sendAll(members(room), { t: 'states', p });
    checkRaceEnd(room);
  }
  if (explorers.size > 1) {
    const ms = [...explorers].map((id) => clients.get(id)).filter(Boolean);
    const p = {};
    for (const c of ms) if (c.state) p[c.id] = c.state;
    sendAll(ms, { t: 'states', p });
  }
}, 66);

// drop dead connections
setInterval(() => {
  for (const c of clients.values()) {
    if (!c.alive) { c.ws.terminate(); continue; }
    c.alive = false;
    c.ws.ping();
  }
}, 20_000);

server.listen(PORT, () => console.log(`Shapetown running at http://localhost:${PORT}`));
