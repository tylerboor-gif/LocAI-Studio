# v6.9 session 1: gate report

**NOT RELEASED.** Built on Linux on `claude/loving-wright-aojtfz`, from merged `main` at `992bd7eb`. Kickoff: [SESSION_1](SESSION_1.md). Plan: [PLAN](PLAN.md), the full one as Ty sent it during the session; it changed nothing in this session. `package.json` stays 6.8.8.14. No provider was called; $0. Nothing here has run on Ty's Mac or on an iPhone.

**CI: green on the second try**, [52028801433](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52028801433) on `3d9e635b`, 4 min 19 s, receipt valid (9 passed, 0 failed); 159 of 159 test files, none on a second try. It ran what had failed and what had changed since the first run, [52027003970](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/52027003970) on `0ad98942`, 13 min 54 s, which was red: 13 steps passed and 1 failed, 2 of its 563 test files. **The Swift was compiled in that first run**: its production build built LocAI Voice and LocAI Senses from the changed sources (65 s; 2 s when no Swift changed), so the step after it and the second run report them as up to date; all five native simulations passed. Both test files are mended (below). For the milestone grid: `src/utils/bench/suites.ts` changed (E1), and 4 test files are left to it.

## Item by item

| Item | State | Where |
|---|---|---|
| **0** Archive branch from merged `main`, before any trim | DONE: `archive/build-contracts-to-v6.8.8.14` at `992bd7eb` | `2df66d19` |
| **0** .14's superseded files and .13's folder trimmed; links rewritten; the plan and the kickoff kept | DONE | `docs/build-contract/v6.9/` |
| **A1** The recognition window 1,500 → 3,500 ms, the same in both Swift files | DONE | `scripts/tai-native/Voice/VoiceModule.swift:66`, `scripts/tai-speech/TaiSpeechHelper.swift:68` |
| **A1** Every caller looked at | DONE; two of them keep 1.5 s (below) | `scripts/tai-native/Voice/BargeIn.swift:352`, `:645`, `:712`; `VoiceModule.swift:727` |
| **A1** 2,731 ms interrupts, more than 3,500 ms expires | DONE: compiled and run here and by CI | `tests/live-session/v69-s1-late-words.ts`, `tests/support/voice-bargein/scenarios.swift` (L1 to L3) |
| **A2** Chrome with several windows | DONE; the AppleScript itself needs a Mac with Chrome | `scripts/tai-native/Senses/DesktopBridgeModule.swift:195`, `:234`; the rule `DesktopBridgeRules.swift:81`, twin `desktop-bridge.mjs:103` |
| **A2** Reason codes on `route.desktopRead` | DONE: `next-window`, `other-tab`, `minimized-window`, beside the ones there were | `src/utils/tai/senses/desktopBridge.ts:89` |
| **A2** Left-over "Abilities › This Mac" | NOTHING TO CHANGE: both files said "Permissions & Sources" already (since .13); a test holds it | `DesktopBridgeModule.swift:80`, `fixture-senses.mjs:1182` |
| **B1** One helper, five parts | DONE | `src/utils/tai/standing/todayTruth.ts:44`, `today.ts:73` |
| **B1** Today on the Mac: Hub & Decisions first, Open in Hub, Archive or Dismiss; a number whose parts add up | DONE | `src/components/TaiToday.tsx:295`, `src/utils/tai/controls/hostApp.ts:42`, `src/utils/hubNeeds.ts:43` |
| **B1** The subtitle follows TIA Home's switch | DONE | `todayTruth.ts:66`, `TaiToday.tsx:181` |
| **B1** The iPhone: Now counts decisions only; Today has the Mac's parts by name | DONE | `src/pocket/screens.tsx:12`, `:108`; `src/utils/tai/link/mindSide.ts:82` |
| **B1** Her network names the same parts, and clears at once | DONE | `src/components/TaiDelivery.tsx:66` |
| **C1** Nothing of the Hub's is revised from a phone | DONE | `src/utils/tai/controls/hostApp.ts:104`, `src/pocket/review.tsx:74` |
| **C2** Shelf pictures on the phone, off until he turns it on at the Mac | DONE; the picture types were in `link-tickets.mjs` since .14 | `scripts/tai-store/shelf.mjs:201`, `:295`; `src/components/TaiShelfPanel.tsx:23` |
| **C2** Spotlight in approved folders, off until he turns it on at the Mac | DONE; `mdfind` itself needs a Mac | `shelf.mjs:133`, `:302`; `scripts/remote/tia-link.mjs:462` |
| **C2** A phone turns either off, never on; no file's place goes to it | DONE | `scripts/remote/link-rules.mjs:15`, `tia-link.mjs:125` |

## Swift: what was compiled where

