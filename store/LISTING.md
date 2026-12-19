# Shapetown on Google Play: listing and upload guide

Everything the Play Console asks for, in the order it asks.

| | |
|---|---|
| App name | Shapetown |
| Package name | `io.github.thefear1019.shape` (set once and never changes) |
| Default language | English (United States) |
| App or game | Game |
| Free or paid | Free |
| Category | Adventure (Action also fits) |
| Privacy policy | https://thefear1019.github.io/shape/privacy.html |
| Website | https://thefear1019.github.io/shape/ |

## Store listing text

**Short description** (80 characters max):

> Live as your shape in its own town. Visit six shape towns, race, craft and shop.

**Full description:**

> Shapetown is a colourful 3D open world where every shape has its own town. Pick your shape, paint it, and start at home.
>
> SIX SHAPE TOWNS
> Square Town, Circle Town, Triangle Town, Star Town, Penta Town and Gem Town, each built entirely out of its shape: dome houses and ball trees in Circle Town, A-frames in Triangle Town, crystal spires in Gem Town. Explore one big open world between them, and switch on each town's portal to travel between towns in a blink.
>
> DAY, NIGHT AND FOUR SEASONS
> Watch the sun rise and set, and the seasons turn: spring petals, summer sun, autumn leaves and winter snow with frozen ponds. Star Town is always night, and a Star glows in the dark. Rain, snow, blossom breezes and windy leaves come and go. Villagers stroll around town, say hello as you pass and chat about the weather, every town has a wise elder, and some houses open their doors to visitors. Pin a quest or drop a pin on the map and an arrow shows the way.
>
> YOU ARE YOUR SHAPE
> Play the Cube, Ball, Prism, Star, Penta or Gem. Each has its own nature, signature skill and skill tree, plus strengths and weaknesses that change with the season, the time of day and the land: the Ball floats on water, the Cube pushes crates, the Gem blinks across pits, the Penta raises a shield and the Prism fires a spike burst. Every shape keeps its own save, so you can live six different stories.
>
> THE OUTSKIRTS
> Every town is laid out its own way: a grid city, ring roads round a lake, a pyramid, a star plaza, a honeycomb, a crystal mine.
>
> Race other shapes on six sky courses, each shaped like a shape: hedge chicanes, ponds, dunes, spikes, gaps and rolling boulders. Craft armour and bombs from logs and stones, or get repainted, at the DIY Workshop. Shop for gear at the Shape Mart, or beat the clock in the Mart Sweep.
>
> Climb Shape Peak: a spiral mountain path with enemies on every ledge, gaps, spikes, rolling boulders and treasure on floating islands.
>
> WORLDS
> Open the Worlds board to jump into more maps: Lava Leap (an obstacle course over lava), Sky Treasure (a gem hunt on floating islands), Shape Rush (an arena battle), Shape Peak, the Mart Sweep and all six race courses.
>
> PLAY TOGETHER
> See and chat with other players in Shapetown, and take on team missions that need the right mix of shapes: one Circle and one Square, two Circles and a Star, a Gem, a Square and a Triangle, or one of every shape. Each player opens the way for another, then everyone stands on their pads at once to open the golden gate.
>
> Earn pets: little shapes that follow you everywhere and fetch gems. Win races, finish sweeps, climb, team up and explore to collect all thirteen.
>
> THE WILD
> The Whisper Woods, the Misty Mountains and the Ember Fields hide gems, chests, secret passages, rivers to bridge and boulders to smash. Team up with friendly shapes who help you along, run errands for villagers, and take on the mighty Titan.
>
> GROW AND GEAR UP
> Level up to learn new moves: double jump, slide, high jump, rush, break rocks and chop trees. Battle shape enemies (Bouncers, Spiky Stars and Block Brutes) with shape powers: cube bolts, prism bursts, star streams and gem lances, and see your hats, armour and boots on your character.
>
> PLAY YOUR WAY
> Third-person or top-down view, zoom, difficulty that grows from easy towns to hard wilds, graphics settings for smooth play and fully customisable controls. Touch controls are built for phones.
>
> No ads, no accounts, no data collected. Online play can be switched off in Settings.

## Graphics (in `store/`)

| Asset | File | Size |
|---|---|---|
| App icon | `store/icon-512.png` | 512 × 512 |
| Feature graphic | `store/feature-graphic.png` | 1024 × 500 |
| Phone screenshots | `store/phone-1-customise.png` … `phone-5-fight.png` | 1082 × 1922 |

## App content answers

- **Privacy policy:** the URL above.
- **Ads:** No, the app does not contain ads.
- **App access:** All functionality is available without special access.
- **Content rating** (IARC questionnaire, category *Game*):
  - Violence: yes, cartoon or fantasy violence against non-human characters (shapes fighting shapes). No blood.
  - Fear, sexuality, language, controlled substances, gambling: No.
  - Users can interact or exchange information: **Yes**. Players see each other's chosen names and shapes, play together and chat (plain text, rate limited, players can mute each other). Online play can be switched off in Settings. No personal information is asked for.
  - Shares location: No. Digital purchases: No.
  - Expected rating: about Everyone 10+ / PEGI 7.
- **Target audience:** 13 and over is the simplest choice. Choosing under 13 adds the Families policy review.
- **News app:** No.
- **Data safety:**
  - Does the app collect or share user data? **No** data is collected (nothing is sent to us or stored anywhere). For online play the game exchanges in-game names, positions and chat messages live with other players, peer to peer, and it is not stored. If Play asks, declare: *Messages: in-app messages*, shared, not collected, not stored, ephemeral, for *App functionality*, optional (Online play can be turned off).
  - Progress is saved on the device only and is never sent off it.
  - Online play uses the public PeerJS broker (0.peerjs.com) to introduce players; players' devices then connect directly, so other players can see each other's IP addresses.
  - The 3D engine (jsDelivr) and fonts (Google Fonts) are downloaded when the app starts. That is ordinary content loading, not data collection.
- **Government app:** No. **Financial features:** None. **Health:** None.

## Upload

1. Play Console > Create app > fill in the table above.
2. Testing > **Closed testing** (or Internal testing for a quick try) > Create track > Create new release.
3. Accept **Play App Signing** (Google keeps the app signing key; your file is only the *upload* key).
4. Upload `shape-release.aab`, signed with `shape-upload-key.jks`.
5. Release name: the version shown in the Play Console (it goes up with every build). Release notes for this update: "New: enemies are now shapes, and guns are replaced by shape powers. Every attack, from cube bolts to star streams and gem lances, flies as a shape. Also: online play, the Worlds board (Lava Leap, Sky Treasure, Shape Rush) and team missions."
6. Save, Review release, Start rollout.

New personal developer accounts must run a **closed test with at least 12 testers for 14 days** before Google allows a production release. Invite testers by email list or Google Group, ask them to opt in from the test link, then apply for production under Dashboard.

## Updates

Every push to `main` that changes the game runs **Build Android app**. It replaces the `android-latest` pre-release on GitHub, which holds:

- `shape-release-unsigned.aab`: sign it with your upload key.
- `shape-debug.apk`: install it on a phone to test.

Each build number goes up automatically, as Play requires. To sign a bundle:

```bash
jarsigner -keystore shape-upload-key.jks -sigalg SHA256withRSA -digestalg SHA-256 shape-release-unsigned.aab upload
```

If you add the signing secrets described in `KEEP-THIS-SAFE.txt`, GitHub signs the bundle itself and attaches `shape-release.aab`, ready to upload.
