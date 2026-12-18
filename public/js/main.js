import { Game } from './game.js';
import { SHAPES, SHAPE_INFO, iconSVG } from './shapes.js';
import { STAGES, starsFor, SHRINES, WORLD } from './stages.js';
import { Net } from './net.js';
import { sfx, music } from './audio.js';

{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#888888');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
const fmt = (t) => (t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : t.toFixed(2));
const starStr = (n) => '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>`;

const COLORS = ['#ff5a5f', '#ffb703', '#8ac926', '#1fb5a8', '#3a86ff', '#ff4fa3', '#f4f1ea', '#2b2d42'];
const FINISHES = [['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['neon', 'Neon']];

let profile = store.get('shape.profile', null) || {
  name: 'Player' + Math.floor(Math.random() * 900 + 100), shape: 'cube', color: '#ff5a5f', finish: 'glossy', eyes: true,
};
const progress = store.get('shape.levels', { best: {}, stars: {}, gems: {} });
progress.gems ||= {};

const state = { screen: 'menu', solo: null, room: null, myId: null, wantMode: 'race', states: {}, inWorld: false };

// ---------- game ----------
let game;
try {
  game = new Game($('view'), {
    onHud, onMessage: toast, onCount, onFinish, onShape, onNeed,
    onNear: (on) => { $('talkBtn').hidden = !on; },
    onTalk: (lines) => openDialog('Villager', lines),
    onShrine, onCrown,
    onRegion: (name) => toast(name, 'info', 1800),
    onSave: () => saveSoon(),
    onState: (p) => net.send('state', { p }),
    onAct: (a) => net.send('act', a),
  });
} catch (err) {
  $('loading').innerHTML = '<b>Shape</b><span>Your browser could not start 3D graphics (WebGL).</span>';
  throw err;
}
game.setProfile(profile);
window.shapeGame = game; // handy for debugging in the console
$('loading').remove();

const net = new Net();

// ---------- screens ----------
function show(name) {
  state.screen = name;
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== name;
  const playing = name === 'game';
  $('hud').hidden = !playing;
  document.body.classList.toggle('playing', playing);
  if (!playing) { $('results').hidden = true; music.play('menu'); }
}
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(b.dataset.back)));

// ---------- profile editor ----------
function renderProfile() {
  $('pName').value = profile.name;
  $('pShapes').innerHTML = SHAPES.map((s) =>
    `<button data-v="${s}" class="${s === profile.shape ? 'on' : ''}" title="${SHAPE_INFO[s].label}" aria-label="${SHAPE_INFO[s].label}">${iconSVG(s, profile.color)}</button>`).join('');
  const custom = !COLORS.includes(profile.color);
  $('pColors').innerHTML = COLORS.map((c) =>
    `<button data-v="${c}" class="${c === profile.color ? 'on' : ''}" aria-label="Colour ${c}"><i style="background:${c}"></i></button>`).join('') +
    `<label class="${custom ? 'on' : ''}" title="Any colour"><input type="color" id="pColor" value="${safeColor(profile.color)}" aria-label="Custom colour"></label>`;
  $('pFinish').innerHTML = FINISHES.map(([v, l]) => `<button data-v="${v}" class="${v === profile.finish ? 'on' : ''}">${l}</button>`).join('');
  $('pEyes').checked = profile.eyes;
}
function saveProfile(patch) {
  profile = { ...profile, ...patch };
  store.set('shape.profile', profile);
  game.setProfile(profile);
  net.send('profile', { profile });
  renderProfile();
  renderShapebar();
}
$('pName').addEventListener('change', (e) => saveProfile({ name: e.target.value.trim().slice(0, 16) || profile.name }));
$('pShapes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) saveProfile({ shape: b.dataset.v }); });
$('pColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) saveProfile({ color: b.dataset.v }); });
$('pColors').addEventListener('change', (e) => { if (e.target.id === 'pColor') saveProfile({ color: e.target.value }); });
$('pFinish').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) saveProfile({ finish: b.dataset.v }); });
$('pEyes').addEventListener('change', (e) => saveProfile({ eyes: e.target.checked }));