| File | On Linux, here (Swift 6.2.3) | Needs the CI Mac |
|---|---|---|
| `Voice/BargeIn.swift` | Compiled and run in the barge-in simulation | Built into LocAI Voice |
| `Voice/VoiceModule.swift` | Its policy block compiled and run; the rest only parsed | Compiled and built |
| `tai-speech/TaiSpeechHelper.swift` | Its policy block and listener, which hold the whole change, compiled and run; the rest only parsed | Not compiled whole by any CI step: the launcher builds it on the Mac, and only when the old path is chosen |
| `Senses/DesktopBridgeRules.swift` | Compiled and run beside its JS twin | Built into LocAI Senses |
| `Senses/DesktopBridgeModule.swift` | **Only parsed** (AppKit) | Compiled and built |

Two apps are rebuilt on Ty's Mac: LocAI Voice and LocAI Senses. Sessions 2 to 4 change no Swift.

## Gate A1: which callers use 3.5 s

The window says how long a sound that qualified is kept for words that come late. That is one question; "is he speaking now" is another, and it had borrowed the same number.

| Caller | Now | Why |
|---|---|---|
| `interruptionDecision` | 3.5 s | The cause: 2,731 ms on Ty's Mac |
| `safeToRetune` (both waits) | 3.5 s | Until then a sound may still be joined to its words, so the values it was judged by must hold |
| `ambient.echo` (`VoiceModule.swift`) | 3.5 s | Her own last words come back as late as his do; heard after she stops, they must not wake her |
| `speechInProgress` | 1.5 s, `recentRecognitionMs` | While he counts as speaking her echo is not learned. At 3.5 s her own voice interrupted her in the simulation (L3) |
| `energy()`, words first and sound after | 1.5 s, `recentRecognitionMs` | Words cannot come before their sound. At 3.5 s a cough two seconds later interrupted her with old words (L2) |

**Known limit, left:** the old speech helper (`LOCAI_TAI_VOICE_PATH=legacy`, kept for comparison) forgets his sound when her next sentence begins, so there the longer window helps only within one sentence. LocAI Voice, the one in use, keeps it for the whole reply.

## Gate A2: what she now does with Chrome

1. The first window that is not minimized is read. A private one in front ends it there, as before.
2. If it shows LocAI, developer tools, a settings page or nothing, Chrome's other windows and tabs are looked through once: up to 20 windows, and 10 tabs on each side of a window's active one. Private windows are left out before any address is read; of a minimized window only the active tab.
3. The nearest page wins: the next window's active tab, then the nearest other tab, then a minimized window. The brain is told where it was, and how many others were as near, so she says which page she took.
4. A web errand acts only on a page he has on screen. One found in another tab or a minimized window is a guess, so LocAI asks.

The Desktop Bridge card's words changed with it: "if that is LocAI or no web page, of the nearest other Chrome page." Safari is as it was: it cannot say which of its other windows are private.

## Gate B: why three screens disagreed

| Screen | What it counted | Now |
|---|---|---|
| Today on the Mac | His list, offers and ideas; no Hub jobs | All four parts that wait for him, and their names |
| Her network | Ideas and her unseen changes | The same two, named as Today names them |
| The iPhone | Everything in `needsTy.ts`, which was the Hub's jobs | Decisions, from the same list by the same file |

- **A decision is a thing, not a reason.** A job with three reasons counts once, and so do an errand and its booking, or a card and its note.
- **A Hub job that only finished is news.** It is listed under "While you were away" on both and is in no number.
- **Errands that wait for him** stood under "TIA is working on"; they are decisions now, shown whole where they wait.
- **Archive** puts a job that has run in the Hub's archive, with everything it made. **Dismiss** is offered when a job cannot be archived (a plan never started): it leaves this list, stays in the Hub, and comes back when what it waits for changes.
- **Today asks for the Hub's saved jobs itself.** Before, they were read only once he had opened the Hub or a phone was there, so Today could have said "nothing" beside a phone that said 11.
- **"Since" is the job's own last change** for one that waited before the page looked. It was the moment the page read it.
- **An errand's row** was laid out in two broken columns on Today, because a page rule undid its own layout; it is stacked again (`src/styles/78-ui-blocks.css`).

## Gate C2: what holds

- Both switches are the launcher's, in `.locai/tai/shelf/shelf.json`. Anything but a saved "on" is off, and so is a record that cannot be read.
- TIA's own reading of the Shelf is untouched: her scan, index and preview never list a picture.
- Every read is judged again: a picture's two-minute address stops working the moment he turns pictures off, and one that is being sent stops there.
- Spotlight is asked once per approved folder, `mdfind -onlyin <folder>`, never without one. What it names counts only if the Shelf's own scan lists that file, so the links, exclusions and size limits hold. What he types is written into the question in quotes with everything that means something to `mdfind` taken out.
- If Spotlight does not answer within 4 seconds, he gets the names, and the phone says so.

