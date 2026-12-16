# Opening Day

A poker-style deckbuilder roguelite where you run a theme park for one season. Every hand
is a lineup of rides that scores **Guests × Thrill**; hit the day's attendance target
before you run out of Showtimes. Between days you hire mascots who bend the rules.

Plain JavaScript with no runtime dependencies, like Plague IT and Access Denied. The
published game will be a single self-contained `index.html`.

## Play it

- **Online:** <https://michaelsturrup.com/opening-day/>
- **Locally:**

  ```sh
  npm install
  npm run serve        # then open http://localhost:8000/dev.html
  ```

  `dev.html` loads the source modules directly, so a refresh shows any edit. Or run
  `npm run build` and open `index.html` (double-clicking it works too).

| | Mouse / keyboard | Touch |
|---|---|---|
| Pick a ride (up to 5) | click, or `1`–`8` | tap |
| Play a Showtime | Play, or `Enter` | Play |
| Close (discard and redraw) | Close, or `Backspace` | Close |
| Skip the scoring animation | click, or `Enter` | tap |
| Details (mascot, consumable, shop item) | click it | tap it |
| Reorder mascots | drag | drag |
| Close the details panel | `Esc`, or click elsewhere | tap elsewhere |
| Settings (screen effect, motion, volumes), Park Map, New run | the gear, top right | the gear |
| Mute | `M` | |

URL options: `?seed=abc` (same seed, same run), `?speed=4` (faster scoring),
`?mascots=ticketTaker,fireworksTech` (start with these mascots, for playtesting),
`?nogl` (force the plain 2D display, for testing the fallback).

## Status: Milestone 5, meta

Meta unlocks variety, never power. Progress is saved in the browser.

- **Starting parks** (`data/parks.js`), chosen when you start a new run once you've
  unlocked one:

  | Park | Twist | Unlock |
  |---|---|---|
  | Classic Park | The standard 52 rides | From the start |
  | Waterpark | Half the deck is Splash Cove; start with a Rain Poncho | Win a run |
  | Haunt Park | Midnight Row only, all with Night Lights; −1 Showtime | Win with Night Owl |
  | Boardwalk Pier | +10 starting Tickets; Gift Shop prices +1 | Reach week 6 |
  | Kiddie Land | No headliners; +1 mascot slot | Win on Crowd Level 2 |
  | Megaresort | 2 extra copies of every Flagship; targets ×1.25 | Win on Crowd Level 4 |

- **Crowd Levels 1–8** (`data/crowd.js`), each keeping the rules below it: targets grow
  5% faster a week (2), any Boss Event from week 1 (3), mascot upkeep of 1 Ticket each at
  payout (4), −1 Closure (5), Rented mascots that cost 1 and leave after 5 days (6),
  targets grow another 5% faster (7), −1 Showtime on Boss Events (8). Win on a level to
  unlock the next.
- **Park Map**: the collection, from Settings. Every mascot, Blueprint, Plan, Fireworks,
  Boss Event and starting park you come across lights up a building (80 in all). Tap one
  for what it is.
- **The skyline** grows along the bottom of the screen: a ride for each week cleared, a
  balloon for each mascot held, and fireworks for each hand over 10× its target. It's
  cosmetic only. The end screen shows your park, and **Share** saves it as a 540 × 540
  image (or opens the share sheet on phones).
- **Autosave**: the run in progress is saved after every action (as its seed and move
  log) and picked up again when you come back. A `?seed=` or `?mascots=` URL starts
  fresh and doesn't autosave.

## Milestone 4, the look

- **Pixel font** (`src/gfx/font.js`): 5 × 7 capitals, mixed case with descenders, a 1 px
  ink outline on every glyph, and a two-tone bevel when scaled.
- **Code-drawn pixel art** (`src/gfx/sprites.js`): all 52 ride cards (a coaster, log
  flume, carousel or haunted house that grows with the rank, with special Flagships), card
  frames and backs, 24 mascot portraits and the shop icons.
- **Your own art replaces it** sprite by sprite: see [docs/ART.md](docs/ART.md).
- **CRT display pass** (`src/gfx/crt.js`): one WebGL2 shader draws the animated
  background (carousel-light spirals and drifting bulbs that go from dusk to night over
  the season, pulse with the music, and turn red and fast on the last Showtime), then a
  worn-TV look: curved glass, colour fringing, bloom, scanlines, grain, flicker and a
  vignette. Off / Low / Full in Settings (Low by default on phones). Pixels stay sharp at any
  scale, and Low leaves out the colour fringing and bloom so small text stays crisp. Taps go through the
  same curve, so they land where they look. Without WebGL2 the game draws in plain 2D.
- **Settings** (`src/settings.js`): screen effect, reduced motion, music and sound volume,
  remembered in the browser. Reduced motion (also picked up from the system setting)
  stops the bob, shakes, card flight and the background's drift.
