import { Game, GFX, mixColors, migrateSave, lookSig } from './game.js';
import { Vector3 as THREE_V } from 'three';
import { SHAPES, ACTIVE_SHAPES, SHAPE_INFO, iconSVG } from './shapes.js';
import { STAGES, starsFor, SHRINES, WORLD, buildWorld, KEYS, MOVES, TOWNS, COURSES, CLIMB, MARKET_INSIDE, LAVA_LEAP, SKY_TREASURE, BLOB_RUSH, FROST_FALLS, CLOUD_HOP, HEDGE_MAZE, SNOW_FORT, MISSIONS, houseInterior, homeInterior, PALM_ISLAND, SQUARE_LAND, CIRCLE_ISLE, TRIANGLE_PEAK, STAR_SKY } from './stages.js';
import { MiniGames, ordinal, SHAPE_EMOJI } from './minigames.js';
import { Net } from './net.js';
import { sfx, music } from './audio.js';
import { TRAITS } from './traits.js';
import { WEAPONS, WEAPON_ORDER, SKILLS, DIFFICULTY, MOVES_INFO, getDifficulty, setDifficulty } from './combat.js';
import { PETS, PET, ITEMS, SLOTS, SHOP_TABS, SKILL_LEVELS, SKILL_ICONS, WEAPON_ICONS, ITEM_ICONS, upgradeCost, spentPoints, NATURES, TREES, PERKS, spentOn, OUTFITS, WEAR_SLOTS, CARS, HOMES, sellPrice } from './items.js';
import { drawMap, whereAmI } from './minimap.js';
import { DressingRoom } from './dressing.js';
import { ERRANDS, ERRAND, stepOf } from './errands.js';
import { ACTIONS, is, keysFor, keyName, keyLabel, setBind, clearBind, resetBinds, RESERVED, slots } from './controls.js';
const LIVE_COURSES = () => COURSES.filter((c) => ACTIVE_SHAPES.includes(c.shape)); // Hive Hop and Crystal Mine wait with the Penta and the Gem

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
if (!ACTIVE_SHAPES.includes(profile.shape)) { profile.shape = 'cube'; store.set('shape.profile', profile); } // the Penta and the Gem are put aside for now
const progress = store.get('shape.levels', { best: {}, stars: {}, gems: {} });
progress.gems ||= {};

const state = { screen: 'menu', solo: null, room: null, myId: null, wantMode: 'race', states: {}, inWorld: false };

