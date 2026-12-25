# v6.8.8.14 "TIA in your pocket": close

**NOT RELEASED. Candidate.** Built in three sessions on `claude/zealous-tesla-023iat`, from `main` at `1cbf1dfd` (v6.8.8.13 merged). The close's CI: green on the first try, [51843464791](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51843464791) on `8f247836`, 11 min 52 s, receipt valid (8 passed, 0 failed); 630 test files, 629 passed and 1 passed on its second try. That one was this session's own browser test, which looked for a notice before the app had tidied; the test is mended. The lane's verdict is E1, neither pass nor fail: the version and the suite list changed, and 14 more files wait for the milestone grid. Pull request: opened from this branch into `main` (its number is on GitHub). Ty dispatches `milestone-full-grid.yml` once on the candidate and merges; nobody else does either.

**Zero Swift changed in the whole build. All five Mac apps are untouched, and none is rebuilt.** No provider was called by the builder; $0. Built and checked on Linux in Chromium and, by CI, on the sandbox Mac. **What session 3 added has not run on an iPhone, in Safari, over Tailscale or with Apple's push service.** Kickoff: [SESSION_3](SESSION_3.md). Plan: [PLAN](PLAN.md).

## What was built, by session

**Session 1** ([GATE_S1](GATE_S1.md)): the free Home Screen app, served by the Mac over the tailnet he has; a key of the phone's own and three words; her body, Now, the conversation, Talk with one pair of ears, Today, Brains, Abilities, one yes; five checks for a real iPhone.

**Session 2** ([GATE_S2](GATE_S2.md)): the sealed preview shut to WebRTC and every other way out; Generate, Interact, a table's rim and the Gallery on the composer contract; the phone's camera; four signal bars at the Mac while an iPhone is answered.

**Session 3**, this one:

| Item | State | Where |
|---|---|---|
| 0.1 Now stands 16 points lower | DONE | `src/pocket/pocket.css:152` |
| 0.1 Swipe back from Generate (left) and Interact (right); not from a slider, a choice or a sideways row | DONE | `src/pocket/swipe.ts:16`, `src/pocket/worlds.tsx:32` |
| 0.1 "App updated. Tap to refresh" on Now; by itself when he comes back to an idle Now; "Reload app"; the microphone tip | DONE | `src/pocket/update.ts:6`, `src/pocket/main.tsx:86`, `src/pocket/settings.tsx:72` |
| 0.2 A conversation only a phone began ends by itself: 8 seconds after the last phone has gone, or after 75 quiet seconds | DONE | `src/utils/tai/remote/phoneSettle.ts:22` |
| 0.2 "Answered on iPhone" in place of "Text only · voice not ready" | DONE | `src/components/tai/TaiConversation.tsx:528` |
| 0.2 "Speech events lost" goes once LocAI Voice can be reached | DONE | `src/utils/tai/speechLost.ts:14` |
| A1 Files: search, the newest, a viewer, Share or save ("Shared or saved" once iOS is done with it) | DONE for what the Shelf reads: text, Markdown, PDF, Word | `src/pocket/files.tsx:13`, `src/pocket/reader.tsx:40`, `scripts/remote/tia-link.mjs:451` |
| A1 Spotlight | NOT OFFERED: each search asks on a card at the Mac; there is no standing consent to build on | |
| A2 Results: every kind, a finished page sealed over the whole screen, Accept, Revise, the Mac-only words, a card that moved on | DONE | `src/pocket/review.tsx:48`, `src/utils/tai/controls/hostApp.ts:70` |
| A2 A result's own files, held to the hash on the card | DONE | `src/utils/tai/controls/hostApp.ts:98` |
| B1 This Mac's key, the pass (RFC 8292), the sealing (RFC 8291), the named push services, no new package | DONE; RFC 8291's own example comes out byte for byte | `scripts/remote/link-push.mjs:44`, `scripts/remote/link-push.mjs:58`, `scripts/remote/link-push.mjs:72` |
| B2 The routes, each signed by the phone's key; the toggle; the test notice | DONE; Apple's service was not asked | `scripts/remote/remote-tai.mjs:130`, `src/pocket/notices.ts:38` |
| B2 When a notice goes: a yes, a result, something that waits for him now; not while TIA is in front of him | DONE | `scripts/remote/link-push.mjs:105`, `scripts/remote/tia-link.mjs:94` |
| B2 A tapped notice opens the thing itself, or says "Already handled" and is closed | DONE | `src/pocket/main.tsx:74` |