// ---------- modes ----------
document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', async () => {
  const m = b.dataset.mode;
  if (m === 'solo') { renderStages(); show('stages'); return; }
  if (m === 'explore') { startExplore(); return; }
  state.wantMode = m;
  if (!net.online && !(await connect())) {
    toast('Team and Competition need the Shape server. Run "npm start" and open it from there.', 'info', 4000);
    return;
  }
  renderCreateMode();
  $('onlineTitle').textContent = m === 'team' ? 'Team play' : 'Competition';
  show('online');
}));

// ---------- solo ----------
const unlocked = (i) => i === 0 || (progress.stars[i - 1] || 0) > 0;
function renderStages() {
  $('stageGrid').innerHTML = STAGES.map((s, i) => {
    const best = progress.best[i], stars = progress.stars[i] || 0;
    return `<button class="stage" data-i="${i}" ${unlocked(i) ? '' : 'disabled'}>
      <span class="num">${i + 1}</span><b>${esc(s.name)}</b><small>${esc(s.blurb)}</small>
      <span class="stars">${starStr(stars)}</span>
      <small>${best ? `Best ${fmt(best)} · par ${fmt(s.par)}` : unlocked(i) ? `Not played yet · par ${fmt(s.par)}` : 'Finish level ' + i + ' to unlock'}</small>
    </button>`;
  }).join('');
}
$('stageGrid').addEventListener('click', (e) => {
  const b = e.target.closest('.stage');
  if (b && !b.disabled) startSolo(+b.dataset.i);
});
function startSolo(i) {
  state.solo = i;
  $('hStage').textContent = STAGES[i].name;
  $('restartBtn').hidden = false;
  resetHud();
  game.start(i, { countdown: 3 });
  music.play('race', i);
  show('game');
}

function quit() {
  if (state.inWorld) { leaveExplore(); return; }
  if (state.room) {
    net.send('leave');
    game.clearRemotes();
    state.room = null;
    game.showroom();
    show('online');
  } else {
    game.showroom();
    renderStages();
    show('stages');
  }
}
$('quitBtn').addEventListener('click', quit);
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (!$('dialog').hidden) { closeDialog(); return; }
  if (!$('chat').hidden) { toggleChat(false); return; }
  if (state.screen === 'game' && $('results').hidden) quit();
});

function onFinish({ time, index, gems, total }) {
  if (state.room) {
    net.send('finish', { time });
    toast(`Finished in ${fmt(time)}! Waiting for the others…`, 'good', 3000);
    return;
  }
  setTimeout(() => music.play('menu'), 1200);
  const stars = starsFor(index, time, gems, total);
  progress.gems[index] = Math.max(progress.gems[index] || 0, gems);
  const prevBest = progress.best[index];
  const isBest = !prevBest || time < prevBest;
  if (isBest) progress.best[index] = time;
  progress.stars[index] = Math.max(progress.stars[index] || 0, stars);
  store.set('shape.levels', progress);
  const par = STAGES[index].par;
  const next = index + 1 < STAGES.length && unlocked(index + 1);
  const tick = (ok) => (ok ? '★' : '<i>★</i>');
  setTimeout(() => showResults(`Level ${index + 1} clear!`,
    `<p class="big">${fmt(time)}</p><p class="bigstars">${starStr(stars)}</p>
     <p class="sub">${isBest ? (prevBest ? 'New best time!' : 'First clear!') : 'Best ' + fmt(prevBest)}</p>
     <p class="sub checks">${tick(true)} Reached the portal · ${tick(gems >= total)} Gems ${gems}/${total} · ${tick(time <= par)} Under par ${fmt(par)}</p>`,
    [['Retry', () => startSolo(index), 'alt'], ...(next ? [['Next level', () => startSolo(index + 1)]] : []), ['Levels', () => { game.showroom(); renderStages(); show('stages'); }, 'alt']]), 900);
}

