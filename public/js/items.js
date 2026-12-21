// Items, equipment and skill levels for Shapetown (pure data).

// Equipment: one item per slot. Stats add up:
//   hp: extra max health   def: damage taken is reduced by this share   speed / jump / dmg: extra share
//   cd: skill cooldowns shorter by this share   regen: extra health per second   money: more loot (shape shards) from enemies
export const SLOTS = { head: 'Head', body: 'Body', hand: 'Hand', feet: 'Foot', belt: 'Belt' };
export const ITEMS = {
  // head
  leafcap:   { kind: 'gear', slot: 'head', name: 'Leaf cap', price: 250, hp: 15, icon: 'cap', color: '#6fbf4a', desc: '+15 max HP' },
  ironhelm:  { kind: 'gear', slot: 'head', name: 'Iron helm', price: 650, hp: 30, def: 0.1, icon: 'helm', color: '#9aa6b2', desc: '+30 max HP, 10% less damage' },
  sagehood:  { kind: 'gear', slot: 'head', name: 'Sage hood', price: 800, cd: 0.25, icon: 'hood', color: '#7b2ff7', desc: 'Skills recharge 25% faster' },
  // body
  vest:      { kind: 'gear', slot: 'body', name: 'Padded vest', price: 300, def: 0.15, icon: 'vest', color: '#c08a52', desc: '15% less damage' },
  plating:   { kind: 'gear', slot: 'body', name: 'Shape plating', price: 650, def: 0.35, speed: -0.05, icon: 'plate', color: '#3a86ff', desc: '35% less damage, 5% slower' },
  cloak:     { kind: 'gear', slot: 'body', name: 'Shadow cloak', price: 850, def: 0.2, speed: 0.1, icon: 'cloak', color: '#3c2f4a', desc: '20% less damage, 10% faster' },
  // feet
  swiftboots:  { kind: 'gear', slot: 'feet', name: 'Swift boots', price: 350, speed: 0.15, icon: 'boot', color: '#1fb5a8', desc: '15% faster' },
  springboots: { kind: 'gear', slot: 'feet', name: 'Spring boots', price: 500, jump: 0.22, icon: 'spring', color: '#ffb703', desc: 'Jump 22% higher' },
  greaves:     { kind: 'gear', slot: 'feet', name: 'Iron greaves', price: 550, hp: 20, def: 0.1, icon: 'greave', color: '#9aa6b2', desc: '+20 max HP, 10% less damage' },
  // hand
  powerring: { kind: 'gear', slot: 'hand', name: 'Power ring', price: 750, dmg: 0.2, icon: 'ring', color: '#ff5a5f', desc: '+20% damage' },
  gauntlet:  { kind: 'gear', slot: 'hand', name: 'Iron gauntlets', price: 600, hp: 10, dmg: 0.12, def: 0.05, icon: 'gauntlet', color: '#9aa6b2', desc: '+12% damage, +10 max HP, 5% less damage' },
  quickgloves:{ kind: 'gear', slot: 'hand', name: 'Quick gloves', price: 450, cd: 0.15, speed: 0.05, icon: 'glove', color: '#ff8f3f', desc: 'Skills recharge 15% faster, 5% faster' },
  // belt
  hunterbelt:{ kind: 'gear', slot: 'belt', name: "Hunter's belt", price: 400, hp: 15, money: 0.15, icon: 'belt', color: '#8b5a2b', desc: '+15 max HP, +15% more loot from enemies' },
  luckycharm:{ kind: 'gear', slot: 'belt', name: 'Lucky clover', price: 500, money: 0.35, icon: 'clover', color: '#4ade80', desc: '+35% more loot from enemies' },
  heartstone:{ kind: 'gear', slot: 'belt', name: 'Heart stone', price: 650, regen: 4, hp: 10, icon: 'heart', color: '#ff4f6d', desc: '+4 HP per second, +10 max HP' },
  // crafted at the DIY Workshop from logs and stones
  logvest:   { kind: 'gear', slot: 'body', name: 'Log armour', price: 0, def: 0.2, hp: 10, icon: 'vest', color: '#8b5a2b', desc: 'Crafted at the DIY Workshop. 20% less damage, +10 max HP', noShop: true },
  stonehelm: { kind: 'gear', slot: 'head', name: 'Stone helm', price: 0, hp: 25, def: 0.08, icon: 'helm', color: '#8f897e', desc: 'Crafted at the DIY Workshop. +25 max HP, 8% less damage', noShop: true },
  titancrown:{ kind: 'gear', slot: 'head', name: 'Titan crown', price: 0, dmg: 0.3, hp: 30, def: 0.1, cd: 0.15, icon: 'crown', color: '#ffd23f', desc: 'Dropped by the Titan. +30% damage, +30 HP, 10% less damage, faster skills', noShop: true },
  // potions
  potion:    { kind: 'use', name: 'Health potion', price: 60, heal: 50, icon: 'potion', color: '#ff4f6d', desc: 'Heal 50 HP (quick key {potion})' },
  bigpotion: { kind: 'use', name: 'Big potion', price: 150, heal: 999, icon: 'bigpotion', color: '#ff2e63', desc: 'Back to full health' },
  swiftbrew: { kind: 'use', name: 'Swift brew', price: 100, buff: 'speed', amount: 0.35, time: 30, icon: 'potion', color: '#1fb5a8', desc: '35% faster for 30 seconds' },
  powerbrew: { kind: 'use', name: 'Power brew', price: 130, buff: 'dmg', amount: 0.5, time: 30, icon: 'potion', color: '#ff8f3f', desc: '+50% damage for 30 seconds' },
  ironbrew:  { kind: 'use', name: 'Iron brew', price: 130, buff: 'def', amount: 0.4, time: 30, icon: 'potion', color: '#9aa6b2', desc: '40% less damage for 30 seconds' },
  // items
  bomb:      { kind: 'use', name: 'Bomb', price: 80, icon: 'bomb', color: '#2b2f3a', desc: 'Throw it at your aim ({bomb}): 70 damage blast' },
  tome:      { kind: 'use', name: 'Skill tome', price: 700, icon: 'tome', color: '#7b2ff7', desc: '+1 skill point to level up a shape skill' },
  // materials: picked up in the wild, used for bridges and errands
  log:       { kind: 'mat', name: 'Log', price: 0, icon: 'log', color: '#8b5a2b', desc: 'From a chopped tree. Build a bridge with it (E at a river), craft with it at the DIY Workshop, or sell it at the Shape Mart', sell: 8, noShop: true },
  stone:     { kind: 'mat', name: 'Stone', price: 0, icon: 'stone', color: '#8f897e', desc: 'From a broken boulder. Build a bridge with it (E at a river), craft with it at the DIY Workshop, or sell it at the Shape Mart', sell: 8, noShop: true },
  shard:     { kind: 'mat', name: 'Shape shard', price: 0, sell: 15, icon: 'shard', color: '#9b5de5', desc: 'Dropped by defeated enemies. Sell it at the Shape Mart for $15', noShop: true },
  ammo:      { kind: 'now', name: 'Energy pack', price: 150, icon: 'ammo', color: '#c9a227', desc: 'Refill the energy of every power you own' },
};
export const SHOP_TABS = {
  weapons: { label: 'Powers', ids: ['shotgun', 'rifle', 'sniper', 'ammo'] },
  gear: { label: 'Equipment', ids: ['leafcap', 'ironhelm', 'sagehood', 'vest', 'plating', 'cloak', 'powerring', 'gauntlet', 'quickgloves', 'swiftboots', 'springboots', 'greaves', 'hunterbelt', 'luckycharm', 'heartstone'] },
  potions: { label: 'Potions', ids: ['potion', 'bigpotion', 'swiftbrew', 'powerbrew', 'ironbrew'] },
  items: { label: 'Items', ids: ['bomb', 'tome'] },
};