// ---------- game ----------
let game;
try {
  game = new Game($('view'), {
    onHud, onMessage: toast, onCount, onFinish, onShape, onNeed,
    onNear: (on, label) => { greetNear(); const b = $('talkBtn'); b.hidden = !on; if (on) b.textContent = phone ? label || 'Talk' : `${label || 'Talk'} (${keyLabel('nextShape')})`; b.classList.toggle('locked', !!label?.startsWith('🔒')); },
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
  $('loading').innerHTML = '<b>Shapetown</b><span>Your browser could not start 3D graphics (WebGL).</span>';
  throw err;
}
game.setProfile(profile);
window.shapeGame = game; // handy for debugging in the console
$('loading').remove();

const net = new Net();
window.shapeNet = net; // handy for debugging in the console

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
  $('pShapes').innerHTML = ACTIVE_SHAPES.map((s) =>
    `<button data-v="${s}" class="${s === profile.shape ? 'on' : ''}" aria-label="${SHAPE_INFO[s].label}" title="${TOWNS[s].name}">${iconSVG(s, profile.color)}${slotLv(s) ? `<small class="slv">Lv ${slotLv(s)}</small>` : ''}</button>`).join('');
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
  $('pNature').innerHTML = `<b>${SHAPE_INFO[profile.shape].label} · ${nat.name}</b><br>${nat.desc}.<br>${traitLine(profile.shape)}<br>Skill: <b>${sk.name}</b>. In Shapetown you live as this shape for good, starting in ${TOWNS[profile.shape].name}. Each shape has its own save: pick another shape to play (or continue) its story. Arenas still let you morph.`;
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
$('pShapes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { saveProfile({ shape: b.dataset.v }); renderExploreCard(); } });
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
    toast(net.allowed ? "Couldn't reach other players right now. Check your internet and try again." : 'Online play is off. Switch it on in Settings.', 'info', 4000);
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
  if (state.inWorld && ['house', 'island'].includes(game.inMini?.mini)) { game.ui.onHouseExit(); return; }
  if (state.inWorld && game.inMini) { closeDialog(); mini.quit(); return; } // back to Shapetown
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
  $('shapebar').innerHTML = ACTIVE_SHAPES.map((s, i) =>
    `<button data-s="${s}" aria-label="${SHAPE_INFO[s].label}"><small>${i + 1}</small>${iconSVG(s)}</button>`).join('');
  onShape(game.shape);
}
$('shapebar').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (b) { e.preventDefault(); if (!state.inWorld) game.morph(b.dataset.s); }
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
// a shape's best and worst times and places, in one line
function traitLine(shape) {
  const ts = TRAITS[shape] || [], good = (t) => Object.values(t.mods).reduce((a, v) => a + v, 0) > 0;
  return `<span class="traits">▲ ${ts.filter(good).map((t) => t.text.split(':')[0]).join(', ')} · ▼ ${ts.filter((t) => !good(t)).map((t) => t.text.split(':')[0]).join(', ')}</span>`;
}
function updateNetStatus() {
  $('netStatus').innerHTML = net.online
    ? `<b>Online</b> · chat and multiplayer ready${net.mode === 'ws' ? '' : ' (peer to peer)'}`
    : !net.allowed ? 'Online play is off (Settings). Solo works anywhere.' : 'Offline · Solo works anywhere. Online play connects when other players can be reached.';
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
net.on('offline', (m) => {
  updateNetStatus();
  if (m?.quiet) { updateChatTabs(); return; }
  if (state.room) {
    state.room = null;
    game.clearRemotes();
    game.showroom();
    show('menu');
  }
  updateChatTabs();
  game.clearRemotes();
  toast('Lost connection to the other players. Reconnecting…', 'bad', 3000);
});
net.on('reconnected', () => {
  updateNetStatus();
  toast('Back online', 'good');
  if (state.inWorld) { game.online = true; net.send('world', { join: true, place: myPlace }); }
});
net.on('wroster', (m) => {
  placeCounts = m.counts || {};
  everyone = (m.everyone || []).filter((o) => o.id !== state.myId);
  refreshFriends();
  if (!$('worlds').hidden) renderWorlds();
  if (!state.inWorld || (m.place && m.place !== myPlace)) return;
  const ids = new Set();
  for (const p of m.players) {
    if (p.id === state.myId) continue;
    ids.add(p.id);
    const rm = game.remotes.get(p.id), info = isFriend(p.profile?.fid) ? { ...p, name: '★ ' + p.name } : p;
    // new player, or they changed their look (gear, weapon, pet, colours): (re)build them
    if (!rm || rm.sig !== lookSig(p.profile) || rm.name !== info.name || rm.shape !== p.profile.shape) game.addRemote(p.id, info);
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
  // just arrived to join a friend: hop next to them
  if (joining && Date.now() < joining.until) {
    const rm = game.remotes.get(joining.id);
    if (rm?.has && game.p && game.mode === 'play') {
      game.p.x = rm.target.x + 1.6; game.p.z = rm.target.z + 1.2; game.p.y = rm.target.y; game.p.vy = 0;
      toast(`You joined ${joining.name}!`, 'good', 1800);
      joining = null;
    }
  }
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
    box.innerHTML = `<p class="msg none">${net.allowed ? 'Connecting to other players… (chat needs the internet)' : 'Online play is off. Switch it on in Settings to chat.'}</p>`;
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
const xpOf = (s) => (s.gems?.length || 0) * 10 + (s.talked?.length || 0) * 5 +
  Math.max(0, (s.visited?.length || 1) - 1) * 20 +
  killsOf(s) * 5 + (s.quests?.length || 0) * 25 + (s.stats?.wins || 0) * 30 + (s.stats?.sweeps || 0) * 20 + (s.stats?.crafts || 0) * 10;
const TOWN_LIST = Object.values(TOWNS).map((t) => t.name);
const townsOf = (s) => TOWN_LIST.filter((n) => (s.visited || []).includes(n)).length;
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
  checkPets(sv);
  for (const b of BADGES) if (b.w && b.w(sv)) award(b.id);
}

const earned = (pt) => pt.how.replace(/^Win/, 'You won').replace(/^Finish/, 'You finished').replace(/^Visit/, 'You visited').replace(/^Defeat/, 'You defeated').replace(/^Climb/, 'You climbed').replace(/^Complete/, 'You completed');
// a new pet: it comes along straight away
function checkPets(sv) {
  const cb = game.combat;
  if (!cb) return;
  const owned = (cb.stats.pets ||= []);
  let delay = 1800;
  for (const pt of PETS) {
    if (owned.includes(pt.id) || !pt.w(sv)) continue;
    owned.push(pt.id);
    cb.stats.pet = pt.id;
    game.setPet(pt.id);
    setTimeout(() => { banner(`New pet: ${pt.name}!`, `${earned(pt)}. ${pt.name} follows you and fetches gems`, 'quest'); sfx.fanfare?.(); game.celebrate(80); }, delay);
    delay += 2600;
    saveSoon();
  }
}

const BADGES = [
  { id: 'gem1', name: 'Shiny!', desc: 'Pick up your first gem in Shapetown', w: (s) => s.gems.length >= 1 },
  { id: 'gem10', name: 'Magpie', desc: 'Collect 10 gems in Shapetown', w: (s) => s.gems.length >= 10 },
  { id: 'gemall', name: 'Gem hoarder', desc: 'Collect every gem in Shapetown', w: (s) => s.gems.length >= WORLD_GEMS },
  { id: 'combo3', name: 'Combo!', desc: 'Grab 3 gems in a quick chain' },
  { id: 'town2', name: 'Tourist', desc: 'Visit another shape\'s town', w: (s) => townsOf(s) >= 2 },
  { id: 'townall', name: 'Globetrotter', desc: 'Visit all six towns', w: (s) => townsOf(s) >= 6 },
  { id: 'racewin', name: 'Speed demon', desc: 'Win a Shape Race', w: (s) => (s.stats?.wins || 0) >= 1 },
  { id: 'cups3', title: 'Cup collector', desc: 'Win 3 different race courses', goal: 3, p: (s) => Object.values(s.stats.courses || {}).filter((c) => c.won).length, reward: 600, hint: 'Zoom at the Shape Race has six courses, each shaped like a shape. Every win also earns that course\'s pet.' },
  { id: 'summit', title: 'King of the hill', desc: 'Climb to the top of Shape Peak', goal: 1, p: (s) => s.stats.summits || 0, reward: 500, hint: 'Talk to Peak in the Misty Mountains. Follow the path as it spirals up; flags keep your place. Double jump onto the floating islands for treasure.' },
  { id: 'team1', title: 'Better together', desc: 'Complete a team mission with friends', goal: 1, p: (s) => s.stats.missions || 0, reward: 500, hint: 'Open Worlds (the 🌐 button, or O). Team missions need friends of the right shapes, online at the same time.' },
  { id: 'hopper', title: 'World hopper', desc: 'Beat 3 different worlds from the Worlds board', goal: 3, p: (s) => Object.keys(s.stats.worlds || {}).length, reward: 400, hint: 'Open Worlds (the 🌐 button, or O): Lava Leap, Sky Treasure, Shape Rush and the team missions all count.' },
  { id: 'pet', title: 'Best friends', desc: 'Earn a pet', goal: 1, p: (s) => (s.stats.pets || []).length, reward: 200, hint: 'Win a race course, finish 3 Mart Sweeps or visit all six towns. Pets are in your Bag (P).' },
  { id: 'sweep', name: 'Super shopper', desc: 'Finish a Mart Sweep', w: (s) => (s.stats?.sweeps || 0) >= 1 },
  { id: 'craft', name: 'Handy', desc: 'Craft something at the DIY Workshop', w: (s) => (s.stats?.crafts || 0) >= 1 },
  { id: 'secret', name: 'Snoop', desc: 'Find a secret passage', w: (s) => (s.stats?.secrets || 0) >= 1 },
  { id: 'team', name: 'Better together', desc: 'Let a friend smash or chop something for you', w: (s) => (s.stats?.teamwork || 0) >= 1 },
  { id: 'talk', name: 'Friendly', desc: 'Talk to every villager', w: (s) => s.talked.length >= NPC_TOTAL },
  { id: 'roam', name: 'Wanderer', desc: 'Discover every area of Shapetown', w: (s) => (s.visited || []).length >= REGION_TOTAL },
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
  // on Shape Peak gems are worth money (they don't count towards Shapetown's gems)
  if ((game.inMini?.mini === 'climb' || game.inMini?.mini === 'gems') && game.combat) { game.combat.money += 25; bumpMoney(); floater('+$25', at, 'combo c1'); sfx.coin?.(); return; }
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
  { id: 'hello', title: 'Say hello', desc: 'Talk to 3 villagers', goal: 3, p: (s) => s.talked.length, reward: 150, hint: "Villagers stand around your town's plaza. Walk up to one and press E (or Talk)." },
  { id: 'visit', title: 'Tourist', desc: "Visit another shape's town", goal: 2, p: (s) => townsOf(s), reward: 200, hint: 'Walk over any bridge out of town. Every shape has its own town: Square, Circle, Triangle, Star, Penta and Gem. Press Tab for the map.' },
  { id: 'gear', title: 'Gear up', desc: 'Buy something at the Shape Mart', goal: 1, p: (s) => s.stats.buys, reward: 100, hint: 'The Shape Mart is in the middle of the map, east of Shape Race. Talk to Penny or press B inside. Potions are cheap!' },
  { id: 'race', title: 'On your marks', desc: 'Finish a Shape Race', goal: 1, p: (s) => s.stats.races || 0, reward: 150, hint: 'Shape Race is in the middle of the map, east of Circle Town. Talk to Zoom to start. Hold Run the whole way!' },
  { id: 'racewin', title: 'Gold cup', desc: 'Win a Shape Race', goal: 1, p: (s) => s.stats.wins || 0, reward: 400, hint: 'Run all the way and hug the inside of the corners. Swift boots and the Swift brew help too.' },
  { id: 'sweep', title: 'Mart Sweep', desc: 'Grab every product on the list in time', goal: 1, p: (s) => s.stats.sweeps || 0, reward: 300, hint: 'Talk to Penny in the Shape Mart. Products glow next to the shelves: the list is at the top of the screen.' },
  { id: 'paint', title: 'Fresh coat', desc: 'Get repainted by Dabble at the DIY Workshop', goal: 1, p: (s) => s.stats.paints || 0, reward: 100, hint: 'The DIY Workshop is in the south, east of Square Town. Dabble the painter stands on the right.' },
  { id: 'craft', title: 'Handmade', desc: 'Craft something at the DIY Workshop', goal: 1, p: (s) => s.stats.crafts || 0, reward: 250, hint: 'Bring logs and stones to Tinker at the DIY Workshop. Trees and boulders grow right around it.' },
  { id: 'pest', title: 'Pest control', desc: 'Defeat 5 enemies in the wild', goal: 5, p: (s) => killsOf(s), reward: 250, hint: 'Enemies live in the Whisper Woods and Misty Mountains (north) and the Ember Fields (south). Towns are always safe.' },
  { id: 'upgrade', title: 'Level up', desc: 'Spend a skill point in your skill tree (Bag, I)', goal: 1, p: (s) => Math.min(1, spentPoints(s.skillLv || {}) + (s.perks || []).length), reward: 150, hint: 'Explorer levels give skill points. Open the Bag (I), go to Skills, then level your skill or unlock a perk.' },
  { id: 'bounce', title: 'Bounce house', desc: 'Stomp 3 enemies by landing on them', goal: 3, p: (s) => s.stats.stomps || 0, reward: 200, hint: 'Jump, then fall onto an enemy from above. Double jump to get extra height.' },
  { id: 'leap', title: 'Leap of faith', desc: 'Run and jump for a long jump, then double jump in the air (level 2)', goal: 2, p: (s) => Math.min(1, s.stats.longjumps || 0) + Math.min(1, s.stats.djumps || 0), reward: 150, hint: 'Hold Run, then jump while moving. Press jump again in the air for the double jump.' },
  { id: 'crusher', title: 'Crusher', desc: 'Hit 5 enemies with a slide crush or a ground pound (level 3)', goal: 5, p: (s) => (s.stats.crushHits || 0) + (s.stats.poundHits || 0), reward: 250, hint: 'Press crouch while running to slide crush, or crouch in the air to ground pound.' },
  { id: 'turret', title: 'Turret trouble', desc: 'Pop 3 Spiky Stars (the purple turrets)', goal: 3, p: (s) => s.stats.kills.spiker || 0, reward: 300, hint: 'Spiky Stars are the purple spinning turrets that throw stars. Fire from behind cover, or rush in and use a skill.' },
  { id: 'gems', title: 'Collector', desc: 'Collect 10 gems', goal: 10, p: (s) => s.gems.length, reward: 300, hint: 'Every town has gems in its corners. They show as light blue dots on the minimap. Press Tab for the whole map.' },
  { id: 'skilled', title: 'Signature move', desc: "Use your character's skill 15 times", goal: 15, p: (s) => s.stats.skills || 0, reward: 250, hint: 'Press {skill} (or right click in the 2D view). Each character has its own skill.' },
  { id: 'tree', title: 'Branching out', desc: 'Unlock 3 perks in your skill tree', goal: 3, p: (s) => (s.perks || []).length, reward: 300, hint: 'Open the Bag (I), go to Skills. Each branch unlocks from the top down.' },
  { id: 'brute', title: 'Brute force', desc: 'Defeat 2 Block Brutes', goal: 2, p: (s) => s.stats.kills.brute || 0, reward: 400, hint: 'Block Brutes are big red blocks, and they charge when you keep away. They live in the Misty Mountains and the Ember Fields.' },
  { id: 'treasure', title: 'Treasure hunter', desc: 'Open 3 treasure chests', goal: 3, p: (s) => s.stats.chests, reward: 300, hint: 'Every town hides a chest in a corner, and the wild areas hide more behind spikes, cracked walls and secret passages.' },
  { id: 'buddy', title: 'Team up', desc: 'Team up with a friend: Twinkle, Rocky or Chip', goal: 1, p: (s) => (s.buddy || (s.stats.teamwork || 0) > 0 ? 1 : 0), reward: 150, hint: 'Twinkle the Star lives in Star Town, Chip the Prism in the Whisper Woods and Rocky the Cube in the Misty Mountains. Ask them to team up.' },
  { id: 'timber', title: 'Timber!', desc: 'Chop 3 trees and pick up the logs', goal: 3, p: (s) => s.stats.trees || 0, reward: 200, hint: 'Team up with Chip, play the Prism, or reach explorer level 7. Stand by a tree and press E.' },
  { id: 'rockfall', title: 'Rock breaker', desc: 'Smash 3 boulders', goal: 3, p: (s) => s.stats.rocks || 0, reward: 200, hint: 'Team up with Rocky, play the Cube, reach explorer level 6, or throw a bomb. Stand by a boulder and press E.' },
  { id: 'bridge', title: 'Bridge builder', desc: 'Build a bridge across a river with logs or stones', goal: 1, p: (s) => s.stats.bridges || 0, reward: 200, hint: 'Pick up logs or stones, then stand at the river in the Misty Mountains and press E.' },
  { id: 'secrets', title: 'Secret seeker', desc: 'Find 2 secret passages', goal: 2, p: (s) => s.stats.secrets || 0, reward: 300, hint: 'Some walls are fake: walk into them. A Star (you, or Twinkle as a friend) sees them sparkle. Try the Whisper Woods (north-east) and the Misty Mountains (south-west).' },
  { id: 'cracks', title: 'Wall breaker', desc: 'Break a cracked wall', goal: 1, p: (s) => s.stats.cracks || 0, reward: 250, hint: 'A cracked wall hides treasure in the Whisper Woods (south-west). Rush into it (run, then crouch, level 5), let a Cube friend smash it, or bomb it.' },
  { id: 'grand', title: 'Grand tour', desc: 'Visit all six shape towns', goal: 6, p: (s) => townsOf(s), reward: 600, hint: 'Star and Circle and Square in the west, Penta and Triangle and Gem in the east.' },
  { id: 'woods', title: 'Into the wild', desc: 'Discover the Whisper Woods, Misty Mountains and Ember Fields', goal: 3, p: (s) => ['Whisper Woods', 'Misty Mountains', 'Ember Fields'].filter((r) => (s.visited || []).includes(r)).length, reward: 300, hint: 'The Woods and Mountains are along the north edge, the Ember Fields in the south.' },
  { id: 'titan', title: 'Titan slayer', desc: "Defeat the Titan in Titan's Ring", goal: 1, p: (s) => Math.min(1, s.stats.titan || 0), reward: 2000, hint: "Titan's Ring is in the Ember Fields, behind the red gate (explorer level 5). Jump over its shockwaves, dodge its charge and bring potions!" },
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
    return st.s ? `Walk ${npcName(e.npc)} home to ${e.town}` : 'Someone is stuck in the Misty Mountains';
  },
});
let questsDone = new Set();
function checkQuests(sv) {
  if (!sv.stats || !game.combat) return;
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
let pinnedQuest = store.get('shape.pinQ', null), mapPin = store.get('shape.mapPin', null);
function renderQuests(sv) {
  if (!sv?.stats) return;
  lastQuestSv = sv;
  // errands you are on come first; ones nobody has given you yet wait in the full list
  const active = (q) => q.errand && stepOf(sv, q.id) > 0;
  const todo = [...QUESTS.filter((q) => !questsDone.has(q.id) && active(q)), ...QUESTS.filter((q) => !questsDone.has(q.id) && !q.errand),
    ...(questMode === 'all' ? QUESTS.filter((q) => !questsDone.has(q.id) && q.errand && !active(q)) : [])];
  const pq = QUESTS.find((q) => q.id === pinnedQuest && !questsDone.has(q.id));
  if (pq) { const i = todo.indexOf(pq); if (i > 0) { todo.splice(i, 1); todo.unshift(pq); } else if (i < 0) todo.unshift(pq); } // the pinned quest comes first
  const list = questMode === 'all' ? [...todo, ...QUESTS.filter((q) => questsDone.has(q.id))] : questMode === 'open' ? todo.slice(0, 3) : pq ? [pq] : [];
  const btn = (m, label, title) => `<button data-qm="${m}" class="${questMode === m ? 'on' : ''}" title="${title}">${label}</button>`;
  $('quests').className = questMode;
  $('quests').innerHTML = `<div class="qhead"><h4>Quests ${questsDone.size}/${QUESTS.length}</h4>${btn('min', '–', 'Hide quests')}${btn('open', '3', 'Show the next 3')}${btn('all', 'All', 'Show every quest')}</div>` +
    (questMode === 'min' ? '' : list.length ? list.map((q) => {
      const done = questsDone.has(q.id), n = done ? q.goal : Math.min(q.goal, q.p(sv));
      const canPin = !done && state.inWorld && !game.inMini && !!questTarget(q.id), pinned = pinnedQuest === q.id;
    return `<div class="quest ${done ? 'done' : ''} ${openHints.has(q.id) ? 'open' : ''} ${pinned ? 'pinned' : ''}" data-q="${q.id}" title="Click for a hint">${canPin || pinned ? `<button class="qpin ${pinned ? 'on' : ''}" data-pin="${q.id}" title="${pinned ? 'Unpin' : 'Pin it: an arrow shows you the way'}">📌</button>` : ''}<b>${q.errand ? '✉ ' : ''}${q.title}</b><span>${typeof q.desc === 'function' ? q.desc(sv) : q.desc}</span><div class="qbar"><i style="width:${(n / q.goal) * 100}%"></i></div><em>${done ? 'Done' : `${n}/${q.goal}`} · reward $${q.reward}</em><div class="hint">${esc(fillKeys(q.hint || 'Keep exploring!'))}</div></div>`;
    }).join('') : '<div class="quest"><b>All quests done!</b><span>You are a true hero of Shapetown.</span></div>');
}
$('quests').addEventListener('click', (e) => {
  const m = e.target.closest('[data-qm]');
  if (m) { questMode = m.dataset.qm; store.set('shape.questMode', questMode); renderQuests(lastQuestSv); return; }
  const pin = e.target.closest('[data-pin]');
  if (pin) { pinnedQuest = pinnedQuest === pin.dataset.pin ? null : pin.dataset.pin; store.set('shape.pinQ', pinnedQuest); sfx.click?.(); toast(pinnedQuest ? 'Quest pinned: follow the yellow arrow' : 'Quest unpinned', 'info', 1600); renderQuests(lastQuestSv); updateGuides(); return; }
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
  const full = WEAPONS[h.weapon] ? (WEAPONS[h.weapon].mag || 0) + (WEAPONS[h.weapon].reserve || 0) : 0;
  $('cAmmo').innerHTML = h.mag == null ? '∞' : `${h.mag + h.reserve}<small>/${full}</small>`;
  $('cWpn').classList.toggle('low', h.mag != null && h.mag <= Math.ceil((WEAPONS[h.weapon].mag || 1) * 0.25));
  // recharging: a bar in the middle of the screen, the energy counter flashes and the Fire button says so
  const empty = h.mag === 0 && h.reserve === 0;
  $('reload').hidden = !h.reloading && !empty;
  $('reload').classList.toggle('out', empty && !h.reloading);
  $('reloadTxt').textContent = h.reloading ? 'Recharging…' : 'Out of energy: charging back up…';
  $('reloadFill').style.width = (h.reloading ? h.reloadPct * 100 : 0) + '%';
  $('cWpn').classList.toggle('reloading', h.reloading);
  $('cAmmo').classList.toggle('reloading', h.reloading);
  const fb = document.querySelector('#touch .fire');
  if (fb) { fb.textContent = h.reloading ? 'Charge' : empty ? 'Empty' : 'Fire'; fb.classList.toggle('reloading', h.reloading || empty); fb.style.setProperty('--rp', h.reloading ? h.reloadPct : 0); }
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
  const carOn = !!game.combat?.car && game.isWorld && !game.inMini;
  $('cCar').hidden = !carOn;
  if (carOn) { $('cCar').querySelector('small').textContent = keyLabel('car'); $('cCar').querySelector('b').textContent = game.driving ? 'Out' : 'Car'; $('cCar').classList.toggle('glow', !!game.driving); }
  const sp = skillPoints();
  $('cTree').querySelector('small').textContent = keyLabel('tree');
  $('cTree').querySelector('b').textContent = sp > 0 ? sp : 'Tree';
  $('cTree').classList.toggle('glow', sp > 0);
  $('cTree').classList.toggle('has', sp > 0);
  $('buffs').innerHTML = h.buffs.map((b) => `<div style="--c:${b.color}">${esc(b.name)} ${Math.ceil(b.t)}s</div>`).join('');
  const k = h.owned.join() + h.weapon;
  if (k !== ownedKey) { const spin = ownedKey !== ''; ownedKey = k; renderWheel(h, spin); }
  $('shopBtn').hidden = game.lv?.region !== 'Shape Mart' || !$('shop').hidden;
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
  for (const id of ['cbar', 'wheel', 'quests', 'shopBtn', 'minimap', 'bossbar', 'where', 'timebar']) $(id).hidden = true;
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
function onMoney({ amount, heal, loot, at }) {
  if (heal) floater(`+${heal} HP`, at, 'heal');
  else if (loot) floater('+1 shard', at, 'shard');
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
$('cCar').addEventListener('click', () => game.toggleCar());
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
  const info = SHAPE_INFO[shape], sk = SKILLS[shape], n = ACTIVE_SHAPES.indexOf(shape) + 1;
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
    ${world ? '' : '<span class="dim">Skills work in Shapetown. In the arenas only the Cube can shove crates.</span>'}`;
}
function skillLevelTip(shape) {
  const lv = game.combat.skillLv[shape];
  return SKILL_LEVELS[shape].map((t, i) => `<span class="${i + 1 === lv ? 'sk' : 'dim'}">Lv ${i + 1}${i + 1 === lv ? ' (now)' : ''}: ${t}</span>`).join('') +
    `<span class="dim">${game.third ? '' : 'Right click also uses the skill. '}Level up in the skill tree ${kbd(keyLabel('tree'))}.</span>`;
}
function weaponTip(w) {
  const W = WEAPONS[w];
  if (W.melee) return `<b>${W.name}</b><span>${W.dmg} damage up close · never runs out of energy.</span>`;
  return `<b>${W.name}</b><span>${W.pellets ? W.pellets + ' × ' : ''}${W.dmg} damage · ${W.mag} energy per charge · ${(1 / W.rate).toFixed(1)} blasts/s${W.auto ? ' · automatic' : ''}${W.pierce ? ' · pierces' : ''}</span>
    <span class="dim">Energy charges back up by itself · ${kbd(keyLabel('prevWeapon'))} ${kbd(keyLabel('nextWeapon'))} or click one to switch</span>`;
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
  if (el.closest('#minimap')) return `<b>Map ${kbd(keyLabel('map'))}</b><span>Click to see all of Shapetown.</span>`;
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

// ---------- settings: controls (no difficulty setting: every area and map has its own) ----------
const diffTag = (d) => `<span class="wtag diff ${d}" title="${DIFFICULTY[d].desc}">${{ easy: '●', normal: '●●', hard: '●●●' }[d]} ${DIFFICULTY[d].label}</span>`;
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
    ? (phone ? 'Behind your shape. Drag on the open screen to turn, pinch to zoom.' : `Behind your shape. Hold the right mouse button and drag to turn, or press ${keyLabel('mouse')} to lock the mouse to the camera (${keyLabel('mouse')} or Esc frees it to click on quests and buttons). ${keyLabel('view')} switches view; ${keyLabel('zoomIn')} / ${keyLabel('zoomOut')} or the mouse wheel zoom.`)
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
// aiming reticle (third person with a mouse): shows where your power will fly, red when it locks onto an enemy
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
  renderBinds(); renderGfx(); renderView();
  $('settings').hidden = false;
  renderOnline();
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
  $('keysHint').innerHTML = `<b>Move</b> ${['up', 'left', 'down', 'right'].map(keyLabel).join('')} · ${k('jump')} · <b>Morph</b> 1–4 · ${k('run')} · ${k('crouch')} · ${k('skill')} · ${k('fire')} / click · ${k('shop')} · <a href="#" id="keysMore">change controls</a>`;
  $('keysMore').onclick = (e) => { e.preventDefault(); openSettings(); };
}

// ---------- shop ----------
// three shops share one window: the Shape Mart (with its Outfits aisle), the Car Show and the Property office
const SHOP_NAMES = { mart: 'Shape Mart', cars: 'Car Show 🚗', homes: 'Property office 🏡' };
let shopKind = 'mart';
function openShop(kind) {
  if (!state.inWorld || !game.combat || blockDlg()) return;
  if (typeof kind !== 'string') { // (the B key or the Shop button) the shop you are at
    const a = game.isWorld && game.findAction?.();
    kind = a?.kind === 'dealer' ? a.shop.kind : 'mart';
  }
  if (kind === 'mart' && game.lv?.region !== 'Shape Mart') { toast('Shops: the Shape Mart, and a Car Show and a Property office in every town', 'info', 2200); return; }
  if (kind !== shopKind) { shopKind = kind; tryOn = null; shopTab = 'weapons'; }
  closeInv(); closeMap();
  game.paused = true;
  for (const k in game.input) game.input[k] = false;
  $('shop').querySelector('h2').textContent = SHOP_NAMES[kind];
  renderShop();
  $('shop').hidden = false;
}
game.ui.onDealer = (kind) => openShop(kind);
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
  const cb = game.combat, eq = { ...cb.equip }, wear = { ...cb.wear };
  let car = null;
  if (extra && ITEMS[extra]) eq[ITEMS[extra].slot] = extra;
  if (extra && OUTFITS[extra]) wear[OUTFITS[extra].slot] = extra;
  if (shopKind === 'cars') car = (extra && CARS[extra] ? extra : cb.car) || Object.keys(CARS)[0];
  dressing.dress(profile, game.shape, eq, wear, car);
  dressing.show(host);
}
const MART_TABS = () => ({ ...SHOP_TABS, outfits: { label: 'Outfits', ids: Object.keys(OUTFITS) }, sell: { label: 'Sell 💰', ids: [] } });
// the Sell tab: what you can sell, with what the Mart pays
function sellRows() {
  const cb = game.combat, rows = [];
  const row = (id, name, icon, color, have, pay, extra = '') => `<div class="item sell"><span class="ic" style="--c:${color}">${icon}</span><b>${name}${have > 1 ? ` <em class="slottag">×${have}</em>` : ''}</b><span>Sells for $${pay}${extra}</span><span class="sellbtns">${have > 1 ? `<button class="btn small alt" data-sellall="${id}">All $${pay * have}</button>` : ''}<button class="btn small" data-sell="${id}">Sell</button></span></div>`;
  for (const [id, n] of Object.entries(cb.bag)) { const it = ITEMS[id]; if (n > 0 && it && sellPrice(id) > 0) rows.push(row(id, it.name, ITEM_ICONS[it.icon] || '', it.color, n, sellPrice(id))); }
  for (const id of cb.gear) { const it = ITEMS[id]; if (sellPrice(id) > 0) rows.push(row(id, it.name, ITEM_ICONS[it.icon] || '', it.color, 1, sellPrice(id), cb.equip[it.slot] === id ? ' · you are wearing it' : '')); }
  for (const id of cb.outfits) { const o = OUTFITS[id]; rows.push(row(id, o.name, `<i class="emo">${o.icon}</i>`, o.color, 1, sellPrice(id, OUTFITS), cb.wear[o.slot] === id ? ' · you are wearing it' : '')); }
  return `<p class="dnote shopnote">Enemies drop <b>shape shards</b> 💎 instead of money. Chop trees and smash rocks for logs and stones. Sell them here, with anything you no longer need (for half its price).</p>` + (rows.join('') || '<p class="dnote shopnote">Nothing to sell yet. Defeat enemies for shards, or chop trees and smash rocks.</p>');
}
// a small tag saying where an item is worn
const slotTag = (it) => (it?.kind === 'gear' ? ` <em class="slottag s-${it.slot}">${SLOTS[it.slot]}</em>` : '');
const iconOf = (id) => (WEAPONS[id] ? WEAPON_ICONS[id] : ITEM_ICONS[ITEMS[id]?.icon] || '');
const colorOf = (id) => (WEAPONS[id] ? '#3c4a5c' : ITEMS[id]?.color || '#888');
function shopRow(id) { // a row in the Outfits aisle, the Car Show or the Property office
  const cb = game.combat, o = OUTFITS[id], c = CARS[id], h = HOMES[id];
  let label, owned = false, disabled = false, price, name, desc, ic, tag = '';
  if (o) {
    name = o.name; desc = o.desc; ic = o.icon; price = o.price; tag = ` <em class="slottag">${WEAR_SLOTS[o.slot]}</em>`;
    owned = cb.outfits.has(id); label = owned ? (cb.wear[o.slot] === id ? 'Take off' : 'Wear') : `Buy $${price}`;
  } else if (c) {
    name = c.name; ic = c.icon; price = c.price; desc = `${c.desc} · ${Math.round(c.speed * 100 - 100)}% faster than walking`;
    owned = cb.cars.has(id); label = owned ? (cb.car === id ? 'Your car' : 'Drive this one') : `Buy $${price}`; disabled = owned && cb.car === id;
  } else {
    const mine = cb.home && HOMES[cb.home.id];
    name = h.name; ic = h.icon; price = cb.homePrice(id); desc = h.desc;
    owned = mine === h; disabled = !!mine && mine.tier >= h.tier;
    label = owned ? 'Your home' : disabled ? 'Smaller' : mine ? `Move up $${price}` : `Buy $${price}`;
    if (mine && !disabled) desc += ` · your ${mine.name} is traded in for $${Math.floor(mine.price / 2)}`;
  }
  return `<div class="item ${owned ? 'owned' : ''} ${tryOn === id ? 'trying' : ''}" ${o || c ? `data-try="${id}"` : ''}><span class="ic emo" style="--c:${o?.color || c?.color || '#2a9d8f'}">${ic}</span><b>${name}${tag}</b><span>${desc}</span>
    <button class="btn small ${owned || cb.money >= price ? '' : 'alt'}" data-buy="${id}" ${disabled ? 'disabled' : ''}>${label}</button></div>`;
}
function renderShop() {
  const cb = game.combat;
  $('shopMoney').textContent = '$' + cb.money;
  if (shopKind !== 'mart') {
    $('shopTabs').hidden = true;
    const ids = Object.keys(shopKind === 'cars' ? CARS : HOMES), home = cb.home && HOMES[cb.home.id];
    const note = shopKind === 'cars' ? `<p class="dnote shopnote">Get in and out with <b>${keyLabel('car')}</b> or the 🚗 button. Cars drive in the open world, but not in the water.</p>`
      : `<p class="dnote shopnote">${home ? `You own a <b>${home.name}</b>. Walk to the door with your flag and press E to go home.` : 'Buy a home and you get your own house in this town, with your name and your flag on it.'}</p>`;
    $('shopList').innerHTML = (shopKind === 'cars' ? `<div class="dress shopdress"><div class="dview"></div><p class="dnote" id="tryNote"></p></div>` : '') + note + ids.map(shopRow).join('');
    if (shopKind === 'cars') { dressUp($('shopList').querySelector('.dview'), tryOn); renderTryNote(); } else dressing.hide();
    return;
  }
  $('shopTabs').hidden = false;
  if (shopTab === 'sell') {
    $('shopTabs').innerHTML = Object.entries(MART_TABS()).map(([k, t]) => `<button data-st="${k}" class="${k === shopTab ? 'on' : ''}">${t.label}</button>`).join('');
    $('shopList').innerHTML = sellRows(); dressing.hide();
    return;
  }
  if (shopTab === 'outfits') {
    $('shopTabs').innerHTML = Object.entries(MART_TABS()).map(([k, t]) => `<button data-st="${k}" class="${k === shopTab ? 'on' : ''}">${t.label}</button>`).join('');
    $('shopList').innerHTML = `<div class="dress shopdress"><div class="dview"></div><p class="dnote" id="tryNote"></p></div>` + Object.keys(OUTFITS).map(shopRow).join('');
    dressUp($('shopList').querySelector('.dview'), tryOn); renderTryNote();
    return;
  }
  $('shopTabs').innerHTML = Object.entries(MART_TABS()).map(([k, t]) => `<button data-st="${k}" class="${k === shopTab ? 'on' : ''}">${t.label}</button>`).join('');
  const gearTab = SHOP_TABS[shopTab].ids.some((id) => ITEMS[id]?.kind === 'gear');
  if (!gearTab) tryOn = null;
  $('shopList').innerHTML = (gearTab ? `<div class="dress shopdress"><div class="dview"></div><p class="dnote" id="tryNote"></p></div>` : '') + SHOP_TABS[shopTab].ids.map((id) => {
    const W = WEAPONS[id], it = ITEMS[id], price = cb.priceOf(id);
    const name = W ? W.name : it.name;
    let desc = W ? `${W.pellets ? W.pellets + '×' : ''}${W.dmg} damage · ${W.mag} energy${W.auto ? ' · automatic' : ''}${W.pierce ? ' · pierces' : ''}${id === 'sniper' ? ' · aim to look far' : ''}` : fillKeys(it.desc);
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
  const it = tryOn && ITEMS[tryOn], o = tryOn && OUTFITS[tryOn], c = tryOn && CARS[tryOn], cb = game.combat;
  n.innerHTML = it ? `Trying on <b>${it.name}</b> (${SLOTS[it.slot]})${cb.gear.has(tryOn) ? '' : ' · buy it to keep it'}`
    : o ? `Trying on <b>${o.name}</b> (${WEAR_SLOTS[o.slot]})${cb.outfits.has(tryOn) ? '' : ' · buy it to keep it'}`
    : c ? `Sitting in the <b>${c.name}</b>${cb.cars.has(tryOn) ? '' : ' · buy it to drive it'}`
    : shopKind === 'cars' ? 'Tap a car to sit in it' : 'Tap an item to try it on';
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
  const id = b.dataset.buy, cb = game.combat;
  if (OUTFITS[id] || CARS[id] || HOMES[id]) {
    const err = OUTFITS[id] ? cb.buyOutfit(id) : CARS[id] ? cb.buyCar(id) : cb.buyHome(id, cb.home?.key || game.homeDoorKey());
    if (OUTFITS[id] || CARS[id]) tryOn = id;
    if (err === 'Not enough money' || err?.startsWith('Your home') || err?.startsWith('This is') || err?.startsWith('Unknown')) { toast(err, 'bad'); sfx.dry(); }
    else if (!err) {
      bumpMoney(); checkRewards();
      if (HOMES[id]) { game.markHome(); toast(`${HOMES[id].icon} It's yours! Your ${HOMES[id].name} has your flag on it. Go home any time`, 'good', 3200); }
      else if (CARS[id]) toast(`🚗 Your ${CARS[id].name}! Press ${keyLabel('car')} or tap 🚗 to drive`, 'good', 3000);
      else toast('Bought! You are wearing it', 'good');
    }
    saveNow(); renderShop();
    return;
  }
  const err = cb.buy(id);
  if (!err && ITEMS[id]?.kind === 'gear') tryOn = id;
  if (err && err !== 'Equipped') { toast(err, 'bad'); sfx.dry(); } else if (!err) { toast('Bought!', 'good'); bumpMoney(); checkRewards(); }
  renderShop();
});
$('shopList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sell],[data-sellall]');
  if (!b) return;
  const id = b.dataset.sell || b.dataset.sellall, before = game.combat.money;
  const err = game.combat.sell(id, !!b.dataset.sellall);
  if (err) { toast(err, 'bad'); sfx.dry(); } else { toast(`Sold! +$${game.combat.money - before}`, 'good'); bumpMoney(); checkRewards(); saveNow(); }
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
  if (!state.inWorld || !game.combat || blockDlg()) return;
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
  it.regen && `+${it.regen} HP/s`, it.money && `+${Math.round(it.money * 100)}% loot`].filter(Boolean).join(' · ');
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
    }).join('') : '<p class="empty">No equipment yet. Buy some at the Shape Mart (Equipment tab), or craft some at the DIY Workshop.</p>';
  } else if (invTab === 'items') {
    const ids = Object.keys(cb.bag).filter((id) => cb.bag[id] > 0 && ITEMS[id]);
    html = ids.length ? ids.map((id) => {
      const it = ITEMS[id];
      return `<div class="item"><span class="ic" style="--c:${it.color}">${ITEM_ICONS[it.icon]}</span><b>${it.name} <span class="count">×${cb.bag[id]}</span></b><span>${fillKeys(it.desc)}</span>
        ${it.kind === 'mat' ? '' : `<button class="btn small" data-use="${id}">${id === 'bomb' ? 'Throw' : id === 'tome' ? 'Read' : 'Use'}</button>`}</div>`;
    }).join('') : '<p class="empty">Your bag is empty. Potions and bombs are sold at the Shape Mart.</p>';
    const ws = WEAPON_ORDER.filter((w) => cb.owned.has(w));
    html += `<h3>Powers</h3>` + ws.map((w) => `<div class="item ${cb.weapon === w ? 'owned' : ''}"><span class="ic" style="--c:#3c4a5c">${WEAPON_ICONS[w]}</span><b>${WEAPONS[w].name}</b><span>${cb.ammo[w] ? `${cb.ammo[w][0]} / ${cb.ammo[w][1]} energy` : 'No energy needed'}</span><button class="btn small ${cb.weapon === w ? 'alt' : ''}" data-wp="${w}">${cb.weapon === w ? 'In hand' : 'Hold'}</button></div>`).join('');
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
      <p class="sub">Every character has its own tree. To change character, tap your character slot (⇄) or press 1–4.</p>`;
  } else if (invTab === 'pets') {
    // pets you have earned follow you; the rest say how to earn them
    const owned = new Set(cb.stats.pets || []);
    html = `<p class="sub">Pets follow you everywhere and fetch gems near you. You can't buy them: earn them! (${owned.size}/${PETS.length})</p>
      <div class="pets">${PETS.map((pt) => {
      const have = owned.has(pt.id), on = cb.stats.pet === pt.id;
      return `<div class="item pet ${have ? 'owned' : 'locked'}"><span class="ic">${iconSVG(pt.shape, have ? pt.color : '#8a90a0')}</span><b>${have ? pt.name : '???'}${on ? ' · following you' : ''}</b><span>${have ? earned(pt) : '🔒 ' + pt.how}</span>
        ${have ? `<button class="btn small ${on ? 'alt' : ''}" data-pet="${on ? '' : pt.id}">${on ? 'Send home' : 'Take along'}</button>` : ''}</div>`;
    }).join('')}</div>`;
  } else {
    const m = cb.mod, sv = worldSave() || {};
    const st = [['Max health', cb.maxHp], ['Damage taken', `-${Math.round(m.def * 100)}%`], ['Damage dealt', `+${Math.round(m.dmg * 100)}%`], ['Speed', `+${Math.round(m.speed * 100)}%`],
      ['Jump', `+${Math.round(m.jump * 100)}%`], ['Skill cooldowns', `-${Math.round(m.cd * 100)}%`], ['Healing', `+${m.regen} HP/s`], ['Loot from enemies', `+${Math.round(m.money * 100)}%`],
      ['Explorer level', levelOf(xpOf(sv))], ['Enemies defeated', cb.kills], ['Titans beaten', cb.stats.titan || 0], ['Gems', `${(sv.gems || []).length}/${WORLD_GEMS}`],
      ['Difficulty here', DIFFICULTY[getDifficulty()].label]];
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
  else if (b.dataset.pet !== undefined) { cb.stats.pet = b.dataset.pet || null; game.setPet(cb.stats.pet); if (cb.stats.pet) toast(`${PET[cb.stats.pet].name} is following you!`, 'good'); saveSoon(); }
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

// ---------- pins: a pinned quest (yellow) and a pin you drop on the big map (red), each with an arrow that points the way ----------
const at2 = (r, c) => ({ x: c * 2, z: r * 2 });
function npcPos(id) { const n = game.npc(id); if (!n) return null; const o = n.obj?.position; return o ? { x: o.x, z: o.z } : at2(n.r, n.c); }
function regionPos(name) { const g = game.stage?.def.regions?.find((x) => x.name === name); return g ? at2((g.r0 + g.r1) / 2, (g.c0 + g.c1) / 2) : null; }
function nearestOf(list) { const p = game.p; let best = null, bd = Infinity; for (const t of list) { if (!t) continue; const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; } } return best; }
// where a quest wants you to go next (null when there is no one place)
function questTarget(id) {
  const st = game.stage, lv = game.lv, cb = game.combat;
  if (!st || !lv || !game.isWorld) return null;
  const e = ERRANDS.find((x) => x.id === id);
  if (e) {
    const s = errandState(e.id).s;
    if (s >= 3) return null;
    if (e.kind === 'parcel') return npcPos(s === 1 ? e.to : e.from);
    if (e.kind === 'gather') return npcPos(e.from);
    if (e.kind === 'clear') return s === 1 ? regionPos(e.region) : npcPos(e.npc);
    if (e.kind === 'team') return s === 1 ? regionPos('Misty Mountains') : npcPos(e.npc);
    if (e.kind === 'escort' && s === 1 && e.home) return at2(e.home[0], e.home[1]);
    return npcPos(e.npc);
  }
  const unvisited = (names) => nearestOf(names.filter((n) => !lv.visited.has(n)).map(regionPos));
  switch (id) {
    case 'hello': return nearestOf(st.npcs.filter((n) => !lv.talked.has(n.r + ',' + n.c)).map((n) => npcPos(n.id)));
    case 'visit': case 'grand': return unvisited((st.def.regions || []).filter((g) => g.kind === 'town').map((g) => g.name));
    case 'woods': return unvisited(['Whisper Woods', 'Misty Mountains', 'Ember Fields']);
    case 'gear': case 'sweep': return npcPos('penny');
    case 'race': case 'racewin': case 'cups3': return npcPos('zoom');
    case 'paint': return npcPos('dabble');
    case 'craft': return npcPos('tinker');
    case 'summit': return npcPos('peak');
    case 'buddy': return npcPos('twinkle');
    case 'titan': return regionPos("Titan's Ring");
    case 'cracks': return regionPos('Whisper Woods');
    case 'bridge': return regionPos('Misty Mountains');
    case 'gems': return nearestOf(st.gems.filter((g) => !lv.gems.has(g.r + ',' + g.c)).map((g) => at2(g.r, g.c)));
    case 'treasure': return cb && nearestOf(st.chests.filter((c) => !cb.chests.has(c.r + ',' + c.c)).map((c) => at2(c.r, c.c)));
    case 'pest': case 'bounce': case 'crusher': return cb && (nearestOf(cb.enemies.filter((x) => x.alive && !x.def.boss).map((x) => ({ x: x.x, z: x.z }))) || regionPos('Whisper Woods'));
    case 'turret': return cb && nearestOf(cb.enemies.filter((x) => x.alive && x.type === 'spiker').map((x) => ({ x: x.x, z: x.z })));
    case 'brute': return cb && nearestOf(cb.enemies.filter((x) => x.alive && x.type === 'brute').map((x) => ({ x: x.x, z: x.z })));
  }
  return null;
}
function updateGuides() {
  const list = [];
  if (state.inWorld && !game.inMini && game.isWorld) {
    if (mapPin) list.push({ ...at2(mapPin.r, mapPin.c), color: '#ff5a5f', label: 'Pin', kind: 'pin' });
    const q = pinnedQuest && !questsDone.has(pinnedQuest) && QUESTS.find((x) => x.id === pinnedQuest), t = q && questTarget(q.id);
    if (t) list.push({ ...t, color: '#ffd23f', label: q.title, kind: 'quest' });
    if (mapPin && Math.hypot(game.p.x - mapPin.c * 2, game.p.z - mapPin.r * 2) < 3) { mapPin = null; store.set('shape.mapPin', null); toast('You reached your pin', 'good', 1500); list.shift(); }
  }
  game.setGuides(list);
  $('guide').hidden = !list.length;
  const was = $('guide').childElementCount;
  $('guide').innerHTML = list.map((g) => `<span style="--c:${g.color}">${g.kind === 'pin' ? '📍' : '📌'} ${esc(g.label)} · ${Math.round(Math.hypot(g.x - game.p.x, g.z - game.p.z))} m</span>`).join('');
  if (was !== list.length) stackLeft();
}
setInterval(updateGuides, 400);
// click the big map to drop a pin there (click it again to take it away)
$('bigmapCv').addEventListener('click', (e) => {
  const st = game.stage, cv = $('bigmapCv');
  if (!st || !game.isWorld) return;
  const b = cv.getBoundingClientRect(), mx = (e.clientX - b.left) * (cv.width / b.width), my = (e.clientY - b.top) * (cv.height / b.height);
  const s = Math.min((cv.width - 60) / st.W, (cv.height - 60) / st.H), ox = (cv.width - st.W * s) / 2, oy = (cv.height - st.H * s) / 2;
  const c = Math.floor((mx - ox) / s), r = Math.floor((my - oy) / s);
  if (r < 0 || c < 0 || r >= st.H || c >= st.W) return;
  if (mapPin && Math.hypot(mapPin.r - r, mapPin.c - c) < 4) { mapPin = null; toast('Pin removed', 'info', 1400); }
  else { mapPin = { r, c }; toast('Pin dropped: follow the red arrow', 'info', 1600); }
  sfx.click?.(); store.set('shape.mapPin', mapPin); updateGuides(); drawBigMap();
});
// ---------- maps ----------
let mapPaused = false;
function openMap() {
  if (!state.inWorld || !game.combat || blockDlg()) return;
  closeShop(); closeInv();
  if (!game.paused) { game.paused = true; mapPaused = true; for (const k in game.input) game.input[k] = false; }
  $('bigmap').hidden = false;
  drawBigMap();
}
function drawBigMap() {
  $('mapTitle').textContent = game.inMini?.name || WORLD.name;
  const here = whereAmI(game);
  $('mapWhere').innerHTML = (here ? `📍 You are here: <b>${here}</b>` : '') + (game.isWorld ? ' · <small>Click the map to drop a pin</small>' : '');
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
  if (what === 'worlds') { if ($('worlds').hidden) openWorlds(); else closeWorlds(); }
  if (what === 'pets') { if ($('inv').hidden || invTab !== 'pets') { if (!$('inv').hidden) { invTab = 'pets'; renderInv(); } else openInv('pets'); } else closeInv(); }
}
// the inventory and map keys also close their own windows while the game is paused
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || waiting) return;
  if (is('inventory', e.code) && !$('inv').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeInv(); }
  if (is('tree', e.code) && !$('inv').hidden) { e.preventDefault(); e.stopImmediatePropagation(); if (invTab === 'skills') closeInv(); else { invTab = 'skills'; renderInv(); } }
  else if (is('map', e.code) && !$('bigmap').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeMap(); }
  else if (is('worlds', e.code) && !$('worlds').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeWorlds(); }
}, true);
(function mapLoop() {
  if (state.inWorld && !$('minimap').hidden && state.screen === 'game') drawMap($('minimap'), game, { range: 30 });
  if (state.inWorld && !$('bigmap').hidden) drawBigMap(); // keeps your marker pulsing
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
// ---------- the outskirts: Shape Race, the Mart Sweep, the DIY Workshop ----------
const mini = new MiniGames(game, {
  onCount,
  onMini: (m) => {
    const el = $('mini'); el.hidden = !m;
    if (m) { el.textContent = m.text; el.className = m.kind; }
    document.body.classList.toggle('inmini', !!m && !game.combat); // Shape Peak keeps your weapons
    $('hStage').textContent = (m && game.inMini?.name) || WORLD.name;
    if (m && !game.combat) { $('talkBtn').hidden = true; closeInv(); closeMap(); } // races and the sweep: no bag or map
    $('worldsBtn').hidden = !state.inWorld || !!game.inMini;
  },
  onAct: (a) => net.send('act', a),
  onTrialEnd: (r) => onTrialEnd(r),
  onRaceEnd: (res, course) => {
    const cb = game.combat;
    if (!res) { toast('Race abandoned', 'bad', 1600); return; }
    const pay = [0, 300, 150, 80, 30][res.place] || 30;
    cb.stats.races = (cb.stats.races || 0) + 1;
    if (res.place === 1) cb.stats.wins = (cb.stats.wins || 0) + 1;
    // every course keeps its own best time and cup
    const cs = (cb.stats.courses ||= {}), me = (cs[course.id] ||= {});
    const best = me.best, time = +res.time.toFixed(2);
    if (!best || time < best) me.best = time;
    if (!cb.stats.raceBest || time < cb.stats.raceBest) cb.stats.raceBest = time;
    if (res.place === 1) me.won = (me.won || 0) + 1;
    cb.money += pay; bumpMoney();
    if (res.place === 1) game.celebrate(100);
    banner(res.place === 1 ? `Gold cup: ${course.name}!` : `${ordinal(res.place)} place · ${course.name}`, `${time.toFixed(2)}s · +$${pay}${!best || time < best ? ' · New best!' : ''}`, 'quest');
    saveSoon(); checkRewards();
  },
  onClimbEnd: ({ summit, time, high }) => {
    const cb = game.combat, mmss = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
    cb.stats.peakHigh = Math.max(cb.stats.peakHigh || 0, high);
    if (!summit) { toast(`Back in Shapetown. You climbed ${high}% of Shape Peak`, 'info', 2600); saveSoon(); checkRewards(); return; }
    const first = !cb.stats.summits, best = cb.stats.peakBest;
    cb.stats.summits = (cb.stats.summits || 0) + 1;
    if (!best || time < best) cb.stats.peakBest = Math.round(time);
    const pay = first ? 1000 : 300;
    cb.money += pay; bumpMoney();
    banner(first ? 'You conquered Shape Peak!' : 'Top of Shape Peak again!', `${mmss} · +$${pay}${best && time < best ? ' · New best!' : ''}`, 'quest');
    saveSoon(); checkRewards();
  },
  onSweepEnd: ({ got, total, left }) => {
    const cb = game.combat, all = got === total, pay = all ? 250 + Math.round(left) * 5 : got * 20;
    if (all) cb.stats.sweeps = (cb.stats.sweeps || 0) + 1;
    cb.money += pay; bumpMoney();
    if (all) game.celebrate(100);
    banner(all ? 'Sweep complete!' : "Time's up!", `${got}/${total} products · +$${pay}`, 'quest');
    saveSoon(); checkRewards();
  },
});
game.onTick = (dt) => mini.update(dt);
game.ui.onMiniFinish = (def) => { if (mini.trial) mini.winTrial(def.mini === 'team' ? 'Mission complete!' : 'You made it!'); };
game.ui.onTeamOpen = () => banner('Teamwork!', 'The golden gate is open. Everyone to the portal!', 'quest');
game.ui.onMateDone = (name) => toast(`${name} reached the portal!`, 'good', 2000);

// ---------- Worlds: a board of every world to visit, with who's playing where ----------
const placeOf = (def) => (def === CLIMB ? 'peak' : def === MARKET_INSIDE ? 'sweep' : def.id ? (def.mini === 'race' ? 'race-' + def.id : def.id) : def.name);
const WORLDS = [
  ...MISSIONS.filter((m) => m.need.every((s) => s === 'any' || ACTIVE_SHAPES.includes(s))).map((m) => ({ id: m.world.id, kind: 'team', diff: m.need.length > 3 ? 'hard' : 'normal', name: m.name, desc: m.desc, def: m.world, need: m.need, reward: m.reward, go: () => mini.startTrial(m.world) })),
  { id: 'lava', kind: 'solo', diff: 'normal', name: 'Lava Leap', desc: 'An obstacle course of floating platforms over lava. Flags save your place.', def: LAVA_LEAP, tag: 'Obby', go: () => mini.startTrial(LAVA_LEAP) },
  { id: 'sky', kind: 'solo', diff: 'easy', name: 'Sky Treasure', desc: `Jump between floating islands and grab every gem in ${SKY_TREASURE.time} seconds.`, def: SKY_TREASURE, tag: 'Gem hunt', go: () => mini.startTrial(SKY_TREASURE) },
  { id: 'rush', kind: 'solo', diff: 'hard', name: 'Shape Rush', desc: 'A walled arena full of shape enemies that stay down. Defeat them all.', def: BLOB_RUSH, tag: 'Battle', go: () => mini.startTrial(BLOB_RUSH) },
  { id: 'peak', kind: 'solo', diff: 'hard', name: 'Shape Peak', desc: 'Climb the spiral mountain path to the golden star.', def: CLIMB, tag: 'Climb', go: () => mini.startClimb() },
  { id: 'frost', kind: 'solo', diff: 'normal', name: 'Frosty Falls', desc: 'An icy obstacle course over a freezing lake, with hops, beams and rolling boulders.', def: FROST_FALLS, tag: 'Obby', go: () => mini.startTrial(FROST_FALLS) },
  { id: 'cloud', kind: 'solo', diff: 'hard', name: 'Cloud Hop', desc: 'The hardest course: single blocks and thin beams high up in the clouds.', def: CLOUD_HOP, tag: 'Obby', go: () => mini.startTrial(CLOUD_HOP) },
  { id: 'maze', kind: 'solo', diff: 'easy', name: 'Hedge Maze', desc: `Find the gems hidden in the maze's dead ends and gardens in ${HEDGE_MAZE.time / 60} minutes.`, def: HEDGE_MAZE, tag: 'Gem hunt', go: () => mini.startTrial(HEDGE_MAZE) },
  { id: 'fort', kind: 'solo', diff: 'hard', name: 'Snow Fort', desc: 'A snowy arena with fort walls to hide behind, and more enemies than Shape Rush. Defeat them all.', def: SNOW_FORT, tag: 'Battle', go: () => mini.startTrial(SNOW_FORT) },
  { id: 'island', kind: 'solo', diff: 'easy', name: 'Palm Island', desc: 'A little island village in a turquoise lagoon: palm trees, a hut on stilts, a campfire and a raft. Meet the islanders and find the shells. (Or sail there from the dock in Circle Town.)', def: PALM_ISLAND, tag: 'Island town', go: () => openIsland() },
  { id: 'squareland', kind: 'solo', diff: 'easy', name: 'Square Town', desc: 'Cosy Square Town on open farmland: cube cottages with pointy roofs, a fountain with a spinning golden cube, a windmill, fields and hills. Meet the villagers and find the gems by the crates.', def: SQUARE_LAND, tag: 'Cosy town · land', go: () => openIsland(false, SQUARE_LAND) },
  { id: 'circleisle', kind: 'solo', diff: 'easy', name: 'Circle Isle', desc: 'Circle Town on a round island: dome houses in a ring round a round pond, ball trees, a lighthouse and a raft. Find the three gems round the village.', def: CIRCLE_ISLE, tag: 'Cosy town · island', go: () => openIsland(false, CIRCLE_ISLE) },
  { id: 'trianglepeak', kind: 'solo', diff: 'easy', name: 'Triangle Heights', desc: 'Triangle Town on a mountain top above the clouds: A-frame houses, tents, pine trees, an old pyramid and a cable car. Find the three gems.', def: TRIANGLE_PEAK, tag: 'Cosy town · mountain', go: () => openIsland(false, TRIANGLE_PEAK) },
  { id: 'starsky', kind: 'solo', diff: 'easy', name: 'Star Sky Town', desc: 'Star Town on a star-shaped island floating in the night sky: towers with glowing stars, moon trees, a huge moon and a balloon. Find the three gems on the star points.', def: STAR_SKY, tag: 'Cosy town · sky', go: () => openIsland(false, STAR_SKY) },
  { id: 'sweep', kind: 'solo', diff: 'easy', name: 'Mart Sweep', desc: 'Grab everything on the shopping list in 45 seconds.', def: MARKET_INSIDE, tag: 'Shop dash', go: () => mini.startSweep() },
  ...LIVE_COURSES().map((c, i) => ({ id: 'race-' + c.id, kind: 'race', diff: ['easy', 'easy', 'normal', 'normal', 'hard', 'hard'][i] || 'normal', name: c.name, desc: c.desc + '. Two laps against three racers.', def: c.world, tag: 'Race', go: () => mini.startRace(c) })),
];
for (const w of WORLDS) w.def.diff = w.diff; // the map keeps its difficulty wherever it is entered from
let worldsTab = 'all', placeCounts = {}, myPlace = 'world';
// Solo: the game is just for you. Multiplayer: anyone in the same game plays with you (team missions need it).
let playMode = 'multi', soloRun = false;
const thumbs = new Map();
function thumb(def) {
  if (thumbs.has(def)) return thumbs.get(def);
  const rows = def.map, H = rows.length, W = rows[0].length, cv = document.createElement('canvas'), k = Math.max(2, Math.floor(Math.min(240 / W, 150 / H)));
  cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'), top = Math.max(1, ...((def.levels || []).flat()));
  const GC = { c: SHAPE_INFO.cube.color, o: SHAPE_INFO.sphere.color, p: SHAPE_INFO.prism.color, s: SHAPE_INFO.star.color, h: SHAPE_INFO.hex.color, g: SHAPE_INFO.gem.color };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = rows[r][c];
    if (ch === ' ') continue;
    const lvl = def.levels?.[r]?.[c] || 0;
    g.fillStyle = '##TRLjkmrnxZ~'.includes(ch) && ch !== ' ' ? (ch === '~' ? '#5ab8f0' : '#3f6b4a') : GC[ch] || { W: '#ffc93c', A: '#ffffff', F: '#9b5de5', '*': '#4cc3ff', '^': '#ff5a5f', S: '#ffffff', D: '#e86a3a', B: '#e86a3a', C: '#ff8fa3', M: '#7a6a5a', N: '#7a6a5a', k: '#bcaee6' }[ch]
      || (def.lava ? `hsl(330,8%,${30 + (lvl / top) * 30}%)` : def.levels ? `hsl(${120 - (lvl / top) * 90},${40 - (lvl / top) * 30}%,${55 + (lvl / top) * 30}%)` : def.tint || '#8fd18f');
    g.fillRect(c * k, r * k, k, k);
  }
  const url = cv.toDataURL();
  thumbs.set(def, url);
  return url;
}
function renderWorlds() {
  const cb = game.combat, done = cb?.stats.worlds || {};
  for (const b of $('worldsTabs').children) b.classList.toggle('on', b.dataset.t === worldsTab);
  if (worldsTab === 'friends') return renderFriends();
  $('worldsList').classList.remove('friends');
  const n = (id) => placeCounts[id] || 0;
  const online = net.online, me = profile.shape;
  const solo = playMode === 'solo';
  for (const b of $('worldsMode').children) b.classList.toggle('on', b.dataset.m === playMode);
  $('worldsNet').innerHTML = solo ? '<b class="ok">● Solo</b> · just you, nobody else joins'
    : online ? `<b class="ok">● Online</b> · ${Object.values(placeCounts).reduce((a, b) => a + b, 0)} playing` : `<b class="off">● Offline</b> · ${net.allowed ? 'connecting… other players join when they can be reached' : 'turn on Online play in Settings'}`;
  const list = WORLDS.filter((w) => worldsTab === 'all' || w.kind === worldsTab).sort((a, b) => n(b.id) - n(a.id));
  $('worldsList').innerHTML = list.map((w) => {
    const fits = w.kind !== 'team' || w.need.includes(me) || w.need.includes('any'), soloBlock = solo && w.kind === 'team';
    const needTxt = w.kind === 'team' ? w.need.map((s) => SHAPE_EMOJI[s]).join(' + ') : '';
    const tags = [diffTag(w.diff), w.kind === 'team' ? `<span class="wtag team">👥 ${w.need.length} players: ${needTxt}</span>` : `<span class="wtag">${w.tag}</span>`,
      n(w.id) ? `<span class="wtag live">● ${n(w.id)} here now</span>` : '',
      ...everyone.filter((o) => o.place === w.id && isFriend(o.fid)).map((o) => `<span class="wtag friend">★ ${esc(o.name)}</span>`),
      done[w.id] ? `<span class="wtag done">✓ ${done[w.id]}×</span>` : '',
      w.kind === 'team' ? `<span class="wtag">$${w.reward}</span>` : ''].join('');
    return `<div class="wcard ${w.kind}"><img alt="" src="${thumb(w.def)}"><div class="wbody"><b>${w.name}</b><small>${w.desc}</small><div class="wtags">${tags}</div>
      <button class="btn small" data-go="${w.id}" ${fits && !soloBlock ? '' : 'disabled'}>${soloBlock ? 'Multiplayer only' : fits ? (solo ? 'Play solo' : 'Play') : `Not for a ${SHAPE_INFO[me].label}`}</button></div></div>`;
  }).join('');
}
function openWorlds() {
  if (!state.inWorld || game.inMini || blockDlg()) return;
  closeShop(); closeInv(); closeMap();
  if (!game.paused) { game.paused = true; worldsPaused = true; for (const k in game.input) game.input[k] = false; }
  $('worlds').hidden = false;
  renderWorlds();
  for (const el of [$('worldsList'), $('worlds').querySelector('.card')]) if (el) el.scrollTop = 0; // start at the top
  if (!net.online) connect().then(() => { if (!$('worlds').hidden) renderWorlds(); });
}
let worldsPaused = false;
function closeWorlds() {
  if ($('worlds').hidden) return;
  $('worlds').hidden = true;
  if (worldsPaused) { game.paused = false; worldsPaused = false; }
}
$('worldsBtn').addEventListener('click', openWorlds);
$('worldsClose').addEventListener('click', closeWorlds);
$('worldsTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { worldsTab = b.dataset.t; renderWorlds(); } });
$('worldsMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setPlayMode(b.dataset.m); renderWorlds(); } });
function setPlayMode(m) {
  playMode = m;
  if (m === 'multi' && !net.online) connect().then(() => { if (!$('worlds').hidden) renderWorlds(); });
}
// where you are, the time and the season, and what they do to your shape right now
game.ui.onEnv = ({ region, clock, on, diff }) => {
  if (!state.inWorld || game.inMini) { $('quests').style.top = ''; $('timebar').hidden = true; return; }
  $('where').hidden = false;
  $('whereName').innerHTML = `${esc(region)}<small class="${diff}" title="Difficulty here: ${DIFFICULTY[diff]?.desc || ''}">${DIFFICULTY[diff]?.label || ''}</small>`;
  $('whereTime').textContent = region === 'Star Town' ? '🌙 Always dark here' : '';
  $('whereTime').hidden = region !== 'Star Town';
  updateTimebar();
  const good = (t) => Object.values(t.mods).reduce((a, v) => a + v, 0) > 0;
  $('whereFx').innerHTML = on.map((t) => `<span class="${good(t) ? 'up' : 'down'}" title="${esc(t.text)}">${fxIcon(t)}<em> ${esc(t.text.split(':')[0])}</em></span>`).join('');
  $('where').title = on.length ? on.map((t) => t.text).join('\n') : 'Nothing special about this place and time for your shape';
  stackLeft();
};
// on phones the chip is small (name and ▲▼ marks): tap it to read the effects for a few seconds
let whereT = 0;
$('where').addEventListener('click', () => {
  const open = $('where').classList.toggle('open');
  clearTimeout(whereT);
  if (open) whereT = setTimeout(() => { $('where').classList.remove('open'); stackLeft(); }, 5000);
  stackLeft();
});
// what causes an effect, as a picture: the season, day or night, or the kind of land (green helps you, red hurts)
const FX_ICON = { winter: '❄️', summer: '🌻', spring: '🌸', autumn: '🍂', day: '☀️', night: '🌙', mountains: '⛰️', water: '💧', meadow: '🌾', fields: '🔥', woods: '🌲', startown: '⭐' };
function fxIcon(t) {
  const w = t.when || {};
  return FX_ICON[w.season] || FX_ICON[w.land] || (w.day ? FX_ICON.day : w.night ? FX_ICON.night : '✦');
}
// keep the chip clear of the time bar, and the quest list just below the chip, whatever the screen size
function stackLeft() {
  if ($('where').hidden) return;
  $('where').style.top = '';
  const tb = $('timebar').getBoundingClientRect(), wr0 = $('where').getBoundingClientRect();
  if (tb.height && tb.left < wr0.right && tb.right > wr0.left) $('where').style.top = Math.round(tb.bottom + 6) + 'px';
  const r = $('where').getBoundingClientRect();
  if (r.height) $('quests').style.top = Math.round(r.bottom + 6) + 'px';
}
// Palm Island: from the Worlds board, or by raft from the dock on Circle Town's lake
function openIsland(byRaft, def = PALM_ISLAND) {
  game.enterMini(def);
  mini.ui.onMini?.({ kind: 'house', text: def === PALM_ISLAND ? 'Palm Island · sail home from the raft on the beach (or Quit)' : `${def.name} · ${def.hint || 'Quit takes you home'} (or Quit)` });
  if (byRaft) toast(`⛵ You sail across the lagoon to ${def.name}`, 'good', 2200);
}
// the cosy towns, reached from each open-world town (hay wagon, raft, cable car, balloon)
const GATES = {
  squareland: [SQUARE_LAND, '🌾 You ride the hay wagon out to the farmland'],
  circleisle: [CIRCLE_ISLE, '⛵ You sail across the sea to Circle Isle'],
  trianglepeak: [TRIANGLE_PEAK, '🚡 The cable car carries you up the mountain'],
  starsky: [STAR_SKY, '🎈 Your balloon floats up into the night sky'],
};
game.ui.onGate = (id) => {
  const g = GATES[id];
  if (!g || mini.busy || game.inMini || blockDlg()) return;
  saveNow(); sfx.click?.();
  openIsland(false, g[0]);
  toast(g[1], 'good', 2400);
};
game.ui.onDock = () => {
  if (mini.busy || game.inMini || blockDlg()) return;
  saveNow(); sfx.click?.();
  openIsland(true);
};
// houses you can go into: a room with the shape who lives there. Walk out of the door to leave.
game.ui.onHouse = (door) => {
  if (mini.busy || game.inMini || blockDlg()) return;
  saveNow();
  const home = game.combat?.home, mine = home && home.key === door.r + ',' + door.c;
  const def = mine ? homeInterior(HOMES[home.id].tier, profile.name || 'My', profile.color, door.shape) : houseInterior(door.shape, door.r, door.c);
  game.enterMini(def);
  mini.ui.onMini?.({ kind: 'house', text: `${def.name} · walk out of the door to leave` });
  sfx.click?.();
};
game.ui.onHouseExit = () => {
  if (dlg) closeDialog();
  game.exitMini();
  mini.ui.onMini?.(null);
  toast('Back outside', 'info', 1200);
};
// the time and weather bar: clock, part of the day, season and weather (the open world shares one clock)
function updateTimebar() {
  const ck = game.sky?.clock, on = state.inWorld && !game.inMini && game.isWorld && state.screen === 'game' && ck?.weather;
  $('timebar').hidden = !on;
  if (!on) return;
  const star = game.lv?.region === 'Star Town', w = ck.weather, wIcon = ck.night && w.id === 'clear' ? w.night : w.icon;
  $('timebar').innerHTML = `<b>🕒 ${ck.clockText}</b><span>${star ? '🌙<em> Night (always)</em>' : `${ck.phaseIcon}<em> ${ck.phaseName}</em>`}</span><span>${ck.season.icon}<em> ${ck.season.name} ·</em> day ${ck.dayOfSeason}</span><span>${wIcon}<em> ${w.name}</em></span>`;
  $('timebar').title = 'A day lasts 10 minutes and the seasons change every 2 days. The weather changes a few times a day.';
}
setInterval(updateTimebar, 1000);
// portals: one in every town. Step in to switch it on; from any active portal you can travel to the others.
game.ui.onPortal = (shape, fresh) => {
  if (!state.inWorld || game.inMini || blockDlg()) return;
  const name = (s) => TOWNS[s].name, on = [...game.lv.portals], here = name(shape);
  convOpen(`${here} portal`, iconSVG(shape, SHAPE_INFO[shape].color));
  if (fresh) { sfx.unlock?.(); convSay([{ sys: `Portal activated: ${here}` }]); }
  const others = ACTIVE_SHAPES.filter((s) => s !== shape && on.includes(s));
  convSay([others.length ? 'The portal hums. Where do you want to go?' : `No other portal is active yet. Visit the other towns and step into their portals to link them (${on.filter((s) => ACTIVE_SHAPES.includes(s)).length} of ${ACTIVE_SHAPES.length} active).`]);
  if (others.length) convAsk([...others.map((s) => ({ label: `Travel to ${name(s)}`, go: () => { closeDialog(); game.travelTo(s); toast(`Welcome to ${name(s)}!`, 'good', 1800); saveSoon(); } })),
    { label: 'Stay here', go: () => closeDialog() }]);
  saveSoon();
};
// the Solo and Multiplayer pads by every town's spawn
game.ui.onPad = (kind) => {
  if (!state.inWorld || game.inMini || mini.busy) return;
  setPlayMode(kind);
  if (worldsTab === 'friends' && kind === 'solo') worldsTab = 'all';
  openWorlds();
  sfx.equip?.();
};
$('worldsList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'), w = b && WORLDS.find((x) => x.id === b.dataset.go);
  if (!w || mini.busy) return;
  if (playMode === 'solo' && w.kind === 'team') return;
  closeWorlds();
  saveNow();
  soloRun = playMode === 'solo';
  w.go();
  if (w.kind === 'team') toast(net.online ? `Team mission! You need ${w.need.map((s) => SHAPE_EMOJI[s]).join(' + ')}. Invite friends to Worlds → ${w.name}` : 'You are offline: friends can\'t join you right now', net.online ? 'info' : 'bad', 3500);
});
// ---------- friends: no accounts, just friend codes kept on each device ----------
// A request goes to a player you can see online (or by their code); they have to accept it.
let everyone = [], joining = null;
const sent = new Set();
const loadFriends = () => { try { return JSON.parse(localStorage.getItem('shape.friends')) || []; } catch { return []; } };
let friends = loadFriends();
const saveFriends = () => { try { localStorage.setItem('shape.friends', JSON.stringify(friends)); } catch {} };
const isFriend = (fid) => !!fid && friends.some((f) => f.fid === fid);
const placeName = (id) => id === 'world' ? 'Shapetown' : id?.startsWith('solo-') ? 'a solo game' : WORLDS.find((w) => w.id === id)?.name || 'a world';
function addFriend(o) {
  if (!o.fid || isFriend(o.fid) || o.fid === net.fid) return false;
  friends.push({ fid: o.fid, name: String(o.name).slice(0, 16), shape: SHAPES.includes(o.shape) ? o.shape : 'cube', color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#3a86ff', since: Date.now() });
  saveFriends();
  // their ghost gets a star
  const r = everyone.find((x) => x.fid === o.fid);
  if (r && game.remotes.has(r.id)) { const rm = game.remotes.get(r.id); game.addRemote(r.id, { name: '★ ' + r.name, profile: rm.profile }); }
  return true;
}
// the friends list follows renames and new looks of friends who are online
function refreshFriends() {
  let changed = false;
  for (const f of friends) { const o = everyone.find((x) => x.fid === f.fid); if (o && (o.name !== f.name || o.color !== f.color)) { f.name = o.name; f.color = o.color; changed = true; } }
  if (changed) saveFriends();
}
function renderFriends() {
  const L = $('worldsList');
  L.classList.add('friends');
  const online = net.online;
  $('worldsNet').innerHTML = online ? `<b class="ok">● Online</b> · ${everyone.length + 1} playing` : '<b class="off">● Offline</b> · friends show up when you are online';
  const who = (o, extra = '') => `<span class="fav">${iconSVG(o.shape, o.color)}</span><span class="fname"><b>${esc(o.name)}</b>${extra}</span>`;
  const mine = friends.map((f) => {
    const o = everyone.find((x) => x.fid === f.fid);
    const w = o && WORLDS.find((x) => x.id === o.place), fits = !w || w.kind !== 'team' || w.need.includes(profile.shape) || w.need.includes('any');
    return `<li class="${o ? 'on' : ''}">${who(o || f, o ? `<small>● in ${esc(placeName(o.place))}</small>` : '<small>offline</small>')}
      ${o ? `<button class="btn small" data-join="${f.fid}" ${fits ? '' : 'disabled title="Your shape can\'t join that mission"'}>Join</button>` : ''}
      <button class="linkbtn" data-unfriend="${f.fid}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`;
  }).join('');
  const others = everyone.filter((o) => o.fid && !isFriend(o.fid)).map((o) => `<li>${who(o, `<small>in ${esc(placeName(o.place))}</small>`)}
      <button class="btn small alt" data-ask="${o.id}" ${sent.has(o.fid) ? 'disabled' : ''}>${sent.has(o.fid) ? 'Request sent' : '+ Add friend'}</button></li>`).join('');
  L.innerHTML = `<div class="fbox">
    <div class="mycode">Your friend code <b>${net.fid}</b> <button class="btn small alt" id="copyCode">Copy</button></div>
    <form class="addcode" id="addCode"><input id="codeIn" maxlength="6" placeholder="Friend's code" autocomplete="off" aria-label="Friend's code"><button class="btn small">Add</button></form>
    <h3>Your friends <small>${friends.length}</small></h3>
    <ul class="flist">${mine || '<li class="none">No friends yet. Add someone below, or swap codes with a friend.</li>'}</ul>
    <h3>Playing now</h3>
    <ul class="flist">${others || `<li class="none">${online ? 'Nobody else is online right now.' : 'You are offline.'}</li>`}</ul>
  </div>`;
}
$('worldsList').addEventListener('click', (e) => {
  const t = e.target;
  if (t.id === 'copyCode') { navigator.clipboard?.writeText(net.fid).then(() => toast('Friend code copied', 'good'), () => toast(net.fid, 'info', 2500)); return; }
  const ask = t.closest('[data-ask]'), join = t.closest('[data-join]'), un = t.closest('[data-unfriend]');
  if (ask) {
    const o = everyone.find((x) => x.id === +ask.dataset.ask);
    if (!o) return;
    net.send('friend', { to: o.id }); sent.add(o.fid); renderFriends();
  }
  if (un) { friends = friends.filter((f) => f.fid !== un.dataset.unfriend); saveFriends(); renderFriends(); }
  if (join) {
    const o = everyone.find((x) => x.fid === join.dataset.join);
    if (!o) return;
    closeWorlds();
    joining = { id: o.id, name: o.name, until: Date.now() + 20_000 };
    if (o.place === myPlace) return; // same place: hop over on the next position update
    if (o.place?.startsWith('solo-')) { toast(`${o.name} is playing solo right now`, 'info', 2200); joining = null; return; }
    const go = () => { if (o.place !== 'world') WORLDS.find((w) => w.id === o.place)?.go(); };
    if (game.inMini) { mini.quit(); setTimeout(go, 400); } else go();
  }
});
$('worldsList').addEventListener('submit', (e) => {
  if (e.target.id !== 'addCode') return;
  e.preventDefault();
  const code = $('codeIn').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) { toast('A friend code has 6 letters and numbers', 'bad', 1800); return; }
  if (code === net.fid) { toast("That's your own code!", 'info', 1600); return; }
  if (isFriend(code)) { toast('Already friends', 'info', 1400); return; }
  if (!net.online) { toast('You need to be online to add a friend', 'bad', 1800); return; }
  net.send('friend', { code });
  $('codeIn').value = '';
});
// incoming requests wait in a little card with Accept / No
const asks = [];
function showAsk() {
  const a = asks[0], box = $('freq');
  box.hidden = !a;
  if (!a) return;
  $('freqTxt').innerHTML = `<span class="fav">${iconSVG(a.shape, a.color)}</span><span><b>${esc(a.name)}</b> wants to be friends</span>`;
}
net.on('freq', (m) => {
  if (!m.fid || isFriend(m.fid)) { if (m.fid) net.send('friendok', { to: m.from }); return; }
  if (asks.some((a) => a.fid === m.fid)) return;
  asks.push(m); showAsk(); sfx.coin?.();
});
net.on('friendok', (m) => {
  if (!sent.has(m.fid) && !isFriend(m.fid)) return; // only answers to our own requests
  if (addFriend(m)) { toast(`${m.name} is now your friend!`, 'good', 2200); sfx.fanfare?.(); }
  sent.delete(m.fid);
  if (!$('worlds').hidden && worldsTab === 'friends') renderFriends();
});
net.on('freqsent', (m) => { toast(`Friend request sent to ${m.name}`, 'info', 1800); });
$('freqYes').addEventListener('click', () => {
  const a = asks.shift();
  if (a) { addFriend(a); net.send('friendok', { to: a.from }); toast(`${a.name} is now your friend!`, 'good', 2000); }
  showAsk();
  if (!$('worlds').hidden && worldsTab === 'friends') renderFriends();
});
$('freqNo').addEventListener('click', () => { asks.shift(); showAsk(); });

// what you wear, hold and have with you, so the others see you as you are
let lastLook = '';
setInterval(() => {
  if (!state.inWorld || !game.combat) return;
  const look = game.look(), sig = JSON.stringify(look);
  if (sig === lastLook) return;
  lastLook = sig; net.look = look;
  if (net.online) net.send('profile', { profile });
}, 800);

// which world you are in, so you see (and only see) the players there
function setPlace(id) {
  myPlace = id;
  game.clearRemotes();
  if (net.online && state.inWorld) net.send('place', { id });
}
{
  const enter = game.enterMini.bind(game), exit = game.exitMini.bind(game);
  // a solo game gets a place of its own, so nobody else turns up in it
  game.enterMini = (def) => { enter(def); $('where').hidden = true; $('timebar').hidden = true; setPlace(soloRun ? 'solo-' + Math.random().toString(36).slice(2, 8) : placeOf(def)); };
  game.exitMini = () => { exit(); soloRun = false; setPlace('world'); };
}

function onTrialEnd({ def, win, time, gems, total }) {
  const cb = game.combat;
  if (!cb) return;
  const id = placeOf(def), worlds = (cb.stats.worlds ||= {}), first = !worlds[id];
  if (!win) { toast(gems ? `Back in Shapetown with $${gems * 25} from ${gems} gems` : 'Back in Shapetown', 'info', 2200); saveSoon(); checkRewards(); return; }
  worlds[id] = (worlds[id] || 0) + 1;
  const mmss = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
  let pay = 0, title = '';
  if (def.mini === 'team') {
    cb.stats.missions = (cb.stats.missions || 0) + 1;
    pay = first ? def.reward : Math.round(def.reward / 3);
    title = first ? `Mission complete: ${def.name}!` : `${def.name} again!`;
  } else if (def.mini === 'gems') { pay = gems >= total ? 300 : 0; title = gems >= total ? `Every gem in ${def.name}!` : `${def.name}: ${gems}/${total} gems`; }
  else if (def.mini === 'rush') { pay = first ? (def.id === 'fort' ? 900 : 600) : 150; title = `${def.name} cleared!`; }
  else { pay = first ? (def.id === 'cloud' ? 1200 : 800) : 200; title = `${def.name} complete!`; }
  cb.money += pay; bumpMoney();
  banner(title, def.mini === 'gems' ? `${gems} gems · +$${gems * 25 + pay}` : `${mmss} · +$${pay}`, 'quest');
  saveSoon(); checkRewards();
}

// ---------- online play on/off ----------
const onlineOn = () => net.allowed;
function renderOnline() {
  $('onlineSet').innerHTML = [['on', 'On'], ['off', 'Off']].map(([v, l]) => `<button data-v="${v}" class="${(v === 'on') === onlineOn() ? 'on' : ''}">${l}</button>`).join('');
  $('onlineDesc').textContent = onlineOn()
    ? (net.online ? 'Online: you can see, chat and team up with other players in Shapetown.' : 'On: the game looks for other players when you play.') + ' Without a Shape server, players connect to each other directly (peer to peer), so they can see your internet address.'
    : 'Off: you play alone, and nothing is sent over the internet.';
}
$('onlineSet').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  try { localStorage.setItem('shape.online', b.dataset.v); } catch {}
  if (b.dataset.v === 'off') { net.disconnect(); game.online = false; game.clearRemotes(); }
  else connect().then((ok) => { if (ok && state.inWorld) { game.online = true; net.send('world', { join: true, place: myPlace }); } renderOnline(); });
  renderOnline(); updateNetStatus();
});
game.mini = mini; // handy for debugging
const RECIPES = [
  { id: 'logvest', need: { log: 3 }, gives: 'Log armour' },
  { id: 'stonehelm', need: { stone: 3 }, gives: 'Stone helm' },
  { id: 'bomb', need: { log: 1, stone: 2 }, gives: '2 bombs', n: 2 },
  { id: 'potion', need: { log: 2 }, gives: 'a health potion (log tea!)', n: 1 },
];
const needText = (need) => Object.entries(need).map(([k, v]) => `${v} ${k}${v > 1 ? 's' : ''}`).join(' + ');
function craftMenu(n, heard) {
  const bag = game.combat.bag;
  convSay([`You have ${bag.log || 0} logs and ${bag.stone || 0} stones. What shall I make?`]);
  convAsk([...RECIPES.map((r) => {
    const ok = Object.entries(r.need).every(([k, v]) => (bag[k] || 0) >= v), owned = ITEMS[r.id].kind === 'gear' && game.combat.gear.has(r.id);
    return { label: `${r.gives[0].toUpperCase() + r.gives.slice(1)} (${needText(r.need)})${owned ? ' · you have it' : ok ? '' : ' · need more'}`, go: () => {
      if (owned) { convSay(['You already have one of those!']); return craftMenu(n, heard); }
      if (!ok) { convSay([`Not enough! Bring me ${needText(r.need)}. Chop trees and smash boulders out in the wild.`]); return talkMenu(n, heard); }
      for (const [k, v] of Object.entries(r.need)) { bag[k] -= v; if (!bag[k]) delete bag[k]; }
      const it = ITEMS[r.id];
      if (it.kind === 'gear') { game.combat.gear.add(r.id); game.combat.equipItem?.(r.id); }
      else bag[r.id] = (bag[r.id] || 0) + (r.n || 1);
      game.combat.stats.crafts = (game.combat.stats.crafts || 0) + 1;
      sfx.quest?.(); game.dress?.();
      convSay(['Bang, saw, glue... done!', { sys: `You got ${r.gives}${it.kind === 'gear' ? ' (worn now: see your Bag)' : ''}` }]);
      saveSoon(); checkRewards(); talkMenu(n, heard);
    } };
  }), { label: 'Nothing for now.', go: () => talkMenu(n, heard) }]);
}
// Zoom's race courses: each one is its own world, shaped like a shape
function raceMenu(n, heard) {
  const cs = game.combat?.stats.courses || {};
  const won = LIVE_COURSES().filter((c) => cs[c.id]?.won).length;
  convSay([`Pick a course! Two laps, first one home wins. You have won ${won} of ${LIVE_COURSES().length} cups.`]);
  convAsk([...LIVE_COURSES().map((c) => ({
    label: `${cs[c.id]?.won ? '🏆 ' : ''}${c.name}: ${c.desc}${cs[c.id]?.best ? ` (best ${cs[c.id].best}s)` : ''}`,
    go: () => { closeDialog(); mini.startRace(c); },
  })), { label: 'Maybe later.', go: () => talkMenu(n, heard) }]);
}
const PAINTS = [['Cherry red', '#ff5a5f'], ['Sunny gold', '#ffb703'], ['Leaf green', '#8ac926'], ['Sea teal', '#1fb5a8'], ['Sky blue', '#3a86ff'], ['Bubblegum pink', '#ff4fa3'], ['Grape purple', '#9b5de5'], ['Snow white', '#f4f1ea']];
function paintMenu(n, heard) {
  convSay(['What colour would you like? Three colours mixed is my speciality!']);
  convAsk([...PAINTS.map(([name, c]) => ({ label: name, go: () => paintDone({ color: c, mix: 1 }, name, n, heard) })),
    { label: 'Mix me a rainbow (3 colours)', go: () => { const pick = [...PAINTS].sort(() => Math.random() - 0.5); paintDone({ color: pick[0][1], color2: pick[1][1], color3: pick[2][1], mix: 3 }, `${pick[0][0]}, ${pick[1][0]} and ${pick[2][0]}`, n, heard); } },
    { label: 'A new finish (matte, glossy, metal, neon)', go: () => { const i = (FINISHES.findIndex(([v]) => v === profile.finish) + 1) % FINISHES.length; paintDone({ finish: FINISHES[i][0] }, `a ${FINISHES[i][1].toLowerCase()} finish`, n, heard); } },
    { label: 'Never mind.', go: () => talkMenu(n, heard) }]);
}
function paintDone(patch, what, n, heard) {
  saveProfile(patch);
  game.combat.stats.paints = (game.combat.stats.paints || 0) + 1;
  game.sparks(game.feet(0.6), [profile.color, profile.color2 || '#ffffff', '#ffffff'], 30, { speed: 4, up: 3, life: 0.7 });
  sfx.morph?.();
  convSay(['Swish, swoosh... beautiful!', { sys: `You are now ${what}` }]);
  saveSoon(); checkRewards(); talkMenu(n, heard);
}

