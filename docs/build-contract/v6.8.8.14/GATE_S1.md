# v6.8.8.14 session 1: report

Kickoff: [SESSION_1](SESSION_1.md). Plan: [PLAN](PLAN.md). Branch `claude/zealous-tesla-023iat`, from merged `main` `1cbf1dfd` (v6.8.8.13, PR #132). `package.json` stays 6.8.8.13. **No Swift changed; no Mac app is rebuilt.** No provider was called; $0. Built and checked on Linux in Chromium: **nothing here ran on an iPhone, in Safari, over Tailscale, or with the real LocAI Voice.**

**CI:** green on the first try, [51816025590](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51816025590) on `4a1aa8f4`, 5 min 51 s, receipt valid; 208 of 208 test files passed, no escalation, and 7 more files wait for the milestone grid. The browser test of the app ran there too.

| Item | State | Where |
|---|---|---|
| Start gate: .13 on `main`; the archive branch made first; the design branch read (it equals the attached zip) | DONE | `archive/build-contracts-to-v6.8.8.13` at `1cbf1dfd` |
| Gate 0: the trim, the links, the plan and the kickoff | DONE | `823c9b68` |
| A1 The app, packed from TypeScript on the shared link client | DONE | `src/pocket/main.tsx`, `scripts/remote/pocket-assets.mjs:35` |
| A1 `/remote`, `/remote/`, `/pocket`, `/pocket/` and the files, by name only, under a strict policy | DONE | `scripts/remote/pocket-assets.mjs:21`, `:28`, `scripts/remote/remote-tai.mjs:187` |
| A1 Manifest, icons, service worker | DONE | `scripts/remote/pocket-assets.mjs:15`, `scripts/remote/pocket-icon.mjs`, `src/pocket/sw.ts:27` |
| A1 The older page at `/remote/legacy`; every `/remote/api` route as it was | DONE | `scripts/remote/remote-tai.mjs:200` |
| A2 No key in Safari; the three-step guide; the hatch only off iOS | DONE | `src/pocket/prefs.ts:11`, `src/pocket/Pair.tsx:8` |
| A2 A P-256 key that cannot be exported, in IndexedDB; its signature | DONE | `src/pocket/deviceKey.ts:19`, `:26` |
| A2 Three words; "They're different" stops it and wipes | DONE | `src/pocket/pairing.ts:24`, `:55` |
| A2 Unpair and wipe | DONE | `src/pocket/main.tsx:68` |
| B1 Her body: 240 nodes, five lobes, two icosahedra, photon ring, altitude, daylight, Calm, Reduce Motion, a pause while hidden, a flat fallback | DONE | `src/pocket/tiaBody.ts:20`, `:29`, `:102`, `:194` |
| B1 Two typefaces, iOS's own text size | DONE | `src/pocket/pocket.css` |
| B1.1 Now | DONE | `src/pocket/screens.tsx:17`, `src/pocket/app.ts:30` |
| B1.2 Thread | DONE | `src/pocket/screens.tsx:48`, `src/pocket/state.ts:101` |
| B1.3 Talk: Home asked first, busy, pieces, watchdog, keepalive | DONE; not proven on a Mac | `src/pocket/talk.ts:76`, `:63`, `scripts/remote/link-voice.mjs:33` |
| B1.3 Mute ends the microphone's track | DONE | `src/pocket/talk.ts:89`, `src/pocket/sound.ts:49` |
| B1.3 Dictation when the microphone fails | DONE | `src/pocket/screens.tsx:75` |
| B1.3 Her voice on the phone, never late | DONE with a Pocket voice | `scripts/remote/link-speech.mjs:27`, `src/pocket/sound.ts:65` |
| B1.4 Today and memory, with Undo and Stop | DONE | `src/pocket/screens.tsx:102`, `src/utils/tai/link/mindSide.ts:76` |
| B1.5 Brains, the day's spend, Abilities, tightening only | DONE | `src/pocket/settings.tsx:9`, `:33` |
| B1.5 A yes is a hold, with a tap and confirm for VoiceOver; send, delete and spend on the Mac | DONE; VoiceOver itself not tried | `src/pocket/parts.tsx:39`, `src/pocket/screens.tsx:119`, `src/pocket/link.ts:72` |
| B Generate, Interact, Gallery, Hub Review | Hidden until session 2, so nothing on the screen lies | |
| C The five checks | DONE; Ty runs them | `src/pocket/checks.ts:20`, `:50`, `:76`, `:99`, `:109`, `src/pocket/settings.tsx:67` |

## What was missing under it, and is there now

The kickoff took it as built that a phone could talk to her. It was not, in three places:

1. **Nobody took his words.** Session 1 of .13 brought a phone's sound to LocAI Voice, and what it heard went to LocAI's window. With no conversation open there, nothing happened; with one open, the Mac answered him out loud in another room. Now his finished sentence is that phone's own message, under the same limits (`scripts/remote/link-ears.mjs`).
2. **Her voice had no way to the phone.** The launcher makes it for the Mac's speaker. It now goes to the phone that spoke, sentence by sentence (`link-speech.mjs`). It is her Pocket voice or none: one of Apple's voices can only be played by the Mac, and the phone says so.
3. **The Mac's microphone would have been taken unasked.** A phone's `voice.start` always took her ears. Now it is told which microphone is open, and takes them only after "Talk here instead".

Also: `sleep`, `memory` and finished sentences were in the contract and nothing sent them; a message she never took was never reported to the phone that sent it; LocAI Voice ends a phone's capture after five minutes, and it is begun again.

## Found, and left for session 2

**The sealed preview does not stop WebRTC in Chromium.** Check 4 found it on the first run: a page under session 4's header can still gather network addresses. I tried the policy's own directive (`webrtc 'block'`); Chromium ignores it, so it is not in. No result of yours opens there yet. Before one does, session 2 must take WebRTC out of the page itself, whatever check 4 says on your iPhone.

## Where I chose differently from the kickoff or the prototype

| Choice | Why |
|---|---|
| `connect-src` names this Mac's own address, not every `wss:` | The page holds a key. The wider form would let a flaw in it talk to anyone |
| Generate and Interact are not shown | The kickoff allowed hiding them. A pill that leads nowhere is noise |
| She is drawn from LocAI's own files, not the prototype's copy | One creature: the prototype's copy of the random numbers differed, so its network was not hers |
| Text sizes follow iOS | The prototype was fixed at 440 by 956 points |
| A single tap on a yes asks again in words | VoiceOver, Switch Control and a keyboard cannot hold |
| Mute closes the microphone, so unmuting takes a moment | A track that is only disabled keeps the orange dot on |
| While she speaks, the phone sends no sound; a tap cuts in | It would hear her own voice. Cutting in by voice needs a check on the real phone first |
| The app keeps its own files on the phone | Without the Mac it opens and says why, instead of Safari's error. No answer, message or key is kept |
| "Not sure" beside Pass and Fail in the checks | What was not seen is not called a pass |
| At rest she is drawn 30 times a second | Battery |

**One change you will notice at the Mac:** a phone's message is no longer read aloud there, typed or spoken (D15, D56). See the question in [RESUME](../../../RESUME.md).

## The review

An independent reviewer, given the code and not my conclusions, tried to break it by running it. It confirmed fourteen faults. All are fixed at their cause, and each that a test can hold has one.

1. Two quick presses on Unmute opened two microphones, and one stayed open after Mute and End, while the screen said it was shut.
2. "They're different", pressed after the Mac had said yes, left the phone paired there. It now undoes that yes, and nothing that answers later can pair it.
3. A sentence could cross over when the phone took or gave back her ears: said twice, lost, or answered by the wrong body. A sentence now belongs to whoever had her ears when it began.
4. End, then Talk again at once: the old End ended the new talk.
5. A second question before the first answer began: the second answer was made and never heard.
6. Stop did nothing while she was still thinking about something he had said aloud.
7. A LocAI Voice that could not start was shown as "Your Mac is listening".
8. "Listening" stayed on when iOS held the microphone back (a call, Siri).
9. After LocAI Voice crashed during a phone's talk, the Mac's next conversation was not told that its microphone had stopped.
10. "Call Ann", then "Anna tomorrow", sent "a tomorrow".
11. An app reopened long after he had said yes at the Mac forgot that pairing.
12. A notice opened during Talk left the microphone open with no sign of it.
13. The microphone check went on after he left its screen.
14. Every tenth of a second of sound wrote a receipt, and pushed the real ones out of the list.

It also checked and found sound: Zero-egress, odd paths, another login, a hostile address, what an approval signs, and what the service worker keeps.

**Known and left:** starting a conversation at the Mac while the phone is talking says "Microphone already captured". End the phone's talk first.

## Tests

New: 5 test files. Changed by rule 19: 3, and the four recorded sessions. None deleted. Each is in [TEST_DISPOSITION](../../TEST_DISPOSITION.md).

- `scripts/remote/`: `pocket-serve` (13 cases), `phone-voice` (29) and `phone-chain` (one question through the real launcher, TIA Home and back, with the launcher's own stand-ins for LocAI Voice and her voice model).
- `tests/live-session/v68814-s1-pocket-link.ts` (25 cases): the app's own logic against the real launcher.
- `tests/mounted-ui/v68814-s1-pocket-ui.tsx` (32 cases, about 20 s): the app in a real browser at 440 by 956 and 375 by 812, night and day.
- Also run here: the typecheck, the design check (no new allowlist entry), the artifact check, the boot check (56 views, 0 problems), and the push check: 142 of the 159 files it lists ran and passed; the other 17 are 6 helpers and 11 that need a Swift compiler, which the CI Mac runs if it selects them.

## Not done, not proven

- Everything in [RESUME](../../../RESUME.md)'s walk: a real iPhone, Safari, Tailscale Serve, the microphone and Face ID on iOS 27.
- LocAI Voice hearing a phone. Here its stand-in reads the same rules file, and the events are written by the test.
- VoiceOver by ear. The names, the roles and the tap that replaces the hold are tested.
- Reading a photo, moving a conversation between the bodies, and the cloud voices on the phone: still "not in this build".
