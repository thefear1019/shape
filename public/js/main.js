import { Game, GFX, mixColors } from './game.js';
import { Vector3 as THREE_V } from 'three';
import { SHAPES, SHAPE_INFO, iconSVG } from './shapes.js';
import { STAGES, starsFor, SHRINES, WORLD, buildWorld, KEYS, MOVES } from './stages.js';
import { Net } from './net.js';
import { sfx, music } from './audio.js';
import { WEAPONS, WEAPON_ORDER, SKILLS, DIFFICULTY, MOVES_INFO, getDifficulty, setDifficulty } from './combat.js';
import { ITEMS, SLOTS, SHOP_TABS, SKILL_LEVELS, SKILL_ICONS, WEAPON_ICONS, ITEM_ICONS, upgradeCost, spentPoints, NATURES, TREES, PERKS, spentOn } from './items.js';
import { drawMap } from './minimap.js';
import { DressingRoom } from './dressing.js';
import { ERRANDS, ERRAND, stepOf } from './errands.js';
import { ACTIONS, is, keysFor, keyName, keyLabel, setBind, clearBind, resetBinds, RESERVED, slots } from './controls.js';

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
    onCharPick: (s) => openCharPicker(s),
    onNear: (on, label) => { const b = $('talkBtn'); b.hidden = !on; if (on) b.textContent = phone ? label || 'Talk' : `${label || 'Talk'} (${keyLabel('nextShape')})`; b.classList.toggle('locked', !!label?.startsWith('🔒')); },
    onBreak: (what, by) => { const cb = game.combat; if (!cb) return; checkTeamErrands(); const k = what === 'tree' ? 'trees' : what === 'rock' ? 'rocks' : 'cracks'; cb.stats[k] = (cb.stats[k] || 0) + 1; if (by && by !== 'remote') cb.stats.teamwork = (cb.stats.teamwork || 0) + 1; },
    onBridge: () => { const cb = game.combat; if (cb) cb.stats.bridges = (cb.stats.bridges || 0) + 1; },
    onSecret: () => { const cb = game.combat; if (cb) cb.stats.secrets = (cb.stats.secrets || 0) + 1; banner('Secret passage!', 'You found a hidden way'); },
    onPickup: (kind, n) => { updateMarks(); toast(`+1 ${kind === 'log' ? 'Log' : 'Stone'} (${n} in your bag)`, 'good', 1300); },
    onTalk: (n) => talkTo(n), onKill: (e) => onKill(e),
    onShrine, onCrown,
    onRegion: (name) => { toast(name, 'info', 1800); onRegionChange(name); },
    onSave: () => { saveSoon(); if (state.inWorld) checkRewards(); },
    onGem, onDiscover: (name) => { banner('New area discovered', name); onRegionChange(name); },
    onGraphics: (...a) => renderGfx(...a),
    onReticle: () => updateReticle(),
    onZoom: (z, quiet) => { renderZoom(); if (!quiet) toast(`Zoom ${Math.round(100 / z)}%`, 'info', 900); },
    onCombat, onHit, onHurt, onMoney, onTarget, onBoss, onBossDefeated, onSkill, onKey,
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
  document.documentElement.classList.toggle('docscroll', !playing);
  window.scrollTo(0, 0);
  if (!playing) { $('results').hidden = true; music.play('menu'); }
}
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(b.dataset.back)));
// narrow screens: Customise / More modes open as sheets over the bottom; the camera lifts your shape above them
function menuSheet(which) {
  $('menu').classList.toggle('sheet-custom', which === 'custom');
  $('menu').classList.toggle('sheet-modes', which === 'modes');
  game.showroomLift = which ? 1 : 0;
  if (which) window.scrollTo(0, 0);
}
$('qpCustom').addEventListener('click', () => menuSheet('custom'));
$('qpModes').addEventListener('click', () => menuSheet('modes'));
document.querySelectorAll('.sheetdone').forEach((b) => b.addEventListener('click', () => menuSheet(null)));

// ---------- profile editor ----------
let colorSlot = 0;
function renderProfile() {
  $('pName').value = profile.name;
  $('pShapes').innerHTML = SHAPES.map((s) =>
    `<button data-v="${s}" class="${s === profile.shape ? 'on' : ''}" aria-label="${SHAPE_INFO[s].label}">${iconSVG(s, profile.color)}</button>`).join('');
  // colour mix: 1, 2 or 3 colours; the palette sets whichever colour slot is picked
  const mix = profile.mix || 1, slotKeys = ['color', 'color2', 'color3'];
  if (colorSlot >= mix) colorSlot = 0;
  const cur = profile[slotKeys[colorSlot]] || profile.color;
  $('pMix').innerHTML = [[1, 'One colour'], [2, 'Two'], [3, 'Three']].map(([v, l]) => `<button data-mix="${v}" class="${v === mix ? 'on' : ''}">${l}</button>`).join('');
  const cols = mixColors(profile);
  $('pSlots').innerHTML = mix > 1 ? cols.map((c, i) => `<button data-slot="${i}" class="${i === colorSlot ? 'on' : ''}" title="Pick colour ${i + 1}"><i style="background:${c}"></i>${['Top', mix === 3 ? 'Middle' : 'Bottom', 'Bottom'][i]}</button>`).join('') +
    `<span class="preview" style="background:linear-gradient(90deg,${cols.join(',')})" aria-hidden="true"></span>` : '';
  const custom = !COLORS.includes(cur);
  $('pColors').innerHTML = COLORS.map((c) =>
    `<button data-v="${c}" class="${c === cur ? 'on' : ''}" aria-label="Colour ${c}"><i style="background:${c}"></i></button>`).join('') +
    `<label class="${custom ? 'on' : ''}" title="Any colour"><input type="color" id="pColor" value="${safeColor(cur)}" aria-label="Custom colour"></label>`;
  $('pFinish').innerHTML = FINISHES.map(([v, l]) => `<button data-v="${v}" class="${v === profile.finish ? 'on' : ''}">${l}</button>`).join('');
  $('pEyes').checked = profile.eyes;
  const nat = NATURES[profile.shape], sk = SKILLS[profile.shape];
  $('pNature').innerHTML = `<b>${SHAPE_INFO[profile.shape].label} · ${nat.name}</b><br>${nat.desc}.<br>Skill: <b>${sk.name}</b>. In Shape Isles you play this character the whole way; arenas still let you morph.`;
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
const slotKey = () => ['color', 'color2', 'color3'][colorSlot];
$('pColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) saveProfile({ [slotKey()]: b.dataset.v }); });
$('pColors').addEventListener('change', (e) => { if (e.target.id === 'pColor') saveProfile({ [slotKey()]: e.target.value }); });
$('pMix').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mix]');
  if (!b) return;
  const mix = +b.dataset.mix, patch = { mix };
  // new colour slots start with colours that go well together
  if (mix >= 2 && !profile.color2) patch.color2 = profile.color === '#3a86ff' ? '#ff4fa3' : '#3a86ff';
  if (mix >= 3 && !profile.color3) patch.color3 = '#ffd23f';
  colorSlot = mix > 1 ? mix - 1 : 0;
  saveProfile(patch);
});
$('pSlots').addEventListener('click', (e) => { const b = e.target.closest('[data-slot]'); if (b) { colorSlot = +b.dataset.slot; renderProfile(); } });
$('pFinish').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) saveProfile({ finish: b.dataset.v }); });
$('pEyes').addEventListener('change', (e) => saveProfile({ eyes: e.target.checked }));

// ---------- modes ----------
document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', async () => {
  const m = b.dataset.mode;
  menuSheet(null);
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
// phones: Menu, Music and Settings hide behind one button
const setMore = (on) => { document.body.classList.toggle('hudmore', on); $('moreBtn').setAttribute('aria-expanded', on); };
$('moreBtn').addEventListener('click', () => setMore(!document.body.classList.contains('hudmore')));
document.querySelector('.hudbtns').addEventListener('click', () => setMore(false));
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  // Esc that only frees the mouse (third person) does not quit
  if (document.pointerLockElement) { document.exitPointerLock(); return; }
  if (performance.now() - (game.unlockedAt || -1e9) < 400) return;
  if (!$('dialog').hidden) { closeDialog(); return; }
  if (!$('shop').hidden) { closeShop(); return; }
  if (!$('inv').hidden) { closeInv(); return; }
  if (!$('bigmap').hidden) { closeMap(); return; }
  if (!$('settings').hidden) { closeSettings(); return; }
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
  for (let i = 0; i < stars; i++) setTimeout(() => sfx.star(i), 900 + 250 + i * 350);
  setTimeout(() => {
    award('arena1');
    if (stars === 3) award('arena3');
    if (STAGES.every((_, i) => progress.best[i])) award('arenaall');
  }, 2300);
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
    `<p class="big">${fmt(time)}</p><p class="bigstars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : 'off'}" style="animation-delay:${0.25 + i * 0.35}s">★</span>`).join('')}</p>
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
  if (b) { e.preventDefault(); if (state.inWorld) openCharPicker(); else game.morph(b.dataset.s); }
});
let lastShape = null;
function onShape(shape) {
  if (state.inWorld && game.combat && lastShape && shape !== lastShape) toast(`${SHAPE_INFO[shape].label}: ${SKILLS[shape].name} (${keyLabel('skill')})`, 'info', 1400);
  lastShape = shape;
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
  if (is('reload', e.code) && state.screen === 'game' && !state.room && state.solo != null && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) startSolo(state.solo);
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
  if (is('chat', e.code) && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) && $('chat').hidden && $('settings').hidden) { e.preventDefault(); toggleChat(true); }
});

// ---------- rewards: XP, levels, badges, flying gems ----------
const W0 = buildWorld();
const WORLD_GEMS = W0.gems.length, NPC_TOTAL = W0.npcs.length, REGION_TOTAL = WORLD.regions.length;
const xpOf = (s) => (s.gems?.length || 0) * 10 + (s.shrines?.length || 0) * 50 + (s.talked?.length || 0) * 5 +
  Math.max(0, (s.visited?.length || 1) - 1) * 20 + (s.crown ? 100 : 0) +
  killsOf(s) * 5 + (s.quests?.length || 0) * 25;
const killsOf = (s) => Object.values(s.stats?.kills || {}).reduce((a, b) => a + b, 0);
const levelStart = (l) => [0, 0, 40, 120, 240, 400, 600][l] ?? 600 + 250 * (l - 6);
const levelOf = (xp) => { let l = 1; while (xp >= levelStart(l + 1)) l++; return l; };
let lastXp = null;
function renderXp(xp) {
  const l = levelOf(xp), a = levelStart(l), b = levelStart(l + 1);
  game.moveLv = l;
  $('hLv').textContent = `Lv ${l}`;
  $('hXpFill').style.width = `${Math.round((xp - a) / (b - a) * 100)}%`;
  $('hXpTxt').textContent = `${xp - a}/${b - a} XP`;
}
function checkRewards() {
  const sv = worldSave();
  if (!sv) return;
  checkQuests(sv);
  sv.quests = [...questsDone];
  const xp = xpOf(sv);
  if (lastXp != null && xp > lastXp) {
    floater(`+${xp - lastXp} XP`, $('xp'), 'xpf');
    sfx.xp();
    $('xp').classList.remove('bump'); void $('xp').offsetWidth; $('xp').classList.add('bump');
    const before = levelOf(lastXp), after = levelOf(xp);
    if (after > before) setTimeout(() => {
      const learnt = MOVES.filter((m) => m.lv > before && m.lv <= after);
      banner('Level up!', `Explorer level ${after}${learnt.length ? ' · New move: ' + learnt.map((m) => m.name).join(', ') : ''}`, 'lvl'); sfx.levelup(); game.celebrate(140);
      if (learnt.length) setTimeout(() => toast(learnt.map((m) => `${m.name}: ${m.desc}`).join(' · '), 'good', 5000), 1600);
    }, dlg ? 1400 : 500);
  }
  lastXp = xp;
  renderXp(xp);
  for (const b of BADGES) if (b.w && b.w(sv)) award(b.id);
}

