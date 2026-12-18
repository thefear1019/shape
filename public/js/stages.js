// Levels: pure data + parsing. No three.js here: the server imports this file too.
//
// Map legend (one character = one 2x2 cell, row 0 is the far/north edge):
//   #  hedge wall          .  grass        ,  stone path      (space) open sky: you fall
//   S  start               F  exit portal  C  checkpoint flag  *  gem
//   c o p s h g  shape gates: cube, ball (sphere), prism, star, hex, gem
//   B  button (stays pressed) -> opens every D door
//   P  pressure plate (held by a crate or a player) -> opens H doors while held
//   X  crate: push it by walking into it; push it into a hole to make a bridge
//   ^  spikes (go up and down)   M  boulder rolling left-right   N  boulder rolling up-down
// Shapetown terrain:
//   v  low ledge (jump up)   u  high ground (double or high jump)   m  mountain   t  tunnel under a mountain
//   w  river (it sweeps you back; build a bridge)   r  boulder (break it)   x  cracked wall (rush or smash it)
//   q  secret passage: looks like a hedge, but you can walk through
// (Doors open from their nearest button/plate, so one map can hold several puzzles.)
// Each level map is checked by a solver to be finishable with every gem reachable.

export const SHAPES = ['cube', 'sphere', 'prism', 'star', 'hex', 'gem'];
export const CELL = 2;
export const SHRINES = { 1: 'sphere', 2: 'prism', 3: 'star', 4: 'hex', 5: 'gem' };
const GATE_SHAPE = { c: 'cube', o: 'sphere', p: 'prism', s: 'star', h: 'hex', g: 'gem' };
export const SOLID = new Set(['#', 'T', 'R', '~', 'n', 'm', 'r', 'x', 'Z', 'L', 'j']); // you can't walk into these (r, x and T can be broken)
// Shapetown terrain: raised ground you jump up onto (height in world units; a cell is 2 wide)
export const HEIGHT = { v: 0.8, u: 1.6 };
// Shapetown keys: each shrine holds one, and a key opens the locked gates of its colour.
// (Wooden 'c' gates are always open there; the arena levels still use shape gates.)
export const KEYS = {
  1: { gate: 'o', name: 'Blue key', color: '#3a86ff' },
  2: { gate: 'p', name: 'Green key', color: '#2fbf71' },
  3: { gate: 's', name: 'Gold key', color: '#ffc93c' },
  4: { gate: 'h', name: 'Purple key', color: '#9b5de5' },
  5: { gate: 'g', name: 'Red key', color: '#ff5a5f' },
};
export const KEY_FOR = Object.fromEntries(Object.entries(KEYS).map(([id, k]) => [k.gate, id])); // gate char -> shrine id
// Moves every character learns as its explorer level goes up
export const MOVES = [
  { id: 'jump', lv: 1, name: 'Jump', desc: 'Hop over gaps and onto low ledges' },
  { id: 'run', lv: 1, name: 'Run', desc: 'Hold Shift (or push the stick all the way) to run; run + jump is a long jump' },
  { id: 'double', lv: 2, name: 'Double jump', desc: 'Jump again in the air to reach high ground' },
  { id: 'slide', lv: 3, name: 'Slide & pound', desc: 'Crouch to slide crush, or crouch in the air to ground pound' },
  { id: 'high', lv: 4, name: 'High jump', desc: 'Every jump goes 35% higher' },
  { id: 'rush', lv: 5, name: 'Rush', desc: 'Crouch while running to rush: it smashes through cracked walls' },
  { id: 'smash', lv: 6, name: 'Break rocks', desc: 'Smash boulders (E, or slide into them) and pick up the stones' },
  { id: 'chop', lv: 7, name: 'Cut trees', desc: 'Chop trees (E) and pick up the logs' },
];
export const WALL = '#';