// ---------- characters ----------
// In Shapetown you play one character for the whole adventure. Each has a nature (built-in strengths
// and weaknesses) and a skill tree: its own skill (levels 1-3) plus two branches of perks.
// Perks use the same stats as equipment. Nodes in a branch unlock in order; the last one costs 2 points.
// every nature has an upside and a downside, so the six shapes are even (traits.js adds season, time and land)
export const NATURES = {
  cube:   { name: 'Sturdy', desc: 'Tough and heavy: +30 max HP, 10% less damage, but 8% slower', hp: 30, def: 0.1, speed: -0.08 },
  sphere: { name: 'Nimble', desc: 'Quick and bouncy: 15% faster, jumps 10% higher, but −15 max HP', speed: 0.15, jump: 0.1, hp: -15 },
  prism:  { name: 'Sharp', desc: 'Hits hard but is fragile: +15% damage, but −15 max HP', dmg: 0.15, hp: -15 },
  star:   { name: 'Lucky', desc: 'Fortune follows it: +25% loot, skills recharge 10% faster, but −10 max HP', money: 0.25, cd: 0.1, hp: -10 },
  hex:    { name: 'Steady', desc: 'Calm and enduring: +20 max HP, heals 2 HP a second, but 8% slower', hp: 20, regen: 2, speed: -0.08 },
  gem:    { name: 'Bright mind', desc: 'Clever and light: skills recharge 20% faster, jumps 10% higher, but −15 max HP', cd: 0.2, jump: 0.1, hp: -15 },
};
const node = (id, name, cost, desc, mods) => ({ id, name, cost, desc, ...mods });
export const TREES = {
  cube: [
    { name: 'Bulwark', nodes: [node('cube.a1', 'Thick walls', 1, '+20 max HP', { hp: 20 }), node('cube.a2', 'Iron core', 1, '10% less damage', { def: 0.1 }), node('cube.a3', 'Fortress', 2, '+30 max HP, 10% less damage', { hp: 30, def: 0.1 })] },
    { name: 'Rampage', nodes: [node('cube.b1', 'Heavy fists', 1, '+10% damage', { dmg: 0.1 }), node('cube.b2', 'Momentum', 1, '8% faster', { speed: 0.08 }), node('cube.b3', 'Wrecking block', 2, '+15% damage, +2 HP a second', { dmg: 0.15, regen: 2 })] },
  ],
  sphere: [
    { name: 'Rolling', nodes: [node('sphere.a1', 'Smooth roll', 1, '8% faster', { speed: 0.08 }), node('sphere.a2', 'Bounce', 1, 'Jump 12% higher', { jump: 0.12 }), node('sphere.a3', 'Pinball', 2, '10% faster, skills recharge 10% faster', { speed: 0.1, cd: 0.1 })] },
    { name: 'Trickster', nodes: [node('sphere.b1', 'Lucky bounce', 1, '+15% loot', { money: 0.15 }), node('sphere.b2', 'Quick wits', 1, 'Skills recharge 15% faster', { cd: 0.15 }), node('sphere.b3', 'Ricochet', 2, '+15% damage, +15 max HP', { dmg: 0.15, hp: 15 })] },
  ],
  prism: [
    { name: 'Edge', nodes: [node('prism.a1', 'Honed', 1, '+10% damage', { dmg: 0.1 }), node('prism.a2', 'Piercing', 1, '+10% damage', { dmg: 0.1 }), node('prism.a3', 'Shard storm', 2, '+15% damage, skills recharge 10% faster', { dmg: 0.15, cd: 0.1 })] },
    { name: 'Facets', nodes: [node('prism.b1', 'Reflective', 1, '8% less damage', { def: 0.08 }), node('prism.b2', 'Hardened', 1, '+20 max HP', { hp: 20 }), node('prism.b3', 'Crystal heart', 2, 'Heal 3 HP a second, +10 max HP', { regen: 3, hp: 10 })] },
  ],
  star: [
    { name: 'Twinkle', nodes: [node('star.a1', 'Shooting star', 1, '10% faster', { speed: 0.1 }), node('star.a2', 'Starlight', 1, 'Skills recharge 15% faster', { cd: 0.15 }), node('star.a3', 'Supernova', 2, '+20% damage', { dmg: 0.2 })] },
    { name: 'Fortune', nodes: [node('star.b1', 'Gold dust', 1, '+20% loot', { money: 0.2 }), node('star.b2', 'Wish', 1, '+20 max HP', { hp: 20 }), node('star.b3', 'Jackpot', 2, '+30% loot, jump 10% higher', { money: 0.3, jump: 0.1 })] },
  ],
  hex: [
    { name: 'Guardian', nodes: [node('hex.a1', 'Plating', 1, '10% less damage', { def: 0.1 }), node('hex.a2', 'Bastion', 1, '+25 max HP', { hp: 25 }), node('hex.a3', 'Aegis', 2, '15% less damage, skills recharge 10% faster', { def: 0.15, cd: 0.1 })] },
    { name: 'Hive', nodes: [node('hex.b1', 'Honey', 1, 'Heal 2 HP a second', { regen: 2 }), node('hex.b2', 'Swarm', 1, '+10% damage', { dmg: 0.1 }), node('hex.b3', 'Royal jelly', 2, 'Heal 3 HP a second, 10% faster', { regen: 3, speed: 0.1 })] },
  ],
  gem: [
    { name: 'Focus', nodes: [node('gem.a1', 'Clarity', 1, 'Skills recharge 10% faster', { cd: 0.1 }), node('gem.a2', 'Glint', 1, '+12% damage', { dmg: 0.12 }), node('gem.a3', 'Brilliance', 2, 'Skills recharge 15% faster, +10% damage', { cd: 0.15, dmg: 0.1 })] },
    { name: 'Lightfoot', nodes: [node('gem.b1', 'Sparkle step', 1, '10% faster', { speed: 0.1 }), node('gem.b2', 'Float', 1, 'Jump 15% higher', { jump: 0.15 }), node('gem.b3', 'Radiance', 2, '+25 max HP, heal 2 HP a second', { hp: 25, regen: 2 })] },
  ],
};
export const PERKS = Object.fromEntries(Object.values(TREES).flatMap((t) => t.flatMap((b) => b.nodes)).map((n) => [n.id, n]));
// points a character has spent: skill levels plus perks
export const spentOn = (shape, skillLv, perks) =>
  ((skillLv?.[shape] || 1) >= 2 ? 1 : 0) + ((skillLv?.[shape] || 1) >= 3 ? 2 : 0) +
  [...(perks || [])].filter((id) => id.startsWith(shape + '.')).reduce((a, id) => a + (PERKS[id]?.cost || 0), 0);

