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
// the four shapes you can play for now; the Penta and the Gem are put aside for later (their towns stay on the map)
export const ACTIVE_SHAPES = ['sphere', 'cube', 'prism', 'star'];
export const CELL = 2;
export const SHRINES = { 1: 'sphere', 2: 'prism', 3: 'star', 4: 'hex', 5: 'gem' };
const GATE_SHAPE = { c: 'cube', o: 'sphere', p: 'prism', s: 'star', h: 'hex', g: 'gem' };
export const SOLID = new Set(['#', 'T', 'R', '~', 'm', 'r', 'x', 'Z', 'L', 'j', 'k', 'U']); // (U: furniture in your own home) // you can't walk into these (r, x and T can be broken). Villagers ('n') walk about, so their cells are open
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
    starDoors: [], bars: [], chests: [], secrets: [], pads: [], teamGates: [] };
  const roll = (ch) => !SOLID.has(ch) && ch !== ' ' && !GATE_SHAPE[ch] && ch !== 'D' && ch !== 'H' && ch !== 'W' && ch !== 'Y' && ch !== '=';
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(r, c), cell = { r, c };
    if (GATE_SHAPE[ch] || ch === 'D' || ch === 'H' || ch === 'W' || ch === 'Y' || ch === '=') {
      // walls north and south -> you walk through east-west ("x"), otherwise north-south ("z")
      cell.axis = SOLID.has(at(r - 1, c)) && SOLID.has(at(r + 1, c)) ? 'x' : 'z';
    }
    if (GATE_SHAPE[ch]) st.gates.push({ ...cell, shape: GATE_SHAPE[ch] });
    else if (ch === 'S') st.start = cell;
    else if (ch === 'F') st.finish.push(cell);
    else if (ch === 'D') st.doors.push(cell);
    else if (ch === 'H') st.holds.push(cell);
    else if (ch === 'W') st.teamGates.push(cell);
    else if (ch === 'A') st.pads.push({ ...cell, shape: d.pads?.[r + ',' + c] || 'any' });
    else if (ch === 'B') st.buttons.push(cell);
    else if (ch === 'P') st.plates.push(cell);
    else if (ch === 'X') st.crates.push(cell);
    else if (ch === '*') st.gems.push(cell);
    else if (ch === 'C') st.checks.push(cell);
    else if (ch === '^') st.spikes.push(cell);
    else if (ch === 'n') {
      const info = d.npcs?.[r + ',' + c], lines = Array.isArray(info) ? info : info?.lines;
      st.npcs.push({ ...cell, id: info?.id || r + ',' + c, name: info?.name || 'Villager', lines: lines || ['Hello!'],
        shape: info?.shape, color: info?.color, buddy: !!info?.buddy, walker: !!info?.walker, elder: !!info?.elder });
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
  for (const dr of st.doors) { const b = nearest(st.buttons, dr); dr.link = d.links?.[dr.r + ',' + dr.c] || (b ? b.r + ',' + b.c : null); dr.kind = 'D'; st.doorAt.set(dr.r + ',' + dr.c, dr); }
  for (const dr of st.holds) { const p = nearest(st.plates, dr); dr.link = p ? p.r + ',' + p.c : null; dr.kind = 'H'; st.doorAt.set(dr.r + ',' + dr.c, dr); }
  for (const dr of st.teamGates) { dr.kind = 'W'; st.doorAt.set(dr.r + ',' + dr.c, dr); }
  // ground height: raised terrain, and things standing on it (a gem between two high cells is up there too)
  const lvl = d.levels, step = d.step || 0.8;
  const raw = lvl ? (r, c) => (lvl[r]?.[c] || 0) * step || HEIGHT[at(r, c)] || 0 : (r, c) => HEIGHT[at(r, c)] || 0;
  const hs = new Map();
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    let h = raw(r, c);
    if (!h && !lvl && !TERRAIN.has(at(r, c))) {
      const a = raw(r, c - 1), b = raw(r, c + 1), u = raw(r - 1, c), v = raw(r + 1, c);
      h = a && a === b ? a : u && u === v ? u : 0;
    }
    if (h) hs.set(r * 4096 + c, h);
  }
  st.height = (r, c) => hs.get(r * 4096 + c) || 0;
  // a boulder rolls only along ground at its own height
  if (lvl) for (const mv of st.movers) {
    const [dr, dc] = mv.axis === 'x' ? [0, 1] : [1, 0], h0 = st.height(mv.r, mv.c);
    const ok = (k) => roll(at(mv.r + dr * k, mv.c + dc * k)) && st.height(mv.r + dr * k, mv.c + dc * k) === h0;
    let a = 0, b = 0;
    while (ok(-(a + 1))) a++;
    while (ok(b + 1)) b++;
    mv.from = -a; mv.to = b;
  }
  st.regionInfo = (r, c) => d.regions?.find((g) => r >= g.r0 && r <= g.r1 && c >= g.c0 && c <= g.c1) || null;
  st.regionAt = (r, c) => st.regionInfo(r, c)?.name || null;
  st.tintAt = (r, c) => d.tintAt?.(r, c) || d.tint || st.regionInfo(r, c)?.tint || null; // ground colour of a town, a race course or a mountain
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
// (Shape Race, the DIY Workshop, the Shape Mart) and three wild areas with enemies.
// The map is generated from a 4 x 3 grid of areas joined by stone bridges.
// Extra legend:  Z giant statue of the town's shape (2x2)   L mart shelf   j workbench   k crystal
export const TOWNS = {
  cube:   { name: 'Square Town',   color: '#ff5a5f', mayor: 'bloop', tint: null,      style: 'A grid city of square blocks, a square fountain, a hedge maze and a crate yard' },
  sphere: { name: 'Circle Town',   color: '#1fb5a8', mayor: 'orbit', tint: '#a8e6cf', style: 'Ring roads round a lake with the statue on an island, dome houses in a circle' },
  prism:  { name: 'Triangle Town', color: '#ffb703', mayor: 'tri',   tint: '#f2d48f', style: 'A desert town with a great stepped pyramid, diagonal streets and an oasis' },
  star:   { name: 'Star Town',     color: '#ff4fa3', mayor: 'nova',  tint: '#cdbdf2', style: 'A giant star-shaped plaza, a star vault and an observatory' },
  hex:    { name: 'Penta Town',      color: '#3a86ff', mayor: 'honey', tint: '#f3d36b', style: 'A town of five-sided walls, with honey ponds and hex platforms' },
  gem:    { name: 'Gem Town',      color: '#8ac926', mayor: 'jewel', tint: '#bcaee6', style: 'A crystal mining town in the mountains: diamond roads, crystal fields and a mine' },
};
export const TOWN_OF = Object.fromEntries(Object.entries(TOWNS).map(([s, t]) => [t.name, s])); // town name -> shape
const SW = 32, SH = 28, GAP = 6;
const LAYOUT = [
  ['town:star', 'woods', 'mountains', 'town:hex'],
  ['town:sphere', 'race', 'market', 'town:prism'],
  ['town:cube', 'workshop', 'ember', 'town:gem'],
];
const AREA_NAMES = { woods: 'Whisper Woods', mountains: 'Misty Mountains', race: 'Shape Race', market: 'Shape Mart', workshop: 'DIY Workshop', ember: 'Ember Fields' };

