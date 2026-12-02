# Opening Day

A poker-style deckbuilder roguelite where you run a theme park for one season. Every hand
is a lineup of rides that scores **Guests × Thrill**; hit the day's attendance target
before you run out of Showtimes. Between days you hire mascots who bend the rules.

Plain JavaScript with no runtime dependencies, like Plague IT and Access Denied. The
published game will be a single self-contained `index.html`.

## Play it

- **Online:** <https://michaelsturrup.com/opening-day/> (once deployed).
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
| Mute | `M` | |

URL options: `?seed=abc` (same seed, same deck), `?speed=4` (faster scoring),
`?mascots=ticketTaker,fireworksTech` (pick the held mascots, or `?mascots=` for none).

## Status: Milestone 2, one playable day

A single Week 1 Weekday (target 300) with placeholder boxes: draw 8, tap to select, play
or close, and watch every point of Guests and Thrill pop as it's added. Two starter
mascots (Ticket Taker, Twin Spinners) are held so mascot pops show up too.
The screen is a 270 × 480 canvas, integer-scaled on desktop and stretched to fit on
phones. Code: `src/main.js` (input, loop), `src/ui/` (game flow, layout, drawing),
`src/audio.js` (synthesized ticks).

### Milestone 1: the scoring engine

- **Combos** (`src/engine/combos.js`): all 12 park combos, including the 3 secret ones,
  Flagship-low Parade Routes, Animatronic (every land) and Concrete (always scores).
- **Scoring** (`src/engine/score.js`): `score(played, state)` returns the total plus a
  `steps` list, one entry per on-screen pop, with running Guests and Thrill. Covers
  combo levels, enhancements, editions, stamps, re-triggers and boss debuffs.
- **Mascots** (`data/mascots.js`): 12 of the 24 launch mascots, covering every hook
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
3. Full run: 8 weeks, Boss Events, Gift Shop, packs, all 24 mascots, balance simulator
4. The look: pixel art, CRT shader, animated background, juice, synthesized audio
5. Meta: starting parks, Crowd Levels, Park Map, skyline and share image
6. Ship: daily run, leaderboard, games.json card, PWA offline play
