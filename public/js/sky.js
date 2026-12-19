// Time of day and seasons for the open world.
// The clock runs on real time, so everybody online shares the same sunrise, night and season.
// One day lasts DAY_SECONDS; each season lasts DAYS_PER_SEASON days.
import * as THREE from 'three';
import { mats } from './world.js';
import { outlinePoints } from './shapes.js';

export const DAY_SECONDS = 600;
export const DAYS_PER_SEASON = 2;
export const SEASONS = [
  { id: 'spring', name: 'Spring', icon: '🌸' },
  { id: 'summer', name: 'Summer', icon: '🌻' },
  { id: 'autumn', name: 'Autumn', icon: '🍂' },
  { id: 'winter', name: 'Winter', icon: '❄️' },
];
const PHASES = [
  [0.21, 'night', 'Night', '🌙'], [0.3, 'sunrise', 'Sunrise', '🌅'], [0.45, 'morning', 'Morning', '🌤️'], [0.55, 'noon', 'Noon', '☀️'],
  [0.7, 'afternoon', 'Afternoon', '🌤️'], [0.79, 'sunset', 'Sunset', '🌇'], [1.01, 'night', 'Night', '🌙'],
];

// The weather changes every quarter of a day; what is likely depends on the season.
export const WEATHER = {
  clear: { name: 'Clear', icon: '☀️', night: '✨' },
  cloudy: { name: 'Cloudy', icon: '☁️', dim: 0.3 },
  rain: { name: 'Rain', icon: '🌧️', dim: 0.45, fx: { n: 500, color: '#d8e6ff', size: 0.16, fall: 16, sway: 0.1, plain: true } },
  snow: { name: 'Snow', icon: '🌨️', dim: 0.2, fx: { n: 500, color: '#ffffff', size: 0.3, fall: 2.4, sway: 0.6 } },
  petals: { name: 'Blossom breeze', icon: '🌸', fx: { n: 200, color: '#ffc2de', size: 0.36, fall: 1.2, sway: 1.4 } },
  leaves: { name: 'Windy', icon: '🍂', dim: 0.1, fx: { n: 200, color: '#e87a2a', size: 0.38, fall: 1.6, sway: 1.8 } },
};
const WEATHER_ODDS = {
  spring: [['clear', 0.35], ['petals', 0.35], ['rain', 0.3]],
  summer: [['clear', 0.6], ['cloudy', 0.2], ['rain', 0.2]],
  autumn: [['cloudy', 0.3], ['leaves', 0.4], ['rain', 0.3]],
  winter: [['clear', 0.3], ['snow', 0.5], ['cloudy', 0.2]],
};
function weatherFor(season, slot) {
  let k = Math.sin(slot * 91.7 + 13.1) * 43758.5453; k -= Math.floor(k);
  for (const [id, p] of WEATHER_ODDS[season]) { if (k < p) return id; k -= p; }
  return 'clear';
}

// what time and season it is (force: { t, season } for tests and the time setting)
export function worldClock(now = Date.now(), force = null) {
  const days = now / 1000 / DAY_SECONDS + 0.3; // + 0.3: the very first day starts in the morning
  const day = Math.floor(days);
  const t = force?.t ?? days - day;
  const si = force?.season != null ? SEASONS.findIndex((s) => s.id === force.season) : Math.floor(day / DAYS_PER_SEASON) % 4;
  const [, phase, phaseName, phaseIcon] = PHASES.find(([end]) => t < end);
  const elev = Math.sin((t - 0.25) * Math.PI * 2);
  const season = SEASONS[Math.max(0, si)], wid = force?.weather || weatherFor(season.id, day * 4 + Math.floor(t * 4));
  const mins = Math.floor(t * 24 * 60), clockText = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  return { t, day, season, phase, phaseName, phaseIcon, elev, night: phase === 'night', weather: { id: wid, ...WEATHER[wid] }, clockText, dayOfSeason: (day % DAYS_PER_SEASON) + 1 };
}

const C = (h) => new THREE.Color(h);
const PAL = {
  day: [C('#2f8fe0'), C('#7fc8f2'), C('#d8f1fb')],
  dusk: [C('#3b4c8f'), C('#f08a5d'), C('#ffd29a')],
  night: [C('#0b1236'), C('#1c2a5c'), C('#3a4f88')],
};
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const SEASON_LOOK = {
  spring: { leaf: ['#ffffff', '#ff8fc8', 0.18], grass: ['#ffffff', '#000000', 0], weather: { n: 140, color: '#ffc2de', size: 0.22, fall: 1.2, sway: 1.4 } },
  summer: { leaf: ['#e6ffd8', '#000000', 0], grass: ['#f4ffe2', '#000000', 0], weather: null },
  autumn: { leaf: ['#ffa040', '#b54a00', 0.45], grass: ['#f2dca4', '#000000', 0], weather: { n: 120, color: '#e87a2a', size: 0.28, fall: 1.6, sway: 1.8 } },
  winter: { leaf: ['#ffffff', '#ffffff', 0.55], grass: ['#ffffff', '#ffffff', 0.5], weather: { n: 500, color: '#ffffff', size: 0.16, fall: 2.4, sway: 0.6 } },
};