// villagers of each town: [id, name, lines]; the first one is the mayor
const TOWN_FOLK = {
  cube: [
    ['bloop', 'Mayor Bloop', ["Welcome to Square Town! Everything here is square: the houses, the trees, even the fountain.", "Every shape has its own town. Circle Town is north of here, the DIY Workshop is east.", "Out on the outskirts there's a race track, a workshop and Shape Mart. Have fun out there!"]],
    ['dot', 'Dot', ["Square is the best shape. Four corners, no surprises.", "The bridges between areas have no railings. Don't look down!"]],
    ['brick', 'Brick', ["I built half the houses here. The other half built themselves, I think.", "Logs and stones from the wild make good crafting at the DIY Workshop."]],
  ],
  sphere: [
    ['orbit', 'Mayor Orbit', ["Welcome to Circle Town, where nothing has corners!", "Shape Race is just east of here. Zoom runs it. Can you win a gold cup?", "Star Town is north, Square Town south."]],
    ['bubble', 'Bubble', ["Round and round I go!", "Balls float on rivers. Everyone else gets swept away."]],
    ['ringo', 'Ringo', ["Have you seen our dome houses? Perfectly round.", "The Whisper Woods are north-east. Full of Bouncers, be careful."]],
  ],
  prism: [
    ['tri', 'Mayor Tri', ["Welcome to Triangle Town! Three sides, three times the fun.", "The Shape Mart is just west of here. Penny sells everything.", "Penta Town is north, Gem Town south."]],
    ['wedge', 'Wedge', ["Our roofs are pointy so the rain slides off.", "A triangle is the strongest shape. Ask any bridge."]],
    ['pyra', 'Pyra', ["I'm saving up for a new helmet from Shape Mart.", "Have you tried the Mart Sweep? Grab everything on the list before time runs out!"]],
  ],
  star: [
    ['nova', 'Mayor Nova', ["Welcome to Star Town, the brightest town in Shapetown!", "The Whisper Woods are east of here. Fern lives there.", "Circle Town is just south."]],
    ['twinkle', 'Twinkle', ["Twinkle twinkle! I can see things other shapes can't.", "Some hedges and mountain walls are not what they seem. Team up with me and I'll make secret passages sparkle.", "There's a hollow wall in the Whisper Woods, and another in the Misty Mountains..."]],
    ['comet', 'Comet', ["I used to race at Shape Race. Zoom still holds the record.", "Run (Shift) the whole way, and cut the corners close!"]],
  ],
  hex: [
    ['honey', 'Mayor Honey', ["Welcome to Penta Town! Five sides, five friends, one big family, like a honeycomb.", "The Misty Mountains are west of here. Rocky lives by the river.", "Triangle Town is south."]],
    ['comb', 'Comb', ["Buzz buzz. Penta houses have five walls and five windows. Count them!", "Have you been to the DIY Workshop? Tinker can craft armour from logs and stones."]],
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
  'Shape Mart': { '12,13': { id: 'penny', name: 'Penny', shape: 'cube', color: '#ffd23f', lines: ["Welcome to the Shape Mart! Shape powers, armour, potions, energy: we have it all.", "Or try the Mart Sweep: grab every product on the list before the timer runs out!"] } },
  'DIY Workshop': {
    '12,11': { id: 'tinker', name: 'Tinker', shape: 'hex', color: '#c77dff', lines: ["Welcome to the DIY Workshop! Bring me logs and stones and I'll craft something for you.", "Chop trees and smash boulders out here to get them, or team up with someone who can."] },
    '12,20': { id: 'dabble', name: 'Dabble', shape: 'star', color: '#ff70a6', lines: ["Splish splash! I'm Dabble, the painter.", "Want a new look? I can repaint you any colour, mix colours, and change your finish and eyes."] },
  },
  'Whisper Woods': {
    '10,10': { id: 'fern', name: 'Fern', lines: ["Shh... the Whisper Woods are full of Bouncers.", "There's a chest ringed by spikes in the south-east. Time your steps!"] },
    '18,20': { id: 'moss', name: 'Moss', lines: ['Thank you again for saving me!'] },
    '9,22': { id: 'chip', name: 'Chip', shape: 'prism', color: '#2fbf71', buddy: true, lines: ["I'm Chip. I chop trees faster than you can say timber!", "Team up with me and I'll cut trees for you. Pick up the logs: they make bridges, and Tinker crafts with them.", "Psst. There's a cracked wall in the south-west corner. Rush or smash it!"] },
  },
  'Misty Mountains': {
    '21,16': { id: 'rocky', name: 'Rocky', shape: 'cube', color: '#9aa6b2', buddy: true, lines: ["Rocky's the name, smashing rocks is my game!", "Team up with me and I'll break boulders and cracked walls for you.", "Can't cross the river? Build a bridge with logs or stones: stand at the water and press E."] },
    '12,6': { id: 'peak', name: 'Peak', lines: ["The plateau up there needs a double jump. Level up!", "The old tunnel north of the river leads into the mountain. A rockfall blocks it.", "And if you want a real climb, ask me about Shape Peak!"] },
    '10,12': { id: 'pip', name: 'Pip', lines: ['Thanks for walking me home! I\'ll practise my jumps.'] },
  },
  'Ember Fields': {
    '11,10': { id: 'ash', name: 'Ash', lines: ["Welcome to the Ember Fields. Watch out for the rolling boulders.", "South of here sleeps the Titan, the biggest Gem there ever was. The red gate opens at explorer level 5.", "Bring your best weapon, potions and armour. And keep moving!"] },
  },
};


// ---------- the six towns: each one laid out in its own way ----------
// An area is 32 x 28 cells (walls on the edge). Bridges arrive in the middle of each side:
// rows 13-14 on the west and east, columns 15-16 on the north and south.
const CR = 13.5, CC = 15.5;
const segDist = (r, c, r1, c1, r2, c2) => {
  const dr = r2 - r1, dc = c2 - c1, L2 = dr * dr + dc * dc;
  const t = L2 ? Math.max(0, Math.min(1, ((r - r1) * dr + (c - c1) * dc) / L2)) : 0;
  return Math.hypot(r - r1 - dr * t, c - c1 - dc * t);
};
const house = (A, r, c) => A.rect(r, c, r + 1, c + 1, 'R');
const wallIn = (A, ch = '.') => { A.rect(0, 0, SH - 1, SW - 1, '#'); A.rect(1, 1, SH - 2, SW - 2, ch); };
// a town wall in the outline of the town's shape: f(r, c) is 1 on the outline, less inside.
// Outside it the square wall opens into meadow; the roads go through gates.
const shapeWall = (A, f, thick = 1.6) => {
  for (let r = 0; r < SH; r++) for (let c = 0; c < SW; c++) {
    const [v, scale] = f(r, c), road = r === 13 || r === 14 || c === 15 || c === 16, ch = A.get(r, c);
    if (v > 1) { if (ch === '#') A.put(r, c, '.'); }
    else if (v > 1 - thick / scale) A.put(r, c, road ? ',' : '#');
  }
};
// a star or polygon outline (y up), like the shapes' own outlines
export function outline(shape, n = 24) {
  const poly = (k, rad, start, dy = 0) => Array.from({ length: k }, (_, i) => { const a = start + (i / k) * Math.PI * 2; return [Math.cos(a) * rad, Math.sin(a) * rad + dy]; });
  switch (shape) {
    case 'cube': return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    case 'sphere': return poly(n, 1, 0);
    case 'prism': return poly(3, 1.15, Math.PI / 2, -0.25);
    case 'hex': return poly(5, 1.05, Math.PI / 2, -0.1); // the Penta
    case 'gem': return [[0, -1], [0.75, 0], [0, 1], [-0.75, 0]];
    case 'star': return Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, rad = i % 2 ? 0.45 : 1; return [Math.cos(a) * rad, Math.sin(a) * rad - 0.05]; });
  }
  return [];
}
const inPoly = (pts, x, y) => { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };

