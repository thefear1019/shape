// Errands: small stories villagers give you in conversation (pure data).
//   parcel: take a parcel from one villager to another
//   clear:  a villager is stuck because enemies surround them; defeat some in that area, then tell them
//   escort: a villager is stuck somewhere; they follow you until you bring them to their town
//   gather: bring a villager logs and stones (chop trees, smash boulders)
//   team:   team up with a villager and do a job together (cells: boulders to break)
// home: the cell a villager moves to once the errand is done.
// Rewards are paid through the quest list, like every other quest.
import { WORLD } from './stages.js';
const S = WORLD.spots;
export const ERRANDS = [
  {
    id: 'parcel_seeds', kind: 'parcel', title: 'Special delivery', from: 'bloop', to: 'orbit', item: 'a parcel of jump seeds', reward: 250,
    offer: ['Ah, you look like someone who gets around!', 'Mayor Orbit in Circle Town ordered a parcel of jump seeds. Could you take it to them?', "Circle Town is just north of Square Town, over the bridge."],
    accepted: ['Wonderful! Here it is. Mind the edges of the bridge!'],
    reminder: ['Mayor Orbit is in Circle Town, north of Square Town.'],
    deliver: ['My jump seeds! Finally!', 'Now our dome gardens will bounce. Thank you, and say thanks to Mayor Bloop!'],
    hint: 'Talk to Mayor Orbit in Circle Town (west side, middle row).',
  },
  {
    id: 'parcel_tools', kind: 'parcel', title: 'Tools for Honey', from: 'tinker', to: 'honey', item: 'a box of tools', reward: 300,
    offer: ['Mayor Honey in Penta Town keeps breaking her hammer on those hex tiles.', 'I fixed it, plus a spare. Would you bring her this box of tools?'],
    accepted: ['Thanks! Penta Town is in the far north-east corner.'],
    reminder: ['Mayor Honey lives in Penta Town, in the north-east corner.'],
    deliver: ['Is that my hammer? And a spare one!', 'Tinker is the best. Here, take something for your trouble.'],
    hint: 'Talk to Mayor Honey in Penta Town (north-east corner).',
  },
  {
    id: 'parcel_letter', kind: 'parcel', title: 'A warm letter', from: 'ash', to: 'fern', item: 'a letter (still warm)', reward: 300,
    offer: ['It gets lonely out in the Ember Fields.', 'Could you take this letter to my friend Fern in the Whisper Woods? Careful, it is still a little warm.'],
    accepted: ['Thank you! The Whisper Woods are up north, past the Shape Race.'],
    reminder: ['Fern is in the Whisper Woods, in the north, between Star Town and the Misty Mountains.'],
    deliver: ['A letter from Ash! It smells like toast.', 'Thank you, traveller. I will write back soon.'],
    hint: 'Talk to Fern in the Whisper Woods (north, middle).',
  },
  {
    id: 'rescue_moss', kind: 'clear', title: 'Lost in the woods', npc: 'moss', region: 'Whisper Woods', goal: 4, home: S.starHome, reward: 400,
    offer: ['Help! I came to pick mushrooms and the Bouncers surrounded me!', "I can't get past them. Could you chase some away?"],
    accepted: ['You will? Defeat a few of them in the Whisper Woods, then come back to me!'],
    reminder: ['Please hurry, there are still Bouncers around!'],
    done: ['They are gone! You saved me!', "I'm moving to Star Town, it's safer there. Come visit me!"],
    hint: 'Defeat enemies in the Whisper Woods, then talk to Moss again.',
  },
  {
    id: 'rescue_pip', kind: 'escort', title: 'Stuck in the mountains', npc: 'pip', town: 'Circle Town', home: S.sphereHome, reward: 350,
    offer: ["I rolled all the way up here, but now I'm too scared to go back...", 'Will you walk me home to Circle Town? I will follow right behind you.'],
    accepted: ['Yay! Lead the way. I will stay close!'],
    reminder: ['Lead the way to Circle Town. I am right behind you!'],
    done: ['Home sweet home! Thank you so much!'],
    hint: 'Walk to Circle Town (west side, middle row). Pip follows you.',
  },
  {
    id: 'gather_supplies', kind: 'gather', title: 'Building supplies', from: 'bloop', need: { log: 2, stone: 2 }, reward: 450,
    offer: ['The storm knocked down part of the town fence!', 'I need 2 logs and 2 stones to fix it. Logs come from trees, stones from boulders.', "Can't chop or smash yet? Team up with someone who can. Chip lives in the Whisper Woods, Rocky in the Misty Mountains."],
    accepted: ['Splendid! Bring them to me when you have them.'],
    reminder: ['2 logs and 2 stones, please! Chop trees and smash boulders, or ask a friend to help.'],
    deliver: ['Logs and stones! Perfect.', 'The fence will be good as new. Thank you!'],
    hint: 'Get 2 logs (chop trees) and 2 stones (smash boulders), then talk to Mayor Bloop in Square Town.',
  },
  {
    id: 'team_tunnel', kind: 'team', title: 'Clear the old tunnel', npc: 'rocky', cells: S.tunnel, reward: 500,
    offer: ['A rockfall blocked the old tunnel, north across the river.', "There's treasure in the mountain! Team up with me: get us across the river and I'll smash the rocks."],
    accepted: ["Let's go, partner! Build a bridge with logs or stones, or go round by the west path. Then point me at those rocks (E)."],
    reminder: ['The rockfall is at the tunnel, north of the river. Stand by it and press E: I smash, you watch!'],
    done: ['Ha! Rocks never stood a chance with the two of us.', 'The tunnel is open. Go see what is on the other side!'],
    hint: 'Team up with Rocky and smash the rockfall at the old tunnel in the Misty Mountains (north of the river).',
  },
];
export const ERRAND = Object.fromEntries(ERRANDS.map((e) => [e.id, e]));
// how far an errand is: 0 not started, 1 underway, 2 ready to finish (clear), 3 done
export const stepOf = (sv, id) => sv?.errands?.[id]?.s || 0;
