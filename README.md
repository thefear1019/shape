# Shapetown

A 3D open-world adventure where every shape has its own town.

> **Four shapes for now:** you can play the Ball (circle), Cube (square), Prism (triangle) and Star. The Penta and the Gem are put aside for later: their towns still stand on the map, but you cannot pick or morph into them, and their team mission (Gem Heist) and races (Hive Hop, Crystal Mine) are hidden.
 Pick your shape (Cube, Ball, Prism, Star, Penta or Gem), paint it, and start at home in your own town: **Square Town, Circle Town, Triangle Town, Star Town, Penta Town or Gem Town**, each built entirely out of its shape. Walk over the bridges to visit the other towns, race at **Shape Race**, craft and repaint at the **DIY Workshop**, shop or do the **Mart Sweep** at the **Shape Mart**, and fight your way through the wild. You are your shape for good, and every shape keeps its own save. The separate arena modes still let you morph through shape gates, solo for stars or with friends in teams or head-to-head, with live chat.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000. To play with friends on the same Wi-Fi, they open `http://<your-computer's-IP>:3000`. Set `PORT` to use a different port.

Solo works by opening the page even with no server (for example from a static host). Online play works everywhere: with `npm start` players connect to the server; anywhere else they connect peer to peer (see **Online play** below).

## Play on the web
The game is published with GitHub Pages at **https://thefear1019.github.io/shape/**. Every push to `main` redeploys it (see `.github/workflows/pages.yml`). Turn it on once in the repository's **Settings > Pages**, with **Source: GitHub Actions**.

That site is static, so it has no Shapetown server, but online play still works there (and in the Android app) peer to peer. See **Online play**.

## Look
A bright voxel world: each level is a floating island of grass-topped dirt blocks with hedge walls, stone paths, trees, distant islands, clouds and butterflies, seen from a high three-quarter camera that follows you.

## Explore: Shapetown
One big open world of twelve areas in a 4 × 3 grid. There are no walls between areas: meadows, trees and rocks fill the land between towns, and three **sinkholes** (deep pits with a gem on a little island) sit where the areas meet. Only the Gem's Blink gets you across.

