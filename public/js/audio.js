// All audio is synthesised with Web Audio: no sound files.
// Browsers only allow audio after the player clicks or presses a key, so
// nothing starts until the first gesture (see unlock below).
import { STAGES, rng } from './stages.js';

const settings = (() => {
  try { return { music: true, sfx: true, ...JSON.parse(localStorage.getItem('shape.audio')) }; }
  catch { return { music: true, sfx: true }; }
})();
const saveSettings = () => { try { localStorage.setItem('shape.audio', JSON.stringify(settings)); } catch { /* no storage */ } };

const MUSIC_VOL = 0.2;
let ctx, musicGain, sfxGain, noiseBuf;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = settings.music ? MUSIC_VOL : 0;
    musicGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  return ctx;
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// ---------- sound effects ----------
function tone(f, d = 0.12, type = 'sine', v = 0.14, slide = 0) {
  if (!settings.sfx) return;
  try {
    const c = ac(), t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(sfxGain);
    o.start(t); o.stop(t + d + 0.02);
  } catch { /* audio not available */ }
}

function noise(d = 0.1, v = 0.2, f = 2000, type = 'lowpass', slide = 0) {
  if (!settings.sfx) return;
  try {
    const c = ac(), t = c.currentTime, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf;
    fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (slide) fl.frequency.exponentialRampToValueAtTime(f * slide, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    src.connect(fl).connect(g).connect(sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + d + 0.02);
  } catch { /* audio not available */ }
}

export const sfx = {
  get on() { return settings.sfx; },
  toggle() { settings.sfx = !settings.sfx; saveSettings(); return settings.sfx; },
  pass() { tone(660, 0.1, 'triangle'); setTimeout(() => tone(990, 0.15, 'triangle'), 70); },
  crash() { tone(180, 0.3, 'sawtooth', 0.1, 0.4); },
  jump() { tone(380, 0.15, 'sine', 0.12, 1.8); },
  morph() { tone(520, 0.08, 'square', 0.05, 1.5); },
  tick() { tone(440, 0.12, 'triangle'); },
  go() { tone(880, 0.3, 'triangle'); },
  chat() { tone(1200, 0.06, 'sine', 0.05); },
  push() { tone(140, 0.12, 'square', 0.06, 0.7); },
  splash() { noise(0.35, 0.22, 1800, 'lowpass', 0.25); tone(260, 0.18, 'sine', 0.06, 0.5); },
  // each gem in a quick chain rings a step higher
  gem(combo = 1) {
    const up = 2 ** (Math.min(combo - 1, 10) * 2 / 12);
    tone(1320 * up, 0.08, 'triangle', 0.1); setTimeout(() => tone(1760 * up, 0.14, 'triangle', 0.1), 60);
    if (combo >= 3) setTimeout(() => tone(2640 * up, 0.1, 'sine', 0.06), 120);
  },
  shot(w) {
    if (w === 'shotgun') { noise(0.32, 0.45, 1600, 'lowpass', 0.2); tone(90, 0.2, 'sawtooth', 0.1, 0.5); }
    else if (w === 'sniper') { noise(0.55, 0.45, 2600, 'lowpass', 0.1); tone(70, 0.45, 'sawtooth', 0.12, 0.4); }
    else if (w === 'rifle') { noise(0.09, 0.28, 3800, 'lowpass', 0.3); tone(160, 0.06, 'square', 0.05, 0.5); }
    else { noise(0.12, 0.3, 3000, 'lowpass', 0.3); tone(200, 0.08, 'square', 0.06, 0.5); }
  },
  slash() { noise(0.12, 0.18, 5000, 'highpass'); },
  hit() { tone(1600, 0.04, 'square', 0.04); },
  kill() { tone(520, 0.08, 'square', 0.07, 0.5); noise(0.2, 0.2, 1200, 'lowpass', 0.3); setTimeout(() => tone(1400, 0.08, 'triangle', 0.06), 60); },
  dry() { tone(1800, 0.03, 'square', 0.04); },
  reload() { tone(700, 0.04, 'square', 0.05); setTimeout(() => tone(500, 0.05, 'square', 0.05), 140); },
  reloaded() { tone(900, 0.04, 'square', 0.06); setTimeout(() => tone(1200, 0.05, 'square', 0.06), 60); },
  equip() { tone(600, 0.05, 'triangle', 0.06, 1.4); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.1, 0.5); noise(0.12, 0.15, 900); },
  block() { tone(1100, 0.12, 'sine', 0.1, 0.7); tone(1650, 0.1, 'sine', 0.05); },
  coin() { tone(1568, 0.05, 'square', 0.04); setTimeout(() => tone(2093, 0.09, 'square', 0.04), 45); },
  heal() { [784, 988, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'sine', 0.08), i * 50)); },
  chest() { [523, 784, 1047, 1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.1), i * 70)); },
  buy() { tone(1319, 0.06, 'square', 0.05); setTimeout(() => tone(1760, 0.12, 'square', 0.05), 70); noise(0.1, 0.1, 6000, 'highpass'); },
  enemyShot() { tone(300, 0.15, 'sine', 0.05, 2); },
  shove() { noise(0.25, 0.35, 500, 'lowpass', 0.4); tone(110, 0.2, 'square', 0.08, 0.5); },
  slide() { noise(0.4, 0.2, 800, 'bandpass', 3); },
  burstShot() { for (let i = 0; i < 5; i++) setTimeout(() => tone(900 + i * 150, 0.05, 'square', 0.04), i * 25); },
  spin() { noise(0.45, 0.22, 1200, 'bandpass', 4); tone(400, 0.4, 'triangle', 0.06, 3); },
  shield() { tone(330, 0.5, 'sine', 0.1, 2); tone(495, 0.5, 'sine', 0.06, 2); },
  blink() { tone(1800, 0.15, 'sine', 0.08, 0.3); tone(600, 0.15, 'triangle', 0.06, 3); },
  quest() { [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.11), i * 100)); setTimeout(() => tone(1319, 0.5, 'sine', 0.08), 420); },
  djump() { tone(520, 0.12, 'sine', 0.1, 2.2); noise(0.12, 0.08, 3000, 'highpass'); },
  longjump() { tone(300, 0.3, 'triangle', 0.1, 2.5); noise(0.3, 0.12, 900, 'bandpass', 3); },
  poundStart() { tone(900, 0.18, 'sine', 0.08, 0.3); },
  pound() { noise(0.4, 0.5, 400, 'lowpass', 0.3); tone(70, 0.35, 'sawtooth', 0.14, 0.5); },
  crush() { noise(0.35, 0.22, 600, 'bandpass', 2.5); tone(180, 0.25, 'square', 0.05, 0.6); },
  stomp() { tone(260, 0.1, 'square', 0.09, 0.5); setTimeout(() => tone(780, 0.12, 'triangle', 0.08, 1.5), 50); },
  xp() { tone(1047, 0.05, 'sine', 0.05, 1.3); },
  star(i) { const f = [784, 988, 1319][i] || 1319; tone(f, 0.25, 'triangle', 0.13); setTimeout(() => tone(f * 1.5, 0.3, 'sine', 0.07), 50); },
  badge() { [784, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.11), i * 80)); },
  discover() { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.09), i * 110)); },
  levelup() { [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.18, i < 4 ? 'triangle' : 'square', i < 4 ? 0.12 : 0.05), i * 75)); },
  fanfare() {
    [[523, 0], [659, 120], [784, 240], [1047, 360], [784, 520], [1047, 640]].forEach(([f, t]) => setTimeout(() => tone(f, 0.3, 'triangle', 0.13), t));
    setTimeout(() => { tone(1319, 0.7, 'triangle', 0.12); tone(1047, 0.7, 'sine', 0.08); tone(784, 0.7, 'sine', 0.06); }, 800);
  },
  finish() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle'), i * 90)); },
};

