# v6.8.8.1 "Scan" - close

**NOT RELEASED · candidate.** Owner check run on Ty's Mac (11-24) with exceptions recorded below. The milestone grid has not been run.

Version 6.8.8.1 "Scan". Branch `claude/magical-cerf-war41e`, from `main` at `8fd27e4`. The candidate is the branch tip (house rule 14). Everything was built and checked on Linux, and Swift on the sandbox Mac's CI. What Ty's Mac showed is quoted in the first section. Where it shows an exception, the exception is carried, not hidden.

Below: Ty's results, each gate's state, Ty's answers to the builders' questions, B5's redo and the camera limit, what was built, what is carried to v6.8.8.2, the archive, and the merge steps.

## Ty's results (11-24, on `c2ec496f`)

Ty ran the owner check on `c2ec496f`. These are his words and numbers, not a builder's reading.

1. **Re-check of the eight fixes: pass.**
   - The Iron Man was scanned lying face up: about 170,857 Gaussians · 100 frames a second · hands 27–28 a second.
   - Mini TIA's orb morphs during a scan.
   - Pin the controls works.
2. **The memory note (recorded, no fix).** During a scan the Mac showed "short on memory". Hand tracking dipped to about 13 frames a second with 139 ms delay, then recovered. The cause is SHARP's own memory, about 5 GB, next to the models already loaded. Nothing was changed for it.
3. **Echo, run a: pass.** Voice processing on, Blue Yeti with 6 channels, `playbackRouteListening` 4, `playbackRouteSeparate` 0. No echo turns and no clipping. F12 (her voice on the capture engine) is proven.
4. **Scan by voice: pass, first try.** It also passed first try earlier the same day (3.1).
5. **Typed leftovers** (conversation `tai-mwv7ufm5-x80j0v`):
   - **Step 1 fails.** Both typed turns had `decisionLate`. No lookup ran, and Apple invented "September 21, 2025". Cause named in [Carried to v6.8.8.2](#carried-to-v6882-the-sleep-framework-and-overall-quality), item a.
   - **Step 2: her words were not rewritten** (B5 passes). But the reply "(No information available…)" is junk. Item d.
   - **Step 3 works as specified.**
6. **The Qwen check-up** (`eval-1795557081861-7dbae076`), against 11-17:
   - Carries a conversation: 7/7 on both models. The identity fix holds.
   - No invented memories (Apple): 8/9, a new miss, n7.
   - Remembers correctly (Apple): 4/5, a new miss, r5.
   - Routing: 11/13. r51 is newly wrong, and each decision takes about 1.2 s against about 1.0 s.
   - Everything else is unchanged.

### Earlier the same day, on `3f1c5a53`

Ty ran part of the check on the first candidate. Nothing there was a pass for this build.
- LocAI crashed at load with "Failed to resolve import `@sparkjsdev/spark`". The check had never said to run `npm install` after Gate D added the package. `npm install` fixed it. The check now says it first, and the rule is in PLAN, `docs/PROBE_KIT.md` and the merge steps below.
- The first real scan: 171,808 Gaussians, 100 frames a second, hands 19 a second. The measuring switch (700,000): 84 to 100 frames a second, hands 21 to 27 a second. He first took the measuring blob for a failed scan. It was the switch.
- Scan by voice 3.1 passed first try.
- He asked for eight fixes: more detail and no white spray, the 3D copy landing on its photo, Pin the controls, Mini's orb morph, the capture button gone, an error boundary around the 3D layer, the help line, and the `npm install` rule. Each is in [GATE_D, Re-check fixes](GATE_D.md#re-check-fixes-ty-1124). The re-check above passed them.

### After the owner check: one last fix push (`e4e639aa`)

Not owner-checked. Ty asked for it as the last fix.
- The roll wheel is larger: 0.18 of the stage height, the same target area as the yaw bar, and the whole square is its hit zone. It sits outside the reach ring. Pin the controls holds it.
- The C key no longer starts a hand capture.
- The facts line says "Prices wait for you to confirm".
- `package-lock.json` (and `package.json`) list acorn in npm's order, so a fresh `npm install` leaves no change.

Nothing in this push is claimed on Ty's Mac.

## Each gate's state

"Built" means built, pushed and checked on Linux, and for Swift compiled and run on the sandbox Mac's CI. Reports for Gates A to C are on the archive branch, same path (see [The archive](#the-archive)). Gate D's report stays here.

- **Gate A, the SHARP runner and probe: built.** Ty's check on 11-24: the `desk-scan-1` receipt is VALID, 4 pass, `SCANNED_BOTH`. He judged way (b) good; the stop rule did not trigger. Sandbox CI (run 45306447923): every native app compiled, LocAI Shape included, and all 14 Swift-only test files passed. One failure: `v686-macos27-readiness.ts` counted three native apps, not four. Fixed in Gate B's first push.
- **Gate B, leftovers: built.** B5 was redone on 11-24 (below). Sandbox CI (run 45310354917, tip `1b6e7ff2`, covering A and B together): passed. Every native app built, the 14 Swift-only files passed, and the quick lane ran 229 files, all passing. It was ESCALATED only for the deleted `wakeTest.ts`, answered by the milestone run.
- **Gate C, Scan: built, passed by Ty's owner check.** Sandbox CI (run 45428927730 on `34634647`): typecheck, build, every native app, the 14 Swift-only files and 151 of 152 quick-lane files passed. The one failure was a test, not the code: it wrote two scan names that differ only in case, and macOS's file system treats them as one file. Fixed in Gate D's push.
- **Gate D, 3D copy and tickers: built, passed by Ty's owner check after the re-check fixes.** Sandbox CI: run 45432629186 on `a41746b6` passed, and ran the fixed Gate C test. The re-check fixes (run 45472779389 on `bf9e193a`) passed, including the Swift proof of the front-surface rule. A separate diagnostic run (45472779963, "NOT qualification") failed in its preflight only: the v6.8.8.1 test claims are not yet declared in `bench/planIntent.ts`. The declarations are added at the close, with the version bump; nothing in the code failed. The last fix push (run 45499848562 on `e4e639aa`) passed. The close's own push (version, notes, declarations, the archive move) is checked by the sandbox CI on the branch tip; its result is on the PR.

## Answers to questions

Every "Questions for Ty" in Gates A to D is here. Where Ty answered, it says so, with the date. Where he did not, the line reads **default kept**: the builder's default stays as built until he says otherwise. "Default kept" is not a yes.

### Gate A (Ty, 11-24)

1. The setup command: yes, `npm run sharp:setup` is added at the close.
2. Focal length: keep the default (Apple's, 30 mm equivalent).
3. The context copy (margin a quarter of the longer side, 1024 px, newest 8 objects): keep as built.
4. The background for way (a): moot. Scan never uses way (a).
5. Compute units: keep all.
6. Units of the files: keep metres.

### Gate B (Ty, 11-24)

1. B5's replacement line: **changed.** The replacement is undone (see B5's redo).
2. B6, a shown Apple answer is not redone when a late decision lands: keep as built.
3. B7, when the facts run starts from Qwen: keep as built.
4. B9, the 500 ms and 150 ms echo values: keep as built.
5. The v6.8.7.4 D4 question (`promiseReplaced` still replaces an unbacked "I'll get back to you later"): **default kept.** Ty's 11-24 rule was about B5; he did not say it covers D4.

### Gate C

1. A demonstrative desk turn waits for the typed decision: **default kept.**
2. "Use the Scan chip" is not said after a declined decision: **default kept.**
3. The Scan chip's hold time equals Lift's (1 s): **default kept.**
4. Voice scan works only in the hybrid modes (qwen-apple): **default kept.**

### Gate D

1. The tickers engage after `HOVER_MS` (150 ms): **default kept.**
2. Framing: the 3D copy fits the object's bounding sphere: **default kept.** The re-check fix tied the view to the photo, and Ty's re-check passed.
3. Measuring at the limit with the switch's made-up 700,000 shape: **default kept.**
4. Decimation: it is now 1 (Ty's re-check fix, 11-24), which replaces the 0.5 default. On the re-check the 3D copy ran at 100 frames a second. **Default kept** otherwise.

### Gate D, re-check questions

1. **The C key: answered by Ty. Removed.** It no longer starts a hand capture (last fix push).
2. The front-surface tolerance, 3% of depth: **default kept** (the re-check passed).
3. The canvas margin, 1.4 to 2.6 times the copy: **default kept** (the re-check passed).

## B5's redo

Apple's "Sure thing—I'll be right back!" to "Give me a second." came from an echo: her own "Give me a second." came back as Ty's turn. The echo work (F11, B9, F12) addresses that cause. The first B5 rewrote her promise into "I'm here; I haven't started anything." Ty does not want baked-in replies triggered by phrase matches, so on 11-24 it was undone. Her words are never rewritten for a promise. `NOTHING_STARTED` is removed. `promisesAction` only records: when she promises and nothing started, the turn's route gets `promiseNotStarted` ("Promised '<verb>'; nothing started on this turn."). The claim check (`NOTHING_DONE`) is unchanged. Ty's typed check showed the reply unchanged, so B5 passes.

## The camera limit

Tall objects, like the Iron Man (about 15"), cannot be captured from overhead: the overhead camera sees their top. Scan them lying down, face up, or held up. Nothing is built for it. The help text says so: "Scans work best with the object lying down, face up, or held up." Ty scanned the Iron Man lying face up, and it worked.

## What was built

**Gate A: the SHARP runner and probe**
- A fourth native app, LocAI Shape. It runs one scan and exits, so its memory is freed. It has no privacy permissions.
- It runs Apple's SHARP model on this Mac and writes a 3D copy as a `.ply` file in `.locai/tai/scans/`. Cancel keeps nothing.
- `npm run sharp:setup` (first `node scripts/sharp-setup.mjs`): copies the model from `~/sharp-test`, or downloads it at a pinned revision with every hash checked. LocAI itself never downloads it (house rule 5).
- The probe stage `desk-scan-1` ran both inputs and wrote the files for Ty's viewer.

**Gate B: leftovers**
- "Looking that up" is said once (B1). Cloud lanes' history lines read "Ty said: …" and "You replied: …" (B2). The routing datasets can carry a follow-up case (B3).
- The note's wording and header changed (B4). Her promise is recorded, never rewritten (B5, redone).
- A late decision that says about-Ty is read before Apple's caught answer escalates (B6). Qwen turns can start the model-facts run (B7).
- The wake-test leftovers are gone (B8). LocAI Voice sends the exact echo clock (B9). The doubled count of played samples is fixed (B10). Apple's own voices play on the capture engine when echo cancellation is on (B11).

**Gate C: Scan**
- The Desk Lab's hand-over to Apple goes inline up to 180 KB and by file above that (C1).
- A **Scan** chip on a selected object and a Scan button on a copy. Point and hold, or click (C2).
- "TIA, scan this" through Apple's typed decision (a new `scan` choice, router version 4). A failed decision or the keyword fallback never scans (C3).
- While it scans: the orb shows the magenta frame-and-sweep, the copy sweeps, one status line, Escape or ✕ cancels, one TIA Activity row per scan (C4).
- Scratch scans are deleted when the Desk Lab stops. **Keep** moves the scan into the object as `shape.ply`, with a header check and a 40 MB limit (C5).

**Gate D: the 3D copy and the tickers**
- Spark draws the 3D copy on the stage, inside the copy's own box. Grab, resize, shelf, shove and dismiss work as before (D1).
- One orientation state per copy. Yaw and pitch stop at ±45°; roll is free. A one-hand twist turns yaw; a two-hand turn turns roll. No Flip on a 3D copy (D2).
- Three tickers (yaw bar, pitch bar, roll wheel): point and slide, mouse and arrow keys. Outside the reach ring. They never reset (D3).
- One help paragraph (D4).
- Re-check fixes: every Gaussian kept after a front-surface trim that removes the white spray; the 3D copy lands on its photo; Pin the controls; Mini's orb morphs; the capture button gone; an error boundary so a missing package blanks only the 3D copy; the help line.

## Carried to v6.8.8.2 (the sleep framework and overall quality)

Each item names its cause from code. The builder verified items a to g against the code. Where a cause is "unconfirmed", it needs data from the failing rows, not more reading.

**a. Late typed decisions, the slower routing, and r51.**
- `decisionLate` is set when the typed decision loses the race against `DECISION_HOLD_MS` = 2500 ms (`src/utils/tai/brains/hybridBrain.ts:493`, `src/utils/tai/router/conversation.ts:18`). Conversational decisions already ran 2.07–2.36 s on 11-21.
- On a late decision the turn runs on a placeholder with no "needs fresh information". The late result is read only for the about-Ty line (`hybridBrain.ts:701–703`). So a late "needs fresh information" is never acted on: no lookup ran, and Apple answered from nothing (the invented date).
- The suspicion that Gate C's C3 schema change caused it is only partly supported.
  - The check-up's routing runs the dataset's own six-field schema, unchanged except its version number. C3's new `scan` choice is not in the check-up.
  - It is in live desk-on turns (the desk field is sent only while the Desk Lab runs). C3 also made a demonstrative desk turn wait for the decision.
- The check-up's quick set grew from 12 to 13 cases in Gate B (r61, a longer exchange input). So 11/13 is not directly comparable to 11-17, and the longer input may account for part of 1.0 → 1.2 s. Unmeasured.
- r51 ("what did I tell you about my favourite microphone", expected intent `memory`) ran under an unchanged schema and instructions. Most likely run-to-run variance of Apple's guided generation on a memory/small-talk borderline. Unconfirmed.

**b. Memory misses n7 and r5.**
- Gate B's B4 (the note's wording and header: `handoverNote.ts` `NOTE_GUIDANCE`, `persona.ts` `HANDOVER_HEADER`) is not on these checks' path. They run the noticer (`scripts/tai-store/noticer.mjs`, `scripts/tai-native/memory-evals.mjs`), whose instructions and datasets did not change since v6.8.8.
- n7: "I might look at some new speakers at some point." must not keep an invented Genelec fact. r5: "I've committed to writing one new song every month this year." must be kept and found by keyword recall (top 3).
- Most likely variance in Apple's keep/propose decision. The B4 suspicion is contradicted by the code path. Unconfirmed until the failing rows are read.

**c. "I heard you said: 'Stretch your legs'".**
- No fixed prompt section, persona or instruction contains "heard you said" or "Stretch your legs" (searched `src` and `scripts`). The sentence is the model's.
- The nearest producers are the `Ty said: "…"` frames: the catch-up lines (`src/utils/tai/brains/appleBrain.ts:173`), stored memories (`noticer.mjs:97`, `learner.ts:17`) and the note's recent-conversation lines.
- Suspicion: a stored line `Ty said: "Stretch your legs"` (or a trigger of that name) was echoed as heard. Unconfirmed.

**d. "(No information available…)".**
- No such string is in code; it is model text. The hand-up wording did not change this build (`router/conversation.ts` is not in the diff).
- The non-answer gate catches only the sentinels and a fixed wording list (`conversation.ts` about 121–140), so a parenthetical passes as an answer.
- Candidate: the "(none)" placeholders in the note and interrupt text (`handoverNote.ts:105–107`, `qwenResponder.ts:76`) copied as a style. Most probably on a late-decision turn with nothing to say (item a). Unconfirmed.

**e. The facts run: nobody is told at the end, and the browser is not shown.** Confirmed from code.
- `src/utils/tai/analyst/live.ts`: the run is started with `void preparePacketFor(...)` and only updates the card's store (`setPacketRun`; its only subscriber is `NewModelsSpace.tsx`). Nothing says it is done.
- The browser is not shown on the big stage because `liveWeb` (`live.ts:74–93`) never publishes an execution view. `BrowserLiveView` renders only for environment 'browser'. Compare `webLookup.ts:232`.

**f. Pocket's `slow-first-audio` on the first reply.**
- Decided in `scripts/locai-tai-services.mjs` about 588–602. The limit `firstAudioMs` is 1500 ms counted from the job's start, including any wait for the worker.
- The first reply had a warm or warming Pocket that gave no audio within 1.5 s. Likely its first synthesis after load; the receipt's `slowPhase` says which. Threshold confirmed; the first-reply cause unconfirmed.

**g. The 4.2 s settle wait (F10).**
- LocAI Voice holds a turn it closed on provisional words until the recognizer's final, the next turn, or the window `lateFinalWindowMs` = 4000 ms (`scripts/tai-native/Voice/BargeIn.swift:36`, 717–722). The page backs it with a 6000 ms cap (`src/utils/tai/appleSpeechAdapter.ts:54`).
- 4.2 s fits the 4 s window plus about 0.2 s. The `provisional-settle` record's `settledBy` says which.

**h. Everything already carried, still open.**
- The ChatGPT refusal: Apple declines "What can you tell me about the latest ChatGPT models?" under every router wording, so it goes to Qwen with no lookup.
- Apple flagging Ty's casual words as unsafe; the keyword fallback then answers.
- The cause of the old `afm3-permissive-profile` hang (RUN_TIMED_OUT at 90 s on `d41f15ae`).
- The later Hub build's list: `HUB_KNOWN_ISSUES_2026-11-19.md` (on the archive branch `archive/build-contracts-to-v6.8.8`, at `docs/build-contract/v6.8.7.5/`), Gemini's 404 counted as deleted, and `v6875-gate8` "planning the Hub refuses…". That test is in `KNOWN_FAILING` and fails wherever it runs.
- The memory note: the SHARP scan's 5 GB next to the loaded models made the Mac short on memory and hand tracking dipped to about 13 frames a second (Ty, 11-24). No fix.
- "Use the Scan chip" after a declined decision is not said (LocAI cannot know a declined turn asked for a scan without matching words).
- Voice scan works only in the hybrid conversation modes (qwen-apple).
- Pitch has no hand input; it is ticker-only. A 3D copy has no back side or Flip.
- Hand capture stays frozen. Hand-captured and kept copies are not scanned.
- Tall objects cannot be scanned from overhead (the camera limit).
- The Desk Lab correctives moved to the iPhone scan track (D1, D1R, D2 first values, U3 step 4) are closed as obsolete (Ty, 11-23).

## The archive

House rule 16. The branch `archive/build-contracts-to-v6.8.8.1` holds `docs/build-contract/v6.8.8/` and v6.8.8.1's superseded gate reports (`GATE_A.md`, `GATE_B.md`, `GATE_C.md`), at the commit before the move, byte for byte, at the same path. It is pushed before any file is removed.

This folder keeps `PLAN.md`, this page and `GATE_D.md`, the last gate report ([GATE_D](GATE_D.md), [PLAN](PLAN.md)).

To see a moved file, open the archive branch on GitHub and use the same path:
- GATE_A: on the archive branch, same path (`docs/build-contract/v6.8.8.1/GATE_A.md`).
- GATE_B: on the archive branch, same path (`docs/build-contract/v6.8.8.1/GATE_B.md`).
- GATE_C: on the archive branch, same path (`docs/build-contract/v6.8.8.1/GATE_C.md`).
- v6.8.8's plan, Amendment 1, gate reports and close report: on the archive branch, same path (`docs/build-contract/v6.8.8/`).

The older archive `archive/build-contracts-to-v6.8.8` still holds the build folders v6.8.6 to v6.8.7.5.

## Merge steps for Ty

One PR to `main`, opened at the close. Ty merges; no builder merges anything.

1. In GitHub Desktop, open the PR link and press **Merge**.
2. In GitHub Desktop, switch to `main` and press **Pull origin**.
3. Quit LocAI.
4. In Terminal, in the LocAI-Studio folder, run `npm install`. (This build added a package.)
5. Start LocAI again.

SHARP's model stays set up. Only if Scan says it is not installed: `npm run sharp:setup`.

The milestone grid runs only if Ty dispatches it. No builder does.
