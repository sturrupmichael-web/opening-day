# Art: replacing the code-drawn sprites

Every sprite in the game is first drawn in code (`src/gfx/sprites.js`), so the game
always has a complete look. Any of them can be replaced by hand-drawn art, one at a time,
with no code changes.

## How

1. Draw in Aseprite (or LibreSprite). Make one frame per sprite you want to replace, at
   the exact size below, and name each frame after the sprite (for example a frame
   named `ride:splash:7`). Hard pixel edges: no anti-aliasing.
2. **File > Export Sprite Sheet**: output `sprites/sheet.png`, with JSON data in
   `sprites/sheet.json` (Hash or Array both work; "Item filename" can be the frame name).
3. `npm run build`. The sheet is baked into `index.html`, and the frames you drew replace
   the code-drawn ones. Anything you didn't draw keeps the code version.

To see a sheet while working in `dev.html`, run `npm run serve` and open
`dev.html?sprites=1`.

## Sprite names

| Name | Size | What |
|---|---|---|
| `ride:<land>:<rank>` | 36 × 32 | The art window on a ride card. Land: `thrill`, `splash`, `story`, `midnight`. Rank: `2`–`10`, `11` Opener, `12` Star, `13` Icon, `14` Flagship. Draw the sky too (it's part of the window). |
| `mascot:<id>` | 24 × 24 | A mascot portrait, drawn on a 36 × 36 cream tile. Ids are in `data/mascots.js` (e.g. `churroCart`). Transparent background. |
| `icon:<id>` | 16 × 16 | `blueprint`, `plan`, `fireworks`, `pack`, `voucher`, `ticket`. Transparent background. |
| `card:back` | 46 × 64 | The back of a face-down card. |
| `building:booth`, `building:tent`, `building:gate`, `building:kiosk-blueprint`, `building:kiosk-plan`, `building:kiosk-fireworks` | 16 × 16 | Park Map buildings: booths are mascots, tents Boss Events, gates starting parks, kiosks consumables. Add `:dark` for the not-yet-found version (e.g. `building:booth:dark`). |
| `skyline:thrill`, `skyline:splash`, `skyline:story`, `skyline:midnight` | 48 × 40 | Ride silhouettes that rise behind the game, one per week cleared. |
| `balloon:0` to `balloon:5` | 9 × 16 | Mascot balloons over the skyline, one per mascot held. |

The card frame itself (rank, land pip, Guests plate, enhancement edges, stamps) is
composed in code around the ride art, so a ride sprite is all a card needs.

## Style notes (from the design doc)

- About 32 colours, dusk at a theme park. Land colours: Thrill Peak `#E2473F`, Splash
  Cove `#2BB3B1`, Storybook Lane `#F2B33D`, Midnight Row `#8E4BD1`.
- 3–4 tone shading, 1 px ink outlines (`#120E1F`), dithered gradients, never smooth.
