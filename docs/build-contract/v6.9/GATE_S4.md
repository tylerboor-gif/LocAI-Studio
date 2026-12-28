# v6.9 session 4: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from `e79015b9` (session 3). Kickoff: [SESSION_4](SESSION_4.md). Plan: [PLAN](PLAN.md). `package.json` stays 6.8.8.14. **Zero Swift changed**: no `.swift` file and not `scripts/tai-native/build.mjs`; no Mac app is rebuilt. No provider was called; $0.

**CI:** green, [52410050544](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52410050544) on `1dafc1a7`, 2 min 7 s, receipt valid (9 passed, 0 failed). It is the second run: the first, [52406104193](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52406104193) on `f1aed486` (11 min 32 s), was red for one test file, the new desktop First Light test. **The fault was the test's, not LocAI's:** it drove the browser with Playwright, which the CI Mac does not have, so its nine browser claims were NOT RUN. It now drives the installed Chrome over its DevTools socket, as the phone's tests do, and presses ⌘K as on a Mac. No app code changed between the two. The second run took the 31 test files that change reaches; every other file passed in the first. So the session used two CI runs, not the one planned. The commit after the green one changes only papers.

## Item by item

| Item | State | Where |
|---|---|---|
| **0.1** Turning Apple cloud off with its switch is recorded apart from a local model being picked | DONE. The capability row, the control and "Keep everything on this Mac" all write it; the switch on, "Use the defaults" and a cloud brain picked at the Mac clear it | `src/utils/tai/cloudPrefs.ts:20`, `:91`; `TaiCapabilitiesView.tsx:47`, `:270`; `capabilities/controls.ts:44`; `brains/deepSeat.ts:161` |
| **0.1** A phone's Private cloud or Cloud Pro is refused while it is off: "Apple cloud is off. Turn it on at your Mac." | DONE. Also when that brain is the Mac's own stored choice, and after a local pick in between | `src/utils/tai/link/mindSide.ts:186` |
| **0.1** A record without the new field is whole; a wrong one is damaged; settings from before the fix read as off by the switch | DONE | `scripts/zero-egress.mjs:15`; `brains/deepSeat.ts:152` |
| **A1** The recordings and their credit | DONE. Rev 8's 82 samples (2.4 MB) and `voice.mp3`, read only when First Light plays; the credit is in `CREDITS.txt`, About LocAI and TIA's Visuals drawer | `public/audio/first-light/`; `src/components/FirstLightSettings.tsx:8` |
| **A2** Rev 8 in LocAI | DONE. Five passes, six worlds, two moons, the collision, the black hole, home; compared with Rev 8 side by side at ten moments, and each piece's level second by second (no difference) | `src/components/firstLight/film.ts`, `shaders.ts`; `src/utils/firstLightScore.ts` |
| **A2** Flutter by default, Organ kept when he chooses it; MIDI, voice and composer mock-ups gone | DONE | `src/utils/firstLight.ts:27`; `src/components/FirstLightOverlay.tsx:12` |
| **A2** It ends on the live stage | DONE. The film measures her orb and her composer and comes to rest on them, then dissolves | `src/components/FirstLightOverlay.tsx:17`; `film.ts` `setLanding` |
| **A2** Entry page, Pause, Skip, Sound, Flutter / Organ | DONE | `src/components/FirstLightOverlay.tsx:95` |
| **A2** Once a day on a fresh open; a reload goes back to where he was; Reduce Motion or Calm motion: not by itself; Replay always | DONE. Replay is in Cmd+K, the Visuals drawer and About LocAI | `src/utils/firstLight.ts:37`; `src/App.tsx` `lastNavigation` |
| **A3** One warm walk, started as he enters | DONE | `src/components/TaiAppHost.tsx` `begin`, `onFirstLightEntered` |
| **A3** Seven lines in turn, live in her Pocket voice, else the recording of it with its own words | DONE | `src/utils/firstLightLines.ts`; `src/components/firstLight/player.ts` `welcome`; `TaiAppHost.tsx` `welcomeVoice` |
| **B1** `film()`, `spark`, `wave`, `clear`, `size` and the black hole in her live phone body | DONE. `tiaBody.ts` is extended, not replaced: with no film she is drawn exactly as before. The hole's pass is made when it is first seen and freed after; the flat drawing goes without it | `src/pocket/tiaBody.ts:136`, `:283` |
| **B2** The approved take, waiting for the Mac's real answer | DONE. It holds at 1.2 s until the line is ready; after 6 s, or at once when the Mac's door says no, the grey ending, in words only. It ends on Now's own planet | `src/pocket/firstLight.ts:78`, `:125`, `:159`; `src/pocket/app.ts` `homeLine` |
| **B2** Once a day, first tap for sound, Skip | DONE. The sound is unlocked inside the tap itself, at the phone's own rate; Skip never unlocks it | `src/pocket/firstLightSound.ts:70`; `src/pocket/main.tsx:62`, `:78` |
| **B3** Replay and the clips of her voice in This iPhone | DONE. MP3, WAV or M4A, at most 2 MB and 12 s, really decoded before it is kept; caption or none; play, delete; the command to copy. They stay on the phone and go when it is unpaired | `src/pocket/welcomeClips.ts:28`, `:44`; `src/pocket/settings.tsx:74` |
| **B4** The sounds by fixed name only, and kept for a day without the Mac | DONE. 47 routes, `audio/mpeg`, ETag. The phone fetches them once the app is open, never during its install, into a store named by their content | `scripts/remote/first-light-files.mjs`; `scripts/remote/pocket-assets.mjs:51`; `src/pocket/sw.ts:31` |
| **C1** The Welcome page is retired; LocAI opens on TIA › Companion | DONE. `WelcomeLauncher.tsx` and its styling (251 rules nothing used any more) are deleted. Gallery and About LocAI are in the top bar as before | `src/App.tsx` `lastNavigation`, `goHome` |
| **C2** The front door: sidebars away, top bar at .45 until hovered or focused, "Show sidebars" / "Focus stage" | DONE. Any other page has its whole chrome; what is put away is out of the tab order too | `src/utils/frontDoor.ts`; `src/components/FocusStagePill.tsx`; `src/styles/102-v69-front-door.css:10` |
| **C3** Cmd+K (Ctrl+K off a Mac) | DONE. 22 places and 2 actions, from the registries the bars are drawn from | `src/components/CommandPalette.tsx` |
| Tests, their registration, the codemap, RESUME's check | DONE; 0 design allowlist entries added | `src/utils/bench/suites.ts`, [TEST_DISPOSITION](../../TEST_DISPOSITION.md) "v6.9 session 4" |