// ---------- music voices ----------
function note(midi, t, dur, type, vol, cutoff = 0, attack = 0.01) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.value = hz(midi);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  let out = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff;
    out = o.connect(f);
  }
  out.connect(g).connect(musicGain);
  o.start(t); o.stop(t + dur + 0.05);
}

function kick(t, vol = 0.55) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g).connect(musicGain);
  o.start(t); o.stop(t + 0.22);
}

function hiss(t, dur, type, freq, vol) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(musicGain);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

// ---------- songs ----------
const MAJOR = [0, 4, 7, 12], MINOR = [0, 3, 7, 12];
const chordTones = (deg) => ([2, 4, 9].includes(deg) ? MINOR : MAJOR);

function makeSong(name, stage = 0) {
  if (name === 'menu') {
    return { id: 'menu', bpm: 92, key: 0, prog: [0, 9, 5, 7], drums: 0, pad: true, lead: null,
      arpType: 'sine', arpVol: 0.05, bass: [0, 10] };
  }
  if (name === 'boss') {
    // driving minor riff for the Titan fight
    const riff = [9, null, 9, 12, null, 9, 16, null, 14, null, 12, null, 9, null, 7, null];
    const riff2 = [5, null, 5, 9, null, 5, 12, null, 10, null, 9, null, 5, null, 4, null];
    const riff3 = [7, null, 7, 11, null, 7, 14, null, 12, null, 11, null, 7, 9, 11, 12];
    return { id: 'boss', bpm: 152, key: -3, prog: [9, 5, 7, 9], drums: 2, pad: false, lead: [riff, riff2, riff3, riff, riff, riff2, riff3, riff3.map((n) => (n == null ? null : n + 12))],
      arpType: 'sawtooth', arpVol: 0.04, bass: [0, 2, 4, 6, 8, 10, 12, 14] };
  }
  if (name === 'victory') {
    const a = [12, null, 16, null, 19, null, 24, null, null, null, 19, null, 24, null, null, null];
    const b = [17, null, 21, null, 24, null, 29, null, null, null, 24, null, 21, null, null, null];
    const c = [19, null, 23, null, 26, null, 31, null, 26, null, 23, null, 19, null, null, null];
    const d = [24, null, null, null, 19, null, 16, null, 12, null, null, null, null, null, null, null];
    return { id: 'victory', bpm: 128, key: 0, prog: [0, 5, 7, 0], drums: 1, pad: true, lead: [a, b, c, d], arpType: 'triangle', arpVol: 0.05, bass: [0, 6, 8] };
  }
  // Race music: each stage gets its own key, tempo and melody; later stages are busier.
  const world = name === 'world';
  const d = world ? { seed: 101 } : STAGES[stage] ?? STAGES[0];
  const r = rng(d.seed * 31 + 5);
  const level = world ? 0.15 : stage / Math.max(1, STAGES.length - 1); // 0..1
  const prog = [[0, 7, 9, 5], [9, 5, 0, 7], [0, 5, 9, 7], [0, 9, 2, 7]][stage % 4];
  const lead = [];
  for (let bar = 0; bar < 8; bar++) {
    const tones = chordTones(prog[bar % 4]);
    const row = Array(16).fill(null);
    for (const s of [0, 2, 3, 4, 6, 8, 10, 11, 12, 14]) {
      if (r() < 0.4 + level * 0.2) row[s] = prog[bar % 4] + tones[Math.floor(r() * 3)] + (r() < 0.3 ? 12 : 0);
    }
    lead.push(row);
  }
  return { id: world ? 'world' : 'race' + stage, bpm: world ? 100 : 112 + Math.round(level * 28), key: [0, 2, -3, 5, -2, 3, 7, -5][stage % 8],
    prog, drums: 1 + (level > 0.5 ? 1 : 0), pad: false, lead,
    arpType: 'square', arpVol: 0.045, bass: [0, 6, 8, 14] };
}

