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
// Each level map is checked by a solver to be finishable with every gem reachable.

export const SHAPES = ['cube', 'sphere', 'prism', 'star', 'hex', 'gem'];
export const CELL = 2;
const GATE_SHAPE = { c: 'cube', o: 'sphere', p: 'prism', s: 'star', h: 'hex', g: 'gem' };
export const SOLID = new Set(['#', 'T']);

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

export function buildStage(i) {
  const d = STAGES[i];
  const rows = d.map, H = rows.length, W = rows[0].length;
  const at = (r, c) => (r >= 0 && r < H && c >= 0 && c < W ? rows[r][c] : ' ');
  const st = { index: i, def: d, W, H, at, start: null, finish: [], gates: [], doors: [], holds: [], buttons: [],
    plates: [], crates: [], gems: [], checks: [], spikes: [], movers: [] };
  const roll = (ch) => !SOLID.has(ch) && ch !== ' ' && !GATE_SHAPE[ch] && ch !== 'D' && ch !== 'H';
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(r, c), cell = { r, c };
    if (GATE_SHAPE[ch] || ch === 'D' || ch === 'H') {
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
    else if (ch === 'M' || ch === 'N') {
      const [dr, dc] = ch === 'M' ? [0, 1] : [1, 0];
      let a = 0, b = 0;
      while (roll(at(r - dr * (a + 1), c - dc * (a + 1)))) a++;
      while (roll(at(r + dr * (b + 1), c + dc * (b + 1)))) b++;
      st.movers.push({ ...cell, axis: ch === 'M' ? 'x' : 'z', from: -a, to: b });
    }
  }
  return st;
}

// Stars: 1 for finishing, +1 for every gem, +1 for beating par.
export function starsFor(i, time, gems, total) {
  return 1 + (gems >= total ? 1 : 0) + (time <= STAGES[i].par ? 1 : 0);
}

// Fastest believable time (the server rejects anything quicker).
export function minTime(i) { return STAGES[i].par * 0.12; }