// every town's elder: the oldest shape in town, full of its history and good advice
const ELDERS = {
  cube: ['Elder Blocksworth', ["Ah, a young Square. Sit, sit. I laid the very first block of this town, you know.", "Squares are sturdy: we take hits others can't. But we are heavy. Summer heat and deep water slow us down.", "Only a Square can push crates. Use that! Crates fill gaps and block paths.", "Step into the portal by the town gate. Every portal you switch on links to the others."]],
  sphere: ['Elder Orbella', ["Welcome, little one. Circle Town was built round, so nobody is ever stuck in a corner.", "We Balls float on water like corks. We can't dive, so leave the pond pearls to the others.", "Roll fast in summer and across the meadows. In winter, mind yourself: the cold makes us brittle.", "Night comes every few minutes. Stay near a lamp if you can't see far."]],
  prism: ['Elder Pyra', ["Hmm. Another sharp point joins us. Good.", "Triangles are born in the desert. We hit hardest in the Ember Fields and here in Triangle Town.", "Your spike burst sends spikes all around you. Use it when they surround you.", "Spring rain softens us and branches snag us in the woods. Choose your fights."]],
  star: ['Elder Lumina', ["Welcome home, little light. Here the night never ends.", "Stars shine brighter in the dark. At night you hit harder and you light the ground around you.", "By day we are dimmer. Summer nights are short, so your spin recharges slower then.", "When you travel, come back to Star Town to rest. Our sky heals you."]],
  hex: ['Elder Quintus', ["Five sides, young one. One for each friend who stands beside you.", "We Pentas raise a five-sided shield. Nothing gets through while it holds.", "We are strongest in spring and under the trees of the Whisper Woods. Heat and autumn wear us down.", "Our town wall has five sides too. Walk it one day and count them."]],
  gem: ['Elder Facetta', ["Welcome, bright one. Every facet of you catches the light.", "Gems sparkle in the sun: we hit hardest by day, and weakest at night.", "You can blink across gaps, even the deep sinkholes between the lands. There are gems waiting on the islands in them.", "Our crystal caves and the mountains make our skills recharge fast."]],
};
// townsfolk who stroll round each town (name, first thing they say)
const WALK_COLORS = ['#ffb703', '#8ac926', '#ff4fa3', '#3a86ff', '#1fb5a8', '#fb8500', '#c77dff', '#ff5a5f'];
const WALKERS = {
  cube: [['Boxy', 'I walk the same square every day. Four corners, never lost!'], ['Quadra', 'Have you tried pushing a crate? Only Squares can, you know.'], ['Cornelius', 'Mind the corners! They are sharper than they look.']],
  sphere: [['Bubbles Jr', 'Everything here is round. Even the walls!'], ['Rolly', 'I float in the ponds all summer. Bliss.'], ['Orbit', 'I go round and round the town ring. Want to come?']],
  prism: [['Dune', 'The sand is warm. Triangles love the heat.'], ['Tri', 'Three sides, three friends, three snacks a day.'], ['Spike', 'Point first, ask later! That is the Triangle way.']],
  star: [['Glimmer', 'It is always night here. That is why we shine.'], ['Nova', 'Look up! Every star up there is a cousin of mine.'], ['Lumen', 'Stars shine brighter in the dark, and so do we.']],
  hex: [['Pentra', 'Five sides is the perfect number. Ask anyone here.'], ['Fivey', 'Spring is the best time. Everything blooms!'], ['Bastion', 'A Penta shield stops anything. Try it!']],
  gem: [['Sparkle', 'We shine brightest at noon, when the sun is out.'], ['Facet', 'I polish my sides every morning.'], ['Prisma', 'Can you blink across the sinkholes? Gems can!']],
};
const TOWN_LAYOUT = {
  // Square Town: a grid of streets and square blocks
  cube(A) {
    wallIn(A);
    for (const r of [6, 21]) A.rect(r, 1, r, SW - 2, ',');
    for (const c of [7, 24]) A.rect(1, c, SH - 2, c, ',');
    A.rect(13, 1, 14, SW - 2, ','); A.rect(1, 15, SH - 2, 16, ',');
    // blocks of square houses
    for (const [r0, c0, r1, c1] of [[1, 1, 5, 6], [1, 8, 5, 14], [1, 17, 5, 23], [7, 25, 12, 30], [15, 1, 20, 6], [22, 8, 26, 14], [22, 17, 26, 23], [22, 25, 26, 30]])
      for (let r = r0; r + 1 <= r1; r += 3) for (let c = c0; c + 1 <= c1; c += 3) house(A, r, c);
    // square plaza with a square fountain round the statue
    A.rect(8, 9, 19, 22, ','); A.rect(12, 14, 15, 17, '~'); A.rect(13, 15, 14, 16, 'Z');
    for (const [r, c] of [[8, 9], [8, 22], [19, 9], [19, 22]]) A.put(r, c, 'T');
    // hedge maze garden in the north-east corner
    A.rect(1, 25, 5, 30, '#'); A.rect(2, 26, 4, 29, '.'); A.put(3, 27, '#'); A.put(3, 28, '#'); A.put(5, 26, '.'); A.put(2, 28, '.');
    // crate yard (anyone can push crates in Shapetown)
    A.rect(15, 25, 20, 30, '.'); for (const [r, c] of [[16, 26], [17, 28], [19, 27]]) A.put(r, c, 'X');
    // a park with square trees
    A.rect(7, 1, 12, 6, '.'); for (const [r, c] of [[8, 2], [8, 5], [11, 2], [11, 5]]) A.put(r, c, 'T'); A.rect(9, 3, 10, 4, '~');
    return { spawn: [17, 13], home: [17, 18], folk: [[10, 12], [6, 11], [21, 20]], flag: [10, 19], gems: [[3, 28], [12, 3], [18, 29]], chest: [4, 26] };
  },
  // Circle Town: ring roads round a round lake, the statue on an island
  sphere(A) {
    wallIn(A);
    const d = (r, c) => Math.hypot((r - CR) * 1.15, c - CC);
    A.each((r, c) => { const x = d(r, c); return x < 3.6 ? '~' : Math.abs(x - 6.6) < 0.95 || Math.abs(x - 11.6) < 0.95 ? ',' : null; });
    A.each((r, c, ch) => ((r === 13 || r === 14 || c === 15 || c === 16) && d(r, c) >= 3.6 ? ',' : null));
    A.rect(13, 15, 14, 16, 'Z');
    for (let k = 0; k < 8; k++) { // dome houses in a circle between the rings
      const a = (k + 0.5) * Math.PI / 4, r = Math.round(CR + Math.sin(a) * 9.1 / 1.15 - 0.5), c = Math.round(CC + Math.cos(a) * 9.1 - 0.5);
      house(A, r, c);
    }
    for (const [cr, cc] of [[3.5, 3.5], [3.5, 27.5], [23.5, 3.5], [23.5, 27.5]]) { // round ponds with ball trees in the corners
      A.each((r, c) => (Math.hypot(r - cr, c - cc) < 1.6 ? '~' : null));
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; A.put(Math.round(cr + Math.sin(a) * 2.6), Math.round(cc + Math.cos(a) * 2.6), 'T'); }
    }
    // Ball Town is round: a circular wall, with ponds and gardens outside it
    shapeWall(A, (r, c) => [Math.hypot((r - CR) * 1.15, c - CC) / 15.2, 15.2]);
    return { spawn: [17, 9], home: [9, 22], folk: [[8, 13], [19, 18], [12, 4]], flag: [10, 9], gems: [[1, 7], [26, 24], [6, 15]], chest: [26, 7] };
  },
  // Triangle Town: a desert with a stepped pyramid, diagonal streets and an oasis
  prism(A) {
    wallIn(A);
    A.each((r, c) => { // the pyramid: sand steps, then a high middle
      if (r < 2 || r > 11) return null;
      const half = (r - 1) * 1.25, x = Math.abs(c - CC);
      if (x > half) return null;
      return r >= 5 && x <= half - 3 ? 'u' : 'v';
    });
    A.rect(12, 1, 12, SW - 2, ','); A.rect(13, 1, 14, SW - 2, ',');
    A.each((r, c) => (segDist(r, c, 25, 2, 15, 13) < 1 || segDist(r, c, 25, 29, 15, 18) < 1 ? ',' : null));
    A.each((r, c) => (r >= 13 && r <= 20 && Math.abs(c - CC) <= (20 - r) * 1.2 + 1 ? ',' : null)); // triangle plaza
    A.rect(21, 15, SH - 2, 16, ',');
    A.rect(15, 15, 16, 16, 'Z');
    for (const [r, c] of [[16, 3], [19, 6], [22, 9], [16, 8], [24, 4], [19, 11]]) { house(A, r, c); house(A, r, 29 - c); }
    A.each((r, c) => (Math.hypot(r - 21.5, c - 25) < 1.8 && c > 22 ? '~' : null)); // oasis
    for (const [r, c] of [[19, 25], [23, 23], [24, 26], [1, 4], [1, 27], [9, 3], [9, 28], [24, 13], [24, 18]]) A.put(r, c, 'T');
    return { spawn: [18, 14], home: [11, 6], folk: [[14, 12], [18, 25], [21, 20]], flag: [17, 19], gems: [[5, 15], [3, 15], [26, 2]], chest: [7, 16] };
  },
  // Star Town: a giant star plaza with five star roads, a star vault and an observatory
  star(A) {
    wallIn(A);
    const pts = outline('star').map(([x, y]) => [x * 12.5, y * 12.5]);
    A.each((r, c) => (inPoly(pts, c - CC, (CR - r) * 1.08) ? ',' : null));
    A.rect(13, 1, 14, 6, ','); A.rect(13, 25, 14, SW - 2, ','); A.rect(18, 15, SH - 2, 16, ','); A.rect(1, 15, 3, 16, ',');
    A.each((r, c) => (Math.hypot((r - CR) * 1.08, c - CC) < 2.8 ? 'v' : null)); // raised star stage
    A.rect(13, 15, 14, 16, 'Z');
    for (let k = 0; k < 5; k++) { // houses in the star's pockets
      const a = Math.PI / 2 + Math.PI / 5 + k * 2 * Math.PI / 5, r = Math.round(CR - Math.sin(a) * 9.5 / 1.08 - 0.5), c = Math.round(CC + Math.cos(a) * 9.5 - 0.5);
      if (A.get(r, c) === '.' && A.get(r + 1, c + 1) === '.') house(A, r, c);
    }
    for (const [r, c] of [[20, 3], [23, 6], [20, 27], [23, 24]]) house(A, r, c);
    // star vault: only a Star (or Twinkle) opens its door
    A.rect(1, 1, 6, 7, '#'); A.rect(2, 2, 5, 6, '.'); A.put(6, 4, 'Y'); A.put(7, 4, '.');
    // observatory on high ground
    A.rect(1, 24, 6, 30, 'v'); A.rect(2, 26, 5, 29, 'u');
    for (const [r, c] of [[9, 2], [9, 29], [25, 10], [25, 21]]) A.put(r, c, 'T');
    return { spawn: [17, 13], home: [9, 6], folk: [[11, 12], [16, 19], [21, 11]], flag: [10, 18], gems: [[3, 27], [3, 5], [26, 29]], chest: [3, 3] };
  },
  // Penta Town: a town of five-sided walls
  hex(A, rand) {
    wallIn(A);
    const centers = [];
    for (let j = -1; j <= 5; j++) for (let i = -1; i <= 5; i++) centers.push([1.5 + j * 5.5, 1 + i * 7 + (j % 2 ? 3.5 : 0)]);
    A.each((r, c) => {
      const ds = centers.map(([cr, cc]) => Math.hypot((r - cr) * 1.25, c - cc)).sort((a, b) => a - b);
      return ds[1] - ds[0] < 1.15 ? '#' : null;
    });
    A.rect(13, 1, 14, SW - 2, ','); A.rect(1, 15, SH - 2, 16, ',');
    // every hex cell gets a door to the north and the south, and something inside
    let k = 0;
    for (const [cr, cc] of centers) {
      const r = Math.round(cr), c = Math.round(cc);
      if (r < 1 || r > SH - 2 || c < 1 || c > SW - 2) continue;
      for (const dir of [-1, 1]) for (let s2 = 1; s2 < 5; s2++) { const rr = r + dir * s2; if (rr < 1 || rr > SH - 2) break; if (A.get(rr, c) === '#') { A.put(rr, c, '.'); if (A.get(rr + dir, c) !== '#') break; } }
      if (Math.abs(cr - CR) < 3 && Math.abs(cc - CC) < 4) continue;
      if (r < 3 || r > SH - 4 || c < 3 || c > SW - 4) continue;
      const what = k++ % 4;
      if (what === 0 || what === 2) house(A, r - 1, c - 1);
      else if (what === 1) A.each((rr, cc2) => (Math.hypot((rr - cr) * 1.25, cc2 - cc) < 1.5 ? '~' : null));
      else A.each((rr, cc2) => (Math.hypot((rr - cr) * 1.25, cc2 - cc) < 2 && A.get(rr, cc2) === '.' ? 'v' : null));
    }
    A.each((r, c) => (Math.hypot((r - CR) * 1.25, c - CC) < 3.5 ? ',' : null)); // hive square
    A.rect(13, 15, 14, 16, 'Z');
    // Penta Town is a pentagon (point up): the wall follows its five sides
    const ap = 12.4, normals = [0, 1, 2, 3, 4].map((k) => { const a = (126 + 72 * k) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; });
    shapeWall(A, (r, c) => { const x = c - CC, y = -(r - CR) * 1.15 + 1.2; return [Math.max(...normals.map(([nx, ny]) => x * nx + y * ny)) / ap, ap]; });
    return { spawn: [16, 13], home: [11, 18], folk: [[11, 13], [16, 18], [13, 4]], flag: [11, 17], gems: [[2, 2], [25, 29], [2, 29]], chest: [9, 9] };
  },
  // Gem Town: a crystal mining town in the mountains, with diamond roads
  gem(A, rand) {
    A.rect(0, 0, SH - 1, SW - 1, 'm'); A.rect(2, 2, SH - 3, SW - 3, '.');
    const v = [[1, CC], [CR, SW - 2], [SH - 2, CC], [CR, 1]];
    A.each((r, c) => (v.some((p, i) => { const q = v[(i + 1) % 4]; return segDist(r, c, p[0], p[1], q[0], q[1]) < 1; }) ? ',' : null));
    A.each((r, c) => (Math.abs(r - CR) / 5 + Math.abs(c - CC) / 6.5 <= 1 ? ',' : null)); // diamond plaza
    A.rect(13, 15, 14, 16, 'Z');
    A.rect(13, 1, 14, 4, ','); A.rect(13, SW - 5, 14, SW - 2, ','); A.rect(1, 15, 4, 16, ','); A.rect(SH - 5, 15, SH - 2, 16, ',');
    // crystal houses in the corners
    for (const [r, c] of [[4, 5], [7, 3], [4, 9], [20, 4], [22, 8], [17, 3], [4, 24], [7, 26], [4, 20]]) house(A, r, c);
    // the mine: a mountain with a tunnel into a crystal cave
    A.rect(17, 21, 25, 29, 'm'); A.rect(19, 24, 23, 28, '.'); A.rect(21, 21, 21, 23, 't'); A.put(21, 20, '.');
    // crystal fields
    A.each((r, c, ch) => (ch === '.' && rand() < 0.07 && Math.abs(r - CR) / 8 + Math.abs(c - CC) / 10 > 1 ? 'k' : null));
    for (const [r, c] of [[19, 25], [23, 25], [19, 28]]) A.put(r, c, 'k');
    return { spawn: [16, 13], home: [10, 21], folk: [[11, 13], [16, 18], [22, 13]], flag: [11, 18], gems: [[20, 27], [22, 26], [3, 3]], chest: [21, 27] };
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
    // fill interior cells where fn(r, c, current) returns a character
    each: (fn) => { for (let r = 1; r <= SH - 2; r++) for (let c = 1; c <= SW - 2; c++) { const v = fn(r, c, g[r0 + r][c0 + c]); if (v) g[r0 + r][c0 + c] = v; } },
  });
  const npc = (A, r, c, info) => { A.put(r, c, 'n'); npcs[(A.r0 + r) + ',' + (A.c0 + c)] = info; };
  const base = (A, floor = '.') => { A.rect(0, 0, SH - 1, SW - 1, '#'); A.rect(1, 1, SH - 2, SW - 2, floor); };
  const roads = (A) => { A.rect(13, 1, 14, SW - 2, ','); A.rect(1, 15, SH - 2, 16, ','); };
  const rand = rng(2024);

  const builders = {
    town(A, s) {
      const L = TOWN_LAYOUT[s](A, rand);
      for (const [r, c] of L.gems) A.put(r, c, '*');
      A.put(...L.chest, '$');
      A.put(...L.flag, 'C');
      spawns[s] = A.abs(...L.spawn);
      spots[s + 'Home'] = A.abs(...L.home);
      TOWN_FOLK[s].forEach(([id, name, lines], i) => {
        const [r, c] = L.folk[i];
        const own = id === 'twinkle';
        npc(A, r, c, { id, name, lines, shape: s, color: own ? '#ffd23f' : TOWNS[s].color, buddy: own, town: s });
      });
      const free = (r, c) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dr, dc]) => ',.'.includes(A.get(r + dr, c + dc)));
      // the town elder: stays near the middle of town and knows its story
      for (let k = 0; k < 60; k++) {
        const a = k * 1.7, d = 2 + (k % 6), r = Math.round(CR + Math.sin(a) * d / 1.15), c = Math.round(CC + Math.cos(a) * d);
        if (r < 2 || c < 2 || r > SH - 3 || c > SW - 3 || !free(r, c)) continue;
        const [name, lines] = ELDERS[s];
        npc(A, r, c, { id: s + '-elder', name, lines, shape: s, color: '#c9b8a6', town: s, elder: true });
        break;
      }
      // townsfolk out for a stroll: they wander about and chat
      let placed = 0;
      for (let k = 0; k < 40 && placed < WALKERS[s].length; k++) {
        const a = k * 2.4, d = 4 + (k % 5) * 1.3, r = Math.round(CR + Math.sin(a) * d / 1.15), c = Math.round(CC + Math.cos(a) * d);
        if (r < 2 || c < 2 || r > SH - 3 || c > SW - 3 || !free(r, c)) continue;
        const [name, line] = WALKERS[s][placed++];
        npc(A, r, c, { id: s + '-walk' + placed, name, lines: [line, 'Lovely to meet you!'], shape: s, color: WALK_COLORS[(placed + s.length) % WALK_COLORS.length], town: s, walker: true });
      }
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
    regions.push({ name, kind: s ? 'town' : ['woods', 'mountains', 'ember'].includes(k) ? 'wild' : k, shape: s || null, tint: s ? TOWNS[s].tint : null, r0: A.r0, c0: A.c0, r1: A.r0 + SH - 1, c1: A.c0 + SW - 1 });
  }));
  // bridges between neighbouring areas, carved through the walls on both sides
  const BLOCK = new Set(['#', 'm', 'T', 'r', 'R', 'L', 'j', '~', 'w', ' ', 'Z', '^', 'k', 'X']);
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
  // ---------- one open world: the land between the areas is meadow, and only towns keep their walls ----------
  const orand = rng(77);
  for (const reg of regions) {
    if (reg.kind === 'town' || reg.kind === 'boss') continue;
    for (let r = reg.r0; r <= reg.r1; r++) for (let c = reg.c0; c <= reg.c1; c++) {
      const edge = Math.min(r - reg.r0, reg.r1 - r, c - reg.c0, reg.c1 - c);
      if (edge <= 1 && (g[r][c] === '#' || g[r][c] === 'm')) g[r][c] = '.';
    }
  }
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) if (g[r][c] === ' ') g[r][c] = orand() < 0.07 ? 'T' : orand() < 0.012 ? 'r' : '.';
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (r === 0 || c === 0 || r === H - 1 || c === W - 1) g[r][c] = 'm'; // mountains round the edge of the world
  // sinkholes: a treasure islet in a pit too wide to jump. The Gem blinks across.
  for (const [ri, ci] of [[0, 1], [1, 0], [1, 2]]) {
    const cr = R0(ri) + SH + GAP / 2 - 0.5, cc = C0(ci) + SW + GAP / 2 - 0.5;
    for (let r = Math.ceil(cr - 3.5); r <= cr + 3.5; r++) for (let c = Math.ceil(cc - 3.5); c <= cc + 3.5; c++) {
      const d = Math.max(Math.abs(r - cr), Math.abs(c - cc));
      if (d <= 1) g[r][c] = '.';
      else if (d <= 3.5 && (g[r][c] === '.' || g[r][c] === 'T' || g[r][c] === 'r')) g[r][c] = ' ';
    }
    g[Math.floor(cr)][Math.floor(cc)] = '$'; g[Math.ceil(cr)][Math.ceil(cc)] = '*';
  }
  regions.push({ name: 'The Meadows', kind: 'meadow', nolabel: true, r0: 0, c0: 0, r1: H - 1, c1: W - 1 });
  g[spawns.cube[0]][spawns.cube[1]] = 'S';
  return {
    name: 'Shapetown', seed: 101, map: g.map((r) => r.join('')), regions, npcs, spawns, spots,
    version: 3, remap: (r, c) => [r, c], remapPos: (x, z) => [x, z],
  };
}
const TERRAIN = new Set([' ', '#', '.', ',', 'T', '~', '^', 'v', 'u', 'm', 't', 'w', 'r', 'x', 'q']);
export const WORLD = makeWorld();

