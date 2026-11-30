Checkpoint 1 is in GATE_A.md (one list for both gates).

# v6.8.8.4 Gate B - TIA tells the truth about herself: built

**Status: built on Linux, not proven on Ty's Mac.** Nothing here was run against the real voice, the real Apple cloud or the real screen. Ty sees items 1 to 6 at Checkpoint 1. Counts only below; no speech text is kept here (house rule 1).

## 1. Memory does not learn from speech the voice layer was unsure of

**What changed.** A turn of Ty's can now carry one of four "unsure" reasons. A turn with a reason is never offered to the noticer, never put in the handover note, and never learned from live. The reasons are set from the page's own fields, from LocAI Voice's report. Never from the words.

| Reason | Where it is set |
|---|---|
| `closed-while-voiced` | `closedWhileVoiced` on LocAI Voice's final (`appleSpeechAdapter.ts`, the turn's close) |
| `held-during-playback` | the turn's partials were held while she was playing a reply (`partialFacts.held`) |
| `overlapping-audio` | a new turn whose audio starts inside the previous turn's audio AND whose first words repeat that turn's last words; also the part of a late revision that is re-reported audio |
| `suppressed-words` | words joined from speech LocAI Voice suppressed (`appleSpeechAdapter.ts`, the suppressed join) |

- The reason rides on the turn's `voiceTiming.unsure`. `observer.ts` reads it with `unsureOf`; `locai-tai-services.mjs` passes it on (`UNSURE_TURNS`); `noticer.mjs` drops the turn.
- Near-identical sentences in one session are kept once (`nearDuplicate`).
- `memory-1` now shows each exclusion as a count: `droppedHeldDuringPlayback`, `droppedSuppressedWords`, `droppedOverlappingAudio`, `droppedClosedWhileVoiced`, `droppedNearDuplicate`.
- Live lessons also skip unsure turns. They wait `SPOKEN_TURN_SETTLE_MS` (6 s, was 9 s for capped turns only) and read the turn as it then stands.

**How Ty sees it.** The TV-and-garbled-join case from 11-29: Memory shows a fact once, and nothing from the TV. The handover note's "In progress" does not carry it. That is step 7 at Checkpoint 1.

**n1, n2, r4 (and r5): not fixed, on purpose.** The check-up CSV has no expected or actual column, so the cause could not be named from the container. What each case asks:
- n1: small talk. Nothing should be kept.
- n2: a one-off conversion. Nothing should be kept.
- r4: a decision about recording at home. It should be kept and found again.
- r5: a monthly songwriting commitment. It is the flaky one: 5 of 9 across stored runs. n1, n2 and r4 passed 9 of 10.

The stored run's `actual` strings are on Ty's Mac. The noticer changes read only voice fields. The check-up's memory dataset turns do not carry them. So those skills cannot get worse from this change. No fix was made blind. The ask is under "Questions for Ty".

## 2. Practice

**Receipt.** The receipt's `detail` was not available to the builder. It was posted to issue #101 from Ty's Mac. The fix rests on the planner's recomputation of the four seeds.

**The two causes.**
1. Two runs stopped on a page with exactly one candidate button, and the model's pick was not accepted ("Review booking" wanted, "See the total" offered; "Search" wanted, "Show spaces" offered).
2. `RETRY_LIMIT` was 2. With it, three of four renaming seeds could not pass at all.

**What changed.**
- **Single-candidate rule** (`practice-run.mjs`): when the page has exactly one valid control of the step's role (and, for a row's button, it is the trip's own row), the host takes it. No model call.
- **Sleep's proposal prompt now names a single-candidate pick.** It says the page's only such control was taken, instead of "nothing matched".
- **`RETRY_LIMIT` is removed** (`sleepPractice.mjs`). A host-validated pick is the loop working, not a failure.
- **Passed means completed.** `passed = r.completed`. A fully renamed site can now pass.
- A run that passed but needed picks is still offered to the private cloud for one playbook change. The change is kept only if it makes that run cheaper (fewer steps plus picks) and the held-out runs do not get worse.
- **New metrics in `practice-1`:** `picksAccepted`, `picksSingle`, `picksNone`, `picksErrored`, `picksRefused`; for a run that stopped, `runNFailedStep` and `runNFailedPageCode` (1 search, 2 results, 3 options, 4 review, 5 confirm, 6 signin, 0 unknown).

