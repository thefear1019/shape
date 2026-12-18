// Errands: small stories villagers give you in conversation (pure data).
//   parcel: take a parcel from one villager to another
//   clear:  a villager is stuck because enemies surround them; defeat some in that area, then tell them
//   escort: a villager is stuck somewhere; they follow you until you bring them back to Shape Village
// home: the cell (on the original, smaller map) a rescued villager moves to in Shape Village.
// Rewards are paid through the quest list, like every other quest.
export const ERRANDS = [
  {
    id: 'parcel_seeds', kind: 'parcel', title: 'Special delivery', from: 'bloop', to: 'hopper', item: 'a parcel of jump seeds', reward: 250,
    offer: ['Ah, you look like someone who gets around!', 'Hopper on Hop Islands ordered a parcel of jump seeds. Could you take it to them?', "It's east of the village, past the Ball gate. You'll need the Ball seal from the Cube Maze."],
    accepted: ['Wonderful! Here it is. Mind the gaps on the way!'],
    reminder: ['Hopper is on Hop Islands, east of the village, past the Ball gate.'],
    deliver: ['My jump seeds! Finally!', 'Now I can grow a springy hedge. Thank you, and say thanks to the Mayor!'],
    hint: 'Talk to Hopper on Hop Islands (east of the village, behind the Ball gate).',
  },
  {
    id: 'parcel_tools', kind: 'parcel', title: 'Tools for Flint', from: 'tinker', to: 'flint', item: 'a box of tools', reward: 300,
    offer: ['Old Flint up in the Spike Ruins keeps breaking his pickaxe on the spikes.', 'I fixed it, plus a spare. Would you bring him this box of tools?'],
    accepted: ['Thanks! The Spike Ruins are north of the Crate Garden. Watch the spike waves.'],
    reminder: ['Old Flint lives in the Spike Ruins, north of here, through the Star gate.'],
    deliver: ['Is that my pickaxe? And a spare one!', 'Tinker is the best. Here, take something for your trouble.'],
    hint: 'Talk to Old Flint in the Spike Ruins (north-west, through the Star gate).',
  },
  {
    id: 'parcel_letter', kind: 'parcel', title: 'A warm letter', from: 'ash', to: 'fern', item: 'a letter (still warm)', reward: 300,
    offer: ['It gets lonely out in the Ember Fields.', 'Could you take this letter to my friend Fern in the Whisper Woods? Careful, it is still a little warm.'],
    accepted: ['Thank you! Fern is west of here, across the bridge.'],
    reminder: ['Fern is in the Whisper Woods, just west of the Ember Fields.'],
    deliver: ['A letter from Ash! It smells like toast.', 'Thank you, traveller. I will write back soon.'],
    hint: 'Talk to Fern in the Whisper Woods (west of the Ember Fields).',
  },
  {
    id: 'rescue_moss', kind: 'clear', title: 'Lost in the woods', npc: 'moss', region: 'Whisper Woods', goal: 4, home: [19, 23], reward: 400,
    offer: ['Help! I came to pick mushrooms and the Blobs surrounded me!', "I can't get past them. Could you chase some away?"],
    accepted: ['You will? Defeat a few of them in the Whisper Woods, then come back to me!'],
    reminder: ['Please hurry, there are still Blobs around!'],
    done: ['They are gone! You saved me!', "I'm heading home to Shape Village. Come visit me there!"],
    hint: 'Defeat enemies in the Whisper Woods, then talk to Moss again.',
  },
  {
    id: 'rescue_pip', kind: 'escort', title: 'Stuck on the island', npc: 'pip', home: [25, 21], reward: 350,
    offer: ["I hopped over here, but now I'm too scared to jump back...", 'Will you walk me home to Shape Village? I will follow right behind you.'],
    accepted: ['Yay! Lead the way. I will stay close!'],
    reminder: ['Lead the way to Shape Village. I am right behind you!'],
    done: ['Home sweet home! Thank you so much!'],
    hint: 'Walk back to Shape Village. Pip follows you.',
  },
];
export const ERRAND = Object.fromEntries(ERRANDS.map((e) => [e.id, e]));
// how far an errand is: 0 not started, 1 underway, 2 ready to finish (clear), 3 done
export const stepOf = (sv, id) => sv?.errands?.[id]?.s || 0;
