# v6.8.7.5 Gate 6c - report (Hub runs and the six-connection limit)

**Verdict: Gate 6c is built and verified on Linux. A running Hub job now crowds the launcher polls the way a conversation does, and the Hub's provider streams are counted. NOT RELEASED · NOT QUALIFIED · Linux-verified only; nothing here is owner-Mac acceptance.** Code commit `1d59bae4`.

## Evidence

Ty's hub-chess receipt on `b06f9924` (issue #101): during a Hub run the page held 6 connections at once: openPoll 4, openCall 2, openEvents 0, openReply 0, openDesk 0. He reported the Hub screen felt laggy. The page is served over HTTP/1.1, so the browser allows six connections to the host. Provider calls (`/openai`, `/anthropic`, `/xai` and the rest in `vite.config.ts`) share that host with `/launcher`.

## Item 1 - cause, confirmed in code

Confirmed. In `src/utils/launcherPool.ts`, CROWDING was `{events, reply, desk}`. `pollHoldMs` and `onCrowded` only give way when one of those is open. The four always-on polls are:
- `galleryLock.ts` capture shield: 25 s hold. The only one that also aborts an in-flight hold through `onCrowded`.
- `tai/triggers/runner.ts` automation runner: 20 s.
- `tai/remote/remoteRelay.ts` inbox: 20 s, and Stop: 20 s.

A Hub job opens none of the three crowding kinds, so for the whole run the polls kept four long holds. The Hub's provider streams went through `deps.runTurn` (`hub.ts` `runHubWorkerTurnInner`) with no count at all. So the receipt's 6 was launcher-side only: the real number of connections the page wanted was 6 plus the Hub's streams, which then waited in the browser's queue.

## Item 2 - the Hub's held requests are counted

New HeldKind `'hub'`. `hub.ts` `runHubWorkerTurnInner` is the one place the Hub sends provider requests. Every worker turn, Lead turn (planning, plan repair, closing review), reviewer or verifier turn and the Ask-now side turn (`hubCommands.ts`) goes through `runHubWorkerTurn` into it. The request's arguments are built first, then `await whileOpen('hub', () => deps.runTurn(turnArgs))`: open from send to settle, closed on success or failure. The count never delays, retries or reorders a request; the arguments and the call are unchanged. One turn's tool rounds and continuations stay inside the same hold (they are inside `deps.runTurn`).

## Item 3 - a running Hub job crowds

`'hub'` is in CROWDING. While any Hub provider stream is open, `pollHoldMs` returns 0 and `onCrowded` fires, exactly as for a conversation:
- The capture shield aborts its held request at once and asks again without holding.
- The runner, the Remote inbox and the Remote Stop poll finish their current hold (up to 20 s, as in a conversation today) and then ask without holding, a second apart (Stop: 400 ms apart).
- When the last Hub stream closes, the polls hold as before.

No poll changed beyond this. Nothing moved onto a WebSocket.

Remote Stop worst case (the launcher wakes a held Stop request the moment Stop is pressed; `scripts/remote/remote-tai.mjs`):
- Before, during a Hub run (not crowded): the Stop request is held 20 s and wakes at once on Stop; after an empty return the gap is 250 ms. Worst case: about 250 ms plus one round trip.
- After, during a Hub run (crowded, same as a conversation today): each ask returns at once; the gap is min(400 ms, QUICK_POLL_GAP_MS 1000) = 400 ms. Worst case: about 400 ms plus one round trip. That is the existing conversation worst case and inside the code's stated "within half a second" on localhost.
- Both exclude time the browser holds the ask in its queue. Before, the Stop request already owned a connection; after, each ask needs one. The new receipt number `launcherWaitWorstMs` measures that queue time. Whether it is short on Ty's Mac is not verified here.
- A Stop poll already holding when the Hub run starts is not cut short (`remoteRelay` does not use `onCrowded`). It still wakes at once on Stop, so it is never slower than before.

## Item 4 - receipt

`hubProbeRows.ts` `buildRow` now also writes:
- `openHub`: Hub provider streams open at the moment of `openWorst`.
- `launcherWaitWorstMs`: the longest a `/launcher` request that started during the run waited in the browser before it was sent (Resource Timing `requestStart` minus `fetchStart`, rounded ms; 0 when nothing waited or nothing was measured).