// Small seeded PRNG (used for music and decoration).
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STAGES = [
  {
    name: "Meadow Gates", blurb: "Walk anywhere. Morph to slip through the shape gates.", par: 40, seed: 7,
    map: [
      "#########",
      "#...F...#",
      "#*.....*#",
      "####p####",
      "#*.....*#",
      "#.##.##.#",
      "#.#*.*#.#",
      "#.##o##.#",
      "#.......#",
      "####c####",
      "#.......#",
      "#*..S..*#",
      "#########",
    ],
  },
  {
    name: "Hop Across", blurb: "Jump the gaps (Space). Flags save your spot.", par: 45, seed: 21,
    map: [
      "###########",
      "#*...F...*#",
      "#.........#",
      "#####h#####",
      "#,,,,,,,,,#",
      "#  ,   ,  #",
      "#,,,,*,,,,#",
      "#####s#####",
      "#....C....#",
      "#.  .  . .#",
      "#..*...*..#",
      "#.........#",
      "#....S....#",
      "###########",
    ],
  },
  {
    name: "Switchback", blurb: "Press the button to open the far door. Mind the spikes.", par: 60, seed: 33,
    map: [
      "#############",
      "#...D..F..*.#",
      "#...#########",
      "#^^^#*..B...#",
      "#^^^#...^...#",
      "#...###g###.#",
      "#...#.......#",
      "#...#.......#",
      "#...c...^^^.#",
      "#.S.#..*....#",
      "#############",
    ],
  },
  {
    name: "Crate Garden", blurb: "Push crates into holes to make bridges, or onto plates to hold doors.", par: 60, seed: 45,
    map: [
      "#############",
      "#*...F......#",
      "#...........#",
      "######H######",
      "#.....,.....#",
      "#.X...P..*..#",
      "#...........#",
      "#####...#####",
      "#####   #####",
      "#####   #####",
      "#.....X.....#",
      "#...........#",
      "#.*...S.....#",
      "#############",
    ],
  },
  {
    name: "Rolling Ruins", blurb: "Dodge the rolling boulders and time the spikes.", par: 55, seed: 58,
    map: [
      "###############",
      "#*....F......*#",
      "#.............#",
      "#######o#######",
      "#M............#",
      "#......*......#",
      "#............M#",
      "#######s#######",
      "#.....,C,.....#",
      "#..^^^,,,^^^..#",
      "#.....,,,...N.#",
      "#.....,,,.....#",
      "#*....,S,....*#",
      "###############",
    ],
  },
  {
    name: "Sky Citadel", blurb: "Every trick at once. Teams can hold plates for each other.", par: 90, seed: 91,
    map: [
      "#################",
      "#*.....F.......*#",
      "#...............#",
      "########g########",
      "#M..............#",
      "#.......*......M#",
      "####h######D#####",
      "#.....#.........#",
      "#.^^^.#.X..*....#",
      "#.....#.........#",
      "#.....#  .....B.#",
      "###s###  .......#",
      "#.....#  .......#",
      "#.*...#.........#",
      "#.....#....X....#",
      "##c####.........#",
      "#.......C.......#",
      "#P..*..S........#",
      "##H##############",
      "#*..............#",
      "#################",
    ],
  },
];

export function buildStage(i) { return parseMap(STAGES[i], i); }
export function buildWorld() { return parseMap(WORLD, -1); }

