# v6.8.7.5 Gate 8 - report (TAI at the controls)

**Verdict: Gate 8 is built and pushed, merged on top of Gate 7 corrective 2 (`b8206e8b`); Checkpoint 4 is pending. TAI can start, steer and stop a Hub job by voice on the Qwen + Apple brain, behind a switch that is off and two dollar limits that are unset. NOT RELEASED · NOT QUALIFIED · Linux-verified only; nothing here was heard, spoken, or run on the Mac. Ty's corrections (the routing decision for every unrecognized local turn, the probe measurement, the Stop wording) are in. Results are under Verified where.**

## What changed

**Item 0 (already pushed as `cfc910c9`).** Gemini's thinking level "xhigh" (Hydrogen's contract only; Carbon is low/medium/high) went through `effortFor`'s Gemini branch untranslated, so `GeminiChatConfigPanel` read `EFFORT_COPY['xhigh'].tip` and crashed. Fixed at the source: `effortFor` translates to `'extra'` for levels, the fallback and `providerDefault`. The request still sends `thinking_level "xhigh"`, and a saved `'xhigh'` is honoured. Test: `tests/exact-models/v6875-effort-levels.tsx`.

**Items 1 to 7, TAI and the Hub.**
- The switch. Capability `hub.escalate` is real, titled "The Hub", switchable in What TAI can do, OFF by default (stored as `capabilitiesOn` in TAI's capability switches). While it is off, every Hub action by TAI refuses with exactly: "The Hub is switched off in What TAI can do."
- The limits. A per-job and a per-day dollar limit in "What TAI may do without asking" (two fields). Both are unset until Ty sets them. Unset means TAI may not start a job, and it names the missing limit and where to set it. The dispatcher's blanket spend refusal stays for every other spend effect; a model can never call `hub.escalate`. A job TAI starts gets the per-job limit as its own hard spend ceiling and `settings.ownerAway = true`. "Today" is the Mac's calendar day. A job counts for what it has cost, or its plan's estimate while an approved plan is still running.
- What TAI holds: five `hubCommands` only: start, go, answer, stop, state (`taiHub.ts` `narrow()`).
- Size decides (item 5), one job two views (item 6), truth (item 7), and probe stage `hub-tai` (item 8), each below.
- Also fixed in passing: `tests/live-session/tai-persona-registry.tsx` was already failing on tip `1994e8b` (`hubCommands.ts` and `hubReviewer.ts` had no instruction-registry entry); the entries are added. Three older tests that pinned the Hub capability as "arrives in a later build" were updated to the new truth: `v6862-dispatch.ts`, `v6862-capability-contract.ts`, `v6862-capability-surfaces.tsx`.

**New files.** TAI's Hub-control module lives in `src/utils/tai/controls/`, not under a `hub/` folder: the Shortcuts boundary test treats anything named hub* or under `hub/` as a Hub agent surface, and these files are TAI's side (they use TAI's governed dispatcher). The boundary test passes again; no test was loosened. `src/utils/tai/controls/{limits.ts, taiHub.ts, turn.ts, bridge.ts, hostApp.ts, probeRow.ts, speed.ts, seam.ts}`; `scripts/probe/probes/{hub-tai-lib.mjs, hub-tai-start.mjs, hub-tai-answer.mjs}`; `scripts/probe/hub-tai.test.mjs`.

**Hooks only in existing files.** `hub.ts` (one optional field `HubJob.tai`), `hubCommands.ts` (`StartBrief.startedBy` marks the job), `HubWorkspace.tsx` (one effect: open a job requested from Today), `App.tsx` (`registerTaiHub`), `TaiAppHost.tsx` (lends TAI's voice through the seam), `hybridBrain.ts` (takes and acts on the Hub reading of the routing decision), `router.ts` and `intents.ts` (the decision's extra fields), `dispatch.ts`, `policy.ts`, `resolve.ts`, `declared.ts`, `shortcutPrefs.ts` (the switch and the one spend exception), `jobs/queue.ts` (mirror rows), `standing/board.ts`, `TaiJobs.tsx`, `TaiAllowed.tsx`, `TaiCapabilitiesView.tsx`, `instructions/registry.ts`, `hubProbeRows.ts` (`taiRow`), `telemetry/turnRecorder.ts` (a listener, `onTurnRecorded`, that feeds `controls/speed.ts`).

## The Go rule

A job TAI starts still stops at its plan. TAI presses Go itself only when ALL of these hold; otherwise it says the plan is ready and what it costs, and waits for Ty:

- the plan has an estimate, and what the job has cost plus that estimate is inside the per-job limit;
- today's total for the jobs TAI started, with this one, stays inside the per-day limit;
- the Hub's plan check passes;
- nothing is waiting on Ty: no open question, no "prove this live" question, no consent sheet, and the Hub's own Go is enabled;
- TAI watched this plan being made in this run of LocAI, and Ty has not pressed Stop since (nothing restarts by itself after a restart or a Stop: house rule 3).

(From the header of `src/utils/tai/controls/taiHub.ts`.) Starting and Go spend, so both run through the governed dispatcher as `hub.escalate`: both limits must be set and the cost inside both.

## How size decides

- The turn's typed routing decision gains a field `work_size` (`reply` | `job`) whenever the Hub's engine is registered. `hub_request` (`none` | `report` | `answer` | `stop` | `decide`) and `hub_job` are added while TAI has Hub jobs. A turn the same decision calls fast-lane-ok is always a reply.
- There is no phrase list. `controls/turn.ts` only acts on what the decision said; its rules only guard (the switch, the limits, who is asking).
- **Decided by Ty (reverses builder decision (b)).** With the Hub's engine registered, every turn Ty makes at the Mac that LocAI's own rules have not already recognized takes the typed routing decision before anyone answers, whether the Hub switch is ON or OFF. With the switch off, a request the decision reads as a job (`work_size` = job) is refused with exactly "The Hub is switched off in What TAI can do.", whatever its length or wording. No word count, no technical-word test and no phrase list decides whether the decision is taken.
- What it costs: one typed decision per such turn. By the earlier measurement recorded in `src/utils/tai/localBrain.ts` (pickup-routing-cost on `9ea94cd6`) the decision took about 1,134 ms on Ty's Mac. Two things reduce the wait without any list: the decision now begins on the partial transcript before Ty stops speaking (the existing early start, extended to these turns), and in the "parallel" arrangement Apple's answer starts alongside the decision, unheard, and is kept if the decision says reply. In the "prescreen" arrangement the answer starts after the decision. The real cost on Ty's Mac is NOT known from Linux: the `hub-tai` probe row measures it (see Probe stage hub-tai).

### Which turns wait for the routing decision, and which do not

Wait: every local turn (typed or spoken at the Mac) on the Qwen + Apple brain that none of LocAI's own rules recognized.

Do not wait (no decision is taken, so they cost nothing extra):

- small talk, arithmetic, a unit conversion, a definition (LocAI's deterministic light rules);
- a calendar read;
- a look request, or the answer to "screen or camera?";
- a file search;
- turns answered by a host rule before the brain (navigation, "never mind", scribe, and the like);
- a turn while a heavy job Ty asked for is running;
- turns from a paired remote device, and turns from a trigger;
- every turn when Apple Intelligence is not ready: then there is no typed decision at all, and the Hub cannot be started or refused by voice.

## What TAI never does

Accept or send back work, raise a limit, approve live proof, a publishing grant, a draft pull request, or the Gate 7 consent sheet. For each, TAI says it is Ty's to do and where (`OWNER_ONLY` in `taiHub.ts`):

- Accepting the work: "<job> › Job › the decision card › Accept".
- Sending the work back: "<job> › More › Send back".
- Raising a limit: What TAI may do without asking for TAI's limits, or the job's own spend limit in the Hub.
- Approving live proof: "<job> › Go, then the question it shows".
- Approving a publishing grant: "<job> › Go › the sheet's Approve".
- Approving a draft pull request: "<job> › Job › the draft pull request line in the conversation".
- Approving what leaves this Mac (the consent sheet): "<job> › Go › the sheet's Approve".

TAI can: start a job from Ty's words (the words are the brief, unchanged); report; relay a member's or the Lead's question and carry Ty's answer back through `hubCommands.answer`; answer a member's question from something Ty ALREADY SAID FOR THAT SAME JOB (an earlier answer to the same question) and say that it did both in the job's record and to Ty; stop a job.

## One job, two views

A mirrored row on Today's "What TAI is working on" (kind `hub`, title "Hub job: <name>"). Its state is waiting-on-you when a member asks, the plan waits for Go, or a result waits. It has a result card, "Open in the Hub" and "Stop the Hub job". The row is a view: it is not written to TAI's jobs store, and its state is always the Hub's (`jobs/queue.ts` `mirror`).

## Truth

- Stop, said plainly. TAI's Stop (and stopping a reply) still does not stop a running Hub job; TAI stands down on it. **Decided by Ty:** TAI says which happened, on Today's row and at the next report: "I’ve stopped talking; the job is still running." (or, when the job is waiting rather than working, "I’ve stopped talking; the job is still there, waiting on you."). When the job is really stopped (said to TAI as "stop the job", or "Stop the Hub job" on Today, both through the Hub's own Stop): "I’ve stopped the job." followed by the job's name. It is shown on the row at once and spoken at the next Hub report; TAI does not speak right after Ty pressed Stop.
- "I've started it" and "it's waiting on you". "Done" only after the Hub records acceptance.
- A job whose crew finished with nothing put up to accept is NOT called done.
- A refused start repeats the Hub's own reason.
- The start sentence is built from the command's result (`ok`, `jobId`, `planning`, `reason`), never from an assumption that planning began.

## Probe stage hub-tai

Stage `hub-tai` = `kit-self-check`, `locai-launcher`, `hub-tai-start`, `hub-tai-answer`. Each part reads the numbers-and-flags row the page wrote for this commit (suite `hub-tai`, `hubProbeRows.ts` `taiRow`): counts and flags only, never Ty's words, a question, an answer or a name.

- `hub-tai-start` (Ty shows TAI › Today › What TAI is working on, answers y). Pass: `STARTED_AND_TAI_PRESSED_GO`, `STARTED_AND_YOU_PRESSED_GO`, `STARTED_PLAN_WAITING_ON_YOU`. Fail: `NO_JOB_STARTED_BY_TAI`, `STARTED_WITH_THE_SWITCH_OFF`, `STARTED_WITHOUT_BOTH_LIMITS`, `STOPPED_BEFORE_A_PLAN`, `PLAN_WAITING_ON_YOUR_ANSWER`, `PLAN_NOT_READY_YET`, `PLAN_HAS_NO_ESTIMATE`, `ESTIMATE_OVER_THE_PER_JOB_LIMIT`, `TAI_PRESSED_GO_OVER_THE_PER_JOB_LIMIT`, `TAI_PRESSED_GO_WITH_A_FAILED_PLAN_CHECK`. Not run, only with nothing to read: `NO_TAI_HUB_ROW`.
- `hub-tai-answer` (same row, after the spoken answer). Pass: `SPOKEN_ANSWER_REACHED_THE_MEMBER_ONCE`. Fail: `NO_JOB_STARTED_BY_TAI`, `NO_QUESTION_WAS_ASKED`, `TAI_ANSWERED_ITSELF_NOTHING_RELAYED`, `QUESTION_NOT_RELAYED`, `QUESTION_STILL_WAITING_ON_YOU`, `ANSWER_NOT_CARRIED_BY_TAI`, `ANSWER_REACHED_THE_MEMBER_TWICE`, `ANSWER_DID_NOT_REACH_THE_MEMBER`, `ANSWER_WAS_TYPED_NOT_SPOKEN`. Not run: `NO_TAI_HUB_ROW`.
- Measurement, **decided by Ty**: the row also carries, as numbers, for turns taken with the Hub switch ON and with it OFF separately: `soundOnTurns` / `soundOffTurns` (spoken turns heard), `soundOnMedianMs` / `soundOffMedianMs` and `soundOnLastMs` / `soundOffLastMs` (time from the end of Ty's speech to the first sound), `decidedOnTurns` / `decidedOffTurns` and `decisionOnMedianMs` / `decisionOffMedianMs` (turns that waited for the routing decision, and that wait), `undecidedOnTurns` / `undecidedOffTurns` (turns that took no decision). Source: `src/utils/tai/controls/speed.ts`, fed by the existing turn records through a new listener `onTurnRecorded` in `telemetry/turnRecorder.ts`. Both probe parts report them; they are never judged. Checkpoint 4 produces both sides naturally (steps 3 and 4 with the Hub on, step 6 with it off).
- The stage is registered: `scripts/probe/probe-list.json` › "stages" › "hub-tai".
- Both report `openWorst` with each kind (`openEvents`, `openReply`, `openDesk`, `openPoll`, `openWarm`, `openCall`), `openHub` and `launcherWaitWorstMs`, never judged. The switch and limits "now" are reported, not judged: Checkpoint 4 switches the Hub off before the probe runs.

## Tests

New, registered in `src/utils/bench/suites.ts` (`V6875_REGRESSIONS`, path lines only). Each was run alone on the committed tip; all pass:

- `tests/hub-execution/v6875-gate8.ts`: 8 proofs (real `hubCommands`, planner, scheduler and dispatcher behind a scripted provider).
- `tests/live-session/v6875-gate8-router.ts`: 6 proofs. An earlier failure of this file came from the builder's in-flight rename and is gone.
- `tests/mounted-ui/v6875-gate8.tsx`: 3 proofs.
- `tests/exact-models/v6875-effort-levels.tsx`: 4 proofs.
- `scripts/probe/hub-tai.test.mjs`: 6 cases.
- Changed: `tests/live-session/tai-persona-registry.tsx`, `v6862-dispatch.ts`, `v6862-capability-contract.ts`, `v6862-capability-surfaces.tsx`. All pass.
- No test was deleted or loosened. `tests/live-session/v686-shortcuts-boundary.ts` failed on the first Gate 8 tip and passes again after the move to `controls/`.

## Verified where

Linux container only, `npm ci --ignore-scripts`, committed tip `7f348277` (this docs commit changes documents only), planned against `cfc910c9`:

- `npm run typecheck`: pass. `npm run build`: pass.
- `node scripts/preflight.mjs`: exits 1. 80 "undeclared claim" lines, no line of any other kind (the "unresolved dynamic claim" is fixed: the claims are literal now). Nine are Gate 8 files; 71 are older `v6875` files from Gates 0 to 7 (for example `tests/provider-wire/v6875-gateway-retry.ts`, `v6875.gateway.two_sends_at_most`). So preflight has failed for this build-wide reason since Gate 0; it is not new in this gate (checked: undeclared-claim lines exist for files of earlier gates).
- `npm run probe:test`: pass (118 of 118). `node --test scripts/probe/hub-tai.test.mjs`: pass (6 of 6).
- Quick lane (`npm run test:quick -- --base cfc910c9`): 45 changed files, 25 always-on, 216 change-impact selected; E2 (`hub-tai-lib.mjs`, `controls/hostApp.ts`, `controls/probeRow.ts`: no direct test), E3 (`hub.ts` and four `capabilities` modules: protected), E4 (selection 876 s against the 240 s budget; ran 216, deferred 110). `suites.ts` is REGISTERED. No ESCALATED or UNCOVERED line. The FAIL list is `tests/mounted-ui/gallery-radial-preview.tsx` only (shallow clone lacks an old commit; known). The Gate 8 test files were deferred by the budget, so they were run alone (above).
- Run alone before the merge, all PASS: `v6875-gate8` 7, `v6875-gate8-router` 6, mounted `v6875-gate8` 3, `v6875-effort-levels` 4, `v686-shortcuts-boundary` 4, `tai-persona-registry` 5, `v6862-dispatch` 10, `v6862-capability-contract` 8, mounted `v6862-capability-surfaces` 4, `v6863-triggers` 10, `tai-telemetry-router` 8.
- NOT RUN (needs macOS): `tai-senses.ts`, `v686-mic.ts` and the Swift-dependent claims in them. Neither pass nor fail.
- `scripts/quick-lane-data.json` has no per-file entries for any `v6875` test, so none were added.
- **After merging Gate 7 corrective 2 (`b8206e8b`)**, on the merged tree (a Sonnet runner, read-only, then the builder):
  - typecheck, build: pass. Probe tests: pass (118 of 118; `hub-tai` 6; `hub-build` 6). Preflight: exits 1, the same 80 "undeclared claim" lines and nothing else.
  - Quick lane vs `b8206e8b`: 45 changed files; 216 ran, 111 deferred (E4, 881 s over 240 s); E2, E3; no ESCALATED, no UNCOVERED; the only FAIL is `gallery-radial-preview.tsx` (shallow clone). The lane did not run `v6875-gate8.ts` (deferred), so it was run alone.
  - Run alone, PASS: router 6, mounted gate8 3, effort-levels 4, shortcuts-boundary 4, persona-registry 5, v6862-dispatch 10, capability-contract 8, capability-surfaces 4, v6863-triggers 10, telemetry-router 8, gate7 6, mounted gate7 1, say-it 7, conversation-engine 10, mission-control-polish 5, gate7-planning 4, hub-cache 1.
  - `tests/hub-execution/v6875-gate8.ts` FAILED on the merge (4 of 7 proofs) and passes now (8 of 8; after the fix a Sonnet runner ran it twice on `e084ef3d`, both 8 of 8, with typecheck, build, `hub-tai` 6, router 6, mounted gate8 3, gate7-planning 4, gate7 6, shortcuts-boundary 4, persona-registry 5 and v6862-dispatch 10 all passing; the full quick lane was not re-run after the fix). Cause, found in the job's own record: corrective 2 limits a planning attempt to a quarter of the job's ceiling, and a job TAI starts has the per-job limit as its ceiling. With $1 per job that is $0.25, and the fixture's Lead (`kimi-k3`) estimates its planning call at $0.34, so the Hub sent no planning call. Fix: TAI now says the Hub's own reason when planning stops ("planning stopped, and nothing was built. The Hub says: …"), with a proof; the fixture's Lead is a lower-priced model so the other proofs plan. **For Checkpoint 4:** if the Lead the crew picks estimates its planning call above $0.25, the Hub will refuse to plan a $1 job and TAI will say so. A $2 per-job limit gives a $0.50 planning limit. Whether Ty's Lead fits $1 is not known from Linux.
- Push status: merged with Gate 7 corrective 2 (`b8206e8b`) and pushed on Ty's word that Checkpoint 3 is not running. The tip is named in the session report.

## NOT verified

- Anything by voice; anything on the Mac.
- The real latency numbers: what the routing decision costs a turn on Ty's Mac, with the Hub on and off (the probe row measures it at Checkpoint 4).
- The Apple on-device model actually filling `work_size` and `hub_request` correctly.
- The early start (the decision beginning on the partial transcript) actually shortening the wait.
- The spoken relay and the spoken Stop sentences.
- The same-question judge (`appleSameQuestion`).
- A real paid job.
- The Gemini crash fix in the running app.
- The look of the switch, the two limit fields and the Hub row in a real window.

## Decisions

**Decided by Ty (not questions):**

- The off-refusal rule: with the Hub's engine registered, every unrecognized local turn takes the routing decision, switch on or off; with the switch off a decided job is refused with exactly "The Hub is switched off in What TAI can do.", whatever its length or wording (reverses the builder's former decision (b), the short-request exemption).
- The measurement: the `hub-tai` probe row carries speech-end-to-first-sound and the decision wait, with the Hub on and off, never judged.
- The Stop wording: TAI says which kind of stop happened (see Truth). The decision that TAI's Stop does not stop a running Hub job is kept.

**Still for Ty to confirm (builder's decisions):**

- (a) Hub control by voice works on the Qwen + Apple brain only (the brain that has a typed routing decision). Qwen-only, Apple-only, MacGPT, text-only and the cloud voices are unchanged and cannot start or steer a Hub job this gate.
- (b) TAI never answers the "prove this live" question at Go, even inside the per-job limit (the plan said "beyond the limit"; the safer reading was taken): the plan then waits for Ty.
- (c) "A fact TAI already holds" means only what Ty already said for that same job. TAI's wider memory is never sent to a provider without Ty's say-so (house rule 1).
- (d) A request heard only through the wake word starts nothing: TAI says to type it or say it in a conversation. (Remote devices and triggers also start nothing.)
- (e) After a LocAI restart TAI does not press Go by itself on a plan made before the restart.

## Checkpoint 4

```
CHECKPOINT 4 (about 15 minutes; a paid run)
 1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI. VM off.
 2. TAI › What TAI can do › Discover capabilities › The Hub › its switch › switch on the Hub.
    TAI › What TAI may do without asking › Hub jobs: limit per job and Hub jobs: limit per day › set $1 per job and $3 per day.
 3. By voice, ask for something small the Hub should build. Example sentence that is not a lookup:
    "Make me a small web page that counts down to my next gig, with a reset button, and check that it works."
 4. Answer one question by voice when TAI relays it.
 5. TAI › Today › What TAI is working on: the job is there with its state.
 6. Switch the Hub off in What TAI can do. Ask again by voice; TAI must refuse in plain words.
 7. Terminal, LocAI-Studio folder: npm run probe -- --stage hub-tai --sha <new tip>
```