// Every shape has its own save ('shape.world.cube', ...). The old single save goes to the shape you played.
const OLD_KEY = 'shape.world.v1';
const slotKeyOf = (shape) => 'shape.world.' + shape;
(() => {
  const old = store.get(OLD_KEY, null);
  if (old && !store.get(slotKeyOf(profile.shape), null)) store.set(slotKeyOf(profile.shape), old);
  if (old) try { localStorage.removeItem(OLD_KEY); } catch { /* ignore */ }
})();
const loadWorld = (shape = profile.shape) => migrateSave(store.get(slotKeyOf(shape), null));
const slotLv = (shape) => { const sv = loadWorld(shape); return sv ? levelOf(xpOf(sv)) : 0; };
let saveTimer = null, worldShape = null;
function worldSave() {
  const sv = game.getSave();
  if (sv) sv.quests = [...questsDone];
  return sv;
}
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const sv = worldSave();
  if (sv && worldShape) store.set(slotKeyOf(worldShape), sv);
}
function saveSoon() { if (!saveTimer) saveTimer = setTimeout(saveNow, 800); }
setInterval(() => { if (state.inWorld) saveNow(); }, 5000);
addEventListener('visibilitychange', () => { if (document.hidden && state.inWorld) saveNow(); });

function renderExploreCard() {
  const sv = loadWorld(), lab = SHAPE_INFO[profile.shape].label, town = TOWNS[profile.shape].name;
  const totalGems = WORLD.map.join('').split('*').length - 1;
  $('exploreTitle').textContent = sv ? `Continue as the ${lab}` : `Start as the ${lab}`;
  $('exploreSub').textContent = sv
    ? `${town} · Lv ${levelOf(xpOf(sv))} · Towns ${townsOf(sv)}/6 · Gems ${sv.gems?.length || 0}/${totalGems} · Badges ${badges.size}/${BADGES.length}`
    : `Your story starts in ${town}. Six shape towns, races, a workshop and a mart · everyone online shares it`;
  $('qpSub').textContent = sv ? `Continue as ${lab} · Lv ${levelOf(xpOf(sv))}` : `Start as ${lab} in ${town}`;
  $('resetWorld').hidden = !sv;
  $('resetWorld').textContent = `Start the ${lab}'s story over`;
}
let resetArmed = false;
$('resetWorld').addEventListener('click', () => {
  if (!resetArmed) { resetArmed = true; $('resetWorld').textContent = `Tap again to erase the ${SHAPE_INFO[profile.shape].label}'s save`; setTimeout(() => { resetArmed = false; renderExploreCard(); }, 3000); return; }
  resetArmed = false;
  try { localStorage.removeItem(slotKeyOf(profile.shape)); } catch { /* ignore */ }
  renderExploreCard();
  renderProfile();
  toast('Fresh start ready', 'info');
});

