# Crownfield — Battle of the Four Lands

A complete, playable lane-based fantasy card battler that runs in the browser:
a 3D table (three.js) in a royal game hall, four terrain lanes, 40 cards cut
from the supplied card sheet, a rules engine, a computer opponent, local
2-player, practice mode, collection, deck builder, profile, settings and
procedural audio.

Crownfield is an original game: its own name, rules, hall and two mascot
players — Professor Hoot (a blue owl) and Baron Bog (a toad in a red top hat)
— who sit at the table, hold their cards and react to the match. When a card
is played it lands on the lane and its creature rises out of it as a living
figure that breathes, leaps to attack and fades back into the card when it
is destroyed.

No build step. Plain HTML, CSS and JavaScript modules.

## Run it

The game must be served over HTTP (browsers block modules and WebGL textures
from `file://`).

```bash
cd crownfield
python3 serve.py          # prints http://localhost:8080 and your network address
```

Any static server works too: `npx serve .` or `python3 -m http.server 8080`.

### Test on an iPhone (Safari)

1. Phone and computer on the same Wi-Fi.
2. Run `python3 serve.py` and open the **"On your network"** address it prints
   (for example `http://192.168.1.20:8080`) in Safari.
3. Optional: Share → **Add to Home Screen** to play full screen like an app.

Needs iOS 15.4+ / any current Chrome, Edge, Firefox or Safari.

## How to play

- Both heroes start at **25 HP**. Bring the enemy hero to 0.
- Decks have **40 cards**; you start with **5** (the second player gets 6).
- Each turn: draw a card, mana refills (grows by 1 per turn, up to 10) and you
  get **2 Action Points**. A card costs its mana **and** 1 Action Point.
- Four lanes: Grass, Corn, Swamp, Sand. One creature per player per lane.
- A creature attacks down its lane: the creature across from it, or the enemy
  hero if the lane is empty. Both creatures deal their Attack to each other.
  Creatures cannot attack the turn they are summoned (unless they have Charge).
- **Land powers** (switchable in Settings): Grass heals the creature on it by 1
  each turn, Corn gives +1 Attack, Swamp reduces spell/ability damage by 1,
  Sand adds +1 damage to hits on the enemy hero.
- A creature summoned on its **home land** gets +1 Health (switchable in Settings).

Controls: tap a card to select, tap it again to inspect, drag it onto a lane or
target to play. Tap a glowing creature, then tap it again (or its target) to
attack. Press and hold any creature to inspect it.

## Project layout

```
index.html
css/style.css        base, menus, collection, deck builder, dialogs
css/game.css         battle HUD, hand, overlays
js/main.js           boot + wiring
js/card-system.js    the 40 cards (printed stats/text) + their effects
js/game-engine.js    turns, mana, action points, playing cards, events
js/combat-system.js  attacks, damage, shields, burrow, freeze, deaths
js/ai-system.js      computer opponent (simulates every legal move)
js/deck-system.js    deck rules, ready-made decks, saving
js/battle.js         battle screen controller (input, animation playback)
js/board-view.js     living creature figures, effects, particles, picking (3D)
js/characters.js     the two seated players (owl and toad mascots)
js/scene.js          hall, table, chairs, lanes, lights, camera (3D)
js/ui-system.js      menus, collection, deck builder, profile, settings
js/audio-system.js   generated music, ambience and sound effects
js/storage.js        settings / profile persistence (localStorage)
js/anim.js           tweens
js/vendor/           three.js r170 (MIT)
assets/cards/        40 cards (full size, /thumb, /art crops, /fig cut-out figures)
assets/ui/           icons, card back, END TURN button cut from the table sheet
assets/textures/     the four lane paintings, perspective-corrected
tools/               the scripts that produced assets/ from the two source sheets
```

The engine has no DOM or three.js dependency, so it can be reused as the
reference rule set for a port (for example to Roblox/Luau): `card-system.js`
is the data, `game-engine.js` + `combat-system.js` are the rules.

## Changing a card

Every card is one entry in `js/card-system.js` (`cost`, `atk`, `hp`, `rarity`,
`text`, `rules`). Effects live in the `EFFECTS` table in the same file.

## Rebuilding the assets

```bash
pip install pillow numpy scipy opencv-python-headless onnx onnxruntime
# weights (BSD-3): https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth
cd tools && python3 upscale.py cards.png table.png          # 4x upscale -> *_x4.png
python3 extract_assets.py cards_x4.png table_x4.png ../assets
# creature cut-outs (models, Apache-2.0: github.com/danielgatis/rembg releases, isnet-anime.onnx + isnet-general-use.onnx)
python3 make_figures.py ../assets isnet-anime.onnx isnet-general-use.onnx
```

## Credits

three.js (MIT) · Cinzel and Fredoka fonts (SIL OFL 1.1) · Real-ESRGAN used
offline to upscale the source sheets. Card and table artwork supplied by the
project owner.
