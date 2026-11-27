# v6.8.8.2 Gate S: Sleep (why six passes changed nothing, two brains, a probe first)

**Status.** Built on Linux, not yet released. NOT RELEASED · NOT QUALIFIED. Nothing here is proven on Ty's Mac: what a night changes, the private cloud's calls and the recall fit are Mac-only. Tests: `scripts/tai-store/sleep*.test.mjs`, `sleep-learn-pass.test.mjs`, `scripts/probe/sleep-1.test.mjs` (S6), plus the touched mounted-UI suite.

## What Ty's Mac showed (11-25 13:54 to 11-26 09:55)

Six passes, four hours apart, all finished, none yielded, 0 changes. The 0-step passes ran before D4 to D7 existed. The 2-step passes planned only the fit and the watch. `state.json` `lastMined` read turns 0, candidates 0. The fit read used 4, unused 10, minScore null.

## Causes, named from code

- **(a) A four-hour slice.** Mining asked for turns "since the last pass" (`since: st.minedUpTo`), so each pass saw only its own four hours. Now a rolling window (S1).
- **(b) Bars too high.** A pin needs 5 Apple-answered turns and 30% friction (`sleepLearn.mjs:18` MINE); lessons came from three shapes only.
- **(c) Blind to F1's failures.** `frictionOf` could not see the offer, lookup, follow-up, deep-declined, repeated-line, guardrail and tool signals (S2).
- **(d) The deep brain wrote nothing.** D2 was not built (S3).
- **(e) Found while building.** `SCREEN_SCHEMA` (`sleep.mjs:152`) used `type` where LocAI Senses reads `kind` (`AppleModelModule.swift:459`), so the AFM pair screen never had a valid schema.
- **(f) Ty's review (S2b).** `replayPin`'s fast-lane veto blocked exactly the pins `mineFriction` proposes and reported a fake replay. `frictionOf` read `route.answeredBy`, which is undefined (the recorder keeps it beside the route). Every lesson re-ran the 61-case "before" side (122 calls each).

## S0. Probe stage `sleep-1` (dry run)

