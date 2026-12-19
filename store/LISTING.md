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
> Square Town, Circle Town, Triangle Town, Star Town, Hex Town and Gem Town, each built entirely out of its shape: dome houses and ball trees in Circle Town, A-frames in Triangle Town, crystal spires in Gem Town. Cross the bridges and visit them all.
>
> YOU ARE YOUR SHAPE
> Play the Cube, Ball, Prism, Star, Hex or Gem. Each has its own nature, signature skill and skill tree, and every shape keeps its own save, so you can live six different stories.
>
> THE OUTSKIRTS
> Every town is laid out its own way: a grid city, ring roads round a lake, a pyramid, a star plaza, a honeycomb, a crystal mine.
>
> Race other shapes on six sky courses, each shaped like a shape: hedge chicanes, ponds, dunes, spikes, gaps and rolling boulders. Craft armour and bombs from logs and stones, or get repainted, at the DIY Workshop. Shop for gear at the Shape Supermarket, or beat the clock in the Supermarket Sweep.
>
> Climb Shape Peak: a spiral mountain path with enemies on every ledge, gaps, spikes, rolling boulders and treasure on floating islands.
>
> Earn pets: little shapes that follow you everywhere and fetch gems. Win races, finish sweeps, climb and explore to collect all eleven.
>
> THE WILD
> The Whisper Woods, the Misty Mountains and the Ember Fields hide gems, chests, secret passages, rivers to bridge and boulders to smash. Team up with friendly shapes who help you along, run errands for villagers, and take on the mighty Titan.
>
> GROW AND GEAR UP
> Level up to learn new moves: double jump, slide, high jump, rush, break rocks and chop trees. Battle blobs, spikers and brutes with a wheel of weapons, and see your hats, armour and boots on your character.
>
> PLAY YOUR WAY
> Third-person or top-down view, zoom, easy/normal/hard difficulty, graphics settings for smooth play and fully customisable controls. Touch controls are built for phones.
>
> No ads, no accounts, no data collected.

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
  - Violence: yes, cartoon or fantasy violence against non-human characters (shapes and blobs). No blood.
  - Fear, sexuality, language, controlled substances, gambling: No.
  - Users can interact or exchange information: No. The app is solo only; chat needs a self-hosted server and is off in the app.
  - Shares location: No. Digital purchases: No.
  - Expected rating: about Everyone 10+ / PEGI 7.
- **Target audience:** 13 and over is the simplest choice. Choosing under 13 adds the Families policy review.
- **News app:** No.
- **Data safety:**
  - Does the app collect or share user data? **No.**
  - Progress is saved on the device only and is never sent off it.
  - The 3D engine (jsDelivr) and fonts (Google Fonts) are downloaded when the app starts. That is ordinary content loading, not data collection.
- **Government app:** No. **Financial features:** None. **Health:** None.

## Upload

1. Play Console > Create app > fill in the table above.
2. Testing > **Closed testing** (or Internal testing for a quick try) > Create track > Create new release.
3. Accept **Play App Signing** (Google keeps the app signing key; your file is only the *upload* key).
4. Upload `shape-release.aab`, signed with `shape-upload-key.jks`.
5. Release name: the version shown in the Play Console (it goes up with every build). Release notes for this update: "New: Shape Peak, a mountain to climb with enemies on every ledge, pickups and treasure islands. A clearer, nicer map that always shows where you are."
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
