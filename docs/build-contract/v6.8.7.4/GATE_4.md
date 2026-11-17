# v6.8.7.4 Gate 4 — Jobs

**Linux-verified only.** Built on top of the Checkpoint A correctives ([report](CHECKPOINT_A_CORRECTIVES.md)).

## What was built

| Part | What it does | Where |
|---|---|---|
| The job | A kind, a plain title, a state (queued, running, waiting on you, done, failed, cancelled), a progress line, a result, where it came from, times, and whether it is heavy. | `jobs/queue.ts` |
| Where it lives | A `jobs` table in the launcher's TAI Activity store. An Activity entry can name its job. | `scripts/tai-store/activity.mjs`, `jobs/client.ts` |
| The queue | One heavy job at a time; light jobs alongside. A conversation turn comes first, from the reply's start to the end of its speech: no heavy job starts, and one that is not part of the turn is stopped and put back. Ty's jobs outrank an automation's, which outrank TAI's own. | `jobs/queue.ts`, `appleSpeechAdapter.ts` |
| In a conversation | A look, a web lookup and the private-cloud escalation run as the turn's own job: on the board with a title and progress, cancelled with the turn. "Never mind" cancels the current job. A question about a running job is told it is still running. | `jobs/conversation.ts`, `jobs/inTurn.ts` |
| Keeping talking | While a job Ty asked for is in progress, his turns stay light: Apple answers, or LocAI says the job is still running. | `brains/hybridBrain.ts` |
| No empty promises | A reply that promises to do something later stands only if the turn made a job or an action; otherwise the promise is replaced with a true line and counted. | `jobs/conversation.ts` |
| Delivery | A finished job that outlived its turn is said in its conversation when that is on and neither is speaking ("About …: …"); otherwise it is a card on the board with a badge on Mini TAI. | `jobs/conversation.ts`, `TaiAppHost.tsx` |
| Stop and restart | Stop cancels every job. After a launcher restart an unfinished job Ty asked for is offered again on the board; TAI's own simply ends. Nothing re-runs by itself. | `TaiAppHost.tsx`, `activity.mjs` |
| The board | "What TAI is working on" at the top of TAI Activity: Cancel, Run it again, Dismiss, Got it. | `TaiJobs.tsx` |

## Where it differs from the plan

- **A slow answer becoming a job of its own is built and off.** The mechanism (start, keep talking, delivery) is tested,
  and a web lookup Ty asks for can use it, behind a setting that is off. Reason: on Ty's Mac two heavy things at once are
  very costly, so such a job has to wait whenever he talks, and whether that beats simply waiting for the answer is his
  to judge on the Mac. See "Questions for Ty".
- **Wrapped as jobs:** the handover note (first, as TAI's own idle heavy job), desk looks, web lookups, the private-cloud
  escalation. **Not wrapped yet:** camera and screen looks (they wait on Ty's choice of window, which is not work),
  browser Interact tasks, minutes processing, memory noticing (it runs in the launcher), the morning brief. Each is one
  call to wrap; none was verified here, so none was changed.
- The handover note's origin is recorded as the heartbeat's, which arrives at Gate 6; until then nothing else uses it.
- No setting screen for the switch above; it is a stored preference only.

## Verified on Linux, and not

See [RESUME](../../../RESUME.md) for the run. New tests: `v6874-jobs` (9), `v6874-jobs-board` (1),
`scripts/tai-store/jobs.test.mjs` (3).

**Only a Mac can prove:** that idle heavy work really stays out of a conversation's way; the spoken delivery line; the
badge on Mini TAI; that "never mind" is heard as a whole sentence; how often replies trip the promise rule.