`scripts/probe/probes/sleep1-dry-run.mjs`, registered in `scripts/probe/probe-list.json`. It reads launcher `GET /tai/sleep/dry-run` (`sleep.mjs:569` `dryRun`, route at line 613), which plans as a pass would and applies nothing. Counts and settings only: no memory text, turn text or ids. It counts:
- memories: live, retired, by tier, source, kind; retired by source.
- turns: last day and last 7 days, by mode, tier, answeredBy; `deepTurns` and `deepWithMemory`.
- friction: signals, seen, remedies, signalsNewOnly, new vs old records and their signals.
- consolidation steps by kind; candidates by kind, skipped, draftable, misses (intents that missed a pin's bars).
- fit: used, unused, minScore, basis, needed (`FIT.minUsed`).
- private cloud: reachable, Apple quota state, mayWrite and why, calls left, per night.
- windowDays and the last 10 passes (steps, changes, yields, brains, candidates, kept).

Run: `npm run probe -- --stage sleep-1 --sha <sha>`, before and after a night.

## S1. Rolling 7 days, `tried`, caps

- `MINE_WINDOW_DAYS = 7` (`sleepLearn.mjs:32`); the pass mines `since: now() - MINE_WINDOW_DAYS * 86_400_000` (`sleep.mjs:454`).
- Every candidate replayed is remembered in `state.tried[id] = { at, keep }` (`sleep.mjs:231` `rememberTried`) with its verdict.
- `triedBefore` (`sleepLearn.mjs:132`): skipped unless `evidenceAt > tried.at`. Skips are counted in `skipped` (pinned, taught, dismissed, tried).
- Caps: `LESSONS_PER_NIGHT = 3` (line 21); pins as before.

## S2. Signals

`SIGNALS` (`sleepLearn.mjs:67`), `REMEDY` (line 73), `frictionOf` (line 82). Old records derive the signal from what they already carry; `SIGNALS_NEW_ONLY` (line 70) = offer-accepted-not-done, lookup-query-off-subject (their facts were not recorded before Gate F).

| Signal | Record fields | Remedy | Old-record derivation |
|---|---|---|---|
| double-handled | `answeredBy` apple-then-qwen | pin | same |
| hand-up | `route.handUp` | pin | same |
| late-decision | `route.lateDecision` or wait `late-decision` | pin | same |
| re-asked / corrected / cut-off | `outcome.reaskedWithin30s` / `ownerCorrection` / `cutOff` | pin | same |
| guardrail-refusal | `route.guardrail` (Gate S) | pin | `route.refusal`, or `escalationReason` "Apple guardrail declined" |
| fresh-without-lookup | `needsFreshInformation`, no web sources, `r.answeredBy` not none, tier apple-model | lesson | same |
| calendar-without-read | intent calendar, no calendar read or host read | lesson | same |
| offer-accepted-not-done | previous turn's `offer`, `offerAccepted.ran === false` or `continuesTopic` with no lookup | lesson | none (new only) |
| followup-other-topic | `lookup.followUp` plus re-ask or correction | lesson | reason marker "A follow-up about the pages read" |
| deep-declined-without-lookup | `deepDeclined`, no lookup | lesson | `nonAnswer` by qwen, or F4 hand-up with web none |
| lookup-query-off-subject | after an offer, `continuesTopic`, `lookup.source === 'turn'` | none | none (new only) |
| repeated-own-line | `repeatedOwnLine` | none | same text as the previous reply in the session |
| tool-missed-files / tool-missed-mail | Apple's tool receipts (`apple.tools`) with a file/spotlight/mail capability whose outcome is not ok or repeat; files also a file-search turn answered without a successful files read | none | same |

"Seen, nothing sleep can change" (REMEDY none) is counted in `mined.seen` and carried into the pass summary; never dropped, never in a pin's friction rate.

## S3. Two brains (`sleepDream.mjs`, `sleep.mjs`)

- **AFM always**: screens, labels, every replay, and lesson drafts when the private cloud is unavailable.
- **Private cloud (PCC)** when `fm serve` is ready and Apple's quota is below the limit (`privateCloudFor`, `sleepDream.mjs:27`), at most `PCC_CALLS_PER_NIGHT = 15` per 24 h, counted from journal `pcc` rows (`sleep.mjs:212`):
  - **Merges** (`checkMerged`, `sleepDream.mjs:51`): grounded, no `inventedSpecifics` against both originals, each original still said; then AFM's same-fact check against both. Written via `memory.mjs` `sleepRewrite`, undoable (refused if the memory changed since).
  - **The note's about lines** (`checkNoteLines`, line 69): each line checked for `inventedSpecifics` and grounding; Ty's pinned or edited lines first; fewer than 3 grounded lines goes to the page writer (`noteDue`). Undoable unless rewritten since; `HANDOVER_BY` gains `private-cloud` (`memory.mjs:58`).
  - **Lesson drafts** (`checkLessonDraft`, line 84): AFM's replay decides. `continues_topic` lessons are replayed with the exchange and the routing set's `exchangeField`.
  - **Second opinions** on AFM-unsure pairs (`afmUnsure`, line 105): disagree means no change, journalled.
- A `brains` journal row (`sleep.mjs:466`): "private cloud unavailable (why): on-device only". Every change records `brains {proposed, judged}`.
- Wired in `scripts/locai-tai-services.mjs:287-290` (purpose `sleep`).
- D7 limits unchanged: `ALLOWED_CHANGES` (`sleep.mjs:40`) adds `memory-rewrite` only; the forbidden list (line 41) stands; Undo, pill announcement and watchdog as before.

## S2b. Ty's pre-flight list

- Pins refused only for `PIN_PROTECTED` = small-talk, math, unit-conversion, definition (`sleepLearn.mjs:250`); any other pin is kept with source turns and shown as evidence (light vs deep friction rate over the window) in the journal and on the pill.
- `SCREEN_SCHEMA` uses `kind` (`sleep.mjs:152`); `frictionOf` reads `r.answeredBy` (line 85, 93).
- The replay baseline is cached per pass (`baselines`, `sleep.mjs:206`, cleared at 471; recomputed only when the live slice changed).
- Note grounding guard (S3).
- `FIT.minUsed` 20 to 10 (`sleepLearn.mjs:17`); `WATCH_TURNS` 50 to 25 (line 22); `WATCH_MIN_TURNS` 15 (line 24); revert only when `a - b > 2 / after.length` (line 269).

## S4. Finished row and Health line

The `finished` row carries looked, candidates, kept, dropped, brains, pccCalls and seen (`sleep.mjs:491-494`); `status().lastPass` returns them. Health › Sleep (`src/utils/tai/sleep/client.ts:55` `sleepLine`), e.g. "Last ran 19 min ago · looked at 38 turns and 52 memories · 2 candidates, 1 kept · on-device + private cloud". Drawer words changed in `TaiDelivery.tsx`. A pass-history view is v6.8.8.3.

## S5. Memory fit

Recall is recorded by `memory/withMemory.ts`, which wraps the whole hybrid (deep-seat turns included). `sleep-1` counts `deepTurns` vs `deepWithMemory` to confirm that on the Mac. With `minUsed` 10 the fit warms sooner. If few memories are used because few exist, the probe's counts say so and nothing else changes.

## S6. Tests

- `sleepLearn.test.mjs`: recallFit (10 samples, quantile, unused apart); pin mining bars, known and dismissed; rolling window; `tried` and new evidence; REMEDY covers every signal; `frictionOf` from new and old records; `answeredBy`; seen vs pin rate; pin evidence; draftable lessons; protected intents; replay baseline reuse; watchdog 15/25 and the 2/after margin.
- `sleepDream.test.mjs`: `checkMerged` and `checkNoteLines` (grounded, invented names or numbers, empty, over-long, detail-dropping).
- `sleep.test.mjs`: forbidden list; AFM screen; PCC merge, invented-detail rejection, AFM disagreement, PCC unavailable; unsure pair second opinion; note rewrite and Undo; note step with no memory change; interruption and resume; 15-call cap across passes; refused undo of a changed memory.
- `sleep-learn-pass.test.mjs`: pin and lesson end to end, Undo, owner pin, watchdog; S4 finished row; S1 window and `tried`; baseline once per pass; S3 lesson drafts (kept, rejected, malformed, on-device), PCC unavailable, quota, nightly cap; `assertAllowed`; `SCREEN_SCHEMA` shape check; S0 `dryRun` counts only.
- `scripts/probe/sleep-1.test.mjs`: metrics are numbers and booleans, no text; detail is coded; `flat`; `run` not-run, fail, pass.
- `tests/mounted-ui/v6882-gate-e-delivery.tsx`: Health line and drawer words.
- Linux checks: 79 sleep tests, `npm run typecheck`, the Gate E suite and the pre-push lane pass.

## Questions for Ty (defaults)

1. `PCC_CALLS_PER_NIGHT` 15. Default: keep; raise once `usage.jsonl` shows headroom.
2. The note rewrite replaces only the about lines, keeping in-progress and lately. Default: keep.
3. Up to 3 drafted lessons a night share the 3-lesson cap. Default: keep.
4. Protected intents for pins as listed (small-talk, math, unit-conversion, definition). Default: keep.