// ---------- mini-game worlds ----------
// Shape Race courses: floating tracks in the outline of a shape, each with its own terrain.
// Fall off and you pop back at the last flag. path: the racing line (cells), from the start round to it.
export const COURSES = [
  { id: 'square', shape: 'cube', name: 'Hedge Circuit', theme: 'hedges', tint: null, desc: 'A square track with hedge chicanes', at: [0.3, 0.65] },
  { id: 'circle', shape: 'sphere', name: 'Splash Loop', theme: 'ponds', tint: '#a8e6cf', desc: 'A round track through ponds that slow you down', at: [0.5] },
  { id: 'triangle', shape: 'prism', name: 'Dune Dash', theme: 'dunes', tint: '#f2d48f', desc: 'A desert triangle of sand dunes to hop over', at: [0.3, 0.65] },
  { id: 'star', shape: 'star', name: 'Spike Star', theme: 'spikes', tint: '#cdbdf2', desc: 'Ten sharp turns and rising spikes', at: [0.5] },
  { id: 'hex', shape: 'hex', name: 'Hive Hop', theme: 'gaps', tint: '#f3d36b', desc: 'A honeycomb track full of gaps to jump', at: [0.4, 0.75] },
  { id: 'gem', shape: 'gem', name: 'Crystal Mine', theme: 'boulders', tint: '#bcaee6', desc: 'A diamond track with rolling boulders and crystals', at: [0.35, 0.7] },
];
function makeCourse(def) {
  const N = 36, cr = N / 2 - 0.5, cc = N / 2 - 0.5, R = 14;
  let pts = outline(def.shape, 20);
  const ext = Math.max(...pts.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  const v = pts.map(([x, y]) => [cr - (y / ext) * R, cc + (x / ext) * R]);
  const g = Array.from({ length: N }, () => Array(N).fill(' '));
  const n = v.length, edges = v.map((p, i) => [p, v[(i + 1) % n]]);
  const W = 1.6; // half width of the track
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (edges.some(([a, b]) => segDist(r, c, a[0], a[1], b[0], b[1]) <= W)) g[r][c] = '.';
  const put = (r, c, ch) => { if (g[r]?.[c] !== undefined && g[r][c] !== ' ') g[r][c] = ch; };
  // terrain on each side of the shape (not the last one, where the start is)
  edges.forEach(([a, b], i) => {
    if (i === n - 1) return;
    const dr = b[0] - a[0], dc = b[1] - a[1], len = Math.hypot(dr, dc), ur = dr / len, uc = dc / len;
    for (const f of def.at) {
      const pr = a[0] + dr * f, pc = a[1] + dc * f;
      const band = (thick, ch, side = 0) => {
        for (let r = Math.floor(pr - 4); r <= pr + 4; r++) for (let c = Math.floor(pc - 4); c <= pc + 4; c++) {
          const along = (r - pr) * ur + (c - pc) * uc, across = -(r - pr) * uc + (c - pc) * ur;
          if (Math.abs(along) <= thick / 2 && Math.abs(across) <= W + 0.5 && (!side || across * side > 0.2)) put(r, c, ch);
        }
      };
      if (def.theme === 'hedges') band(1, '#', (i + (f > 0.5 ? 1 : 0)) % 2 ? 1 : -1);
      else if (def.theme === 'ponds') band(2.2, '~');
      else if (def.theme === 'dunes') { band(3.2, 'v'); band(1.2, 'u'); }
      else if (def.theme === 'spikes') band(1.2, '^');
      else if (def.theme === 'gaps') band(0.9, ' ');
      else if (def.theme === 'boulders') {
        const r = Math.round(pr), c = Math.round(pc);
        if (g[r]?.[c] && g[r][c] !== ' ') g[r][c] = Math.abs(uc) > Math.abs(ur) ? 'N' : 'M';
      }
    }
    if (def.theme === 'boulders') { // crystals on the outer edge of the track
      for (const f of [0.15, 0.55, 0.9]) {
        const r = Math.round(a[0] + dr * f + uc * W * Math.sign(cc - (a[1] + b[1]) / 2 || 1)), c = Math.round(a[1] + dc * f - ur * W);
        if (g[r]?.[c] === '.' && edges.every(([p, q]) => segDist(r, c, p[0], p[1], q[0], q[1]) > 0.9 || segDist(r, c, a[0], a[1], b[0], b[1]) <= W)) g[r][c] = 'k';
      }
    }
  });
  // flags near the start of every side, so a fall doesn't cost much
  edges.forEach(([a, b]) => { const r = Math.round(a[0] + (b[0] - a[0]) * 0.12), c = Math.round(a[1] + (b[1] - a[1]) * 0.12); if (g[r]?.[c] === '.') g[r][c] = 'C'; });
  const last = edges[n - 1], start = [(last[0][0] + last[1][0]) / 2, (last[0][1] + last[1][1]) / 2];
  const sr = Math.round(start[0]), sc = Math.round(start[1]);
  g[sr][sc] = 'S';
  return { ...def, name: def.name, seed: 300 + COURSES.indexOf(def), map: g.map((r) => r.join('')), npcs: {}, regions: [],
    tint: def.tint, path: [start, ...v, start], cps: edges.slice(0, n - 1).map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), laps: 2, mini: 'race' };
}
for (const c of COURSES) Object.assign(c, { world: makeCourse(c) });

// Inside the Shape Mart, for the Mart Sweep
export const MARKET_INSIDE = (() => {
  const H = 24, W = 32, g = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => (r === 0 || c === 0 || r === H - 1 || c === W - 1 ? '#' : ',')));
  for (const r of [4, 8, 12, 16]) for (const [a, b] of [[4, 13], [18, 27]]) for (let c = a; c <= b; c++) g[r][c] = 'L';
  for (let c = 6; c <= 10; c++) g[20][c] = 'j'; // checkouts
  for (let c = 21; c <= 25; c++) g[20][c] = 'j';
  g[21][15] = 'S';
  return { name: 'Shape Mart', seed: 360, map: g.map((r) => r.join('')), npcs: {}, regions: [], mini: 'sweep' };
})();