const BADGES = [
  { id: 'gem1', name: 'Shiny!', desc: 'Pick up your first gem in Shape Isles', w: (s) => s.gems.length >= 1 },
  { id: 'gem10', name: 'Magpie', desc: 'Collect 10 gems in Shape Isles', w: (s) => s.gems.length >= 10 },
  { id: 'gemall', name: 'Gem hoarder', desc: 'Collect every gem in Shape Isles', w: (s) => s.gems.length >= WORLD_GEMS },
  { id: 'combo3', name: 'Combo!', desc: 'Grab 3 gems in a quick chain' },
  { id: 'shrine1', name: 'Key holder', desc: 'Find a key at a shrine', w: (s) => s.shrines.length >= 1 },
  { id: 'shrineall', name: 'Keymaster', desc: 'Find all five keys', w: (s) => s.shrines.length >= 5 },
  { id: 'secret', name: 'Snoop', desc: 'Find a secret passage', w: (s) => (s.stats?.secrets || 0) >= 1 },
  { id: 'team', name: 'Better together', desc: 'Let a friend smash or chop something for you', w: (s) => (s.stats?.teamwork || 0) >= 1 },
  { id: 'talk', name: 'Friendly', desc: 'Talk to every villager', w: (s) => s.talked.length >= NPC_TOTAL },
  { id: 'roam', name: 'Wanderer', desc: 'Discover every area of Shape Isles', w: (s) => (s.visited || []).length >= REGION_TOTAL },
  { id: 'crown', name: 'Crowned', desc: 'Reach the crown at the Summit', w: (s) => s.crown },
  { id: 'titan', name: 'Giant slayer', desc: 'Defeat the Titan', w: (s) => (s.stats?.titan || 0) >= 1 },
  { id: 'maxskill', name: 'Skill master', desc: 'Raise a character skill to level 3', w: (s) => Object.values(s.skillLv || {}).some((l) => l >= 3) },
  { id: 'arena1', name: 'Arena rookie', desc: 'Clear an arena level' },
  { id: 'arena3', name: 'Flawless', desc: 'Get 3 stars on an arena level' },
  { id: 'arenaall', name: 'Champion', desc: 'Clear all six arena levels' },
];
const badges = new Set(store.get('shape.badges', []));
const badgeQueue = [];
function award(id) {
  if (badges.has(id)) return;
  badges.add(id);
  store.set('shape.badges', [...badges]);
  badgeQueue.push(BADGES.find((b) => b.id === id));
  if (badgeQueue.length === 1) nextBadge();
  renderExploreCard();
}
function nextBadge() {
  const b = badgeQueue[0];
  if (!b) return;
  const el = $('badgePop');
  el.querySelector('b').textContent = b.name;
  el.querySelector('small').textContent = b.desc;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  setTimeout(() => sfx.badge(), 150);
  setTimeout(() => { el.classList.remove('show'); badgeQueue.shift(); setTimeout(nextBadge, 350); }, 2800);
}

// text that pops up and floats away (combo, +XP)
function floater(text, at, cls = '') {
  const el = document.createElement('div');
  el.className = 'floater ' + cls;
  el.textContent = text;
  const r = at instanceof Element ? at.getBoundingClientRect() : null;
  const x = r ? r.left + r.width / 2 : at.x, y = r ? r.bottom + 30 : at.y - 40;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  document.body.append(el);
  setTimeout(() => el.remove(), 1200);
}

let bannerTimer = null;
function banner(top, main, cls = '') {
  const el = $('banner');
  $('bnTop').textContent = top;
  $('bnMain').textContent = main;
  el.className = cls; el.hidden = false; void el.offsetWidth; el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.hidden = true; el.className = ''; }, 2600);
}

