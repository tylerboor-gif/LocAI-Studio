# LocAI v6.8.8 build plan: LOCKED by Ty, 2026-11-19

**Ty locked this plan on 2026-11-19.** The build starts from `main` once v6.8.7.5 (pull request #114) is merged; no builder starts before that. The roadmap between v6.8.8 and v6.9 is not drawn up and does not need to be for this build. Ty still decides when each block's kickoff goes to a builder.

Read with `LocAI_PLANNER_HANDOFF_2026-11-19.md` and `LocAI_HUB_KNOWN_ISSUES_2026-11-19.md` (committed in the v6.8.7.5 close as `docs/build-contract/v6.8.7.5/HUB_KNOWN_ISSUES_2026-11-19.md`). Item numbers below such as "issue 31" refer to that file. Guidance, not contract. Verify in code before building.

**Amended in place on 2026-11-19, after v6.8.7.5's checkpoints ran.** What changed: the checkpoint results are in; Gate 0 is rewritten to Ty's rule (Hub items in this build are cosmetic only); self-build leaves this build; Blocks T, U, A and H and the checkpoint list carry today's findings. Block D is unchanged.

## What the v6.8.7.5 checkpoints showed (2026-11-19)

- **Checkpoint 3, ticket to draft pull request: not passed.** Planning now works (one call, $0.0075). The publishing grant was refused before any macOS dialog. No provider sandbox, macOS dialog or GitHub write has run for real. Faults and causes: issues 10 to 21.
- **Checkpoint 4, TAI at the controls: passed on its main bar.** By voice the assistant started a job, it was planned inside both limits, the assistant pressed Go, the crew built and checked a countdown page, and Ty accepted it, for $0.16. The switched-off refusal passed. A relayed crew question was not exercised.
- **Lag:** present only while a Hub job runs. This was the first time TAI and the Hub ran together, which made the stutter more noticeable. Receipt: at most 5 launcher connections held, longest launcher wait 659 ms.
- **Two crashes reached Ty's Mac** that tests and the sandbox CI passed, because nothing loads the whole app in a real browser first.

## The build in one line

v6.8.8 is the big candidate that the smaller builds before v6.9 dial in. It is TAI-centric: the assistant becomes TIA, gets more useful and less annoying, and starts proposing and preparing work. Ty wants the Desk Lab done first because it is the most fun to verify.

Pace: fewer, bigger builds. Gates sized so a fresh session finishes one without a stop rule.

## What is decided, and what is not

Decided by Ty:
- The system is TAI ("Ty's Assistive, soon Autonomous, Intelligence"); the assistant is TIA ("she"), with a female Pocket voice. Sharing a name with his assistant caused too many avoidable problems. One persona record; feature and place names keep TAI; "Hey TIA", probed first; spaces slated for consolidation are skipped. Until this build lands, every surface still says TAI, he and him.
- **Hub work in this build is cosmetic only (2026-11-19).** Self-build is not patched here. Ty will not run a self-build or a ticket job again until a later build takes the Hub on in full, starting from an analysis of the failures and a design for a working path.
- After Gate 0, the Desk Lab is still built first.
- Desk Lab first. The replica becomes a turntable built by guided capture. **A true 3D model is out of scope.**
- Keep point to select, keep pointing to lift, and the gestures; only motor fine-tuning there.
- The model-integration workflow is reworked here: TIA prepares the packet with her free web lookup; integration runs as an ordinary Hub job ending in a draft PR. **Changed by the 2026-11-19 decision above:** the half that ends in a draft PR is the ticket path, which is out of this build. Ty confirmed at lock: fine, as long as TIA can prepare the packet. See Block H.
- No trigger-phrase lists, no per-job presets, nothing bolted on, nothing built for a niche example.
- Correctives left over from v6.8.7.5 go into Gate 0 of this build, within the cosmetic-only rule for the Hub.

- **Confirmed at lock:** Block H is held; TIA still prepares the model-integration packet (Block A). The WebSocket move waits for the later Hub build; Gate 0 only adds a measurement of screen freezes. The first builder builds from `main`.
- **Blocks and order at lock:** Gate 0, then D (Desk Lab), T, U, A, in the order written. Ty may reorder T, U and A before each is briefed.

Not decided:
- The build's name (Ty names builds).
- His wider list of gaps before v6.9, and the smaller builds that follow. Not needed to build v6.8.8.

## Gate 0: what v6.8.7.5 leaves behind (Opus)

Rewritten 2026-11-19 from the checkpoint results. Ty's rule: Hub items here are cosmetic only. Each item is confirmed in code, with its cause named, before it is briefed.

### Hub, cosmetic

1. **"Needs you" in the sticky row shows only the open job's item** (issue 31). Today it lists every job that needs Ty.
2. **A job card in the Active list turns yellow when that job needs Ty** (issue 32).
3. **The Hub spend chip in the right settings rail shows $0.00** while the job has spend settled (issue 33). Cause not named yet.
4. **"Review success criteria" on a blocker opens a popover with nothing to press** (issue 11). It should open the Checks sheet or hold the checkboxes itself.
5. **The old Mission Control draft cockpit flashes on first navigation to the Hub** while the wallets hydrate (issue 29). Cosmetic part only: show a plain loading state in place of the old cockpit. The hydration lag itself is GitHub #53, has no viable fix yet, and is not in this gate.
6. **A file removed from the box after planning keeps its name in the brief** (issue 43).

### The assistant and the Hub together, found at Checkpoint 4

7. **An untrue line** (issue 61). While the Lead was still planning, the assistant said the job was "waiting on you: the job needs setting up". Nothing was waiting on Ty. House rule 4.
8. **The job's name is the request cut off mid-phrase, and the assistant reads the whole name aloud in every update** (issue 62). Her updates ran 8 to 13 seconds each.
9. **The routing wait from Gate 8, now measured (recorded here; the fix is built in Block U, not in Gate 0).** The routing decision took 2,306 ms. First sound came about 3.5 seconds after the turn closed with the Hub off and about 7.4 with it on. It applies to every unrecognised local turn. If this is fixed, turns that plainly are not Hub requests skip the decision, without a phrase list. Block U item 2 covers the wider first-reply delay; do not fix the same thing twice.
10. **The `hub-tai` probe's own numbers are wrong** (issues 66 and 67): it counts her later job updates as replies (reporting 82 seconds), and it reports the estimate with the job's spend added.
11. **Mini TAI keeps a "1" badge after the job was accepted** (issue 71). Find what it counts first.

### Truth and money

12. **Gemini deletes** (issue 51). Google's API description lists no delete for a stored interaction. Wherever LocAI says what Gemini keeps, it must not promise a delete it cannot perform.
13. **The Claude cache-read rate** priced at $0.20 per million against Anthropic's $0.10 (issue 52).

### Building and testing

14. **A browser boot check** (issue 37). Before a push, the built app is opened in headless Chrome and every space is visited; any render failure fails the check. It runs in the builders' Linux container and needs no Mac. Both launch-level crashes in v6.8.7.5 would have been caught by it. Planner's recommendation; this is test tooling, not Hub work.
15. **The quick lane.** It has never finished inside its 240-second budget in ten gates. Decide what a pre-push verdict should be, so a builder can get one.

### Small, if there is room

16. Luna missing from check-up speeds (issue 45). Alibaba left out of the new-model check (issue 48).

### Measurement only

17. **Screen freezes during a Hub job.** Ty's lag appears only while a Hub job runs and is worst when TAI is in use at the same time. Add a count and the longest duration of screen freezes (long tasks on the page) to the numbers the Hub and TAI probe rows already carry, never judged. No behaviour change.

**Decided at lock: the WebSocket move is not in this build.** The v6.8.7.5 rule for making it was met (a 659 ms launcher stall against 500 ms), but it is plumbing under voice events and the polls, it is not cosmetic, and nothing yet shows it would cure the stutter. It waits for the later Hub build, which starts from item 17's numbers.

### Moved out of this build, to the later Hub build

Everything about self-build and ticket jobs: the checker that cannot read a copy of LocAI (issues 10 and 12); the copy being made from the working folder, which is also why files not in git were in the pack headed to a provider (issues 13 and 15); one sentence for about ten refusals (issue 14); enrolment before the grant (issue 16); checks run on a partial pack (issue 17); the consent sheet's lane wording and pack total (issues 18 and 19); the Implementer's limit disagreeing with the job's (issue 20); no read-only checker and no restage on a ticket job (issues 22 and 23); the one box unable to start a repository job (issue 24); the plan-check's window (issue 25); Antigravity as a lane (issue 26). Also held for that build: behaviour checks that only assert elements exist (issue 63); the 101-second script-writing call (issue 64); reservations far above real cost (issue 65); the Governor lens for second opinions (issue 44).

Do not let Gate 0 swallow the build. Anything that is not cosmetic, a truth or money matter, or test tooling can move to a later gate.

## Block D: the Desk Lab (first, by Ty's choice)

### What the code has (read on the v6.8.7.5 branch, 2026-11-18)

- `src/utils/tai/senses/replicaStage.ts` (`ReplicaStage`): a replica has `front`, optional `back`, and `sides` (at most `SIDES_MAX` = 4, offered for `SIDES_WINDOW_MS` = 30 s after a pick-up, and only when lifted by pick-up). `replicaViews` orders front, sides, back.
- `scripts/tai-native/Senses/DeskVision.swift` `deskFindSide`: crops around the holding hand, runs Apple's foreground instance mask on that crop, then `deskSideCut` (`DeskMemory.swift`) keeps the instances that reach into the grip, minus the hand's own pixels (capsules from the hand pose), and accepts the view only if its area fits a band sized from the object at rest.
- Coaching lines exist for each failure (`SIDE_REASON_LINES`): only-hand, too-small, sliver, crop-too-small, too-big, no-foreground, no-mask.
- A close-up camera (his iPhone) can be chosen and kept warm.
- `replicaGestures.ts`: an in-plane twist and a front/back flip. No turning in space.

### What the receipts say (issue #101, stage `desk-2`, part `desk2-sides`)

One run: 26 tried, 0 added; no-foreground 23, too-big 3. A later run: 26 tried, 1 added. The cause behind "no-foreground" has never been named. Candidates: Apple's mask treats hand and object as one instance, so subtracting the hand removes both; the crop around the hand is too tight; the object is not salient at that distance; the area band rejects an object held close to the camera.

So this block starts by measuring. Building the turntable on a cut-out that fails 25 times in 26 would repeat a mistake from the last build.

### D0. Measure first (Opus, short; no behaviour change)

1. Say from the code exactly what decides "no-foreground" and "too-big".
2. A measurement mode for a held object, off by default, one numbers-only row per attempt: instances found in the crop and in the whole frame; how many reach the grip; the share of the largest that the hand capsules cover; kept area against area at rest; crop size against frame size. Then the same attempt cut a second way: Apple's person mask to subtract the hand, and the whole frame in place of the crop. For each way: would the view have been kept, and why not.
3. Probe stage `desk-3`, part `capture-measure`: Ty holds up three objects and turns each. One instruction, one "y". Receipt: attempts, reason counts and medians, per cutting way, for the desk camera and the close-up camera if chosen.
4. List, with exact commands, the probe parts that never ran on his Mac: the three `desk-1` steps and `pickup-b`.

**Checkpoint D0** (about 10 minutes, no spend). The planner reads the receipt and names the cause before D1 is briefed.

### D1. Guided capture and the turntable (Fable)

Built on whichever cut-out D0 shows works.
1. **Guided capture.** After any lift (pick-up, point-and-hold, or button), the expanded replica offers to see more. Prompts one at a time, with coaching from the failure reasons: raise it to the camera; turn it slowly one way, all the way round; turn it over. A view is kept when it is sharp enough, big enough, mostly not hand, and different enough from the last kept view. State each threshold and the maximum number of views.
2. **The turntable.** Kept views in capture order. The rotate gesture steps through them; the flip gesture goes to the turned-over set. The stage shows how many views and which one. Works with the mouse too.
3. **Saved with the object.** A kept object keeps its turntable. State the size cap per object and what is dropped first.
4. **She looks at the view that is showing**, not always the front.
5. The old "more sides" path is removed, not left beside the new one (`SIDES_MAX`, `SIDES_WINDOW_MS`, `openSides`, `closeSides`, the "more sides" line).
6. Probe stage `desk-3`, parts `capture` (views kept per object, reasons for those not kept, time taken) and `turntable` (steps through every view by gesture; restored from a kept object).

**Checkpoint D1** (about 10 minutes, no spend): three objects captured and turned.

### D2. Desk debt (Opus), each with its cause named first

Guided capture retires two old items ("more sides" adds nothing; extra sides are not saved). The rest:
- Selecting by pointing: 1 of 3.
- "Where do I start?" and name suggestions: unproven on his Mac.
- An object across the edge is never outlined.
- Mini TAI's fallback spot ignores the controls; and Mini TAI's jump to a "safe spot", which Ty saw as flicker while an artifact was open.
- Hand-over with no conversation needs Qwen loaded.
- Desk routing: "What is this?" and "Where do I start?" get no desk decision with the Desk Lab live (the grid's known failure).
- Motor fine-tuning of the gestures, from the numbers the `desk-1` steps and `pickup-b` return in D0.

Ends with the `desk-2` stage re-run.

### Working rules for this block

- Pictures and views never leave the Mac and never enter git or a receipt. Receipts are numbers and codes.
- Desk Lab, Senses and probe files only.
- If v6.8.7.5 is not yet merged when this starts, branch from its tip, and tell Ty his Mac must be on this branch for these probes and back on the other for that build's checks. If it is merged, branch from `main`.

## Block T: TIA (scope locked; gate detail written when briefed)

- One persona record: written name, spoken name, pronoun, voice. Every surface reads it.
- The rule for words: a place, setting or feature keeps TAI; anything she says, hears, sees or does reads TIA.
- Wake phrase "Hey TIA", probed on his Mac before it replaces "Hey TAI". The rules in `src/utils/tai/acceptance.ts` that exist only to tell "TAI" from "Ty" can retire if the probe is clean.
- **Voices, settled by the planner on 2026-11-19 (replaces "add a voice from a clip; verify the weights first").**
  - Checked on Ty's Mac: `~/locai-pocket/pocket-voices.json` has `voiceCloning: false`, pocket-tts 4.0.1, nine voices; the only weights on disk are `kyutai/pocket-tts-without-voice-cloning`. So his install cannot clone from a clip today.
  - Kyutai's README lists 21 English preset voices, which are precomputed and work on the open weights. LocAI offers nine of them (paul, charles, jean, michael, jane, anna, eve, mary, vera). The other twelve: alba, azelma, bill_boerst, caro_davy, cosette, eponine, fantine, george, javert, marius, peter_yearsley, stuart_bell.
  - **Ty's decision: door 1 first.** Widen the picker to all 21 English presets, each with an audition, so he can choose TIA's voice. Before this is briefed the planner confirms each new voice's licence from `kyutai/tts-voices` and that pocket-tts 4.0.1 serves each name; the builder is given those as facts. Note the roster lives in two places: `POCKET_VOICE_PACK` in `scripts/locai-pocket-service.mjs`, and the manifest written by Ty's own voice setup script, which is not in the repo.
  - **Door 2, only if no preset suits him:** clone from a clip. It needs the gated `kyutai/pocket-tts` weights (accept Kyutai's terms on Hugging Face, an access token, a download), the manifest's `voiceCloning` flag set true, and an "add a voice" control. Kyutai's terms forbid cloning a voice without that person's consent. Not built unless Ty asks.
- Size, measured on 2026-11-18: about 2,060 lines in 350 files under `src` mention TAI; about 100 pair it with he, him or his. Skip spaces slated for consolidation.
- Gate 8 added no new "he" sentences; it was told to write without a pronoun.
- Added 2026-11-19: the Pocket voice in use at Checkpoint 4 was Vera. Ty has not said that is his pick for TIA.
- Added 2026-11-19: TAI › Apple Cloud has two switches drawn in two different styles: "Apple Cloud", and "Let TAI use Apple's private cloud when he needs to" (issue 70). Ty wants parity with the other toggles and reads the second as redundant. They do differ (available on "think harder" versus reaching for it unasked), so one three-way control would cover both: Off, When I say "think harder", When she decides. Chips or a segmented control, not a dropdown. The text there also says "he" and "himself".

## Block U: more useful, less annoying (scope locked; gate detail written when briefed)

From his transcript `tai-mwmdukxo-m5tczu` (2026-11-18):
1. A question split in two by a pause; the second half alone was treated as a light remark and answered "Nope, nothing about GPT 6.2 anywhere. Confirmed." by the Apple model, with no search. A continued turn must be judged as the joined sentence, and the light lane must not answer what is online or current.
2. About 15 seconds from the end of his sentence to her first sound (routing 2.2 s, cold Qwen prompt 5.1 s, first text at 11.4 s).
3. Claimed abilities ("I'll switch to a neutral, clear tone"); "Confirmed." tacked onto replies.
Plus whatever the Gate 8 routing wait adds, if Gate 0 does not settle it. Measured on 2026-11-19: 2,306 ms per unrecognised turn (Gate 0 item 9).

Added 2026-11-19:
4. Mini TAI shows "Simulation · completed" and "Stop simulation" while the assistant is doing real work (issue 69). The text is left over from the first Hands build. Keep the spot and use it to relay what she is actually doing.
5. Her spoken job updates are long because each one reads the full job name (Gate 0 item 8 fixes the name; the updates themselves should still be short).

## Block A: TIA as analyst, and packets (scope locked; gate detail written when briefed)

- She reads GitHub and job history in downtime and proposes clean-up jobs: issues already addressed, housekeeping. Through packs, the same format the Hub uses. Proposals wait for Ty; she starts nothing outside her limits.
- She prepares model-integration packets with her web lookup, which is free (WebKit). Every field carries its source link. Price stays unresolved until Ty confirms. Small models misread tables; design for that.
- These are examples of one ability, not features of their own.
- Added 2026-11-19: proposals and packets do not depend on self-build, so this block stands. What a proposal can lead to changes: an ordinary Hub job (the kind that passed Checkpoint 4) is available; a ticket job ending in a draft PR is not, until the later Hub build.

## Block H: the Hub (held; not in this build)

- Model integration as an ordinary Hub job that ends in a draft PR, replacing the current packet form. Ty likes the form's presentation and dislikes filling it in and jumping between spaces.
- Context discipline as a standing rule: every tool result bounded, every paid step priced from the real request, workers search before they read.
- GPT-6.2 Astra and Sol and Gemini 4 Neon are the natural first integrations.
- Depends on Checkpoint 3. If the ticket path has not produced a draft PR, fix that first.

**Amended 2026-11-19, confirmed by Ty at lock: this block is held.** Checkpoint 3 did not pass, and Ty has ruled that Hub work in this build is cosmetic only and that he will not run a ticket job until a later build. So model integration as a Hub job ending in a draft PR cannot be built or proven here. The three bullets above move to the later Hub build with the rest of self-build. What remains in v6.8.8 is the packet half in Block A, and the cosmetic Hub items in Gate 0. New models (GPT-6.2 Astra, GPT-6.2 Sol, Gemini 4 Neon) therefore stay detected and not integrated through this build, unless Ty wants them integrated the old way by a builder.

## Separate small item

An Auto mode / Dynamic Profiles trial.

## Checkpoints, as currently imagined

- D0: three objects held up, measured.
- D1: three objects captured and turned.
- T: "Hey TIA" wakes her reliably; she speaks as TIA everywhere he looks.
- U: the three transcript faults do not recur in a short scripted conversation.
- A: she proposes one real clean-up, and prepares one model-integration packet with a source link on every field.
- H: held with Block H (amended 2026-11-19). "One new model goes from New models to a draft PR" belongs to the later Hub build.
- Gate 0 (added 2026-11-19): a short owner check of the cosmetic Hub items on screen, and one small job started by voice to hear that the untrue line and the long job name are gone. A few cents.

## Out of scope

- A true 3D model of a desk object, and the projected, holdable version.
- The projected interactive workspace (waiting on the projector).
- Appification.
- Consolidating spaces and the v6.9 home layout.
- Added 2026-11-19: self-build, ticket jobs, the remote lane and the publisher. No fixes, and no runs by Ty, until the later Hub build.
- Added 2026-11-19: any Hub work that is not cosmetic.
