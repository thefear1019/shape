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
// Shape Isles terrain:
//   v  low ledge (jump up)   u  high ground (double or high jump)   m  mountain   t  tunnel under a mountain
//   w  river (it sweeps you back; build a bridge)   r  boulder (break it)   x  cracked wall (rush or smash it)
//   q  secret passage: looks like a hedge, but you can walk through
// (Doors open from their nearest button/plate, so one map can hold several puzzles.)
// Each level map is checked by a solver to be finishable with every gem reachable.

export const SHAPES = ['cube', 'sphere', 'prism', 'star', 'hex', 'gem'];
export const CELL = 2;
export const SHRINES = { 1: 'sphere', 2: 'prism', 3: 'star', 4: 'hex', 5: 'gem' };
const GATE_SHAPE = { c: 'cube', o: 'sphere', p: 'prism', s: 'star', h: 'hex', g: 'gem' };
export const SOLID = new Set(['#', 'T', 'R', '~', 'n', 'm', 'r', 'x']); // you can't walk into these (r, x and T can be broken)
// Shape Isles terrain: raised ground you jump up onto (height in world units; a cell is 2 wide)
export const HEIGHT = { v: 0.8, u: 1.6 };
// Shape Isles keys: each shrine holds one, and a key opens the locked gates of its colour.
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
  st.regionAt = (r, c) => d.regions?.find((g) => r >= g.r0 && r <= g.r1 && c >= g.c0 && c <= g.c1)?.name || null;
  return st;
}

// Stars: 1 for finishing, +1 for every gem, +1 for beating par.
export function starsFor(i, time, gems, total) {
  return 1 + (gems >= total ? 1 : 0) + (time <= STAGES[i].par ? 1 : 0);
}

// Fastest believable time (the server rejects anything quicker).
export function minTime(i) { return STAGES[i].par * 0.12; }