- **Juice**: queue cards bob and squash when picked, played cards fly up in an arc, the
  counters jolt on every change and catch fire once a Showtime alone would hit the
  target, and ×Thrill and On Fire shake the screen (capped at 4 px).
- **Sound** (`src/audio.js`, all synthesized): a band-organ waltz with tape wobble whose
  mood follows the day (calm in menus, brighter on Weekends, minor on Boss Events, fast
  on the last Showtime), and a park sound per land when its ride scores: a coaster
  whoosh, a splash, a music-box chime, a spooky glide.

## Milestone 3, the full run

A whole season with placeholder graphics (the look is Milestone 4):

- **8 weeks × 3 days** (Weekday, Weekend, Boss Event). The week preview shows all three
  targets and the boss's rule; skip a Weekday or Weekend for its **Promo Tag** (free
  pack, free mascot, double pay).
- **15 Boss Events**: 12 regular ones unlocked by week, plus 3 finals for week 8
  (`data/bosses.js`).
- **Tickets**: pay per day, +1 per unused Showtime, interest of 1 per 5 held (max 5).
- **Gift Shop** after every won day: 2 shelf slots, 2 Souvenir Packs, a weekly Park
  Upgrade, rerolls (5, then +1 each) and selling mascots for half (`data/shop.js`).
- **All 24 mascots** (`data/mascots.js`), drag to reorder.
- **Consumables** (hold 2): 15 Blueprints, 12 Attraction Plans, 8 Fireworks
  (`data/consumables.js`). Blueprints act on cards you select in your queue.
- **Run engine** (`src/engine/run.js`): pure functions, every move logged, so
  `replayRun(seed, log)` rebuilds a run exactly (for the daily run's score checks).

### Balance simulator

```sh
npm run sim -- 1000          # 1,000 bot runs: win rate by week, where runs end, mascot picks
npm run sim -- 500 sim haunt 3   # 500 runs of Haunt Park on Crowd Level 3
```

Or open `/sim.html` with `npm run serve`. The bot (`src/sim/bot.js`) plays the best
hand it can find, closes for flush and pair draws, and buys mascots and Plans. It's a
simple player, so treat its numbers as a baseline to compare changes against, not as
the real win rate.

### Milestone 2: one playable day

The day screen: draw 8, tap to select, play or close, and watch every point of Guests and
Thrill pop as it's added. The screen is a 270 × 480 canvas, integer-scaled on desktop and
stretched to fit on phones. Code: `src/main.js` (input, loop), `src/ui/` (game flow,
layout, drawing), `src/audio.js` (synthesized ticks).

### Milestone 1: the scoring engine

- **Combos** (`src/engine/combos.js`): all 12 park combos, including the 3 secret ones,
  Flagship-low Parade Routes, Animatronic (every land) and Concrete (always scores).
- **Scoring** (`src/engine/score.js`): `score(played, state)` returns the total plus a
  `steps` list, one entry per on-screen pop, with running Guests and Thrill. Covers
  combo levels, enhancements, editions, stamps, re-triggers and boss debuffs.
- **Mascots** (`data/mascots.js`): hooks for every kind of effect
  (`onCardScored`, `onHandScored`, `retriggers`, `onDayEnd`, and Park Planner's copy).
- **Seeded RNG** (`src/engine/rng.js`): mulberry32, split into deck / shop / packs /
  bosses streams. Same seed + same moves = same run.
- **A day** (`src/engine/day.js`): draw, play, close, win or lose, end-of-day effects,
  and `replayDay(options, log)` for the daily run's server-side checks later.

Content lives in `data/` (rides, combos, mascots, the target curve) so it can be tuned
without touching the engine.

## Run the tests

```sh
npm install
npm test               # everything (Node tests, then the browser tests in Chromium)
npm test -- node       # only the Node tests
npm test -- mascot     # only tests whose file or name contains "mascot"
npm run lint
```

## Scoring order

1. Find the combo and load its base Guests and Thrill (plus levels).
2. Score played cards left to right: rank Guests, enhancement, edition, stamp, then
   mascots that trigger "when a card scores". Re-triggers repeat the whole card.
3. Held-in-queue effects (hook point; nothing uses it yet).
4. Mascots: every +Guests, then every +Thrill, then every ×Thrill, each pass left to right.
5. Score = floor(Guests × Thrill).

## Roadmap

1. ~~Scoring engine~~
2. ~~One playable day with placeholder boxes and score pops~~
3. ~~Full run: 8 weeks, Boss Events, Gift Shop, packs, all 24 mascots, balance simulator~~
4. ~~The look: pixel art, CRT shader, animated background, juice, synthesized audio~~
5. ~~Meta: starting parks, Crowd Levels, Park Map, skyline and share image~~
6. Ship: daily run, leaderboard, games.json card, PWA offline play