Numbers only. `launcherPool.ts` keeps the waits with a PerformanceObserver (started on the first held request) so a long run is not cut off by the browser's 250-entry Resource Timing buffer. Waits under 1 ms are not kept; at most 2000 are kept. HubWorkspace's existing build-row hook passes `launcherWaitWorst(start, now)`. The hub-chess build part (`scripts/probe/probes/hub-chess-build.mjs`) reports both and does not fail on them. A row from before Gate 6c reads 0.

## Item 5 - Holds

- **First-open flicker of the chess artifact** (GATE_6A item 11, cause not named): lead, from Ty's observation: it is Mini TAI moving to a safe spot where it blocks nothing; it has nothing to do with the artifact stage. Recorded as the lead only. Mini TAI is not changed in this gate. HOLD.

## Where the code lives

- `src/utils/launcherPool.ts`: HeldKind `'hub'`, CROWDING, `noteLauncherWait` / `watchLauncherWaits` / `launcherWaitWorst`.
- `src/utils/hub.ts` `runHubWorkerTurnInner`: `whileOpen('hub', deps.runTurn)` (hook only).
- `src/utils/hubProbeRows.ts` `buildRow`: `openHub`, `launcherWaitWorstMs`.
- `src/components/HubWorkspace.tsx` build-row hook (hook only).
- `scripts/probe/probes/hub-chess-build.mjs` COUNTS.

## New tests

- `tests/hub-execution/v6875-gate6c.ts` (3 proofs):
  - (a) A Hub stream open means `pollHoldMs` returns 0 and `onCrowded` fires; closed means polls hold again; `openWorst` reports the hub count.
  - (b) Launcher waits: only `/launcher` requests with a visible send time, windowed, numbers only in `buildRow`.
  - (c) Through the real scheduler (`runJob`) and worker turn: each Hub request is counted from send to settle, one at a time, including a request that fails; nothing reordered; the failed request sent once; nothing left open afterwards.
  - Mutation check: with the `hub.ts` hook removed, (c) fails at "open while the provider request is in flight".
  - Registered in `src/utils/bench/suites.ts` (`V6875_REGRESSIONS`), path line only.
- `scripts/probe/hub-chess.test.mjs`: the build part reports `openHub` and `launcherWaitWorstMs` and never fails on them. It is discovered automatically.

## Test results (Linux)

- **Quick lane** (`npm run test:quick`, against `origin/main`, with the registration): 141 changed files, 25 always-on, 216 change-impact selected, selection 1280 s against the 240 s budget (E4), ran 216, deferred 221. Wall time 5 min 52 s. Verdict: `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, E1, E4). Not a pass.` Escalation codes: E1 `src/utils/bench/suites.ts`; E2 for `scripts/heal/repoIndex.mjs`, `scripts/import-graph.mjs`, `scripts/probe/probes/hub-rows.mjs`, `HubJobPanel.tsx`, `HubJobSettings.tsx`, `HubPackList.tsx`, `HubSayIt.tsx`, `HubShell.tsx`, `src/utils/acceptanceSettle.ts` (433 transitive), `src/utils/hubBoxDefaults.ts`; E3 for `src/utils/budgetErrors.ts` and `src/utils/hub.ts` (265 protected tests); E4 as above; UNCOVERED `scripts/heal/remote-verify/verify.mjs`. No file failed. The new `v6875-gate6c.ts` was deferred ("test file changed", over budget) and was run alone.
- Not run (need macOS, no Swift toolchain): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`. These show as NOT RUN lines, not failures.
- Run alone: `node scripts/run-suites.mjs tests/hub-execution/v6875-gate6c.ts --no-cache`: 3 of 3 proofs pass. `node --test scripts/probe/hub-chess.test.mjs`: 7 of 7 pass.
- `npm run check:artifacts`: OK.

## Sandbox CI

Not read; this gate does not wait for it.

## Not verified

- Whether the lag is gone on Ty's Mac. The numbers (`openWorst`, `openPoll`, `openHub`, `launcherWaitWorstMs`) come from the next paid Hub run (Checkpoint 3).
- The Stop worst case on the Mac including browser queue time.
- Swift tests: NOT RUN on Linux.

## Untouched

Mini TAI; how any poll works beyond the crowding rule; WebSockets; conversation crowding.

## Owner check

None. Nothing on screen changes.