// Inside a house you can enter: a cosy room with furniture and the shape who lives there.
// Walk back out of the door (the gap in the bottom wall) to leave.
const RESIDENTS = {
  cube: ['Cubert', 'Boxanne', 'Squaredy', 'Blocky Jr'], sphere: ['Roundy', 'Orbie', 'Bubble', 'Marble'], prism: ['Wedge', 'Tri-ana', 'Sharpie', 'Pyramo'],
  star: ['Twinkletoes', 'Starla', 'Comet', 'Sparky'], hex: ['Quinn', 'Pentagonia', 'Fivel', 'Honeydew'], gem: ['Ruby', 'Jasper', 'Opal', 'Topaz'],
};
const HOME_LINES = [
  ['Oh! A visitor! Come in, come in. Mind the shelves.', 'I like my little house. Four walls, a roof and a nice view of the plaza.'],
  ['Welcome to my home! Would you like some shape tea?', 'When it rains I just stay in here and read. Have you seen the weather bar at the top?'],
  ['Hello there! You found my house. Not many do.', 'Pin a quest in your quest list and an arrow will show you the way. That is how I find the Mart!'],
  ['Make yourself at home! Just do not sit on the cat.', 'At night I watch the stars from my window. The Elder says Star Town never sees the sun.'],
];
export function houseInterior(shape, r0, c0) {
  const H = 9, W = 11, g = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => (r === 0 || c === 0 || r === H - 1 || c === W - 1 ? '#' : ',')));
  const k = (r0 * 7 + c0 * 13) % 4;
  for (let c = 2; c <= 4; c++) g[1][c] = 'L'; // shelves
  for (let c = 7 - (k % 2); c <= 8 - (k % 2); c++) g[2][c] = 'j'; // a table
  if (shape === 'gem' || shape === 'star') g[1][W - 2] = 'k'; // a crystal lamp
  for (let c = 0; c < W; c++) g[H - 1][c] = c === 5 ? ',' : 'U'; // the door, in a low front wall (drawn in game.js)
  g[H - 2][5] = 'S';
  g[4][5] = 'n';
  const name = RESIDENTS[shape][k];
  // a cosy cottage inside: a fireplace with a pot on it, a log pile, a fur rug, a chest, and things on the walls
  const furnish = [{ kind: 'fireplace', cells: [[1, 6], [1, 7]] }, { kind: 'rug', cells: [[5, 5]], fur: true }, { kind: 'chest', cells: [[H - 2, 1]] },
    { kind: 'window', cells: [[3, 0.55]], rot: Math.PI / 2 }, { kind: 'tools', cells: [[0.55, 4]] }, { kind: 'fish', cells: [[4, W - 1.55]], rot: -Math.PI / 2 }, { kind: 'ladder', cells: [[5, 0.75]], rot: Math.PI / 2 }];
  for (const f of furnish) if (f.kind === 'fireplace' || f.kind === 'chest') for (const [r, c] of f.cells) g[r][c] = 'U';
  g[2][6] = g[2][6] === 'j' ? 'j' : ','; // (the table may stand in front of it)
  return { name: `${name}'s house`, id: `house-${r0},${c0}`, seed: 500 + r0 * 3 + c0, map: g.map((r) => r.join('')), regions: [], mini: 'house', room: true, furnish, color: TOWNS[shape].color, tint: TOWNS[shape].tint || '#e9e2d4', diff: 'easy', yaw: 0,
    npcs: { '4,5': { id: `res-${r0},${c0}`, name, lines: HOME_LINES[k], shape, color: TOWNS[shape].color } } };
}

// Your own home, bought at the Property office: bigger homes have more rooms' worth of furniture.
// Furniture stands on 'U' cells (solid); game.js draws each piece from def.furnish.
export function homeInterior(tier, owner, color, shape) {
  const [H, W] = tier >= 3 ? [13, 19] : tier === 2 ? [11, 15] : [9, 11];
  const g = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => (r === 0 || c === 0 || r === H - 1 || c === W - 1 ? '#' : ',')));
  const mid = Math.floor(W / 2), furnish = [];
  const put = (kind, cells, o = {}) => { for (const [r, c] of cells) if (o.solid !== false) g[r][c] = 'U'; furnish.push({ kind, cells, ...o }); };
  // a cosy cottage like the villagers' houses, with more in it the bigger it is
  put('fireplace', [[1, mid], [1, mid + 1]]);
  put('logs', [[1, mid + 2]]);
  put('rug', [[Math.floor(H / 2), mid]], { solid: false, fur: true });
  put('bed', [[1, 1], [2, 1]], { gold: tier >= 3 });
  put('lamp', [[1, 2]]);
  put('pantry', [[1, W - 2]]);
  put('chest', [[H - 2, 1]]);
  put('plant', [[H - 2, W - 2]]);
  put('window', [[3, 0.55]], { solid: false, rot: Math.PI / 2 });
  put('ladder', [[5, 0.75]], { solid: false, rot: Math.PI / 2 });
  put('tools', [[0.55, mid - 2]], { solid: false });
  put('fish', [[3, W - 1.55]], { solid: false, rot: -Math.PI / 2 });
  if (tier === 1) put('table', [[4, W - 3]]);
  else {
    put('sofa', [[4, mid - 1], [4, mid], [4, mid + 1]]);
    put('kitchen', [[1, W - 4], [1, W - 3]]);
    put('books', [[6, 1]], { rot: Math.PI / 2 });
    put('table', [[6, W - 3]]);
    put('plant', [[1, 3]]);
  }
  if (tier >= 3) {
    put('piano', [[9, 1], [9, 2]]);
    put('fountain', [[8, mid]]);
    put('arcade', [[H - 3, W - 2]], { rot: -Math.PI / 2 }); put('arcade', [[H - 4, W - 2]], { rot: -Math.PI / 2 });
    put('lamp', [[H - 2, mid + 3]]); put('window', [[8, W - 1.55]], { solid: false, rot: -Math.PI / 2 });
  }
  for (let c = 0; c < W; c++) g[H - 1][c] = c === mid ? ',' : 'U'; // the door, in a low front wall
  g[H - 2][mid] = 'S';
  return { name: `${owner}'s home`, id: `myhome-${tier}`, seed: 900 + tier, map: g.map((r) => r.join('')), regions: [], mini: 'house', room: true, tint: TOWNS[shape]?.tint || '#e9e2d4', diff: 'easy', yaw: 0,
    npcs: {}, furnish, color };
}

// Palm Island: a little island village in a turquoise lagoon. Sand, a grassy corner, palm trees,
// a hut on stilts, a campfire and a raft. The lagoon is shallow: everyone can wade, the Ball floats.
// R marks something solid you can't walk through (palms, the hut, big rocks); the 3D island is drawn in game.js.
export const PALM_ISLAND = (() => {
  const H = 30, W = 40, CRr = 14.5, CCc = 19, g = Array.from({ length: H }, () => Array(W).fill('~'));
  const inIsle = (r, c, k = 1) => ((r - CRr) / (7.2 * k)) ** 2 + ((c - CCc) / (13 * k)) ** 2 <= 1;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (inIsle(r, c)) g[r][c] = '.';
  const solid = [[10, 10], [8, 16], [9, 25], [13, 8], [17, 11], [19, 26], [10, 29], [16, 30]]; // palms and rocks
  for (const [r, c] of solid) g[r][c] = 'R';
  for (const [r, c] of [[11, 20], [11, 21], [12, 20], [12, 21]]) g[r][c] = 'R'; // the hut
  g[16][24] = 'R'; // the campfire
  g[19][15] = 'S';
  for (const [r, c] of [[18, 8], [8, 20], [20, 22]]) g[r][c] = '*'; // shells with gems in them
  g[17][19] = 'n'; g[14][12] = 'n'; g[13][27] = 'n';
  return {
    name: 'Palm Island', id: 'island', seed: 777, mini: 'island', decor: 'island', diff: 'easy', yaw: 0, tint: '#f2dca4',
    tintAt: (r, c) => (r >= 9 && r <= 17 && c >= 8 && c <= 17 && inIsle(r, c, 0.82) ? '#7cc95a' : '#f2dca4'), // a grassy corner on the sand
    map: g.map((r) => r.join('')), regions: [],
    npcs: {
      '17,19': { id: 'isle-sandy', name: 'Sandy', shape: 'sphere', color: '#ffb703', lines: ['Welcome to Palm Island! Kick off your shoes. Oh, you have no feet. Never mind!', 'The water round the island is shallow. Wade in, or float if you are a Ball.', 'There are three shells with gems hidden on the beach. Can you find them?'] },
      '14,12': { id: 'isle-coco', name: 'Coco', shape: 'prism', color: '#8ac926', lines: ['I grow the coconuts. Well, the palms do. I just watch.', 'See the stone arch out in the water? The waves carved it, one splash at a time.'] },
      '13,27': { id: 'isle-shelly', name: 'Shelly', shape: 'star', color: '#ff7aa8', lines: ['Hi! I keep the campfire going. At night we tell stories round it.', 'One day I will sail that raft all the way to the far island. One day!'] },
    },
  };
})();

// The cosy towns: each shape's town again as its own little world, in the soft low-poly look of Palm Island.
// Square Town sits on open farmland, Circle Town on a round island, Triangle Town on a mountain top and
// Star Town on a star-shaped island floating in the night sky. layout tells the 3D builder where things go;
// the same cells are solid in the map, so you bump into what you see.
function cozyWorld({ id, name, decor, tint, tintAt, inside = () => true, fill = '.', layout, spawn, gems, npcs, extra, night = false, hint }) {
  const H = 30, W = 40, g = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => (inside(r, c) ? '.' : fill)));
  const block = (r, c, h = 2, w = 2) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (g[r + i]?.[c + j]) g[r + i][c + j] = 'R'; };
  for (const [r, c] of layout.houses) block(r, c);
  for (const [r, c] of layout.trees) block(r, c, 1, 1);
  for (const [r, c, h = 2, w = 2] of layout.solid || []) block(r, c, h, w);
  extra?.(g);
  g[spawn[0]][spawn[1]] = 'S';
  for (const [r, c] of gems) g[r][c] = '*';
  const npcMap = {};
  for (const n of npcs) { g[n.at[0]][n.at[1]] = 'n'; npcMap[n.at.join(',')] = { id: `${id}-${n.name.toLowerCase()}`, name: n.name, shape: n.shape, color: n.color, lines: n.lines }; }
  return { name, id, seed: id.length * 977, mini: 'island', decor, diff: 'easy', yaw: 0, tint, tintAt, map: g.map((r) => r.join('')), regions: [], npcs: npcMap, layout, night, hint };
}
const crossPath = (r, c) => (r >= 14 && r <= 15) || (c >= 19 && c <= 20);