**How Ty sees it.** He reruns `practice-1` at Checkpoint 1 (step 6 in GATE_A.md). The receipt now says how every pick ended and where a stopped run stopped.

## 3. The brain label

**What changed.** A deep turn that ends before the deep seat reports was shown as "Qwen". No seat recorded now means no brain shown.
- `deepBrainOf` returns nothing instead of Qwen; `deepLabelOf` returns nothing (`deepBrainNames.ts`).
- Only a Qwen-only session's turns fall back to "Qwen" (`conversationBrains.ts`, from the turn's source).
- The turns view names such a turn "Deep brain (not recorded)" (`turnsView.ts`).
- The session export's turn telemetry line prints the brain's name, as Conversations shows it, not the old enum (`sessionEvidence.ts`). Older records without a name still print the old word.

**How Ty sees it.** The Conversations row's brain label (Checkpoint 1, step 8). A cut-short private-cloud turn no longer says "Qwen".

## 4. The private-cloud lines

**What changed.**
- One wording for Apple's state, in one place (`APPLE_STATE_WORDS`, `pccQuota.ts`): **plenty left / running low / used up**. The chip, Health, the Routing tab and the day's line all use it. Before: "approaching the limit", "below the limit", "limit reached".
- The day's calls in three buckets: conversation, check-ups and probes, sleep (`locai-pcc-service.mjs`, `pccServe.ts`). A check-up, probe or test call is no longer counted as conversation. An older launcher without the new count simply omits that part.
- "limits not learned yet" is now: "Apple has not changed its state on any day LocAI has counted, so how many calls fit is not known yet".
- The "The start-up check answered." line is gone once `fm serve` answers (`pccServe.ts`).

**How Ty sees it.** The private-cloud line (Checkpoint 1, step 8).

## 5. The transcript preview

**What changed.** The preview is now the top of the Mini composer's own stack. It is placed with the composer and never from the orb.
- New: `useFreshPreview` and `MiniPreview` (`TaiMiniConversation.tsx`); `TaiCompanion.tsx` places the stack. It fades 8 s after the last change, and stays while she speaks.
- Removed: the orb-side `.tai-bubble`, its per-frame placement and its fade code in `TaiDelivery.tsx`. `BUBBLE_W` and `BUBBLE_GAP` became `DRAWER_W` and `DRAWER_GAP`; `miniPlacement` now returns only the pill and the drawer.
- Tests retired with the orb-side code: see "Retired tests" below.

**How Ty sees it.** The preview attached to the Mini composer, not drifting or overlapping (Checkpoint 1, step 8).

## 6. The rail's Commands block

**What changed.** The rail's "Commands & examples" block (`LabComposerHelp`) repeated the composer's "/" menu. It is replaced by one line and a **Commands** pill. The pill opens the list in a popover, with "Refresh destination names" inside it. Picking a command fills the composer, closes the popover, and sends nothing. The popover is placed on the app shell, so the rail's glass does not trap it.

**No separate mock-up.** [S] This follows the locked reference. Ty sees it at Checkpoint 1 and can ask for a mock-up.

## 7. Small truths

- The decision's `factsMs` now reaches the turn record (`router.ts`, `hybridBrain.ts`) and the turns export. JSON: `route.factsMs`. CSV: `route.decideMs` and `route.factsMs` (`telemetry.mjs`).
- The stale comment in `cloudLane.ts` is fixed. A picture Ty confirmed may go to Apple's private cloud, never to MacGPT, the Hub or a Roundtable.

