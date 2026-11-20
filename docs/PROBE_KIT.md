# Probe kit

The probe kit runs the checks a Linux builder can't do (the Swift helper builds, native apps, the running LocAI, notification banners, and later voice and echo) on the owner's Mac. It posts one sanitized receipt to GitHub that anyone can check without the owner.

What matters is the **receipt**: a machine-readable record tied to one exact commit. A post command that works doesn't prove anything by itself; a receipt that passes `probe:verify` does.

## For Ty: running it

Run these from the LocAI folder on the Mac. The builder's handoff gives you the exact stage and SHA.

In GitHub Desktop, choose the dev branch and press **Pull origin** (house rule 14). The branch tip is the candidate; you never check out a commit or detach HEAD. Then restart LocAI. The SHA the probe needs is the tip's:

```bash
git rev-parse HEAD
```

```bash
npm run probe -- --stage foundations-a --sha <sha>
```

This runs the probes, prints each result, saves everything to `.locai/probe/outbox/`, shows you the exact comment it wants to post, and asks "Post it?" If you say yes, macOS asks you to approve that exact GitHub write.

Other options:

| Command | What it does |
|---|---|
| `npm run probe -- --stage <name> --no-post` | Runs and saves to the outbox, posts nothing. |
| `npm run probe -- --stage <name> --resend` | Posts the saved receipt for the current commit again, without re-running (for example after a lost connection). |
| `--issue <N>` | Posts to a different issue. By default it uses `trackingIssue` in the probe list (currently #101, "v6.8.6.4 probe receipts"). |
| `--no-ask` | Skips the questions that need you to look at something, such as whether a notification banner appeared. Those probes then report NOT RUN. |

**OS upgrades:** `--stage os-check` records the OS build, toolchain, permission states, Apple's on-device model, the Pocket and Qwen environments, MLX's device and Remote access, and its last step diffs this run against the previous one on the same Mac. Steps: [`OS_UPGRADE.md`](OS_UPGRADE.md).

Posting uses LocAI's existing GitHub connection: the Keychain credential, the "Approve this exact GitHub issue write?" dialog, and `scripts/github/mutations.mjs`. LocAI doesn't have to be running to post. The `locai-launcher` probe does need it running; if it isn't, that probe reports NOT RUN.

## The `ci` stage (v6.8.7.1, owner directive 2026-11-12)

```bash
npm run probe -- --stage ci --sha <sha>
```

One stage, one receipt to #101, with everything GitHub's hosted runners used to check: kit self-check, launcher,
typecheck (`ci-typecheck`), the production build (`ci-build`), the native build of all three apps (`native-apps-build`),
LocAI Browser against its fixture pages (`browser-sim-mac`), the requiresSwift test files (`ci-swift-tests`), the quick
lane against `origin/main` (`ci-quick-lane`; ESCALATED is NOT RUN `ESCALATED`, never a pass), the capture shield with
the Gallery open (`capture-shield-gallery`, asks you to open the Gallery) and design lint. Start LocAI first. The quick
lane takes the longest (up to about 40 minutes).

**Failure detail.** A probe marked `"detail": true` in the probe list may add a small `detail` map to a **failing or
not-run** result: the first error line, the failing test file and its first assertion line, the last line before a
timeout (`lastEvent`), a fixture page's title, a compiler error line, the helper/port it was talking to. A passing
result never carries text, and no other probe can. Every string is scrubbed by the kit before it is written (home
folders become `[home]`, emails `[email]`, tokens and keys `[token]`/`[key]`, tailnet names `[tailnet host]`; at most
240 characters, 48 entries), then the post-time privacy check runs as before. The preview shows you every string
before you approve the post. If the comment would pass 60,000 characters, passing rows lose their metrics first.

**sandbox-ci.** `.github/workflows/sandbox-ci.yml` runs stage `sandbox-ci` (the `ci` stage without the launcher and the
capture shield: nothing that needs Apple's model, audio, a running LocAI or you) on the self-hosted runner labelled
`locai-sandbox`, on every push to `claude/**` and by hand. It never posts; the receipt is printed in the log and on the
run page and kept as an artifact. It stays queued until that runner exists.

## v6.8.7.4: `onit-a` in parts

`onit-a` ran 45 minutes and lost three steps, so it is six stages Ty runs alone, each with its own receipt:
`onit-a-speed`, `onit-a-spoken`, `onit-a-continuity`, `onit-a-desk`, `onit-a-checkup`, `onit-a-week`
(steps in `scripts/probe/probes/onit-a-parts-lib.mjs`). A step that waits for Ty rings the terminal bell, plays a system
sound and prints "THIS STEP IS WAITING FOR YOU". Answer `y` when done, `s` to skip, or `r` to read the last run of that
part again: the time he was asked is kept in `.locai/probe/onit-markers.json` and `r` does not reset it. The check-up
part runs only when TAI's prompt text changed since the last passing run on that Mac
(`.locai/probe/onit-checkup-pass.json`); otherwise it reports NOT RUN `PROMPT_UNCHANGED_SINCE_PASS`.

Corrective round 2 (after Checkpoint A2): a saved result that was never posted is never replaced (it is kept beside the
new one as `…unposted-<n>.json`, and the next run offers to post it first); a passing check-up's scores are kept with its
marker and come back with `PROMPT_UNCHANGED_SINCE_PASS`; the speed check waits after every answer for the voice and
Qwen's warm read, then two seconds; the continuity check waits for TAI's note between its two conversations;
`onit-a-load` reports how many connections the page held open to the launcher and of what kind, and the five most common native calls by name (`op<Name>Count`, `op<Name>NativeMedianMs`, `op<Name>NativeWorstMs`, `op<Name>QueuedMedianMs` = wait for the app's main thread, `op<Name>PageMedianMs`); `onit-a-spoken` covers
the clarifying question and fails if the desk sentence starts a look; `onit-a-pcc` posts `fm`'s first error line.

Corrective round 3: the check-up step waits for a running check-up (`/tai/evals/status`, a line every ~30 s, NOT RUN `…CHECKUP_WAIT_TIMED_OUT` after 20 minutes; `waitedMs`, `waitLimitMs`). `onit-a-pcc` runs `fm` itself and posts `fmExists`, `fmIsSymlink`, `fmIsFile`, `fmExecutable`, `usrBinOnPath`, `whichFound`, `whichExit`, `fmAtUsrBin` and, for each call, how it ended (errno, signal, first error line, scrubbed), even when not run. `onit-a-spoken` now fails with `SOME_SENTENCES_NOT_FOUND` or `SOME_SENTENCES_NO_REPLY` when any sentence is missing or unanswered.

## v6.8.7.4: `onit-b` in parts

`onit-b` is `onit-a` plus the standing layer, in nine stages Ty runs alone, each with its own receipt (steps in `scripts/probe/probes/onit-b-lib.mjs`; tests in `scripts/probe/onit-b.test.mjs`). Every part has the `onit-a` habits: a step that waits for Ty rings the bell and prints "THIS STEP IS WAITING FOR YOU"; **r** reads the last run of that part again (its own marker, `b-speed`, `b-spoken`, `b-jobs`, `b-continuity`, so it never touches `onit-a`'s; the heartbeat keeps the counts from before each step); **s** skips; a saved result never posted is offered first (**p**). A part that drives turns never types over a reply or a warm read: before each sentence it waits for the previous reply to end and Qwen's warm read to finish, then two seconds (`quietWait`, the speed check's pattern), up to 30 s, counted as `quietWaits`, `quietWaitedMs`, `quietTimedOut`. The only sentence said without waiting is "never mind" after a lookup, on purpose. A step reports PASS only for what it saw happen: a case it did not reach is NOT RUN with its own code. Results hold counts, booleans and codes only, never conversation text, app names, e-mail senders or subjects, calendar titles or note text (a note's text is read only to test its form); a result carries at most 64 metrics, verdict metrics first.

| Stage | Ty does | Honest time |
|---|---|---|
| `onit-b-speed` | Health › **Run the speed check** (the `onit-a-speed` steps and figures, plus `onit-a-cut-offs`: late-revision outcomes; the warm read's `differs*` and the native calls by name `op*` come from the existing warm-read and load steps) | about 6 minutes |
| `onit-b-spoken` | Voice conversation, Desk Lab off; reads four sentences one at a time; answers "What is that?"'s question with a two-second pause in the middle; opens Apple Notes, says "Quit Notes", then "no" | about 6 minutes |
| `onit-b-jobs` | Asks for a weather lookup, asks the time while it runs, asks for train times and says "never mind" | about 5 minutes |
| `onit-b-mac` | Nothing but keeping LocAI open | about 2 minutes |
| `onit-b-heartbeat` | Quits and restarts LocAI; sleeps the Mac about three minutes (a wake is seen only when the clock jumps more than two minutes); sets a Say automation two minutes ahead; clicks a notification if one was shown | about 10 to 12 minutes |
| `onit-b-continuity`, `onit-b-desk`, `onit-b-checkup`, `onit-b-week` | The `onit-a` parts again, same steps | 3 to 8, about 3, about 12 (waits for a running check-up; the one over ten minutes), about 3 |

Results: `onit-b-spoken` FAILS when any sentence of Ty's (including his answer) got no reply (`SOME_SENTENCES_NO_REPLY`, `SOME_SENTENCES_NOT_FOUND`), when a look started (`LOOK_STARTED`) or when Notes was quit (`APP_WAS_QUIT`: gone from the process list, or a confirmed quit on a record); `CLARIFYING_QUESTION_NOT_ASKED`, `QUIT_NOT_ASKED_FIRST`, `QUIT_DECLINE_NOT_SEEN` fail too; `APP_WAS_NOT_OPEN` and `APP_STATE_NOT_READ` are NOT RUN. It reports `sentencesHeard`, `sentencesReplied`, `replies`, `spokenLateRevision<Outcome>` counts, `finishCompleteRequest`/`finishDefault`, `quitAsked` (a turn whose route intent is `commit` and whose reason says TAI asked before), `quitDeclined`, `appStillRunning` (a boolean from `ps`; no list is kept). `answerSplit` says whether the words after the pause became a second turn. `onit-b-jobs` reads the jobs table (`/tai/activity/jobs`) and the turn records: `jobsCreated`, `jobsDone`, `jobsCancelled`, `jobsDelivered`, `turnsDuringJob`, `turnsDuringJobAnswered`, `emptyPromisesReplaced` (turns whose route says the promise was replaced); codes `NO_JOB_CREATED`, `JOB_FAILED`, `JOB_NEVER_FINISHED`, `RESULT_NOT_DELIVERED`, `TURN_DURING_JOB_UNANSWERED`, `NEVER_MIND_DID_NOT_CANCEL` (fail), `NO_TURN_DURING_JOB`, `NEVER_MIND_NOT_FOUND`, `JOB_ENDED_BEFORE_NEVER_MIND` (not run). `onit-b-mac` is four steps: `onit-b-mac-sense` (pressure, power and heat as booleans, `swapUsedMb`, `freeDiskGb`, `appsCounted`, `topByMemoryCount`, `topByCpuCount`, `locaiInTopMemory`, `seeApps`, `readMs`; no app is named), `onit-b-mac-governor` (level and `acts…`; `actsTurnsHeld` and `actsWarmReadsHeld` must be 0), `onit-b-mac-pause` ("governor paused idle work under pressure": PASS `IDLE_WORK_PAUSED_UNDER_PRESSURE` only when idle work was held or pressure and the idle answer was "not ok"; calm is NOT RUN `NO_PRESSURE_SEEN`, never a pass) and `onit-b-mac-idle`. `onit-b-heartbeat` reads `/tai/standing/state`: `-state` (counters, board notes by kind and by why TAI spoke, counts only), `-start` (`beatsStartUp` rises, last reason start-up), `-wake` (`beatsWake` rises within two minutes), `-timer` (a timer beat after the wake if one is due within two minutes, else the timer beats counted so far as evidence; NOT RUN `TIMER_NOT_REACHED` when there are none), `-mail` (marker set and every Mail note a count: `/^\d{1,4} new emails? since /`), `-speak` (a Say automation Ty set is spoken and the board says why), `-silence` (boarded notes saying "Not one of the cases" or "Speaking up is off"; NOT RUN `NO_SILENT_CASE_SEEN` if none), `-notification` (`notificationsOpened` rises after Ty's click; NOT RUN `NO_NOTIFICATION_SHOWN`).

Run any part with `npm run probe -- --stage <name> --sha $(git rev-parse HEAD)`.

### hub-save (v6.8.8 Gate S)

Stage `hub-save`: `kit-self-check`, `locai-launcher`, `hub-save-run` (`scripts/probe/probes/hub-save.mjs`; tests `scripts/probe/hub-save.test.mjs`). It reads the `hub-save` row the Hub's job store writes to LocAI's local telemetry store on loopback (`src/utils/hubSaveStats.ts`): how many jobs are stored and how many characters, per save the time to serialise, hand over and commit, the start-up read, the one-time move to one record per job, and long tasks. The row's freezes (script file and function names) ride along; the stage is marked `"freezes": true`. Ty does one free action: Hub › Mission Control › job list › Recent › ⌫ (Archive) on an old finished job (a flag; artifacts, spend, checks and history are kept; no model call), then answers `y`. About 2 minutes, no spend. Codes: pass `SAVES_MEASURED_ONE_BLOCK` or `SAVES_MEASURED_ONE_RECORD_PER_JOB`; fail `NO_SAVE_AFTER_YOUR_ACTION`, `SAVE_FAILED`; not run `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Numbers and codes only, never content, a name or an id. It reports; it does not judge.

## What it posts, and what it never posts

It posts counts, timings, pass/fail, error codes, the commit and tree hashes, and the Mac facts (macOS version and build, chip, LocAI version).

It never posts transcripts, email or reminder text, calendar titles, contact names, tokens, or home-folder paths. Three layers enforce that:

1. A probe can return only a status, a code (`UPPER_SNAKE`), a duration, and numeric or true/false metrics. The kit drops every other field (`sanitizeResult`). The one exception is the scrubbed failure `detail` of a `"detail": true` probe (see the `ci` stage above).
2. Mac facts must match fixed shapes (for example `26.1`, `25B78`, `Apple M4 Pro`), or they read `unknown`.
3. Before posting, the whole comment is scanned for home paths, emails, GitHub tokens, API keys, bearer tokens, private keys, and tailnet host names. Any hit blocks the post, and nothing leaves the Mac.

Raw probe output (compiler logs and so on) stays in `.locai/probe/logs/` on the Mac. `.locai/` is git-ignored.

## The receipt

Each comment is a short table followed by a fenced JSON receipt between `<!-- locai:probe-receipt:begin -->` and `<!-- locai:probe-receipt:end -->`, plus a key marker `<!-- locai:upsert:probe:<sha>:<stage> -->`.

```json
{
  "schema": "locai.probe-receipt/1",
  "repo": "tylerboor-gif/LocAI-Studio",
  "commit": "<40-character commit SHA>",
  "expectedCommit": "<the SHA given with --sha, or the commit itself>",
  "tree": "<40-character git tree hash of that commit>",
  "stage": "foundations-a",
  "kitVersion": "1.0.0",
  "probeListSha256": "<sha256 of scripts/probe/probe-list.json at that commit>",
  "validity": "VALID",
  "invalidReasons": [],
  "mac": { "macos": "26.1", "build": "25B78", "chip": "Apple M4 Pro", "locaiVersion": "6.8.6.4", "platform": "darwin" },
  "startedAt": "2026-11-07T15:00:00.000Z",
  "finishedAt": "2026-11-07T15:04:12.000Z",
  "results": [
    { "id": "swift-speech-helper-build", "status": "pass", "code": "OK", "durationMs": 41250, "metrics": {} }
  ],
  "counts": { "pass": 1, "fail": 0, "notRun": 0 },
  "payloadSha256": "<sha256 of the canonical JSON of every field above>"
}
```

- **status** is `pass`, `fail`, or `not-run`. NOT RUN is never counted as passing. Codes explain why, for example `PLATFORM`, `TOOLCHAIN_MISSING`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `TIMEOUT`, `EXIT_1`, or `PROBE_THREW`.
- **validity** is `INVALID` when the working tree had uncommitted or untracked changes (`DIRTY_TREE`), when HEAD wasn't the SHA given with `--sha` (`HEAD_MISMATCH`), or when the folder isn't a git checkout. A probe that changes the tree while it runs also makes the receipt INVALID. An INVALID receipt can still be posted, but its heading says **INVALID, not evidence of passing**.
- **payloadSha256** is the sha256 of the receipt as canonical JSON (keys sorted at every level), excluding the `payloadSha256` field itself.

**Duplicates.** One comment per commit and stage. Re-running the same SHA and stage edits that comment instead of adding a new one. The approval preview says which comment it will replace.

**Outbox.** Every run is written to `.locai/probe/outbox/<sha>-<stage>.json` before anything is posted, so a lost connection loses nothing. `--resend` posts the saved receipt again.

## Checking a receipt (anyone, no Ty needed)

```bash
npm run probe:verify -- --sha <40-character sha> --stage <name>
```

It reads the tracking issue's comments through the GitHub API, using `GITHUB_TOKEN`, `GH_TOKEN`, or `gh auth token`. It finds the one comment for that commit and stage, then checks the schema, commit, stage, tree, payload hash, and the probe-list hash against the list at that commit. It uses the local clone when it has the commit and falls back to the GitHub API when it doesn't. Options: `--issue N`, `--comment-file <saved comment body>` (works offline), and `--json`.

| Verdict | Meaning | Exit code |
|---|---|---|
| `VERIFIED` | Well formed, bound to that exact commit and tree, untampered, and VALID. Individual probes may still have failed; the output lists them. | 0 |
| `LABELED_INVALID` | Untampered, but the receipt itself says INVALID (dirty tree or wrong HEAD). | 1 |
| `REJECTED` | A check failed: schema, commit, stage, tree, payload hash, or probe list. | 1 |
| `DUPLICATE` | More than one comment carries the same commit-and-stage key. | 1 |
| `NOT_FOUND` | No receipt for that commit and stage. | 1 |

**In CI, without anyone's connector:** the workflow `.github/workflows/probe-receipt-verify.yml` runs the same verifier with GitHub's built-in workflow token:
- **automatically,** when a receipt comment is posted or edited on #101 (once the workflow is on `main`; GitHub runs comment-triggered workflows from the default branch);
- **by hand,** from Actions → "LocAI probe receipt verify" → Run workflow, with the SHA and stage;
- **as a smoke test,** on any push that changes the verifier, re-checking the first real receipt (`4f89eb6`, `foundations-a`).

The verdict appears in the run summary.

## Adding probes (builders)

Probes are listed in `scripts/probe/probe-list.json`. Each build adds its probes there and names them in a stage.

```json
"my-probe": { "title": "Plain words for Ty", "kind": "module", "module": "scripts/probe/probes/my-probe.mjs", "platform": "darwin", "timeoutSec": 60 }
```

- `kind: "npm"` runs an npm script (`"script": "tai:speech:build"`); exit 0 means pass. Its output goes to the local log only.
- `kind: "module"` exports `async run(ctx)` and returns `{ status, code, metrics }`. `ctx` has `root`, `identity`, `platform`, `exec`, `fetchImpl`, and `ask` (null when no one is at the keyboard).
- `platform` is `any`, `darwin`, or `linux`. `requires: ["swiftc"]` reports NOT RUN `TOOLCHAIN_MISSING` when the tool is absent.
- Probes must not create, delete, or send anything (no calendar writes, no recording, no paid calls). Anything that needs Ty's eyes uses `ctx.ask` and reports NOT RUN without an answer.

Current stages:

- `foundations-a` (Owner Stop A): kit self-check, launcher, Swift helper and native builds, native check, three Swift simulations, the #88 notification banner check, and the Gate 6 echo experiment (NOT RUN `PENDING_GATE_6` until Gate 6 lands).
- `foundations-b` (Owner Stop B): launcher, native builds and check, playback sim, Pocket voice (claim `v6864.pocket_first_audio`), Pocket runtime bench, the echo experiment, design lint, #88.
- `foundations-c` (Owner Stop C): launcher, native builds and check, playback and Apple-tools sims, Pocket voice, the echo experiment (now names its cause: `NO_GENERATED_SPEECH`, `LISTENING_REFUSED_*`), the Reminders and Mail readers (`reminders-reader`, `mail-reader`: permission, switch, latency, counts; `READER_OFF` is NOT RUN), design lint, #88.
- `knowing-a` (Owner Checkpoint A): launcher, native builds and check, design lint, `background-presence-retired`, `knowing-fixtures`, `knowing-responsiveness` (live conversation against background indexing; run once normally and once with `LOCAI_PRIORITY_OFF=1 … --no-post` for "before").
- `ready-a` (v6.8.6.6 Owner Checkpoint A): launcher, native builds and check, design lint, `knowing-ready`, then Astra's voice sequence **in the voice the app selected**: `ready-voice-cold-warm` (steps 1–2), `ready-voice-overlap` (3: a reply while local Qwen generates; the measured overlap `s3OverlapMs` is reported and no overlap is `NOT_EXERCISED`, never a pass), `ready-voice-background` (4: while the Shelf is re-scanned; needs a Shelf folder), `ready-voice-failure` (5: the Pocket worker is stopped on purpose; the pass is Apple with the reason on the receipt), `ready-voice-stop` (6–7: Stop mid-reply; nothing of it may play after; a new reply within 1 s), `knowing-responsiveness` (the heavier p50/p95 load), `ready-voice-extra` (load time and memory of the other installed voices, reported only) and `mail-reader`. Each step reports `sNSelectedSpoke`, `sNWaitForWorkerMs`, `sNSynthesisMs`, `sNPlaybackStartMs`, the fallback reason as a flag, `sNSlowWhile_*`, `sNQwenBusy` and `sNPocketThreads`. Start LocAI fresh, open it in the browser, then run it straight away. It speaks fixed sentences aloud.
- `knowing-b` (Owner Checkpoint B): launcher, **`knowing-ready`**, native builds and check, design lint, `knowing-fixtures`. `knowing-ready` measures "Keep TAI ready while LocAI is open": it cannot restart LocAI or force anything cold, so **start LocAI fresh (`npm run dev`), open it in the browser, then run the stage straight away**. It reports when each part (LocAI Senses, LocAI Voice, Pocket with the voice the app selected, Apple's model, Qwen) first reports ready (`*ReadyMs`; `coldStart` false means everything was already warm, so those are not cold times), which engine spoke the first reply (it says one word, "Ready.", aloud; `FIRST_REPLY_NOT_POCKET` fails; expected Pocket), and resident memory of the workers and helpers with everything warm. It reads the app's own keep-ready trace from the launcher and stops within seconds with a specific code (`APP_NEVER_PREPARED`, `APP_SKIPPED_*`, `APP_VOICE_NOT_POCKET`, `APP_VOICE_NOT_INSTALLED`, `POCKET_WARM_FAILED`) instead of waiting; the wait is 90 s. `npm run probe -- --stage knowing-ready-only` runs just this probe for a fast check.
- `browse-a` (v6.8.7.1 Owner Checkpoint A): kit, launcher, native build, `browser-sim-mac`, `capture-shield-gallery`, design lint.
- `ci` and `sandbox-ci` (v6.8.7.1): see "The `ci` stage" above.
- `browse-b` (v6.8.7.1 Owner Checkpoint B): `browse-a` plus live search per engine (fixed query), three fixed public pages, first words on Apple and Qwen for a fresh question, each Commit rule on the real app, Stop during the telegraph delay, and Ty's takeover (asks you to click once in LocAI Browser). Needs LocAI running with web pages switched on.
- `pickup-a` (v6.8.7.3 Owner Checkpoint A): kit, launcher, native builds and the check-up package, `insights-apple-bridge` (in a temp root with a guard on the real stores; a failure is coded by its step, e.g. `WAIT_TAI_SPEAKING`, `REAL_STORE_WRITTEN`), `insights-evals` (time split per phase and sample, a reason for every missing judge score, a deadline per phase), `insights-hardware-sample` (available memory, Qwen's footprint), `pickup-web-count` (exact counting on the web-answer path), `pickup-routing-cost` (what deciding alongside Apple costs a light turn), `pickup-routing-flagged` (a flagged turn reaches Qwen and its follow-up carries history), `pickup-pcc-quota` (the private cloud's quota read), `pickup-pcc-escalation` (one real escalation through the TAI Cloud shortcut; it asks Ty first), `pickup-bargein` (time from Ty's voice to TAI's silence under both settings; Ty speaks when asked), `pickup-say-automation` (a Say fires with no conversation open; Ty presses Enter when he hears it), `pickup-memory` (Apple's real model on probe-marked memories, all removed after) and `pickup-store-import` (conversations and settings copied to the Mac, counts matching). Start LocAI and Qwen first.
- `pickup-b` (v6.8.7.3 Owner Checkpoint B): everything in `pickup-a`, then the Desk Lab and the replicator: `pickup-desk-camera-share` (whether the page and LocAI Senses share the desk webcam; Ty starts the Desk Lab), `pickup-desk-performance` (frame rates, joints delay and processor use over a 20-second run; Ty says whether it looked smooth), `pickup-replica-closeup` (what holding the iPhone ready costs; Ty makes two short Desk Lab runs, one per close-up camera), `desk-pickup` and `desk-handling` (the Desk Lab's pick-up copy and its six ways of handling, replacing the old raise-and-frame steps `pickup-replica-lift` and `pickup-replica-gestures`, which were deleted; see Stage `desk-1`), `pickup-replica-look` (TAI is shown the object only when it is enlarged; Ty lifts, handles, then enlarges with a Qwen conversation on) and `pickup-objects` (the kept-objects store through the running launcher with a probe-marked picture; nothing for Ty to do, his own kept objects are only counted). Start LocAI and Qwen, shut the sandbox Mac down, and have an object to hold; the iPhone is optional. After Checkpoint B: `pickup-bargein` failures carry a reason (`…_NOT_STOPPED_YIELDED`, `_ECHO`, `_TOO_FEW_WORDS`, …); `pickup-routing-flagged` adds `FOLLOW_UP_HISTORY_NOT_REPORTED`; `pickup-memory` reports NOT RUN `AGING_ROUTE_OFF` when the aging switch is off; `pickup-replica-lift` fails `CUTOUT_IS_THE_WHOLE_PICTURE` when the cut-out is as large as the still.
- `desk-1` (v6.8.7.3 Desk Lab rework): kit, launcher, native builds, then nine Desk Lab probes that read the page's own numbers-and-flags rows for this exact commit: `desk-calibration`, `desk-reference-noise`, `desk-objects`, `desk-select`, `desk-pickup`, `desk-handling`, `desk-hold-rates`, `desk-speed`, `desk-replay`. See "Stage `desk-1`" below.
- `desk-2` (v6.8.7.3 Desk Checkpoint 2, TAI on the Desk Lab): kit, launcher, native builds, then five probes reading the Checkpoint 2 rows: `desk2-tai-preview`, `desk2-hand-to-tai`, `desk2-sides`, `desk2-names`, `desk2-look-switch`. v6.8.8 D2 took `desk2-what-is-this` and `desk2-where-to-start` out of this stage's list (desk routing moved to U2, whose checkpoint runs them in stage `talk-1`); they stay in the probe list. `desk2-hand-to-tai` also reports which model looked (`byApple`, `byQwen`), `refused`, `medianAppleAnswerMs`, `worstAppleAnswerMs`: with no conversation open, Apple's on-device model answers. See "Stage `desk-2`" below.
- `desk-3-capture-measure` (v6.8.8 Block D, D0): kit, launcher, native builds, then `desk3-capture-measure` (one question) and `desk3-capture-measure-closeup`. Measures the held-object cut-out three ways (cropCaps, cropPalm, cropPerson) and where each no-foreground was decided; report-only. See "Stage `desk-3-capture-measure`" below.
- `desk-3` (v6.8.8 Block D, D1R and D2): kit, launcher, native builds, then `desk3-capture`, `desk3-turntable`, `desk3-handling` and `desk3-dock`. Capture from the hand of three objects (Ty holds each up and presses "Capture what I’m holding"), the turntable by arrow key, handling a kept copy (grab, push, swipe, five each), and Mini TAI's placements while a chat scrolls. See "Stage `desk-3`" below.
- `onit-0` (v6.8.7.4 Checkpoint 0, measure first): kit, launcher, native builds, the check-up package, then `onit-turns` (asks Ty to press **Run the speed check** on Health's "Feels fast" card: thirteen fixed questions typed through the real conversation and spoken aloud; reports the five light turns), `onit-turns-thinking`, `onit-turns-follow-up`, `onit-turns-waits`, `onit-week` and `onit-week-waits` (the last seven days of turn records), `onit-typed-output` (Qwen's "Follows instructions": the old wording against the new on the same five messages), `insights-hardware-sample` and `insights-checkup-quick`. See "Stage `onit-0`" below. Start LocAI and Qwen first.
- `onit-a` (v6.8.7.4 Owner Checkpoint A): see "Stage `onit-a`" below.
- `onit-b-speed`, `onit-b-spoken`, `onit-b-jobs`, `onit-b-mac`, `onit-b-heartbeat`, `onit-b-continuity`, `onit-b-desk`, `onit-b-checkup`, `onit-b-week` (v6.8.7.4 Owner Checkpoint B): see "v6.8.7.4: `onit-b` in parts" above.
- `hub-0` (v6.8.7.5 Checkpoint 0, about one minute): kit, launcher, then `hub-edge`. Ty opens Hub › Mission Control with any job's Board showing and answers y once. The Hub page writes a numbers-and-flags row (suite `hub-edge`, `src/utils/hubEdge.ts`) whenever its bottom edge changes; the probe reads the newest one for this exact commit (rows from the last 30 minutes count, so opening the Hub first is fine). Pass `REACHES_EDGE` (the Hub, its page and the jobs column end within 1 px of the window's bottom); fail `HUB_SHORT_OF_EDGE`; not run `NO_EDGE_ROW` (restart LocAI so it runs this commit), `NO_BOARD_SHOWN`, plus the usual `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Metrics: `windowHeight`, `hubGap`, `jobsGap`, `mountGap`, `boardGap` (the Board card is content-height; reported only), `hasBoard`, `reachesEdge`, `rows`, `waitedMs`.
- `hub-1` (v6.8.7.5 Checkpoint 1, two parts, one y each): kit, launcher, then `hub-talk` and `hub-host`. Each reads a numbers-and-codes row the Hub page wrote for this exact commit (`src/utils/hubProbeRows.ts`; rows from the last hour count). `hub-talk`: after Ty runs the "Tiny stateful website" job (Go, Steer now, Ask now) and selects it, reads the conversation counts. It is ready once the job is finished, stopped or paused for Ty's decision (Gate 3b: no accepted job needed). Pass `TALK_COMPLETE` when go ≥ 1, steer ≥ 1, notesDeliveredOnce ≥ 1 and askReplied ≥ ask ≥ 1; fail `NO_GO`, `NO_STEER`, `NOTE_NOT_DELIVERED`, `NO_ASK`, `ASK_NOT_ANSWERED`; not run `NO_TALK_ROW`, `JOB_NOT_ENDED`. The row is written only for a job that has a conversation (a note or an Ask now). Metrics: `go`, `steer`, `queue`, `ask`, `askReplied`, `askFailed`, `accept`, `notesSent`, `notesDelivered`, `notesUndelivered`, `notesDeliveredOnce`, `memberQuestions`, `memberAnswered`, `memberOpen`, `tasks`, `tasksDone`, `finished`, `stopped`, `pausedForDecision` (the end state), `benchmark`; `accept` is reported, not required. `hub-host`: after Ty opens "Chess Smoke Take a-billion" › Open artifact and tries e2 to e4, reads the artifact viewer's Host line. The code names the first refusal as `HOST_<CAPABILITY>_<OUTCOME>` (expected `HOST_STATE_WRITE_UNDECLARED`), or the newest outcome when nothing was refused; fail `HOST_NO_REQUESTS`; not run `NO_HOST_ROW` (no artifact asked the host anything on this commit). Metrics: `receipts`, `completed`, `denied`, `failed`, `stateWriteUndeclared`, `stateReadUndeclared`, `modelRefused`, `permissionDenied`. Both: `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`, and `rows`, `waitedMs`.
- `hub-chess` (v6.8.7.5 Checkpoint 2, two parts, one y each): kit, launcher, then `hub-chess-build` and `hub-chess-play`. Each reads a numbers-and-flags row the page wrote for this exact commit (`src/utils/hubProbeRows.ts`; rows from the last hour count). Ty does the paid steps in the app himself; the probe never spends, creates or sends.
  - `hub-chess-build`: after Ty makes a job from "What do you want?", presses Go and it ends, he selects it. Reads suite `hub-build`: brief lines, questions asked and answered, plan check, Go, steer, whether live proof was approved or declined, criteria proven live / rehearsed / passed by a reviewer / not proven / failed or not run, and `openWorst` with `openEvents`, `openReply`, `openDesk`, `openPoll`, `openWarm`, `openCall` (the most launcher connections held at one moment during the run, for Gate 10). Pass: `BUILT`, `BUILT_LIVE_PROOF_APPROVED`, `BUILT_LIVE_PROOF_DECLINED`. Fail: `NOT_FROM_BRIEF`, `NO_GO`, `PLAN_CHECK_FAILED`, `QUESTION_NOT_ANSWERED`, `NOTHING_BUILT`, `LIVE_PROOF_NOT_ASKED`. Not run: `NO_BUILD_ROW`, `JOB_NOT_ENDED`.
  - `hub-chess-play`: Ty opens the artifact and plays three moves, letting the other side reply. Reads suite `hub-play` (what the page asked the host for). **It passes only if a live model call completed**: `MODEL_MOVED` (or `MODEL_MOVED_BUT_A_CALL_WAS_UNDECLARED`). Fail names the cause: `CALL_UNDECLARED`, `PERMISSION_DENIED`, `MODEL_REFUSED`, `MODEL_CALL_FAILED`, `MODEL_NEVER_ASKED`, `PAGE_ASKED_THE_HOST_FOR_NOTHING`. Not run: `NO_PLAY_ROW`. It also reports, for the first-open flicker Hold, the viewer's counts from the first five seconds of the artifact's first open (suite `hub-open`): `stageHeightChanges`, `frameSizeReports`, `scrollbarToggles` (`openMeasured` is false when no such row exists). These are measurements only; nothing was changed for the flicker.
- `hub-build` (v6.8.7.5 Gate 7, Checkpoint 3, two parts, one instruction and one y each; owner time under a minute per part): `npm run probe -- --stage hub-build --sha <tip>`. Ty does the paid steps in the app himself; the probe never spends, creates or sends. It reports numbers and flags only. Rule for this stage: a diagnosable failure is a failure with a code, never "not run".
  - `hub-build-run` (`scripts/probe/probes/hub-build-run.mjs`): Ty selects the job he started with Fix with the Hub (Hub › Mission Control › the job). Reads the page's own row for this commit (suite `hub-build`). Reports: `tasks`, `tasksDone`, `repairs`, `go`, `writingOverlaps` (must be 0), `remoteChecksPassed`, `remoteChecksFailed`, `packEntries` against `packCap`, `providerCopiesDeleted`, `providerCopiesNotDeleted`, `stoppedAtProvider`, `stopUnconfirmed`, `diffFiles` / `diffAdded` / `diffRemoved`, `openWorst` with `openEvents`, `openReply`, `openDesk`, `openPoll`, `openWarm`, `openCall`, `openHub`, and `launcherWaitWorstMs` (the connection numbers are reported, never judged). Corrective 2 added: `planningCostMilliUsd`, `planningEstimateMilliUsd`, `planningLimitMilliUsd` (money in thousandths of a dollar); `largestToolResultTokens`, `toolResultsCut`, `planningToolCalls` (the largest tool result is reported, not judged); `remoteCallsShown`, `remoteCallsNotSent`, `remoteCallEstimateMilliUsd`. Pass: `RESULT_REACHED`, `RESULT_REACHED_PROVIDER_COPY_NOT_DELETED`. Fail: `JOB_NOT_FROM_A_TICKET`, `JOB_STILL_WORKING`, `CONSENT_SHEET_NOT_APPROVED`, `PUBLISHING_GRANT_NOT_APPROVED`, `WRITERS_OVERLAPPED`, `PACK_OVER_THE_CAP`, `PLANNING_COST_OVER_ITS_LIMIT`, `REMOTE_CALL_OVER_THE_CEILING`, `STOPPED_BEFORE_A_RESULT`, `STOPPED_PROVIDER_NOT_CONFIRMED`, `NO_REMOTE_CHECK_RETURNED`, `REMOTE_CHECK_FAILED`, `LAST_REMOTE_CHECK_NOT_PUSHED`, `NOTHING_BUILT`, `WAITING_FOR_YOUR_DECISION`. Not run, only when there is nothing to read: `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`, `NO_BUILD_ROW`.
  - `hub-build-pr` (`scripts/probe/probes/hub-build-pr.mjs`): Ty scrolls the same job's Job tab to the "Draft pull request" line. Reads LocAI's own record from the same row plus one read-only GitHub lookup (GET the pull request by number, with the Keychain credential LocAI's GitHub integration uses). Passes only if the pull request is open, a draft, targets the recorded base branch (the branch the job's copy was staged from, not "main" by default), comes from the job's branch `locai/issue-<n>-job-<id>`, and its title and body carry no closing keyword. Pass: `DRAFT_PR_READY`, `DRAFT_PR_READY_TICKET_IN_REVIEW`. Fail: `JOB_NOT_FROM_A_TICKET`, `NO_DRAFT_PR_RECORDED`, `RECORD_SAYS_NOT_A_DRAFT`, `NO_BASE_BRANCH_RECORDED`, `RECORD_SAYS_TARGET_NOT_THE_BASE_BRANCH`, `GITHUB_NOT_LOOKED_UP`, `PR_NOT_FOUND_ON_GITHUB`, `GITHUB_LOOKUP_FAILED` (with the HTTP status as a number), `PR_ALREADY_MERGED`, `PR_CLOSED`, `PR_NOT_A_DRAFT`, `PR_TARGET_NOT_THE_BASE_BRANCH`, `PR_NOT_FROM_THE_JOB_BRANCH`, `PR_HAS_A_CLOSING_KEYWORD`. The row carries `prTargetsBase` and `baseBranchKey`, a number made from the branch name, never the name; the probe makes the same number from the PR's target on GitHub and compares.
- `hub-tai` (v6.8.7.5 Gate 8, Checkpoint 4, two parts, one y each; owner time under a minute per part): `npm run probe -- --stage hub-tai --sha <tip>`. Kit, launcher, then `hub-tai-start` and `hub-tai-answer`. Ty does the paid steps by voice himself; the probe never spends, creates or sends. Each part reads the numbers-and-flags row the page wrote for this commit (suite `hub-tai`, `src/utils/hubProbeRows.ts` `taiRow`): never Ty's words, a question, an answer or a name. Reported, never judged: `openWorst` with `openEvents`, `openReply`, `openDesk`, `openPoll`, `openWarm`, `openCall`, `openHub`, `launcherWaitWorstMs`, and the switch and limits as they are now. Also reported, never judged (numbers, for turns taken with the Hub switch ON and OFF separately; source `src/utils/tai/controls/speed.ts`): `soundOnTurns` / `soundOffTurns` (spoken turns heard), `soundOnMedianMs` / `soundOffMedianMs` and `soundOnLastMs` / `soundOffLastMs` (end of Ty's speech to first sound), `decidedOnTurns` / `decidedOffTurns` and `decisionOnMedianMs` / `decisionOffMedianMs` (turns that waited for the routing decision, and that wait), `undecidedOnTurns` / `undecidedOffTurns` (turns that took no decision). Both parts report them; Checkpoint 4 produces both sides (Hub on in steps 3 and 4, off in step 6). Rule for this stage: a diagnosable failure is a failure with a code, never "not run".
  - `hub-tai-start`: Ty shows TAI › Today › What TAI is working on. Pass: `STARTED_AND_TAI_PRESSED_GO`, `STARTED_AND_YOU_PRESSED_GO`, `STARTED_PLAN_WAITING_ON_YOU`. Fail: `NO_JOB_STARTED_BY_TAI`, `STARTED_WITH_THE_SWITCH_OFF`, `STARTED_WITHOUT_BOTH_LIMITS`, `STOPPED_BEFORE_A_PLAN`, `PLAN_WAITING_ON_YOUR_ANSWER`, `PLAN_NOT_READY_YET`, `PLAN_HAS_NO_ESTIMATE`, `ESTIMATE_OVER_THE_PER_JOB_LIMIT`, `TAI_PRESSED_GO_OVER_THE_PER_JOB_LIMIT`, `TAI_PRESSED_GO_WITH_A_FAILED_PLAN_CHECK`. Not run: `NO_TAI_HUB_ROW`.
  - `hub-tai-answer`: after Ty answered a relayed question by voice. Pass: `SPOKEN_ANSWER_REACHED_THE_MEMBER_ONCE`. Fail: `NO_JOB_STARTED_BY_TAI`, `NO_QUESTION_WAS_ASKED`, `TAI_ANSWERED_ITSELF_NOTHING_RELAYED`, `QUESTION_NOT_RELAYED`, `QUESTION_STILL_WAITING_ON_YOU`, `ANSWER_NOT_CARRIED_BY_TAI`, `ANSWER_REACHED_THE_MEMBER_TWICE`, `ANSWER_DID_NOT_REACH_THE_MEMBER`, `ANSWER_WAS_TYPED_NOT_SPOKEN`. Not run: `NO_TAI_HUB_ROW`.
- `talk-1` (v6.8.8 U2, Checkpoint U2, one part, one y; about 10 minutes of Ty's time, no spend): `npm run probe -- --stage talk-1 --sha <tip>`. Kit, launcher, `talk`, then `desk2-what-is-this` and `desk2-where-to-start` (unchanged, moved here from `desk-2` by D2). See "Stage `talk-1`" below.
- `afm-2` (v6.8.8 P0, Checkpoint P0, about 10 minutes of Ty's time, one y, no spend; two calls of the free daily Private Cloud Compute allowance): `npm run probe -- --stage afm-2 --sha <commit>`. Kit, OS build, launcher, native builds, then eight `afm2-*` programs run on the Mac and `afm2-picture-compare`. See "Stage `afm-2`" below.
- `fixture`: used by the Linux tests.

## Stage `desk-1`

Run with the Desk Lab open in LocAI (Test Lab → Desk Lab). Each probe tells Ty what to do, then reads the rows the page recorded (`DeskRecords` in `src/utils/tai/senses/deskProtocol.ts`) since the probe began. Receipts carry counts, timings, true/false and codes only. Every probe also reports NOT RUN `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED` or `OWNER_SKIPPED` as usual. `desk-hold-rates` and `desk-speed` always ask for their own run, because the kit gives probes no stage start time.

| Probe | Pass | Fail | Not run |
|---|---|---|---|
| `desk-calibration` | `CALIBRATION_SAVED` (a `desk-calibrated` row with `saved`) | `CALIBRATION_NOT_SAVED` | `NO_CALIBRATION_RECORDED` |
| `desk-reference-noise` | `MEASURED` (8 or more watching seconds with no hands) | `DESK_NEVER_WATCHING` | `TOO_FEW_QUIET_SECONDS` |
| `desk-objects` | `THREE_OUTLINED` (3 or more numbers appeared; last row per number) | `FEWER_THAN_THREE` | `NO_OBJECT_RECORDED` |
| `desk-select` | `SELECTED_BY_POINT` (3 or more by point), `SELECTED_BY_POINT_AND_GRAB` (and one by grab) | `POINT_SELECTED_FEWER` | `NO_SELECTION_RECORDED` |
| `desk-pickup` | `PEELED_ON_PICKUP` (a found pickup lift and Ty saw the copy) | `NO_PICKUP_LIFT`, `OWNER_SAW_NO_COPY` | `NO_LIFT_RECORDED`, `OWNER_DID_NOT_ANSWER` |
| `desk-handling` | `ALL_HANDLED` (grab, move, turn, twoHand, shove and dock each seen) | `HANDLING_NOT_RECOGNISED` (names `missing…` flags) | `NO_GESTURE_RECORDED` |
| `desk-hold-rates` | `MEASURED_BOTH`, `MEASURED_PINCH_ONLY`, `MEASURED_FIST_ONLY` (20 or more frames per shape) | none | `NO_HOLD_RECORDED`, `TOO_FEW_HOLD_FRAMES` |
| `desk-speed` | `MEASURED_30` (5 or more seconds at 25+ analysed a second, median 24+) | `NOT_30_WHILE_MOVING` (10 or more hand seconds) | `TOO_FEW_SECONDS` |
| `desk-replay` | `REPLAYED` (replay frames above 0) | `REPLAY_EMPTY` | `NO_CLIP_RECORDED`, `NO_REPLAY_RECORDED` |

## Stage `desk-2`

Same method as `desk-1` (Desk Lab open, Ty does each step, the probe reads the rows the page recorded; classifiers in `scripts/probe/probes/desk2-lib.mjs`, helpers from `desk-lib.mjs`). Rows read: `desk-tai`, `desk-look`, `desk-highlight`, `desk-side`, `desk-name`. Receipts carry counts, true/false and codes only; never a picture, a name or owner text. The first six count rows since the first desk probe of the run began; `desk2-look-switch` counts only its own question (`own: true`) so earlier looks made with the switch on never count. Every probe also reports NOT RUN `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED` or `OWNER_SKIPPED`, and `OWNER_DID_NOT_ANSWER` where it asks Ty a y/n.

| Probe | Pass | Fail | Not run |
|---|---|---|---|
| `desk2-tai-preview` (Start, a hand over TAI, select an object; asks "Was TAI on the camera picture and out of your hands' way?") | `TAI_ON_PICTURE_OUT_OF_THE_WAY` (arrived, movedAside, turned each 1 or more, no `overControl`) | `TAI_OVER_A_CONTROL`, `TAI_NEVER_ARRIVED`, `TAI_DID_NOT_MOVE_ASIDE`, `TAI_DID_NOT_TURN`, `OWNER_SAW_TAI_IN_THE_WAY` | `NO_TAI_RECORDED`, `NO_HAND_OVER_TAI`, `OWNER_DID_NOT_ANSWER` |
| `desk2-what-is-this` (conversation on, point and ask) | `LOOK_ATTACHED_TO_POINTED_OBJECT` | `NO_DEMONSTRATIVE_LOOK`, `LOOK_NOT_ATTACHED`, `LOOK_NOT_FLASHED`, `LOOK_NOT_IN_ACTIVITY` | `NO_LOOK_RECORDED` |
| `desk2-hand-to-tai` (drop a copy on TAI with and without a conversation) | `HANDED_WITH_AND_WITHOUT_CONVERSATION` | `HAND_OVER_NOT_ATTACHED`, `HAND_OVER_NOT_FLASHED`, `HAND_OVER_NOT_IN_ACTIVITY` | `NO_HAND_OVER_RECORDED`, `ONLY_WITH_CONVERSATION`, `ONLY_WITHOUT_CONVERSATION` |
| `desk2-where-to-start` (several objects, "where do I start?"; asks "Did TAI outline the part he was talking about?") | `WHERE_TO_START_HIGHLIGHTED` | `HIGHLIGHT_UNKNOWN_NUMBER`, `NO_HIGHLIGHT`, `OWNER_SAW_NO_OUTLINE` | `NO_DESK_LOOK_RECORDED`, `TOO_FEW_OBJECTS_ON_PICTURE`, `OWNER_DID_NOT_ANSWER` |
| `desk2-sides` (pick up, hold steady, turn; report-only) | `SIDES_ADDED` | `NO_SIDE_ADDED` (only when tried is 1 or more; the metrics say why each try found nothing) | `NO_SIDE_TRIED` |
| `desk2-names` (accept TAI's suggestion by tap; say "call this the …") | `NAMED_BOTH_WAYS` | none | `NO_NAME_RECORDED`, `NO_NAME_BY_OWNER`, `NO_SUGGESTION_ACCEPTED`, `NO_NAME_ACCEPTED_OR_SAID` |
| `desk2-look-switch` (setting off, point and ask) | `NO_LOOK_WITH_SWITCH_OFF` (a refused look) | `LOOKED_WITH_SWITCH_OFF` | `NO_LOOK_ATTEMPTED` |

Metrics: `desk2-tai-preview` arrived, movedAside, turned, underHandRows, overControlRows, left, ownerSaw; `desk2-what-is-this` looks, attached, number, flashed, activity, refused, medianMs; `desk2-hand-to-tai` withConversation, withoutConversation, attached, flashed, activity; `desk2-where-to-start` deskLooks, objectsOnPicture, highlights, highlightsKnown, highlightsUnknown, labelled, ownerSawOutline; `desk2-sides` tried, added, maxSides, then why the tries found nothing: noForeground (nothing reached into the hand), onlyHand (mostly the hand), tooSmall (too small, or the part of the picture around the hand was), tooBig, sliver, noMask (Vision returned no mask), noCopy (a view was found but nothing had been lifted to add it to), and medianRatio (the median, over failed tries that measured one, of the area kept against the object's area at rest; -1 when none did); `desk2-names` suggested, accepted, byOwner; `desk2-look-switch` looks, attached, refused.

## Stage `talk-1`

Command: `npm run probe -- --stage talk-1 --sha <tip>`. About 10 minutes of Ty's time, no spend; it never spends, creates or sends. Steps: `kit-self-check`, `locai-launcher`, `talk`, `desk2-what-is-this`, `desk2-where-to-start` (the last two unchanged, moved from `desk-2` by D2). Helpers in `scripts/probe/probes/talk-lib.mjs` and `talk.mjs`; test `scripts/probe/talk-1.test.mjs`.

- `talk`: one question with eight numbered one-line steps and one y. Ty says four things: "What is the difference between" [a two-second pause] "a violin and a viola?"; "Has Apple released a new MacBook this month?"; "Nice, I like that."; then two minutes of silence; then "What is the capital of Australia?". Per turn `t1` to `t4` it reports Found, ByApple, ByQwen, ByAppleThenQwen, ByLocai, RuleLight, RuleFollowUp, Decided, Joined, Web, RoutingWaitMs and FirstSoundMs. Also reported: `turns`, `scripted`, `t1Pieces`, `t1NewTurn`, `t1Restarted`, `t1OneTurn`, `t1SecondHalfAlone`, `t1SecondHalfOnLightLane`, `t2HandedUp`, `unheardReplaced`, `routingWaitWorstMs`, `t4QuietBeforeSec`, `rereadLastRun`.
  - Pass: `PAUSED_QUESTION_JOINED`, `PAUSED_QUESTION_RESTARTED_WITH_THE_WHOLE_SENTENCE`, `PAUSED_QUESTION_HEARD_AS_ONE_TURN`, `PAUSED_QUESTION_ANSWERED_WHOLE`.
  - Fail: `PAUSED_QUESTION_NOT_FOUND`, `SECOND_HALF_ANSWERED_AS_A_REMARK`, `SECOND_HALF_NOT_JOINED`, `CURRENT_QUESTION_ANSWERED_BY_THE_LIGHT_LANE`, `SOME_SENTENCES_NOT_FOUND`.
  - Not run: `NO_SCRIPTED_TURNS_FOUND`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`.
- The probe reports the routing wait and first sound per turn (Desk Lab off). `unheardReplaced` and `t1Pieces` show which path Ty's pause takes (a late revision of the same turn, or a new turn id).

## Stage `afm-2`

Command: `npm run probe -- --stage afm-2 --sha <commit>`. About 10 minutes of Ty's time. It spends nothing; the one y (asked first) allows two calls of the free daily Private Cloud Compute allowance. Steps: `kit-self-check`, `os-build`, `locai-launcher`, `native-apps-build`, `senses-sdk27-build`, `afm2-pcc-as-model`, `afm2-tools-per-profile`, `afm2-modifiers`, `afm2-tool-call-hook`, `afm2-history-transform`, `afm2-continuity`, `afm2-switch-cost`, `afm2-picture-in-session`, `afm2-picture-compare`. Programs in `scripts/probe/probes/afm2-lib.mjs`, judging in `afm2-steps.mjs`, one thin module per step (`afm2-<case>.mjs`); test `scripts/probe/afm-2.test.mjs` (fake toolchain, fake LocAI Senses). It measures Apple's Dynamic Profiles on Ty's Mac. It changes nothing about how TAI answers.

Each case is its own standalone Swift program, compiled with `xcrun swiftc -parse-as-library -swift-version 5` and run on the Mac. It prints one line `AFM2-RESULT {json}` of numbers, true/false and error codes. The programs and the compiler's output stay in `.locai/probe/logs/afm-2/`.

- A program that does not compile fails with `DOES_NOT_COMPILE`. It carries `errorLine` (in the program), `errorBodyLine` (in the case body in `afm2-lib.mjs`), `errorCol`, `errors`, and in detail `errorKind` (`CANNOT_FIND`, `NO_MEMBER`, `ARGUMENT_LABEL`, `CLOSURE_SHAPE`, `TYPE_MISMATCH`, `RESULT_BUILDER`, `NOT_AVAILABLE`, `COMPILE_ERROR`) and the scrubbed compiler message.
- Common not run: `PLATFORM`, `SDK_27_REQUIRED`, `AFM_UNAVAILABLE`, `MACOS_27_REQUIRED`. Run failures: `RUN_TIMED_OUT`, `RUN_EXIT_<n>`.
- `afm2-pcc-as-model`: first line of its question: "This step spends two calls of your free daily Private Cloud Compute allowance (one from a small test program, one from LocAI Senses)." Fixed prompt "Reply with the single word ready." A standalone program with `Profile{...}.model(PrivateCloudComputeLanguageModel())`, and LocAI Senses through the probe-only module `afm2Probe`, op `pccProfile` (`scripts/tai-native/Senses/AppleProbeAFM2.swift`): it ignores the caller's arguments, makes at most two calls per run of LocAI Senses, and answers numbers and codes only. `.model(_:)` is unproven, so `scripts/tai-native/build.mjs` typechecks those exact lines first (`pccProfileFlags`, `PCC_PROFILE_CHECK_LINES`) and passes `-D LOCAI_PCC_PROFILE` only if they compile; a wrong spelling can never stop LocAI Senses building (the op then answers not-compiled).
  - Pass: `BOTH_ANSWERED`. Fail: `STANDALONE_ONLY`, `SENSES_ONLY`, `NEITHER_ANSWERED`, `STANDALONE_DOES_NOT_COMPILE`. Not run: `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`.
  - Detail `sensesErrorCode` (`SENSES_HAS_NO_AFM2_PROBE`, `SENSES_SPELLING_NOT_COMPILED`, `pcc-error`, ...), `sensesErrorType`, `sensesErrorCase`, `sensesErrorDomain`; metric `sensesErrorNsCode`; the same for the standalone program.
- `afm2-tools-per-profile`: two profiles in one `DynamicProfile`, a tool (`lookupCode`) only in the first. Pass: `TOOL_ONLY_IN_FIRST_PROFILE` (or `..._SECOND_ERRED`). Fail: `FIRST_TURN_FAILED`, `MODEL_DID_NOT_CALL_TOOL_IN_FIRST`, `TOOL_CALLED_ANSWER_LACKS_ITS_RESULT`, `TOOL_CALLED_IN_SECOND_PROFILE`, `SECOND_PROFILE_GAVE_THE_TOOLS_ANSWER`. Metrics `callsInFirst`, `callsInSecond`, `codeInFirst`, `codeInSecond`, `firstMs`, `secondMs`.
- `afm2-modifiers`: four programs: `.temperature(0.2)`, `.reasoningLevel(.light)`, `.reasoningLevel(.deep)`, `.model(SystemLanguageModel.default)`. Per variant `<v>Compiled`, `<v>Answered`, `<v>Correct`, `<v>Ms`. Pass: `ALL_MODIFIERS_RAN`. Fail: `SOME_MODIFIERS_FAILED`, `NO_MODIFIER_RAN`.
- `afm2-tool-call-hook`: `.onToolCall` throws. Pass: `HOOK_REFUSED_ERROR_REACHED_CALLER` (or `..._WRAPPED`). Fail: `TOOL_RAN_DESPITE_HOOK`, `MODEL_DID_NOT_CALL_TOOL`, `HOOK_THREW_BUT_TURN_ANSWERED`, `HOOK_ERROR_REACHED_CALLER_WRAPPED_UNNAMED`, `OTHER_ERROR_REACHED_CALLER`. Metrics `threw`, `errorIsHookRefusal`, `hookCalls`, `toolBodyRuns`, `ms`.
- `afm2-history-transform`: a profile with `.historyTransform` keeping the last 2 entries. Two spellings are tried in order (`Array(history.suffix(2))`, then `Transcript(entries: history.suffix(2))`); the first that compiles runs (`variantUsed`). Pass: `TRIMMED_VIEW_STORED_HISTORY_KEPT`. Fail: `TRANSFORM_NEVER_CALLED`, `TRIMMED_PROFILE_STILL_RECALLED`, `STORED_HISTORY_CHANGED`, `STORED_HISTORY_NOT_RECALLED_AFTER`. Metrics `transformCalls`, `transformSawEntries`, `countBefore`, `countAfterShort`, `countAfterFull`, `recalledUnderShort`, `recalledAfter`.
- `afm2-continuity`: a fact told under profile A, recalled under profile B two turns later in one session. Pass: `FACT_RECALLED_ACROSS_SWITCH`. Fail: `FACT_LOST_ACROSS_SWITCH`, `HISTORY_RESET_BY_SWITCH`, `TURN_AFTER_SWITCH_FAILED`. Metrics `recalled`, `countBefore`, `countAfter`, `recallMs`.
- `afm2-switch-cost`: time to first words (`streamResponse`) for five turns staying on one profile and five just after a switch, the same prompts, each session warmed by one turn. Metrics `stayMedianMs`, `stayWorstMs`, `switchMedianMs`, `switchWorstMs`, `switchCostMedianMs`. Pass: `MEASURED`. Fail: `SOME_TURNS_GAVE_NO_WORDS`.
- `afm2-picture-in-session`: a synthetic red square attached in a profile session with two turns of history, then a text recall. Pass: `PICTURE_ANSWERED_IN_SESSION` (or `..._OTHER_WORDS`). Fail: `PICTURE_NOT_ANSWERED_IN_SESSION`. Metrics `pictureMs`, `saidRed`, `countBefore`, `countAfterPicture`, `recalledAfterPicture`.
- `afm2-picture-compare` (platform any): reads the newest numbers-only row (suite `picture-compare`, last 3 hours, this commit) that the Workbench writes. With Ty at the keyboard it waits up to 20 minutes without a question, printing `THIS STEP IS WAITING FOR YOU`, until every answer is marked. Metrics `looks`, `appleScaled`, `qwenAsked`, `qwenAnswered`, `qwenMarked`, `qwenRight`, `qwenMedianMs`, `qwenWorstMs`, `appleAsked`, `appleAnswered`, `appleMarked`, `appleRight`, `appleMedianMs`, `appleWorstMs`, `waitedMs`. Pass: `MARKED`, `PARTLY_MARKED`. Not run: `NO_PICTURE_COMPARE_ROW`, `APPLE_NOT_ASKED`.

## Stage `desk-3-capture-measure`

Command: `npm run probe -- --stage desk-3-capture-measure --sha <tip>`. About 10 minutes of Ty's time, no spend; it never spends, creates or sends. Ty turns on Desk Lab › "Seeing what it saw" › "Measure held objects", holds each object up and presses "Capture what I’m holding" (held objects are tried only during a capture), turns objects (raising each toward the camera at least once), and answers one y/n. Steps: `kit-self-check`, `locai-launcher`, `native-apps-build`, `desk3-capture-measure` (the one question; says the owner time first; path "LocAI › Test Lab › Desk Lab") and `desk3-capture-measure-closeup` (no question; reads the same run; NOT RUN `OWNER_SKIPPED` if the question was not answered y). Helpers in `scripts/probe/probes/desk3-lib.mjs`; test `scripts/probe/desk-3.test.mjs`. Codes: `desk3-capture-measure` PASS `MEASURED`; NOT RUN `MEASURE_SWITCH_OFF` (tries recorded, none measured: the switch was off or LocAI Senses is older than this commit), `NO_ATTEMPT_RECORDED`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. `desk3-capture-measure-closeup` PASS `MEASURED`; NOT RUN `NO_CLOSE_UP_CHOSEN`, `NO_ATTEMPT_RECORDED`, `OWNER_SKIPPED`, `LOCAI_NOT_RUNNING`. Neither fails the cut-out. Metrics per camera: `attempts`; desk only `triedReal`, `foundReal`, `objects`; close-up only `deskAttempts`; medians (`medianCropInstances`, `medianCropGrip`, `medianCropSpanning`, `medianLargestHandShare`, `medianPersonOnHand`, `medianCropShare`, `medianMs`, `medianLift`, `medianCropSpanShare`, `medianCropSurface`); per way (`cropCaps` as the band was, `cropPalm` the cut sized in square palm lengths of the holding hand, so its ratio is square palms, `cropPerson`) `<way>Kept`, `<way>MedianRatio` and a count per reason that occurred; for `cropCaps` and `cropPalm` the kept ratio's spread `<way>RatioUnder6`, `<way>Ratio6To12`, `<way>RatioOver12`; `liftUnknown` (tries where the palm at the desk was not known); where each no-foreground was decided `noFgNoInstance`, `noFgNotInGrip`, `noFgSpanning` (always all three); at most 63 numbers, within the receipt's 64. The whole-frame ways and frame medians are no longer in the receipt; close-up misses `noHand`, `noSize`, `noStill`. Numbers and codes only: never a picture, a mask or owner text. A running step now prints a line at least every 20 s (the quiet line is 15 s, checked every 5 s; it was 30 s), in every stage; owner waits still never count against a step's limit.

## Stage `desk-3`

Command: `npm run probe -- --stage desk-3 --sha <tip>`. About 10 minutes of Ty's time in all, no spend; it never spends, creates or sends. At the top: close spare browser tabs, and leave Desk Lab › Camera › Gesture sensitivity on Normal. Each part gives numbered steps, one line each, and ends with one short question; owner time stated first, full path "LocAI › Hub › Test Lab › Desk Lab › …" to anything pressed. Nothing asks Ty to select, lift, enlarge or make a gesture. While the question waits, the probe reads the Desk Lab's rows every 2 seconds and prints "object N of 3 done: N views kept." as each capture ends (that wait is Ty's and does not count against the step's limit). Steps: `kit-self-check`, `locai-launcher`, `native-apps-build`, `desk3-capture`, `desk3-turntable`, `desk3-handling`, `desk3-dock` (v6.8.8 D2 added the last two; handling comes after the turntable because the turntable starts from the captured copy and a push lets a copy go). Helpers in `scripts/probe/probes/desk3-lib.mjs`; test `scripts/probe/desk-3.test.mjs`. Numbers and codes only: never a picture or owner text.

- `desk3-capture` (about 6 minutes): for each of three objects Ty holds it up in one hand, presses "Capture what I’m holding" (or the C key), and reads the camera picture only: raise it, turn it round, turn it over; then sets it down and takes his hand out of the picture. The capture is its own object and makes a copy from its views. PASS `CAPTURED_THREE` (three or more captures that made a copy with 4 views or more). FAIL `FEWER_THAN_THREE_CAPTURED`. NOT RUN `NO_CAPTURE_RECORDED`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Metrics: `captures`, `objectsCaptured`, `copies`, `tried`, `kept`, `medianViews`, `medianRound`, `medianOver`, `medianMs`, `maxMs`, `views1..3` and `ms1..3`; how each started (`byButton`, `byKey`); how each ended (`endedIdle`, `endedFull`, `endedReleased`, `endedHandGone`, `endedDiscarded`, `endedStopped`); hands in view at the start (`handsAtStart0`, `handsAtStart1`, `handsAtStart2`); `lost` (times the followed hand was lost), `neverFollowed`, `notHeld`; a count per reason for tries that kept nothing (`noForeground`, `onlyHand`, `mostlyHand`, `tooSmall`, `tooBig`, `blurry`, `sameView`, `noMask`); `medianSharp`, `medianHandShare`, `medianDifference` (they set the four capture thresholds) and their spread (`diffUnder002`, `diff002To008`, `diffOver008`); the kept area in square palm lengths (`palmsUnder1`, `palms1To4`, `palms4To12`, `palmsOver12`, `medianPalms`, `medianPalmsTooBig`) and `medianBehind`. v6.8.8 D2 (the cut keeps what is new at the hand): one more step, "Hold it however is natural, including low over the desk."; one more reason `nothingNew`; and `newPictureTries` (a picture with no hand was there to compare with), `newTrustedTries`, `newFallbackTries` (no picture or not trusted: the instance most inside the grip was used), `newRefused` (instances refused as not new), `medianNewShare` (the lowest share of new pixels among the instances used), `medianNewGuard` (the share of the crop's background that differed).
- `desk3-turntable` (about 4 minutes): Ty steps the last captured copy through every view with the right arrow key, keeps it, lets it go, puts it back from Kept objects and steps it again. PASS `KEYS_SHOWED_EVERY_VIEW_AND_RESTORED` (a captured copy with 2 views or more showed every view by key or button, and a copy put back from a kept object with 2 views or more was stepped). FAIL `NOT_EVERY_VIEW_BY_KEY`, `NO_KEPT_TURNTABLE_TURNED`. NOT RUN `NO_TURN_RECORDED`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Metrics: `steps`, `turnOvers`, `byGesture`, `byButton` (gestures are counted, not required), `copiesTurned`, `capturedCopiesTurned`, `copiesEveryViewByKey`, `bestViews`, `bestViewsByKey`, `keptSteps`, `keptViews`, `keptViewsSeen`.
- `desk3-handling` (v6.8.8 D2, about 5 minutes): with the Desk Lab started and a kept copy put on the stage (Kept objects › What’s kept on this Mac › Put on the stage, again after each push or swipe that lets it go), Ty grabs and moves it five times, pushes it away five times and swipes it sideways five times. Reads its own question's rows: `replica-gesture`, `desk-hold`, `desk-shove`. PASS `GRABBED_PUSHED_AND_SWIPED` (five grabs, pushes and swipes or more, and no copy let go while its hand was still closed). FAIL `DROPPED_WHILE_CLOSED`, `FEWER_THAN_FIVE_GRABS`, `FEWER_THAN_FIVE_PUSHES`, `FEWER_THAN_FIVE_SWIPES`. NOT RUN `NO_HANDLING_RECORDED`, plus the usual three. Metrics: `asked`, `grabs`, `drops`, `dropsByOpen`, `dropsByLost`, `dropsWhileClosed`, `docks`, `pinchHoldRate`, `fistHoldRate`, `pinchGrabs`, `fistGrabs`, `pushes`, `swipes`; over every open-hand move that started on the copy: `moves`, `movesFired`, `movesStayedOpen`, `medianMoveDistance`, `medianMoveSpeed`, `medianMoveAngle` (from "away from you"), `medianFiredSpeed`, `medianNotFiredSpeed`, `failedDistance`, `failedSpeed`, `failedDirection`, `failedNotOpen`, `awayFromHands`, `medianAwayVsCornersDeg` (the angle between "away" learned from the hands and the corners' value).
- `desk3-dock` (v6.8.8 D2, about 2 minutes): Ty opens a chat that has an artifact, opens the artifact and scrolls the chat for about 20 seconds. Reads the page's `tai-dock` rows since its own question (src/components/tai/dockStats.ts): report-only, PASS `PLACEMENTS_COUNTED`, NOT RUN `NO_PLACEMENT_RECORDED`. Metrics: `rows`, `placements`, a count per trigger (`trigFirst`, `trigScroll`, `trigResize`, `trigRoute`, `trigMutation`, `trigObserver`, `trigTransition`, `trigHorizon`, `trigOwner`, `trigDesk`) and per result (`resClear`, `resLeastCrowded`, `resNoSafeRegion`, `resOwner`), `moved`, `sizeChanged`, `kept` (stayed without re-deciding), `idle`, `movedUnasked`, `maxPerSecond`, `maxIdlePerSecond`, `costMsMax`, `medianCostMs`, `costMsTotal`, `windowMs`.
- Rows the page records: `desk-capture` (one per capture that ended), `desk-side` (one per try; now with `held`, `following` and `hands`), `desk-turntable` (one per step or turn-over; now with `captured`). The old `desk2-sides` step reads the same `desk-side` rows; its instruction now describes the new way.

## Stage `onit-0`

The turn probes read LocAI's own turn records from the launcher. A record's text is compared to the script's fixed sentences (`scripts/probe/onit-script.json`) inside the probe and never leaves it; receipts carry counts, milliseconds and token counts.

| Probe | Pass | Fail | Not run |
|---|---|---|---|
| `onit-turns`, `onit-turns-thinking`, `onit-turns-follow-up` | `MEASURED` (every scripted turn of that kind has a record, and at least one had a sound) | `SPEED_CHECK_INCOMPLETE`, `NO_REPLY_HAD_A_SOUND` | `NO_SPEED_CHECK_TURNS`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`, `LOCAI_NOT_RUNNING` |
| `onit-turns-waits` | `MEASURED` | `NO_WAITS_RECORDED` | `NO_SPEED_CHECK_TURNS` |
| `onit-week` | `MEASURED` | none | `NO_TURNS_IN_SEVEN_DAYS` |
| `onit-week-waits` | `MEASURED` | none | `NO_WAITS_RECORDED_YET` |
| `onit-typed-output` (report only) | `HARNESS_OLD_WORDING_WAS_THE_CAUSE`, `MODEL_ONE_FORM_EVEN_WITH_VALUES_LISTED`, `MODEL_INVALID_WITH_VALUES_LISTED`, `BOTH_WORDINGS_FINE` | none | `QWEN_NOT_READY`, `LOCAI_NOT_RUNNING` |

Turn metrics (per kind, and for the week): `turns`, `scripted`, `withSound`, `soundMedianMs`, `soundWorstTenthMs` (end of speech, or the typed send, to the first sound: the acknowledgment if one played first), medians of each stretch (`toRouteStart`, `routing`, `toBrainRequest`, `brainToFirstWords`, `toFirstWords`, `wordsToVoiceRequest`, `voiceToSound`, `toAnswerSound`, `toAck`, `wholeTurn`, each `…MedianMs`), `beforeRoutingMedianMs` and `beforeRoutingWorstTenthMs` (the named waits before routing, without the routing decision and the end-of-speech delay), `withWaits`, who answered (`byApple`, `byQwen`, `byAppleThenQwen`, `byCloud`, `byNone`), `neverHeard`, `textOnly`, `unheard<Reason>` counts, Qwen (`qwenTurns`, `qwenPromptTokensMedian`, `qwenPromptReadMedianMs`, `qwenCachedTokensMedian`, `qwenTurnsWithCache`, `qwenFirstWordsMedianMs`), `appleFirstTokenMedianMs`, `pressureWarning`, `pressureCritical`. Wait metrics: `<waitName>MedianMs` and `<waitName>WorstMs` for the thirty slowest names. `onit-typed-output`: `messages`, `oldValid`, `oldDistinct`, `oldEmpty`, `newValid`, `newDistinct`, `newEmpty`, `newMedianMs`.

## Stage `onit-a`

v6.8.7.4 Owner Checkpoint A. Same method as `onit-0`: the probes read LocAI's own turn records and the launcher's status on loopback, compare a record's text to the speed check's fixed sentences inside the probe, and post numbers and codes only. Run order: kit, launcher, native builds, then the steps below. Targets come from `scripts/probe/onit-targets.json`.

**Gate 1 (the floor):**

- `onit-a-light`: asks Ty to press **Run the speed check** on Health's "Feels fast" card, then reports the light turns: first sound against 3 s, whether any light turn waited on the routing decision, acknowledgments and head starts.
- `onit-a-thinking`: the thinking turns: acknowledgment by 2 s, answer by 5 s.
- `onit-a-follow-up`: the follow-ups: first sound by 4 s, and Qwen reading its prompt within 1.5 s.
- `onit-turns-waits`: every named wait in those turns (median and worst tenth per name).
- `onit-a-ack`: the acknowledgment played on slow answers and not on quick ones (counts).
- `onit-a-cut-offs`: turns reopened by a late transcript revision, and which rule closed each turn (speed check and seven days; a complete sentence under 1 s); late-revision outcomes by kind (`script…`/`week…LateRevisionRecorded`, `…NewTurn`, `…KeptReplyAudible`, `…Restarted`, `…KeptLookInProgress`).
- `onit-a-apple-refuses`: the two questions Apple's model is known to refuse: who answered each and whether each got an answer sound (no dead end).
- `onit-a-unheard`: replies never heard, by reason (under 10%; replies replaced before any sound counted apart); replies the speed check ended on purpose counted apart as `scriptEnded` (also in `onit-week`, one shared rule).
- `onit-a-starts`: conversation starts over seven days: answered, or ended before a reply and by what.
- `onit-week`, `onit-week-waits`: the seven-day figures, as in `onit-0`.
- `onit-a-desk-look`: asks Ty for one desk look ("what is this?") and reports acknowledgment by 2.5 s, answer by 10 s and each named wait.
- `onit-a-apple-picture` (report only): whether Apple's model can take a picture through the bridge.

**Gate 2 (Qwen stops re-reading):**

- `onit-a-qwen-cache`: over the speed check's Qwen turns. The conversation's first Qwen turn: did it start from the prefix cache (`firstTurnWarm`, `firstTurnCachedTokens`; the warm-up "prime" read the instructions ahead). Every later Qwen turn: median cached and prompt tokens, the cached share, and the median prompt reading time against 1.5 s. Plus the settings that ran (`checkpointIntervalTokens`, `checkpointEntries`, whether either was configured, `primeHistoryOn`), whether the prefix cache and its warm cancellation passed their probes at load (`prefixCacheEnabled`, `warmAbort`), and what priming did (`primeRuns`, `primeRemembered`, `primeYielded`, `primeSystemOnly`, `primeWithHistory`, `lastPrimeTokens`, `lastPrimeBoundaryTokens`, `lastPrimeExact`). Where each Qwen turn's prompt first differs from the warm read before it: `differsRecorded` and, per kind (`none`, `system-fixed`, `system-slow`, `earlier-owner`, `earlier-reply`, `this-turn`), `differs<Kind>` and `differs<Kind>OffsetMedian`. When the turn record carries the prompt's layer sizes, `fixedCharsMedian`, `slowCharsMedian`, `turnCharsMedian` (`promptLayersOnRecord` says whether it did).
- `onit-a-follow-up-shadow` (report only): the speed check's second block (three thinking questions, each followed by a "shadowed" follow-up: the routing decision runs alongside, unused). Qwen's first-words median on plain follow-ups against shadowed ones (`shadowCostMs`), the decision's median time, how many decisions arrived before Qwen's first words, and how many would have said Apple.
- `onit-a-qwen-picture-cache` (report only): picture turns cannot reuse the text prefix in mlx-vlm 0.7.8 (its cache key includes the picture, and a reused start must contain the picture), so this reports that, with the week's look turns' reading time and token counts for comparison.
- `insights-hardware-sample`, `evals-package-build`: as in `onit-0`.
- `onit-a-checkup-layouts`: the quick check-up twice for Qwen, with its real instructions: once in the old layout (Apple runs once alongside, as today) and once in the new layout (only the six skills that send TAI's instructions; v6.8.7.4 Gate 3 added "Picks up where you left off"). The instructions come from the app's own `qwenCheckupInstructions('old' | 'new')` and travel to the check-up on loopback; they are never in the receipt. Per skill: `<skill>OldPassed`, `<skill>NewPassed`, `<skill>Samples`, `<skill>Dropped`; Apple's and Qwen's other skills' pass counts; `oldLabelled`/`newLabelled` (results that say which instructions ran).

| Probe | Pass | Fail | Not run |
|---|---|---|---|
| `onit-a-qwen-cache` | `CACHE_WARM_FROM_FIRST_TURN`, `READ_TARGET_MISSED` (measured; reading over 1.5 s) | `FIRST_TURN_COLD`, `LATER_TURNS_UNCACHED` | `NO_QWEN_TURNS`, `LOCAI_NOT_RUNNING` |
| `onit-a-follow-up-shadow` | `MEASURED` | none | `NO_SHADOWED_TURN` |
| `onit-a-qwen-picture-cache` | none | none | `PICTURE_CACHE_NOT_SUPPORTED` |
| `onit-a-checkup-layouts` | `CHECKUP_NEW_AT_LEAST_OLD` | `CHECKUP_NEW_WORSE` (the dropped skills are `…Dropped: true`), `INSTRUCTIONS_NOT_APPLIED`, `CHECKUP_INCOMPLETE`, `OLD_…`/`NEW_…` + a check-up code, `ENGINE_NOT_SWIFT` | `CHECKUP_INSTRUCTIONS_NOT_EXPORTED`, `CHECKUP_INSTRUCTIONS_UNREADABLE`, `PLATFORM`, `LOCAI_NOT_RUNNING` |

**Worker settings for Gate 2** (in `.env` or the environment; the launcher passes them to the Qwen worker, which falls back to its default when a value is missing or out of range and reports which ran): `LOCAI_QWEN_APC_CHECKPOINT_INTERVAL` (default 512, 16–4096), `LOCAI_QWEN_APC_CHECKPOINT_ENTRIES` (default 8, 2–64), `LOCAI_QWEN_PRIME_HISTORY` (default on; `0` stops priming the conversation so far).

**Gate 3 (continuity):** before the check-up steps. The speed check now starts a second conversation by itself: its last sentence ("What were we just talking about?", kind `second-conversation` in `scripts/probe/onit-script.json`) is typed after the speed check ends its conversation (as Stop does), so it opens a new one within four hours; when it has been answered the speed check ends that one too, so TAI's handover note is written in idle time. Ty does nothing extra.

- `onit-a-handover-note`: reads the note through the launcher (`GET /tai/memory/handover`), waiting up to five minutes for one written since the speed check began. Who wrote it (`byAppleModel`, `byTemplate`, `byOwnerEdit`), `noteAgeMinutes`, `totalChars` (every line), the app's own Qwen and Apple forms (`renderNote`, `renderCompactNote`, read through esbuild) as `qwenChars`/`appleChars` against `qwenBound` 1,400 and `appleBound` 480 (`qwenWithinBound`, `appleWithinBound`), `aboutLines`, `inProgressLines`, `latelyLines`, `pinnedLines`, `editedLines`; from the first turn records of the speed check's conversations: `firstTurns`, `firstTurnsWithNote` (`continuity.noteChars` above 0), `loadedNoteCharsMedian`, `firstTurnsAfterNoteWritten`, `writtenSinceSpeedCheck`.
- `onit-a-thread`: the second conversation's first turn record (the speed check's sentence; else any other conversation started since the speed check began). `continued`, `gapMinutes`, `carriedTurns`, `noteChars`, `priorFound` (an earlier conversation was found), `firstSoundMs`, `answerSoundMs`, `secondConversations`, `scriptedStartedNew`. Whether the screen showed "Continuing from …" is not recorded (`screenLineRecorded: false`). Only when no second conversation is on record does it ask Ty to press Stop and type the sentence into a new conversation (`byHand`).
- `onit-a-recall-topic` (report only): over the speed check (`script…`) and the last seven days (`week…`): `…Turns`, `…WithRecallQuery`, `…Topic` (searched with the conversation's topic line), `…SkippedPointing` (a pointing sentence with no topic recalled nothing), `…RecallWaits` and `…MemoryRecallMedianMs` (the `memory-recall` wait).
- The new check-up skill **"Picks up where you left off"** (`picks-up-where-left-off`) runs in `onit-a-checkup-layouts` for both models (Apple once, Qwen in both layouts): `picksUpWhereLeftOffApplePassed`, `picksUpWhereLeftOffOldPassed`, `…NewPassed`, `…Samples`. In the insights stages, `insights-checkup-quick` reports it as `picksUpWhereLeftOff<Model>Passed`/`Samples`.

| Probe | Pass | Fail | Not run |
|---|---|---|---|
| `onit-a-handover-note` | `NOTE_WRITTEN_AND_LOADED` | `NOTE_WRITTEN_NOT_LOADED` (it existed when a conversation started, and no first turn loaded it), `NOTE_OVER_BOUND`, `NOTE_FORMS_UNREADABLE` | `NO_NOTE_YET` (with the hint: the note is written in idle time after a conversation ends), `NOTE_WRITTEN_AFTER_CONVERSATIONS` (run the stage again), `NO_SPEED_CHECK_TURNS`, `LOCAI_NOT_RUNNING` |
| `onit-a-thread` | `THREAD_CONTINUED` | `THREAD_STARTED_FRESH_WITHIN_FOUR_HOURS` | `NO_SECOND_CONVERSATION`, `LOCAI_NOT_RUNNING` |
| `onit-a-recall-topic` | `MEASURED` | none | `NO_TURNS_IN_SEVEN_DAYS`, `NO_RECALL_QUERY_RECORDED` |

**Desk probes after v6.8.7.4:** the Desk Lab stores its once-a-second readings ten seconds at a time (one `sample-batch` row). `sourceRows` unpacks a batch into the per-second rows the desk probes read, and those probes wait 11.5 s before reading.

Stage `pickup-b` no longer holds `pickup-replica-lift` and `pickup-replica-gestures` (raise and frame no longer exist); `desk-pickup` and `desk-handling` take their place.

**Tests:** `npm run probe:test` (also run by `.github/workflows/probe-kit.yml`).