function showResults(title, body, actions) {
  $('rTitle').textContent = title;
  $('rBody').innerHTML = body;
  $('rActions').replaceChildren(...actions.map(([label, fn, cls]) => {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || '');
    b.textContent = label;
    b.addEventListener('click', () => { $('results').hidden = true; fn(); });
    return b;
  }));
  $('results').hidden = false;
  $('rActions').querySelector('button:last-child')?.focus();
}

// ---------- HUD ----------
function renderShapebar() {
  $('shapebar').innerHTML = SHAPES.map((s, i) =>
    `<button data-s="${s}" aria-label="${SHAPE_INFO[s].label}"><small>${i + 1}</small>${iconSVG(s)}</button>`).join('');
  onShape(game.shape);
}
$('shapebar').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (b) { e.preventDefault(); game.morph(b.dataset.s); }
});
function onShape(shape) {
  for (const b of $('shapebar').children) {
    b.classList.toggle('on', b.dataset.s === shape);
    b.classList.toggle('locked', !!game.known && !game.known.has(b.dataset.s));
  }
}
let lastNeed = null;
function onHud(h) {
  $('hTime').textContent = fmt(h.t);
  $('hGems').textContent = `${h.gems}/${h.total}`;
  $('hShr').textContent = `${h.shrines}/${h.shrineTotal}`;
  // a shape gate is nearby: show which shape it needs and pulse that button
  if (h.need !== lastNeed) {
    lastNeed = h.need;
    $('hNeedBox').hidden = !h.need;
    $('hNeed').innerHTML = h.need ? iconSVG(h.need, '#ffffff') : '';
  }
  for (const b of $('shapebar').children) b.classList.toggle('need', b.dataset.s === h.need && b.dataset.s !== game.shape && (!game.known || game.known.has(h.need)));
}
function onNeed(shape) {
  for (const b of $('shapebar').children) b.classList.toggle('need', b.dataset.s === shape);
}
function onCount(text) {
  const c = $('count');
  c.textContent = text;
  c.hidden = false;
  c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
}
let toastTimer;
function toast(text, kind = 'info', ms = 1100) {
  const t = $('toast');
  t.textContent = text;
  t.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = kind; }, ms);
}

// touch controls: a virtual joystick + jump button (pointer events, multi-touch safe)
{
  const joy = $('joy'), knob = joy.firstElementChild;
  let id = null;
  const move = (e) => {
    const r = joy.getBoundingClientRect(), rad = r.width / 2;
    let x = (e.clientX - r.left - rad) / rad, y = (e.clientY - r.top - rad) / rad;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    knob.style.transform = `translate(${x * rad * 0.6}px,${y * rad * 0.6}px)`;
    game.setStick(Math.abs(x) < 0.15 ? 0 : x, Math.abs(y) < 0.15 ? 0 : y);
  };
  const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; game.setStick(0, 0); };
  joy.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; joy.setPointerCapture(id); move(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
}
$('restartBtn').addEventListener('click', () => { if (!state.room && state.solo != null) startSolo(state.solo); });
addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && state.screen === 'game' && !state.room && state.solo != null && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) startSolo(state.solo);
});
document.querySelectorAll('#touch button').forEach((b) => {
  const set = (v) => (e) => { e.preventDefault(); game.setInput(b.dataset.in, v); b.classList.toggle('down', v); };
  b.addEventListener('pointerdown', set(true));
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});

// ---------- online ----------
async function connect() {
  $('netStatus').textContent = 'Connecting…';
  const ok = await net.connect(profile);
  updateNetStatus();
  return ok;
}
function updateNetStatus() {
  $('netStatus').innerHTML = net.online
    ? '<b>Online</b> · chat and multiplayer ready'
    : 'Offline · Solo works anywhere. Team and Competition need the Shape server.';
}