// Turns a text map into lists of things. Doors link to their nearest button (D)
// or pressure plate (H), so a big map can hold several separate puzzles.
export function parseMap(d, index) {
  const rows = d.map, H = rows.length, W = rows[0].length;
  const at = (r, c) => (r >= 0 && r < H && c >= 0 && c < W ? rows[r][c] : ' ');
  const st = { index, def: d, W, H, at, start: null, finish: [], gates: [], doors: [], holds: [], buttons: [],
    plates: [], crates: [], gems: [], checks: [], spikes: [], movers: [], shrines: [], npcs: [], houses: [], doorAt: new Map(),
    starDoors: [], bars: [], chests: [], secrets: [] };
  const roll = (ch) => !SOLID.has(ch) && ch !== ' ' && !GATE_SHAPE[ch] && ch !== 'D' && ch !== 'H' && ch !== 'Y' && ch !== '=';
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(r, c), cell = { r, c };
    if (GATE_SHAPE[ch] || ch === 'D' || ch === 'H' || ch === 'Y' || ch === '=') {
      // walls north and south -> you walk through east-west ("x"), otherwise north-south ("z")
      cell.axis = SOLID.has(at(r - 1, c)) && SOLID.has(at(r + 1, c)) ? 'x' : 'z';
    }
    if (GATE_SHAPE[ch]) st.gates.push({ ...cell, shape: GATE_SHAPE[ch] });
    else if (ch === 'S') st.start = cell;
    else if (ch === 'F') st.finish.push(cell);
    else if (ch === 'D') st.doors.push(cell);
    else if (ch === 'H') st.holds.push(cell);
    else if (ch === 'B') st.buttons.push(cell);
    else if (ch === 'P') st.plates.push(cell);
    else if (ch === 'X') st.crates.push(cell);
    else if (ch === '*') st.gems.push(cell);
    else if (ch === 'C') st.checks.push(cell);
    else if (ch === '^') st.spikes.push(cell);
    else if (ch === 'n') {
      const info = d.npcs?.[r + ',' + c], lines = Array.isArray(info) ? info : info?.lines;
      st.npcs.push({ ...cell, id: info?.id || r + ',' + c, name: info?.name || 'Villager', lines: lines || ['Hello!'],
        shape: info?.shape, color: info?.color, buddy: !!info?.buddy });
    }
    else if (ch === 'R') st.houses.push(cell);
    else if (ch === 'Y') st.starDoors.push(cell);
    else if (ch === '=') st.bars.push(cell);
    else if (ch === '$') st.chests.push(cell);
    else if (ch === 'q') st.secrets.push(cell);
    else if (ch === 'K') st.boss = cell;
    else if (SHRINES[ch]) st.shrines.push({ ...cell, id: ch, shape: SHRINES[ch] });
    else if (ch === 'M' || ch === 'N') {
      const [dr, dc] = ch === 'M' ? [0, 1] : [1, 0];
      let a = 0, b = 0;
      while (roll(at(r - dr * (a + 1), c - dc * (a + 1)))) a++;
      while (roll(at(r + dr * (b + 1), c + dc * (b + 1)))) b++;
      st.movers.push({ ...cell, axis: ch === 'M' ? 'x' : 'z', from: -a, to: b });
    }
  }
  const nearest = (list, cell) => list.reduce((best, x) =>
    (!best || Math.abs(x.r - cell.r) + Math.abs(x.c - cell.c) < Math.abs(best.r - cell.r) + Math.abs(best.c - cell.c) ? x : best), null);
  for (const dr of st.doors) { const b = nearest(st.buttons, dr); dr.link = b ? b.r + ',' + b.c : null; dr.kind = 'D'; st.doorAt.set(dr.r + ',' + dr.c, dr); }
  for (const dr of st.holds) { const p = nearest(st.plates, dr); dr.link = p ? p.r + ',' + p.c : null; dr.kind = 'H'; st.doorAt.set(dr.r + ',' + dr.c, dr); }
  // ground height: raised terrain, and things standing on it (a gem between two high cells is up there too)
  const raw = (r, c) => HEIGHT[at(r, c)] || 0;
  const hs = new Map();
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    let h = raw(r, c);
    if (!h && !TERRAIN.has(at(r, c))) {
      const a = raw(r, c - 1), b = raw(r, c + 1), u = raw(r - 1, c), v = raw(r + 1, c);
      h = a && a === b ? a : u && u === v ? u : 0;
    }
    if (h) hs.set(r * 4096 + c, h);
  }
  st.height = (r, c) => hs.get(r * 4096 + c) || 0;
  st.regionInfo = (r, c) => d.regions?.find((g) => r >= g.r0 && r <= g.r1 && c >= g.c0 && c <= g.c1) || null;
  st.regionAt = (r, c) => st.regionInfo(r, c)?.name || null;
  st.townShape = (r, c) => { const g = st.regionInfo(r, c); return g?.kind === 'town' ? g.shape : null; };
  return st;
}