## What I chose, or found, that you should know

| | Why |
|---|---|
| The Hub's side of a phone's verdict was there since v6.8.8.13 session 4 | Changed in it: Revise is allowed for code too, "stale" is told as that, and a result's files can be opened |
| **Revise on code is allowed from the phone** | The kickoff kept *accept* of code and every *reject* on the Mac and named Revise without an exception. It is a question in [RESUME](../../../RESUME.md) |
| A PDF is drawn by the reader LocAI already has (pdf.js), fetched only when one is opened | iOS shows only the first page of a PDF inside another page |
| Pictures on the Shelf are not listed | He allowed the Shelf to read text, Markdown, PDF and Word. More would be more than he allowed. A Hub result's pictures do open |
| A page among a result's files opens as its words, never as a page | Only a sealed result may run |
| A test notice waits 8 seconds | So that he can lock the phone first |
| A notice waits 4 seconds before it goes | One he answers at the Mac at once needs none |
| A row in Files keeps its place while the list is read again | A tap at that moment was lost |
| At most three notices a minute; the newest of a burst stands for the rest | His lock screen |
| What the phone was told in its last minute is told again by notice if its line ends without a word | iOS can stop the app before it says that it was put away, and an approval raised just then would be missed |
| Every notice is the same length before it is sealed | Its length would have said which kind it is |
| The contact in the pass is `mailto:tia@locai.local`, as the kickoff says | Apple can be strict about it. If it refuses, This iPhone shows Apple's own words |

## What an independent review and the new tests found, all fixed before the push

| Found | Now |
|---|---|
| **A tapped notice said "Already handled" while the thing still waited**: the app judged before the Mac's picture had come over the line | A thing that waits opens at once; "Already handled" only after the Mac has answered and the picture is whole |
| Opening TIA took away notices of things that still waited, for the same reason | They are looked at only once the picture is whole |
| A notice a push service could not take (a 503, or no Wi-Fi for longer than half a minute) was given up; one of a burst could be forgotten; one that came up under Zero-egress was never told | Asked again, each time later, while the thing still waits; a burst keeps all of it in mind; what still waits is told once sending is allowed again |
| The phone's end of a conversation could end his own, while his microphone at the Mac was still opening | From the press on the microphone it is his |
| "Nothing was changed." could stand under an Accept that the Mac had taken | Said only when it is certain; else "Look on your Mac whether it was taken." |
| An answer of more than 20,000 characters could be accepted having seen a part | The phone says that the rest is on the Mac, and it is accepted there; the Mac refuses it too |
| A PDF page said "could not be drawn" after he had scrolled past it and back | One drawing at a time on a page; one he leaves is stopped |
| "Saved" was said when he had sent the file to somebody | "Shared or saved": iOS does not say which |
| The app's own refresh could swallow a tapped notice | It waits a moment, and gives way to a notice |
| A signed request could be used a second time, with its signature written the other way | It is known by its first half |
| A fresh page could be told that it was old, by the older worker behind it | It is asked only after a newer worker has taken over, or he comes back |

## Every CI run of the build

| Run | On | Result |
|---|---|---|
| [51816025590](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51816025590) | `4a1aa8f4` (S1) | Green; 208 of 208 test files |
| [51833536553](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51833536553) | `18ff9127` (S2) | Red; 1 of 470 test files, and three that failed only beside others |
| [51835018577](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51835018577) | `b5d2c055` (S2) | Green |
| [51843464791](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51843464791) | `8f247836` (this close) | Green; 630 test files, one of them on its second try; the lane's verdict E1, for the grid |

## Proven on Ty's real iPhone 16 Pro Max (iOS 27.2, Safari, the Home Screen app)