function renderCreateMode() {
  for (const b of $('createMode').children) b.classList.toggle('on', b.dataset.v === state.wantMode);
}
$('createMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.wantMode = b.dataset.v; renderCreateMode(); } });
$('createBtn').addEventListener('click', () => net.send('create', { mode: state.wantMode, stage: 0 }));
$('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length === 4) net.send('join', { code });
});
$('roomList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) net.send('join', { code: b.dataset.code }); });

function renderRooms(list) {
  $('roomList').innerHTML = list.length ? list.map((r) => `<li><b class="code">${esc(r.code)}</b>
    <span>${r.mode === 'team' ? 'Team' : 'Competition'} · ${esc(STAGES[r.stage]?.name)} · ${r.count}/8${r.status !== 'lobby' ? ' · racing' : ''}</span>
    <button class="btn small" data-code="${esc(r.code)}" ${r.status !== 'lobby' ? 'disabled' : ''}>Join</button></li>`).join('')
    : '<li class="empty">No open rooms yet. Create one and share the code.</li>';
}

$('roomStage').innerHTML = STAGES.map((s, i) => `<option value="${i}">${i + 1}. ${esc(s.name)}</option>`).join('');
$('roomStage').addEventListener('change', (e) => net.send('stage', { stage: +e.target.value }));
$('startRace').addEventListener('click', () => net.send('start'));
$('leaveRoom').addEventListener('click', () => { net.send('leave'); state.room = null; show('online'); updateChatTabs(); });
$('copyCode').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(state.room.code); toast('Room code copied', 'info'); }
  catch { toast('Code: ' + state.room.code, 'info', 2500); }
});
$('roomPlayers').addEventListener('click', (e) => { const b = e.target.closest('[data-team]'); if (b) net.send('team', { team: b.dataset.team }); });

function playerLi(p, r) {
  const tags = [p.id === r.hostId && 'host', p.id === state.myId && 'you'].filter(Boolean).join(', ');
  return `<li>${iconSVG(p.profile.shape, safeColor(p.profile.color))}${esc(p.name)} ${tags ? `<small>(${tags})</small>` : ''}</li>`;
}
function renderRoom() {
  const r = state.room;
  const host = r.hostId === state.myId;
  $('roomCode').textContent = r.code;
  $('roomMode').textContent = r.mode === 'team'
    ? 'Team · Red vs Blue. Points by finishing place (10, 8, 6, 5…); the team with more points wins.'
    : 'Competition · first across the line wins. Points by place.';
  $('roomStage').value = r.stage;
  $('roomStage').disabled = !host;
  if (r.mode === 'team') {
    $('roomPlayers').innerHTML = ['red', 'blue'].map((t) => {
      const ps = r.players.filter((p) => p.team === t);
      const mine = r.players.find((p) => p.id === state.myId)?.team === t;
      return `<div class="team ${t}"><h3>${t === 'red' ? 'Red' : 'Blue'} team
        ${mine ? '' : `<button class="btn alt small" data-team="${t}">Join ${t}</button>`}</h3>
        <ul>${ps.map((p) => playerLi(p, r)).join('') || '<li><small>Nobody yet</small></li>'}</ul></div>`;
    }).join('');
  } else {
    $('roomPlayers').innerHTML = `<div class="team"><h3>Racers <small>${r.players.length}/8</small></h3><ul>${r.players.map((p) => playerLi(p, r)).join('')}</ul></div>`;
  }
  $('startRace').hidden = !host;
  $('waitHost').hidden = host;
}

net.on('welcome', (m) => { state.myId = m.id; updateNetStatus(); });
net.on('rooms', (m) => renderRooms(m.rooms));
net.on('error', (m) => toast(m.text, 'bad', 2500));
net.on('left', () => { state.room = null; updateChatTabs(); });
net.on('offline', () => {
  updateNetStatus();
  if (state.room) {
    state.room = null;
    game.clearRemotes();
    game.showroom();
    show('menu');
  }
  updateChatTabs();
  toast('Lost connection to the server. Reconnecting…', 'bad', 3000);
});
net.on('reconnected', () => {
  updateNetStatus();
  toast('Back online', 'good');
  if (state.inWorld) { game.online = true; net.send('world', { join: true }); }
});
net.on('wroster', (m) => {
  if (!state.inWorld) return;
  const ids = new Set();
  for (const p of m.players) {
    if (p.id === state.myId) continue;
    ids.add(p.id);
    if (!game.remotes.has(p.id)) game.addRemote(p.id, p);
  }
  for (const id of [...game.remotes.keys()]) if (!ids.has(id)) game.removeRemote(id);
});