// Stars: 1 for finishing, +1 for every gem, +1 for beating par.
export function starsFor(i, time, gems, total) {
  return 1 + (gems >= total ? 1 : 0) + (time <= STAGES[i].par ? 1 : 0);
}

// Fastest believable time (the server rejects anything quicker).
export function minTime(i) { return STAGES[i].par * 0.12; }

// ---------- Shapetown: the open world ----------
// Six towns, one for every shape, each built out of its own shape. Between them lie the outskirts
// (Shape Race, the DIY Workshop, the Shape Supermarket) and three wild areas with enemies.
// The map is generated from a 4 x 3 grid of areas joined by stone bridges.
// Extra legend:  Z giant statue of the town's shape (2x2)   L supermarket shelf   j workbench
export const TOWNS = {
  cube:   { name: 'Square Town',   color: '#ff5a5f', mayor: 'bloop' },
  sphere: { name: 'Circle Town',   color: '#1fb5a8', mayor: 'orbit' },
  prism:  { name: 'Triangle Town', color: '#ffb703', mayor: 'tri' },
  star:   { name: 'Star Town',     color: '#ff4fa3', mayor: 'nova' },
  hex:    { name: 'Hex Town',      color: '#3a86ff', mayor: 'honey' },
  gem:    { name: 'Gem Town',      color: '#8ac926', mayor: 'jewel' },
};
export const TOWN_OF = Object.fromEntries(Object.entries(TOWNS).map(([s, t]) => [t.name, s])); // town name -> shape
const SW = 32, SH = 28, GAP = 6;
const LAYOUT = [
  ['town:star', 'woods', 'mountains', 'town:hex'],
  ['town:sphere', 'race', 'market', 'town:prism'],
  ['town:cube', 'workshop', 'ember', 'town:gem'],
];
const AREA_NAMES = { woods: 'Whisper Woods', mountains: 'Misty Mountains', race: 'Shape Race', market: 'Shape Supermarket', workshop: 'DIY Workshop', ember: 'Ember Fields' };