function startExplore() {
  state.inWorld = true;
  state.solo = null;
  game.clearRemotes();
  worldShape = profile.shape;
  const saved = loadWorld();
  game.startWorld(saved, { online: net.online, home: true }); // every session starts in your home town
  myPlace = 'world';
  if (net.online) net.send('world', { join: true, place: 'world' });
  else connect().then((ok) => { if (ok && state.inWorld) { game.online = true; net.send('world', { join: true, place: myPlace }); } });
  $('worldsBtn').hidden = false;
  $('hStage').textContent = WORLD.name;
  try { // point new players at the game platforms a few times
    const n = +localStorage.getItem('shape.padTips') || 0;
    if (n < 3) { localStorage.setItem('shape.padTips', n + 1); setTimeout(() => state.inWorld && !game.inMini && toast('🎮 Step on the Solo or Multiplayer pad next to you to play mini games', 'info', 4500), 2500); }
  } catch { /* no storage */ }
  $('restartBtn').hidden = true;
  $('quitBtn').textContent = 'Menu';
  $('hShrBox').hidden = false;
  $('hTime').hidden = true;
  $('xp').hidden = false;
  $('cbar').hidden = false; $('wheel').hidden = false; $('quests').hidden = false; $('minimap').hidden = false;
  ownedKey = ''; lastSkillKey = ''; bossOn = false;
  document.body.classList.add('world');
  questsDone = new Set(saved?.quests || []);
  updateMarks();
  lastXp = xpOf(worldSave() || {});
  renderQuests(worldSave());
  renderXp(lastXp);
  music.play('world');
  show('game');
  if (!saved) {
    const town = TOWNS[profile.shape].name;
    openDialog('Shapetown', [`Welcome to Shapetown, ${profile.name}! You are a ${SHAPE_INFO[profile.shape].label}, a ${NATURES[profile.shape].name.toLowerCase()} character: ${NATURES[profile.shape].desc.split(': ')[1]}. Your story starts at home, in ${town}.`,
      'Every shape has its own town, built entirely from that shape: Square Town, Circle Town, Triangle Town, Star Town, Penta Town and Gem Town. Walk over the bridges to visit them all.',
      phone ? 'Walk with the joystick and drag on the open screen to turn the camera. Talk to villagers with the Talk button.'
        : 'Walk with WASD or the arrow keys and hold the right mouse button and drag to turn the camera (L locks the mouse to the camera, L or Esc frees it; V switches to a 2D view, scroll the mouse wheel to zoom). Talk to villagers with E.',
      'The outskirts have fun things to do: race other shapes at Shape Race, craft and repaint yourself at the DIY Workshop, and shop (or try the Mart Sweep) at the Shape Mart.',
      `Your skill is ${SKILLS[profile.shape].name}: press ${keyLabel('skill')} (or the Skill button). Grow it in your skill tree (Bag, Skills).`,
      `You start with the basics: ${keyLabel('jump')} to jump, hold ${keyLabel('run')} to run. As your explorer level goes up you learn more: double jump (level 2), slide and ground pound with ${keyLabel('crouch')} (3), high jump (4), rush (5), breaking rocks (6) and cutting trees (7).`,
      `Towns are safe, but Bouncers, Spiky Stars and Block Brutes roam the Whisper Woods, the Misty Mountains and the Ember Fields. Click to fire your shape power (or ${keyLabel('fire')}, or Fire). Your energy charges back up by itself. The Titan waits behind the red gate.`,
      'You are a ' + SHAPE_INFO[profile.shape].label + ' for good, and this story is saved for this shape. Pick another shape in the menu to start (or continue) its own story.']);
  }
  saveNow();
}
function leaveExplore() {
  mini.cancel();
  saveNow();
  state.inWorld = false;
  net.send('world', { join: false });
  game.clearRemotes();
  closeWorlds(); $('worldsBtn').hidden = true;
  closeDialog();
  closeShop();
  hideCombatHud();
  clearTimeout(victoryTimer);
  $('talkBtn').hidden = true;
  game.showroom();
  renderExploreCard();
  renderProfile();
  show('menu');
}
const resetHud = () => { hideCombatHud(); $('quitBtn').textContent = 'Quit'; $('hShrBox').hidden = true; $('xp').hidden = true; $('hTime').hidden = false; $('talkBtn').hidden = true; };