net.on('room', (m) => {
  const first = !state.room || state.room.code !== m.room.code;
  state.room = m.room;
  updateChatTabs();
  if (first) { chat.msgs.room = []; setTab('room'); }
  if (m.room.status === 'lobby' && state.screen !== 'game') { renderRoom(); show('room'); }
  // somebody left mid-race
  for (const id of game.remotes.keys()) if (!m.room.players.some((p) => p.id === id)) game.removeRemote(id);
  if (state.screen === 'room' || first) renderRoom();
});

net.on('start', (m) => {
  state.inWorld = false;
  game.clearRemotes();
  state.states = {};
  for (const p of state.room.players) if (p.id !== state.myId) game.addRemote(p.id, p);
  $('hStage').textContent = STAGES[m.stage].name;
  $('restartBtn').hidden = true;
  resetHud();
  game.start(m.stage, { online: true, shared: m.mode === 'team', countdown: 3 });
  music.play('race', m.stage);
  show('game');
});

net.on('act', (m) => game.applyAct(m));

net.on('states', (m) => {
  state.states = m.p;
  for (const [id, p] of Object.entries(m.p)) if (+id !== state.myId) game.updateRemote(+id, p);
});

net.on('results', (m) => {
  const rows = m.ranking.map((r, i) => `<tr class="${r.id === state.myId ? 'me' : ''}">
    <td>${r.time != null ? i + 1 : '–'}</td>
    <td><span class="dot" style="background:${r.team ? `var(--${r.team})` : safeColor(r.color)}"></span>${esc(r.name)}</td>
    <td>${r.time != null ? fmt(r.time) : 'DNF'}</td><td>${r.points} pts</td></tr>`).join('');
  const teams = m.teams ? `<div class="teamscore"><span class="red">Red ${m.teams.red}</span><span class="blue">${m.teams.blue} Blue</span></div>` : '';
  const title = m.teams
    ? (m.teams.winner === 'tie' ? "It's a tie!" : `${m.teams.winner === 'red' ? 'Red' : 'Blue'} team wins!`)
    : (m.ranking[0]?.time != null ? `${m.ranking[0].name} wins!` : 'Nobody finished');
  const back = () => { game.clearRemotes(); game.showroom(); renderRoom(); show('room'); };
  showResults(title, `${teams}<table class="rank">${rows}</table>`, [['Back to room', back]]);
});

