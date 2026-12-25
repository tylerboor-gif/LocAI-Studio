# v6.8.8.14 session 2: report

Kickoff: [SESSION_2](SESSION_2.md). Plan: [PLAN](PLAN.md). Branch `claude/zealous-tesla-023iat`. `package.json` stays 6.8.8.13. **Zero Swift changed; all five Mac apps are untouched.** No provider was called; $0. Built and checked on Linux in Chromium: **nothing here ran on an iPhone, in Safari, over Tailscale or on a Mac.**

**CI:** green, [51835018577](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51835018577) on `b5d2c055`, receipt valid (9 passed, 0 failed). It ran the 47 test files the fix reaches, on top of the run before it. That one, [51833536553](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51833536553) on `18ff9127`, was red: 470 test files, 466 passed, 3 failed beside others and passed alone, and 1 failed (`tai-persona-registry`: the phone's Interact sends LocAI's Chat & Code prompt from a new file that was not in LocAI's register of what reaches a model; it is now). So the kickoff's one push became two. The phone's new browser test had starved the other three; it runs alone now. One more file waits for the milestone grid after the last run, eleven after the one before.

## Gate 0

| Item | State | Where |
|---|---|---|
| 0.1 WebRTC and other ways out of the sealed preview are taken from the page itself, before any of its own scripts, in the preview and in LocAI's own result frames | DONE in Chromium; Check 4 on the iPhone decides | `scripts/remote/sealed-lockdown.mjs:77`, `scripts/remote/sealed-lockdown.mjs:83`, `scripts/remote/link-tickets.mjs:14`, `src/utils/interactiveArtifact.ts:9` |
| 0.1 `Connection-Allowlist: ()`, `Permissions-Policy`, frames and workers `'none'`, Trusted Types | DONE | `scripts/remote/link-tickets.mjs:16` |
| 0.2 Crisp pills, less room at the bottom, the two shoulder buttons, the camera button | DONE | `src/pocket/pocket.css:6`, `src/pocket/screens.tsx:31` |
| 0.2 Check 3 says what to do now, live | DONE | `src/pocket/checks.ts:79` |
| 0.2 The Mac's look switch says it is about the Mac's own screen and camera | DONE | `src/components/TaiRemoteAccessPanel.tsx:87` |
| 0.2 **D15 confirmed by Ty** in this kickoff: the Mac stays silent on a phone's message. She answers where she was asked | RECORDED | `SESSION_2.md`, 0.2 |
| 0.3 A whole Activity row opens its preview; Mini stays clear of the preview's title | DONE | `src/components/TaiTranscriptHistory.tsx:94`, `src/components/tai/useTaiDock.ts:49` |
| 0.4 Her web becomes four rising signal bars while an iPhone is answered | DONE | `src/components/tai/mobileWork.ts:7`, `src/components/tai/taiScene.ts:566` |
| 0.5 The milestone grid's Python step is the shared one; `vault` is among the native simulations | DONE; the grid was not dispatched | `.github/workflows/milestone-full-grid.yml:69` |

## Gate A: the living composer and the Gallery

| Item | State | Where |
|---|---|---|
| A1 The liquid: WebGL2, springs, scissored drawing, Calm, Reduce Motion, a flat fallback, drops of water with a switch | DONE | `src/pocket/goo.ts:61`, `src/pocket/goo.ts:146`, `src/pocket/settings.tsx:58` |
| A1 Nothing about models, controls or prices is written in the phone: all of it is read from the Mac's record | DONE | `src/pocket/offer.ts:34`, `src/pocket/offer.ts:37`, `src/utils/makerControls.ts:92` |
| A1 Generate: who first, quick seats, controls that bud, frames that divide, a clip's length, his own pictures, Make it move, Change it, Keep, Again | DONE | `src/pocket/composer.ts:52`, `src/pocket/composer.ts:188`, `src/pocket/composer.ts:274` |
| A1 Interact on the same composer, with effort, thinking, temperature, Fast mode and the provider's own tools | DONE; no attachments yet | `src/pocket/composer.ts:212` |
| A1 The rim: the ring, beads with a monogram and a tick, a setting that travels, Copy to all or N, the receipt before sending | DONE | `src/pocket/rim.ts:23`, `src/pocket/rim.ts:64`, `src/pocket/rim.ts:82`, `src/pocket/rim.ts:96`, `src/pocket/offer.ts:58` |
| A1 Asking a whole table from the phone | NOT IN THIS BUILD: a Roundtable still runs inside its own page. The composer says so before he writes, and the Mac says so if he sends | `src/pocket/rim.ts:110`, `src/utils/tai/link/worldsDesk.ts:40` |
| Audit 1: the estimate against his Hard Stop and the phone's day before anything leaves; the Mac holds it again | DONE | `src/utils/tai/link/composerMath.ts:84`, `src/pocket/composer.ts:220`, `src/utils/tai/link/worldsDesk.ts:45` |
| Audit 2: "Kept" only once iOS has taken it; "in your Gallery" only once the Mac's store has it | DONE | `src/pocket/composer.ts:249`, `src/utils/tai/link/worldsDesk.ts:76` |
| Audit 3: Mute ends the microphone's track; the camera's ends when its screen closes | DONE | `src/pocket/talk.ts:16`, `src/pocket/camera.ts:39` |
| Audit 4: every make and ask names the contract it was made from; an older one grows the controls anew and sends nothing by itself | DONE | `scripts/remote/tia-link.mjs:395`, `src/pocket/composer.ts:243` |
| A2 Timeline with days and the time spine, Randomize, open and swipe, Redo as the one button, press and hold | DONE | `src/pocket/gallery.ts:40`, `src/pocket/gallery.ts:89`, `src/pocket/gallery.ts:137`, `src/pocket/gallery.ts:146` |
| A2 "Ask her for one" | DONE in writing, or with the keyboard's own dictation; not through her ears | `src/pocket/gallery.ts:166`, `src/utils/tai/link/worldsGallery.ts:59` |
| A2 The Gallery's lock | DONE with the Mac's PIN, typed on the phone and checked on the Mac; no Face ID | `src/utils/tai/link/worldsGallery.ts:51`, `src/utils/galleryLock.ts:87` |

## Gate B: live over TIA Link

| Item | State | Where |
|---|---|---|
| B1 `chrome.awake` and the acknowledgement asked before every make, ask and Gallery question; "LocAI tab isn’t awake on your Mac", and nothing spins | DONE | `scripts/remote/tia-link.mjs:36`, `src/pocket/worlds.tsx:13` |
| B1 `make` by the same calls as LocAI's own pages; held before, settled after; the original in the Gallery | DONE; no provider was called | `src/utils/tai/link/worldsMake.ts:121`, `src/utils/tai/link/worldsDesk.ts:82` |
| B1 `ask` by the one sender, with honest Stop booking, in Interact's own conversations | DONE; no provider was called | `src/utils/tai/link/worldsDesk.ts:103` |
| B1 `gallery.days`, `thumbs`, `open`, `redo`, `find`, and `unlock` | DONE | `src/utils/tai/link/worldsGallery.ts:32`, `contracts/tia-link/schema.json:131` |
| B2 `POST /link/v1/look/<id>`: one slot, one picture, by its SHA-256, 6 MiB, JPEG or PNG, refused with EXIF | DONE | `scripts/remote/link-look.mjs:28`, `scripts/remote/remote-tai.mjs:42` |
| B2 The camera screen, iOS's own camera as the way round, where it goes said above the shutter | DONE; no iPhone camera was tried | `src/pocket/worlds.tsx:59`, `src/pocket/camera.ts:11`, `src/utils/tai/link/mindSide.ts:62` |

## What I chose, or found, that you should know

| | Why |
|---|---|
| The price is asked of LocAI's window first (`work.quote`), and exactly that is held | The daily limit used to hold a fixed 25 cents for anything. A four-dollar clip would have passed on the last dollar |
| The controls of each maker are one table on the Mac (`src/utils/makerControls.ts`) | Generate's pages hold theirs inside each page. A test compares what a model takes with its own contract |
| GPT's image models, and Alibaba's until its region is set, have no price before they are made | Under a Hard Stop the phone does not send them. It offers "Allow it without a price" |
| Gemini Omni and Wan's reference and edit models stay at the Mac | They need a video or an earlier session that the phone does not have |
| The phone begins with the model LocAI itself begins with | `modelDefaults.ts` is now part of the contract. The order of a list decides nothing |
| A picture for her is not kept on the Mac: not in a file, not in the conversation | The screen on the phone still shows it to you until you leave |
| An address in a page that begins with `javascript:` could not be shown to leak in Chromium | It is covered by Trusted Types; Safari's own behaviour is what Check 4 is for |
| "Answering iPhone" is written on Mini only | On her full stage the bars say it |

## What an independent review and the new tests found, all fixed before the push

| Found | Now |
|---|---|
| With several of your pictures in one send, the phone's price was below LocAI's own (five pictures on Grok Imagine 2.0: $0.09 against $0.13) | A fee per picture, once a request. A test compares every combination of every maker with LocAI's own price: `src/utils/tai/link/composerMath.ts:43` |
| An answer lost with the line read as "Not sent", so you would have paid twice | It stands as under way until your Mac says what became of it: `src/pocket/link.ts:55`, `scripts/remote/tia-link.mjs:98` |
| Stop did nothing while a picture was on its way or the price was being asked | `src/pocket/composer.ts:244`, `scripts/remote/tia-link.mjs:95` |
| A maker that took the job and then failed was told as $0 and booked nowhere | Told as not known, counted as held, and in LocAI's books: `src/utils/tai/link/worldsDesk.ts:86` |
| An answer whose cost nobody knows counted as $0 against the daily limit | It counts as what was held: `src/utils/tai/link/worldsDesk.ts:114` |
| Many PINs sent at once got past the five tries; a PIN typed on one phone opened the Gallery on every phone | Counted before they are looked at, and by phone: `src/utils/tai/link/worldsGallery.ts:51` |
| "Goes to …" over the shutter kept what was true when you picked a paid brain | Read from the Mac each time: `scripts/remote/link-rules.mjs:47` |
| A work could stay "under way" for ever after a long absence | `src/pocket/state.ts:66` |
| A very large original broke LocAI's line to the launcher | A smaller copy goes, and is said to be one: `src/utils/tai/link/worldsGallery.ts:84` |
| More than eight pictures could never be sent, though some models take sixteen | `scripts/remote/link-look.mjs:15` |
| "Kept" could be said of another picture of the set; "Allow it without a price" stayed on; two fast taps sent two pictures; the camera could stay on after leaving in the first second | `src/pocket/composer.ts:249`, `src/pocket/worlds.tsx:68`, `src/pocket/worlds.tsx:62` |
| A short break in LocAI's own line was told as "window closed", and the real cost was lost | The window gets its work back: `scripts/remote/tia-link.mjs:241` |
| A make you stopped was headed "Not sent"; the camera screen's small print could not be read by day; two buttons met at very large text | `src/pocket/composer.ts:170`, `src/pocket/pocket.css:141` |

## Checked here

| Check | Result |
|---|---|
| `npx tsc -b`, `npm run check:design` (no new allowlist entry), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs` | pass |
| `node scripts/boot-check.mjs` | 56 views, no problem |
| `node --test scripts/remote/*.test.mjs` | 134 of 134 |
| New: `v68814-s2-pocket-worlds.ts` (32 proofs: make, ask, Gallery and look over the real TIA Link to LocAI's real desk, the providers stood in for) | pass |
| New: `v68814-s2-pocket-composer.tsx` (48 proofs in a real Chromium at 440 by 956 and 375 by 812, night and day, on the real composer contract) | pass |
| New in Gate 0: `v68814-s2-activity-and-mobile-state.tsx`, `sealed-preview-webrtc.test.mjs` | pass |
| Every test file `preflight.mjs --runs-ci` names (264) | 259 pass; four need a Swift compiler, which is not here (`tai-senses`, `v686-iphone-senses`, `v6862-apple-tools`, `v6886-s5b-gate-r-voice`); one still counted fifteen preview states and was corrected, and passes |

## Not done and not claimed

Anything on a real iPhone, in Safari or over Tailscale; a real provider call from the phone; real iOS sharing to Photos; her voice reading out an answer about a picture (she answers in writing on that screen); Interact with attachments from the phone; a whole Roundtable from the phone; Hub Review and the Mac's files on the phone; the milestone grid; the version bump; the merge.