## Retired tests (rule 19)

From the test owner's report. Full list in `docs/TEST_DISPOSITION.md`.
- **Orb-side preview:** `v6882.e2.the_bubble_takes_the_side` is now `v6884.b5.the_drawer_takes…`; the bubble block of `v6882.e1` is now "no bubble" plus the preview tests; `v6882.u4.the_bubble_opens…` is now `v6884.b5.the_preview_in_the_composer_stack_opens_the_conversation_and_fades`.
- **`RETRY_LIMIT`:** the `RETRY_LIMIT` and too-many-retries cases (`sleepPractice.test.mjs`) became picks and no-fewer-picks cases. The twin cases "pick not on the page" and "wrong lot's row button" became decoy controls and the single-pick case. The practice-1 `PICKS_FAIL` twin case became "all four renaming seeds pass, with picks counted".
- **Old words:** quota words rewritten in `v6883-gate-b.tsx`, `v6882-gate-a.ts`, `v6883-gate-e.ts`, `locai-pcc-service.test.mjs`. The "Qwen" default label rewritten in `v6882-gate-f.ts`, `v6883-gate-c.ts` and `tai-session-evidence.ts` (now expects "r1 · cut off by barge-in"). `factsMs` cases added in `v6883-corrective-g4.ts` and `feels-fast.test.mjs`. Near-duplicate fixtures changed in `gate-e-memory.test.mjs` and `v6873-memory-tiers.ts`.
- **New:** `v6884-gate-b-truth.ts`, `v6884-gate-b-commands.tsx`, `v6884-gate-b-preview.tsx`, `noticer-unsure.test.mjs`.
- **Four memory tests** failed first on Gate A's spoken-turn settle wait and were rewritten (see GATE_A.md).
- All other Gate B files pass. Typecheck and design lint pass. Preflight passes after registration.

## Known limits (tests)

- `runNFailedStep` and `runNFailedPageCode` have no automated test, because the twin never fails a run.
- Focus returning after a command is picked is not testable in the DOM stand-in.
- `NEAR_DUPLICATE` at 0.72 treats two sentences that differ only by a number as the same.

## CI

Sandbox CI run 46325283682 on bb86c843 failed: 9 quick-lane files and `tai-ambient.ts` in the Swift step. Causes and fixes:
  - (a) Production: the one rule's window did not end when her reply finished sounding. Her short question "Which camera?" had his answer joined to his previous turn. Ambient wake-word turns were also joined to each other. Now her finished reply ends the window, and only conversation turns join.
  - (b) Production: the Insights "Asked again within 30 seconds" tile now names the deep seat "Deep brain".
  - (c) Tests pinned to the old behaviour were rewritten under rule 19. The voice picker and the Apple bridge wait past `CONTINUATION_MS` before a second sentence, and the bridge adds a joined-redirect case. The label fixtures record the deep seat. The host-lifecycle test allows the preview stack; its old failure message dumped the whole tree and the process was OOM-killed.
  - Run 46333369971 on 6e245872: green (job `sandbox-ci` success). Receipt VALID: 7 pass, 0 fail, 2 not run. Quick lane: 322 files, 322 passed, 0 failed, 2 escalations (verdict ESCALATED, code E1), 10 deferred. Swift step: 15 files, 15 passed. Not run: `evals-package-build` (NEEDS_FULL_XCODE, runs in Ty's check-up probe) and the quick lane's ESCALATED verdict. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46333369971.
  - The earlier run for the A1 commit a0f19c28 (46319086053) passed.

## Questions for Ty

1. Please export the 11-29 check-up run's memory skill rows: Check-up > Skills > Export this run. Send them to the planner. They hold the `actual` strings for n1, n2, r4 and r5, so the planner can name the cause. No fix was made blind.
2. Registration of Gate B's three new test files was done by the builder with your approval (11-29), after the permission classifier blocked a subagent's edit.
