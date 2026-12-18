// Pure data + generators. No three.js here: the server imports this file too.

export const SHAPES = ['cube', 'sphere', 'prism', 'star', 'hex', 'gem'];

// Small seeded PRNG so every client and the server build the exact same stage.
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// shapes: how many of SHAPES appear. moving: share of gates whose hole slides.
// space: distance between obstacles (smaller = less reaction time).
export const STAGES = [
  { name: 'First Steps',   blurb: 'Three shapes, wide walls. Learn to morph.',  seed: 7,  speed: 12, width: 12,  shapes: 3, gates: 6,  gaps: 0, blocks: 0, moving: 0,   space: 26 },
  { name: 'Mind the Gap',  blurb: 'Jump the gaps, then fit the walls.',          seed: 21, speed: 13, width: 12,  shapes: 4, gates: 6,  gaps: 4, blocks: 0, moving: 0,   space: 24 },
  { name: 'Shape Shifter', blurb: 'All six shapes, back to back.',               seed: 33, speed: 14, width: 11,  shapes: 6, gates: 12, gaps: 0, blocks: 0, moving: 0,   space: 19 },
  { name: 'Sliding Doors', blurb: 'The holes move. Time your entry.',            seed: 45, speed: 13, width: 12,  shapes: 5, gates: 9,  gaps: 2, blocks: 0, moving: 0.7, space: 23 },
  { name: 'Block Party',   blurb: 'Dodge or hop the sliding blocks.',            seed: 58, speed: 14, width: 11,  shapes: 5, gates: 7,  gaps: 2, blocks: 8, moving: 0.2, space: 20 },
  { name: 'Tightrope',     blurb: 'A narrow track over open air.',               seed: 64, speed: 14, width: 6.5, shapes: 6, gates: 8,  gaps: 6, blocks: 2, moving: 0.3, space: 20 },
  { name: 'Rush Hour',     blurb: 'Faster. Everything at once.',                 seed: 77, speed: 17, width: 10,  shapes: 6, gates: 12, gaps: 5, blocks: 6, moving: 0.5, space: 21 },
  { name: 'Chaos Core',    blurb: 'The final test. Good luck.',                  seed: 91, speed: 19, width: 9,   shapes: 6, gates: 16, gaps: 7, blocks: 9, moving: 0.8, space: 20 },
];

export const BOOST = 1.35;

// Distances are measured along the track ("s"), starting at 0. World z = -s.
export function buildStage(i) {
  const d = STAGES[i];
  const r = rng(d.seed);
  const pool = SHAPES.slice(0, d.shapes);
  const ev = [
    ...Array(d.gates).fill('gate'),
    ...Array(d.gaps).fill('gap'),
    ...Array(d.blocks).fill('block'),
  ];
  for (let k = ev.length - 1; k > 0; k--) {
    const j = Math.floor(r() * (k + 1));
    [ev[k], ev[j]] = [ev[j], ev[k]];
  }
  const start = 30;
  const length = start + ev.length * d.space + 30;
  const half = d.width / 2;
  const gates = [], gaps = [], blocks = [];
  let last = null;
  ev.forEach((type, k) => {
    const s = start + k * d.space + (r() - 0.5) * d.space * 0.25;
    if (type === 'gate') {
      let shape;
      do shape = pool[Math.floor(r() * pool.length)]; while (shape === last && pool.length > 1);
      last = shape;
      const moving = r() < d.moving;
      const lim = Math.max(0, half - 1.6);
      const amp = moving ? Math.min(lim, 1.5 + r() * 2.5) : 0;
      const x = moving ? (r() - 0.5) * (lim - amp) * 2 : (r() * 2 - 1) * lim;
      gates.push({ s, shape, x, amp, freq: moving ? 0.8 + r() * 1.2 : 0, phase: r() * Math.PI * 2 });
    } else if (type === 'gap') {
      const len = Math.round(3 + r() * Math.min(3, d.speed * 0.22));
      const s0 = Math.round(s - len / 2);
      gaps.push({ s0, s1: s0 + len }); // whole blocks, to match the voxel track
    } else {
      const size = 1.4;
      blocks.push({ s, size, x: 0, amp: half - size / 2 - 0.1, freq: 0.9 + r() * 1.3, phase: r() * Math.PI * 2 });
    }
  });
  return { index: i, def: d, length, width: d.width, gates, gaps, blocks };
}

export function parTimes(i) {
  const st = buildStage(i);
  const base = st.length / st.def.speed;
  return { three: base * 0.88, two: base * 1.1 };
}

export function starsFor(i, time) {
  const p = parTimes(i);
  return time <= p.three ? 3 : time <= p.two ? 2 : 1;
}

// Fastest time physically possible (used by the server to reject fake finishes).
export function minTime(i) {
  const st = buildStage(i);
  return (st.length / (st.def.speed * BOOST)) * 0.95;
}