function onShrine(shape, learned, id) {
  const k = KEYS[id], col = k.name.split(' ')[0].toLowerCase();
  openDialog(`Shrine of the ${k.name}`, [`You found the ${k.name}!`, `Every ${col} gate opens for you now.${id === '3' ? ' Star doors open too.' : ''}`, 'The shrine also gives you a skill point. Spend it in your skill tree (Bag, Skills).']);
}
function onCrown({ gems, total, time }) {
  const mins = Math.max(1, Math.round(time / 60));
  openDialog('The Crown', ['You reached the crown at the top of the world!',
    `You found ${gems} of ${total} gems in about ${mins} minute${mins === 1 ? '' : 's'}.`,
    'Keep exploring, or race friends in Team and Competition.']);
}

// ---------- conversations (villagers, shrines, the intro) ----------
// A conversation window: the speaker's face and name, speech bubbles that type out, and your replies.
let dlg = null;
const INFO_FACE = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l3.6 7.6 8.4 1-6.2 5.7 1.7 8.3L16 21.5 8.5 25.6l1.7-8.3L4 11.6l8.4-1z" fill="#ffd23f" stroke="#b88a00" stroke-width="1.5"/></svg>';
// A conversation only holds you still while there are replies to pick; lines on their own let you keep walking.
// A greeting (passive) pops up by itself when you walk up to a villager and closes when you walk away.
// talk that isn't waiting for a reply just ends when you do something else (Worlds, a portal, a door...)
const blockDlg = () => { if (dlg && (dlg.passive || !game.paused)) closeDialog(); return !!dlg; };
function setModal(on) {
  $('dialog').classList.toggle('free', !on);
  if (on === game.paused) return;
  game.paused = on;
  for (const k in game.input) game.input[k] = false;
}
function convOpen(who, face = INFO_FACE, passive = null) {
  if (dlg) convStop();
  dlg = { queue: [], choices: null, typing: null, passive };
  setModal(false);
  $('dialog').classList.toggle('greet', !!passive);
  $('dialog').classList.remove('npc'); $('dialog').querySelector('.conv').style.cssText = '';
  // out in the game everything talks in speech bubbles: stories, portals and shrines speak over your own head
  dlg.self = !!(state.inWorld && state.screen === 'game' && game.playerGroup);
  if (dlg.self) $('dialog').classList.add('npc');
  $('dlgWho').textContent = who;
  $('dlgFace').innerHTML = face;
  $('dlgLog').innerHTML = '';
  $('dialog').hidden = false;
}
// queue lines for the other speaker; { sys: 'text' } shows a small note (item received, errand done)
function convSay(lines) { if (!dlg) return; dlg.queue.push(...(dlg.npc || dlg.self ? lines.flatMap(bubbleSized) : lines)); convPump(); }
// a long paragraph becomes a few short bubbles, a sentence or two each
function bubbleSized(line) {
  if (typeof line !== 'string' || line.length <= 140) return [line];
  const out = [];
  let cur = '';
  for (const sn of line.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [line]) {
    if (cur && (cur + sn).length > 140) { out.push(cur.trim()); cur = ''; }
    cur += sn;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function convAsk(choices) { if (!dlg) return; dlg.choices = choices; convPump(); }
function bubble(text, cls) {
  if ((dlg?.npc || dlg?.self) && cls === 'sys') toast(text, 'good', 2600); // talking face to face: notes pop up as a toast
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
  if (dlg.npc || dlg.self) game.say(dlg.npc || null, line, 600, dlg.npc ? null : '#ffd23f'); // stays up until the next line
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
  setModal(!!dlg.choices && !dlg.typing && !dlg.queue.length);
  if (dlg.passive && !dlg.typing && !dlg.queue.length) acts.innerHTML = `<button class="btn small" data-act="talk">Talk (${keyLabel('nextShape')})</button>`;
  else if (dlg.typing || dlg.queue.length) { acts.innerHTML = '<button class="btn small" data-act="next">Next ▸</button>'; }
  else if (dlg.choices) {
    acts.innerHTML = dlg.choices.map((c, i) => `<button class="choice" data-choice="${i}"><kbd>${i + 1}</kbd>${esc(c.label)}</button>`).join('');
  } else acts.innerHTML = '<button class="btn small" data-act="close">Close</button>';
  if (game.paused) acts.querySelector('button')?.focus({ preventScroll: true });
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
  if (dlg.npc || dlg.self) game.say(null, c.label, 3);
  sfx.click?.();
  c.go?.();
  convActs();
}
function convStop() { if (dlg?.typing) clearInterval(dlg.typing.timer); }
function openDialog(who, lines) { convOpen(who); convSay(lines); }
function closeDialog() {
  convStop();
  if (dlg?.npc || dlg?.self) { const ud = dlg.npc ? dlg.npc.obj?.userData : game.playerSay; if (ud?.chat) ud.chatT = Math.min(ud.chatT, dlg.npc ? 2.5 : 0.6); } // their last words fade away
  dlg = null;
  $('dialog').hidden = true;
  setModal(false);
  if (state.inWorld) { updateMarks(); checkRewards(); }
}
$('dlgActs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.choice) convChoose(+b.dataset.choice);
  else if (b.dataset.act === 'close') closeDialog();
  else if (b.dataset.act === 'talk') { const n = dlg.passive; closeDialog(); game.lv.near = n; game.interact(); }
  else convNext();
});
$('dlgLog').addEventListener('click', () => convNext());
$('dlgClose').addEventListener('click', closeDialog);
$('talkBtn').addEventListener('click', () => game.interact());
// Talking face to face: the Talk button and your replies float right under the villager (or under you, for doors and rafts)
const nearPos = (n) => {
  const q = state.inWorld && game.screenOf?.(n, -0.1);
  if (!q) return null;
  const coarse = matchMedia('(pointer:coarse)').matches;
  return { x: Math.max(80, Math.min(innerWidth - 80, q.x)), y: Math.max(60, Math.min(innerHeight - (coarse ? 300 : 120), q.y)) };
};
(function placeNear() {
  requestAnimationFrame(placeNear);
  const b = $('talkBtn');
  b.style.visibility = dlg && !$('dialog').hidden ? 'hidden' : ''; // mid-conversation the replies take its place
  if (!b.hidden) {
    const q = nearPos(game.lv?.near || null);
    b.classList.toggle('float', !!q);
    if (q) { b.style.left = q.x + 'px'; b.style.top = q.y + 'px'; } else b.style.left = b.style.top = '';
  }
  if ((dlg?.npc || dlg?.self) && !$('dialog').hidden) {
    const c = $('dialog').querySelector('.conv'), q = nearPos(dlg.npc || null);
    if (q) { c.style.left = q.x + 'px'; c.style.top = q.y + 'px'; }
    else { c.style.left = '50%'; c.style.top = '60%'; }
  }
})();
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (dlg && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeDialog(); return; }
  if (dlg && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); convChoose(+e.code.slice(5) - 1); return; }
  // a greeting: the talk key starts the real conversation; everything else (walking) carries on
  if (dlg?.passive) {
    if (is('nextShape', e.code) || e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); const n = dlg.passive; closeDialog(); game.lv.near = n; game.interact(); }
    return;
  }
  const modal = game.paused;
  if (dlg && (e.code === 'KeyE' || e.code === 'Enter' || (modal && e.code === 'Space'))) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (dlg.choices && !dlg.typing && !dlg.queue.length) { if (e.code !== 'Space') document.activeElement?.closest?.('[data-choice]')?.click(); }
    else convNext();
    return;
  }
  if (dlg && modal) { e.stopImmediatePropagation(); return; }
  if (is('nextShape', e.code) && state.inWorld && state.screen === 'game' && (game.lv?.near || game.lv?.action)) { e.stopImmediatePropagation(); game.interact(); }
}, true);