// Square Town: a village of cube cottages round a fountain plaza, out on open farmland
export const SQUARE_LAND = cozyWorld({
  id: 'squareland', name: 'Square Town', decor: 'square', hint: 'walk home from the signpost down the road', tint: '#8fd16a',
  tintAt: (r, c) => (crossPath(r, c) ? '#d8ccb4' : '#8fd16a'),
  layout: {
    houses: [[8, 7, '#ff8fa3', '#d9536b', 1], [8, 13, '#ffd166', '#e09a2b', 1], [8, 25, '#8ecae6', '#3d8bbf', 1], [8, 31, '#cdb4db', '#8f6fb0', 1], [19, 7, '#b9e769', '#6aa84f', -1], [19, 31, '#ffb4a2', '#e0785f', -1]],
    trees: [[11, 6], [17, 6], [11, 33], [17, 33], [21, 14], [11, 17], [11, 22], [18, 15], [4, 10], [3, 28], [24, 30], [25, 9]],
    solid: [[14, 19], [18, 25]], // the fountain and the windmill
    home: [26, 19.5],
  },
  spawn: [23, 20], gems: [[12, 10], [17, 29], [20, 10]],
  npcs: [
    { at: [16, 16], name: 'Tilly', shape: 'cube', color: '#ff8fa3', lines: ['Welcome to Square Town! Everything here is nice and square, just how we like it.', 'Our fountain has a golden cube on top. It spins all day long and never gets dizzy.', 'Three crates by the houses have gems in them. Go and have a look!'] },
    { at: [12, 27], name: 'Boxer', shape: 'cube', color: '#8ecae6', lines: ['I built the windmill myself. Four square sails, of course.', 'The fields all round are square too. Square wheat makes square bread!'] },
    { at: [17, 11], name: 'Maple', shape: 'cube', color: '#b9e769', lines: ['I plant the cube trees. They grow one block at a time.', 'The lamps along the paths are my favourite. Little cubes of sunshine!', 'Follow the road south to the signpost when you want to go home.'] },
  ],
});

// Circle Town: dome houses in a ring round a round pond, on a round island in the sea
const CIR = (r, c) => Math.hypot(r - 14.5, c - 19.5);
const ring = (n, rad, off = 0) => Array.from({ length: n }, (_, k) => { const a = off + (k / n) * Math.PI * 2; return [Math.round(14.5 + Math.sin(a) * rad * 0.82), Math.round(19.5 + Math.cos(a) * rad)]; });
export const CIRCLE_ISLE = cozyWorld({
  id: 'circleisle', name: 'Circle Isle', decor: 'circle', fill: '~', hint: 'sail home from the raft at the end of the pier', tint: '#8fd16a',
  inside: (r, c) => CIR(r, c) <= 10.6 || (r >= 24 && r <= 27 && c >= 19 && c <= 20),
  tintAt: (r, c) => (r >= 25 ? '#c89b63' : CIR(r, c) > 9.2 ? '#f4e0a8' : Math.abs(CIR(r, c) - 3.6) < 0.8 ? '#d8ccb4' : '#8fd16a'),
  layout: {
    houses: ring(6, 6.6, 0).map(([r, c], k) => [r - 1, c - 1, ['#ff8fa3', '#8ecae6', '#ffd166', '#b9e769', '#cdb4db', '#ffb4a2'][k]]),
    trees: [...ring(8, 9, 0.2), [11, 14], [18, 25]],
    solid: [[14, 19], [6, 26, 1, 1]], // the pond fountain and the lighthouse
    home: [27, 19.5],
  },
  spawn: [22, 20], gems: [[9, 15], [19, 13], [10, 25]],
  npcs: [
    { at: [17, 17], name: 'Pebble', shape: 'sphere', color: '#4cc9f0', lines: ['Welcome to Circle Isle! Round houses, round trees, a round island. We do love a circle.', 'Walk all the way round the island and you end up right back where you started. Magic!', 'Three gems are hidden round the edge of the village.'] },
    { at: [12, 23], name: 'Bubbles', shape: 'sphere', color: '#ff7aa8', lines: ['The lighthouse spins its light round and round so the boats find us.', 'I float in the sea every morning. Balls float, you know!'] },
    { at: [20, 22], name: 'Roly', shape: 'sphere', color: '#ffd23f', lines: ['The raft at the end of the pier sails you home whenever you like.', 'Our pond is perfectly round. I measured it with my own roundness.'] },
  ],
});

// Triangle Town: A-frame houses, tents and pine trees on a mountain top above the clouds
export const TRIANGLE_PEAK = cozyWorld({
  id: 'trianglepeak', name: 'Triangle Heights', decor: 'triangle', hint: 'ride the cable car at the edge back down', tint: '#9ccf6a',
  tintAt: (r, c) => (crossPath(r, c) ? '#cdb79a' : '#9ccf6a'),
  layout: {
    houses: [[7, 7, '#ff8c42'], [7, 13, '#e63946'], [7, 25, '#f4a261'], [7, 31, '#e76f51'], [20, 7, '#ffb703'], [20, 30, '#d62828']],
    trees: [[11, 5], [12, 9], [17, 5], [11, 34], [17, 34], [16, 30], [22, 14], [10, 22], [10, 17], [4, 19], [4, 22], [25, 5], [25, 33]],
    solid: [[14, 19], [20, 24, 1, 1], [20, 26, 1, 1]], // the pyramid and two tents
    home: [24, 19.5],
  },
  spawn: [21, 20], gems: [[12, 11], [17, 28], [6, 20]],
  npcs: [
    { at: [16, 16], name: 'Peaky', shape: 'prism', color: '#ff8c42', lines: ['Welcome to Triangle Heights, the town on top of the mountain!', 'Up here you can see the clouds from above. Do not look down if you get dizzy.', 'Three gems are hidden round the town. Pointy eyes find them fast!'] },
    { at: [12, 27], name: 'Wedge', shape: 'prism', color: '#e63946', lines: ['Our houses are triangles so the snow slides right off the roofs.', 'The pyramid in the middle was here before any of us. Nobody knows who built it.'] },
    { at: [18, 12], name: 'Tent', shape: 'prism', color: '#ffb703', lines: ['I camp out every night. Triangle tents are the best tents.', 'The cable car at the edge takes you back down the mountain.'] },
  ],
});

// Star Town: a star-shaped island floating in the night sky, with star-topped towers and a big moon
const STAR_PTS = Array.from({ length: 5 }, (_, k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; return [14.5 + Math.sin(a) * 10.5, 19.5 + Math.cos(a) * 13]; });
export const STAR_SKY = cozyWorld({
  id: 'starsky', name: 'Star Sky Town', decor: 'star', night: true, hint: 'float home in the balloon at the edge', tint: '#b8a9e6',
  tintAt: (r, c) => (CIR(r, c) < 3.4 ? '#e3dcff' : '#b8a9e6'),
  layout: {
    houses: STAR_PTS.map(([r, c], k) => [Math.round(14.5 + (r - 14.5) * 0.62) - 1, Math.round(19.5 + (c - 19.5) * 0.62) - 1, ['#ffd23f', '#ff7aa8', '#7bdff2', '#c77dff', '#ffe66d'][k]]),
    trees: [[10, 13], [10, 26], [19, 12], [19, 27], [15, 9], [15, 30], [6, 16], [6, 23]],
    solid: [[14, 19]], // the star statue
    home: [24, 19.5],
    points: STAR_PTS,
  },
  spawn: [21, 20], gems: [[5, 19], [11, 7], [22, 12]],
  npcs: [
    { at: [17, 16], name: 'Twinkle', shape: 'star', color: '#ffd23f', lines: ['Welcome to Star Sky Town, floating up among the stars!', 'It is always night up here. We like it that way: it is when we shine brightest.', 'Three gems are hidden on the star points. Follow the sparkle!'] },
    { at: [12, 23], name: 'Comet', shape: 'star', color: '#ff7aa8', lines: ['Every house here has a star on top. Mine is the pink one.', 'See the moon? It is so close you could almost bounce on it.'] },
    { at: [17, 23], name: 'Nova', shape: 'star', color: '#7bdff2', lines: ['The balloon by the edge floats you home whenever you like.', 'Do not worry about falling: the clouds down there are very soft.'] },
  ],
});

