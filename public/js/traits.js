// What helps and what hinders each shape in the open world: the season, day or night, and the land around it.
// Every shape gets three strengths and three weaknesses, so none is simply best: each has its time and place.
// mods use the same keys as natures and perks (speed, dmg, def, cd, regen) plus view (how far you see).

export const TRAITS = {
  cube: [
    { when: { season: 'winter' }, mods: { def: 0.15 }, text: 'Frozen solid: 15% less damage in winter' },
    { when: { land: 'mountains' }, mods: { dmg: 0.15 }, text: 'Rock steady: +15% damage in the mountains' },
    { when: { day: true }, mods: { regen: 1.5 }, text: 'Sun-warmed: heals in daylight' },
    { when: { season: 'summer' }, mods: { speed: -0.12 }, text: 'Heavy in the heat: 12% slower in summer' },
    { when: { land: 'water' }, mods: { speed: -0.25 }, text: 'Sinks like a brick: slow in water' },
    { when: { night: true }, mods: { view: -0.15 }, text: 'Square eyes: sees less at night' },
  ],
  sphere: [
    { when: { season: 'summer' }, mods: { speed: 0.12 }, text: 'Summer roll: 12% faster in summer' },
    { when: { land: 'water' }, mods: { speed: 0.3 }, text: 'Floats: glides over water' },
    { when: { land: 'meadow' }, mods: { speed: 0.08 }, text: 'Open fields: 8% faster in the meadows' },
    { when: { season: 'winter' }, mods: { def: -0.12 }, text: 'Brittle in the cold: takes 12% more damage in winter' },
    { when: { land: 'mountains' }, mods: { speed: -0.1 }, text: 'Rolls back downhill: 10% slower in the mountains' },
    { when: { night: true }, mods: { dmg: -0.1 }, text: 'Sleepy: 10% less damage at night' },
  ],
  prism: [
    { when: { land: 'fields' }, mods: { dmg: 0.15 }, text: 'Desert born: +15% damage in the Ember Fields and Triangle Town' },
    { when: { season: 'autumn' }, mods: { cd: 0.15 }, text: 'Crisp air: skills recharge 15% faster in autumn' },
    { when: { day: true }, mods: { dmg: 0.08 }, text: 'Sharp in the sun: +8% damage by day' },
    { when: { season: 'spring' }, mods: { def: -0.1 }, text: 'Spring showers: takes 10% more damage in spring' },
    { when: { land: 'woods' }, mods: { speed: -0.1 }, text: 'Snags on branches: 10% slower in the woods' },
    { when: { land: 'water' }, mods: { speed: -0.2 }, text: 'Pointy, not floaty: slow in water' },
  ],
  star: [
    { when: { night: true }, mods: { dmg: 0.2, view: 0.6 }, text: 'Shines in the dark: +20% damage and lights the way at night' },
    { when: { season: 'winter' }, mods: { cd: 0.12 }, text: 'Long nights: skills recharge 12% faster in winter' },
    { when: { land: 'startown' }, mods: { regen: 2 }, text: 'Home sky: heals in Star Town' },
    { when: { day: true }, mods: { dmg: -0.1 }, text: 'Dim in daylight: 10% less damage by day' },
    { when: { season: 'summer' }, mods: { cd: -0.12 }, text: 'Short nights: skills recharge 12% slower in summer' },
    { when: { land: 'water' }, mods: { speed: -0.2 }, text: 'Soggy points: slow in water' },
  ],
  hex: [
    { when: { season: 'spring' }, mods: { regen: 2.5 }, text: 'Spring bloom: heals faster in spring' },
    { when: { land: 'woods' }, mods: { def: 0.12 }, text: 'Shelter of the trees: 12% less damage in the woods' },
    { when: { day: true }, mods: { def: 0.06 }, text: 'Bright shield: 6% less damage by day' },
    { when: { season: 'autumn' }, mods: { speed: -0.1 }, text: 'Falling leaves: 10% slower in autumn' },
    { when: { land: 'fields' }, mods: { def: -0.1 }, text: 'Melts in the heat: takes 10% more damage in the Ember Fields' },
    { when: { night: true }, mods: { speed: -0.08 }, text: 'Sleepy: 8% slower at night' },
  ],
  gem: [
    { when: { day: true }, mods: { dmg: 0.15 }, text: 'Sparkles in the sun: +15% damage by day' },
    { when: { land: 'mountains' }, mods: { cd: 0.15 }, text: 'Crystal caves: skills recharge 15% faster in the mountains and Gem Town' },
    { when: { season: 'winter' }, mods: { speed: 0.1 }, text: 'Ice skater: 10% faster in winter' },
    { when: { night: true }, mods: { dmg: -0.12 }, text: 'No light to sparkle: 12% less damage at night' },
    { when: { season: 'spring' }, mods: { cd: -0.1 }, text: 'Muddy spring: skills recharge 10% slower in spring' },
    { when: { land: 'water' }, mods: { speed: -0.2 }, text: 'Heavy stone: slow in water' },
  ],
};

// the kind of land at a place: a region name and the cell under you
export function landAt(region, ch) {
  if (ch === '~' || ch === 'w') return 'water';
  if (region === 'Misty Mountains' || region === 'Gem Town') return 'mountains';
  if (region === 'Whisper Woods' || region === 'Penta Town') return 'woods';
  if (region === 'Ember Fields' || region === 'Triangle Town' || region === "Titan's Ring") return 'fields';
  if (region === 'Star Town') return 'startown';
  if (!region || region === 'The Meadows') return 'meadow';
  return 'town';
}

// the traits that apply right now, and their mods added up
export function envMods(shape, ctx) {
  const mods = {}, on = [];
  for (const t of TRAITS[shape] || []) {
    const w = t.when;
    if (w.season && w.season !== ctx.season) continue;
    if (w.night && !ctx.night) continue;
    if (w.day && ctx.night) continue;
    if (w.land && w.land !== ctx.land) continue;
    on.push(t);
    for (const [k, v] of Object.entries(t.mods)) mods[k] = (mods[k] || 0) + v;
  }
  return { mods, on };
}
