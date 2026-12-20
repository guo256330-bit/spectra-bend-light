# SPECTRA — Bend Light, Wake the Dark

A puzzle game about bending light. Rotate mirrors, tint beams with crystals,
split them and slip them through portals — until every receiver glows in its
own colour.

Built from scratch for **OpenGame Game Jam #1** (Puzzle & casual), 2026-12-14.
100% original: Canvas 2D + vanilla JS, no engine, no libraries, no external
resources at all — all art is drawn in code, all sound is synthesized with
WebAudio. Zero network requests; the first frame renders offline.

## How to play

- **Goal:** light *every* receiver with a beam of its **own colour**.
- **Mirrors** — click one (or select it and press Space) to rotate it 90°.
  Each rotation costs 1 step.
- **Emitters** shoot white light. **Crystals** tint a beam red, green or blue
  as it passes through.
- **Receivers** only light up for their own colour — a white beam will not
  light a red receiver. Beams pass through receivers and keep going.
- **Splitters** divide a beam into two, shooting out sideways (no straight
  beam continues). **Portals** carry a beam across the board, same direction
  and colour.
- **Walls** swallow light. A beam that loops forever is handled — the game
  tracks every beam state so loops can't hang it.
- **Stars:** finish in par steps for 3★, within par + 2 for 2★, otherwise 1★.
  Finishing a level unlocks the next. Progress is saved in localStorage.

### Controls

| Input | Action |
|---|---|
| Mouse click on a mirror | Rotate it |
| Arrow keys / WASD | Move cursor |
| Space / Enter | Rotate the mirror under the cursor |
| U | Undo (refunds the step) |
| R | Restart level |
| Esc | Back to level select |
| M | Mute / unmute |
| N (on the win screen) | Next level |

## Levels — 18, in 3 chapters

Par = fewest mirror rotations needed, proven by the BFS solver in
`test/solver.mjs` (it re-verifies every level on each run).

| # | Level | Chapter | Size | Par |
|---|---|---|---|---|
| 1 | First Light | First Light | 6×4 | 1 |
| 2 | Around the Corner | First Light | 8×5 | 2 |
| 3 | The Long Way | First Light | 9×6 | 3 |
| 4 | Two Ways Home | First Light | 10×6 | 2 |
| 5 | The Wall | First Light | 10×5 | 3 |
| 6 | Crossroads | First Light | 11×6 | 3 |
| 7 | True Colors | True Colors | 10×4 | 1 |
| 8 | Pick a Hue | True Colors | 11×5 | 2 |
| 9 | Double Tint | True Colors | 12×8 | 2 |
| 10 | Crystal Road | True Colors | 12×5 | 2 |
| 11 | The Rainbow | True Colors | 11×11 | 5 |
| 12 | The Gauntlet | True Colors | 12×6 | 4 |
| 13 | Split Decision | Entangled | 11×5 | 1 |
| 14 | Two Tones | Entangled | 13×8 | 3 |
| 15 | Portal Hop | Entangled | 12×7 | 2 |
| 16 | Through the Wall | Entangled | 15×10 | 3 |
| 17 | Threefold | Entangled | 15×12 | 3 |
| 18 | The Prism Gate | Entangled | 16×16 | 3 |

## Project layout

```
opengame-jam-20261214/
  build/                ← upload this folder to OpenGame
    index.html          ← entry point (root, as required)
    style.css
    js/
      levels.js         ← 18 levels + par values (verified by solver)
      sim.js            ← beam simulation + BFS solver (shared with tests)
      game.js           ← rendering, input, screens, progress
      audio.js          ← WebAudio synth SFX
  test/
    solver.mjs          ← verifies all 18 levels solvable + par match
    test-game.mjs       ← Playwright end-to-end test
  screenshots/          ← 1280×720 JPGs, each < 256 KiB
  README.md
  package.json          ← dev only (playwright-core for tests)
```

## Run locally

```bash
# any static server works; e.g. from this folder:
npx serve build
# or:
python3 -m http.server --directory build 8000
# then open http://localhost:8000/
```

No build step, no dependencies at runtime.

## Tests

```bash
node test/solver.mjs      # 18 levels solvable, pars verified
node test/test-game.mjs   # Playwright: zero console/page errors,
                          # zero failed & zero external requests,
                          # mouse-solves L1, keyboard-solves L1,
                          # canvas fills 1920×1080 / 1366×768 / 1024×640,
                          # all 18 levels load, screenshots regenerated
```

Playwright uses the cached headless Chromium
(`~/.cache/ms-playwright/chromium_headless_shell-1259`).

## Submit to OpenGame (do this yourself — the agent does not touch accounts)

1. Register at <https://opengame.io> and claim a handle.
2. `npm i -g @opengamehq/cli`, then run `opengame setup` and sign in.
3. From the `build/` directory, deploy with the CLI — this creates a
   **private preview**. Play it yourself first and check every level.
4. On the deploy page, publish and submit the entry: primary genre
   **Puzzle & casual**, with a description of the game.
5. Entries close **2026-12-18 23:59 PT** (2026-12-19 15:59 Beijing).
   A private preview is not an entry — it must be published.

## Optional: Chroma Awards

Before **2027-01-07**, the game can also be entered at
<https://submit.chromaawards.com> in the **Puzzle & strategy** group
(prize $3,500), noting OpenGame in the Community Awards field.
