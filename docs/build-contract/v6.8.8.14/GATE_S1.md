# v6.8.8.14 session 1: report

Kickoff: [SESSION_1](SESSION_1.md). Plan: [PLAN](PLAN.md). Branch `claude/zealous-tesla-023iat`, from merged `main` `1cbf1dfd` (v6.8.8.13, PR #132). `package.json` stays 6.8.8.13. **No Swift changed; no Mac app is rebuilt.** No provider was called; $0. Built and checked on Linux in Chromium: **nothing here ran on an iPhone, in Safari, over Tailscale, or with the real LocAI Voice.**

**CI:** CI_LINE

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
| A2 Three words; "They're different" stops it and wipes | DONE | `src/pocket/pairing.ts:24`, `:54` |
| A2 Unpair and wipe | DONE | `src/pocket/main.tsx:68` |
| B1 Her body: 240 nodes, five lobes, two icosahedra, photon ring, altitude, daylight, Calm, Reduce Motion, a pause while hidden, a flat fallback | DONE | `src/pocket/tiaBody.ts:20`, `:29`, `:102`, `:194` |
| B1 Two typefaces, iOS's own text size | DONE | `src/pocket/pocket.css` |
| B1.1 Now | DONE | `src/pocket/screens.tsx:17`, `src/pocket/app.ts:30` |
| B1.2 Thread | DONE | `src/pocket/screens.tsx:48`, `src/pocket/state.ts:101` |
| B1.3 Talk: Home asked first, busy, pieces, watchdog, keepalive | DONE; not proven on a Mac | `src/pocket/talk.ts:71`, `:59`, `scripts/remote/link-voice.mjs:33` |
| B1.3 Mute ends the microphone's track | DONE | `src/pocket/talk.ts:83`, `src/pocket/sound.ts:47` |
| B1.3 Dictation when the microphone fails | DONE | `src/pocket/screens.tsx:75` |
| B1.3 Her voice on the phone, never late | DONE with a Pocket voice | `scripts/remote/link-speech.mjs:27`, `src/pocket/sound.ts:59` |
| B1.4 Today and memory, with Undo and Stop | DONE | `src/pocket/screens.tsx:102`, `src/utils/tai/link/mindSide.ts:76` |
| B1.5 Brains, the day's spend, Abilities, tightening only | DONE | `src/pocket/settings.tsx:9`, `:33` |
| B1.5 A yes is a hold, with a tap and confirm for VoiceOver; send, delete and spend on the Mac | DONE; VoiceOver itself not tried | `src/pocket/parts.tsx:39`, `src/pocket/screens.tsx:119`, `src/pocket/link.ts:70` |
| B Generate, Interact, Gallery, Hub Review | Hidden until session 2, so nothing on the screen lies | |
| C The five checks | DONE; Ty runs them | `src/pocket/checks.ts:20`, `:47`, `:73`, `:96`, `:106`, `src/pocket/settings.tsx:67` |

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

REVIEW

## Tests

TESTS

## Not done, not proven

- Everything in [RESUME](../../../RESUME.md)'s walk: a real iPhone, Safari, Tailscale Serve, the microphone and Face ID on iOS 27.
- LocAI Voice hearing a phone. Here its stand-in reads the same rules file, and the events are written by the test.
- VoiceOver by ear. The names, the roles and the tap that replaces the hold are tested.
- Reading a photo, moving a conversation between the bodies, and the cloud voices on the phone: still "not in this build".
