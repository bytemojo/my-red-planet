# Holiday Mode: the plan, split into chunks for any AI

Owner request (Lenny, 2026-12-01): a **December-only** Christmas add-on for MY RED PLANET called **Happy Holiday Mode**. It is **OFF by default**. It is switched on and off by (a) a blinking snow button in the top bar, left of the round mute/pause button, and (b) a "HAPPY HOLIDAY MODE" button in the pause menu. In Holiday Mode everything plays the same, but:
- snow falls on Mars, the ground outside is snow and ice instead of red sand, snow clumps and footprints appear when you walk, there are snow men;
- a Christmas tree with colourful presents under it, Christmas decorations and Christmas lights on the base;
- all the crew AND the player wear matching Christmas clothes (also in the EVA suit outside);
- the menu screen has snow floating in front of and behind the menu buttons, with wind, and snow piling in the screen corners that drops when it stacks up;
- **do not expand the base**; use space that already exists; keep additions few, small and decorative;
- turning it off removes all decorations and snow at once and gameplay continues.

## Rules for every chunk (read first)
1. Read `AGENTS.md`, then `HANDOFF.md` (top entry = Holiday Mode Part 1). The hard rules still apply: look and feel locked, no fake features, original art only, offline-first, kid-safe.
2. Holiday Mode is **purely visual**. Never change `src/core/` game state, saves, the simulation or collision/pathfinding. Decorations must not block paths (run `tests/pathfinding.test.ts`).
3. Use the existing switch only: `holidayOn()`, `holidayAvailable()`, `onHolidayChange(cb)` from `src/ui/holiday.ts`, and `world.holiday.on` (set in `src/game/holiday-world.ts`). Outside December nothing may appear. Build visuals lazily on first switch-on and hide (`setVisible(false)`) when off, like `holiday-world.ts` does.
4. Respect reduced motion (`document.documentElement.dataset.reduce === '1'`): no blinking or movement then.
5. Pure maths/data go in separate files with tests in `tests/`. Do ONE chunk, run `npm run check`, look at screenshots with `node scripts/holiday-checks.mjs <folder>` (needs `npm i --no-save playwright-core` and `npm run dev -- --port 5179`; the dev build shows Holiday Mode in any month when the address ends with `?holiday`), update `HANDOFF.md` honestly (done / broken / untested / next), then STOP and hand over a zip of changed files.
6. Do not start the next chunk in the same session if credits are short. Each chunk below is sized to fit one session.

## Status
| Chunk | What | State |
|---|---|---|
| 1 | Switch, top-bar button, pause button, menu snow with corner piles, Mars snow, ice ground, footprints | DONE (this zip) |
| 1b | Visual pass and fixes of chunk 1 | TODO |
| 2a | Tree + presents, snowmen, wreath (placement without expanding the base) | PARTLY: tree + presents DONE; snowmen and wreaths TODO |
| 2b | Christmas lights and decorations on the base | TODO |
| 3a | Matching Christmas clothes for the player and crew (indoors) | DONE (also on the EVA helmet) |
| 3b | Festive EVA suit, final polish and tests | TODO |

---
## Chunk 1b prompt: visual pass and fixes
> You are continuing the Holiday Mode add-on in this repo. Read AGENTS.md, HANDOFF.md and HOLIDAY_NEXT_STEPS.md (rules section). Chunk 1 is in. It type-checks and its unit tests pass, but the Mars part was never looked at. Do ONLY this:
> 1. Start `npm run dev -- --port 5179`, run `node scripts/holiday-checks.mjs docs/playtest/holiday` and open every screenshot (desktop 1280x800 and mobile 390x844): menu snow (front and back of the buttons, corner heaps growing and breaking away: compare `*-menu-snow.png` with `*-menu-snow-later.png`), the in-game top bar (the meters button, snow button and pause button must not overlap at 390 px), Mars snow, footprints, the pause menu button, and the red Mars coming back when switched off.
> 2. Fix what looks wrong: overlaps, snow too dense or too faint, ground tiles with visible seams, snow over the airlock/solar pad markings, flakes falling inside the base, corner heaps covering buttons on mobile, footprints at the wrong place, frame rate (keep it smooth on a phone: lower flake counts in `holiday-world.ts` `wantFlakes` and `snow.ts` if needed).
> 3. Optional if cheap: a very light cold-blue tint on the outdoor daylight while Holiday Mode is on (see `src/game/daynight.ts`/`skytint.ts`), off with the switch.
> 4. `npm run check`, update HANDOFF.md, stop. Give me a zip of only the changed files plus a patch.