// Each shape skill has three levels. Level 2 costs 1 skill point, level 3 costs 2 more.
export const SKILL_LEVELS = {
  cube:   ['Shockwave pushes enemies back (12 damage)', 'Stronger shockwave: 28 damage and stuns for 1.5 s', 'Quake: a 360° shockwave, 45 damage, wider, stuns for 2 s'],
  sphere: ['Roll at top speed and fit under low bars', 'Slide attack: hit enemies for 35 as you roll', 'Fire slide: leave a burning trail that scorches enemies around it'],
  prism:  ['6 spikes, 18 damage each', '10 spikes, 28 damage each', '16 exploding spikes, 34 damage plus a blast'],
  star:   ['Spin: 30 damage around you, swats shots away', 'Longer spin, 45 damage, wider', 'Spin, then throw 6 star blades outward (30 each)'],
  hex:    ['Shield for 2 seconds', 'Shield for 3 seconds and reflect shots back', 'Shield for 4 seconds, heal 25, then burst for 40 damage'],
  gem:    ['Blink 4 cells ahead (across sinkholes)', 'Blink 5 cells and burst for 30 where you land', 'Blink 6 cells and leave an exploding afterimage (45)'],
};
export const upgradeCost = (lv) => (lv === 1 ? 1 : lv === 2 ? 2 : Infinity);
export const spentPoints = (levels) => Object.values(levels).reduce((a, lv) => a + (lv >= 2 ? 1 : 0) + (lv >= 3 ? 2 : 0), 0);

