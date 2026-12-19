// The Shapetown hub: rooms, races, chat, the shared open world and its places (mini worlds and
// team missions). It knows nothing about sockets: server.js runs it behind WebSockets, and on
// static hosting (the website, the Android app) one player's browser runs it and the others
// connect to that browser peer to peer (see net.js).
import { STAGES, SHAPES, minTime } from './stages.js';

const MAX_ROOM = 8;
const FINISH_GRACE = 45_000;       // race ends this long after the first finisher
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const FINISHES = ['matte', 'glossy', 'metal', 'neon'];
// actions a player can share with the others in the same mission or mini world
const PLACE_ACTS = new Set(['button', 'gem', 'push', 'team', 'break', 'bridge', 'reveal', 'done']);

export const clean = (t, max) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

export function cleanProfile(p = {}) {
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
    // friend code: lets friends find each other (no accounts)
    fid: /^[A-Z0-9]{6}$/.test(p.fid) ? p.fid : '',
    look: cleanLook(p.look),
  };
}

// what a player wears and holds: item ids only (each game draws them itself)
const idOk = (v) => typeof v === 'string' && /^[a-z0-9_]{1,24}$/i.test(v);
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const gear = {};
  if (l.gear && typeof l.gear === 'object') for (const [k, v] of Object.entries(l.gear).slice(0, 8)) if (idOk(k) && idOk(v)) gear[k] = v;
  return { gear, wpn: idOk(l.wpn) ? l.wpn : null, pet: idOk(l.pet) ? l.pet : null };
}
const cellOk = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && Math.abs(n) < 4096);

export class Hub {
  // opts.max: most players at once (a browser host keeps it small)
  constructor(opts = {}) {
    this.max = opts.max || Infinity;
    this.clients = new Map(); // id -> client
    this.explorers = new Set(); // ids of players in the shared open world
    this.rooms = new Map();   // code -> room
    this.places = new Map();  // place id -> { acts: [] } what happened there (for players who join later)
    this.nextId = 1;
    this.timer = setInterval(() => this.tick(), 66);
  }
  stop() { clearInterval(this.timer); }

  // a new connection. out(msg) delivers a message object to it.
  open(out) {
    const c = { id: this.nextId++, out, profile: cleanProfile(), room: null, team: null, state: null, place: 'world', chatTimes: [], askTimes: [] };
    this.clients.set(c.id, c);
    return c;
  }
  close(c) {
    if (!this.clients.has(c.id)) return;
    this.leaveRoom(c);
    this.leaveWorld(c);
    this.clients.delete(c.id);
  }

  send(c, msg) { try { c.out(msg); } catch {} }
  sendAll(list, msg) { for (const c of list) this.send(c, msg); }
  members(room) { return [...room.players].map((id) => this.clients.get(id)).filter(Boolean); }
  world() { return [...this.explorers].map((id) => this.clients.get(id)).filter(Boolean); }

  roomInfo(room) {
    return {
      code: room.code, mode: room.mode, stage: room.stage, hostId: room.hostId, status: room.status,
      players: this.members(room).map((c) => ({ id: c.id, name: c.profile.name, profile: c.profile, team: c.team })),
    };
  }
  roomList() {
    return [...this.rooms.values()].map((r) => ({ code: r.code, mode: r.mode, stage: r.stage, count: r.players.size, status: r.status }));
  }
  pushRooms() { this.sendAll(this.clients.values(), { t: 'rooms', rooms: this.roomList() }); }
  pushRoom(room) { this.sendAll(this.members(room), { t: 'room', room: this.roomInfo(room) }); }
  sysChat(room, text) { this.sendAll(this.members(room), { t: 'chat', scope: 'room', from: 0, name: 'Shapetown', color: '#ffd23f', text, ts: Date.now() }); }