// ---------- Shape Isles: the open world ----------
// Same legend as the arena maps, plus:
//   T tree   R house   ~ pond   n villager (talk to them)
//   1-5 shrines: each teaches a new shape (1 ball, 2 prism, 3 star, 4 hex, 5 gem)
//   F the crown at the Summit (the end of the adventure)
//   Y star door: only the Star can go through   = low bar: only a sliding Ball fits under
//   $ treasure chest (money)
// Checked by a solver: all shrines, the crown and every gem can be reached in order.
const WORLD_BASE = {
  name: 'Shape Isles', seed: 101,
  map: [
      "                                                                   ",
      " #############                  #############                      ",
      " #*...4.....*#                  #*....5....*#                      ",
      " #...........#    ##########    #...........#                      ",
      " #M..........#    #...F....#    ######D######                      ",
      " #^^^^^^^^^^^#    #.*....*.#    #...........#                      ",
      " #...........#    #..,,,,..#    #M..........#                      ",
      " #..........M#    #..,..,..#    #....^^^....#                      ",
      " #.....C.....#    #..,,,,..#    #.B.......*.#                      ",
      " #..^^...^^..#    #........#    ##s####.....#                      ",
      " #....n......#    #......n.#    #.....#..n..#                      ",
      " #...........#    ####g#####    #.*...#.....#                      ",
      " #####s#######        ,         #######h#####                      ",
      "      ,               ,                ,                           ",
      "      ,               ,                ,        ###################",
      " #####.######         ,          ######.######  #mmmmmmmmmmmmmmmmm#",
      " #....,....*#   ######.#######   #.*...2....*#  #muu*uumm...*.mmmm#",
      " #..3.,.....#   #..T.....T...#   #...........#  #mu$uuv....C...m*.#",
      " #####H##########.R..,,,,..R.#   #### ########  #mvvv....*.....x.$#",
      " #....,.....#.*.q....,..,....#   #....C......#  #mmmmmmmmttmmmmmmm#",
      " #.X..P..*..#..$#.n..,~~,..*.#   #...........#  #mmmmmmmmttmmmmmmm#",
      " #....,.....#####....,~~,.....,,,o...........#  #mmmmmmmmrrmmmmmmm#",
      " ####...#####   #.C..,,,,..n.#   #...........#  #.......,..,......#",
      " ####   #####   #....S.......#   ######## ####  #wwwwwwwwwwwwwwwww#",
      " ####   #####   #.R......n.R.#   #.n.....,...#  #wwwwwwwwwwwwwwwww#",
      " #.....X....#   #..T.....T...#   #..  ...,.*.#  #wwwwwwwwwwwwwwwww#",
      " #*.........p,,,.............#   #..  .n.,...#  #.T..T...,.n..T..T#",
      " #..n.,.....#   #######.######   #...........,,,,,,,.....,.....r..#",
      " ############          ,         #############  #..r..uuu,..T.....#",
      "                       ,                     ####.T...u*u,....r...#",
      "                       ,                     #$*#.....uuu,.C...T..#",
      "                 ######.##########           #..q..r..T..,..n..*..#",
      "                 #....c.....Y*..*#           #*.#.....T..,.....T..#",
      "            ######.##.#####.#.$..#           ####..*.....,..r.....#",
      "            #$*..=.#*.#...#.######              #.T...T..,...T..*.#",
      "            ######.#.##.#.#.#                   #....r...,........#",
      "                 #.#....#.c.#                   #*..T....,...T...*#",
      "                 #.####.#.#.#                   #........,........#",
      "                 #....#.#.#*#                   ###################",
      "                 #.n..#.1.#.#                                      ",
      "                 #,########,#                                      ",
      "                  ,        ,                                       ",
      "                  ,        ,                    ###################",
      "                  ,        ,                    #T...............T#",
      "  ################.##   ###.#################   #.................#",
      "  #T..T....T.....,.T#   #..,.....~~~....u*u.#   #...#.........#...#",
      "  #..*...Tr...T..,..#   #..,..M.......~~uuu.#   #.................#",
      "  #T...T....n....,.T#   #..,,,,,,.....~~..n.#   #.................#",
      "  #....T..T...T..,..#   #.......,..^^^......#   #.................#",
      "  #.T.....C......,,.#   #..*....,..^*^...C..#   #.................#",
      "  #..rT.T....T.......,,,........,..^^^......#   #.................#",
      "  #.*..........T....#   #..~~...,,,,,,,,,,,,g,,,.C.......K.......*#",
      "  #T...^^^..T.....T.#   #..~~.......M.......#   #.................#",
      "  #..T.^$^......*...#   #.......*.......~~~.#   #.................#",
      "  #....^^^...Tr...T.#   #..^^^.......T...~..#   #.................#",
      "  #T......T......T..#   #..^$^...T.......*..#   #.................#",
      "  #..Tn.*....T...T..#   #..^^^.........T....#   #.................#",
      "  #T....T.....T....T#   #.....T....*........#   #...#.........#...#",
      "  ###################   #####################   #.................#",
      "                                                #T...............T#",
      "                                                ###################",
  ],
  regions: [{"name": "Shape Village", "r0": 16, "c0": 16, "r1": 27, "c1": 29}, {"name": "Cube Maze", "r0": 31, "c0": 17, "r1": 40, "c1": 28}, {"name": "Hop Islands", "r0": 15, "c0": 33, "r1": 28, "c1": 45}, {"name": "Crate Garden", "r0": 15, "c0": 1, "r1": 28, "c1": 12}, {"name": "Spike Ruins", "r0": 1, "c0": 1, "r1": 12, "c1": 13}, {"name": "Sky Citadel", "r0": 1, "c0": 32, "r1": 12, "c1": 44}, {"name": "The Summit", "r0": 3, "c0": 18, "r1": 11, "c1": 27}, {"name": "Whisper Woods", "r0": 44, "c0": 2, "r1": 58, "c1": 20}, {"name": "Ember Fields", "r0": 44, "c0": 24, "r1": 58, "c1": 44}, {"name": "Titan's Ring", "r0": 42, "c0": 48, "r1": 60, "c1": 66}, {"name": "Misty Mountains", "r0": 14, "c0": 45, "r1": 38, "c1": 66}],
  // villagers: id, name and what they say. Errands (errands.js) add more to their conversations.
  npcs: {
    "47,12": { id: 'fern', name: 'Fern', lines: [
      "Shh... the Whisper Woods are full of Blobs.",
      "There's a treasure chest ringed by spikes in the south. Time your steps, or pound your way through!",
      "Long jumps and double jumps help a lot out here."] },
    "47,42": { id: 'ash', name: 'Ash', lines: [
      "Welcome to the Ember Fields. Watch out for the rolling boulders.",
      "East of here sleeps the Titan, the biggest Cube there ever was. Only the Red key opens its gate.",
      "Bring your best weapon, potions and armour before you go in. And keep moving!"] },
    "20,18": { id: 'bloop', name: 'Mayor Bloop', lines: [
      "Welcome to Shape Isles, traveller!",
      "Every island has a shrine, and every shrine holds a key. A key opens the locked gates of its colour.",
      "Start with the Cube Maze, over the bridge to the south. Its wooden gates are open for everyone.",
      "Out in the wild you'll find boulders, rivers and old cracked walls. Friends can help: team up with them!"] },
    "22,27": { id: 'dot', name: 'Dot', lines: [
      "The blue gate to the east leads to Hop Islands. You'll need the Blue key from the Cube Maze.",
      "If you fall off, you'll pop back at the last flag you touched."] },
    "39,19": { id: 'quill', name: 'Quill', lines: [
      "The shrine is in the heart of the maze.",
      "Wooden gates are easy: they open for everyone!"] },
    "24,35": { id: 'hopper', name: 'Hopper', lines: [
      "Hop Islands! Press Space to jump a one-block gap.",
      "The shrine with the Green key is on the northern island.",
      "There's a path east to the Misty Mountains. Rocky and Chip live out there."] },
    "27,4": { id: 'tinker', name: 'Tinker', lines: [
      "Walk into a crate to push it. A crate in a hole makes a bridge.",
      "A crate on the blue plate holds the blue door open."] },
    "10,6": { id: 'flint', name: 'Old Flint', lines: [
      "Spikes rise in waves, and they peek out just before they do.",
      "Boulders roll back and forth. Stay out of their lane.",
      "The Hex shrine waits at the top."] },
    "10,41": { id: 'sky', name: 'Sky', lines: [
      "Step on the orange button to open the orange door.",
      "Something sparkles behind the gold gate..."] },
    "10,25": { id: 'peak', name: 'Peak', lines: [
      "You climbed all the way to the Summit!",
      "The crown is just ahead. Go on, it's yours."] },
    "56,6": { id: 'moss', name: 'Moss', lines: [
      "Thank you again for saving me out there!"] },
    "24,25": { id: 'twinkle', name: 'Twinkle', shape: 'star', color: '#ffd23f', buddy: true, lines: [
      "Twinkle twinkle! I can see things other shapes can't.",
      "Some hedges are not what they seem. Team up with me and I'll make secret passages sparkle.",
      "I'm sure there's one right here in the village... somewhere near the Mayor."] },
    "26,59": { id: 'rocky', name: 'Rocky', shape: 'cube', color: '#9aa6b2', buddy: true, lines: [
      "Rocky's the name, smashing rocks is my game!",
      "Team up with me and I'll break boulders and cracked walls for you. The stones make good stepping stones.",
      "Can't cross the river? Build a bridge with logs or stones: stand at the water and press E."] },
    "31,60": { id: 'chip', name: 'Chip', shape: 'prism', color: '#2fbf71', buddy: true, lines: [
      "I'm Chip. I chop trees faster than you can say timber!",
      "Team up with me and I'll cut trees for you. Pick up the logs: they make bridges.",
      "Psst. The mountain wall west of here has a hollow sound to it..."] },
    "26,39": { id: 'pip', name: 'Pip', lines: [
      "Thanks for walking me home! I'll practise my jumps."] },
  },
};

