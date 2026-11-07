# v6.8.6.4 gate reports (Gates 3–5 and Gate 6 build)

Moved out of `RESUME.md` at close (house rule 12). Text is as written at each gate.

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