// ---------- errands: parcels and rescues, given in conversation ----------
const npcName = (id) => W0.npcs.find((n) => n.id === id)?.name || 'a villager';
// (mini worlds have no errands: nothing there counts towards them)
const errandState = (id) => (game.inMini || !game.lv?.errands ? { s: 0 } : (game.lv.errands[id] ||= { s: 0 }));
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
  if (e.npc && e.home) { game.setFollower(null); game.moveNpc(e.npc, e.home); }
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
// walking up to a villager: they say hello in the dialogue box without stopping you
const greeted = new Map();
function greetNear() {
  const n = game.lv?.near;
  if (!n || dlg || !state.inWorld || game.paused) return;
  if (performance.now() - (greeted.get(n.id) || -1e9) < 45000) return;
  greeted.set(n.id, performance.now());
  const first = !game.lv.talked.has(n.r + ',' + n.c), stuck = ERRANDS.find((e) => e.npc === n.id && e.kind !== 'team' && errandState(e.id).s < 3);
  const ck = game.sky?.clock, hi = { night: 'Evening', sunrise: 'Good morning', morning: 'Good morning', noon: 'Good day', afternoon: 'Good afternoon', sunset: 'Good evening' }[ck?.phase] || 'Hello';
  const line = stuck ? 'Oh! Please, can you help me?' : first ? `${hi}! I'm ${n.name}. Come and talk to me!` : [`${hi}, ${profile.name || 'friend'}!`, 'Oh, hi there!', 'Nice to see you again!'][Math.floor(Math.random() * 3)];
  game.say(n, line, 4.5);
}
function talkTo(n) {
  convOpen(n.name, iconSVG(n.look?.shape || 'cube', n.look?.color || '#ffb703'));
  dlg.npc = n; dlg.self = false; $('dialog').classList.add('npc');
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
  // the outskirts
  if (n.id === 'zoom') opts.push({ label: "Let's race!", go: () => raceMenu(n, heard) });
  if (n.id === 'penny') {
    opts.push({ label: 'I would like to shop.', go: () => { closeDialog(); openShop(); } });
    opts.push({ label: 'Mart Sweep! (45 seconds)', go: () => { closeDialog(); mini.startSweep(); toast('Grab everything on the list!', 'good', 1800); } });
  }
  if (n.id === 'peak') opts.push({ label: `Take me up Shape Peak!${game.combat?.stats.summits ? ` (climbed ${game.combat.stats.summits}×)` : ''}`, go: () => {
    convSay(['Shape Peak! One path spirals all the way up. Enemies on every ledge, gaps, spikes and rolling boulders. Flags keep your place if you fall.', 'Double jump to the floating islands for treasure. The golden star waits at the top. Good luck!']);
    convAsk([{ label: "I'm ready. Let's climb!", go: () => { closeDialog(); mini.startClimb(); } }, { label: 'Maybe later.', go: () => talkMenu(n, heard) }]);
  } });
  if (n.id === 'tinker') opts.push({ label: 'Can you craft something for me?', go: () => craftMenu(n, heard) });
  if (n.id === 'dabble') opts.push({ label: 'Paint me a new look!', go: () => paintMenu(n, heard) });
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
    const clear = e.cells.every(([r, c]) => game.stage.at(r, c) !== 'r' || game.lv.broken.has(r + ',' + c));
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
// escorting: arriving in their town with your companion finishes the errand
function onRegionChange(name) {
  if (!game.lv?.errands) return;
  for (const e of ERRANDS.filter((x) => x.kind === 'escort' && x.town === name)) {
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