// snowflakes, petals and leaves take the shape of the town you are in (round ones out in the wild)
const flakeTexs = {};
function flakeTex(shape) {
  if (flakeTexs[shape]) return flakeTexs[shape];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), pts = outlinePoints(shape, shape === 'cube' ? 20 : 24);
  g.translate(32, 32); g.scale(1, -1);
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.shadowColor = 'rgba(255,255,255,.9)'; g.shadowBlur = 4;
  g.fillStyle = '#ffffff'; g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
  return (flakeTexs[shape] = t);
}

export function discTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, inner); gr.addColorStop(0.5, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
  return t;
}

export class Sky {
  constructor(game) {
    this.g = game;
    this.force = null;
    this.dark = 0; this.dim = 0; // Star Town's own darkness, blended in as you walk in and out
    this.seasonOn = null;
    // the sky: a gradient we repaint as the day goes by
    this.cv = document.createElement('canvas'); this.cv.width = 2; this.cv.height = 256;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    game.scene.background = this.tex;
    const sprite = (map, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, depthWrite: false, transparent: true })); m.scale.setScalar(s); m.renderOrder = -1; return m; };
    this.sunDisc = sprite(discTex('#fff8d0', 'rgba(255,200,90,.45)'), 34);
    this.moonDisc = sprite(discTex('#f4f7ff', 'rgba(170,190,255,.3)'), 22);
    // stars
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.random() * 0.95 + 0.05, r = 170;
      pos.set([Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }));
    // weather: snow, petals or leaves drifting round you
    const wn = 500, wp = new Float32Array(wn * 3);
    for (let i = 0; i < wn; i++) wp.set([(Math.random() - 0.5) * 50, Math.random() * 22, (Math.random() - 0.5) * 50], i * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    this.weather = new THREE.Points(wg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.2, transparent: true, depthWrite: false }));
    this.weather.frustumCulled = false; this.stars.frustumCulled = false;
    game.scene.add(this.sunDisc, this.moonDisc, this.stars, this.weather);
    this.hemi = game.hemi;
    this.paint(PAL.day);
  }

  paint([top, mid, bottom]) {
    const g = this.cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.5, '#' + mid.getHexString()); gr.addColorStop(1, '#' + bottom.getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
    this.tex.needsUpdate = true;
    this.g.scene.fog.color.copy(bottom);
  }

  // leaves, grass and water in the season's colours (neutral summer look outside the open world)
  applySeason(id) {
    if (this.seasonOn === id) return;
    this.seasonOn = id;
    const M = mats(), L = SEASON_LOOK[id] || SEASON_LOOK.summer;
    const set = (m, [c, e, ei]) => { m.color.set(c); m.emissive.set(e); m.emissiveIntensity = ei; };
    set(M.leaf, L.leaf);
    set(M.grass[2], L.grass);
    for (const m of new Set(M.tile)) { m.emissive.set(id === 'winter' ? '#ffffff' : '#000000'); m.emissiveIntensity = id === 'winter' ? 0.22 : 0; }
    const ice = id === 'winter';
    for (const w of [M.water, M.river]) { w.color.set(ice ? '#d6eeff' : w === M.water ? '#3aa7e0' : '#2f8fd8'); w.opacity = ice ? 0.96 : 0.86; w.roughness = ice ? 0.05 : 0.15; }
  }
  // rain, snow, petals or leaves round you
  applyWeather(id) {
    if (this.weatherOn === id) return;
    this.weatherOn = id; this.flakeOn = null;
    const W = WEATHER[id]?.fx;
    this.weatherLook = W || null;
    if (W) { const m = this.weather.material; m.color.set(W.color); m.size = W.size; this.weather.geometry.setDrawRange(0, Math.round(W.n * (this.g.fxScale ?? 1))); }
  }

  update(dt, now) {
    const g = this.g, open = g.isWorld && g.mode !== 'showroom';
    const ck = this.clock = open ? worldClock(Date.now(), this.force) : { t: 0.45, elev: 0.95, season: { id: 'summer' }, night: false, phase: 'morning' };
    this.applySeason(open ? ck.season.id : 'summer');
    this.applyWeather(open ? ck.weather?.id : 'clear');
    this.dim += ((open ? ck.weather?.dim || 0 : 0) - this.dim) * Math.min(1, dt * 0.5); // clouds come and go slowly
    // Star Town: always night
    const reg = open ? g.stage?.regionInfo?.(Math.round(g.p.z / 2), Math.round(g.p.x / 2)) : null, inStar = reg?.name === 'Star Town' || !!g.stage?.def?.night; // (and Star Sky Town, up among the stars)
    const flake = this.weatherLook?.plain ? 'none' : reg?.kind === 'town' ? reg.shape : 'sphere';
    if (flake !== this.flakeOn) {
      this.flakeOn = flake;
      const m = this.weather.material;
      m.map = flake === 'none' ? null : flakeTex(flake); m.alphaTest = flake === 'none' ? 0 : 0.35; m.needsUpdate = true;
    }
    this.dark += ((inStar ? 1 : 0) - this.dark) * Math.min(1, dt * 1.2);
    if (g.stage?.def?.night) this.dark = 1; // up in Star Sky Town it is simply night
    const e = ck.elev, dayK = smooth(0.02, 0.35, e), nightK = Math.max(smooth(0.02, -0.25, e), this.dark);
    const duskK = Math.max(0, 1 - dayK - smooth(0.02, -0.25, e)) * (1 - this.dark);
    this.darkness = Math.min(1, nightK); this.daylight = dayK * (1 - this.dark);
    const grey = C('#8d99a8');
    const pal = [0, 1, 2].map((i) => PAL.day[i].clone().lerp(grey, this.dim * 1.3).multiplyScalar(this.daylight).add(PAL.dusk[i].clone().multiplyScalar(duskK)).add(PAL.night[i].clone().multiplyScalar(this.darkness)));
    if ((this.paintT = (this.paintT || 0) - dt) <= 0) { this.paintT = 0.25; this.paint(pal); }
    // the sun crosses the sky east to west; the moon is opposite
    const th = (ck.t - 0.25) * Math.PI * 2, dir = new THREE.Vector3(Math.cos(th), Math.sin(th), -0.45).normalize();
    const cam = g.camera.position, p = g.p || { x: 0, z: 0 };
    this.sunDisc.position.copy(cam).addScaledVector(dir, 160); this.sunDisc.visible = dir.y > -0.05 && this.dark < 0.6;
    this.moonDisc.position.copy(cam).addScaledVector(dir, -160); this.moonDisc.visible = dir.y < 0.05 || this.dark > 0.4;
    if (this.dark > 0.4 && dir.y > 0) this.moonDisc.position.copy(cam).add(new THREE.Vector3(-60, 90, -110));
    this.stars.position.copy(cam); this.stars.material.opacity = this.darkness;
    this.stars.visible = this.darkness > 0.02;
    const sun = g.sun, light = dir.y > 0 && this.dark < 0.5 ? dir : dir.clone().negate();
    sun.position.set(p.x + light.x * 24, Math.max(6, light.y * 24), p.z + 12 + light.z * 8);
    sun.target.position.set(p.x, 0, p.z);
    sun.intensity = (0.7 * this.darkness + 2.15 * this.daylight + 0.9 * duskK) * (1 - this.dim); // moonlight at night; clouds dim it
    g.renderer.toneMappingExposure = 1 - 0.22 * this.darkness - 0.08 * duskK; // nights look like night, but you can still see
    sun.color.set('#9fb4ff').lerp(C('#ffb27a'), Math.min(1, duskK * 1.5 + this.daylight)).lerp(C('#fff1d6'), this.daylight);
    if (this.hemi) { this.hemi.intensity = 0.55 + 0.5 * this.daylight + 0.35 * duskK + 0.35 * this.darkness; this.hemi.color.set('#e6f4ff').lerp(C('#8fa3e8'), this.darkness * 0.7); }
    g.scene.environmentIntensity = 0.18 + 0.12 * this.daylight;
    // weather drifts down round the player
    this.weather.visible = open && !!this.weatherLook;
    if (this.weather.visible) {
      const W = this.weatherLook, a = this.weather.geometry.attributes.position, arr = a.array, n = this.weather.geometry.drawRange.count;
      this.weather.position.set(p.x, 0, p.z);
      for (let i = 0; i < Math.min(n, arr.length / 3); i++) {
        arr[i * 3 + 1] -= W.fall * dt;
        arr[i * 3] += Math.sin(now * W.sway + i) * dt * 0.6;
        if (arr[i * 3 + 1] < 0) { arr[i * 3 + 1] = 20 + Math.random() * 2; arr[i * 3] = (Math.random() - 0.5) * 50; arr[i * 3 + 2] = (Math.random() - 0.5) * 50; }
      }
      a.needsUpdate = true;
    }
  }
}