// ---------- chat ----------
const chat = { tab: 'global', msgs: { global: [], room: [] }, unread: 0, muted: new Set(store.get('shape.muted', [])) };
function toggleChat(open = $('chat').hidden) {
  $('chat').hidden = !open;
  $('chatBtn').hidden = open;
  if (open) {
    if (!net.online) connect().then(renderChat);
    chat.unread = 0; renderUnread(); renderChat();
    $('chatInput').focus();
  }
}
$('chatBtn').addEventListener('click', () => toggleChat(true));
$('chatClose').addEventListener('click', () => toggleChat(false));
function setTab(tab) {
  chat.tab = tab;
  for (const b of document.querySelectorAll('.tabs [data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
  renderChat();
}
document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
function updateChatTabs() {
  document.querySelector('.tabs [data-tab=room]').disabled = !state.room;
  if (!state.room && chat.tab === 'room') setTab('global');
}
function renderUnread() { $('unread').hidden = !chat.unread; $('unread').textContent = chat.unread; }
function renderChat() {
  if ($('chat').hidden) return;
  const box = $('msgs');
  if (!net.online) {
    box.innerHTML = '<p class="msg none">Chat needs the Shape server. Run "npm start" and open the game from it to talk with other players.</p>';
    return;
  }
  const list = chat.msgs[chat.tab].filter((m) => !chat.muted.has(m.name) || m.from === state.myId);
  box.innerHTML = list.length ? list.map((m) => m.from === 0
    ? `<div class="msg sys">${esc(m.text)}</div>`
    : `<div class="msg"><span class="dot" style="background:${safeColor(m.color)}"></span><button class="who" data-name="${esc(m.name)}" data-id="${m.from}">${esc(m.name)}</button> ${esc(m.text)}</div>`).join('')
    : `<p class="msg none">${chat.tab === 'room' ? 'Room chat: only players in this room see it.' : 'Lobby chat: everyone online sees it. Say hi!'}</p>`;
  box.scrollTop = box.scrollHeight;
}
$('msgs').addEventListener('click', (e) => {
  const b = e.target.closest('.who');
  if (!b || +b.dataset.id === state.myId) return;
  const n = b.dataset.name;
  if (chat.muted.has(n)) { chat.muted.delete(n); toast(`Unmuted ${n}`, 'info'); }
  else { chat.muted.add(n); toast(`Muted ${n}`, 'info'); }
  store.set('shape.muted', [...chat.muted]);
  renderChat();
});
net.on('chat', (m) => {
  const list = chat.msgs[m.scope];
  if (!list) return;
  list.push(m);
  if (list.length > 150) list.shift();
  if (chat.muted.has(m.name) && m.from !== state.myId) return;
  if ($('chat').hidden) { chat.unread++; renderUnread(); if (m.from !== 0) sfx.chat(); }
  else if (m.scope !== chat.tab) { chat.unread++; renderUnread(); }
  renderChat();
});
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('chatInput').value.trim();
  if (!text || !net.online) return;
  net.send('chat', { scope: chat.tab, text });
  $('chatInput').value = '';
});
$('chatInput').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.blur(); toggleChat(false); } });
addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) && $('chat').hidden) { e.preventDefault(); toggleChat(true); }
});

// ---------- explore: the open world ----------
const WORLD_KEY = 'shape.world.v1';
const loadWorld = () => store.get(WORLD_KEY, null);
let saveTimer = null;
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const sv = game.getSave();
  if (sv) store.set(WORLD_KEY, sv);
}
function saveSoon() { if (!saveTimer) saveTimer = setTimeout(saveNow, 800); }
setInterval(() => { if (state.inWorld) saveNow(); }, 5000);
addEventListener('visibilitychange', () => { if (document.hidden && state.inWorld) saveNow(); });

function renderExploreCard() {
  const sv = loadWorld();
  const totalGems = WORLD.map.join('').split('*').length - 1, totalShr = Object.keys(SHRINES).length;
  $('exploreTitle').textContent = sv ? 'Continue exploring' : 'Explore Shape Isles';
  $('exploreSub').textContent = sv
    ? `Shrines ${sv.shrines?.length || 0}/${totalShr} · Gems ${sv.gems?.length || 0}/${totalGems}${sv.crown ? ' · Crown found!' : ''} · everyone online shares the world`
    : 'An open world of islands, shrines and secrets · everyone online shares it';
  $('resetWorld').hidden = !sv;
  $('resetWorld').textContent = 'Start a new adventure';
}
let resetArmed = false;
$('resetWorld').addEventListener('click', () => {
  if (!resetArmed) { resetArmed = true; $('resetWorld').textContent = 'Tap again to erase your adventure'; setTimeout(() => { resetArmed = false; renderExploreCard(); }, 3000); return; }
  resetArmed = false;
  try { localStorage.removeItem(WORLD_KEY); } catch { /* ignore */ }
  renderExploreCard();
  toast('Fresh adventure ready', 'info');
});