// villagers of each town: [id, name, lines]; the first one is the mayor
const TOWN_FOLK = {
  cube: [
    ['bloop', 'Mayor Bloop', ["Welcome to Square Town! Everything here is square: the houses, the trees, even the fountain.", "Every shape has its own town. Circle Town is north of here, the DIY Workshop is east.", "Out on the outskirts there's a race track, a workshop and the Supermarket. Have fun out there!"]],
    ['dot', 'Dot', ["Square is the best shape. Four corners, no surprises.", "The bridges between areas have no railings. Don't look down!"]],
    ['brick', 'Brick', ["I built half the houses here. The other half built themselves, I think.", "Logs and stones from the wild make good crafting at the DIY Workshop."]],
  ],
  sphere: [
    ['orbit', 'Mayor Orbit', ["Welcome to Circle Town, where nothing has corners!", "Shape Race is just east of here. Zoom runs it. Can you win a gold cup?", "Star Town is north, Square Town south."]],
    ['bubble', 'Bubble', ["Round and round I go!", "Balls float on rivers. Everyone else gets swept away."]],
    ['ringo', 'Ringo', ["Have you seen our dome houses? Perfectly round.", "The Whisper Woods are north-east. Full of Blobs, be careful."]],
  ],
  prism: [
    ['tri', 'Mayor Tri', ["Welcome to Triangle Town! Three sides, three times the fun.", "The Shape Supermarket is just west of here. Penny sells everything.", "Hex Town is north, Gem Town south."]],
    ['wedge', 'Wedge', ["Our roofs are pointy so the rain slides off.", "A triangle is the strongest shape. Ask any bridge."]],
    ['pyra', 'Pyra', ["I'm saving up for a new helmet from the Supermarket.", "Have you tried the Supermarket Sweep? Grab everything on the list before time runs out!"]],
  ],
  star: [
    ['nova', 'Mayor Nova', ["Welcome to Star Town, the brightest town in Shapetown!", "The Whisper Woods are east of here. Fern lives there.", "Circle Town is just south."]],
    ['twinkle', 'Twinkle', ["Twinkle twinkle! I can see things other shapes can't.", "Some hedges and mountain walls are not what they seem. Team up with me and I'll make secret passages sparkle.", "There's a hollow wall in the Whisper Woods, and another in the Misty Mountains..."]],
    ['comet', 'Comet', ["I used to race at Shape Race. Zoom still holds the record.", "Run (Shift) the whole way, and cut the corners close!"]],
  ],
  hex: [
    ['honey', 'Mayor Honey', ["Welcome to Hex Town! Six sides fit together perfectly, like a honeycomb.", "The Misty Mountains are west of here. Rocky lives by the river.", "Triangle Town is south."]],
    ['comb', 'Comb', ["Buzz buzz. Hex houses tile the whole world without gaps, you know.", "Have you been to the DIY Workshop? Tinker can craft armour from logs and stones."]],
    ['cell', 'Cell', ["I count everything in sixes. Six towns, six shapes. Perfect!"]],
  ],
  gem: [
    ['jewel', 'Mayor Jewel', ["Welcome to Gem Town, the sparkliest town of them all!", "The Ember Fields are west of here. The Titan sleeps there, behind a red gate.", "The gate only opens for explorers of level 5 and up."]],
    ['facet', 'Facet', ["Every house here is cut like a crystal.", "Gems are scattered all over Shapetown. Collect them all!"]],
    ['shard', 'Shard', ["The Titan's shockwaves can be jumped. Its charge can be dodged. Its punches... just run."]],
  ],
};
const AREA_FOLK = {
  'Shape Race': { '2,12': { id: 'zoom', name: 'Zoom', shape: 'sphere', color: '#ff9f1c', lines: ["Welcome to Shape Race! Two laps around the track against three of the fastest shapes in town.", "Hold Shift to run. Finish first for the gold cup!"] } },
  'Shape Supermarket': { '12,13': { id: 'penny', name: 'Penny', shape: 'cube', color: '#ffd23f', lines: ["Welcome to the Shape Supermarket! Weapons, armour, potions, ammo: we have it all.", "Or try the Supermarket Sweep: grab every product on the list before the timer runs out!"] } },
  'DIY Workshop': {
    '12,11': { id: 'tinker', name: 'Tinker', shape: 'hex', color: '#c77dff', lines: ["Welcome to the DIY Workshop! Bring me logs and stones and I'll craft something for you.", "Chop trees and smash boulders out here to get them, or team up with someone who can."] },
    '12,20': { id: 'dabble', name: 'Dabble', shape: 'star', color: '#ff70a6', lines: ["Splish splash! I'm Dabble, the painter.", "Want a new look? I can repaint you any colour, mix colours, and change your finish and eyes."] },
  },
  'Whisper Woods': {
    '10,10': { id: 'fern', name: 'Fern', lines: ["Shh... the Whisper Woods are full of Blobs.", "There's a chest ringed by spikes in the south-east. Time your steps!"] },
    '18,20': { id: 'moss', name: 'Moss', lines: ['Thank you again for saving me!'] },
    '9,22': { id: 'chip', name: 'Chip', shape: 'prism', color: '#2fbf71', buddy: true, lines: ["I'm Chip. I chop trees faster than you can say timber!", "Team up with me and I'll cut trees for you. Pick up the logs: they make bridges, and Tinker crafts with them.", "Psst. There's a cracked wall in the south-west corner. Rush or smash it!"] },
  },
  'Misty Mountains': {
    '21,16': { id: 'rocky', name: 'Rocky', shape: 'cube', color: '#9aa6b2', buddy: true, lines: ["Rocky's the name, smashing rocks is my game!", "Team up with me and I'll break boulders and cracked walls for you.", "Can't cross the river? Build a bridge with logs or stones: stand at the water and press E."] },
    '12,6': { id: 'peak', name: 'Peak', lines: ["The plateau up there needs a double jump. Level up!", "The old tunnel north of the river leads into the mountain. A rockfall blocks it."] },
    '10,12': { id: 'pip', name: 'Pip', lines: ['Thanks for walking me home! I\'ll practise my jumps.'] },
  },
  'Ember Fields': {
    '11,10': { id: 'ash', name: 'Ash', lines: ["Welcome to the Ember Fields. Watch out for the rolling boulders.", "South of here sleeps the Titan, the biggest Cube there ever was. The red gate opens at explorer level 5.", "Bring your best weapon, potions and armour. And keep moving!"] },
  },
};