## Chunk 2a prompt: tree, presents, snowmen, wreath
> Read AGENTS.md, HANDOFF.md, HOLIDAY_NEXT_STEPS.md (rules). Chunk 1 and 1b are in. Add the first decorations, only visible when Holiday Mode is on (December). Do NOT expand the base and do NOT add blocked tiles that change walking routes.
> 1. First find free floor: read `src/game/layout.ts` (`ROOM_RECTS`, `WING_BLOCKS`, `buildLayout`, `inside`, `blocked`), `src/game/recroom.ts`, `src/game/wing.ts`, `src/game/storage.ts` and look at screenshots of each room. Pick ONE free corner or wall spot indoors for a **Christmas tree** (about 1x2 tiles, pixel art in the game's style, drawn with Phaser graphics like the other props in `world.ts`) with **different coloured wrapped presents under it** (4 to 6 boxes, different colours and ribbons, small). Prefer a corner that is already unused (for example a rec-room or corridor corner). It must not block any route (`tests/pathfinding.test.ts` must pass) and must not cover an interaction zone or marker.
> 2. Outside, near the airlock but off the walking lanes and the truck path, add **one or two snowmen** (with a carrot nose, coal eyes, scarf, hat, stick arms), and maybe one small snow-covered mini tree. They are scenery only (no collision, or collision only on tiles that are already blocked).
> 3. A small **wreath** on the airlock door and on the comms or control room wall (just a ring and a red bow).
> 4. Put the drawing in a new file `src/game/holiday-decor.ts` with a `buildHolidayDecor(scene, world, ctx)` that you call at the end of `buildWorld` (next to `buildHolidayWorld`). Create the Graphics lazily on first switch-on, set depth like the other props, subscribe with `onHolidayChange`, and hide everything when off. Put positions in a small pure data array that a test checks: every item sits on a free (non-blocked, not-in-a-zone) tile, nothing is outside the map, nothing is inside a wall.
> 5. `npm run check`, screenshots, HANDOFF.md, stop. Zip of changed files.

## Chunk 2b prompt: lights and decorations on the base
> Read AGENTS.md, HANDOFF.md, HOLIDAY_NEXT_STEPS.md (rules). Chunks 1, 1b, 2a are in. Add festive lighting and a few more decorations on the existing base, Holiday Mode only, with NO base expansion and no new collision:
> 1. **Christmas lights**: strings of small coloured bulbs (red, green, gold, blue, white) draped along the top of existing wall rows in the corridors and a couple of rooms, and around the airlock frame outside. Twinkle slowly (alternating bulbs) unless reduced motion. At night outdoors the lights should glow: reuse the glow texture and the lamp logic in `src/game/daynight.ts`/`daylight.ts` (look at `OUTDOOR_LIGHTS` and `lightAlpha`) so they brighten as it gets dark. Indoors a soft glow is enough.
> 2. A few cheap extras on walls and tables only: garland with red bows over a door, paper snowflakes on the window glass, stockings on a shelf, a star on the tree from chunk 2a. Keep the total small; do not clutter rooms or hide any interactive object or label.
> 3. Add them to `src/game/holiday-decor.ts` (same lazy build, same hide-when-off rule). Add a test that no light or decoration sits on a tile that is an interaction zone/marker or blocks a path.
> 4. `npm run check`, screenshots at day and night (`go(x, y, hour)` in `scripts/playtest-shots.mjs` shows how to set the hour), HANDOFF.md, stop. Zip of changed files.

## Chunk 3a prompt: matching Christmas clothes (indoors)
> Read AGENTS.md, HANDOFF.md, HOLIDAY_NEXT_STEPS.md (rules). Chunks 1 to 2b are in. Make the player and all crew wear matching Christmas clothes while Holiday Mode is on. Characters are pixel art generated at runtime: look at `src/game/pixelart.ts` (`CharSpec`: skin, hair, hairStyle, top, bottom, shoes, accent, `render`, `character`, `actionFrame`, `carryFrame`), `src/game/sprites.ts` (`CREW_LOOKS`, `PLAYER_LOOK`, `lookToSpec`, `charFrames`, `actFrames`, `buildPlayerSheet`, `createPixelSprites`), `src/game/quarters.ts` and `crewwalk.ts` (how crew sprites use the textures) and `src/ui/creator.ts` (`currentLook`).
> 1. Add a pure function (new file `src/game/holiday-outfit.ts`) `holidayOutfit(spec: CharSpec): CharSpec` that keeps skin, hair and hair style but sets a red top, white accent trim, dark green bottom and a Santa hat (add an optional `hat?: 'santa'` to `CharSpec` and draw it in `character()`/`actionFrame()`/`carryFrame()` so it appears in every direction and pose, 16x26 grid, hat sits above the hair). Everyone matches: same colours for the player and every crew member.
> 2. Generate a SECOND set of textures for the holiday outfits (different texture keys, built lazily the first time Holiday Mode is switched on) for the player and each crew member, and swap the sprites' textures when the switch changes (`onHolidayChange`). Do not rename or remove the normal textures; with Holiday Mode off everything must look exactly as before. Walk, action, carry and sleep frames must all work (check each pose, and the sleep pod / bunk poses).
> 3. Tests: the outfit function keeps skin/hair, is deterministic, and every pose frame renders (no thrown errors, correct size). Portrait images in `public/crew/` stay unchanged.
> 4. `npm run check`, screenshots of the player and each crew member walking, working and sleeping, HANDOFF.md, stop. Zip of changed files.

## Chunk 3b prompt: festive EVA suit and final polish
> Read AGENTS.md, HANDOFF.md, HOLIDAY_NEXT_STEPS.md (rules). Chunks 1 to 3a are in. Finish the feature:
> 1. EVA (outside) suit: when `spec.eva` is true (see `pixelart.ts`) and Holiday Mode is on, add red and white trim and keep the Santa hat on or above the helmet so it still reads as a hat. Same lazy-texture and swap rules as chunk 3a. The suit-up animation (frames 0-2 flight suit, 3-4 EVA suit) must show the matching festive versions.
> 2. Final checks of the whole feature: December only (use the June check at the end of `scripts/holiday-checks.mjs`), off by default, remembered across reloads, switching off removes snow, ground, decorations, lights and outfits instantly and the game keeps running, saves and rewind unaffected (load an old save with Holiday Mode on and off), reduced motion, phone layout, offline (`public/sw.js` precache untouched unless new files were added: then bump the cache version and keep `tests/sw.test.ts` passing).
> 3. Update README.md with one short "Holiday Mode (December)" paragraph and HANDOFF.md. `npm run check`. Zip of changed files.
