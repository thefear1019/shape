# Shape

A 3D shape-shifting runner for the web. Design your own shape, then race down a floating track and **morph into the right shape to fit through the hole in each wall**. Jump the gaps, dodge sliding blocks, and play solo, in teams or head-to-head, with live chat.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000. To play with friends on the same Wi-Fi, they open `http://<your-computer's-IP>:3000`. Set `PORT` to use a different port.

Solo works by opening the page even with no server (for example from a static host). Team, Competition and chat need `npm start` running.

## Look
A bright voxel world: the track is a floating island of grass-topped dirt blocks with stone paths, grassy ledges with round trees, distant floating islands, clouds and butterflies. Walls are block walls in the colour of the shape they need, and the finish line is a strip of gold blocks. The camera looks down from a high three-quarter angle so you can see over the walls.

## How to play

| Action | Keyboard | Touch |
|---|---|---|
| Steer | A / D or ← / → | ◀ ▶ buttons |
| Boost / brake | W / S | Boost button |
| Jump | Space | Jump button |
| Morph | 1–6, or Q / E to cycle | Shape bar |
| Music on/off | M | Music button |
| Chat | Enter | Chat button |
| Quit | Esc | Quit button |

Each wall is the colour of the shape it needs, and the HUD shows the **next** shape and how far away it is. Hit a wall with the wrong shape, or miss the hole, and you bounce back.

### Your shape
Name, home shape (Cube, Ball, Prism, Star, Hex, Gem), any colour, finish (Matte, Glossy, Metal, Neon) and eyes on or off. Saved in your browser and shown to other players.

### Modes
- **Solo**: 8 stages, from *First Steps* to *Chaos Core*. Earn 1–3 stars by time; a star unlocks the next stage. Best times are saved.
- **Competition**: up to 8 players race the same stage; first across the line wins. Points by place: 10, 8, 6, 5, 4, 3, 2, 1.
- **Team**: Red vs Blue. Same points; the team with more total wins. Players can switch team in the room.

Create a room, share its 4-letter code (or pick it from the open-rooms list), the host picks the stage and starts. Other racers appear as see-through ghosts with name tags (no collisions). The race ends when everyone finishes, 30 s after the first finisher, or at a time limit.

### Music
Generated live in the browser (no audio files): a calm theme in the menus, and a race track during play. Each stage has its own key, tempo and melody, and later stages are faster and busier. Music and sound effects each have an on/off button (saved). Browsers only start audio after your first click or key press.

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
public/js/game.js    Three.js scene, physics, camera, walls, remote ghosts
public/js/world.js   Voxel floating-island scenery: grass/dirt/stone blocks, trees, clouds, butterflies
public/js/shapes.js  The 6 shapes: one outline drives piece, wall hole and icon
public/js/stages.js  Stage list + seeded generator (shared with the server)
public/js/net.js     WebSocket client with auto-reconnect
public/js/audio.js   Synth music + sound effects (no audio files)
public/manifest.webmanifest, sw.js, icon.svg   Installable web app (PWA)
```

### Adding a stage
Add an entry to `STAGES` in `public/js/stages.js`: `speed`, track `width`, how many `shapes`, counts of `gates`, `gaps` and `blocks`, `moving` (share of gates whose hole slides), `space` between obstacles and a `seed`. The layout is generated from the seed, so every player and the server build the same stage.

## Turning it into an app later
- **Already installable**: served over HTTPS (or localhost), browsers offer "Install app" / "Add to Home Screen" via the manifest and service worker.
- **App stores**: wrap `public/` with [Capacitor](https://capacitorjs.com) for iOS/Android, or Electron/Tauri for desktop, and point `net.js` at your hosted server URL instead of `location.host`.
- **Hosting the server**: any Node host with WebSockets (Render, Fly.io, Railway, a VPS). Put it behind HTTPS so it uses `wss://`.
- Three.js loads from the jsDelivr CDN through the import map in `index.html`. For a fully offline app, `npm i three@0.170.0` and point the import map at a local copy.

## Notes and next steps
- Positions are reported by each player's browser (the server only rejects impossible finish times), which is fine among friends; a public game would want server-side validation.
- Ideas: accounts and a global leaderboard, co-op stages that need two shapes at once, a stage editor, more shapes (heart, cross), reporting and a word filter for public chat.
