# v6.8.6.4 Foundations — resume pointer

**Status: NOT RELEASED · NOT FULLY QUALIFIED.** v6.8.6.4 development on the owner-accepted v6.8.6.3 baseline (with its known exceptions).

**Gates 1–8 done. At OWNER STOP C** (Ty runs `foundations-c` and smokes Reminders and Mail; merge decision). Candidate: the branch head, which differs from code commit `fa44b8d` only in `RESUME.md` and `BUILD_STATE.md`. See Gate 8 "Milestone result".

- **Plan:** [`docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md`](docs/build-contract/v6.8.6.4/LocAI_v6_8_6_4_FOUNDATIONS_BUILD_PLAN_2026-11-06.md). [`docs/HOUSE_RULES.md`](docs/HOUSE_RULES.md) wins over older build-contract documents.
- **Branch:** `claude/v6-8-6-4-build-plan-g9yzvo` (based on `main` `85c5dec`). Version still 6.8.6.3; the development manifest is 6.8.6.4 (`suites.DEVELOPMENT_RELEASE`). No merge, tag or release.
- **Gate 3 checked SHAs:** milestone grid on `08ce312dc63401a71a374eb57cb654bf49f0bf15`; macOS compile on `ab28e9eea46d507d41efa2cdc0a52964fdc0ef80`. The two differ only in `RESUME.md` and `BUILD_STATE.md`.

## Done

