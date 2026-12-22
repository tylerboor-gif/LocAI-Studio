# TIA Home: what it takes to move her mind out of Chrome

Measured on 2026-12-22 against v6.8.8.11's tip `06328105`. Numbers are from running her code. The effort estimate at the end is my judgement.

## Isn't her heartbeat already a background process?

No. It sounds like one, but it's a timer inside the LocAI tab: it ticks every 15 seconds and beats every 15 minutes (`src/utils/tai/standing/heartbeat.ts`). Close the tab and it stops.

| Really in the background today (the launcher) | Only while the tab is open |
|---|---|
| Memory, sleep and dreaming | Her mind: hearing a turn, choosing a brain, using tools |
| The clock for her triggers | Running a trigger once its time comes |
| Transcripts, activity, errands, saved timers | The heartbeat, the start brief, due-soon notices |
| Her Pocket voice being made | Asking for approval |

## What I tried

I packed her mind (`src/utils/tai/host.ts` and everything it uses) into one file and started it on its own, with no browser anywhere.

| | Result |
|---|---|
| Did it pack? | Yes, one 5.4 MB file |
| Did it start? | Yes, in 0.36 seconds, using 136 MB of memory |
| Did it take a typed turn? | Yes, on LocAI's built-in stand-in brain |
| Did the real brains start? | They got as far as calling the launcher and Senses, which don't exist in my workspace |
| Files involved | 512 files, 104,283 lines, and **not one is a screen** |
| Files that touch a browser feature | 78. Of those, 34 only read a saved preference |

Run it again: `spikes/lift.mjs`, then `spikes/wake.mjs`. The full list is `spikes/browser-features.txt`.

One surprise. The whole Hub (400 KB) comes along because of a single on-demand import, to recognise a model's name (`browser/webLookup.ts:410` to `analyst/live.ts:50` to `hub.ts`). Cut that and she's 424 files and 3.9 MB. **The Hub build can do it in passing:** move the model-name list out of `hub.ts`.

## What has to move

| # | Job | Size |
|---|---|---|
| 1 | One saved-settings store both sides read, in place of Chrome's (34 files need only this) | Small, touches many files |
| 2 | Split `TaiAppHost.tsx` (979 lines, 49 effects) into "her" and "the window" | The real work |
| 3 | Provider keys from Chrome into the macOS Keychain, held by a signed Swift helper, never by Node (D49) | Medium, needs care |
| 4 | Analyst's ideas, minutes and Project saves from Chrome's database into the launcher's store | Medium |
| 5 | Full addresses for her calls to the launcher (11 files) | Small |
| 6 | Tools that need LocAI's own page (open a page, start a Hub job) ask an open window, and say so if there isn't one | Medium |
| 7 | One mind at a time: Home takes over, and the tab becomes a window onto her | Medium, the riskiest step |
| 8 | Her existing tests, run against Home. They already start her outside a browser | Small |
| 9 | Keep the Mac awake while she runs on wall power. Nothing does today, and her overnight dreaming needs it too (D50) | Small |

**My estimate: one LocAI build of about five or six sessions**, the size of v6.8.8.11. It's an estimate, not a measurement.

## Order

v6.8.8.11, then the Hub build, then TIA Home, then v6.9 [T].

## What this does to Tauri or Electron

It takes the pressure off. Today the wrapper decides where her mind lives, so choosing wrong is expensive. Once she's her own process, the app is only a window onto LocAI, and swapping one wrapper for another costs days, not a rebuild. **So I'd do TIA Home first and pick the wrapper second.** The choice stays yours.