// a gem flies from where you picked it up into the gem counter
function onGem({ combo, at }) {
  const box = $('hGems').closest('.pill'), r = box.getBoundingClientRect();
  const el = document.createElement('span');
  el.className = 'ico gem-ico flygem';
  document.body.append(el);
  const tx = r.left + 22, ty = r.top + r.height / 2;
  const anim = el.animate([
    { transform: `translate(${at.x}px,${at.y}px) translate(-50%,-50%) scale(1.6)` },
    { transform: `translate(${(at.x + tx) / 2}px,${Math.min(at.y, ty) - 60}px) translate(-50%,-50%) scale(1.3)`, offset: 0.4 },
    { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) scale(.7)` },
  ], { duration: 650, easing: 'ease-in' });
  anim.onfinish = () => { el.remove(); box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); };
  if (combo >= 2) floater(combo >= 5 ? `Combo x${combo}! Amazing!` : `Combo x${combo}!`, at, 'combo c' + Math.min(combo, 5));
  if (combo >= 3) award('combo3');
}

// ---------- quests ----------
const QUESTS = [
  { id: 'hello', title: 'Say hello', desc: 'Talk to 3 villagers in Shape Village', goal: 3, p: (s) => s.talked.length, reward: 150, hint: "Villagers stand around Shape Village. Walk up to one and press E (or Talk)." },
  { id: 'pest', title: 'Pest control', desc: 'Defeat 5 enemies outside the village', goal: 5, p: (s) => killsOf(s), reward: 250, hint: "Leave the village through any bridge. Blobs and Spikers wait in the Cube Maze just south." },
  { id: 'shrine', title: 'Shrine seeker', desc: 'Find the Blue key at the shrine in the Cube Maze', goal: 1, p: (s) => s.shrines.length, reward: 150, hint: "The Cube Maze is south of the village. Its shrine glows; the minimap shows it. A key opens every locked gate of its colour." },
  { id: 'gear', title: 'Gear up', desc: 'Buy something at the Shape Village shop (B)', goal: 1, p: (s) => s.stats.buys, reward: 100, hint: "Stand in Shape Village and press B, or tap Shop. Potions are cheap!" },
  { id: 'upgrade', title: 'Level up', desc: 'Spend a skill point in your skill tree (Bag, I)', goal: 1, p: (s) => Math.min(1, spentPoints(s.skillLv || {}) + (s.perks || []).length), reward: 150, hint: "Explorer levels and keys give skill points. Open the Bag (I), go to Skills, then level your skill or unlock a perk." },
  { id: 'bounce', title: 'Bounce house', desc: 'Stomp 3 enemies by landing on them', goal: 3, p: (s) => s.stats.stomps || 0, reward: 200, hint: "Jump, then fall onto an enemy from above. Double jump to get extra height." },
  { id: 'leap', title: 'Leap of faith', desc: 'Run and jump for a long jump, then double jump in the air (level 2)', goal: 2, p: (s) => Math.min(1, s.stats.longjumps || 0) + Math.min(1, s.stats.djumps || 0), reward: 150, hint: "Hold Run, then jump while moving. Press jump again in the air for the double jump." },
  { id: 'crusher', title: 'Crusher', desc: 'Hit 5 enemies with a slide crush or a ground pound (level 3)', goal: 5, p: (s) => (s.stats.crushHits || 0) + (s.stats.poundHits || 0), reward: 250, hint: "Press crouch while running to slide crush, or crouch in the air to ground pound." },
  { id: 'roll', title: 'Roll with it', desc: 'Slide under the low bar on the Cube Maze\'s west side', goal: 1, p: (s) => s.stats.bars, reward: 200, hint: "The Ball slides under with its skill. Everyone else learns to slide at explorer level 3: run, then crouch." },
  { id: 'shove', title: 'Heavy lifting', desc: 'Shove 3 crates', goal: 3, p: (s) => s.stats.shoves, reward: 200, hint: "Crates sit in the Crate Garden (west). Walk into one to push it." },
  { id: 'turret', title: 'Turret trouble', desc: 'Destroy 3 Spikers (the purple turrets)', goal: 3, p: (s) => s.stats.kills.spiker || 0, reward: 300, hint: "Spikers are the purple turrets. Shoot from behind cover, or rush in and use a skill." },
  { id: 'star', title: 'Star struck', desc: 'Go through the star door on the Cube Maze\'s east side', goal: 1, p: (s) => s.stats.stardoors, reward: 250, hint: "The Star walks right in, and so does anyone with a Star friend (Twinkle, in the village) or the Gold key from the Crate Garden shrine." },
  { id: 'gems', title: 'Collector', desc: 'Collect 10 gems', goal: 10, p: (s) => s.gems.length, reward: 300, hint: "Gems show as light blue dots on the minimap. Press Tab for the whole map." },
  { id: 'skilled', title: 'Signature move', desc: 'Use your character\'s skill 15 times', goal: 15, p: (s) => s.stats.skills || 0, reward: 250, hint: "Press {skill} (or right click in the 2D view). Each character has its own skill." },
  { id: 'tree', title: 'Branching out', desc: 'Unlock 3 perks in your skill tree', goal: 3, p: (s) => (s.perks || []).length, reward: 300, hint: "Open the Bag (I), go to Skills. Each branch unlocks from the top down." },
  { id: 'brute', title: 'Brute force', desc: 'Defeat 2 Brutes (Spike Ruins, Sky Citadel, Summit)', goal: 2, p: (s) => s.stats.kills.brute || 0, reward: 400, hint: "Brutes are red and tough, and they charge when you keep away. Sidestep the charge, then hit back." },
  { id: 'treasure', title: 'Treasure hunter', desc: 'Open both treasure chests hidden by the Cube Maze', goal: 2, p: (s) => s.stats.chests, reward: 300, hint: "Look on the minimap for orange dots. Some chests hide behind star doors or low bars." },
  { id: 'master', title: 'Keymaster', desc: 'Find all five keys', goal: 5, p: (s) => s.shrines.length, reward: 500, hint: "There is a shrine on every island: Cube Maze (blue), Hop Islands (green), Crate Garden (gold), Spike Ruins (purple) and Sky Citadel (red)." },
  { id: 'buddy', title: 'Team up', desc: 'Team up with a friend: Twinkle, Rocky or Chip', goal: 1, p: (s) => (s.buddy || (s.stats.teamwork || 0) > 0 ? 1 : 0), reward: 150, hint: "Twinkle the Star lives in Shape Village. Rocky (a Cube) and Chip (a Prism) live in the Misty Mountains, east of Hop Islands. Talk to them and ask to team up." },
  { id: 'timber', title: 'Timber!', desc: 'Chop 3 trees and pick up the logs', goal: 3, p: (s) => s.stats.trees || 0, reward: 200, hint: "Team up with Chip in the Misty Mountains, play the Prism, or reach explorer level 7. Stand by a tree and press E." },
  { id: 'rockfall', title: 'Rock breaker', desc: 'Smash 3 boulders', goal: 3, p: (s) => s.stats.rocks || 0, reward: 200, hint: "Team up with Rocky in the Misty Mountains, play the Cube, reach explorer level 6, or throw a bomb. Stand by a boulder and press E." },
  { id: 'bridge', title: 'Bridge builder', desc: 'Build a bridge across a river with logs or stones', goal: 1, p: (s) => s.stats.bridges || 0, reward: 200, hint: "Pick up logs (chopped trees) or stones (broken boulders), then stand at the river in the Misty Mountains and press E." },
  { id: 'secrets', title: 'Secret seeker', desc: 'Find 2 secret passages', goal: 2, p: (s) => s.stats.secrets || 0, reward: 300, hint: "Some hedges are fake: walk into them. A Star (you, or Twinkle as a friend) sees them sparkle. Try near Mayor Bloop, and on the west side of the Misty Mountains." },
  { id: 'cracks', title: 'Wall breaker', desc: 'Break a cracked wall', goal: 1, p: (s) => s.stats.cracks || 0, reward: 250, hint: "Cracked walls hide treasure in the Misty Mountains. Rush into one (run, then crouch, explorer level 5), let a Cube friend smash it, or bomb it." },
  { id: 'woods', title: 'Into the wild', desc: 'Discover the Whisper Woods and the Ember Fields', goal: 2, p: (s) => ['Whisper Woods', 'Ember Fields'].filter((r) => (s.visited || []).includes(r)).length, reward: 300, hint: "Cross the bridges south of the Cube Maze to reach the Whisper Woods, then the Ember Fields." },
  { id: 'titan', title: 'Titan slayer', desc: "Defeat the Titan in Titan's Ring", goal: 1, p: (s) => Math.min(1, s.stats.titan || 0), reward: 2000, hint: "Titan's Ring is in the far south-east, behind the red gate past the Ember Fields. Jump over its shockwaves, dodge its charge and bring potions!" },
  { id: 'crown', title: 'The crown', desc: 'Reach the crown at the Summit', goal: 1, p: (s) => (s.crown ? 1 : 0), reward: 1000, hint: "The Summit is in the far north. You will need every key to get there." },
];
// errands show up in the quest list once a villager gives them to you
for (const e of ERRANDS) QUESTS.push({
  id: e.id, errand: true, title: e.title, goal: 1, reward: e.reward, hint: e.hint,
  p: (s) => (stepOf(s, e.id) >= 3 ? 1 : 0),
  desc: (s) => {
    const st = s.errands?.[e.id] || {};
    if (e.kind === 'parcel') return st.s ? `Bring ${e.item} to ${npcName(e.to)}` : `${npcName(e.from)} needs a parcel delivered`;
    if (e.kind === 'clear') return st.s === 2 ? `Tell ${npcName(e.npc)} the way is clear` : st.s ? `Defeat enemies in the ${e.region} (${st.kills || 0}/${e.goal}), then talk to ${npcName(e.npc)}` : `Someone is stuck in the ${e.region}`;
    if (e.kind === 'gather') return st.s ? `Bring ${e.need.log} logs and ${e.need.stone} stones to ${npcName(e.from)}` : `${npcName(e.from)} needs building supplies`;
    if (e.kind === 'team') return st.s === 2 ? `Tell ${npcName(e.npc)} the tunnel is open` : st.s ? `Team up with ${npcName(e.npc)} and clear the rockfall in the Misty Mountains` : `${npcName(e.npc)} has a job for a team`;
    return st.s ? `Walk ${npcName(e.npc)} home to Shape Village` : 'Someone is stuck on Hop Islands';
  },
});
let questsDone = new Set();
function checkQuests(sv) {
  if (!sv.stats) return;
  let delay = 0;
  for (const q of QUESTS) {
    if (questsDone.has(q.id) || q.p(sv) < q.goal) continue;
    questsDone.add(q.id);
    game.combat.money += q.reward;
    setTimeout(() => {
      banner('Quest complete!', `${q.title} · +$${q.reward}`, 'quest');
      sfx.quest();
      bumpMoney();
    }, (dlg ? 1600 : 300) + delay);
    delay += 2700;
    saveSoon();
  }
  renderQuests(sv);
}
const phone = matchMedia('(pointer:coarse),(max-width:600px)').matches;
let questMode = store.get('shape.questMode', phone ? 'min' : 'open'); // 'min', 'open' (next 3) or 'all'
const openHints = new Set();
let lastQuestSv = null;
function renderQuests(sv) {
  if (!sv?.stats) return;
  lastQuestSv = sv;
  // errands you are on come first; ones nobody has given you yet wait in the full list
  const active = (q) => q.errand && stepOf(sv, q.id) > 0;
  const todo = [...QUESTS.filter((q) => !questsDone.has(q.id) && active(q)), ...QUESTS.filter((q) => !questsDone.has(q.id) && !q.errand),
    ...(questMode === 'all' ? QUESTS.filter((q) => !questsDone.has(q.id) && q.errand && !active(q)) : [])];
  const list = questMode === 'all' ? [...todo, ...QUESTS.filter((q) => questsDone.has(q.id))] : questMode === 'open' ? todo.slice(0, 3) : [];
  const btn = (m, label, title) => `<button data-qm="${m}" class="${questMode === m ? 'on' : ''}" title="${title}">${label}</button>`;
  $('quests').className = questMode;
  $('quests').innerHTML = `<div class="qhead"><h4>Quests ${questsDone.size}/${QUESTS.length}</h4>${btn('min', '–', 'Hide quests')}${btn('open', '3', 'Show the next 3')}${btn('all', 'All', 'Show every quest')}</div>` +
    (questMode === 'min' ? '' : list.length ? list.map((q) => {
      const done = questsDone.has(q.id), n = done ? q.goal : Math.min(q.goal, q.p(sv));
      return `<div class="quest ${done ? 'done' : ''} ${openHints.has(q.id) ? 'open' : ''}" data-q="${q.id}" title="Click for a hint"><b>${q.errand ? '✉ ' : ''}${q.title}</b><span>${typeof q.desc === 'function' ? q.desc(sv) : q.desc}</span><div class="qbar"><i style="width:${(n / q.goal) * 100}%"></i></div><em>${done ? 'Done' : `${n}/${q.goal}`} · reward $${q.reward}</em><div class="hint">${esc(fillKeys(q.hint || 'Keep exploring!'))}</div></div>`;
    }).join('') : '<div class="quest"><b>All quests done!</b><span>You are a true hero of Shape Isles.</span></div>');
}
$('quests').addEventListener('click', (e) => {
  const m = e.target.closest('[data-qm]');
  if (m) { questMode = m.dataset.qm; store.set('shape.questMode', questMode); renderQuests(lastQuestSv); return; }
  const q = e.target.closest('[data-q]');
  if (q) { if (openHints.has(q.dataset.q)) openHints.delete(q.dataset.q); else openHints.add(q.dataset.q); sfx.click?.(); renderQuests(lastQuestSv); }
});

// ---------- combat HUD ----------
let ownedKey = '', lastSkillKey = '', lastCd = 0;
function onCombat(h) {
  const pct = (h.hp / h.max) * 100;
  $('cHp').style.width = pct + '%';
  $('cHp').style.background = pct > 55 ? '#4ade80' : pct > 25 ? '#ffd23f' : '#ff5a5f';
  $('cHpN').textContent = h.hp;
  $('cArmor').hidden = !h.armor;
  $('cWName').textContent = h.reloading ? 'Reloading…' : h.name;
  $('cAmmo').innerHTML = h.mag == null ? '∞' : `${h.mag}<small>/${h.reserve}</small>`;
  $('cWpn').classList.toggle('low', h.mag != null && h.mag <= Math.ceil((WEAPONS[h.weapon].mag || 1) * 0.25));
  // reloading: a bar in the middle of the screen, the ammo counter flashes and the Fire button says so
  const empty = h.mag === 0 && h.reserve === 0;
  $('reload').hidden = !h.reloading && !empty;
  $('reload').classList.toggle('out', empty && !h.reloading);
  $('reloadTxt').textContent = h.reloading ? 'Reloading…' : 'Out of ammo! Buy more at the shop';
  $('reloadFill').style.width = (h.reloading ? h.reloadPct * 100 : 0) + '%';
  $('cWpn').classList.toggle('reloading', h.reloading);
  $('cAmmo').classList.toggle('reloading', h.reloading);
  const fb = document.querySelector('#touch .fire');
  if (fb) { fb.textContent = h.reloading ? 'Reload' : empty ? 'Empty' : 'Fire'; fb.classList.toggle('reloading', h.reloading || empty); fb.style.setProperty('--rp', h.reloading ? h.reloadPct : 0); }
  $('cMoney').textContent = '$' + h.money;
  // skill: icon, level and cooldown bar
  const sk = h.shape + h.level;
  if (sk !== lastSkillKey) {
    lastSkillKey = sk;
    $('cSIco').innerHTML = SKILL_ICONS[h.shape];
    $('cSkill').textContent = h.skill;
    $('cSLv').textContent = `LEVEL ${h.level}`;
    $('tSkill').innerHTML = SKILL_ICONS[h.shape] + '<i class="tcd"></i><span></span>';
  }
  $('skillBtn').querySelector('small').textContent = keyLabel('skill');
  const cooling = h.cd > 0;
  $('skillBtn').classList.toggle('cooling', cooling);
  $('cCd').style.width = (cooling ? 100 - (h.cd / h.cdMax) * 100 : 100) + '%';
  $('cCdT').textContent = cooling ? h.cd.toFixed(1) : '';
  if (lastCd > 0 && !cooling) { const b = $('skillBtn'); b.classList.remove('ready'); void b.offsetWidth; b.classList.add('ready'); }
  lastCd = h.cd;
  const tcd = $('tSkill').querySelector('.tcd');
  if (tcd) { tcd.style.height = cooling ? (h.cd / h.cdMax) * 100 + '%' : '0'; $('tSkill').querySelector('span').textContent = cooling ? h.cd.toFixed(1) : ''; }
  // quick items
  $('cPot').querySelector('b').textContent = h.potions; $('cPot').classList.toggle('none', !h.potions);
  $('cBomb').querySelector('b').textContent = h.bombs; $('cBomb').classList.toggle('none', !h.bombs);
  $('cPot').querySelector('small').textContent = keyLabel('potion');
  $('cBomb').querySelector('small').textContent = keyLabel('bomb');
  $('cBag').querySelector('small').textContent = keyLabel('inventory');
  const sp = skillPoints();
  $('cTree').querySelector('small').textContent = keyLabel('tree');
  $('cTree').querySelector('b').textContent = sp > 0 ? sp : 'Tree';
  $('cTree').classList.toggle('glow', sp > 0);
  $('cTree').classList.toggle('has', sp > 0);
  $('buffs').innerHTML = h.buffs.map((b) => `<div style="--c:${b.color}">${esc(b.name)} ${Math.ceil(b.t)}s</div>`).join('');
  const k = h.owned.join() + h.weapon;
  if (k !== ownedKey) { const spin = ownedKey !== ''; ownedKey = k; renderWheel(h, spin); }
  $('shopBtn').hidden = game.lv?.region !== 'Shape Village' || !$('shop').hidden;
}
// weapons sit on a half circle; the one in your hands is at the top
function renderWheel(h, spin) {
  const owned = WEAPON_ORDER.filter((w) => h.owned.includes(w)), cur = owned.indexOf(h.weapon), box = $('wheelItems');
  for (const w of WEAPON_ORDER) {
    let b = box.querySelector(`[data-w="${w}"]`);
    if (!owned.includes(w)) { b?.remove(); continue; }
    if (!b) { b = document.createElement('button'); b.dataset.w = w; b.innerHTML = WEAPON_ICONS[w] + `<small>${WEAPON_ORDER.indexOf(w) + 1}</small>`; b.setAttribute('aria-label', WEAPONS[w].name); box.appendChild(b); }
    const i = owned.indexOf(w), a = (i - cur) * 38;
    b.style.transform = `rotate(${a}deg) translateY(-84px) rotate(${-a}deg) scale(${i === cur ? 1.25 : 0.9})`;
    b.classList.toggle('on', i === cur);
    b.classList.toggle('off', Math.abs(a) > 95);
    b.querySelector('small').hidden = true;
  }
  $('wheelName').textContent = WEAPONS[h.weapon].name;
  if (spin) { const wh = $('wheel'); wh.classList.remove('spin'); void wh.offsetWidth; wh.classList.add('spin'); }
}
function hideCombatHud() {
  for (const id of ['cbar', 'wheel', 'quests', 'shopBtn', 'minimap', 'bossbar']) $(id).hidden = true;
  $('buffs').innerHTML = '';
  document.body.classList.remove('world', 'boss');
  closeInv(); closeMap();
}
function bumpMoney() { const m = $('cMoney'); m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); }
function onHit({ at, dmg, crit, kill }) {
  floater(kill ? `${dmg}!` : String(dmg), { x: at.x + (Math.random() - 0.5) * 30, y: at.y }, 'dmg' + (crit ? ' crit' : '') + (kill ? ' kill' : ''));
}
let hurtTimer = null;
function onHurt() {
  const h = $('hurt');
  h.classList.add('on');
  clearTimeout(hurtTimer);
  hurtTimer = setTimeout(() => h.classList.remove('on'), 90);
}
function onMoney({ amount, heal, at }) {
  if (heal) floater(`+${heal} HP`, at, 'heal');
  else { floater(`+$${amount}`, at, 'money'); bumpMoney(); }
}
$('wheel').addEventListener('click', (e) => {
  const b = e.target.closest('button'), cb = game.combat;
  if (!b || !cb) return;
  if (b.dataset.w === cb.weapon) cb.cycleWeapon(1); else cb.select(b.dataset.w); // tap the one in your hands for the next
});
$('cPot').addEventListener('click', () => game.combat?.quickPotion());
$('cBomb').addEventListener('click', () => { const err = game.combat?.useItem('bomb'); if (err) toast(err === 'You have none left' ? 'No bombs. Buy some at the shop' : err, 'bad'); });
$('cBag').addEventListener('click', () => openInv());
$('cTree').addEventListener('click', () => openInv('skills'));
$('cTree').querySelector('.ic').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 6v5M12 11l-6 5M12 11l6 5"/></g><g fill="currentColor"><circle cx="12" cy="5" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/></g></svg>';
$('cPot').querySelector('.ic').innerHTML = ITEM_ICONS.potion; $('cPot').querySelector('.ic').style.color = '#ff4f6d';
$('cBomb').querySelector('.ic').innerHTML = ITEM_ICONS.bomb; $('cBomb').querySelector('.ic').style.color = '#ffb3a0';
$('cBag').querySelector('.ic').innerHTML = ITEM_ICONS.bag || ITEM_ICONS.tome; $('cBag').querySelector('.ic').style.color = '#ffd23f';
$('cWpn').addEventListener('click', () => game.combat?.cycleWeapon(1));
$('skillBtn').addEventListener('click', () => game.combat?.skill());
$('tSkill').addEventListener('pointerdown', (e) => { e.preventDefault(); game.combat?.skill(); });

// ---------- target health (the enemy you last hit) ----------
let targetTimer = null;
function onTarget({ name, hp, max, color }) {
  $('target').hidden = false;
  $('tName').textContent = name;
  $('tName').style.color = color;
  $('tFill').style.width = (hp / max) * 100 + '%';
  $('tFill').style.background = hp / max > 0.55 ? '#4ade80' : hp / max > 0.25 ? '#ffd23f' : '#ff5a5f';
  $('tHp').textContent = hp > 0 ? `${hp}/${max}` : 'Defeated!';
  clearTimeout(targetTimer);
  targetTimer = setTimeout(() => { $('target').hidden = true; }, hp > 0 ? 3500 : 1200);
}

// ---------- tooltips: point at a shape, skill or weapon ----------
const SHRINE_AT = { sphere: 'the Cube Maze', prism: 'the Hop Islands', star: 'the Crate Garden', hex: 'the Spike Ruins', gem: 'the Sky Citadel' };
const kbd = (t) => `<kbd>${t}</kbd>`;
const fillKeys = (t) => t.replace(/\{(\w+)\}/g, (_, a) => keyLabel(a));
function shapeTip(shape) {
  const info = SHAPE_INFO[shape], sk = SKILLS[shape], n = SHAPES.indexOf(shape) + 1;
  const locked = game.known && !game.known.has(shape);
  const world = !!game.combat;
  if (state.inWorld && game.isWorld) return `<b>${info.label} · ${NATURES[shape].name}</b>
    <span>${NATURES[shape].desc}.</span>
    <span class="sk">${SKILL_ICONS[shape].replace('<svg', '<svg width="18" height="18" style="vertical-align:-3px"')} Skill: ${sk.name} ${kbd(keyLabel('skill'))} · ${sk.cd}s cooldown</span>
    ${skillLevelTip(shape)}
    <span class="dim">Click to change character.</span>`;
  return `<b>${info.label} ${kbd(n)}</b>
    <span>Fits through ${info.label} gates.</span>
    <span class="sk">${SKILL_ICONS[shape].replace('<svg', '<svg width="18" height="18" style="vertical-align:-3px"')} Skill: ${sk.name} ${kbd(keyLabel('skill'))} · ${sk.cd}s cooldown</span>
    <span>${fillKeys(sk.desc)}</span>
    ${world ? skillLevelTip(shape) : ''}
    ${locked ? `<span class="lock">Locked: learn it at the shrine in ${SHAPE_INFO[shape] && SHRINE_AT[shape]}.</span>` : ''}
    ${world ? '' : '<span class="dim">Skills work in Shape Isles. In the arenas only the Cube can shove crates.</span>'}`;
}
function skillLevelTip(shape) {
  const lv = game.combat.skillLv[shape];
  return SKILL_LEVELS[shape].map((t, i) => `<span class="${i + 1 === lv ? 'sk' : 'dim'}">Lv ${i + 1}${i + 1 === lv ? ' (now)' : ''}: ${t}</span>`).join('') +
    `<span class="dim">${game.third ? '' : 'Right click also uses the skill. '}Level up in the skill tree ${kbd(keyLabel('tree'))}.</span>`;
}
function weaponTip(w) {
  const W = WEAPONS[w];
  if (W.melee) return `<b>${W.name}</b><span>${W.dmg} damage up close · never needs ammo.</span>`;
  return `<b>${W.name}</b><span>${W.pellets ? W.pellets + ' × ' : ''}${W.dmg} damage · ${W.mag}-round magazine · ${(1 / W.rate).toFixed(1)} shots/s${W.auto ? ' · automatic' : ''}${W.pierce ? ' · pierces' : ''}</span>
    <span class="dim">${kbd(keyLabel('reload'))} reload · ${kbd(keyLabel('prevWeapon'))} ${kbd(keyLabel('nextWeapon'))} or click one to switch</span>`;
}
function showTip(html, el) {
  const t = $('tip');
  t.innerHTML = html;
  t.hidden = false;
  const r = el.getBoundingClientRect(), tr = t.getBoundingClientRect();
  let x = r.left + r.width / 2 - tr.width / 2, y = r.top - tr.height - 10;
  if (y < 8) y = r.bottom + 10;
  x = Math.max(8, Math.min(innerWidth - tr.width - 8, x));
  t.style.left = x + 'px'; t.style.top = y + 'px';
}
const hideTip = () => { $('tip').hidden = true; };
function tipFor(el) {
  if (el.closest('#shapebar button')) return shapeTip(el.closest('#shapebar button').dataset.s);
  if (el.closest('#skillBtn') && game.combat) return shapeTip(game.shape);
  if (el.closest('#wheel button')) return weaponTip(el.closest('#wheel button').dataset.w);
  if (el.closest('#cPot')) return `<b>Health potion ${kbd(keyLabel('potion'))}</b><span>Drinks a potion from your bag. Buy more at the shop.</span>`;
  if (el.closest('#cBomb')) return `<b>Bomb ${kbd(keyLabel('bomb'))}</b><span>${ITEMS.bomb.desc.replace('{bomb}', keyLabel('bomb'))}</span>`;
  if (el.closest('#cTree')) return `<b>Skill tree ${kbd(keyLabel('tree'))}</b><span>Level up your skill and unlock perks.${skillPoints() > 0 ? ` You have ${skillPoints()} point${skillPoints() === 1 ? '' : 's'} to spend.` : ''}</span>`;
  if (el.closest('#cBag')) return `<b>Bag ${kbd(keyLabel('inventory'))}</b><span>Equipment, items, skill levels and stats.</span>`;
  if (el.closest('#minimap')) return `<b>Map ${kbd(keyLabel('map'))}</b><span>Click to see all of Shape Isles.</span>`;
  if (el.closest('#cWpn') && game.combat) return weaponTip(game.combat.weapon);
  const ps = el.closest('#pShapes button');
  if (ps) return shapeTip(ps.dataset.v);
  return null;
}
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const html = tipFor(e.target);
  if (html) showTip(html, e.target.closest('button, canvas') || e.target); else hideTip();
});
document.addEventListener('pointerdown', hideTip);

// ---------- settings: difficulty + controls ----------
function renderDiff() {
  const cur = getDifficulty();
  const html = Object.entries(DIFFICULTY).map(([k, d]) => `<button data-d="${k}" class="${k === cur ? 'on' : ''}" title="${d.desc}">${d.label}</button>`).join('');
  $('diffMenu').innerHTML = html; $('diffSet').innerHTML = html;
  $('diffDesc').textContent = DIFFICULTY[cur].desc;
}
function pickDiff(e) {
  const b = e.target.closest('[data-d]');
  if (!b) return;
  setDifficulty(b.dataset.d);
  game.combat?.applyDifficulty();
  renderDiff();
  toast(`Difficulty: ${DIFFICULTY[b.dataset.d].label}`, 'info');
}
$('diffMenu').addEventListener('click', pickDiff);
// graphics quality
function renderGfx(pick = game?.gfxPick, level = game?.gfx) {
  if (!$('gfxSet') || !pick) return;
  $('gfxSet').innerHTML = Object.entries(GFX).map(([k, q]) => `<button data-g="${k}" class="${k === pick ? 'on' : ''}">${q.label}</button>`).join('');
  $('gfxDesc').textContent = GFX[pick].desc + (pick === 'auto' ? ` · now: ${GFX[level].label}` : '') + (game?.fps ? ` · ${Math.round(game.fps.value)} FPS` : '');
}
// camera view
function renderView() {
  $('viewSet').innerHTML = [['third', 'Third person'], ['top', '2D view']].map(([k, l]) => `<button data-v="${k}" class="${game.view === k ? 'on' : ''}">${l}</button>`).join('');
  $('viewDesc').textContent = game.view === 'third'
    ? (phone ? 'Behind your shape. Drag on the open screen to turn, pinch to zoom.' : `Behind your shape. Move the mouse to turn. Right click locks the mouse for full turns; right click or Esc frees it. ${keyLabel('view')} switches view; ${keyLabel('zoomIn')} / ${keyLabel('zoomOut')} or the mouse wheel zoom.`)
    : (phone ? 'A flat view from above, like a board game. Pinch to zoom.' : `A flat view from above, like a board game. The mouse stays free: aim with the pointer. Hold the right button and move the mouse to turn the view; a quick right click uses your skill. ${keyLabel('view')} switches view; ${keyLabel('zoomIn')} / ${keyLabel('zoomOut')} or the mouse wheel zoom.`);
  $('hudView').textContent = game.view === 'third' ? 'View: 3D' : 'View: 2D';
}
// zoom: the slider shows camera distance; + moves closer
function renderZoom() {
  if (!game) return;
  $('zoomSet').value = Math.round(game.zoom * 100);
  $('zoomVal').textContent = `${Math.round(100 / game.zoom)}%`;
}
$('zoomSet').addEventListener('input', (e) => game.setZoom(e.target.value / 100, true));
$('zoomIn').addEventListener('click', (e) => { e.preventDefault(); game.zoomBy(1 / 1.15, true); });
$('zoomOut').addEventListener('click', (e) => { e.preventDefault(); game.zoomBy(1.15, true); });
function switchView() {
  game.setView(game.third ? 'top' : 'third'); renderView();
  toast(game.third ? 'Third-person view' : '2D view', 'info');
}
$('hudView').addEventListener('click', switchView);
if (game) { renderView(); renderZoom(); }
$('viewSet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  game.setView(b.dataset.v); renderView();
  toast(game.view === 'third' ? 'Third-person view' : '2D view', 'info');
});
// aiming reticle (third person with a mouse): shows where you will shoot, red when it locks onto an enemy
function updateReticle() {
  const r = $('reticle'), cb = game.combat;
  const on = game.third && cb && game.mode === 'play' && !game.paused && cb.mouse.on && !phone && state.screen === 'game';
  r.hidden = !on;
  if (!on) return;
  const a = cb.aim(), p = game.p, d = a.target ? Math.hypot(a.target.x - p.x, a.target.z - p.z) : 6;
  const at = game.screenPos(new THREE_V(p.x + a.dx * d, a.target ? 1 : 0.9, p.z + a.dz * d));
  r.style.transform = `translate(${at.x}px, ${at.y}px)`;
  r.classList.toggle('lock', !!a.target);
}
$('gfxSet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-g]');
  if (!b) return;
  game.setGraphics(b.dataset.g);
  toast(`Graphics: ${GFX[b.dataset.g].label}`, 'info');
});
$('diffSet').addEventListener('click', pickDiff);

let waiting = null;
function renderBinds() {
  $('bindList').innerHTML = ACTIONS.map((a) => {
    const k = [0, 1].map((i) => {
      const code = slots(a.id)[i];
      const w = waiting && waiting.a === a.id && waiting.i === i;
      return `<button data-a="${a.id}" data-i="${i}" class="${w ? 'wait' : ''}">${w ? 'Press a key…' : keyName(code)}</button>`;
    }).join('');
    return `<span>${a.label}</span>${k}`;
  }).join('');
  $('movesList').innerHTML = MOVES_INFO.map(([n, d]) => `<li><b>${n}</b>: ${fillKeys(d)}</li>`).join('');
  renderKeysHint();
}
$('bindList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  waiting = { a: b.dataset.a, i: +b.dataset.i };
  renderBinds();
});
addEventListener('keydown', (e) => {
  if (!waiting) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') { waiting = null; renderBinds(); return; }
  if (e.code === 'Backspace' || e.code === 'Delete') clearBind(waiting.a, waiting.i);
  else if (RESERVED.has(e.code)) { toast(`${keyName(e.code)} is reserved`, 'bad'); return; }
  else setBind(waiting.a, waiting.i, e.code);
  waiting = null;
  renderBinds();
}, true);
$('bindReset').addEventListener('click', () => { resetBinds(); renderBinds(); toast('Controls reset', 'info'); });
let settingsPaused = false;
function openSettings() {
  renderDiff(); renderBinds(); renderGfx(); renderView();
  $('settings').hidden = false;
  if (state.screen === 'game' && !game.paused) { game.paused = true; settingsPaused = true; for (const k in game.input) game.input[k] = false; }
}
function closeSettings() {
  waiting = null;
  $('settings').hidden = true;
  if (settingsPaused) { game.paused = false; settingsPaused = false; }
}
$('settingsBtn').addEventListener('click', openSettings);
$('hudSettings').addEventListener('click', openSettings);
$('setClose').addEventListener('click', closeSettings);
function renderKeysHint() {
  const k = (a) => `<b>${ACTIONS.find((x) => x.id === a).label.split(' ·')[0].replace(' (hold)', '')}</b> ${keysFor(a).map(keyName).join(' / ') || '—'}`;
  $('keysHint').innerHTML = `<b>Move</b> ${['up', 'left', 'down', 'right'].map(keyLabel).join('')} · ${k('jump')} · <b>Morph</b> 1–6 · ${k('run')} · ${k('crouch')} · ${k('skill')} · ${k('fire')} / click · ${k('reload')} · ${k('shop')} · <a href="#" id="keysMore">change controls</a>`;
  $('keysMore').onclick = (e) => { e.preventDefault(); openSettings(); };
}

// ---------- shop ----------
function openShop() {
  if (!state.inWorld || !game.combat || dlg) return;
  if (game.lv?.region !== 'Shape Village') { toast('The shop is in Shape Village', 'info', 1600); return; }
  closeInv(); closeMap();
  game.paused = true;
  for (const k in game.input) game.input[k] = false;
  renderShop();
  $('shop').hidden = false;
}
function closeShop() {
  if ($('shop').hidden) return;
  $('shop').hidden = true;
  dressing.hide(); tryOn = null;
  game.paused = false;
  saveNow();
}
let shopTab = 'weapons', tryOn = null;
// the dressing room: your character in 3D wearing its gear (Bag) or trying something on (shop)
const dressing = new DressingRoom();
function dressUp(host, extra) {
  const cb = game.combat, eq = { ...cb.equip };
  if (extra) eq[ITEMS[extra].slot] = extra;
  dressing.dress(profile, game.shape, eq);
  dressing.show(host);
}
// a small tag saying where an item is worn
const slotTag = (it) => (it?.kind === 'gear' ? ` <em class="slottag s-${it.slot}">${SLOTS[it.slot]}</em>` : '');
const iconOf = (id) => (WEAPONS[id] ? WEAPON_ICONS[id] : ITEM_ICONS[ITEMS[id]?.icon] || '');
const colorOf = (id) => (WEAPONS[id] ? '#3c4a5c' : ITEMS[id]?.color || '#888');
function renderShop() {
  const cb = game.combat;
  $('shopMoney').textContent = '$' + cb.money;
  $('shopTabs').innerHTML = Object.entries(SHOP_TABS).map(([k, t]) => `<button data-st="${k}" class="${k === shopTab ? 'on' : ''}">${t.label}</button>`).join('');
  const gearTab = SHOP_TABS[shopTab].ids.some((id) => ITEMS[id]?.kind === 'gear');
  if (!gearTab) tryOn = null;
  $('shopList').innerHTML = (gearTab ? `<div class="dress shopdress"><div class="dview"></div><p class="dnote" id="tryNote"></p></div>` : '') + SHOP_TABS[shopTab].ids.map((id) => {
    const W = WEAPONS[id], it = ITEMS[id], price = cb.priceOf(id);
    const name = W ? W.name : it.name;
    let desc = W ? `${W.pellets ? W.pellets + '×' : ''}${W.dmg} damage · ${W.mag} rounds${W.auto ? ' · automatic' : ''}${W.pierce ? ' · pierces' : ''}${id === 'sniper' ? ' · aim to look far' : ''}` : fillKeys(it.desc);
    let label = `Buy $${price}`, owned = false, disabled = false;
    if (W && cb.owned.has(id)) { owned = true; label = cb.weapon === id ? 'In hand' : 'Equip'; disabled = cb.weapon === id; }
    else if (it?.kind === 'gear' && cb.gear.has(id)) { owned = true; label = cb.equip[it.slot] === id ? 'Wearing' : 'Wear'; disabled = cb.equip[it.slot] === id; }
    if (id === 'ammo' && cb.ammoFull()) { label = 'Full'; disabled = true; }
    const have = it?.kind === 'use' && cb.bag[id] ? `<span class="count">You have ${cb.bag[id]}</span>` : '';
    return `<div class="item ${owned ? 'owned' : ''} ${tryOn === id ? 'trying' : ''}" ${it?.kind === 'gear' ? `data-try="${id}"` : ''}><span class="ic" style="--c:${colorOf(id)}">${iconOf(id)}</span><b>${name}${slotTag(it)}</b><span>${desc} ${have}</span>
      <button class="btn small ${owned || cb.money >= price ? '' : 'alt'}" data-buy="${id}" ${disabled ? 'disabled' : ''}>${label}</button></div>`;
  }).join('');
  if (gearTab) { dressUp($('shopList').querySelector('.dview'), tryOn); renderTryNote(); } else dressing.hide();
}
function renderTryNote() {
  const n = $('tryNote');
  if (!n) return;
  const it = tryOn && ITEMS[tryOn];
  n.innerHTML = it ? `Trying on <b>${it.name}</b> (${SLOTS[it.slot]})${game.combat.gear.has(tryOn) ? '' : ' · buy it to keep it'}` : 'Tap an item to try it on';
  for (const r of $('shopList').querySelectorAll('[data-try]')) r.classList.toggle('trying', r.dataset.try === tryOn);
}
// try things on: tap a row (or point at it with a mouse)
function setTry(id) { if (id === tryOn) return; tryOn = id; const v = $('shopList').querySelector('.dview'); if (v) dressUp(v, tryOn); renderTryNote(); }
$('shopList').addEventListener('click', (e) => { const r = e.target.closest('[data-try]'); if (r && !e.target.closest('[data-buy]')) setTry(r.dataset.try); });
$('shopList').addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const r = e.target.closest('[data-try]'); if (r) setTry(r.dataset.try); });
$('shopTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (b) { shopTab = b.dataset.st; renderShop(); } });
$('shopList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-buy]');
  if (!b) return;
  const err = game.combat.buy(b.dataset.buy);
  if (!err && ITEMS[b.dataset.buy]?.kind === 'gear') tryOn = b.dataset.buy;
  if (err && err !== 'Equipped') { toast(err, 'bad'); sfx.dry(); } else if (!err) { toast('Bought!', 'good'); bumpMoney(); checkRewards(); }
  renderShop();
});
$('shopClose').addEventListener('click', closeShop);
$('shopBtn').addEventListener('click', openShop);
addEventListener('keydown', (e) => {
  if (!is('shop', e.code) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !state.inWorld || state.screen !== 'game' || !$('settings').hidden) return;
  if ($('shop').hidden) openShop(); else closeShop();
});

// ---------- inventory: equipment, items, skills, stats ----------
let invTab = 'gear', invPaused = false;
// what each shape can do from the start (and what it brings when it teams up with you)
const TALENTS = {
  cube: 'Smashes boulders and cracked walls from the start (E, or slide into them).',
  sphere: 'Floats across rivers instead of being swept away.',
  prism: 'Chops trees from the start (E). Logs build bridges.',
  star: 'Sees secret passages sparkle, and walks through star doors.',
  hex: 'Steady and tough: heals over time, and its shield blocks shots.',
  gem: 'Blinks over gaps and rivers with its skill.',
};
function skillPoints() {
  const cb = game.combat;
  if (!cb) return 0;
  // points: 1 per explorer level, skill tome and key; each character spends its own
  const sv = worldSave() || {}, lvl = levelOf(xpOf(sv));
  return lvl - 1 + cb.tomes + (sv.shrines?.length || 0) - spentOn(game.shape, cb.skillLv, cb.perks);
}
function openInv(tab) {
  if (!state.inWorld || !game.combat || dlg) return;
  if (tab) invTab = tab;
  closeShop(); closeMap();
  if (!game.paused) { game.paused = true; invPaused = true; for (const k in game.input) game.input[k] = false; }
  renderInv();
  $('inv').hidden = false;
}
function closeInv() {
  if ($('inv').hidden) return;
  $('inv').hidden = true;
  dressing.hide();
  if (invPaused) { game.paused = false; invPaused = false; }
  saveNow();
}
const statLine = (it) => [it.hp && `+${it.hp} HP`, it.def && `-${Math.round(it.def * 100)}% damage`, it.speed && `${it.speed > 0 ? '+' : ''}${Math.round(it.speed * 100)}% speed`,
  it.jump && `+${Math.round(it.jump * 100)}% jump`, it.dmg && `+${Math.round(it.dmg * 100)}% damage dealt`, it.cd && `-${Math.round(it.cd * 100)}% cooldowns`,
  it.regen && `+${it.regen} HP/s`, it.money && `+${Math.round(it.money * 100)}% money`].filter(Boolean).join(' · ');
function renderInv() {
  const cb = game.combat;
  $('invMoney').textContent = '$' + cb.money;
  for (const b of $('invTabs').children) b.classList.toggle('on', b.dataset.t === invTab);
  const pts = skillPoints();
  $('invTabs').querySelector('[data-t="skills"]').textContent = pts > 0 ? `Skill tree (${pts})` : 'Skill tree';
  let html = '';
  if (invTab === 'gear') {
    html = `<div class="dress"><div class="dview"></div><div class="slots">${Object.entries(SLOTS).map(([slot, label]) => {
      const id = cb.equip[slot], it = id && ITEMS[id];
      return `<div class="slot ${it ? 'full' : ''}" ${it ? `data-eq="${id}" title="Take off ${it.name}"` : ''}><small>${label}</small>${it ? `<span class="ic" style="--c:${it.color}">${ITEM_ICONS[it.icon]}</span><b>${it.name}</b>` : '<b>Empty</b>'}</div>`;
    }).join('')}</div></div>`;
    const gear = [...cb.gear];
    html += gear.length ? gear.map((id) => {
      const it = ITEMS[id], on = cb.equip[it.slot] === id;
      return `<div class="item ${on ? 'owned' : ''}"><span class="ic" style="--c:${it.color}">${ITEM_ICONS[it.icon]}</span><b>${it.name}${slotTag(it)}</b><span>${statLine(it)}</span>
        <button class="btn small ${on ? 'alt' : ''}" data-eq="${id}">${on ? 'Take off' : 'Wear'}</button></div>`;
    }).join('') : '<p class="empty">No equipment yet. Buy some at the Shape Village shop (Equipment tab).</p>';
  } else if (invTab === 'items') {
    const ids = Object.keys(cb.bag).filter((id) => cb.bag[id] > 0 && ITEMS[id]);
    html = ids.length ? ids.map((id) => {
      const it = ITEMS[id];
      return `<div class="item"><span class="ic" style="--c:${it.color}">${ITEM_ICONS[it.icon]}</span><b>${it.name} <span class="count">×${cb.bag[id]}</span></b><span>${fillKeys(it.desc)}</span>
        ${it.kind === 'mat' ? '' : `<button class="btn small" data-use="${id}">${id === 'bomb' ? 'Throw' : id === 'tome' ? 'Read' : 'Use'}</button>`}</div>`;
    }).join('') : '<p class="empty">Your bag is empty. Potions and bombs are sold in Shape Village.</p>';
    const ws = WEAPON_ORDER.filter((w) => cb.owned.has(w));
    html += `<h3>Weapons</h3>` + ws.map((w) => `<div class="item ${cb.weapon === w ? 'owned' : ''}"><span class="ic" style="--c:#3c4a5c">${WEAPON_ICONS[w]}</span><b>${WEAPONS[w].name}</b><span>${cb.ammo[w] ? `${cb.ammo[w][0]} / ${cb.ammo[w][1]} rounds` : 'No ammo needed'}</span><button class="btn small ${cb.weapon === w ? 'alt' : ''}" data-wp="${w}">${cb.weapon === w ? 'In hand' : 'Hold'}</button></div>`).join('');
  } else if (invTab === 'skills') {
    // your character's skill tree: its own skill, then two branches of perks
    const sh = game.shape, lv = cb.skillLv[sh], cost = upgradeCost(lv), nat = NATURES[sh];
    const next = lv < 3 ? SKILL_LEVELS[sh][lv] : null, col = SHAPE_INFO[sh].color;
    html = `<div class="points">${pts > 0 ? `<b>${pts}</b> skill point${pts === 1 ? '' : 's'} to spend` : 'No skill points yet'} <small>· earn them by levelling up, finding keys and reading skill tomes</small></div>
      <div class="sktree" style="--c:${col}">
        <div class="root">
          <span class="ic">${iconSVG(sh, '#fff')}</span>
          <div class="rt"><small>${SHAPE_INFO[sh].label} · ${nat.name}</small><b>${nat.desc}</b></div>
        </div>
        <i class="stem" aria-hidden="true"></i>
        <div class="node skill ${lv >= 3 ? 'have' : 'ready'}">
          <span class="sic">${SKILL_ICONS[sh]}</span>
          <b>${SKILLS[sh].name} <span class="pips">${[1, 2, 3].map((i) => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</span></b>
          <span>Level ${lv}: ${SKILL_LEVELS[sh][lv - 1]}</span>
          ${next ? `<span class="nx">Next: ${next}</span>` : ''}
          ${lv >= 3 ? '<em>Max level</em>' : `<button class="btn small ${pts >= cost ? '' : 'alt'}" data-up="${sh}">Level up (${cost} pt${cost > 1 ? 's' : ''})</button>`}
        </div>
        <i class="fork" aria-hidden="true"></i>
        <div class="tree">${TREES[sh].map((br) => `<div class="branch"><h4>${br.name}</h4>${br.nodes.map((n, i) => {
        const have = cb.perks.has(n.id), ready = !have && (i === 0 || cb.perks.has(br.nodes[i - 1].id));
        return `<div class="node ${have ? 'have' : ready ? 'ready' : 'locked'}"><b>${have ? '✓ ' : ready ? '' : '🔒 '}${n.name}</b><span>${n.desc}</span>${have ? '<em>Unlocked</em>'
          : ready ? `<button class="btn small ${pts >= n.cost ? '' : 'alt'}" data-perk="${n.id}">Unlock (${n.cost} pt${n.cost > 1 ? 's' : ''})</button>` : `<small class="req">Needs ${br.nodes[i - 1].name}</small>`}</div>`;
      }).join('<i class="link" aria-hidden="true"></i>')}</div>`).join('')}</div>
      </div>
      <h3 class="movesh">Moves <small>· explorer level ${game.moveLv}</small></h3>
      <div class="moves">${MOVES.map((m) => { const have = game.moveLv >= m.lv; return `<div class="move ${have ? 'have' : ''}"><b>${have ? '✓' : `🔒 Lv ${m.lv}`} ${m.name}</b><span>${m.desc}</span></div>`; }).join('')}
        <div class="move have talent"><b>★ ${SHAPE_INFO[sh].label} talent</b><span>${TALENTS[sh]}</span></div></div>
      <p class="sub">Every character has its own tree. To change character, tap your character slot (⇄) or press 1–6.</p>`;
  } else {
    const m = cb.mod, sv = worldSave() || {};
    const st = [['Max health', cb.maxHp], ['Damage taken', `-${Math.round(m.def * 100)}%`], ['Damage dealt', `+${Math.round(m.dmg * 100)}%`], ['Speed', `+${Math.round(m.speed * 100)}%`],
      ['Jump', `+${Math.round(m.jump * 100)}%`], ['Skill cooldowns', `-${Math.round(m.cd * 100)}%`], ['Healing', `+${m.regen} HP/s`], ['Money from enemies', `+${Math.round(m.money * 100)}%`],
      ['Explorer level', levelOf(xpOf(sv))], ['Enemies defeated', cb.kills], ['Titans beaten', cb.stats.titan || 0], ['Gems', `${(sv.gems || []).length}/${WORLD_GEMS}`],
      ['Difficulty', DIFFICULTY[getDifficulty()].label]];
    html = `<div class="statgrid">${st.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
  }
  $('invBody').innerHTML = html;
  if (invTab === 'gear') dressUp($('invBody').querySelector('.dview')); else dressing.hide();
}
$('invTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { invTab = b.dataset.t; renderInv(); } });
$('invClose').addEventListener('click', closeInv);
$('invBody').addEventListener('click', (e) => {
  const cb = game.combat, b = e.target.closest('button, .slot[data-eq]');
  if (!b || !cb) return;
  let err = null;
  if (b.dataset.eq) err = cb.equipItem(b.dataset.eq);
  else if (b.dataset.use) {
    if (b.dataset.use === 'bomb') { closeInv(); err = cb.useItem('bomb'); }
    else { err = cb.useItem(b.dataset.use); if (!err) toast(`${ITEMS[b.dataset.use].name} used`, 'good'); }
  } else if (b.dataset.wp) cb.select(b.dataset.wp);
  else if (b.dataset.perk) {
    const n = PERKS[b.dataset.perk];
    err = skillPoints() < n.cost ? `Needs ${n.cost} skill point${n.cost > 1 ? 's' : ''}` : cb.unlockPerk(n.id);
    if (!err) { toast(`${n.name} unlocked!`, 'good', 1800); checkRewards(); }
  } else if (b.dataset.up) { err = cb.upgradeSkill(b.dataset.up, skillPoints()); if (!err) { toast(`${SKILLS[b.dataset.up].name} is now level ${cb.skillLv[b.dataset.up]}!`, 'good', 1800); checkRewards(); } }
  if (err) { toast(err, 'bad'); sfx.dry?.(); }
  lastSkillKey = '';
  if (!$('inv').hidden) renderInv();
  game.ui.onCombat?.(cb.hud());
});

// ---------- maps ----------
let mapPaused = false;
function openMap() {
  if (!state.inWorld || !game.combat || dlg) return;
  closeShop(); closeInv();
  if (!game.paused) { game.paused = true; mapPaused = true; for (const k in game.input) game.input[k] = false; }
  $('bigmap').hidden = false;
  drawMap($('bigmapCv'), game, { whole: true });
}
function closeMap() {
  if ($('bigmap').hidden) return;
  $('bigmap').hidden = true;
  if (mapPaused) { game.paused = false; mapPaused = false; }
}
$('mapClose').addEventListener('click', closeMap);
$('minimap').addEventListener('click', openMap);
function onKey(what) {
  if (what === 'inventory') { if ($('inv').hidden) openInv(); else closeInv(); }
  if (what === 'tree') { if ($('inv').hidden || invTab !== 'skills') { if (!$('inv').hidden) { invTab = 'skills'; renderInv(); } else openInv('skills'); } else closeInv(); }
  if (what === 'map') { if ($('bigmap').hidden) openMap(); else closeMap(); }
}
// the inventory and map keys also close their own windows while the game is paused
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || waiting) return;
  if (is('inventory', e.code) && !$('inv').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeInv(); }
  if (is('tree', e.code) && !$('inv').hidden) { e.preventDefault(); e.stopImmediatePropagation(); if (invTab === 'skills') closeInv(); else { invTab = 'skills'; renderInv(); } }
  else if (is('map', e.code) && !$('bigmap').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeMap(); }
}, true);
(function mapLoop() {
  if (state.inWorld && !$('minimap').hidden && state.screen === 'game') drawMap($('minimap'), game, { range: 30 });
  setTimeout(() => requestAnimationFrame(mapLoop), 120);
})();

// ---------- the Titan ----------
let bossOn = false, victoryTimer = null;
function onBoss(b) {
  if (!state.inWorld) return;
  if (!b) {
    if (bossOn) { bossOn = false; $('bossbar').hidden = true; document.body.classList.remove('boss'); music.play('world'); toast('The Titan goes back to sleep', 'info', 1600); }
    return;
  }
  if (!bossOn && b.hp > 0) {
    bossOn = true; clearTimeout(victoryTimer);
    $('bossbar').hidden = false; document.body.classList.add('boss');
    music.play('boss');
    banner('Boss fight', b.name, 'boss');
  }
  $('bossName').textContent = b.name;
  $('bossPhase').textContent = ['', 'Phase 1', 'Phase 2 · angry', 'Phase 3 · furious'][b.phase] || '';
  $('bossFill').style.width = Math.max(0, (b.hp / b.max) * 100) + '%';
  $('bossHp').textContent = `${Math.max(0, Math.ceil(b.hp))} / ${b.max}`;
}
function onBossDefeated({ gift }) {
  bossOn = false;
  setTimeout(() => { $('bossbar').hidden = true; document.body.classList.remove('boss'); }, 900);
  music.play('victory');
  sfx.fanfare?.();
  setTimeout(() => banner('Victory!', `Titan defeated · ${gift}`, 'quest'), 400);
  clearTimeout(victoryTimer);
  victoryTimer = setTimeout(() => { if (state.inWorld && !bossOn) music.play('world'); }, 9000);
  saveSoon();
}
function onSkill() { /* the HUD shows the cooldown */ }

// ---------- explore: the open world ----------
const WORLD_KEY = 'shape.world.v1';
const loadWorld = () => store.get(WORLD_KEY, null);
let saveTimer = null;
function worldSave() {
  const sv = game.getSave();
  if (sv) sv.quests = [...questsDone];
  return sv;
}
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const sv = worldSave();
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
    ? `Lv ${levelOf(xpOf(sv))} · Shrines ${sv.shrines?.length || 0}/${totalShr} · Gems ${sv.gems?.length || 0}/${totalGems} · Badges ${badges.size}/${BADGES.length}${sv.crown ? ' · Crown found!' : ''}`
    : 'An open world of islands, shrines and secrets · everyone online shares it';
  $('qpSub').textContent = sv ? `Continue · Lv ${levelOf(xpOf(sv))}` : 'Explore Shape Isles';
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
  $('xp').hidden = false;
  $('cbar').hidden = false; $('wheel').hidden = false; $('quests').hidden = false; $('minimap').hidden = false;
  ownedKey = ''; lastSkillKey = ''; bossOn = false;
  document.body.classList.add('world');
  questsDone = new Set(loadWorld()?.quests || []);
  updateMarks();
  lastXp = xpOf(worldSave() || {});
  renderQuests(worldSave());
  renderXp(lastXp);
  music.play('world');
  show('game');
  if (!loadWorld()) {
    openDialog('Shape Isles', [`Welcome, ${profile.name}! You explore Shape Isles as the ${SHAPE_INFO[profile.shape].label}, a ${NATURES[profile.shape].name.toLowerCase()} character: ${NATURES[profile.shape].desc.split(': ')[1]}.`,
      phone ? 'Walk with the joystick and drag on the open screen to turn the camera. Talk to villagers with the Talk button.'
        : 'Walk with WASD or the arrow keys and move the mouse to turn the camera (right click locks the mouse, right click or Esc frees it; V switches to a 2D view, scroll the mouse wheel to zoom). Talk to villagers with E.',
      `Your skill is ${SKILLS[profile.shape].name}: press ${keyLabel('skill')} (or the Skill button). Grow it, and two branches of perks, in your skill tree (Bag, Skills).`,
      'Locked gates need a key of their colour. Each island has a shrine that holds a key. Wooden gates are open to everyone.',
      'The isles have cliffs, rivers, boulders, cracked walls and even secret passages. Friends can team up with you: a Cube smashes rocks, a Prism chops trees, a Star sees secrets.',
      'Villagers have stories and errands: parcels to deliver, friends stuck out in the wild. Talk to them!',
      `You start with the basics: ${keyLabel('jump')} to jump, hold ${keyLabel('run')} to run (run + jump for a long jump), and land on enemies to stomp them. As your explorer level goes up you learn more: double jump (level 2), slide and ground pound with ${keyLabel('crouch')} (3), high jump (4), rush (5), breaking rocks (6) and cutting trees (7).`,
      `Blobs, Spikers and Brutes roam outside the village. Click to shoot (or ${keyLabel('fire')}, or Fire), ${keyLabel('reload')} reloads, ${keyLabel('prevWeapon')} / ${keyLabel('nextWeapon')} switch weapons. Press ${keyLabel('shop')} in the village for the shop. Change controls and difficulty in Settings.`,
      'Follow your quests on the left. Find the five keys at the shrines, and see what waits at the Summit.']);
  }
  saveNow();
}
function leaveExplore() {
  saveNow();
  state.inWorld = false;
  net.send('world', { join: false });
  game.clearRemotes();
  closeDialog();
  closeShop();
  hideCombatHud();
  clearTimeout(victoryTimer);
  $('talkBtn').hidden = true;
  game.showroom();
  renderExploreCard();
  show('menu');
}
const resetHud = () => { hideCombatHud(); $('quitBtn').textContent = 'Quit'; $('hShrBox').hidden = true; $('xp').hidden = true; $('hTime').hidden = false; $('talkBtn').hidden = true; };

function onShrine(shape, learned, id) {
  const k = KEYS[id], col = k.name.split(' ')[0].toLowerCase();
  openDialog(`Shrine of the ${k.name}`, [`You found the ${k.name}!`, `Every ${col} gate opens for you now.${id === '3' ? ' Star doors open too.' : ''}`, 'The shrine also gives you a skill point. Spend it in your skill tree (Bag, Skills).']);
}
function onCrown({ gems, total, time }) {
  const mins = Math.max(1, Math.round(time / 60));
  openDialog('The Crown of Shape Isles', ['You reached the crown at the top of the world!',
    `You found ${gems} of ${total} gems in about ${mins} minute${mins === 1 ? '' : 's'}.`,
    'Shape Isles is yours to roam. Keep exploring, or race friends in Team and Competition.']);
}

// ---------- conversations (villagers, shrines, the intro) ----------
// A conversation window: the speaker's face and name, speech bubbles that type out, and your replies.
let dlg = null;
const INFO_FACE = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l3.6 7.6 8.4 1-6.2 5.7 1.7 8.3L16 21.5 8.5 25.6l1.7-8.3L4 11.6l8.4-1z" fill="#ffd23f" stroke="#b88a00" stroke-width="1.5"/></svg>';
function convOpen(who, face = INFO_FACE) {
  if (dlg) convStop();
  dlg = { queue: [], choices: null, typing: null };
  game.paused = true;
  for (const k in game.input) game.input[k] = false;
  $('dlgWho').textContent = who;
  $('dlgFace').innerHTML = face;
  $('dlgLog').innerHTML = '';
  $('dialog').hidden = false;
}
// queue lines for the other speaker; { sys: 'text' } shows a small note (item received, errand done)
function convSay(lines) { if (!dlg) return; dlg.queue.push(...lines); convPump(); }
function convAsk(choices) { if (!dlg) return; dlg.choices = choices; convPump(); }
function bubble(text, cls) {
  const el = document.createElement('div');
  el.className = 'bub ' + cls;
  el.textContent = text;
  $('dlgLog').append(el);
  $('dlgLog').scrollTop = $('dlgLog').scrollHeight;
  return el;
}
function convPump() {
  if (!dlg || dlg.typing) return convActs();
  const line = dlg.queue.shift();
  if (line == null) return convActs();
  if (typeof line === 'object') { bubble(line.sys, 'sys'); return convPump(); }
  // type the line out; a press finishes it at once
  const el = bubble('', 'them'), t = { el, text: line, i: 0 };
  dlg.typing = t;
  t.timer = setInterval(() => {
    t.i = Math.min(line.length, t.i + 2);
    el.textContent = line.slice(0, t.i);
    if (t.i >= line.length) convFinishTyping();
  }, 28);
  convActs();
}
function convFinishTyping() {
  const t = dlg?.typing;
  if (!t) return;
  clearInterval(t.timer);
  t.el.textContent = t.text;
  dlg.typing = null;
  $('dlgLog').scrollTop = $('dlgLog').scrollHeight;
  convActs();
}
// the buttons under the bubbles: Next, your replies, or Close
function convActs() {
  if (!dlg) return;
  const acts = $('dlgActs');
  if (dlg.typing || dlg.queue.length) { acts.innerHTML = '<button class="btn small" data-act="next">Next ▸</button>'; }
  else if (dlg.choices) {
    acts.innerHTML = dlg.choices.map((c, i) => `<button class="choice" data-choice="${i}"><kbd>${i + 1}</kbd>${esc(c.label)}</button>`).join('');
  } else acts.innerHTML = '<button class="btn small" data-act="close">Close</button>';
  acts.querySelector('button')?.focus({ preventScroll: true });
}
function convNext() {
  if (!dlg) return;
  if (dlg.typing) return convFinishTyping();
  if (dlg.queue.length) return convPump();
  if (!dlg.choices) closeDialog();
}
function convChoose(i) {
  const c = dlg?.choices?.[i];
  if (!c || dlg.typing || dlg.queue.length) return;
  dlg.choices = null;
  bubble(c.label, 'me');
  sfx.click?.();
  c.go?.();
  convActs();
}
function convStop() { if (dlg?.typing) clearInterval(dlg.typing.timer); }
// Shape Isles: tap your character (or press 1-6) to play as someone else
function openCharPicker(pre) {
  if (dlg) return;
  const cur = game.shape, lab = (s) => SHAPE_INFO[s].label;
  convOpen('Change character', iconSVG(cur, profile.color));
  const intro = [`You're playing as the ${lab(cur)}. In Shape Isles you are one character, so you don't morph. You can switch here whenever you like.`,
    'Your gems, keys, money and gear stay with you. Each character keeps its own skill tree.'];
  if (pre && pre !== cur) intro.push(`The ${lab(pre)} is ${NATURES[pre].name.toLowerCase()}: ${NATURES[pre].desc.toLowerCase()}. Skill: ${SKILLS[pre].name}.`);
  convSay(intro);
  const order = pre && pre !== cur ? [pre, ...SHAPES.filter((s) => s !== pre)] : [...SHAPES];
  convAsk([
    ...order.filter((s) => s !== cur).map((s) => ({ label: `${lab(s)} · ${NATURES[s].name}`, go: () => {
      game.switchCharacter(s);
      saveProfile({ shape: s });
      convSay([{ sys: `You are now the ${lab(s)}` }, `${SKILLS[s].name} is your skill now. Spend points on the ${lab(s)}'s tree in the Bag (I).`]);
    } })),
    { label: `Stay as the ${lab(cur)}`, go: () => closeDialog() },
  ]);
}
function openDialog(who, lines) { convOpen(who); convSay(lines); }
function closeDialog() {
  convStop();
  dlg = null;
  $('dialog').hidden = true;
  game.paused = false;
  for (const k in game.input) game.input[k] = false;
  if (state.inWorld) { updateMarks(); checkRewards(); }
}
$('dlgActs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.choice) convChoose(+b.dataset.choice);
  else if (b.dataset.act === 'close') closeDialog();
  else convNext();
});
$('dlgLog').addEventListener('click', () => convNext());
$('dlgClose').addEventListener('click', closeDialog);
$('talkBtn').addEventListener('click', () => game.interact());
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (dlg && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeDialog(); return; }
  if (dlg && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); convChoose(+e.code.slice(5) - 1); return; }
  if (dlg && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (dlg.choices && !dlg.typing && !dlg.queue.length) { if (e.code !== 'Space') document.activeElement?.closest?.('[data-choice]')?.click(); }
    else convNext();
    return;
  }
  if (dlg) { e.stopImmediatePropagation(); return; }
  if (is('nextShape', e.code) && state.inWorld && state.screen === 'game' && game.lv?.near) { e.stopImmediatePropagation(); game.interact(); }
}, true);