function makeWorld() {
  const H = 2 + 3 * SH + 2 * GAP, W = 2 + 4 * SW + 3 * GAP;
  const g = Array.from({ length: H }, () => Array(W).fill(' '));
  const regions = [], npcs = {}, spawns = {}, spots = {};
  const R0 = (row) => 1 + row * (SH + GAP), C0 = (col) => 1 + col * (SW + GAP);
  const area = (r0, c0) => ({
    r0, c0,
    put: (r, c, ch) => { g[r0 + r][c0 + c] = ch; },
    get: (r, c) => g[r0 + r][c0 + c],
    rect: (a, b, c2, d, ch) => { for (let r = a; r <= c2; r++) for (let c = b; c <= d; c++) g[r0 + r][c0 + c] = ch; },
    abs: (r, c) => [r0 + r, c0 + c],
  });
  const npc = (A, r, c, info) => { A.put(r, c, 'n'); npcs[(A.r0 + r) + ',' + (A.c0 + c)] = info; };
  const base = (A, floor = '.') => { A.rect(0, 0, SH - 1, SW - 1, '#'); A.rect(1, 1, SH - 2, SW - 2, floor); };
  const roads = (A) => { A.rect(13, 1, 14, SW - 2, ','); A.rect(1, 15, SH - 2, 16, ','); };
  const rand = rng(2024);

  const builders = {
    town(A, s) {
      base(A); roads(A);
      A.rect(10, 12, 17, 19, ',');     // plaza
      A.rect(13, 15, 14, 16, 'Z');     // statue of the town's shape
      for (const hr of [3, 7, 19, 23]) for (const hc of [3, 7, 11, 19, 23, 27]) A.rect(hr, hc, hr + 1, hc + 1, 'R');
      for (const [r, c] of [[11, 4], [11, 8], [16, 4], [16, 8], [11, 23], [11, 27], [16, 23], [16, 27], [1, 14], [1, 17], [26, 14], [26, 17]]) A.put(r, c, 'T');
      for (const [r, c] of [[2, 2], [2, 29], [25, 29]]) A.put(r, c, '*');
      A.put(25, 2, '$');
      A.put(11, 18, 'C');
      spawns[s] = A.abs(16, 14);
      spots[s + 'Home'] = A.abs(18, 10);
      TOWN_FOLK[s].forEach(([id, name, lines], i) => {
        const [r, c] = [[12, 13], [5, 9], [21, 21]][i];
        const own = id === 'twinkle';
        npc(A, r, c, { id, name, lines, shape: s, color: own ? '#ffd23f' : TOWNS[s].color, buddy: own, town: s });
      });
    },
    market(A) {
      base(A, ','); roads(A);
      for (const r of [4, 8, 19, 23]) { A.rect(r, 3, r, 12, 'L'); A.rect(r, 19, r, 28, 'L'); }
      A.put(2, 2, '*'); A.put(11, 18, 'C');
    },
    workshop(A) {
      base(A); roads(A);
      A.rect(8, 8, 19, 23, ',');
      for (const [r, c] of [[10, 10], [10, 12], [10, 19], [10, 21], [17, 10], [17, 12], [17, 19], [17, 21]]) A.put(r, c, 'j');
      for (const [r, c] of [[3, 3], [3, 6], [5, 4], [4, 25], [6, 28], [22, 4], [24, 7], [23, 26], [25, 28], [2, 11], [25, 20], [5, 20]]) A.put(r, c, 'T');
      for (const [r, c] of [[21, 9], [6, 23], [22, 22], [4, 10]]) A.put(r, c, 'r');
      A.put(2, 29, '*'); A.put(15, 18, 'C');
    },
    race(A) {
      base(A);
      // track: three cells wide around a rectangle, a hedge round the infield
      for (let r = 4; r <= 23; r++) for (let c = 4; c <= 27; c++) {
        const d = Math.min(Math.abs(r - 5), Math.abs(r - 22), Math.abs(c - 5), Math.abs(c - 26));
        const inside = r > 5 && r < 22 && c > 5 && c < 26;
        if (d <= 1) A.put(r, c, ',');
        else if (inside && (r === 7 || r === 20 || c === 7 || c === 24)) A.put(r, c, '#');
        else if (inside) A.put(r, c, (r * 7 + c * 3) % 9 === 0 ? 'T' : '.');
      }
      A.rect(11, 12, 16, 19, '~');
      A.rect(13, 1, 14, 3, ','); A.rect(13, 28, 14, 30, ','); A.rect(1, 15, 3, 16, ','); A.rect(24, 15, 26, 16, ',');
      A.put(25, 2, '*'); A.put(2, 18, 'C');
      spots.race = { start: A.abs(5, 12), path: [A.abs(5, 26), A.abs(22, 26), A.abs(22, 5), A.abs(5, 5)], line: A.abs(5, 13) };
    },
    woods(A) {
      base(A);
      for (let r = 1; r <= SH - 2; r++) for (let c = 1; c <= SW - 2; c++) {
        const x = rand();
        if (x < 0.22) A.put(r, c, 'T'); else if (x < 0.25) A.put(r, c, 'r');
      }
      roads(A);
      A.rect(4, 4, 6, 7, '~');
      A.rect(19, 21, 25, 27, '.'); A.rect(20, 22, 24, 26, '^'); A.put(22, 24, '$');
      A.rect(1, 23, 7, 30, '.'); A.rect(2, 24, 6, 29, '#'); A.rect(3, 25, 5, 28, '.'); A.put(4, 26, '$'); A.put(4, 27, '*'); A.put(6, 26, 'q');
      A.rect(19, 2, 25, 9, '.'); A.rect(20, 3, 24, 8, '#'); A.rect(21, 4, 23, 7, '.'); A.put(22, 5, '*'); A.put(22, 6, '$'); A.put(22, 8, 'x');
      for (const [r, c] of [[8, 5], [17, 27], [25, 14]]) A.put(r, c, '*');
      A.put(12, 17, 'C');
      for (const k of Object.keys(AREA_FOLK['Whisper Woods'])) { const [r, c] = k.split(',').map(Number); A.rect(r - 1, c - 1, r + 1, c + 1, '.'); }
    },
    mountains(A) {
      A.rect(0, 0, SH - 1, SW - 1, 'm'); A.rect(2, 2, SH - 3, SW - 3, '.');
      A.rect(13, 2, 14, SW - 3, ',');
      A.rect(17, 2, 19, SW - 3, 'w');
      A.rect(3, 19, 11, 29, 'm'); A.rect(5, 24, 9, 28, '.'); A.put(7, 27, '$'); A.put(6, 26, '*'); A.put(8, 26, '*');
      A.rect(7, 19, 7, 23, 't'); A.put(7, 17, 'r'); A.put(7, 18, 'r');
      spots.tunnel = [A.abs(7, 17), A.abs(7, 18)];
      A.rect(3, 3, 6, 10, 'u'); A.rect(7, 3, 8, 10, 'v'); A.put(4, 5, '*'); A.put(4, 8, '*');
      A.rect(21, 2, 25, 7, 'm'); A.rect(22, 3, 24, 6, '.'); A.put(23, 4, '*'); A.put(23, 5, '$'); A.put(23, 7, 'q');
      for (const [r, c] of [[11, 8], [15, 24], [22, 13], [24, 22]]) A.put(r, c, 'r');
      for (const [r, c] of [[21, 11], [23, 25], [25, 18], [22, 28], [24, 9]]) A.put(r, c, 'T');
      A.put(12, 10, 'C'); A.put(21, 21, 'C');
    },
    ember(A) {
      base(A); A.rect(13, 1, 14, SW - 2, ','); A.rect(1, 15, 15, 16, ',');
      A.rect(16, 7, 26, 24, '#'); A.rect(17, 8, 25, 23, '.'); A.put(16, 15, 'g'); A.put(21, 15, 'K');
      A.rect(3, 4, 7, 8, '^'); A.put(5, 6, '$');
      A.rect(3, 22, 5, 26, '~');
      A.put(9, 18, 'M'); A.put(10, 3, 'N');
      for (const [r, c] of [[3, 2], [10, 28], [20, 3], [24, 28], [8, 6]]) A.put(r, c, '*');
      A.put(11, 18, 'C');
      regions.push({ name: "Titan's Ring", kind: 'boss', r0: A.r0 + 17, c0: A.c0 + 8, r1: A.r0 + 25, c1: A.c0 + 23 });
    },
  };

  LAYOUT.forEach((row, ri) => row.forEach((kind, ci) => {
    const A = area(R0(ri), C0(ci));
    const [k, s] = kind.split(':');
    const name = s ? TOWNS[s].name : AREA_NAMES[k];
    builders[k](A, s);
    for (const [key, info] of Object.entries(AREA_FOLK[name] || {})) { const [r, c] = key.split(',').map(Number); npc(A, r, c, info); }
    regions.push({ name, kind: s ? 'town' : ['woods', 'mountains', 'ember'].includes(k) ? 'wild' : k, shape: s || null, r0: A.r0, c0: A.c0, r1: A.r0 + SH - 1, c1: A.c0 + SW - 1 });
  }));
  // bridges between neighbouring areas, carved through the walls on both sides
  const BLOCK = new Set(['#', 'm', 'T', 'r', 'R', 'L', 'j', '~', 'w', ' ', 'Z', '^']);
  const carve = (r, c, dr, dc) => { for (let k = 0; k < 5 && BLOCK.has(g[r + dr * k][c + dc * k]); k++) g[r + dr * k][c + dc * k] = ','; };
  for (let ri = 0; ri < 3; ri++) for (let ci = 0; ci < 4; ci++) {
    if (ci < 3) for (const r of [R0(ri) + 13, R0(ri) + 14]) {
      for (let c = C0(ci) + SW; c < C0(ci + 1); c++) g[r][c] = ',';
      carve(r, C0(ci) + SW - 1, 0, -1); carve(r, C0(ci + 1), 0, 1);
    }
    if (ri < 2) for (const c of [C0(ci) + 15, C0(ci) + 16]) {
      for (let r = R0(ri) + SH; r < R0(ri + 1); r++) g[r][c] = ',';
      carve(R0(ri) + SH - 1, c, -1, 0); carve(R0(ri + 1), c, 1, 0);
    }
  }
  g[spawns.cube[0]][spawns.cube[1]] = 'S';
  return {
    name: 'Shapetown', seed: 101, map: g.map((r) => r.join('')), regions, npcs, spawns, spots,
    version: 3, remap: (r, c) => [r, c], remapPos: (x, z) => [x, z],
  };
}
const TERRAIN = new Set([' ', '#', '.', ',', 'T', '~', '^', 'v', 'u', 'm', 't', 'w', 'r', 'x', 'q']);
export const WORLD = makeWorld();