As Ty reported them in this session's kickoff; the builder has not seen the receipts.

| Check | Result |
|---|---|
| 1. Home Screen microphone, 16 kHz to LocAI Voice | **PASS**: 33 of 33 pieces at 13 ms on average; the Mac's microphone was given back |
| 2. Passkey with Face ID on `ts.net` | **PASS**: made in 4.4 s, used in 2.8 s, the face checked |
| 3. Wi-Fi to cellular | **PASS**: a gap of 796 ms, back in 1.0 s, resumed where it left off, 0 events missed, the same Home |
| 4. The sealed preview | **PASS**: its script ran; network, pictures, storage, cookies, leaving, WebRTC and a frame inside it were all refused; 0 frames stand |
| 5. Notices | **PASS**: `PushManager` is there, allowed, and a real iOS banner with TIA's icon came |

He used sessions 1 and 2 on the phone (Generate, Interact, the Gallery, the camera) and at the Mac (the signal bars, Activity's rows); what he found there is this session's Gate 0.

**Check 2 is the way to unlock more later.** A passkey with Face ID works on iOS 27.2 at the Mac's own address. What sends, deletes or spends stays the Mac's in v6.8.8.14, as Ty ruled; the seam for a second key is `consentKey` in `scripts/remote/link-approvals.mjs`.

## Tests

| | New test files | Changed | Deleted |
|---|---|---|---|
| Sessions 1 to 3 | 12 | 8 | 0 |

Counted from git against `1cbf1dfd`, `tests/` and `*.test.mjs` under `scripts/`, without the helpers in `tests/support/`. Each is listed with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md).

Session 3, run here on Node 24:

- New: `scripts/remote/link-push.test.mjs` (21 cases, among them RFC 8291's own example and an opening of the seal written apart from the sender), `tests/live-session/v68814-s3-files-review-push.ts` (21 proofs), `tests/mounted-ui/v68814-s3-pocket-files-review.tsx` (40 proofs in a real Chromium, 440 by 956 and 375 by 812, night and day, and large text).
- `node --test scripts/remote/*.test.mjs`: all pass.
- The test files nearest to the change and the ones that read the whole source tree (about 95 in all): pass, but for four that need a Swift compiler, which is not here (`v686-shortcuts`, `tai-ambient`, `tai-senses`, `v6861-tts-playback`). `v6873-desk-senses` failed once beside others and passes alone.
- `npx tsc -b`, `check:design` (no new allowlist entry), `check-no-artifacts`, `preflight --runs-ci`: pass. Boot check: 56 views, 0 problems.
- The 616 files `preflight --runs-ci` names were not run here, as the kickoff asks: the CI Mac is the lane.

## E1: what the milestone grid answers

`src/utils/bench/suites.ts` (lists and the version), `package.json` and `package-lock.json` (the version). Fourteen test files wait for it. The grid has not run for this build.

## Not done and not claimed

A real iPhone, Safari, Tailscale or Apple's push service for anything of session 3; a PDF or the share sheet on iOS; VoiceOver by ear; a whole Roundtable from the phone; Interact with attachments from the phone; the milestone grid; the merge.

## Carried cleanly to v6.9 "First Light"

- First Light Rev 8 and the mobile intro, with a live Azelma warm-up.
- `runDebate` with no window, so a whole Roundtable can be asked from the phone.
- "Distill to Build Plan".
- The sweep of headers and pills across LocAI, and Test Bench progress bars with times from earlier runs.
- The desktop wrapper decision.
- The Swift pass: `BargeIn.swift` `interruptionRecognitionWindowMs` from 1.5 s to 3.5 s; the Desktop Bridge with several windows.
- Send, delete and spend by Face ID on the phone, when Ty wants it.

**Known and left:** a phone's pick of a *free* brain still changes the Mac's brain, as since v6.8.8.13 session 4.

## The archive (house rule 16)

Made in v6.9's first session from the merged `main`, before any trim: `archive/build-contracts-to-v6.8.8.14`. This folder then keeps the plan, the last kickoff and this report. Earlier folders: `archive/build-contracts-to-v6.8.8.13`.
