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
- Tests retired with the orb-side code: TODO (builder fills from the test owner's report).

**How Ty sees it.** The preview attached to the Mini composer, not drifting or overlapping (Checkpoint 1, step 8).

## 6. The rail's Commands block

**What changed.** The rail's "Commands & examples" block (`LabComposerHelp`) repeated the composer's "/" menu. It is replaced by one line and a **Commands** pill. The pill opens the list in a popover, with "Refresh destination names" inside it. Picking a command fills the composer, closes the popover, and sends nothing. The popover is placed on the app shell, so the rail's glass does not trap it.

**No separate mock-up.** [S] This follows the locked reference. Ty sees it at Checkpoint 1 and can ask for a mock-up.

## 7. Small truths

- The decision's `factsMs` now reaches the turn record (`router.ts`, `hybridBrain.ts`) and the turns export. JSON: `route.factsMs`. CSV: `route.decideMs` and `route.factsMs` (`telemetry.mjs`).
- The stale comment in `cloudLane.ts` is fixed. A picture Ty confirmed may go to Apple's private cloud, never to MacGPT, the Hub or a Roundtable.

## Retired tests (rule 19)

TODO (builder fills from the test owner's report): the orb-side preview test cases retired in item 5, and any pinned to the old wording, `RETRY_LIMIT`, or the "Qwen" default label.

## CI

TODO (read CI on the pushed commit and fill in).

## Questions for Ty

1. Please export the 11-29 check-up run's memory skill rows: Check-up > Skills > Export this run. Send them to the planner. They hold the `actual` strings for n1, n2, r4 and r5, so the planner can name the cause. No fix was made blind.
