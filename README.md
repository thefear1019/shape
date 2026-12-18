# Shape

A 3D shape-shifting adventure on floating voxel islands. Design your own shape, then **explore Shape Isles**, a small open world: walk between islands, talk to villagers, find five shrines that each teach you a new shape, and climb to the crown at the summit. Along the way you morph into the right shape to slip through shape gates, push crates, press buttons, hold pressure plates, jump gaps, time the spikes and dodge rolling boulders. Play solo for stars, or with friends in teams or head-to-head, with live chat.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000. To play with friends on the same Wi-Fi, they open `http://<your-computer's-IP>:3000`. Set `PORT` to use a different port.

Solo works by opening the page even with no server (for example from a static host). Team, Competition and chat need `npm start` running.

## Look
A bright voxel world: each level is a floating island of grass-topped dirt blocks with hedge walls, stone paths, trees, distant islands, clouds and butterflies, seen from a high three-quarter camera that follows you.

## Explore: Shape Isles
One connected world of seven regions joined by bridges: the Village in the middle, the Hedge Maze, the Hopping Isles, the Crate Works, the Spike Gardens, the Sky Citadel, and the Summit at the top.

- You start knowing only the Cube and your own home shape. Locked shapes show as **?** on the shape bar.
- Each **shrine** (glowing pedestal) teaches one shape: Ball, Prism, Star, Hex and Gem. The gates out of each region need the shape found there, so the world opens up as you learn.
- **Villagers** give hints. Walk up to one and press **E** (or tap **Talk**).
- 17 gems are hidden around the world. The crown at the Summit is the ending.
- Progress saves on its own in your browser: position, shrines, gems, open doors and crate bridges. *Continue exploring* picks up where you left off, and *Start a new adventure* erases it (tap twice).
- **Everyone online shares the world**: you see other explorers walking around with name tags and can chat. Puzzles stay your own, so nobody can undo your crate bridges.

## Rewards
- **Explorer level**: an XP bar in Shape Isles. Gems give 10 XP, villagers 5, new areas 20, shrines 50 and the crown 100. Levelling up sets off a banner, a fanfare and confetti.
- **Gem combos**: grab gems within 4 seconds of each other to chain a combo. Each one rings a note higher and flies into your gem counter.
- **Badges**: 12 to unlock, such as *Shiny!*, *Combo!*, *Master of shapes*, *Wanderer*, *Crowned*, *Flawless* (3 stars on an arena level) and *Champion*. They're saved in your browser, and the Explore card shows how many you have.
- **Juice everywhere**: new areas get a "New area discovered" banner, and shrines and the crown set off confetti and a fanfare. Landing kicks up dust, morphing sparkles, and arena stars pop in one by one.

## How to play

| Action | Keyboard | Touch |
|---|---|---|
| Walk | WASD or arrow keys | Joystick (bottom left) |
| Jump | Space | Jump button |
| Morph | 1–6, or Q / E to cycle | Shape bar |
| Talk to a villager (Explore) | E | Talk button |
| Restart level (solo) | R | Restart button |
| Music on/off | M | Music button |
| Chat | Enter | Chat button |
| Quit | Esc | Quit button |

### What's in a level
| Thing | What it does |
|---|---|
| Shape gate | A coloured block wall with a shaped hole. Only that shape fits; the HUD shows the gate's shape when you're near one. |
| Gap | Open sky. Jump across a one-block gap; fall in and you go back to your last flag. |
| Checkpoint flag | Touch it to respawn there. |
| Button (orange) | Step on it once to open every orange door. |
| Pressure plate (blue) | Opens blue doors only while something stands on it: a crate, you, or a teammate. |
| Crate | Walk into it to push it. Push one into a hole to make a bridge. |
| Spikes | Rise and fall on a rhythm. They peek out just before rising. You can jump over them. |
| Boulder | Rolls back and forth. Don't get hit. |
| Gem | Collect them all for a star. |
| Exit portal | The gold ring. Reach it to finish. |

### Your shape
Name, home shape (Cube, Ball, Prism, Star, Hex, Gem), any colour, finish (Matte, Glossy, Metal, Neon) and eyes on or off. Saved in your browser and shown to other players.

### Modes
- **Explore**: the open world above, alone or alongside everyone online.
- **Arena practice** (solo): 6 levels, from *Meadow Gates* to *Sky Citadel*. Stars: 1 for finishing, 1 for collecting every gem, 1 for beating the par time. Finishing a level unlocks the next.
- **Competition**: up to 8 players, each in their own copy of the level, race to the portal. Points by place: 10, 8, 6, 5, 4, 3, 2, 1.
- **Team**: Red vs Blue. **Teammates share one world**: a button, crate push or gem from one teammate happens for the whole team, and a teammate can stand on a plate to hold a door open for you. Same points; the team with more total wins. Players can switch team in the room.

Create a room, share its 4-letter code (or pick it from the open-rooms list), the host picks the level and starts. Other players appear as see-through ghosts with name tags. The race ends when everyone finishes, 45 s after the first finisher, or at a time limit.

### Music
Generated live in the browser (no audio files): a calm theme in the menus, a gentle wandering theme in the open world, and a race track in the arenas. Each stage has its own key, tempo and melody, and later stages are faster and busier. Music and sound effects each have an on/off button (saved). Browsers only start audio after your first click or key press.

### Chat
- **Lobby** tab: everyone online. **Room** tab: just your room (also shows joins, leaves and finish times).
- Tap a name to mute or unmute that player (saved in your browser).
- Server limits: 200 characters, 5 messages per 5 seconds. All text is shown as plain text.

## Project layout

```
server.js            Static file server + WebSocket rooms, races, chat (Node, `ws`)
public/index.html    Screens: menu, stages, lobby, room, HUD, results, chat
public/style.css
public/js/main.js    UI glue, profile, progress, chat, online flow
public/js/game.js    Three.js scene, free movement + collisions, level objects and rules, camera, ghosts
public/js/world.js   Voxel floating-island scenery built from a level map: blocks, trees, clouds, butterflies
public/js/shapes.js  The 6 shapes: one outline drives piece, wall hole and icon
public/js/stages.js  The level maps + parser (shared with the server)
public/js/net.js     WebSocket client with auto-reconnect
public/js/audio.js   Synth music + sound effects (no audio files)
public/manifest.webmanifest, sw.js, icon.svg   Installable web app (PWA)
```

### Adding a level
Levels are text maps in `STAGES` in `public/js/stages.js`, one character per 2×2 block (the legend is at the top of the file). Give each a `name`, `blurb`, `par` time in seconds and a `seed` (used for its music). Shape gates and doors need walls on both sides. Keep the outer edge as walls or open sky.

## Turning it into an app later
- **Already installable**: served over HTTPS (or localhost), browsers offer "Install app" / "Add to Home Screen" via the manifest and service worker.
- **App stores**: wrap `public/` with [Capacitor](https://capacitorjs.com) for iOS/Android, or Electron/Tauri for desktop, and point `net.js` at your hosted server URL instead of `location.host`.
- **Hosting the server**: any Node host with WebSockets (Render, Fly.io, Railway, a VPS). Put it behind HTTPS so it uses `wss://`.
- Three.js loads from the jsDelivr CDN through the import map in `index.html`. For a fully offline app, `npm i three@0.170.0` and point the import map at a local copy.

## Notes and next steps
- Positions and team actions are reported by each player's browser (the server only checks message shapes and rejects impossible finish times), which is fine among friends; a public game would want server-side validation.
- Ideas: a level editor, more levels, keys and locked chests, accounts and a global leaderboard, reporting and a word filter for public chat.