## What was different from the kickoff, and why

- **Two more ways the Apple cloud switch was undone, both older than this session, are closed.** A replay in Check-up seats another brain and then saved his own back, which turned Apple cloud on; now it borrows the lane for its run and puts it back, and what he does with the switch meanwhile stays (`insights/runSeat.ts`). And turning Zero-egress off, when it had been turned on from the phone, turned on Apple cloud and every other default way out; now it puts back only what it turned off itself (`capabilities/controls.ts` `setMaster`).
- **"Everything's warmed up and ready." is said only when it is true:** when the warm walk has finished with every part ready. Otherwise the next line is said.
- **Skip is quiet.** It goes straight to her stage in 0.7 s and she does not speak. Rev 8's Skip jumped to the last chord and let her.
- **LocAI opens on TIA with no key saved as well.** Before, a browser without a key opened Connections. TIA needs none.
- **Nothing else of hers speaks into the film:** the start brief and reminders wait until her welcome is over, or until he pauses. A timer still chimes on time.
- **Her stage rests under the film,** so the graphics are the film's; it draws again 1.6 s before the dissolve.
- **During a voice conversation a replay starts silent,** or her microphone would hear it. He can turn the sound on.
- **On the iPhone it does not play right after pairing, nor when a notice opened TIA on something.** The day stays unused.
- **On the iPhone a skip before the Mac could answer** shows Now's own "I'm finding home", not "No signal": nothing has failed yet.

- **On the iPhone, something that needs his yes ends the film** and Now shows it.

## What an independent review found, all fixed before the CI push

Ten faults, each now with a test or a fix at its cause: the two about the Apple cloud switch above; a timer that stayed silent while the film was paused; the start brief spoken over the film when he entered while a model was loading; music starting in a tab that was out of sight; under `npm run dev`, the warm walk cut short when he entered at once, and a bare black page on Replay; Return doing nothing at the black page; the iPhone's film hiding a waiting approval; and its Skip dead for up to 2.5 s on a replay. It found no path by which a phone's own pick loosens the switch, nothing new that leaves the Mac, and no path to an Apple voice.

## Tests

New: `tests/live-session/v69-s4-apple-cloud-lock.ts`, `tests/mounted-ui/v69-s4-desktop-first-light-and-front-door.tsx`, `tests/mounted-ui/v69-s4-pocket-first-light.tsx`. Changed under house rule 19: each with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md). Deleted: the Welcome page's own checks, with the page.

Run here on Node 24:

- `npx tsc -b`, `check:design` (no new allowlist entry), `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 56 views, 0 problems, First Light's page and the front door among them. `node --test scripts/remote/*.test.mjs` and `scripts/zero-egress.test.mjs`: 173 of 173.
- The new and changed tests, and every test that reads a source file this session changed: pass. Two need Swift and were not run here. Five browser and timing tests failed once while several groups ran side by side, and passed when run with the machine quieter: `v6853-dock-placement`, `v6882-ui-notes`, `v68814-s2-pocket-composer`, `v68814-s2-pocket-worlds`, `v69-s2-pocket-and-distill-ui`.

## Not done and not claimed

- Ty's Mac, his ears and a real iPhone. The live line was proven against a stand-in launcher; how it sits on the last chord is for his ears.
- How smoothly the film runs on his Mac's display. It makes its picture smaller when frames come late, as Rev 8 did.
- The milestone grid; the merge.