| | West | | | East |
|---|---|---|---|---|
| North | **Star Town** | Whisper Woods | Misty Mountains | **Penta Town** |
| Middle | **Circle Town** | Shape Race | Shape Mart | **Triangle Town** |
| South | **Square Town** | DIY Workshop | Ember Fields (+ Titan's Ring) | **Gem Town** |

- **Where am I.** The chip on the left shows the area you are in, its difficulty, and badges for the strengths (green) and weaknesses (red) your shape has right now, each with a picture of its cause: ❄️ 🌻 🌸 🍂 for the season, ☀️ / 🌙 for day or night, ⛰️ 💧 🌾 🔥 🌲 ⭐ for the land. On a phone, tap the chip to read their names.
- **Time and weather bar.** Under the XP bar: the clock (🕒 09:36), the part of the day, the season and its day, and the weather. The weather changes a few times a day and depends on the season: clear, cloudy, rain, snow, a blossom breeze or windy leaves. Every town has all four seasons in its own shape: in spring its flowers bloom with heads shaped like the town (squares in Square Town, circles in Circle Town, stars in Star Town...), and its snowflakes, petals and leaves fall in the town's shape too.
- **Pins and arrows.** Press 📌 on a quest to pin it: it moves to the top of the list, a yellow arrow by your feet points the way, a beam of light marks the spot, and the chip shows how far it is. Click anywhere on the big map (Tab) to drop a red pin, which gets its own arrow; click it again to remove it. The mini map shows both, with an arrow on its rim when they are off the edge.
- **Houses you can go into.** About one house in three has a golden welcome mat and a lamp by the door. Press E there to go inside and meet the shape who lives there; walk back out of the door to leave.
- **Elders.** Every town has an elder with a walking stick who knows the town's story and the strengths and weaknesses of its shape.
- **Portals.** Every town has a portal next to its Solo games and Multiplayer pads. Step into one to switch it on; from any active portal you can travel to every other active one. Your own town's portal starts on.
- **Day, night and four seasons.** A day lasts 10 minutes: night, sunrise, morning, noon, afternoon, sunset. Every 2 days the season changes: spring (pink petals), summer, autumn (orange trees, falling leaves) and winter (snow, white ground, ponds and rivers freeze so you can walk on them). Nights are dark.
- **Star Town is always night**, and a Star lights up in the dark: it glows and lights the ground around it.
- **View radius.** You only see so far; the fog lifts as your explorer level goes up, and closes in at night.
- **Water.** Most shapes wade into ponds half under and can pick up the **pearls** on the bottom ($40 each). The Ball floats on ponds and rivers and rolls along the top, but can't dive for pearls.
- **Lively villagers.** Townsfolk stroll around their towns, turn to face you when you come close, and chat about the time, the weather and the season. Walk up to one and they say hello in a speech bubble over their head without stopping you; a Talk button pops up right beside them (or press E). While you talk, their words float over their head and your replies over yours, with the Next button and your reply choices right under them: there is no box at the bottom of the screen. Everything else talks in bubbles too: the welcome story, portals, shrines and the crown speak in a bubble over your own head, a sentence or two at a time. A conversation only holds you still while you pick a reply.
- **You are your shape.** The shape you pick on the menu is who you are in Shapetown, and you can't change it in the game. You start in your own shape's town.
- **Every shape has its own save.** Pick another shape on the menu to start (or continue) its story. The shape buttons show the level of each save, and the Play button says *Continue as …* or *Start as …*. *Start the …'s story over* erases only that shape's save (tap twice). A save from the old Shape Isles keeps its money, gear, skills and stats in the shape you were playing.
- **Every town is laid out differently**, not just built from a different shape. Each has its own ground colour, houses, statue, mayor, villagers, three gems and a chest. Towns are always safe: no enemies.
  - *Square Town*: a grid city of streets and house blocks, a square plaza with a fountain, a hedge maze and a crate yard.
  - *Circle Town*: two ring roads around a lake, with the statue on an island, dome houses in a circle and round ponds.
  - *Triangle Town*: a stepped pyramid you can climb, diagonal streets, a triangle plaza and an oasis.
  - *Star Town*: a star-shaped plaza with a raised stage, houses tucked into the star's points, an observatory and a vault behind a star door.
  - *Penta Town*: a honeycomb of cells with doors between them, honey ponds and platforms, inside a pentagon-shaped town wall. Its houses have five walls.
  - Circle Town's town wall is a circle.
  - *Gem Town*: ringed by mountains, with a diamond road, crystal fields and a mine you walk through.
- **Shape Race** (talk to Zoom) takes you to a race course of your choice, a world of its own floating in the sky. There are six, each shaped like a shape with its own terrain:
  - *Hedge Circuit* (square): hedge chicanes.
  - *Splash Loop* (circle): ponds that slow you down.
  - *Dune Dash* (triangle): sand dunes to hop over.
  - *Spike Star* (star): ten sharp turns and rising spikes.
  - *Hive Hop* (hex): gaps to jump.
  - *Crystal Mine* (gem): rolling boulders and crystals.

  Race Zoom, Dash and Bolt over two laps. Fall off and you're back at the last flag. 1st place pays $300 (2nd $150, 3rd $80). Each course keeps your best time and cup, and you come back to Shapetown when the race ends. Esc or Quit gives up and takes you back.
- **Shape Mart** (talk to Penny, or press B inside): the shop, plus the **Mart Sweep**, which takes you inside the store: grab the 5 products on the list from beside the shelves in 45 seconds. A full sweep pays $250 plus $5 per second left.
- **Shape Peak** (talk to Peak in the Misty Mountains): a mountain world you climb. One path spirals up around it through five areas: Base Camp, Windy Ledges, Spike Ridge, Cloud Steps and The Summit. The ground changes from grass to rock to snow as you climb.
  - Hazards: stairs, double-height steps (double jump), gaps, stepping stones, spike bands and rolling boulders.
  - Enemies on every ledge: Bouncers, Spiky Stars and Block Brutes. Your shape powers, gear and potions come with you.
  - Pickups: hearts, energy stars for every power, potions, coin bags, and gems worth $25. Floating islands off the edge hold chests (a double jump across).
  - Flags at the start of every stretch: fall off and you go back to the last one.
  - Reach the golden star on top: $1000 the first time, $300 after that, plus a pet. Esc or Quit takes you home, keeping what you picked up.
- **Pets**: little shapes that follow you around, hop along and fetch gems near you. You can't buy them: you earn them.

  | Pet | How to earn it |
  |---|---|
  | Cubby, Bubbles, Tri-Tri, Sparkle, Honeybit, Glint | Win each race course (one pet per course) |
  | Cartie | Finish 3 Mart Sweeps |
  | Rainbow | Visit all six towns |
  | Goldie | Win all six courses |
  | Peaky | Climb to the top of Shape Peak |
  | Pally | Complete a team mission |
  | Hopper | Beat Lava Leap |
  | Titan Jr | Defeat the Titan |

  A new pet comes along straight away. Swap or send pets home in the Bag's **Pets** tab (P).
- **DIY Workshop**: Tinker crafts from logs and stones (Log armour: 3 logs; Stone helm: 3 stones; 2 bombs: 1 log + 2 stones; a health potion: 2 logs). Dabble the painter repaints you in any of eight colours, a random three-colour mix, or a new finish. Trees and boulders grow right around the workshop.
- **The wild**: the Whisper Woods (trees, a pond, a spike ring around a chest, a secret room and a cracked wall), the Misty Mountains (a plateau, a river, an old tunnel blocked by a rockfall, a hidden pocket) and the Ember Fields (spikes and rolling boulders). Enemies live only here. **Titan's Ring** sits behind the red gate in the Ember Fields, which opens at explorer level 5.
- **Moves come with explorer levels.** Everyone starts with jump and run (run + jump is a long jump). Then: double jump (level 2), slide crush and ground pound (3), high jump (4), rush (5: crouch while running, it smashes cracked walls), breaking rocks (6) and cutting trees (7). The skill tree tab lists them.
- **Logs and stones**: chop a tree or smash a boulder (E, or slide into it) and pick up what falls. Stand at a river and press E to build a bridge with them, or take them to Tinker.
- **Team up**: Twinkle the Star (Star Town) makes secret passages sparkle and opens star doors; Chip the Prism (Whisper Woods) chops trees and Rocky the Cube (Misty Mountains) smashes rocks for you. Your own shape has a talent too: the Cube smashes rocks, the Prism chops trees, the Ball floats across rivers, the Star sees secrets.
- **Villagers talk in a pop-up conversation**: their lines appear as chat bubbles and you answer with choices. Walk up to one and press **E** (or tap **Talk**). Press **Enter**, **Space** or **E** for the next line, **1–9** to pick an answer and **Esc** to close.
- **Errands**: villagers marked **!** have a job for you, and **?** means one is ready to hand in.
  - *Parcels*: Mayor Bloop's jump seeds to Mayor Orbit in Circle Town, Tinker's toolbox to Mayor Honey in Penta Town, and Ash's letter to Fern in the Whisper Woods.
  - *Moss is stuck* in the Whisper Woods: defeat 4 enemies there, then talk to Moss, who moves to Star Town.
  - *Pip is stranded* in the Misty Mountains: Pip follows you, and the errand is done when you both reach Circle Town.
  - *Building supplies* for Mayor Bloop (2 logs, 2 stones) and *Clear the old tunnel* with Rocky.
  - Errands sit at the top of the quest list with a ✉.
- 36 gems are hidden around the world, and the HUD counts the towns you've visited.
- Progress saves on its own in your browser.
- **Everyone online shares the world**: you see other explorers walking around with name tags and can chat.

## Characters, natures and skill trees
Every character has its own **nature**, a built-in strength, shown under the character picker:

| Character | Nature | Effect |
|---|---|---|
| Cube | Sturdy | +30 max health, takes 10% less damage, but slower |
| Ball | Nimble | 15% faster and jumps higher, but 15 less health |
| Prism | Sharp | 15% more damage, but 15 less health |
| Star | Lucky | +25% money, skills recharge 10% faster, but 10 less health |
| Penta | Steady | +20 health and heals over time, but slower |
| Gem | Bright mind | Skills recharge 20% faster, jumps higher, but 15 less health |

Every shape also has three strengths and three weaknesses that depend on the **season**, **day or night** and the **land** you are on (shown as green or red badges with a season, sun, moon or land icon in the location chip), so each shape has its best and worst times:

| Shape | Strong | Weak |
|---|---|---|
| Cube | 15% less damage in winter; +15% damage in the mountains; heals in daylight | 12% slower in summer; slow in water; sees less at night |
| Ball | 12% faster in summer; glides over water; faster in the meadows | 12% more damage taken in winter; slower in the mountains; less damage at night |
| Prism | +15% damage in the Ember Fields and Triangle Town; faster skills in autumn; more damage by day | more damage taken in spring; slower in the woods; slow in water |
| Star | +20% damage and lights the way at night; faster skills in winter; heals in Star Town | less damage by day; slower skills in summer; slow in water |
| Penta | heals faster in spring; 12% less damage in the woods; less damage by day | slower in autumn; more damage taken in the Ember Fields; slower at night |
| Gem | +15% damage by day; faster skills in the mountains and Gem Town; faster in winter | less damage at night; slower skills in spring; slow in water |

Each character also has a **skill tree**. Open it with the tree button on the HUD (it glows and shows a number when you have points to spend), press **K**, or open the Bag (I) and pick *Skill tree*. Your character sits at the top, then its active skill (levels 1–3), then two branches of three perks each. A perk needs the one above it. Perks cost 1, 1 and 2 points. You get a point for every explorer level and every skill tome.

## Shape skills
Every shape has its own skill. Press **F**, **right click**, or tap **Skill**. In the arenas each shape has its own cooldown, so you can morph and chain skills together. The Skill button shows the skill's icon, its level and a cooldown bar that fills back up; it flashes when the skill is ready again.

Each skill has **three levels**. You get one skill point per explorer level and one per **skill tome** (sold in the shop, and dropped by the Titan). Level 2 costs 1 point and level 3 costs 2 more. Spend them in the **skill tree** (K).

| Shape | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| Cube (Square): **Shove** (only the Cube pushes crates) | Shockwave that knocks enemies back | 28 damage and a 1.5 s stun | Quake: a 360° shockwave, 45 damage, 2 s stun |
| Ball: **Slide** (slides under low bars) | Fast roll | Slide attack, 35 damage | Fire slide: a burning trail that scorches enemies around it |
| Prism (Triangle): **Spike burst** (power bolts pierce) | 6 spikes | 10 stronger spikes | 16 spikes that explode at the end |
| Star: **Star spin** (opens star doors) | Spin slash, swats shots away | Longer, wider, harder | Spin, then throw 6 star blades |
| Penta: **Shield** (a pentagon wall) | Block every hit for 2 s | 3 s, and shots that hit it fly back | 4 s, heal 25, then burst for 40 |
| Gem: **Blink** | Teleport 4 cells, even across pits and sinkholes | 5 cells, with a blast where you land | 6 cells, plus an exploding afterimage |

The Cube-only crate rule applies in the arenas too. The skills themselves work in Shapetown.

## Moves (Shapetown)
Everyone has these, in any shape:

| Move | How |
|---|---|
| Run | Hold Shift, or push the joystick all the way. Running also works in the arenas. |
| Long jump | Run, then jump, to leap two gaps at once. |
| Double jump | Jump again in mid-air. |
| Slide crush | Press C while moving to slide low and bowl enemies over. |
| Ground pound | Press C in mid-air to slam down with a shockwave. |
| Stomp | Land on an enemy to squash it and bounce. This also gives you your double jump back. |

## Settings
Open **Controls & settings** from the menu or the in-game **Settings** button. The game pauses while it's open.
- **Difficulty** is set by the place, not a menu: towns, the meadows and the outskirts are Easy, the Whisper Woods and Misty Mountains Normal, the Ember Fields and Titan's Ring Hard. Every map on the Worlds board shows its own difficulty (● Easy, ●● Normal, ●●● Hard). It changes enemy health, damage, speed, fire rate and how far away they notice you, plus your healing and the money they drop.
- **Controls**: every action has two key slots. Click one and press a key; Esc cancels and Backspace clears it. Shapes always stay on 1–4. Your bindings are saved, and all hints, tooltips and the intro update to match.
- **Camera** (Third person or 2D view). Switch any time with the View button on the game screen or the V key, or in Settings. Third person is the default: the camera sits behind your shape, you walk the way the camera faces. The mouse starts free, so you can point at quests, pins and buttons: hold the right button and drag to turn the camera. Press L to lock the mouse to the camera (moving it turns the view); L or Esc frees it again. On phones, drag the open screen to turn (the View button is in the ☰ menu). The aim ring snaps red onto an enemy near the middle of the screen. In the 2D view the mouse is never locked: hold the right button and move the mouse to turn the view, and a quick right click uses your skill (F works in both).
- **Zoom** works in both views: scroll the mouse wheel, the + and − keys, pinch with two fingers on phones, or the slider in Settings → Camera.
- **Ponds** in Shapetown can be waded into: you sink to half height and move slower. Enemies won't follow you in.
- **Graphics** (Auto, Low, Medium or High). Lower it if the game feels laggy: Low drops shadows, renders at a lower resolution and uses fewer effects. Auto picks Medium on phones and High on computers, then steps down by itself if the frame rate stays below 40.

**Tooltips**: point the mouse at a shape on the shape bar or the profile, the Skill button, or a power. You'll see what it does, its key and cooldown, and where to learn a locked shape.

**Enemy health**: every enemy has a name tag and a health bar that changes colour as it loses health. The enemy you last hit also gets a bar at the top of the screen.

## Combat (Shapetown)
- **Enemies** roam outside the village. Every enemy is a shape with a face. *Bouncers* (green balls) chase you, *Spiky Stars* (purple spinning turrets) throw little stars, and *Block Brutes* (big red blocks with prism horns) are tough; they wind up and **charge** when you keep your distance. They drop coins, sometimes a heart, and come back after a while.
- **The Titan** sleeps in **Titan's Ring** in the Ember Fields (south, middle-right), behind the red gate that opens at explorer level 5. It has three phases. The Titan is a giant gold gem wearing a crown of stars. It throws rings of gem shards, leaps and slams out hexagon **shockwaves you have to jump over**, charges, and from phase 2 calls Bouncers for help. Boss music plays during the fight, and victory music when you win. It drops the **Titan crown** (head) and a skill tome. If you're knocked out or leave the ring, it heals back to full.
- **Bigger islands**: every area is about twice as big as before. Gates, doors and jump gaps keep their size, and older saves carry over to the same spots.
- **Shape powers** replace guns: every attack is a shape. You start with **Prism Edge** (a close sweep of prisms that never runs out) and **Cube Shot** (quick cube bolts). Buy **Prism Burst** (a spray of prisms), **Star Stream** (hold to stream stars) and **Gem Lance** (a long gem that pierces everything) at the shop. Powers use energy, and there is no reloading: energy charges back up by itself when you stop firing (empty to full in about 12 seconds), and Energy packs refill it at once. Bolts fly as spinning shapes and pop as shape outlines; skills, bombs, sparks and the Titan's attacks are all shapes too. Your powers sit on a **half-circle wheel** above the health bar that turns when you switch (Z / X, or click a power on it). Aiming the **Longshot** pulls the camera back and ahead so you can see far, with a laser sight.
- **Controls**: aim with the mouse and click to fire your power (or J, which auto-aims), right click (or F) for your skill, Z / X to switch powers, the mouse wheel to zoom, H to drink a health potion, G to throw a bomb at your aim. On a phone, Fire auto-aims at the nearest enemy, and the potion, bomb and Bag buttons sit by your health bar.
- **Health**: 100 HP (more with equipment) that regenerates slowly once you're out of combat. Spikes and boulders hurt instead of sending you back. At 0 HP you're knocked out, go back to your flag and drop a little money.
- **Treasure**: chests worth $500 each are hidden around the isles, behind the star door and the low bar in the Cube Maze, and out in the south.

## Shop, inventory and equipment
- **Shop** (B, only in the Shape Mart) has four tabs: Powers (plus Energy packs), Equipment, Potions and Items. Energy can't be bought when every power is already full, so you're never charged for nothing.
- **Equipment**: one item each for head, body, hand, foot and belt. The shop and bag tag every item with the part it's worn on, and what you wear shows on your shape: hats and helmets, vests, armour and capes, gloves, boots and belts. Items add max health, cut the damage you take, or make you faster, jump higher, hit harder, recharge skills sooner, heal over time or earn more money.
- **Potions**: health potions, a big potion, and brews that make you faster, stronger or tougher for 30 seconds (timers show above the HUD).
- **Items**: bombs (a 70-damage blast) and skill tomes.
- **Bag** (I): wear or take off equipment, use items, hold a power, level up skills, and see all your stats.

## Money: earn it and sell for it

Enemies never drop money. They drop **shape shards** 💎 (more with loot gear, the Star's nature and some perks), which go in your Bag. To get money:

- **Earn it**: quests, errands for villagers, team missions, races, the Mart Sweep and treasure chests all pay.
- **Sell things** in the Shape Mart's **Sell 💰** tab: shards ($15 each), logs and stones from chopping trees and smashing rocks ($8 each), and anything you no longer need (potions, bombs, gear and outfits) for half its price. Sell one at a time or all at once.

## Screen (HUD)

The in-game screen is a calm, see-through adventure HUD in cream and gold. On a computer the round map is top left, with where you are and your quests under it. Worlds, Chat and the ☰ menu (music, camera view, settings) are round buttons top right. Health and level sit at the bottom middle, and power, money, items and the big round skill button are bottom right. Phones keep their layout with the same look. Shop, Bag and Worlds windows are cream panels with a gold edge.

## Your own look, car and home

Everyone can have their own outfit, car and house. Each shape keeps its own, in its own save.

- **Outfits** (Shape Mart → *Outfits* tab): hats (top hat, party hat, bobble beanie, sun hat, flower crown, ranch hat), face (cool shades, round specs, hero mask), neck (bow tie, cosy scarf, gold chain) and back (backpack, hero cape, fairy wings). They are just for looks. Try one on in the 3D dressing room, buy it, and tap it again to take it off. A hat covers your helmet, but the helmet still protects you. Other players see your outfit.
- **Car Show** 🚗 (one in every town, near the pads): the Cube Cruiser, Bubble Buggy, Wedge Racer and Star Rocket, each faster than the last (60% to 140% faster than walking). Get in and out with **N** or the 🚗 button. Cars drive in the open world only, and you hop out if you drive into water. Other players see you driving.
- **Property office** 🏡 (one in every town): buy a Cosy cottage, a Family house or a Dream villa. You get one of the houses in your town, with your flag and a "your name's home" sign on it. Walk to its door and press E to go home. A bigger home trades in the one you have for half of what you paid.
- **Inside**: every house is a cosy cottage. It has cream walls with wooden beams, a stone fireplace with a pot over the fire, a log pile, a fur rug, a chest, a round window, a ladder, tools and a fish plaque on the walls. Your own home adds a bed, a lamp and a pantry of jars. A Family house adds a sofa by the fire, a kitchen, a bookcase and a table with stools. A Dream villa adds a gold bed, a piano, a fountain and two arcade machines.

## Worlds
Press **O** or the **🌐 Worlds** button for a board of every world, each with a little map of it, how many players are there right now and how often you've beaten it. Tabs: All, Team, Arcade, Races and Friends.

**You always start in your home town** (your shape's town). Next to the spawn in every town is a **game platform** with two glowing pads:
- the blue **Solo games** pad opens the board in **Solo** mode: the game is just for you and nobody else turns up in it (team missions need Multiplayer);
- the orange **Multiplayer** pad opens it in **Multiplayer** mode: anyone who picks the same game plays in it with you, and team missions are open.

The board also has a Solo / Multiplayer switch at the top.

- **Palm Island** (Easy): a little island village in a turquoise lagoon, in a soft low-poly look: a sandy beach with a grassy corner, swaying palm trees, a wooden hut on stilts with steps, warm stone boulders and a sea arch, a raft with a sail bobbing by the shore, and a crackling campfire. Meet Sandy, Coco and Shelly, find the three shells with gems, and wade in the shallow lagoon (the Ball floats). Get there by raft: walk onto the wooden pier on the lake round Circle Town's statue and press E to sail (or use Worlds). To get home, press E by the raft on the beach (or Quit).
- **The cosy towns** (Easy): four towns rebuilt as their own little worlds in the same soft low-poly look as Palm Island, each with three villagers to meet, three gems to find and its own way home (E). Open them from Worlds, or from their open-world town: a hay wagon in Square Town, a raft on a little pond in Circle Town, a cable car in Triangle Town and a balloon in Star Town, each standing by the town's pads with a sign (press E):
  - **Square Town**, on open farmland: cube cottages with pointy roofs, flower boxes and chimneys round a fountain with a spinning golden cube, cube trees, a windmill, lamp posts, patchwork fields, rolling hills and a red barn. Walk home from the signpost down the road.
  - **Circle Isle**, on a round island: dome houses in a ring round a round pond with a bobbing ball fountain, a ring road, ball trees, a red and white lighthouse with a sweeping beam and buoys in the sea. Sail home from the raft at the end of the pier.
  - **Triangle Heights**, on a mountain top above the clouds: A-frame houses, tents and a campfire, snowy pine trees, triangle bunting, an old pyramid with a golden triangle spinning over it and snowy peaks all round. Ride the cable car down.
  - **Star Sky Town**, on a star-shaped island floating in the night sky (always night): towers with glowing stars on top, glowing moon trees, star lamps, a gold star statue, a huge moon and little floating islands. Float home in the balloon.
- **Lava Leap**: an obstacle course of floating platforms over a sea of lava: jump pads, thin beams, spike strips, stairs and rolling boulders, with a flag after each part. Reach the portal: $800 the first time, $200 after.
- **Sky Treasure**: floating islands at different heights with 31 gems and 2 minutes. $25 a gem, plus $300 for all of them.
- **Shape Rush**: a walled arena of 16 enemies that stay down. Clear it: $600 the first time, $150 after.
- **Frosty Falls** (normal): an icy obstacle course over a freezing lake, with single-block hops, beams, zigzags and boulders. $800 the first time, $200 after.
- **Cloud Hop** (hard): the longest course, on single blocks and thin beams high in the clouds. $1200 the first time, $200 after.
- **Hedge Maze** (easy): a garden maze with 27 gems in its dead ends and little gardens, and 3 minutes. $25 a gem, plus $300 for all of them.
- **Snow Fort** (hard): a snowy arena with fort walls to hide behind and 21 enemies that stay down. $900 the first time, $150 after.
- **Shape Peak**, the **Mart Sweep** and the **six race courses** are on the board too.

### Team missions
They need several players together, of the right shapes:

| Mission | Players | Reward |
|---|---|---|
| Circle & Square | ⚪ + ⬛ | $400 |
| Starlight Trio | ⚪ + ⚪ + ⭐ | $600 |
| Pointy Pals | 🔺 + ⬢ | $450 |
| Gem Heist | 💎 + ⬛ + 🔺 | $650 |
| Any Three | any 3 shapes | $500 |
| Full House | one of every shape | $1500 |

Every player has a lane behind a gate only their shape fits through. A button in each lane opens the door in **another player's** lane, so nobody gets through alone. At the top, everyone stands on a glowing pad of their own shape **at the same time** and the golden team gate opens to the portal. The top bar shows which shapes are there (⚪✓ ⬛…). Buttons and the gate are shared, and a player who joins late catches up. Repeat runs pay a third of the reward. The Worlds board only lets you start missions your shape can help with.

### Friends
The **Friends** tab on the Worlds board has your **friend code** (6 letters and numbers, made once on your device; tap Copy to share it).

- Add a friend from **Playing now** (+ Add friend), or type their code. They get an Accept / No card, so nobody becomes your friend without saying yes.
- Your friends list shows who's online and which world they're in. **Join** takes you there and drops you next to them (team missions only if your shape fits).
- Friends have a ★ before their name tag, and the Worlds board shows which worlds your friends are in.
- The list is saved on your device, with no account. Remove takes a friend off it.

## Online play
Online play is on by default (Settings: Online play). Other players in the same place show up exactly as they look on their own screen (colours, worn gear, power in hand and pet) with name tags; you only see the players in your own world or mission.

- **With our server** (`npm start`): everyone connects to it over a WebSocket.
- **Anywhere else** (the GitHub Pages site, the Android app): players meet on the free public [PeerJS](https://peerjs.com) broker and connect **peer to peer** (WebRTC). The first player in a public world becomes its host: their browser runs the same hub code as the server (`public/js/hub.js`) and the others connect to them. If the host leaves, the next player to reconnect takes over (about 15 seconds). A public world holds 16 players; when it's full you go to the next one.
- Peer to peer means other players (and the broker) can see your IP address, and a host on a slow phone makes things laggier for everyone. For a bigger or more private game, run `server.js` on a Node host.

## Maps
A round **minimap** in the top right shows the land around you, with north always up and the name of the area you're in at the bottom. Click it, or press **Tab**, for the whole map.

- **You** are a big marker in your own colour, with a pulsing ring and a cone showing which way you face. On the whole map a red "You" tag sits above you, and the title bar says where you are ("You are here: Circle Town").
- The land is shaded so walls, ledges, mountains and coasts stand out. Trees, water, crystals and spikes have their own look, and town walls show in each town's colour.
- Gems are diamonds, chests are little boxes, villagers white dots, enemies red, friends blue and your pet pink. The whole map has area names, a compass and a legend.
- Areas you haven't found yet stay hidden in the clouds. The map works inside Shape Peak too.

## Quests
33 quests and 7 errands sit on the left, each with a progress bar and a money reward: *Say hello*, *Tourist*, *Gear up*, *On your marks*, *Gold cup*, *Cup collector*, *King of the hill*, *Better together*, *World hopper*, *Best friends*, *Mart Sweep*, *Fresh coat*, *Handmade*, *Pest control*, *Level up*, *Bounce house*, *Leap of faith*, *Crusher*, *Turret trouble*, *Collector*, *Signature move*, *Branching out*, *Brute force*, *Treasure hunter*, *Team up*, *Timber!*, *Rock breaker*, *Bridge builder*, *Secret seeker*, *Wall breaker*, *Grand tour*, *Into the wild* and *Titan slayer*. Use the buttons on the panel to hide it (–), show the next three (3) or show every quest, done ones included (All). **Click a quest for a hint.** Finishing one shows a banner with its reward. Quests, kills and money all add to your explorer XP.

## Rewards
- **Explorer level**: an XP bar in Shapetown. Gems give 10 XP, villagers 5, new areas 20, a race win 30, a full sweep 20 and crafting 10. Levelling up sets off a banner, a fanfare and confetti.
- **Gem combos**: grab gems within 4 seconds of each other to chain a combo. Each one rings a note higher and flies into your gem counter.
- **Badges**: 16 to unlock, such as *Shiny!*, *Combo!*, *Giant slayer*, *Skill master*, *Keymaster*, *Snoop*, *Better together*, *Wanderer*, *Crowned*, *Flawless* (3 stars on an arena level) and *Champion*. They're saved in your browser, and the Explore card shows how many you have.
- **Juice everywhere**: new areas get a "New area discovered" banner, and race wins and level-ups set off confetti and a fanfare. Landing kicks up dust, morphing sparkles, and arena stars pop in one by one.

## How to play

| Action | Keyboard | Touch |
|---|---|---|
| Walk | WASD or arrow keys | Joystick (bottom left) |
| Jump | Space | Jump button |
| Morph | 1–4, or Q / E to cycle | Shape bar |
| Talk to a villager (Explore) | E | Talk button |
| Shape skill (Explore) | F | Skill button |
| Fire power / aim (Explore) | Click + mouse, or J | Fire button (auto-aim) |
| Switch power | Z, X | Tap the power |
| Zoom | Mouse wheel, + / − | Pinch |
| Mouse lock on / off (3D view): on, the mouse turns the camera; off, a free cursor | L | — |
| Talk / go inside / chop / smash | E | Talk button |
| Shop (Shape Mart) | B | Shop button |
| Pets (Explore) | P | Bag, then Pets |
| Restart level (solo) | R | Restart button |
| Music on/off | M | Music button |
| Chat | Enter | Chat button |
| Quit | Esc | Quit button |

### What's in a level
| Thing | What it does |
|---|---|
| Shape gate | Arenas: a coloured block wall with a shaped hole. Only that shape fits; the HUD shows the gate's shape when you're near one. In Shapetown the only gate is the red gate of Titan's Ring, which opens at explorer level 5. |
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
Name, character (Cube, Ball, Prism, Star, Penta, Gem), one colour or a mix of two or three (pick Two or Three, then choose a colour for the top, middle and bottom; your shape blends between them), finish (Matte, Glossy, Metal, Neon) and eyes on or off. Saved in your browser and shown to other players.

### Modes
- **Explore**: the open world above, alone or alongside everyone online, with the Worlds board and team missions.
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

## Android app (Google Play)
`android/` is a [Capacitor](https://capacitorjs.com) project that wraps `public/` into an Android app (`io.github.thefear1019.shape`). Every push to `main` that changes the game runs the **Build Android app** workflow. It puts a Play bundle (`.aab`) and a test APK on the `android-latest` pre-release. The app plays online peer to peer (or solo, with Online play off in Settings), and needs internet on first launch to load the 3D engine and fonts.

`store/LISTING.md` has the store text, the Play Console answers and the upload steps. `store/` also holds the icon, the feature graphic and the phone screenshots. The privacy policy is at `public/privacy.html`.

To build locally (needs Node 22, JDK 21 and the Android SDK):

```bash
npm ci && npx cap sync android && cd android && ./gradlew bundleRelease
```

## Project layout

```
server.js            Static file server + WebSocket transport for the hub (Node, `ws`)
public/js/hub.js     Rooms, races, chat, the shared world and its places (runs in server.js or in a host's browser)
public/js/net.js     Online play: WebSocket to our server, or peer to peer through PeerJS
public/index.html    Screens: menu, stages, lobby, room, HUD, results, chat
public/style.css
public/js/main.js    UI glue, profile, progress, chat, online flow
public/js/game.js    Three.js scene, free movement + collisions, level objects and rules, camera, ghosts
public/js/world.js   Voxel floating-island scenery built from a level map: blocks, trees, clouds, butterflies, and the shape-built towns
public/js/shapes.js  The 6 shapes: one outline drives piece, wall hole and icon
public/js/stages.js  The arena level maps, the Shapetown world generator + parser (shared with the server)
public/js/combat.js  Shape powers, skills and skill levels, shape enemies, the Titan, shop purchases
public/js/fxshapes.js  Shared shape geometry for bolts, bursts, rings and sparks
public/js/items.js   Equipment, potions and items, natures, skill trees, inline icons
public/js/errands.js Villager errands: parcels and rescues
public/js/minigames.js Shape Race (six course worlds) and the Mart Sweep
public/js/controls.js Key bindings (two keys per action, saved in the browser)
public/js/minimap.js Minimap and world map
public/js/net.js     WebSocket client with auto-reconnect
public/js/audio.js   Synth music + sound effects (no audio files)
public/manifest.webmanifest, sw.js, icon.svg   Installable web app (PWA)
```

### Adding a level
Levels are text maps in `STAGES` in `public/js/stages.js`, one character per 2×2 block (the legend is at the top of the file). Give each a `name`, `blurb`, `par` time in seconds and a `seed` (used for its music). Shape gates and doors need walls on both sides. Keep the outer edge as walls or open sky.

## Turning it into an app later
- **Already installable**: served over HTTPS (or localhost), browsers offer "Install app" / "Add to Home Screen" via the manifest and service worker.
- **App stores**: wrap `public/` with [Capacitor](https://capacitorjs.com) for iOS/Android, or Electron/Tauri for desktop. Online play already works there peer to peer; to use a hosted server instead, point `net.js` at its URL.
- **Hosting the server**: any Node host with WebSockets (Render, Fly.io, Railway, a VPS). Put it behind HTTPS so it uses `wss://`.
- Three.js loads from the jsDelivr CDN through the import map in `index.html`. For a fully offline app, `npm i three@0.170.0` and point the import map at a local copy.

## Notes and next steps
- Positions and team actions are reported by each player's browser (the server only checks message shapes and rejects impossible finish times), which is fine among friends; a public game would want server-side validation.
- Ideas: a level editor, more levels, keys and locked chests, accounts and a global leaderboard, reporting and a word filter for public chat.