// ---------- errands: parcels and rescues, given in conversation ----------
const npcName = (id) => W0.npcs.find((n) => n.id === id)?.name || 'a villager';
const errandState = (id) => (game.lv.errands[id] ||= { s: 0 });
// the marks over villagers' heads: '!' has an errand for you, '?' you can finish one with them
function updateMarks() {
  if (!state.inWorld || !game.lv?.errands) return;
  const marks = {};
  for (const e of ERRANDS) {
    const s = errandState(e.id).s;
    if (e.kind === 'parcel') { if (s === 0 && !marks[e.from]) marks[e.from] = '!'; if (s === 1) marks[e.to] = '?'; }
    else if (e.kind === 'gather') { if (s === 0 && !marks[e.from]) marks[e.from] = '!'; if (s === 1 && hasSupplies(e)) marks[e.from] = '?'; }
    else if (s === 0) marks[e.npc] = '!';
    else if (s === 2) marks[e.npc] = '?';
  }
  game.npcMarks = marks;
}
function finishErrand(e) {
  errandState(e.id).s = 3;
  if (e.npc && e.home) { game.setFollower(null); game.moveNpc(e.npc, WORLD.remap(...e.home)); }
  convSay([{ sys: `Errand complete: ${e.title}` }]);
  sfx.quest?.();
  saveSoon();
}
function acceptErrand(e) {
  const st = errandState(e.id);
  st.s = 1;
  if (e.kind === 'clear') st.kills = 0;
  if (e.kind === 'escort') game.setFollower(e.npc);
  if (e.kind === 'team') game.setBuddy(e.npc);
  convSay([...e.accepted, { sys: e.kind === 'parcel' ? `You got ${e.item}` : `New errand: ${e.title}` }]);
  saveSoon();
}
function talkTo(n) {
  convOpen(n.name, iconSVG(n.look?.shape || 'cube', n.look?.color || '#ffb703'));
  // a villager stuck out in the wild: the whole conversation is about their trouble
  const stuck = ERRANDS.find((e) => e.npc === n.id && e.kind !== 'team' && errandState(e.id).s < 3);
  if (stuck) {
    const st = errandState(stuck.id);
    if (st.s === 0) {
      convSay(stuck.offer);
      convAsk([{ label: "Don't worry, I'll help you!", go: () => acceptErrand(stuck) }, { label: 'Not right now, sorry.', go: () => convSay(['Oh... please come back soon!']) }]);
    } else if (st.s === 2) { convSay(stuck.done); finishErrand(stuck); }
    else convSay(stuck.kind === 'clear' ? [...stuck.reminder, `(${st.kills || 0} of ${stuck.goal} defeated)`] : stuck.reminder);
    return;
  }
  const first = !game.lv.talked.has(n.r + ',' + n.c);
  convSay([first ? n.lines[0] : ['Hello again, traveller!', 'Good to see you!', 'Oh, hi there!'][Math.floor(Math.random() * 3)]]);
  talkMenu(n, first ? 1 : 0);
}
// what you can say to a villager; you can keep talking until you say goodbye
function talkMenu(n, heard) {
  const opts = [];
  for (const e of ERRANDS.filter((x) => x.kind === 'parcel')) {
    const s = errandState(e.id).s;
    if (e.to === n.id && s === 1) opts.push({ label: `I have ${e.item} for you from ${npcName(e.from)}.`, go: () => { convSay(e.deliver); finishErrand(e); talkMenu(n, heard); } });
    if (e.from === n.id && s === 0) opts.push({ label: 'Do you need a hand with anything?', go: () => {
      convSay(e.offer);
      convAsk([{ label: "Sure, I'll deliver it.", go: () => { acceptErrand(e); talkMenu(n, heard); } }, { label: 'Maybe later.', go: () => { convSay(['No rush! Come back any time.']); talkMenu(n, heard); } }]);
    } });
    if (e.from === n.id && s === 1) opts.push({ label: 'Where do I take the parcel again?', go: () => { convSay(e.reminder); talkMenu(n, heard); } });
  }
  for (const e of ERRANDS.filter((x) => x.kind === 'gather' && x.from === n.id)) {
    const s = errandState(e.id).s;
    if (s === 0) opts.push({ label: 'Do you need a hand with anything?', go: () => {
      convSay(e.offer);
      convAsk([{ label: "I'll find them for you.", go: () => { acceptErrand(e); talkMenu(n, heard); } }, { label: 'Maybe later.', go: () => { convSay(['No rush! Come back any time.']); talkMenu(n, heard); } }]);
    } });
    if (s === 1 && hasSupplies(e)) opts.push({ label: `Here are ${e.need.log} logs and ${e.need.stone} stones.`, go: () => {
      const bag = game.combat.bag;
      for (const [k, v] of Object.entries(e.need)) { bag[k] -= v; if (!bag[k]) delete bag[k]; }
      convSay(e.deliver); finishErrand(e); talkMenu(n, heard);
    } });
    else if (s === 1) opts.push({ label: 'What did you need again?', go: () => { convSay([...e.reminder, `(You have ${game.combat.bag.log || 0} logs and ${game.combat.bag.stone || 0} stones.)`]); talkMenu(n, heard); } });
  }
  for (const e of ERRANDS.filter((x) => x.kind === 'team' && x.npc === n.id)) {
    const s = errandState(e.id).s;
    if (s === 0) opts.push({ label: 'Need a hand with anything?', go: () => {
      convSay(e.offer);
      convAsk([{ label: "Let's do it together!", go: () => { acceptErrand(e); talkMenu(n, heard); } }, { label: 'Not right now.', go: () => { convSay(['Suit yourself! I will be here.']); talkMenu(n, heard); } }]);
    } });
    if (s === 1) opts.push({ label: 'Where is that rockfall again?', go: () => { convSay(e.reminder); talkMenu(n, heard); } });
    if (s === 2) opts.push({ label: 'We did it! The tunnel is clear.', go: () => { convSay(e.done); finishErrand(e); talkMenu(n, heard); } });
  }
  // friends you can team up with: they follow you and use their shape's talent
  if (n.buddy) {
    const what = { cube: 'smash boulders and cracked walls', prism: 'chop trees', star: 'spot secret passages and open star doors' }[n.look?.shape] || 'help out';
    if (game.buddy !== n.id) opts.push({ label: 'Want to team up?', go: () => {
      const old = game.buddy && game.npc(game.buddy);
      game.setBuddy(n.id);
      convSay([`Yes! I'll stay right behind you and ${what}.`, { sys: `${n.name} joined you${old ? ` (${old.name} went home)` : ''}` }]);
      saveSoon(); talkMenu(n, heard);
    } });
    else opts.push({ label: 'You can head home for now. Thanks!', go: () => {
      game.setBuddy(null);
      convSay(['Okay! Come and find me whenever you need me.', { sys: `${n.name} went home` }]);
      saveSoon();
    } });
  }
  // rescued villagers remember you
  for (const e of ERRANDS.filter((x) => x.npc && x.home)) if (e.npc === n.id) { /* their lines are their thanks */ }
  if (heard < n.lines.length) opts.push({ label: heard === 0 ? 'What can you tell me?' : 'Tell me more.', go: () => { convSay(n.lines.slice(heard, heard + 2)); talkMenu(n, Math.min(n.lines.length, heard + 2)); } });
  else if (n.lines.length > 1) opts.push({ label: 'Could you say that again?', go: () => { convSay(n.lines); talkMenu(n, n.lines.length); } });
  opts.push({ label: 'Goodbye!', go: () => convSay([['See you around!', 'Take care out there!', 'Bye now!'][Math.floor(Math.random() * 3)]]) });
  convAsk(opts);
}
const hasSupplies = (e) => Object.entries(e.need).every(([k, v]) => (game.combat?.bag[k] || 0) >= v);
// teamwork errands: done once the boulders they mention are broken
function checkTeamErrands() {
  if (!game.lv?.errands) return;
  for (const e of ERRANDS.filter((x) => x.kind === 'team')) {
    const st = errandState(e.id);
    if (st.s !== 1) continue;
    const clear = e.cells.every(([r, c]) => { const [R, C] = WORLD.remap(r, c); return [0, 1].every((d) => game.stage.at(R, C + d) !== 'r' || game.lv.broken.has(R + ',' + (C + d))); });
    if (clear) { st.s = 2; toast(`Done! Go back and tell ${npcName(e.npc)}`, 'good', 2600); updateMarks(); saveSoon(); }
  }
}
function onKill(e) {
  for (const er of ERRANDS.filter((x) => x.kind === 'clear')) {
    const st = errandState(er.id);
    if (st.s !== 1 || game.stage.regionAt(Math.round(e.z / 2), Math.round(e.x / 2)) !== er.region) continue;
    st.kills = (st.kills || 0) + 1;
    if (st.kills >= er.goal) { st.s = 2; toast(`${npcName(er.npc)} is safe! Go back and talk to them`, 'good', 2600); updateMarks(); }
    else toast(`${er.title}: ${st.kills}/${er.goal}`, 'info', 1200);
    saveSoon();
  }
}
// escorting: arriving in Shape Village with your companion finishes the errand
function onRegionChange(name) {
  if (name !== 'Shape Village' || !game.lv?.errands) return;
  for (const e of ERRANDS.filter((x) => x.kind === 'escort')) {
    if (errandState(e.id).s !== 1) continue;
    const n = game.npc(e.npc);
    convOpen(n.name, iconSVG(n.look.shape, n.look.color));
    convSay(e.done);
    finishErrand(e);
  }
}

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
  if (is('view', e.code) && !e.repeat && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && $('settings').hidden && state.screen === 'game') switchView();
  if (is('music', e.code) && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && $('settings').hidden) { toggleMusic(); toast(music.on ? 'Music on' : 'Music off', 'info'); }
});

// ---------- boot ----------
renderAudio();
renderDiff();
renderKeysHint();
renderExploreCard();
renderProfile();
renderShapebar();
updateChatTabs();
show('menu');
connect();

if ('serviceWorker' in navigator && !window.Capacitor && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* not allowed here */ });
}
}
