# Shape on Google Play: listing and upload guide

Everything the Play Console asks for, in the order it asks.

| | |
|---|---|
| App name | Shape |
| Package name | `io.github.thefear1019.shape` (set once and never changes) |
| Default language | English (United States) |
| App or game | Game |
| Free or paid | Free |
| Category | Adventure (Action also fits) |
| Privacy policy | https://thefear1019.github.io/shape/privacy.html |
| Website | https://thefear1019.github.io/shape/ |

## Store listing text

**Short description** (80 characters max):

> Explore floating voxel islands, help villagers and grow your skill tree.

**Full description:**

> Shape is a colourful 3D adventure across floating voxel islands. Design your own character, step into Shape Isles and explore an open world full of puzzles, villagers and secrets.
>
> PLAY AS YOUR SHAPE
> Pick the Cube, Ball, Prism, Star, Hex or Gem, and paint it with one, two or three colours. Each character has its own nature, such as sturdy, nimble, sharp or lucky, plus a signature skill: shockwaves, slides, spike bursts, star spins, shields and blinks.
>
> GROW YOUR SKILL TREE
> Level up your skill and unlock perks across two branches for every character. Earn points by levelling up, finding shrine keys and reading skill tomes.
>
> EXPLORE SHAPE ISLANDS
> Cross bridges and hop between islands. Get through hedge mazes, crate works, spike gardens, whispering woods and a sky citadel, then climb to the crown at the summit. Find a key at each shrine to open the locked gates of its colour. Climb cliffs, cross rivers on bridges you build from logs and stones, smash boulders, find secret passages, and team up with friendly shapes who help you along.
>
> HELP THE VILLAGERS
> Chat with the villagers, deliver their parcels, rescue a friend stuck in the woods and walk a stranded traveller home.
>
> FIGHT AND GEAR UP
> Battle blobs, spikers, brutes and the mighty Titan with a wheel of weapons. Buy hats, armour, gloves, boots and belts at the village shop and see them on your character. Drink potions, throw bombs and chase every gem.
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
5. Release name: `1.0.1`. Release notes: "First release of Shape."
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
