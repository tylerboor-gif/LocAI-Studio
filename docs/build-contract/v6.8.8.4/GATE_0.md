# v6.8.8.4 Gate 0 - the baseline: recorded

**Status: paperwork only.** The numbers are from Ty's run on `main` `e5e1c1b8`, 2026-11-29. Nothing was re-run in the container.

## Results

| Check | Result |
|---|---|
| Full check-up `eval-1795984103361-248b716d` | 224 of 253 |
| Routing | 47 of 61, decision median 1,183 ms |
| `pcc-1` | 10 of 10; first text 1,314 ms; 64,000 chars accepted |
| `sleep-1` | 27 live memories; last six passes quiet |
| `memory-1` | Valid; 1 session read, 1 fact kept |
| `practice-0` | Pass, `RUNS_UNATTENDED`, 3 of 3 |
| `practice-1` | **Fail, `DID_NOT_COMPLETE`:** 4 runs, 2 completed, 1 passed, 8 retries |
| Voice pauses (G3) | **Fail** on both of Ty's conversations |

## Check-up misses carried

Check-up misses to carry: routing r17, r18, r32, r33, r36, r37, r44, r45, r48, r49, r50, r51, r57, r60; Apple b18, b21, b26, b28, b29, f03, u10, s06, n1, n2, r4, r5; private cloud t02, b21, s07.

## What Ty's two conversations show

Counts and timings only, from his exports (no speech text kept here).

**`tai-mx2bqb69-238a4c`** (3 user turns, 2 replies)
- The first turn closed at 21 of 95 characters. It closed `settled`, `settledBy` next-turn, `lateRevision` new-turn.
- Its continuation (73 characters) became a second user turn.
- LocAI answered that second turn with a host line (heard, 6,279 ms). The first reply was text-only and empty.
- The third turn closed `provisional`.

**`tai-mx2bw3w7-3l413l`** (5 user turns, 8 replies)
- The first turn was at 64 of 138 characters at close. Its continuation (73 characters) became a new turn (`new-turn`).
- The first reply was a host line ("what's waiting"), interrupted after 16 ms.
- Three later turns were joined after the browser cap (`joinedAfterCap`, `settledBy` browser-cap) and repeated earlier words.
- Replies: 3 cancelled, 2 text-only and empty, 2 interrupted, 1 heard.
- LocAI Voice counters: `provisionalCloses` 5, `turnsReopened` 4, `lateResultsAbsorbed` 2, `partialsHeldDuringPlayback` 16, `decision.yield` 13, `input.speechNotAboveFloor` 117. These are window-scoped, so anything else running in the session's time window is counted too.

## What the later gates use this for

- **Gate A** answers the G3 voice failure. The bar is Checkpoint 1's turn-1 run.
- **Gate B** answers `practice-1` and memory. It names n1, n2 and r4 from the stored run.
- **Gate Z**'s verification list holds routing at least 47 of 61.

## Exports

The two exports stay on the Mac and out of git (house rule 8). Fixtures reproduce their timings and character counts with neutral text.