// small inline icons (SVG) for skills, powers and items
const svg = (body, color = 'currentColor') => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="${color}" stroke="none">${body}</svg>`;
export const SKILL_ICONS = {
  cube: svg('<rect x="9" y="9" width="14" height="14" rx="2"/><path d="M2 16h4M26 16h4M16 2v4M16 26v4M5 5l3 3M24 24l3 3M27 5l-3 3M5 27l3-3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  sphere: svg('<circle cx="19" cy="16" r="9"/><path d="M2 12h7M1 17h6M3 22h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  prism: svg('<path d="M16 9l6 11H10z"/><path d="M16 1l2 5h-4zM16 31l-2-5h4zM1 16l5-2v4zM31 16l-5 2v-4zM5 5l5 2-3 3zM27 27l-5-2 3-3zM27 5l-2 5-3-3zM5 27l2-5 3 3z"/>'),
  star: svg('<path d="M16 6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L16 21l-5.9 3 1.2-6.5-4.8-4.6 6.6-.9z"/><path d="M4 10a13 13 0 0 1 6-6M28 22a13 13 0 0 1-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  hex: svg('<path d="M16 2l13.3 9.7-5.1 15.6H7.8L2.7 11.7z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M16 10l6.7 4.9-2.6 7.8h-8.2l-2.6-7.8z"/>'), // pentagon shield
  gem: svg('<path d="M16 3l7 13-7 13-7-13z"/><path d="M26 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM6 21l.8 2 2 .8-2 .8L6 27l-.8-2.4-2-.8 2-.8z"/>'),
};
// powers are shapes, so their icons are too
export const WEAPON_ICONS = {
  knife: svg('<path d="M4 25l5-10 5 10z"/><path d="M12 19l5-10 5 10z" opacity=".75"/><path d="M20 13l5-10 5 10z" opacity=".5"/><path d="M3 29a26 26 0 0 1 26-26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>'),
  pistol: svg('<rect x="15" y="9" width="14" height="14" rx="2.5"/><path d="M2 12h9M4 16h8M2 20h9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  shotgun: svg('<path d="M18 4l6 9H12z"/><path d="M22 12l7 8h-11z" opacity=".8"/><path d="M14 20l6 9H8z" opacity=".65"/><path d="M2 16h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  rifle: svg('<path d="M22 6l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z"/><path d="M10 15l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" opacity=".65"/>'),
  sniper: svg('<path d="M2 16l14-6 14 6-14 6z"/><path d="M16 10v12" stroke="#fff" stroke-opacity=".4" stroke-width="1.5"/>'),
};
export const ITEM_ICONS = {
  cap: svg('<path d="M5 20a11 11 0 0 1 22 0z"/><path d="M3 20h26v3H3z"/>'),
  helm: svg('<path d="M6 18a10 10 0 0 1 20 0v8h-6v-6h-8v6H6z"/>'),
  hood: svg('<path d="M16 3c7 4 10 11 10 23H6C6 14 9 7 16 3z"/><circle cx="16" cy="18" r="4" fill="#fff" opacity=".5"/>'),
  vest: svg('<path d="M10 4l6 4 6-4 5 5-3 4v15H8V13L5 9z"/>'),
  plate: svg('<path d="M16 3l11 4v9c0 7-5 11-11 13C10 27 5 23 5 16V7z"/>'),
  cloak: svg('<path d="M16 3c-3 0-5 3-5 6L5 29h22L21 9c0-3-2-6-5-6z"/>'),
  boot: svg('<path d="M9 3h9v15l9 5v6H7z"/>'),
  spring: svg('<path d="M9 3h9v12l7 4v4H7z"/><path d="M8 25h16M10 28h12" stroke="currentColor" stroke-width="2"/>'),
  greave: svg('<path d="M10 3h11v14l6 5v7H8V17z"/>'),
  gauntlet: svg('<path d="M8 14V7a2 2 0 0 1 4 0v5h1V5a2 2 0 0 1 4 0v7h1V6a2 2 0 0 1 4 0v8l3-2a2 2 0 0 1 3 3l-6 8v6H9v-6z"/>'),
  glove: svg('<path d="M9 16V8a2 2 0 0 1 4 0v6h1V6a2 2 0 0 1 4 0v8h1V8a2 2 0 0 1 4 0v10c0 6-3 10-8 10s-9-4-9-8v-4z"/>'),
  belt: svg('<rect x="2" y="12" width="28" height="8" rx="2"/><rect x="12" y="10" width="8" height="12" rx="2" fill="none" stroke="#fff" stroke-width="2.4"/>'),
  ring: svg('<circle cx="16" cy="19" r="9" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M16 3l4 5-4 4-4-4z"/>'),
  clover: svg('<circle cx="11" cy="11" r="6"/><circle cx="21" cy="11" r="6"/><circle cx="11" cy="21" r="6"/><circle cx="21" cy="21" r="6"/>'),
  heart: svg('<path d="M16 28S3 20 3 11a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 9-13 17-13 17z"/>'),
  crown: svg('<path d="M3 24L5 8l6 7 5-10 5 10 6-7 2 16z"/>'),
  potion: svg('<path d="M12 3h8v3h-1v5l7 9a6 6 0 0 1-5 9H11a6 6 0 0 1-5-9l7-9V6h-1z"/>'),
  bigpotion: svg('<path d="M11 2h10v3h-2v4l8 9a8 8 0 0 1-6 12H11a8 8 0 0 1-6-12l8-9V5h-2z"/>'),
  bomb: svg('<circle cx="14" cy="19" r="10"/><path d="M20 10l4-4M24 6l3-1M24 6l1-3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  tome: svg('<path d="M6 4h17a3 3 0 0 1 3 3v21H9a3 3 0 0 1-3-3z"/><path d="M16 9l1.5 3 3.3.5-2.4 2.3.6 3.2-3-1.5-3 1.5.6-3.2-2.4-2.3 3.3-.5z" fill="#fff"/>'),
  bag: svg('<path d="M11 9a5 5 0 0 1 10 0v2h-2V9a3 3 0 0 0-6 0v2h-2z"/><path d="M6 11h20l-2 17H8z"/>'),
  log: svg('<rect x="4" y="11" width="22" height="10" rx="5"/><ellipse cx="26" cy="16" rx="3.5" ry="5" fill="#d9a66b"/><path d="M26 14.5a1.5 1.5 0 1 1 0 3" stroke="#8b5a2b" stroke-width="1.2" fill="none"/>'),
  stone: svg('<path d="M5 22l3-9 7-4 8 2 4 8-3 6-10 1z"/><path d="M11 13l4 3 6-2" stroke="#fff" stroke-opacity=".35" stroke-width="1.5" fill="none"/>'),
  ammo: svg('<path d="M18 2L6 18h8l-2 12 12-16h-8z"/>'),
  shard: svg('<path d="M16 2l8 10-8 18-8-18z"/><path d="M16 2l-3 10h6z" fill="#fff" opacity=".4"/>'),
};

// Pets: little shapes that follow you around and fetch gems. Each one is earned, never bought.
// w(sv): has this save earned it? (sv is the world save: sv.stats holds the counters)
const cup = (id) => (sv) => !!sv.stats?.courses?.[id]?.won;
export const PETS = [
  { id: 'cubby', name: 'Cubby', shape: 'cube', color: '#ff5a5f', how: 'Win the Hedge Circuit race', w: cup('square') },
  { id: 'bubbles', name: 'Bubbles', shape: 'sphere', color: '#4cc3ff', how: 'Win the Splash Loop race', w: cup('circle') },
  { id: 'tritri', name: 'Tri-Tri', shape: 'prism', color: '#ffb703', how: 'Win the Dune Dash race', w: cup('triangle') },
  { id: 'sparkle', name: 'Sparkle', shape: 'star', color: '#ff4fa3', how: 'Win the Spike Star race', w: cup('star') },
  { id: 'honeybit', name: 'Honeybit', shape: 'hex', color: '#f3a712', how: 'Win the Hive Hop race', w: cup('hex') },
  { id: 'glint', name: 'Glint', shape: 'gem', color: '#9b5de5', how: 'Win the Crystal Mine race', w: cup('gem') },
  { id: 'cartie', name: 'Cartie', shape: 'cube', color: '#8ac926', finish: 'gloss', how: 'Finish 3 Mart Sweeps', w: (sv) => (sv.stats?.sweeps || 0) >= 3 },
  { id: 'rainbow', name: 'Rainbow', shape: 'sphere', color: '#ff5a5f', color2: '#ffd23f', color3: '#3a86ff', mix: 3, how: 'Visit the four shape towns', w: (sv) => ['Square Town', 'Circle Town', 'Triangle Town', 'Star Town'].every((t) => (sv.visited || []).includes(t)) },
  { id: 'goldie', name: 'Goldie', shape: 'star', color: '#ffd23f', finish: 'metal', how: 'Win the four race courses', w: (sv) => ['square', 'circle', 'triangle', 'star'].every((id) => sv.stats?.courses?.[id]?.won) },
  { id: 'peaky', name: 'Peaky', shape: 'prism', color: '#e8f1ff', color2: '#7fb8ff', mix: 2, how: 'Climb to the top of Shape Peak', w: (sv) => (sv.stats?.summits || 0) >= 1 },
  { id: 'pally', name: 'Pally', shape: 'hex', color: '#ff8fa3', color2: '#ffd23f', mix: 2, how: 'Complete a team mission with friends', w: (sv) => (sv.stats?.missions || 0) >= 1 },
  { id: 'hopper', name: 'Hopper', shape: 'sphere', color: '#ff6a1a', color2: '#ffd23f', mix: 2, how: 'Beat Lava Leap', w: (sv) => (sv.stats?.worlds?.lava || 0) >= 1 },
  { id: 'titanjr', name: 'Titan Jr', shape: 'cube', color: '#5a5f73', finish: 'metal', how: 'Defeat the Titan', w: (sv) => (sv.stats?.titan || 0) >= 1 },
];
export const PET = Object.fromEntries(PETS.map((p) => [p.id, p]));

// ---------- your own look, car and home ----------
// Outfits are just for looks (no stats): one per spot, sold in the Outfits aisle of the Shape Mart.
// A hat covers the helmet you wear (the helmet still protects you).
export const WEAR_SLOTS = { hat: 'Hat', face: 'Face', neck: 'Neck', back: 'Back' };
export const OUTFITS = {
  tophat:     { slot: 'hat', name: 'Top hat', price: 220, color: '#22252b', icon: '🎩', desc: 'Very fancy. Tip it to your neighbours' },
  partyhat:   { slot: 'hat', name: 'Party hat', price: 120, color: '#ff4fa3', icon: '🥳', desc: 'Every day is a party' },
  beanie:     { slot: 'hat', name: 'Bobble beanie', price: 150, color: '#3a86ff', icon: '🧶', desc: 'Warm and woolly, great in winter' },
  sunhat:     { slot: 'hat', name: 'Straw sun hat', price: 180, color: '#e9c46a', icon: '👒', desc: 'Keeps the summer sun off' },
  flowercrown:{ slot: 'hat', name: 'Flower crown', price: 240, color: '#8ac926', icon: '🌸', desc: 'Picked fresh every spring' },
  ranchhat:   { slot: 'hat', name: 'Ranch hat', price: 260, color: '#9c6644', icon: '🤠', desc: 'Howdy, neighbour' },
  shades:     { slot: 'face', name: 'Cool shades', price: 160, color: '#16181d', icon: '🕶️', desc: 'Too cool for the sun' },
  specs:      { slot: 'face', name: 'Round specs', price: 120, color: '#c9a227', icon: '👓', desc: 'Look clever, feel clever' },
  heromask:   { slot: 'face', name: 'Hero mask', price: 200, color: '#9b5de5', icon: '🦸', desc: 'Nobody will know it is you' },
  bowtie:     { slot: 'neck', name: 'Bow tie', price: 100, color: '#e63946', icon: '🎀', desc: 'Dressed up for the town party' },
  scarf:      { slot: 'neck', name: 'Cosy scarf', price: 140, color: '#ff8c42', icon: '🧣', desc: 'Long, stripy and warm' },
  goldchain:  { slot: 'neck', name: 'Gold chain', price: 380, color: '#ffd23f', icon: '📿', desc: 'Shiny! With a little star on it' },
  backpack:   { slot: 'back', name: 'Backpack', price: 180, color: '#1fb5a8', icon: '🎒', desc: 'Room for snacks' },
  herocape:   { slot: 'back', name: 'Hero cape', price: 280, color: '#d62828', icon: '🦸', desc: 'Flaps nicely when you run' },
  wings:      { slot: 'back', name: 'Fairy wings', price: 450, color: '#bde0fe', icon: '🧚', desc: 'They shimmer (you still cannot fly)' },
};

// Cars, sold at the Car Show in every town. Get in and out with {car}. Faster than running, but cars can't swim.
export const CARS = {
  cruiser: { name: 'Cube Cruiser', price: 1500, speed: 1.6, color: '#3a86ff', icon: '🚙', desc: 'A boxy jeep. Sturdy, simple, gets you there' },
  buggy:   { name: 'Bubble Buggy', price: 2600, speed: 1.85, color: '#1fb5a8', icon: '🫧', desc: 'A round little buggy that bounces over bumps' },
  wedge:   { name: 'Wedge Racer', price: 4200, speed: 2.1, color: '#ff8c42', icon: '🏎️', desc: 'A pointy sports car with a spoiler' },
  rocket:  { name: 'Star Rocket', price: 6500, speed: 2.4, color: '#9b5de5', icon: '🚀', desc: 'A kart with star fins and rocket flames. The fastest' },
};

// Homes, sold at the Property office. You get a house of your own in your town, with your name on it.
// A bigger home trades in the one you have for half of what you paid.
export const HOMES = {
  cottage: { tier: 1, name: 'Cosy cottage', price: 1800, icon: '🏠', desc: 'One room with a bed, a table, a rug and a plant' },
  family:  { tier: 2, name: 'Family house', price: 4500, icon: '🏡', desc: 'Bigger: a sofa, a TV, a bookcase, a kitchen and more plants' },
  villa:   { tier: 3, name: 'Dream villa', price: 9000, icon: '🏰', desc: 'The biggest: a piano, a fountain, a gold bed and a games corner' },
};

// what the Shape Mart pays when you sell something: its own sell price, or half of what it costs
export const sellPrice = (id, table) => { const it = (table || ITEMS)[id]; return it ? (it.sell ?? Math.floor((it.price || 0) / 2)) : 0; };