  makeCode() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code;
    do code = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); while (this.rooms.has(code));
    return code;
  }
  smallerTeam(room) {
    const ms = this.members(room);
    return ms.filter((c) => c.team === 'red').length <= ms.filter((c) => c.team === 'blue').length ? 'red' : 'blue';
  }

  // ---------- the shared open world, and the places in it ----------
  // Everyone in the world gets the players in their own place, and how many are in every place.
  pushWorld() {
    const ws = this.world(), counts = {};
    for (const c of ws) counts[c.place] = (counts[c.place] || 0) + 1;
    // everyone online and where they are (for the friends list and adding friends)
    const everyone = ws.slice(0, 200).map((o) => ({ id: o.id, name: o.profile.name, fid: o.profile.fid, shape: o.profile.shape, color: o.profile.color, place: o.place }));
    for (const c of ws) {
      const players = ws.filter((o) => o.place === c.place).map((o) => ({ id: o.id, name: o.profile.name, profile: o.profile }));
      this.send(c, { t: 'wroster', place: c.place, players, counts, everyone });
    }
  }
  setPlace(c, id) {
    const old = c.place;
    c.place = clean(id, 40) || 'world';
    c.state = null;
    if (old !== c.place) this.tidyPlace(old);
    const pl = this.places.get(c.place);
    // catch up on what the others already did here (buttons pressed, the team gate opened)
    if (pl && c.place !== 'world') for (const a of pl.acts) this.send(c, { t: 'act', ...a, replay: true });
  }
  tidyPlace(id) { if (![...this.explorers].some((x) => this.clients.get(x)?.place === id)) this.places.delete(id); }
  leaveWorld(c) {
    if (!this.explorers.delete(c.id)) return;
    c.state = null;
    this.tidyPlace(c.place);
    this.pushWorld();
  }

  // ---------- rooms ----------
  joinRoom(c, room) {
    if (room.players.size >= MAX_ROOM) return this.send(c, { t: 'error', text: 'That room is full.' });
    if (room.status !== 'lobby') return this.send(c, { t: 'error', text: 'That race already started. Try again in a moment.' });
    this.leaveRoom(c);
    this.leaveWorld(c);
    room.players.add(c.id);
    c.room = room.code;
    c.team = room.mode === 'team' ? this.smallerTeam(room) : null;
    c.state = null;
    this.pushRoom(room);
    this.sysChat(room, `${c.profile.name} joined.`);
    this.pushRooms();
  }
  leaveRoom(c) {
    const room = this.rooms.get(c.room);
    c.room = null; c.team = null; c.state = null;
    if (!room) return;
    room.players.delete(c.id);
    if (!room.players.size) { clearTimeout(room.countTimer); this.rooms.delete(room.code); this.pushRooms(); return; }
    if (room.hostId === c.id) room.hostId = [...room.players][0];
    this.sysChat(room, `${c.profile.name} left.`);
    this.pushRoom(room);
    this.pushRooms();
    this.checkRaceEnd(room);
  }
  startRace(room) {
    room.status = 'countdown';
    room.race = { finishes: new Map(), firstAt: 0, startAt: Date.now() + 3000 };
    for (const c of this.members(room)) c.state = null;
    this.pushRoom(room);
    this.sendAll(this.members(room), { t: 'start', stage: room.stage, mode: room.mode });
    this.pushRooms();
    room.countTimer = setTimeout(() => {
      if (!this.rooms.has(room.code)) return;
      room.status = 'racing';
      // hard limit: a generous multiple of the level's par time
      room.race.deadline = Date.now() + STAGES[room.stage].par * 5000 + 30_000;
      this.pushRoom(room);
    }, 3000);
  }
  checkRaceEnd(room) {
    if (room.status !== 'racing') return;
    const ms = this.members(room);
    const allDone = ms.every((c) => room.race.finishes.has(c.id));
    const now = Date.now();
    if (allDone || now > room.race.deadline || (room.race.firstAt && now > room.race.firstAt + FINISH_GRACE)) this.endRace(room);
  }
  endRace(room) {
    const ms = this.members(room);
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
    this.sendAll(ms, { t: 'results', stage: room.stage, mode: room.mode, ranking, teams });
    this.pushRoom(room);
    this.pushRooms();
  }

  // ---------- messages ----------
  message(c, m) {
    if (!m || typeof m.t !== 'string' || !this.clients.has(c.id)) return;
    const room = this.rooms.get(c.room);
    const isHost = room && room.hostId === c.id;
    switch (m.t) {
      case 'hello':
        if (this.clients.size > this.max) { this.send(c, { t: 'full' }); break; }
        c.profile = cleanProfile(m.profile);
        this.send(c, { t: 'welcome', id: c.id, stages: STAGES.length });
        this.send(c, { t: 'rooms', rooms: this.roomList() });
        break;
      case 'profile':
        c.profile = cleanProfile(m.profile);
        if (room && room.status === 'lobby') this.pushRoom(room);
        if (this.explorers.has(c.id)) this.pushWorld();
        break;
      case 'world':
        if (m.join) {
          this.leaveRoom(c);
          this.explorers.add(c.id);
          this.setPlace(c, m.place);
          this.pushWorld();
        } else this.leaveWorld(c);
        break;
      case 'place':
        if (!this.explorers.has(c.id)) break;
        this.setPlace(c, m.id);
        this.pushWorld();
        break;
      case 'create': {
        const code = this.makeCode();
        const r = { code, mode: m.mode === 'team' ? 'team' : 'race', stage: 0, hostId: c.id, players: new Set(), status: 'lobby', race: null };
        const st = Number(m.stage);
        if (Number.isInteger(st) && st >= 0 && st < STAGES.length) r.stage = st;
        this.rooms.set(code, r);
        this.joinRoom(c, r);
        break;
      }
      case 'join': {
        const r = this.rooms.get(clean(m.code, 4).toUpperCase());
        if (!r) this.send(c, { t: 'error', text: 'No room with that code.' });
        else this.joinRoom(c, r);
        break;
      }
      case 'leave':
        this.leaveRoom(c);
        this.send(c, { t: 'left' });
        break;
      case 'team':
        if (room && room.mode === 'team' && room.status === 'lobby' && (m.team === 'red' || m.team === 'blue')) {
          c.team = m.team;
          this.pushRoom(room);
        }
        break;
      case 'stage': {
        const st = Number(m.stage);
        if (isHost && room.status === 'lobby' && Number.isInteger(st) && st >= 0 && st < STAGES.length) {
          room.stage = st;
          this.pushRoom(room);
          this.pushRooms();
        }
        break;
      }
      case 'start':
        if (isHost && room.status === 'lobby') this.startRace(room);
        break;
      case 'state':
        if (((room && room.status !== 'lobby') || this.explorers.has(c.id)) && Array.isArray(m.p) && m.p.length === 4 && m.p.every(Number.isFinite)) c.state = m.p;
        break;
      case 'act': {
        let act = null;
        if (m.a === 'button' && cellOk(m.b)) act = { a: 'button', b: m.b };
        else if (m.a === 'gem' && Number.isInteger(m.i) && m.i >= 0 && m.i < 1000) act = { a: 'gem', i: m.i };
        else if (m.a === 'push' && cellOk(m.f) && cellOk(m.to)) act = { a: 'push', f: m.f, to: m.to };
        else if ((m.a === 'break' || m.a === 'bridge' || m.a === 'reveal') && cellOk(m.b)) act = { a: m.a, b: m.b };
        else if (m.a === 'team' || m.a === 'done') act = { a: m.a, name: c.profile.name };
        if (!act) break;
        // Team races: teammates share one level
        if (room) {
          if (room.mode === 'team' && room.status !== 'lobby' && act.a !== 'team' && act.a !== 'done')
            this.sendAll(this.members(room).filter((o) => o !== c && o.team === c.team), { t: 'act', ...act });
          break;
        }
        // a mission or mini world: everyone in the same place
        if (!this.explorers.has(c.id) || c.place === 'world' || !PLACE_ACTS.has(act.a)) break;
        let pl = this.places.get(c.place);
        if (!pl) this.places.set(c.place, (pl = { acts: [] }));
        if (act.a !== 'done' && pl.acts.length < 300) pl.acts.push(act);
        this.sendAll(this.world().filter((o) => o !== c && o.place === c.place), { t: 'act', ...act, from: c.id });
        break;
      }
      case 'finish': {
        if (!room || room.status !== 'racing' || room.race.finishes.has(c.id)) break;
        const time = Number(m.time);
        const elapsed = (Date.now() - room.race.startAt) / 1000;
        if (!Number.isFinite(time) || time < minTime(room.stage) || time > elapsed + 2) break; // reject impossible times
        room.race.finishes.set(c.id, Math.round(time * 100) / 100);
        if (!room.race.firstAt) room.race.firstAt = Date.now();
        this.sysChat(room, `${c.profile.name} finished in ${time.toFixed(2)}s!`);
        this.checkRaceEnd(room);
        break;
      }
      // friend requests: to a player by id, or by friend code. The other player has to accept.
      case 'friend':
      case 'friendok': {
        const now = Date.now();
        c.askTimes = c.askTimes.filter((t) => now - t < 30_000);
        if (c.askTimes.length >= 8) { this.send(c, { t: 'error', text: 'Slow down a little with friend requests.' }); break; }
        c.askTimes.push(now);
        const code = clean(m.code, 6).toUpperCase();
        const to = Number.isInteger(m.to) ? this.clients.get(m.to) : code ? [...this.clients.values()].find((o) => o.profile.fid === code) : null;
        if (!to || to === c) { if (m.t === 'friend') this.send(c, { t: 'error', text: code ? 'Nobody with that friend code is online right now.' : 'That player is not online any more.' }); break; }
        this.send(to, { t: m.t === 'friend' ? 'freq' : 'friendok', from: c.id, name: c.profile.name, fid: c.profile.fid, shape: c.profile.shape, color: c.profile.color });
        if (m.t === 'friend') this.send(c, { t: 'freqsent', name: to.profile.name });
        break;
      }
      case 'chat': {
        const text = clean(m.text, 200);
        if (!text) break;
        const now = Date.now();
        c.chatTimes = c.chatTimes.filter((t) => now - t < 5000);
        if (c.chatTimes.length >= 5) { this.send(c, { t: 'error', text: 'Slow down a little: max 5 messages every 5 seconds.' }); break; }
        c.chatTimes.push(now);
        const msg = { t: 'chat', from: c.id, name: c.profile.name, color: c.profile.color, text, ts: now };
        if (m.scope === 'room' && room) this.sendAll(this.members(room), { ...msg, scope: 'room' });
        else this.sendAll(this.clients.values(), { ...msg, scope: 'global' });
        break;
      }
    }
  }

  // position relay (15 Hz) + race timeouts
  tick() {
    for (const room of this.rooms.values()) {
      if (room.status === 'lobby') continue;
      const p = {};
      for (const c of this.members(room)) if (c.state) p[c.id] = c.state;
      this.sendAll(this.members(room), { t: 'states', p });
      this.checkRaceEnd(room);
    }
    if (this.explorers.size > 1) {
      const by = new Map();
      for (const c of this.world()) { if (!by.has(c.place)) by.set(c.place, []); by.get(c.place).push(c); }
      for (const ms of by.values()) {
        if (ms.length < 2) continue;
        const p = {};
        for (const c of ms) if (c.state) p[c.id] = c.state;
        this.sendAll(ms, { t: 'states', p });
      }
    }
  }
}
