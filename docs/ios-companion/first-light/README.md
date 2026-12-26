# TIA's phone First Light

A design reference, not app code. Nothing in LocAI loads this folder. Ty approved the combined intro on 2026-12-26 ("Perfect"). The slow Mac and unreachable Mac versions were added after that and are waiting for Ty's review.

It replaces the intro in `../prototype/film.js`, which is still there, unchanged, to compare.

## Play it

From `docs/ios-companion`, run `python3 -m http.server 8000`, then open `http://localhost:8000/first-light/`. It has to be served, because the browser won't load the sounds from a file opened directly. The "Your Mac" buttons switch between the three versions.

## Files

| File | What it is |
|---|---|
| `takes.js` | **The intro. Start here.** `TAKES.both` is the approved one: timings, piano score and every frame. `HOLD` and `GIVE_UP` are the slow Mac wait, `setAlone` and `lose` the unreachable ending |
| `tia.js` | Her phone body from `../prototype/tia.js`, plus the black hole and a `film()` hook that lets the intro drive her |
| `sound.js` | Plays the piano, the low thumps and air, and her voice |
| `audio/` | Piano samples and `voice.mp3`, her Azelma line from First Light Rev 8 |
| `index.html`, `takes.css` | The page. Everything else comes from `../prototype/` |

`takes.js` also holds the three takes the approved one came from: `grow`, `wake` and `hole`.

## What happens

| Seconds | On screen |
|---|---|
| 0 | The black hole, stars circling it |
| 1.25 to 3.35 | The stars fall in and become her 240 points |
| 3.35 | Listening |
| 4.10 | Looking |
| 4.85 | Thinking |
| 5.65 | Document work: her points spell DRAFT |
| 6.95 | Answering your phone: signal bars light above her ring |
| 7.95 | Dreaming |
| 8.95 | Checking |
| 9.80 | The last chord, on Speaking |
| 10.55 to 11.80 | She moves down to her spot on the home screen, then says "Welcome back, boss. What are we working on today?" |

A tap skips ahead. She is one continuous drawing from the first frame to the live screen, so there is no cut at the end.

**Slow Mac.** The film waits at 1.2 seconds. The black hole keeps turning over quiet piano, with "Looking for home", then "Still looking for home". When the Mac answers, the film carries on from there.

**Mac can't be reached.** After 6 seconds of waiting, or a tap, the black hole fades. She forms in grey, skips the states and settles. The screen reads "No signal, boss. I'm slower on my own, but I've got your day."

## For whoever builds it

- The phone app landed on `main` in v6.8.8.14, in `src/pocket/`, with no First Light. Its version of her body is `src/pocket/tiaBody.ts`; compare that with this folder's `tia.js` to see what the intro needs added. This branch is older than that app, so read `src/pocket/` on `main`.
- The Mac's answer is faked with timers (`ANSWERS`). In the app it should be the link's real first reply.
- The "No signal" line is text only. No Azelma recording of it exists.
- Document work follows `src/components/tai/docWork.ts`; the signal bars follow `src/components/tai/TaiRemoteGlyph.tsx`.
- Checked in Chromium with stills, taps and sound levels. Not yet heard by ear, or tried in Safari or on a real iPhone.
- With Reduce Motion on, it goes almost straight to the ending.
- Piano: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0. Keep the credit wherever the samples ship.