// Shape Peak: a mountain you climb. One path spirals up around it, ring after ring, with stairs,
// gaps, spikes, rolling boulders, stepping stones and enemies on the ledges, and treasure on
// floating islands for those who dare. Falling means starting again from the last flag.
export const PEAK_LEGS = ['Base Camp', 'Windy Ledges', 'Spike Ridge', 'Cloud Steps', 'The Summit'];
export const CLIMB = (() => {
  const N = 53, C = 26, h0 = 20;
  const g = Array.from({ length: N }, () => Array(N).fill(' '));
  const lv = Array.from({ length: N }, () => Array(N).fill(0));
  // the path: a square spiral, legs getting shorter by 4 every two legs
  const legs = [];
  let r = C + h0, c = C - h0, len = 2 * h0, dir = 0, S = 0;
  const D = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  for (let i = 0; len >= 4; i++) {
    const [dr, dc] = D[dir];
    legs.push({ i, r0: r, c0: c, dr, dc, len, s0: S, ring: Math.floor((i + 1) / 4) });
    r += dr * len; c += dc * len; S += len; dir = (dir + 1) % 4;
    if (i >= 2 && i % 2 === 0) len -= 4;
  }
  // every cell near the path belongs to the nearest leg (ties: the inner, higher one)
  const own = Array.from({ length: N }, () => Array(N).fill(null));
  for (let rr = 0; rr < N; rr++) for (let cc = 0; cc < N; cc++) {
    let best = null;
    for (const L of legs) {
      const t = Math.max(0, Math.min(L.len, (rr - L.r0) * L.dr + (cc - L.c0) * L.dc));
      const pr = L.r0 + L.dr * t, pc = L.c0 + L.dc * t, d = Math.max(Math.abs(rr - pr), Math.abs(cc - pc));
      if (d <= 2 && (!best || d < best.d || (d === best.d && L.i > best.L.i))) best = { L, d, t, across: (rr - pr) * -L.dc + (cc - pc) * L.dr };
    }
    if (best) own[rr][cc] = best;
  }
  // the height along the path: stairs, flat stretches for the hazards, and a double-height step
  const HAZ = ['gap', 'spikes', 'boulder', 'stones', 'gap2', 'double', 'spikes', 'stones', 'boulder', 'gap2', 'double', 'spikes', 'stones'];
  const levelAt = [];
  let L0 = 0;
  for (const L of legs) {
    L.base = levelAt.length;
    for (let t = 0; t <= L.len; t++) {
      const f = t / L.len;
      let up = 0;
      if (f > 0.12 && f < 0.42 && t % 6 === 0) up = 1; // stairs
      if (f >= 0.75 && f < 0.97 && t % 6 === 0) up = 1;
      if (HAZ[L.i % HAZ.length] === 'double' && t === Math.round(L.len * 0.6)) up = 2; // needs a double jump
      L0 += up;
      levelAt.push(L0);
    }
    L.top = L0;
  }
  const lvAt = (L, t) => levelAt[L.base + Math.max(0, Math.min(L.len, Math.round(t)))];
  for (let rr = 0; rr < N; rr++) for (let cc = 0; cc < N; cc++) {
    const o = own[rr][cc];
    if (!o) continue;
    g[rr][cc] = '.';
    lv[rr][cc] = lvAt(o.L, o.t);
  }
  const top = L0 + 1;
  // the summit: a plateau in the middle
  for (let rr = C - 3; rr <= C + 3; rr++) for (let cc = C - 3; cc <= C + 3; cc++) { g[rr][cc] = '.'; lv[rr][cc] = top; }
  const cell = (L, t, across = 0) => [Math.round(L.r0 + L.dr * t - L.dc * across), Math.round(L.c0 + L.dc * t + L.dr * across)];
  const put = (L, t, across, ch) => { const [rr, cc] = cell(L, t, across); if (own[rr]?.[cc]?.L === L) g[rr][cc] = ch; };
  const pickups = [];
  for (const L of legs) {
    const hz = HAZ[L.i % HAZ.length], a = Math.round(L.len * 0.48), b = Math.round(L.len * 0.72), mid = Math.round((a + b) / 2);
    if (L.i > 0) put(L, 1, 0, 'C'); // a flag at the start of every leg
    if (hz === 'gap' || hz === 'gap2') for (let k = 0; k < (hz === 'gap2' && L.ring > 0 ? 2 : 1); k++) for (const x of [-2, -1, 0, 1, 2]) put(L, mid + k, x, ' ');
    if (hz === 'spikes') for (const t of [a + 1, mid, b - 1]) for (const x of [-2, -1, 0, 1, 2]) put(L, t, x, '^');
    if (hz === 'boulder') { put(L, a + 1, -1, L.dr ? 'N' : 'M'); put(L, b - 1, 1, L.dr ? 'N' : 'M'); }
    if (hz === 'stones') for (let t = a; t <= b; t++) for (const x of [-2, -1, 0, 1, 2]) if ((t + x + 4) % 2) put(L, t, x, ' ');
    // gems on the stairs, pickups between the hazards
    put(L, Math.round(L.len * 0.3), (L.i % 3) - 1, '*');
    put(L, Math.round(L.len * 0.86), 1 - (L.i % 3), '*');
    const [pr, pc] = cell(L, Math.round(L.len * 0.08), 0);
    if (L.i % 2 === 0) pickups.push({ kind: 'heart', r: pr, c: pc });
    const [qr, qc] = cell(L, Math.round(L.len * 0.4), L.i % 2 ? -1 : 1);
    pickups.push({ kind: L.i % 3 === 2 ? 'potion' : 'ammo', r: qr, c: qc });
    const [cr, cc2] = cell(L, Math.round(L.len * 0.9), 0);
    if (L.i % 3 === 1) pickups.push({ kind: 'coins', r: cr, c: cc2 });
    // a floating island with a chest off the outer edge (a double jump across the gap)
    if (L.i >= 1 && L.i <= 3) {
      const t = Math.round(L.len * 0.55); // the spiral turns left, so right of travel (negative across) is outside
      const [ir, ic] = cell(L, t, -5);
      const base = lvAt(L, t) + 2;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = ir + dr, cc = ic + dc;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N || own[rr][cc]) continue;
        g[rr][cc] = '.'; lv[rr][cc] = base;
      }
      if (!own[ir]?.[ic]) g[ir][ic] = '$';
    }
  }
  // start
  const L0g = legs[0];
  const [sr, sc] = cell(L0g, 2, 0); g[sr][sc] = 'S';
  g[C][C + 2] = '$'; // the summit treasure
  // areas (inner first) and who lives there
  const regions = PEAK_LEGS.map((name, k) => {
    const h = [3.5, 9.5, 13.5, 17.5, 23][4 - k];
    return { name, kind: 'wild', r0: Math.floor(C - h), c0: Math.floor(C - h), r1: Math.ceil(C + h), c1: Math.ceil(C + h) };
  }).reverse();
  return {
    name: 'Shape Peak', seed: 410, map: g.map((x) => x.join('')), levels: lv, step: 0.8, npcs: {}, regions, mini: 'climb', combat: true,
    tint: '#cfd8e3', cliff: 'mtn', chestValue: 150,
    // grass at the bottom, then rock, then grey stone, snow at the top
    tintAt: (r, c) => { const f = lv[r][c] / top; return f < 0.25 ? '#a6d67e' : f < 0.5 ? '#d2be9c' : f < 0.78 ? '#c9d0dc' : '#f4f8ff'; }, pickups, summit: { r: C, c: C, y: top * 0.8 }, top,
    spawns: { 'Base Camp': { blob: 7 }, 'Windy Ledges': { blob: 5, spiker: 3 }, 'Spike Ridge': { blob: 4, spiker: 4, brute: 1 }, 'Cloud Steps': { blob: 3, spiker: 3, brute: 2 }, 'The Summit': { brute: 1 } },
  };
})();

// ---------- more worlds: the Worlds board (main.js) lists these next to the race courses ----------
// a grid of open sky to draw a world on
const sky = (H, W, ch = ' ') => Array.from({ length: H }, () => Array(W).fill(ch));
const putIn = (g, r, c, ch) => { if (g[r] && g[r][c] !== undefined) g[r][c] = ch; };
const box = (g, r0, c0, r1, c1, ch) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) putIn(g, r, c, ch); };

// Lava Leap: an obstacle course of floating platforms over a sea of lava. Jump pads, thin beams,
// spike strips, rolling boulders and stairs, with a flag after every part. Reach the portal.
// Obstacle courses ("obby"): parts one after another, a flag between every two, a portal at the end.
// parts: pads (stepping stones), beam (a one-wide bridge), spikes, stairs (up a level), boulder (rolling boulders),
// zig (zigzag steps), hop (single blocks, side to side)
function obbyCourse({ id, name, seed, parts, tint, extra = {} }) {
  const W = 15;
  const rows = []; // built bottom-up, flipped at the end
  const lv = [];
  let level = 0;
  const row = (cells, h = level) => { const g = Array(W).fill(' '); for (const [c, ch] of cells) g[c] = ch; rows.push(g); lv.push(Array(W).fill(h)); };
  const span = (a, b, ch = '.') => Array.from({ length: b - a + 1 }, (_, i) => [a + i, ch]);
  const mid = 7;
  // the start platform
  for (let i = 0; i < 4; i++) row(span(4, 10));
  rows[1][mid] = 'S';
  const flag = () => { row(span(5, 9)); row([...span(5, 9)].map(([c]) => [c, c === mid ? 'C' : '.'])); row(span(5, 9)); };
  parts.forEach((p, k) => {
    if (p !== 'stairs') row([]); // a gap before every part
    if (p === 'pads') for (let i = 0; i < 4; i++) { const c = i % 2 ? 8 : 5; row(span(c, c + 1)); row(span(c, c + 1, i === 3 ? '*' : '.')); row([]); }
    if (p === 'beam') { for (let i = 0; i < 7; i++) row([[mid, i === 3 ? '*' : '.']]); }
    if (p === 'spikes') { for (let i = 0; i < 6; i++) row(span(5, 9, i % 2 ? '^' : '.')); }
    if (p === 'stairs') { for (let i = 0; i < 5; i++) { level++; row(span(5, 9)); } }
    if (p === 'boulder') { for (let i = 0; i < 6; i++) row(span(2, 12).map(([c, ch]) => [c, i % 3 === 1 && c === 2 + i ? 'M' : ch])); }
    if (p === 'zig') { for (let i = 0; i < 8; i++) { const c = 4 + (i % 4) * 2; row([[c, '.'], [c + 1, i === 7 ? '*' : '.']]); } }
    if (p === 'hop') { for (let i = 0; i < 6; i++) { row([[[6, 7, 8, 7][i % 4], i === 5 ? '*' : '.']]); row([]); } }
    row([]);
    if (k < parts.length - 1) flag();
  });
  // the finish
  row(span(4, 10)); row(span(4, 10)); row(span(4, 10)); row(span(4, 10));
  rows[rows.length - 2][mid] = 'F';
  rows.reverse(); lv.reverse();
  return { id, name, seed, map: rows.map((r) => r.join('')), levels: lv, step: 0.8, npcs: {}, mini: 'obby',
    regions: [], tint, cliff: 'mtn', yaw: 0, ...extra };
}
export const LAVA_LEAP = obbyCourse({ id: 'lava', name: 'Lava Leap', seed: 410, tint: '#5b4a52', extra: { lava: true },
  parts: ['pads', 'beam', 'spikes', 'stairs', 'boulder', 'pads', 'zig', 'spikes', 'beam', 'boulder', 'stairs', 'pads'] });
// Frosty Falls: an icy course over a freezing lake (fall in and you are back at your flag)
export const FROST_FALLS = obbyCourse({ id: 'frost', name: 'Frosty Falls', seed: 440, tint: '#d6ecf7', extra: { sea: '#8fd6f2', seaGlow: '#ffffff' },
  parts: ['pads', 'hop', 'beam', 'stairs', 'zig', 'spikes', 'hop', 'pads', 'stairs', 'beam', 'hop', 'boulder', 'zig', 'pads'] });
// Cloud Hop: the hardest course, high in the sky on single blocks and thin beams
export const CLOUD_HOP = obbyCourse({ id: 'cloud', name: 'Cloud Hop', seed: 450, tint: '#f3eefc',
  parts: ['hop', 'beam', 'pads', 'hop', 'stairs', 'zig', 'hop', 'beam', 'stairs', 'hop', 'spikes', 'zig', 'hop', 'beam', 'stairs', 'hop'] });