function startExplore() {
  state.inWorld = true;
  state.solo = null;
  game.clearRemotes();
  game.startWorld(loadWorld(), { online: net.online });
  if (net.online) net.send('world', { join: true });
  else connect().then((ok) => { if (ok && state.inWorld) { game.online = true; net.send('world', { join: true }); } });
  $('hStage').textContent = WORLD.name;
  $('restartBtn').hidden = true;
  $('quitBtn').textContent = 'Menu';
  $('hShrBox').hidden = false;
  $('hTime').hidden = true;
  music.play('world');
  show('game');
  if (!loadWorld()) {
    openDialog('Shape Isles', [`Welcome, ${profile.name}! ` + (profile.shape === 'cube' ? 'You start out knowing the Cube.' : `You know two shapes: the Cube and your own ${SHAPE_INFO[profile.shape].label}.`),
      'Walk with WASD or the arrow keys (or the joystick). Talk to villagers with E.',
      'Find the five shrines to learn new shapes, and see what waits at the Summit.']);
  }
  saveNow();
}
function leaveExplore() {
  saveNow();
  state.inWorld = false;
  net.send('world', { join: false });
  game.clearRemotes();
  closeDialog();
  $('talkBtn').hidden = true;
  game.showroom();
  renderExploreCard();
  show('menu');
}
const resetHud = () => { $('quitBtn').textContent = 'Quit'; $('hShrBox').hidden = true; $('hTime').hidden = false; $('talkBtn').hidden = true; };

function onShrine(shape, learned) {
  const label = SHAPE_INFO[shape].label, n = SHAPES.indexOf(shape) + 1;
  openDialog(`Shrine of the ${label}`, learned
    ? [`You learned the ${label}!`, `Press ${n} (or tap it on the shape bar) to morph. ${label} gates will let you through now.`]
    : [`You already know the ${label}, but the shrine glows for you anyway.`]);
}
function onCrown({ gems, total, time }) {
  const mins = Math.max(1, Math.round(time / 60));
  openDialog('The Crown of Shape Isles', ['You reached the crown at the top of the world!',
    `You found ${gems} of ${total} gems in about ${mins} minute${mins === 1 ? '' : 's'}.`,
    'Shape Isles is yours to roam. Keep exploring, or race friends in Team and Competition.']);
}

// dialog box (villagers, shrines)
let dlg = null;
function openDialog(who, lines) {
  dlg = { lines: lines.slice(), i: 0 };
  game.paused = true;
  $('dlgWho').textContent = who;
  showLine();
  $('dialog').hidden = false;
  $('dlgNext').focus();
}
function showLine() {
  $('dlgText').textContent = dlg.lines[dlg.i];
  $('dlgNext').textContent = dlg.i < dlg.lines.length - 1 ? 'Next' : 'Close';
}
function nextLine() {
  if (!dlg) return;
  if (++dlg.i >= dlg.lines.length) closeDialog(); else showLine();
}
function closeDialog() {
  dlg = null;
  $('dialog').hidden = true;
  game.paused = false;
  for (const k in game.input) game.input[k] = false;
}
$('dlgNext').addEventListener('click', nextLine);
$('talkBtn').addEventListener('click', () => game.interact());
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (dlg && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeDialog(); return; }
  if (dlg && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); nextLine(); return; }
  if (e.code === 'KeyE' && state.inWorld && state.screen === 'game' && game.lv?.near) { e.stopImmediatePropagation(); game.interact(); }
}, true);

// ---------- music + sound toggles ----------
function renderAudio() {
  for (const [id, on, word] of [['musicBtn', music.on, 'Music'], ['hudMusic', music.on, 'Music'], ['sfxBtn', sfx.on, 'Sounds']]) {
    $(id).textContent = `${word} ${on ? 'on' : 'off'}`;
    $(id).setAttribute('aria-pressed', on);
  }
}
const toggleMusic = () => { music.toggle(); renderAudio(); };
$('musicBtn').addEventListener('click', toggleMusic);
$('hudMusic').addEventListener('click', toggleMusic);
$('sfxBtn').addEventListener('click', () => { sfx.toggle(); renderAudio(); });
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { toggleMusic(); toast(music.on ? 'Music on' : 'Music off', 'info'); }
});

// ---------- boot ----------
renderAudio();
renderExploreCard();
renderProfile();
renderShapebar();
updateChatTabs();
show('menu');
connect();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* not allowed here */ });
}
}