| Gate | What | Evidence |
|---|---|---|
| 1 | House rules; probe kit and exact-SHA receipts | First real Mac receipt [#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6700325933) (`4f89eb6`, VALID, 8 pass / 1 fail / 1 not run) **VERIFIED** by Cloude and in CI with the workflow token ([run 42332286221](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42332286221)) |
| 2 | Disposition table and tiers, approved at Owner Stop A (2026-11-07) | `docs/TEST_DISPOSITION.md`, `docs/TESTING.md` |
| 3 | Disposition carried out; quick lane; artifact guard; CI receipt verifier | Report below |
| 4 | Carry-forward fixes, #96 and the speaking bug | Gate 4 report below |
| 5 | Design building blocks, lint, signal bars, two pages converted | Gate 5 report below |
| 6 | Kyutai Pocket TTS, picker, Apple fallback, receipts, echo experiment, `foundations-b` probes | Owner Stop B record below |
| 7 | Reminders and Mail readers, read only (Mail: iCloud first; Gmail once it is in the Mail app) | Gate 7 report below |

## Gate 3 report

**Tests.**
- **Deleted 13** (approved): recorded in `suites.ts` as `RETIRED_TESTS`. Preflight accepts a missing baseline file only if it's listed there.
- **Rewrote 12.** Each change is commented in its file.
- **Held 2** (vision rehearsals, [#102](https://github.com/tylerboor-gif/LocAI-Studio/issues/102)). They run in the milestone lane and don't block.
- **Known failing 1:** `v6834-behavior-runtime`, until the Gate 4 code fix. It's reported as FAIL, never hidden.

**Tiers as data** (`suites.ts`): `ALWAYS_ON_TESTS` (25), `MILESTONE_ONLY_TESTS` (38), every other kept file change-impact. The release manifest no longer blocks on every historical file: held files are reported, retired files are gone.

**Quick lane** (`npm run test:quick`, workflow "LocAI quick lane"):
- **Always runs:** typecheck, build, preflight, the artifact guard, the probe and quick-lane fixtures, the 25 always-on tests, and the change-impact tests the selector picks.
- **Selection:** by direct import, by path read, and by folder walk; script tests are selected by import.
- **Runs more tests and can still pass:** E2 (no direct test, so the file's transitive set runs) and E3 (a protected module changed, so its protected tests run).
- **Fails as ESCALATED or UNCOVERED, never a pass:** E1 (broad change), E4 (over 240 s), deleted code, or a file no test reaches.
- **Fixtures:** 15 tests cover each rule.

**Before → after** (main `85c5dec` → Gate 3):

| | Before | After |
|---|---|---|
| Test files in the permanent suites | 395 | 382 (13 retired) |
| Runs on every build | the 3 auto-picked files of the old lightweight CI, or the whole grid | **25 always-on** + typically 0–15 change-impact files |
| Always-on test time (GitHub Linux runner, Gate H timings) | — | **8.5 s** (11.7 s wall when run here, 25/25 pass) |
| Full-grid test time (GitHub Linux runner) | 938 s for 395 files (Gate H, run 42295435120) | **886 s for 382 files** (run 42333963809) |
| Tracked tree | 7,882 files, **227.2 MB** | 7,642 files, **126.8 MB** (−100.3 MB, −44%) |
| Evidence images under `docs/` and `tests/` | 471 | **226** (all newer than the archive; grandfathered) |

**Evidence images.**
- **251 images removed (101.2 MB).** Each one is byte-identical (same git blob) to its copy in the archive release `archive-locai-v6.8.6-9b9152cf` (download-and-restore PASS on record), and no code references any of them. Each is listed in `docs/engineering/modernization/RETIREMENT.json` with path, blob, size and sha256, so `tests/bench-integrity/v6843-evidence-hygiene.ts` still proves every historical file is either present or restore-backed.
- **Guard in place.** `scripts/check-no-artifacts.mjs` (`npm run check:artifacts`, run in the quick-lane CI) fails on any *new* image, video, archive, log, HAR or trace under `docs/` or `tests/`.
- **Grandfathered.** 226 newer images and 2,729 logs (9.8 MB; 2,639 of them already in the archive) are listed in `scripts/artifact-guard-allowlist.json`, which only shrinks.
- **Git history is unchanged** (no rewrite), so a full clone is not smaller. Only the tree you check out is.

**Artifact retention:** 14 days in every workflow.

**CI receipt verifier.** `.github/workflows/probe-receipt-verify.yml` runs `probe:verify` with GitHub's built-in token:
- on a receipt comment on #101 (once the workflow is on `main`);
- on manual dispatch;
- on verifier pushes, re-checking `4f89eb6`. That push trigger passed: [run 42332286221](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42332286221).

**Done-when checks:**

| Check | Result |
|---|---|
| Quick lane on GitHub (`08ce312`, [run 42333960334](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42333960334)) | Typecheck, build, preflight, artifact guard and fixtures pass; the 25 always-on tests and every selected change-impact test **pass**. Verdict **ESCALATED (E1)**: this gate edits `suites.ts`, `package.json` and the runner, so it requires a milestone run, which follows. The job shows red by design, never a silent pass. Total about 3 minutes. |
| Milestone grid on GitHub, every kept test (`08ce312`, [run 42333963809](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42333963809)) | **382 executed, 379 PASS, 3 FAIL.** The 3 are exactly the 2 held tests (#102) and the 1 known failure (`v6834`, Gate 4). Zero skipped, reused or unknown. Verifier: **"Exact-source automated full grid verified (NOT RELEASE)"**. The job still showed failure because the grid step aborted on the runner's expected non-zero exit (default `bash -e`), now fixed with `set +e`. The verdict comes from the verifier. Wall 888 s. |
| macOS compile workflow (`ab28e9e`, [run 42333802778](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42333802778)) | **PASS.** Xcode 26.3 / macOS SDK 26.2 / Swift 6.2.4: LocAI Voice and LocAI Senses built and ad-hoc signed; `playback-sim` (6/6) and `apple-tools-sim` (10/10) correct. The first run had used Xcode 16.4 / SDK 15.5; the workflow now selects the installed Xcode 26 (ported from v6.8.6.3 `1d980da`). |
| Same full set in Cloude's Linux container (no Swift) | 382 executed, 369 pass. The 13 non-passes are the 2 held tests, the 1 known failure, and 10 Swift simulations that report NOT RUN without `swiftc` (counted as failures, by design). |

**Fixed along the way (CI that had never worked on this branch):**
- The milestone workflow's `setup-node` pin was truncated on `main`, so the workflow could not start. Fixed in `929ae70`.
- Its grid step aborted on the runner's exit instead of recording it. Fixed after this run.
- The native macOS workflow was on its first run: wrong Xcode, and `bash -e` hid which check failed. Fixed in `ab28e9e`.
- The quick-lane CI re-fetched without credentials. Fixed in `dcc7a57`.
- The status entry files lacked the not-released / not-fully-qualified wording that `check-current-authority.py` requires. Fixed in `08ce312`.

**Pre-existing, not changed:** `scripts/verify-evidence-retirement.py`, a one-off check from the modernization branch that no active workflow runs, already fails on this tree (`UNDECLARED_REMOVAL`), because v6.8.6.1–6.8.6.3 changed files relative to its pinned base. It was already failing before this build.

## Gate 4 report (carry-forward fixes)

The audit register wasn't in the repo, so each item was worked from the plan's one-line description plus the code.

**Speaking bug.** The orb kept "speaking" while a barge-in was only *detected* and the audio was still audible (`taiModel.ts`). `v6834-behavior-runtime` passes and is no longer in `KNOWN_FAILING`.

**#96:**
- **Weather never gets a pending calendar-deletion reply.** An automation's outcome is now a `status` notice. It's said only on a greeting or "any updates?". Only your own reminders lead an unrelated answer (`triggers.mjs`, `nextConversation.ts`).
- **Morning brief.** Carried events are named from the saved title. An unnamed one is left out instead of "You added  yesterday". One already listed under Today is marked "(TAI added it yesterday)", not repeated.
- **Calendar delete across sessions.**
  - Cause: EventKit can change an event's id after it syncs.
  - Fix: the ledger now also keeps the stable item id (and external id). Delete accepts a new id only when it resolves to an event with the same item id and the same saved start, then re-keys the ledger.
  - Strict ownership is kept: a look-alike event with another item id is refused (test).
  - Events created before this build whose id already changed are still refused (no stable id was recorded then).

**TAI05–TAI12:**
- TAI05: the phone gets the final text when it's written, not after the Mac finishes speaking.
- TAI06: the hybrid summary is made from what was delivered (only the heard part of an interrupted reply).
- TAI07: the history trim drops the oldest turns first and keeps Apple's summary.
- TAI08: a cached summary carries over when old turns scroll away.
- TAI09: Apple's session gets a bounded, labelled catch-up of turns it didn't answer.
- TAI10: memory recall no longer waits for indexing; not-yet-indexed memories are found by keyword.
- TAI11: the router's rules read is light and capped at 400 ms.
- TAI12: a chosen camera that disappeared is reported, never swapped.

**D03/D04, UI01/UI02, P05:**
- D03: routing decisions (raw text) follow retention and "clear all".
- D04: every decision batch is drained.
- UI01: link `href`s are quote-escaped; only http(s) and mailto become links.
- UI02: with Zero-egress on, remote images and videos in messages aren't loaded.
- P05: the backup filter now catches the real names `grok_mgmt_key`, `grok_studio_kimi_key`, `xai_api_key` and key-shaped values.

**DEP02.** Vite 8.2.4 is on its own commit (`94bcdd4`, `package.json` and lockfile only).
- **Denied-file canaries found a real leak first.** The dev server served `.grok/app-env.json`, which holds provider keys, directly and through `?raw`/`%2e`/`/@fs/`.
- **Fixed in its own commit** (`3ec777e`): `server.fs.deny` now also covers `.grok/` and `.locai/`. `scripts/vite-denied-files.test.mjs` runs in the quick lane.

**Tests:** `v6864-gate4-corrections.ts`, `v6864-gate4-carry-forward.ts` and an extended `v6862-gate-s-r1.ts`.

## Gate 5 report (design)

- **Blocks:** `src/components/ui/`, styled by `src/styles/78-ui-blocks.css` in both themes (Surface, Toggle, Select, Disclosure, SettingRow, Field, Button set, Readout, PageColumns). Rules are in `docs/DESIGN_RULES.md`.
- **Lint:** `npm run check:design` runs before every `npm run build` and in CI. It fails on a new raw checkbox, native select or ad-hoc card style. Code from before is grandfathered per file in a shrink-only allowlist (88 checkboxes, 211 selects, 22 inline cards, 92 card classes).
- **Signal bars.** Four bars at 12 o'clock, just outside the ring so the mic dot stays visible.
  - They light in sequence while a request arrives or TAI thinks, hold steady while he answers, then fade.
  - Reduced motion shows a static mark; the accessible name is "Answering your phone".
  - Driven only by real remote events.
- **Native capabilities.**
  - Remote access: a Toggle for "Let your phone look at this Mac", a sized login field, a Disclosure for Tailscale Serve, styled phone rows, copy for Ty.
  - Senses: glass cards and the button set.
- **TAI Voice.** One two-column layout from top to bottom. "How TAI speaks" is its own block in the side column, sized to its content. Engines, studio and the workspace frame have no native selects.
- **Mini orb.** On workspace pages, controls are hard obstacles for the dock (it moved off Remote access and the speed slider in the rendered check). Pages also reserve space at the bottom.
- **Screenshots:** before and after, light and dark, rendered with Playwright against a fixture launcher. They go in the PR description, not git.
- **Tests:** `v6864-design-blocks.tsx` (new). Three mounted tests were updated for Select and Toggle, each commented.

**CI for Gates 4 and 5:**
- macOS build passes with the Swift changes (run 42379706573).
- `screen-geometry-sim` fails to compile on macOS: its scenario file's `CGRect(x:…)` calls resolve to a no-argument type there. It's unchanged since `main` and passes on Linux. It's pre-existing and not in the default macOS checks; noted as a follow-up.
- The quick lane escalates by design (`suites.ts`, `package.json`). A milestone run is needed before merge.

## Gate 6 (Kyutai Pocket TTS): what is built

- **Service** `scripts/locai-pocket-service.mjs`:
  - reads the owner's handshake `~/locai-pocket/pocket-voices.json` (override: `LOCAI_POCKET_MANIFEST`);
  - never downloads or deletes anything; the worker runs with `HF_HUB_OFFLINE=1`;
  - routes `/tai/pocket/{status,voices,readiness,warm,settings,measure}`, with the same loopback guard as `/tai/tts/`;
  - gives every job a receipt with engine, voice, first audio, cancel and fallback reason;
  - keeps model and voice warm until the idle unload;
  - has a fixture twin, `LOCAI_POCKET_FIXTURE=1`.
- **Worker** `scripts/locai-pocket-worker.py`, on the Pocket venv: loopback with a token, one generation at a time, cancel at the next chunk, the worker stays loaded.
- **Speech path** (`locai-tai-services.mjs`):
  - `pocket:<voice>` ids route to Pocket.
  - **Immediate Apple fallback**: not warm or failed before first audio → Apple speaks the whole reply at once, with no "wait for TAI's voice" step.
  - Never a switch mid-reply.
  - `spokenBy` is set only when Pocket audio actually played.
  - `playAudio` carries `engine`. LocAI Voice (Swift and fixture twin) now reports `pocket-tts`/`Kyutai Pocket TTS` on `ttsStarted`.
- **Browser:**
  - `ttsPrefs` gains `isPocketVoice`, `isGeneratedVoice`, `engineOfVoice` and `pocketPreload` (start or first session).
  - Pocket voices lead the voice menu; Qwen and Apple stay.
  - `voiceReadiness` reads the worker's real state.
  - TAI Voice gets a new **`TaiPocketVoices`** block: installed voices, missing ones said plainly, licence and "personal use only" for Jean, "licence not yet verified", Use for TAI, a preload choice, and a credit line.
- **Echo experiment:**
  - `VoiceModule.swift` can play generated speech through the listening engine (`start {playbackRoute:'listening'}`). It's used only while voice processing is really on, and reports the route on every `ttsStarted`. Default stays `separate`.
  - The launcher keeps the last voice-processing report (requested vs enabled) and route in `retained-stats`.
- **Probes**, new stage **`foundations-b`**:
  - `pocket-voice`: claim `v6864.pocket_first_audio`, reported but not gated.
  - `pocket-runtime-bench`: Python vs binary; the binary probe is NOT RUN when it isn't installed.
  - `echo-route`: real now. It asks first, has TAI say 8 fixed sentences, and compares self-triggers and echo rejections per route.
  - `design-lint`.
- **Tests:**
  - `tests/live-session/v6864-pocket-voice.ts` (5 cases, all pass);
  - `scripts/probe/probe.test.mjs` (23 pass);
  - `v6863-tts-scheduling` and `v6863-voice` still pass;
  - `v6861-tts-playback` passes except its Swift simulation (NOT RUN here, no `swiftc`).
- **A4.1 (strict Qwen) stays FAILED**, untouched. Qwen stays selectable as the rollback.

## Owner Stop B record (2026-11-07)

**Mac evidence on `1d6c528`:**
- Native macOS preflight **PASS** (Swift build, playback sim, Apple tools, barge-in sim): [run 42384257526](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42384257526). This compiled the Gate 6 `VoiceModule.swift` changes.
- Pocket TTS 4.0.1 runs on the real Mac; Paul selected; TAI spoke on the first attempt (Ty).
- `foundations-b` receipt, **VALID**, recorded exactly as posted: [#101 comment 6709719398](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6709719398). **7 PASS, 2 FAIL, 1 NOT RUN.**

| Probe | Result | Code | Numbers |
|---|---|---|---|
| `kit-self-check` | PASS | `OK` | |
| `locai-launcher` | PASS | `OK` | 72.6 ms |
| `native-apps-build` | PASS | `OK` | |
| `native-check` | PASS | `OK` | |
| `playback-sim` | PASS | `OK` | |
| `pocket-voice` (claim `v6864.pocket_first_audio`) | PASS | `OK` | cold load 1021 ms, **warm first audio 54 ms**, RTF 0.168, RSS 943 MB, cancel→stop 0 ms, streaming, 9/9 voices installed |
| `pocket-runtime-bench` | NOT RUN | `BINARY_NOT_INSTALLED` (expected) | Python: cold 794 ms, first audio 55 ms, RTF 0.185, RSS 1329 MB, cancel 0 ms; recommend binary: no |
| `echo-route` | **FAIL** | `LISTENING_ROUTE_NOT_USED` | VP requested and **enabled**; every self-trigger and echo count 0 on both routes; `listeningRouteUsed: false`; Pocket voice |
| `design-lint` | PASS | `OK` | |
| `notification-banner` (#88) | **FAIL** | `OWNER_NO_BANNER` | `settingsReadable: false` |

So the Gate 6 VERIFY items are settled on the Mac: the pocket-tts 4.0.1 streaming API works as the worker assumes (`streaming: true`), and the manifest the setup script writes is read correctly (9 of 9 voices). Voice licences are still recorded as **unverified** (`voiceLicensesVerified: false`); nobody has checked Kyutai's `tts-voices` repo yet.

**Owner decisions and what was done (`9f930f0`):**
1. **Default voice: Paul.** `pocket:paul` is TAI's default. It's applied once per local mode when no voice was chosen and Paul is installed (choosing "System default" later is respected). The Pocket roster marks Paul "TAI's default".
2. **Design pages** (Native capabilities, TAI Voice): Ty's answer was a blank template (`[approved / these changes: ___]`). **Treated as not yet answered**: no design changes made. See Questions for Ty.
3. **Echo route: not shipped.** The result is inconclusive. Why the route wasn't used:
   - The receipt can't say. `listeningRouteUsed` came from one "last route played" value, which only changes when a *generated* (Pocket) sentence starts. All counts were 0 and the receipt had no per-route count of generated sentences, so two causes look identical: (a) Pocket wasn't warm, Apple spoke every sentence, and no generated sentence played on the listening run; (b) LocAI Voice refused the listening engine (no voice-processing engine running when the sentence started).
   - **Fix (small, done):** the probe now warms Pocket and confirms it's ready before each route, gives first audio 5 s, and counts per run: generated sentences per route, Apple stand-ins by reason, and LocAI Voice's own refusal reason (new `routeRefused` on `ttsStarted`: `voice-processing-off` or `listening-engine-stopped`). New codes: `NO_GENERATED_SPEECH`, `LISTENING_REFUSED_VP_OFF`, `LISTENING_REFUSED_ENGINE_STOPPED`. None of them is a pass.
   - Back in the next probe stage (`foundations-c`). If it still can't be exercised cleanly, it's recorded as deferred with the code it reports.
4. **#88: still open, known exception.** No small, provable banner fix exists from Linux (the probe can't read the notification settings on macOS 26.5.2). Not touched.
5. **Qwen3-TTS retired** without breaking TAI or LocAI's screens:
   - Qwen voices stay **listed but unavailable** (last in the menu, "Unavailable" chip, can't be picked). A saved Qwen choice reads as Paul.
   - The launcher never synthesizes a Qwen voice. Any Qwen request is spoken by Apple at once for the whole reply (reason `qwen-retired`), and Qwen prefetches are skipped.
   - TAI Voice shows a retirement note where the Qwen studio was. The Qwen modules leave in a later build. LocAI never deletes Ty's model files: removing them is the setup script's `cleanup` step, which Ty runs.
   - A4.1 (strict Qwen) stays recorded as **FAILED**, unchanged.
   - Tests of the kept Qwen path opt in with `LOCAI_QWEN_ROLLBACK=1` / `setQwenRollbackForTests(true)`, commented in each file. New test: `v6864-qwen-retired.ts`.
- Also fixed: the `TaiPocketVoices` block crashed on a launcher answer without a voice list (found by `tai-tuning-workspace`).

**Quick lane (Linux, working tree vs `1d6c528`):** typecheck, build and preflight pass. All selected tests pass except the Swift simulations, which report NOT RUN here (no `swiftc`): `tai-senses`, `v686-mic`, `v6861-tts-playback` (`swift_playback` only), `tai-ambient`, `v6861-scribe-capture`, `v686-shortcuts`. Verdict ESCALATED (E1, `suites.ts`; E4 over budget), so a milestone run is due before merge (Gate 8).

**Still open from Gate 6:** per-reply first-audio and cancel facts show on the launcher's receipts (`/tai/pocket/status`), not yet in TAI Diagnostics. No screenshot of the `TaiPocketVoices` block yet (not committed to git anyway). The second archive is a handoff for a lighter model (`docs/engineering/modernization/HANDOFF_SECOND_ARCHIVE.md`). Laya source removal is a later build.

## Gate 7 report (Reminders and Mail, read only) — `a58079b`

**What TAI can answer** (the host answers from one governed read, no model):
- Reminders: "what's on my list?", "what's overdue?", "anything due today?". All lists unless Ty leaves some out.
- Mail: "any new email?" (unread count and newest), "what's in my inbox?" (recent), "emails from Sam" / "email about the hotel" (search by sender or subject), "summarize the email from Sam" (one message).
- Requests to add, complete, send, reply, move, mark or delete are not reads: they aren't recognised and go to the brain as before. No write operation exists in either module.

**How:**
- **LocAI Senses** gets `RemindersModule.swift` (EventKit: `requestAccess`, `lists`, `read`) and `MailModule.swift` (the Mail app through Apple automation: `accounts`, `list`, `message`). Both read only. Mail is never opened by LocAI: a closed Mail app is reported ("Open the Mail app and ask again"). `Info.plist` gains the Reminders and Apple Events usage strings, so macOS asks Ty the first time.
- **Launcher consent ledger** (enforcement lives here, not in the UI): standing reads `reminders-read` (lists left out are added to every read, whatever the caller asks) and `mail-read` (account *kinds* `icloud`/`gmail` only; asking for a kind that isn't switched on is refused; other accounts are never read).
- **Gmail without a new build:** Mail accounts are read from the Mail app each time (as kinds, not addresses). The Gmail row is always shown. It can't be switched on until Mail has a Gmail account; once Ty adds Gmail to Mail and presses Refresh, the switch works.
- **Mail bodies are untrusted data.** In this build **no model ever sees a message body**: the "summary" is an extract (sender, subject, date and the opening sentences, quoted replies dropped), read out as the message's own words with "I don't act on anything it asks." So nothing in an email can instruct TAI, and nothing from Mail reaches a cloud provider through this path. A model-written summary is left for a later build (safer reading of the plan; see Questions for Ty).
- **Activity:** each read goes through the dispatcher, which records a count (evidence `{count}`), never titles, senders or subjects. The ledger log keeps codes and counts only (tested).
- **Capabilities:** `sense.reminders.read` (also an Apple-model tool), `sense.mail.read` and `sense.mail.message` (never model tools).
- **"What TAI can do":** a Reminders and Mail panel built from the shared blocks: Reminders on/off and a per-list include switch; Mail per account (iCloud, Gmail); a note when other accounts exist ("never read in this build"); "Ask macOS for Reminders access".

**Probes** (stage **`foundations-c`**): `reminders-reader` and `mail-reader` report the macOS permission, whether the reader is switched on, one read's latency and counts (open/overdue/due today; unread/listed; accounts by kind). A reader that's off is NOT RUN `READER_OFF`; Mail closed is NOT RUN `MAIL_NOT_OPEN`; Automation refused is NOT RUN `AUTOMATION_NOT_ALLOWED`. Never a pass.

**Tests:** `tests/live-session/v6864-readers.ts` (4 cases: intents; reminders off → on → lists left out; Mail iCloud only → Gmail refused until switched on and present in Mail → other accounts never; body as data, no model, Mail closed). `probe.test.mjs` 24/24. `v6863-reads` updated for the two new standing reads (commented). Quick lane on the working tree: everything passes except the Swift simulations, which are NOT RUN on Linux (no `swiftc`).

**VERIFY on the Mac** (written into `MailModule.swift`): iCloud's `account type` string, Gmail's server name, and that INBOX message 1 is the newest (results are re-sorted by date anyway). The `mail-reader` probe and Ty's smoke at Owner Stop C settle these.

## Gate 8 report (close)

- **macOS compile of the new Swift modules:** the first two runs **failed** and were fixed: `a58079b` (an untyped empty literal and a heterogeneous dictionary in `map`, [run 42398722303](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42398722303)) and `2aef6a4` (the reader modules lacked `BrokerModule.shutdown()`, [run 42398873558](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42398873558)). **PASS on `c31b4dd`** ([run 42398974741](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42398974741)): LocAI Voice and LocAI Senses built and signed ad-hoc; `playback-sim` and `apple-tools-sim` PASS. A failed native compile now prints its first error lines in the CI log (`build.mjs`).
- **Milestone lane, one run on `18966c0`** ([run 42399104167](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42399104167)): **EXECUTED 388 (PASS 384) · REUSED 0 · SKIPPED 0 · FAILED 4 · UNKNOWN 0 · NOT RUN 0 · wall 1010 s. Verdict: UNQUALIFIED.**
  - Held (#102, non-blocking as listed): `tests/mounted-ui/tai-vision-evidence.tsx`, `tests/mounted-ui/tai-vision-turn-evidence.tsx`.
  - **Blocking:** `tests/mounted-ui/v6863-corrective-startup.tsx` (`corrective.saved_voice_discovered_before_dropdown_opens`) and `tests/live-session/v6863-voice.ts` (`saved_voice_use_warms_and_persists`, `adapter_policy_speed_lookahead_and_timing`). Both test the kept Qwen path with a saved Qwen voice; the Owner Stop B retirement changed that premise (a saved Qwen voice now reads as Paul). The quick lane had deferred them (over its time budget), so the grid caught them.
  - **Fixed in `fa44b8d`** (test-only): both opt into the kept rollback path, as the other Qwen tests do (commented). Both pass locally; no product code changed.
  - **Not re-run:** you asked for one milestone run. The full grid has **not** been re-run on `fa44b8d`, so this candidate is not milestone-qualified. Re-run before merge if you want that (command below).
- **Exceptions, plainly:**
  - #88 notification banner: **FAIL** (`OWNER_NO_BANNER`), known exception, open.
  - Echo experiment: **not shipped**; `foundations-b` said `LISTENING_ROUTE_NOT_USED` (inconclusive). The probe now names its cause and reruns in `foundations-c`. If it still can't be exercised cleanly there, it is **deferred** with the code it reports.
  - Strict Qwen A4.1: **FAILED**, history unchanged. Qwen3-TTS retired (voices unavailable); its modules leave in a later build.
  - Voice licences: **unverified** (`voiceLicensesVerified: false`).
  - Pocket binary benchmark: NOT RUN (`BINARY_NOT_INSTALLED`); Python package stays the runtime.
  - Held tests #102; `screen-geometry-sim` doesn't compile on macOS (pre-existing).
  - Design pages: Owner Stop B answer was a blank template; no design changes (Questions for Ty).
  - Mail "summary" is an extract read as data, not a model summary (Questions for Ty).
  - Reader VERIFY items on the Mac: iCloud `account type` string, Gmail server name, INBOX order.

### OWNER STOP C — what Ty runs

Optional, before merge: re-run the milestone lane on the code commit (about 17 minutes in GitHub Actions; Actions › "LocAI milestone full grid" › Run workflow, sha `fa44b8dad8231e5a528851887901fa691892f576`, authorization `AUTHORIZE_FULL_GRID`).

Check out the candidate (the branch head):

```bash
git fetch origin && git checkout origin/claude/v6-8-6-4-build-plan-g9yzvo
```

```bash
git rev-parse HEAD
```

Restart LocAI (so the rebuilt LocAI Senses with Reminders and Mail is used), then in **TAI › What TAI can do › Reminders and Mail**: switch on Reminders (press "Ask macOS for Reminders access" if shown), switch on Mail: iCloud (macOS asks once to let LocAI Senses control Mail; keep the Mail app open).

Run the stage (posts counts and codes only, after showing you the post):

```bash
npm run probe -- --stage foundations-c --sha <the SHA printed above>
```

Then smoke in real use: ask TAI "what's on my list?", "what's overdue?", "anything due today?", "any new email?", "emails from <someone>", "summarize the email from <someone>". Check TAI Activity shows each read as a count only. Gmail: once you add it in Mail › Settings › Accounts, press Refresh in the panel and switch it on (no new build). Then the merge decision.

## Open items carried forward

- **#88 notification banner: FAIL** (`OWNER_NO_BANNER` on `4f89eb6` and on `1d6c528`). Known exception; stays open; not a pass.
- **Probe follow-up:** the #88 probe could not read macOS notification settings on 26.5.2 (`settingsReadable: false`), so that half of the probe gives no data. Find a readable source, or report it as a known gap; never a pass.
- **Echo experiment:** FAIL `LISTENING_ROUTE_NOT_USED` on `1d6c528` (inconclusive, not shipped). The probe was fixed to name its cause; it reruns in `foundations-c`.
- **Held tests:** #102.
- **Pre-existing:** `screen-geometry-sim` doesn't compile on macOS (Linux passes).
- **Possible follow-up:** retire the 2,639 archived `.log` files (9.65 MB) the same restore-backed way, and archive the 226 newer images so they can leave the tree too. Neither is in this build's scope.

## Next

**OWNER STOP C** (above). After it: the merge decision; then a later build removes the Qwen modules and the Laya source.

## Owner answers (2026-11-07, after Gate 3)

1. **Laya source:** leave it for a later build to remove.
2. **Second archive:** delegated to a lighter model. Instructions: [`docs/engineering/modernization/HANDOFF_SECOND_ARCHIVE.md`](docs/engineering/modernization/HANDOFF_SECOND_ARCHIVE.md). Not part of this build's gates.
3. **Continue through to Owner Stop B.**

## Questions for Ty

1. **Audit register not in the repo.** The plan says to read "the audit register" for detail on TAI05–TAI12, D03/D04, UI01/UI02, P05 and DEP02. It isn't in the repo or in issues #96/#97. Gate 4 works from the plan's one-line descriptions plus the code. If the register has acceptance criteria that differ, please attach it.
2. **Design pages (Owner Stop B item 2).** The answer came through as the blank template "[approved / these changes: ___]". Nothing was changed. Please say "approved" or list the changes for Native capabilities and TAI Voice.
3. **Voice licences.** Still `voiceLicensesVerified: false`. Someone with web access should check Kyutai's `tts-voices` repo and set the flag in the manifest.
4. **Mail summary.** In this build "summarize the email from Sam" quotes the message's opening as data instead of a model summary, so no model ever reads a mail body. Is that enough, or do you want a local-only (Qwen/Apple, never cloud) model summary in a later build?
