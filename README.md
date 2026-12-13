# First Light Ledger — a day's fishing at Heronmere

[![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/davidfrancis-bit/makefun-fishing-game-entry/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/davidfrancis-bit/makefun-fishing-game-entry/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

Entry for the make.fun bounty [Best Fishing Game](https://make.fun/bounty/best-fishing-game-20261213-1200).

![An Ember Koi on the line at dawn, tension in the green, seven fish counted](screenshots/1-cover.jpg)

Cast at dawn, sell by dusk, and write every fish in the book. *First Light
Ledger* is a complete, original fishing game in a single canvas: a side-view
lake where you see the whole water column — the lure sinking, the shoal
drifting past, the fish that noses over to inspect your offering, and the
fight when it takes. Everything is drawn with canvas paths and gradients;
there are no image or audio assets and the game makes no network requests.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder statically).
Keyboard and mouse both work.

- **Aim & cast** — mouse (or ← →) sets the angle; hold **SPACE** or the mouse
  to charge cast power, release to cast. The dotted arc previews the landing.
- **Work the lure** — while waiting, **↑ ↓** (or W/S) raise and sink the lure
  through the depth bands where different species cruise. Fish drift over to
  inspect it; nibbles tease, then the **BITE** flashes.
- **Strike** — press **SPACE** the instant the bite lands. Too early spooks
  the fish; too slow and it feels the hook and leaves.
- **The fight** — hold to reel, ease off to bleed tension. The meter's green
  zone tires the fish; the red frays your line until it snaps. Fish surge in
  telegraphed bursts — let them run, then wind them back.
- **The ledger** — **L** opens the journal: species collection, the day's
  itemised ledger and what the day was worth. **B** opens the dockside shop:
  sell the creel, climb the rod / line / lure ladders, buy bait and coffee.
- **The day** — dawn to dusk at three marks (**1** Reed Shallows, **2** Old
  Pier Deep, **3** Heron Cove), with moving weather, four daily goals, a
  catch counter that never leaves the screen, and a graded day-end summary.
  Tackle, coins and the journal carry into tomorrow. **R** reels in,
  **P** pauses, **M** mutes, **H** shows help.

## Features

- Eight invented species (Sunperch to the Old Heron Pike) with depth bands,
  spot abundance, rarity, fight strength and market prices; trophy specimens
  and quality grades on every catch card.
- A real tension fight: distance, line integrity, fish stamina, surge
  warnings, breach splashes — all simulated in a pure, unit-tested module.
- Economy with teeth: sell or release (goodwill), three upgrade ladders that
  change casting, snapping and attraction, consumable bait, an extra hour
  of daylight for the price of a coffee.
- Dawn-to-dusk light that walks across the lake, weather that changes the
  bite rate, god rays, mist, rain rings, bubbles, ripples and floating words.
- Synthesized WebAudio effects (cast, plip, bite, reel clicks, snap, coins)
  with a mute toggle; seeded RNG throughout, so `?seed=N` replays a day.
- Deterministic screenshot scenes: `?shot=cover|bite|log|shop&seed=7`.

## Layout

```
game/index.html        page shell (1280×720 canvas)
game/src/main.js       state machine, input, cast/bite/fight flow, shot scenes
game/src/scene.js      canvas painting: sky, water, dock, angler, fish
game/src/ui.js         HUD, title, catch card, journal, shop, day summary
game/src/fish.js       species table, bite weights, specimen rolls (pure)
game/src/economy.js    prices, shop ladders, goals, day worth (pure)
game/src/fight.js      tension / stamina / surge simulation (pure)
game/src/rng.js        seeded mulberry32 RNG (pure)
game/src/audio.js      synthesized WebAudio effects
tests/logic.test.mjs   node --test 'tests/*.test.mjs'
tools/screenshot.mjs   regenerate screenshots/ from shots.json (headless Chromium)
main.ts                copies game/ + screenshots/ to the output, writes dossier.json
vendor/makefun-game.ts vendored make.fun dossier library (from the kit, unchanged)
```

## License

MIT — see [LICENSE](LICENSE).