// Hedge Maze: a garden maze with gems in its dead ends and crystals in its hedges. Find them all in time.
export const HEDGE_MAZE = (() => {
  const N = 31, g = sky(N, N, '#'), rand = rng(515), seen = new Set(['1,1']), stack = [[1, 1]];
  g[1][1] = '.';
  while (stack.length) { // carve the maze
    const [r, c] = stack[stack.length - 1];
    const nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dr, dc]) => [r + dr, c + dc, r + dr / 2, c + dc / 2]).filter(([nr, nc]) => nr > 0 && nc > 0 && nr < N - 1 && nc < N - 1 && !seen.has(nr + ',' + nc));
    if (!nb.length) { stack.pop(); continue; }
    const [nr, nc, mr, mc] = nb[Math.floor(rand() * nb.length)];
    g[mr][mc] = '.'; g[nr][nc] = '.'; seen.add(nr + ',' + nc); stack.push([nr, nc]);
  }
  for (let i = 0; i < 70; i++) { // a few shortcuts, so it is not too strict
    const r = 1 + Math.floor(rand() * (N - 2)), c = 1 + Math.floor(rand() * (N - 2));
    if (g[r][c] === '#' && ((g[r - 1][c] === '.' && g[r + 1][c] === '.') || (g[r][c - 1] === '.' && g[r][c + 1] === '.'))) g[r][c] = '.';
  }
  for (const [r, c] of [[7, 7], [7, 23], [23, 7], [23, 23], [15, 15]]) box(g, r - 1, c - 1, r + 1, c + 1, '.'); // little gardens
  const open = (r, c) => g[r]?.[c] === '.';
  let gems = 0;
  for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
    if (g[r][c] !== '.') continue;
    const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dr, dc]) => !open(r + dr, c + dc)).length;
    if (walls === 3 && gems < 22 && rand() < 0.8) { g[r][c] = '*'; gems++; }
  }
  for (const [r, c] of [[7, 7], [7, 23], [23, 7], [23, 23], [15, 15]]) g[r][c] = '*';
  for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) if (g[r][c] === '#' && rand() < 0.06 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => open(r + dr, c + dc))) g[r][c] = 'k';
  box(g, N - 4, 14, N - 2, 16, '.'); g[N - 1][15] = '.'; g[N - 3][15] = 'S';
  return { id: 'maze', name: 'Hedge Maze', seed: 460, map: g.map((r) => r.join('')), npcs: {}, mini: 'gems', time: 180, combat: true,
    regions: [], tint: '#9ccc65' };
})();

// Snow Fort: a snowy arena with fort walls to hide behind, and more enemies than Shape Rush.
export const SNOW_FORT = (() => {
  const H = 30, W = 30, g = sky(H, W, '.'), rand = rng(123);
  box(g, 0, 0, H - 1, W - 1, '#'); box(g, 1, 1, H - 2, W - 2, '.');
  for (const [r0, c0, r1, c1] of [[6, 5, 6, 10], [6, 19, 6, 24], [12, 3, 16, 3], [12, 26, 16, 26], [11, 12, 11, 17], [18, 12, 18, 17], [11, 12, 13, 12], [16, 17, 18, 17]]) box(g, r0, c0, r1, c1, '#');
  for (let i = 0; i < 16; i++) { const r = 2 + Math.floor(rand() * (H - 4)), c = 2 + Math.floor(rand() * (W - 4)); if (g[r][c] === '.' && Math.abs(r - 26) + Math.abs(c - 15) > 5) g[r][c] = rand() < 0.6 ? 'T' : 'r'; }
  g[26][15] = 'S';
  return { id: 'fort', name: 'Snow Fort', seed: 470, map: g.map((r) => r.join('')), npcs: {}, mini: 'rush', combat: true, noRespawn: true, chestValue: 0,
    regions: [{ name: 'Snow Fort', r0: 1, c0: 1, r1: H - 2, c1: W - 2, kind: 'wild', tint: '#eef4f8' }],
    spawns: { 'Snow Fort': { blob: 12, spiker: 6, brute: 3 } }, tint: '#eef4f8' };
})();

// Sky Treasure: islands floating in the clouds, each with gems. Grab as many as you can before time runs out.
export const SKY_TREASURE = (() => {
  const N = 44, g = sky(N, N), lv = Array.from({ length: N }, () => Array(N).fill(0)), rand = rng(777);
  const isles = [{ r: 38, c: 22, rad: 3, h: 0 }];
  let tries = 0;
  while (isles.length < 16 && tries++ < 2000) {
    const from = isles[Math.floor(rand() * isles.length)], rad = 1.6 + rand() * 1.6, a = rand() * Math.PI * 2, d = from.rad + rad + 1 + rand() * 0.5;
    const r = from.r + Math.sin(a) * d, c = from.c + Math.cos(a) * d;
    if (r < rad + 1 || c < rad + 1 || r > N - rad - 2 || c > N - rad - 2) continue;
    if (isles.some((o) => o !== from && Math.hypot(o.r - r, o.c - c) < o.rad + rad + 0.9)) continue;
    isles.push({ r, c, rad, h: Math.max(0, Math.min(3, from.h + (rand() < 0.45 ? 1 : rand() < 0.3 ? -1 : 0))) });
  }
  for (const o of isles) for (let r = Math.floor(o.r - o.rad); r <= o.r + o.rad; r++) for (let c = Math.floor(o.c - o.rad); c <= o.c + o.rad; c++)
    if (Math.hypot(r - o.r, c - o.c) <= o.rad && g[r]?.[c] !== undefined) { g[r][c] = '.'; lv[r][c] = o.h; }
  isles.forEach((o, i) => {
    const r = Math.round(o.r), c = Math.round(o.c);
    if (i === 0) { g[r][c] = 'S'; return; }
    g[r][c] = '*';
    if (o.rad > 2.2) { putIn(g, r - 1, c + 1, '*'); putIn(g, r + 1, c - 1, '*'); }
  });
  return { id: 'sky', name: 'Sky Treasure', seed: 420, map: g.map((r) => r.join('')), levels: lv, step: 0.8, npcs: {}, mini: 'gems', time: 120, combat: true,
    regions: [], tint: '#bfe3c0', cliff: 'mtn' };
})();

// Shape Rush: a walled arena full of enemies. They don't come back: defeat every last one.
export const BLOB_RUSH = (() => {
  const H = 26, W = 26, g = sky(H, W, '.');
  box(g, 0, 0, H - 1, W - 1, '#'); box(g, 1, 1, H - 2, W - 2, '.');
  const rand = rng(99);
  for (let i = 0; i < 14; i++) { const r = 3 + Math.floor(rand() * (H - 6)), c = 3 + Math.floor(rand() * (W - 6)); if (Math.abs(r - 22) + Math.abs(c - 13) > 5) g[r][c] = rand() < 0.5 ? 'T' : 'r'; }
  box(g, 11, 11, 14, 14, 'v'); // a low hill in the middle
  g[22][13] = 'S';
  return { id: 'rush', name: 'Shape Rush', seed: 430, map: g.map((r) => r.join('')), npcs: {}, mini: 'rush', combat: true, noRespawn: true, chestValue: 0,
    regions: [{ name: 'Shape Rush', r0: 1, c0: 1, r1: H - 2, c1: W - 2, kind: 'wild', tint: '#d9c9a3' }],
    spawns: { 'Shape Rush': { blob: 10, spiker: 4, brute: 2 } }, tint: '#d9c9a3' };
})();

// Team missions: they need several players, of the right shapes, together.
// Every player has a lane behind a gate only their shape fits through. A button in each lane opens
// the door in the next lane, so nobody gets through without a friend. At the top, everyone stands on
// a pad of their own shape at the same moment and the golden team gate opens to the portal.
//   A  team pad (its shape: def.pads)     W  golden team gate (opens when every pad is held at once)
const LANE_GATE = { cube: 'c', sphere: 'o', prism: 'p', star: 's', hex: 'h', gem: 'g', any: '.' };
export const MISSIONS = [
  { id: 'duo', name: 'Circle & Square', need: ['sphere', 'cube'], hz: ['^', ' '], desc: 'One circle and one square open the way for each other.', reward: 400 },
  { id: 'starring', name: 'Starlight Trio', need: ['sphere', 'sphere', 'star'], hz: [' ', 'M'], desc: 'Two circles and a star. The star holds the key.', reward: 600 },
  { id: 'tower', name: 'Pointy Pals', need: ['prism', 'star'], hz: ['M', '^'], desc: 'A triangle and a star, the two pointy ones, cross the boulder halls together.', reward: 450 },
  { id: 'gems', name: 'Gem Heist', need: ['gem', 'cube', 'prism'], hz: ['^', 'M'], desc: 'A gem, a square and a triangle crack the vault.', reward: 650 },
  { id: 'crew', name: 'Any Three', need: ['any', 'any', 'any'], hz: [' ', '^'], desc: 'Any three shapes. Teamwork is all it takes.', reward: 500 },
  { id: 'all', name: 'Full House', need: ['cube', 'sphere', 'prism', 'star'], hz: ['^', ' '], desc: 'One of every shape. The biggest treasure in Shapetown.', reward: 1500 },
];
function makeMission(m) {
  const n = m.need.length, lanes = 4 * n - 1, W = Math.max(15, lanes + 2), H = 26, x0 = Math.floor((W - lanes) / 2);
  const g = sky(H, W, '#'), pads = {}, links = {};
  box(g, 1, 1, 6, W - 2, '.');         // the hall at the top
  box(g, 20, 1, 24, W - 2, '.');       // the start hall
  const L0 = 7, L1 = 19;
  const laneC = (i) => x0 + i * 4;     // the left cell of lane i
  for (let i = 0; i < n; i++) {
    const a = laneC(i), sh = m.need[i];
    box(g, L0, a, L1, a + 2, '.');
    for (let c = a; c <= a + 2; c++) { g[8][c] = 'D'; g[18][c] = LANE_GATE[sh]; }
    // hazards (alternate per lane)
    const hz = m.hz[i % m.hz.length], hz2 = m.hz[(i + 1) % m.hz.length];
    for (const [r, h] of [[11, hz], [14, hz2]]) {
      if (h === 'M') g[r][a] = 'M';
      else for (let c = a; c <= a + 2; c++) g[r][c] = h;
    }
    g[16][a] = 'B';
    // this lane's button opens the next lane's door
    const nb = laneC((i + n - 1) % n);
    for (let c = a; c <= a + 2; c++) links[8 + ',' + c] = 16 + ',' + nb;
    g[5][a + 1] = 'A'; pads[5 + ',' + (a + 1)] = sh;
    if (i % 2 === 0) g[12][a + 2] = '*';
  }
  for (let c = 1; c < W - 1; c++) g[3][c] = 'W';
  g[1][Math.floor(W / 2)] = 'F';
  for (const c of [2, W - 3]) g[1][c] = '*';
  g[2][Math.floor(W / 2) - 2] = '*'; g[2][Math.floor(W / 2) + 2] = '*';
  g[22][Math.floor(W / 2)] = 'S';
  return { id: 'team-' + m.id, name: m.name, seed: 500 + MISSIONS.indexOf(m), map: g.map((r) => r.join('')), npcs: {}, regions: [], pads, links,
    mini: 'team', shared: true, tint: '#cfe0ff', need: m.need, reward: m.reward };
}
for (const m of MISSIONS) Object.assign(m, { world: makeMission(m) });