const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
let song = null, wanted = null, step = 0, nextTime = 0, timer = null;

function playStep(sg, st, t, spb) {
  const bar = Math.floor(st / 16), s = st % 16;
  const deg = sg.prog[bar % sg.prog.length];
  const root = 48 + sg.key + deg;
  const tones = chordTones(deg);

  if (sg.bass.includes(s)) note(root - 12, t, spb * (sg.pad ? 6 : 1.8), 'triangle', 0.5, 0, 0.01);
  if (s % 2 === 0) note(root + 12 + tones[ARP[(s / 2) % 8]], t, spb * 1.6, sg.arpType, sg.arpVol, 1800);
  if (sg.pad && s === 0) for (const tn of tones.slice(0, 3)) note(root + 12 + tn, t, spb * 16, 'sine', 0.04, 0, 0.6);
  if (sg.lead) {
    const n = sg.lead[bar % sg.lead.length][s];
    if (n != null) note(60 + sg.key + n, t, spb * 1.8, 'triangle', 0.07);
  }
  if (sg.drums) {
    if (s % 4 === 0) kick(t);
    if (s === 4 || s === 12) hiss(t, 0.14, 'bandpass', 1800, 0.22);
    if (s % 4 === 2) hiss(t, 0.05, 'highpass', 7000, 0.12);
    if (sg.drums > 1 && s % 2 === 1) hiss(t, 0.03, 'highpass', 9000, 0.05);
  }
}

function schedule() {
  if (!song || !ctx || ctx.state !== 'running') return;
  const spb = 60 / song.bpm / 4; // one 16th note
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05; // after a stall, don't play a burst
  while (nextTime < ctx.currentTime + 0.15) {
    playStep(song, step, nextTime, spb);
    nextTime += spb;
    step++;
  }
}

function switchTo(sg) {
  if (song?.id === sg.id) return;
  const fade = song ? 0.35 : 0;
  if (fade && settings.music) {
    const g = musicGain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fade);
    g.linearRampToValueAtTime(MUSIC_VOL, t + fade + 0.4);
  }
  setTimeout(() => {
    song = sg; step = 0;
    nextTime = ctx.currentTime + 0.05;
  }, fade * 1000);
  timer ||= setInterval(schedule, 25);
}

export const music = {
  get on() { return settings.music; },
  // name: 'menu', 'world' or 'race'; stage picks the race song
  play(name, stage) {
    wanted = makeSong(name, stage);
    if (ctx) switchTo(wanted);
  },
  toggle() {
    settings.music = !settings.music;
    saveSettings();
    if (ctx) {
      const g = musicGain.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(settings.music ? MUSIC_VOL : 0, t + 0.3);
    }
    return settings.music;
  },
};

// Start audio on the first click, tap or key press (browser autoplay rules).
function unlock() {
  try { ac(); if (wanted) switchTo(wanted); } catch { return; }
  for (const ev of ['pointerdown', 'keydown']) removeEventListener(ev, unlock, true);
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, unlock, true);

// Pause everything while the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else ctx.resume().then(() => { nextTime = ctx.currentTime + 0.05; });
});