// ---------- bigger areas ----------
// Every island is stretched to about twice its size by doubling rows and columns. A row or column is
// left single when it holds a gate, door, star door or low bar (so those stay one cell wide), or when it
// crosses a short gap you must jump or fill with crates (so gaps keep their size and puzzles still work).
// Things (gems, villagers, crates...) are never copied: the copy gets plain ground instead.
const KEEP_SINGLE = new Set(['D', 'H', 'Y', '=', ...Object.keys(GATE_SHAPE)]);
const TERRAIN = new Set([' ', '#', '.', ',', 'T', '~', '^', 'v', 'u', 'm', 't', 'w', 'r', 'x', 'q']);
function stretch(d) {
  const rows = d.map, H = rows.length, W = rows[0].length;
  const at = (r, c) => (r >= 0 && r < H && c >= 0 && c < W ? rows[r][c] : ' ');
  const walk = (ch) => ch !== ' ' && !SOLID.has(ch);
  // a short run of empty cells with ground on both ends, along (dr, dc)
  const gap = (r, c, dr, dc) => {
    if (at(r, c) !== ' ') return false;
    let a = 1, b = 1;
    while (at(r - dr * a, c - dc * a) === ' ' && a < 5) a++;
    while (at(r + dr * b, c + dc * b) === ' ' && b < 5) b++;
    return a + b - 1 <= 3 && walk(at(r - dr * a, c - dc * a)) && walk(at(r + dr * b, c + dc * b));
  };
  const dupR = [], dupC = [];
  for (let r = 0; r < H; r++) {
    let ok = false, bad = false;
    for (let c = 0; c < W; c++) { const ch = at(r, c); if (walk(ch)) ok = true; if (KEEP_SINGLE.has(ch) || gap(r, c, 1, 0)) bad = true; }
    dupR[r] = ok && !bad;
  }
  for (let c = 0; c < W; c++) {
    let ok = false, bad = false;
    for (let r = 0; r < H; r++) { const ch = at(r, c); if (walk(ch)) ok = true; if (KEEP_SINGLE.has(ch) || gap(r, c, 0, 1)) bad = true; }
    dupC[c] = ok && !bad;
  }
  // what a copied cell becomes: terrain is copied, things become the ground next to them
  const copyOf = (r, c, dr, dc) => {
    const ch = at(r, c);
    if (TERRAIN.has(ch)) return ch;
    for (const n of [at(r - dr, c - dc), at(r + dr, c + dc)]) if (HEIGHT[n]) return n; // keep raised ground whole
    return at(r - dr, c - dc) === ',' || at(r + dr, c + dc) === ',' ? ',' : '.';
  };
  const rowMap = [], colMap = [], map = [];
  let n = 0;
  for (let c = 0; c < W; c++) { colMap[c] = n; n += dupC[c] ? 2 : 1; }
  for (let r = 0; r < H; r++) {
    rowMap[r] = map.length;
    let line = '', copy = '';
    for (let c = 0; c < W; c++) {
      const v = copyOf(r, c, 1, 0); // the cell's copy in the doubled row (filler taken from its row neighbours)
      line += at(r, c) + (dupC[c] ? copyOf(r, c, 0, 1) : '');
      copy += (TERRAIN.has(at(r, c)) ? at(r, c) : copyOf(r, c, 0, 1)) + (dupC[c] ? (TERRAIN.has(at(r, c)) ? at(r, c) : v) : '');
    }
    map.push(line);
    if (dupR[r]) map.push(copy);
  }
  const R = (r) => rowMap[r], C = (c) => colMap[c];
  const last = (m, dup, i) => m[i] + (dup[i] ? 1 : 0);
  const npcs = {};
  for (const [k, lines] of Object.entries(d.npcs || {})) { const [r, c] = k.split(',').map(Number); npcs[R(r) + ',' + C(c)] = lines; }
  return {
    ...d, map, npcs,
    regions: d.regions.map((g) => ({ ...g, r0: R(g.r0), c0: C(g.c0), r1: last(rowMap, dupR, g.r1), c1: last(colMap, dupC, g.c1) })),
    // old saves stored cells of the smaller map: this moves them to the same place on the big one
    remap: (r, c) => [R(r) ?? r, C(c) ?? c],
    remapPos: (x, z) => {
      const r = Math.floor(z / CELL + 0.5), c = Math.floor(x / CELL + 0.5);
      return [x + ((C(c) ?? c) - c) * CELL, z + ((R(r) ?? r) - r) * CELL];
    },
    version: 2,
  };
}
export const WORLD = stretch(WORLD_BASE);