## What an independent review and the new tests found, all fixed before the CI push

| Found | Now |
|---|---|
| **After ten minutes the two numbers could differ.** A phone may answer a card for ten minutes; the Mac's stays up, and a card that did not come through the dispatcher (a chat's tool, a document's folder) was no need at all | Every card says that it waits, under its own id, from the one place that raises cards (`src/utils/toolApproval.ts`). The dispatcher's second note is gone |
| A card's row could borrow another card's words | The need carries its card's id |
| With LocAI closed, an errand whose booking was made still counted as waiting | TIA Home reads the bookings with the errands |
| Spotlight could find nothing in a folder he had typed in another case, and the phone would have said that nothing had the word | It is asked and measured by the folder's name as macOS keeps it |
| A picture already on its way went on after he had turned pictures off | It stops at the next piece |
| A permission that runs out by itself might have raised no notice on the phone | Only what waited before keeps the job's own date |
| After a broken line the phone could say "And 5 more on your Mac" over an empty list | The counts go with the list |
| An offer he had put away stayed away until LocAI was reloaded, though a new check offered it again | It is gone until the next check offers it again |
| A dismissed job stayed away when another question took the place of the first | Another question brings it back |
| CI: the Desktop Bridge card's new words were longer than the 200 characters a model may be given | Shortened, saying the same |
| CI: a test still held the page rule that had broken the errand's row; and its rows were "a minute ago", which just after midnight is yesterday | The test holds the mended rule, and its rows are of today at any hour |
| An errand that waits was counted under "TIA is doing" as well | Once, where it waits; on the phone too |

## Tests

New: `tests/live-session/v69-s1-late-words.ts`, `tests/live-session/v69-s1-today-and-files.ts`, `tests/mounted-ui/v69-s1-today-ui.tsx`. Changed under house rule 19: each is listed with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md), "v6.9 session 1". Deleted: none.

Run here on Node 24 and Swift 6.2.3:

- The three new files and every test file that was changed: pass.
- `node --test scripts/remote/*.test.mjs` and `scripts/tai-native/desktop-bridge.test.mjs`: pass.
- The nine test files that compile the voice engine: pass.
- `npx tsc -b`, `check:design` (no new allowlist entry), `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 56 views, 0 problems.
- The files `preflight --runs-ci` names under `PUSH_TEST_FILES` were not all run here, as the kickoff asks: the CI Mac is the lane.

## Not done and not claimed

Ty's Mac, a real iPhone, Safari, Tailscale; Chrome's answer to the new script; `mdfind` on real files; HEIC drawn by iOS; barge-in by ear; the milestone grid; the merge.

## Ty's 8-minute check (moved here from RESUME at session 3)

### Before you start (2 minutes, most of it waiting)

1. Pull `claude/loving-wright-aojtfz` in GitHub Desktop and stop LocAI's launcher.
2. In LocAI's folder, rebuild and test the two apps:

```bash
npm run tai:native-check
```

3. Start the launcher and reload LocAI in Chrome. On the iPhone, open TIA and tap "App updated" if it is offered.

### The check

| Minute | Do | Expect |
|---|---|---|
| 1 | Ask TIA for something long out loud. While she talks, say two ordinary words, such as "the garage" | She stops, also when your words take two or three seconds to be recognised. Do it twice, then cough once while she talks: she goes on |
| 2 | Chrome: LocAI and a web page in the same window, LocAI's tab in front. Ask "what page do I have open?" | She names the page beside LocAI and says that it is not the one in front. (Needs "The tab in front" on, in Abilities) |
| 3 | Mac: TIA › Today. iPhone: Now | **Hub & Decisions** on the Mac and the number on the iPhone's **Today** pill are the same. The four parts under NEEDS YOU add up to its number. The line under Today says "even while LocAI is closed" if TIA Home is on |
| 4 | Mac, Today: **Archive** one old "smoke" job | It is gone from the list at once, and the iPhone's number goes down by one within a second or two. It is in the Hub's archive |
| 5 | iPhone: Today › Results › a result that waits | No Revise button; "Revise or reject on your Mac." Accept, Try it here and the files are there as before |
| 6 | iPhone: Today › Files | As before, with one line saying where pictures and a search inside files are turned on |
| 7 | Mac: Abilities › Permissions & Sources › Files she can read › **On your phone**: turn both on. iPhone: Files, open a picture; then look for a word that is only inside a document | The picture opens, with Share or save. The document is found and says "Your words are in it" |
| 8 | iPhone: Brains › Abilities › Files on your phone: turn the pictures off, then try to turn them on | Off at once, and the pictures are gone from Files. Turning on is refused: it is done at your Mac |

**If something is not right,** tell Claude the minute and what you saw. If the rebuild itself fails, send `.locai/native/report.json`.
