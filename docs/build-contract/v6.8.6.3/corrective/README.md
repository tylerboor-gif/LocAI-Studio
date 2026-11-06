# UI acceptance reissue — owner rejected 1d980da

The owner marked the prior UI **FAIL / BLOCKED**. Read [UI_ACCEPTANCE_REISSUE.md](UI_ACCEPTANCE_REISSUE.md) for the verified scrolling and CSSOM warp causes, real board controls, current browser verification and UI-first resmoke. Earlier source/test receipts below are preserved; their standalone horizontal checks did not establish Test Lab scrolling. Authority/lifecycle and unchanged native evidence remain intact. **The owner closed engineering with documented exceptions; final independent qualification remains pending. NOT RELEASED.**

# Stage 3 corrective candidate — v6.8.6.3

**Engineering closed / not fully qualified / not released. Gate H closure is recorded in [the final handoff](../HANDOFF.md).** Branch `fix/v6.8.6.3-stage3-corrective-sol`, pinned baseline `6560822421b9def1573e3af207765870d0b007ca` (verified against GitHub branch head). Separate worktree; original branch/evidence preserved. Version unchanged.

## Authority inspected

STAGE3_HANDOFF, PROGRESS, CLAIM_MATRIX, STAGE1_SMOKE_HANDOFF, the current REACH build plan and its decision register D-25–D-36; GitHub #86–#94 including all comments; related #18, #60, #65, #68, #76, #79 and implementation comments. `LOCAI_DESIGN_SYSTEM.md` and `LOCAI_UI_UX_SKILL.md` are not supplied in the pinned tree or uploaded attachments; use existing product tokens/components. The attached directive supersedes earlier stop instructions only within corrective Gates A–D.

## Owner observations preserved (Nov 5)

| Work | Accepted evidence |
|---|---|
| F0 remote/calendar authority | 7/7 PASS, duplicate prevention included |
| Ask TAI | Authenticated ping and conversation PASS |
| iPhone / Watch | Action Buttons PASS; Siri intentionally not a primary interface |
| F calendar | Create/approve PASS |
| G.1 | Trigger execution PASS; visible Mac notification failed |
| G.2 | Quiet hours PASS |
| G.3 | Full shutdown >15 min beyond due: Missed PASS |
| G.4 | Decline PASS; owner independently verified no event removed |
| G.6 | Delivered to iPhone; host-rule retrieval works; content and Mac notification defects |
| U.3 | Manual Stop/End core PASS; presentation rejected |
| Section 9 | Theme/responsive smoke owner PASS, subject to corrective changes |
| Calendar reads | Functional correctness owner PASS |

These remain historical owner PASS records. Changed dependencies get targeted resmokes, never retroactive erasure. F.6 everyday Shortcut revocation remains **DEFERRED**. Tests use isolated temporary stores/devices only. A4.1 strict remains **FAILED**; Apple fallback does not prove Qwen speed.

## Checkpoint A — authority and lifecycle integrity

Source commit: this checkpoint (resolve via `git log --grep='checkpoint A'`). Stable committed/pushed checkpoint; safely resumable. No owner Mac, accounts, devices or everyday credentials accessed.

| Finding | Source and correction | Evidence |
|---|---|---|
| TAI02 stale approval dispatch | `TaiTriggerApprovals.decide` dispatched BEFORE `pending/resolve`. Canonical server claim now precedes dispatcher confirmation; exact stored args used; single-use authorize after queue/duplicate waits. Claim expires at min(original expiry, 2 min). Resolved/expired/cancelled claims cannot dispatch. Restart never retries. | Corrective authority fixture: concurrent taps, stale/expired claim, expiry after waiting, failed action, lost execution/restart |
| #94 durable mismatch | Baseline `pending/resolve` updated only pending. Linked transition now updates run + latest summary; initial execution outcome preserved and append-only approval transitions retained. Activity uses the same approval workflow and dispatcher pipeline; reviewed dispatch retains trigger origin and exact args. | Baseline repro: pending=declined, run=waiting-approval, last=waiting-approval. Corrective decline/reload regression passes |
| TAI03 Pause | Baseline `enable(false)` leaves queued runs; `next` picks them up. Pause now cancels undispatched queued work and invalidates pending/claimed approvals; already-picked runs revalidate before dispatch/delivery. Explicit owner Run now on paused automation remains supported. | Baseline repro picked a paused queued run as running. Corrective queued/claimed/in-progress validation passes |
| TAI04 revoked work | Baseline revoke only settled undecided approvals, leaving inbox turns. Revocation now cancels queued turns and device-origin external runs; relay and dispatcher validate current device/turn before action; remote approvals claimed once at execution boundary. Body-await revocation is also rechecked. | Remote queue and external-run regression; existing Remote/Ask tests pass |
| TAI01 action truth | Baseline accepted executing, failed or unknown as sufficient success evidence, even for unrelated capabilities. Guard now requires matching effect and verified action; calendar wording cannot borrow a memory action's evidence. Otherwise states are corrected explicitly. | Failed/unknown/executing/refused and unrelated verified action regressions pass |

Validation: Node v24.19.0 / Linux, exact lockfile installed with `npm ci --ignore-scripts`; `npm run typecheck` exit 0. New corrective authority **7/7 PASS**; existing triggers **10/10 PASS**; existing hardening, F0 actions, Ask TAI, Remote TAI PASS (raw logs in evidence/). Initial restricted-sandbox HTTP tests were blocked by `listen EPERM`; rerun with authorized loopback networking passed. Not a product failure or hardware PASS.

Test rewrite R-23: original `v6863-triggers` approval assertion used the insecure dispatch-then-resolve sequence. It now exercises `decideTriggerPending`; all policy/side-effect assertions preserved. No prior tests/claims removed.

Remaining risks at checkpoint A: a process lost after dispatch is **outcome unknown**, never automatically retried; owner inspects Activity/world before creating another action. Mac native permission enforcement and real owner approval smoke remain hardware obligations. The action-claim guard recognizes explicit action wording; it is evidence reporting, never execution authority. Owner scheduling policy was pending at A; checkpoint B below records the owner's strict-skip decision and supersedes the former 10-minute scheduled catch-up behavior.

Next: checkpoint B (workspaces/Mini-TAI), C (delivery/voice), D (bounded qualification/artifacts), then STOP. No merge/tag/publication/version bump/full grid.

## Checkpoint B — workspace and Mini-TAI corrections

Checkpoint A: `06ca09a0d9c11935d4119c94faf6a6caad80eba4`, pushed to the corrective branch. Checkpoint B source: resolve the commit named `checkpoint B`; source and evidence are committed together and safely resumable.

- Companion immersive renderer and independent overlay/dock placement preserved. Mini's expanded composer uses icon-only Stop / distinct power End; collapsed contextual control is nested with Restore / Move / Close, mutually exclusive by reply state. #86 corrected in source; owner visual resmoke pending.
- #93 cancellation hypothesis **reproduced deterministically**: a placement observer calls `place()` during the 560 ms animation; baseline cancelled before detecting unchanged destination. No-op now preserves animation; genuine geometry changes deliberately retarget from the animated rect. Also mark the initial unchanged placement as placed. Existing move curve and obstacle planner preserved. This reproduces a code defect, not proof of which frames in the owner's Mac recording took that path.
- Upper-right ring indicator now uses a legible phone outline, with actual orb geometry fallback for Mini and existing waiting/responding/reduced-motion behavior. No global status strip added.
- Voice Live Readings is first and about two-thirds of the desktop work area, with all existing instrumentation; engines/calibration alongside, Voice Studio below with usable space. Widgets preserved.
- Capabilities discovery and Automations are separate views. Automation list/detail, prominent notification/permission health, asynchronous polling, contextual existing approval workflow, run history, and When → Do → Deliver → Review editor. Saving an edited capability now preserves its saved argument set (baseline silently replaced it with `{}`). Weather egress is explicitly chosen, never silently enabled by the editor.
- Activity retains conversations/actions/approvals/retention/export and adds a dedicated action inspector. Export menu now portals into its active dialog, above content, with menu Escape consumed before preview Escape (#91). Native tools grouped as Calendar, Vision & capture, Files & language, Model & integration tests. Diagnostics panels respect data density and fill available width.
- **Customize disposition:** explicit keyboard-operable Save / Cancel / Reset presentation presets (canvas width, panel spacing), persisted per subspace. Normal view locked. Presets change CSS only; mounted widget identity is tested. No widget hiding, freeform drag/drop or resize engine in this corrective. That conditional board implementation is **DEFERRED**, not claimed delivered. Companion keeps its established graphics customization.

**Owner decision D-CORR-01 (#92, this chat):** “Skip runs missed while LocAI was closed.” This supersedes the old 10-minute scheduled catch-up implementation. Source now uses a live runner lease/epoch and launcher start boundary; missed schedules do not execute on reopening either the window or the launcher. Queued scheduled work cannot be picked up by a replacement window. The 10-minute constant remains only a dispatch deadline for manual/external queued work. A live scheduler's ordinary tick delay is not an outage catch-up. A stale/throttled window lease fails closed as Missed; it cannot extend scheduled authority. Historical beyond-15-minute owner PASS preserved. Additional +5-minute/window-only outage resmoke required.

Validation: `v6863-corrective-workspaces` **3/3**, existing tuning workspace, stage/transcript, dock planner, composer safety, Test Lab navigation, U corrections all PASS. Strict scheduling **3/3** and existing triggers **10/10** PASS. Initial new tests exposed fixture-only missing DOM geometry/events; fixtures corrected; no production assertions removed. Test rewrite R-24: old tuning Stop selector now accepts the one contextual Stop/End accessible name; schedule fixtures now explicitly maintain the live-window lease when simulating online time. Outage tests intentionally do not.

Browser evidence: actual production components over synthetic launcher facts (not hardware), Chromium, light/dark, 1440/800/390, reduced motion. Four workspaces: Voice, Automations, Activity, Native. **24 after checks: no horizontal page overflow or page errors**. Baseline screenshots at 1440 in both themes; [visuals/browser-checks.json](visuals/browser-checks.json), before/after PNGs. Browser fixture lives under `scripts/qualification/fixtures/`; diagnostics screenshot is not represented as a live hardware check. Final Mac visual acceptance, animated ring continuity and touch/keyboard ergonomics remain owner checks.

Typecheck is required again at the final corrective checkpoint. No full grid, release suite, provider inference, hardware or owner credentials used. Remaining C work: actual notification receipts/OS visibility, reminder consumption, brief content, interruption diagnostics/correct-reply cancellation, voice startup, deterministic cold qualification. A4.1 strict remains FAILED.

## Checkpoint C — delivery and voice lifecycle

Checkpoint B: `6450a6950599706bb5c4f9d2ade1230ea1dcb3c3`, pushed. Checkpoint C source: commit named `checkpoint C` (committed evidence; safely resumable).

| Work | Verified source cause / correction | Limit |
|---|---|---|
| #88 notifications | `browserNotify` called constructor success `shown`. New receipt is `requested`, with request time, browser permission and `macVisible: unconfirmed`; historical shown receipts preserved and explained. Prominent permission/system Focus guidance in Automations. | Actual missing Mac banner root cause UNKNOWN, OS-visible delivery still owner-only; iPhone path preserved |
| #89 reminder | `nextConversation` appended a trailing generic “morning brief” pointer after the model answer. Now actual reminder text leads, before inference. Transport observes the completed spoken range or text display; mere generation/presentation does not consume a spoken notice. Interrupted unheard notice remains pending. | Heard means the native reported range, not independently measured acoustics |
| Stale brief contamination | Wrapper previously advertised every pending brief on unrelated questions and kept a five-minute cache; durable notices had no freshness bound. Brief offered on greeting or explicit request only; consumed IDs filtered, daily expiry, unrelated model history strips only known prepared-notice content. Durable presented/consumed basis retained. Prepared full brief remains a host rule (no second inference). | Freshness uses the Mac's local day; remote and next-conversation channels stay separate |
| Brief duplication / evening greeting | Builder concatenated composed summary **and the same facts**. Now one cohesive body; model wording must retain each canonical fact line exactly once, preserve times and avoid protected-action claims, or deterministic sections are used. Calendar deduplicated; follow-ups require a real verifier, a current unresolved target and a recent result, maximum three; newer verified result suppresses older unverified target. Evening creation and explicit retrieval use neutral wording. | Conservative fallback is truthful; Apple authorship never claimed when template used |
| #87 barge-in | Found a separate verified boundary defect: native `bargeIn`/yield events did not check reply identity; delayed events could target a newer answer. Events and explicit interrupts now check their reply. Native engine emits content-free, timestamped, reply-scoped qualification/yield decisions; Voice exposes the latest reply's decisions. | **Owner acoustic failure not reproduced / not declared fixed.** Existing conversational policy deliberately yields/resumes for speech not addressed to TAI; no threshold, echo or owner-policy rewrite. Energy/ASR timing and Apple speaker echo remain hypotheses for Mac resmoke |
| A.2 startup | Saved ID existed but roster was loaded only by opening picker. Real host now discovers local voices on selected-mode startup; closed picker reports saved selection while checking. Preference/availability/session voice/actually-heard receipts remain distinct. | Native roster fixture PASS; actual TAI1 heard remains owner check |
| R.3 cold readiness | Restart instructions raced unconditional prewarming. Explicit smoke preparation holds prewarm, waits for idle, unloads only an idle voice worker, confirms cold state, then tests first live synthesis and next-turn release. Normal preferences restored in finally. Fast cold speech is recorded as cold-start PASS / held recovery NOT EXERCISED, overall Needs owner look. | No forced slow synthesis; no fabricated held-recovery PASS; no download or TTS performance tuning |
| Resting visual | Projection treated any playback pointer as Speaking even after its turn was terminal; cancellation didn't always clear the pointer and stale cancellation could reset a newer state. Projection now checks actual playing delivery; reducer clears only the matching pointer and preserves newer responses. | Code-path regression PASS; exact owner's two-reply cause remains unconfirmed |

Additional integrity follow-up: unsupported streamed action-claim sentences are replaced with canonical dispatcher evidence **before display/speech**, rather than allowing an initial claim and appending a correction. Even a verified unrelated action cannot validate invented arguments. Native look/trigger egress are rechecked against current server settings; revocation also invalidates pending external-trigger work and unclaimed cross-device approvals.

Validation: new delivery/voice **7/7**, startup **1/1**, authority now **8/8**; existing triggers, F0, hardening, Remote, Ask, session contract, speech-turn integrity, voice, TTS scheduling, R3 and U focused tests PASS. Existing smoke dry run latest PASS and untouched pinned-baseline comparison PASS. Earlier corrective smoke attempts had an obsolete R.3 verdict assertion and intermittent fixture session failure/unknown completion; source of the intermittent failure is **UNKNOWN**, latest diagnostic run did not reproduce it (logs preserved). This is a test-risk record, not a hardware PASS or evidence that the pinned baseline reproduced that failure.

R-25: trigger fixtures now create a fresh same-day notice and expect canonical complete brief sections rather than accepting an incomplete model summary or a week-old notice. R-26: smoke fixture distinguishes explicitly cold, fast speech from a held path; reports cold preparation and restored preferences. All prior policy assertions retained. Five new focused files explicitly registered in the existing version manifest and mapped to existing claim IDs; mounted UI adds bindings to existing `v6863.voice` / `v6863.u_corrections`. No broad new claim or full-grid run.

Bounded GitHub PR checks added: Linux typecheck/build/focused tests, GitHub macOS native compile + barge-in/playback simulations, read-only token, no owner credentials/models/provider calls. Results are recorded at D. Local Swift compiler is unavailable, so local native compile/simulation is **BLOCKED**, never PASS. Actual Mac notification visibility, acoustic barge-in, TAI1/MLX contention, Mini motion/visuals, iPhone/Watch resmokes remain separately pending. **A4.1 strict FAILED. Gate H unauthorized.**

## Checkpoint D — bounded qualification and candidate delivery

**Prior corrective checkpoint only / NOT FULLY QUALIFIED / NOT RELEASED.** Full historical grid deliberately NOT RUN (no authorization). Owner-only acoustic/notification/MLX/visual checks remain pending; #87 acoustic failure and #88 missing OS banner are unresolved. A4.1 strict remains FAILED, F.6 deferred. Gate H has not started.

Branch `fix/v6.8.6.3-stage3-corrective-sol`. Checkpoint C product source `52b4415e8dee6b83f7ce749ffdc94dc9e7219d79`; D adds the fallback containment correction, browser fixture, one fixture update, check configuration and handoff. Exact final SHA/tree and PR/CI outcomes are recorded in delivery artifacts and the subsequent CI receipt. Commit named `checkpoint D` is the stable resume point; no rebase or force-push.

| Validation | Result and scope |
|---|---|
| Final focused live-session batch | **14 files / 14 PASS**, no reuse/skips/unknown, 52 s, clean source C. Authority, strict schedule, delivery, F0, Remote, Ask, hardening, triggers, session/turn integrity, voice, TTS scheduling, R3, U. Raw reports under `evidence/checkpoint-d/live/`. |
| Final mounted dependency batch | **10 files / 9 PASS / 1 FAIL** initially, 40 s. Remaining fixture supplied a playback ID without an actual playing turn, incompatible with the intentional stale-pointer fix. |
| Mounted status correction | **1/1 PASS**, 18 s. R-27 uses real reducer response/playback events and additionally checks terminal ambient state. Original microphone privacy and composer controls assertions retained. All 10 selected mounted files have fresh passing execution; not represented as a single clean 10/10 batch. CI repeats the bounded batch. |
| Typecheck / production build | PASS, Node v24.19.0 / Linux / exact lockfile. Build rerun after fallback CSS change. Existing bundle chunk/dynamic import warnings retained; no new compile error. |
| Version / metadata / historical authority | 6.8.6.3 PASS; preflight metadata PASS (396 inventory entries, **not 396 tests executed**); 500 inherited unresolved bindings and three dynamic expressions retained. Authority PASS, historical qualification blobs unchanged. |
| Smoke dry run / control | Latest corrective smoke fixture PASS; untouched pinned baseline comparison PASS. Earlier intermittent corrective failure retained in C evidence, cause UNKNOWN. No real Mac smoke PASS inferred. |
| Browser | Initial 24 production-workspace after checks passed light/dark × 1440/800/390, reduced motion, no overflow/page errors. D adds **12/12 PASS** across actual Diagnostics widgets and actual Mini fallback controls (36 total after checks, all with reduced motion requested); detailed results in `visuals/final-browser-checks.json`. |
| Native | No local Swift compiler. Bounded GitHub macOS build/simulations requested through the draft PR; runner toolchain/architecture and outcomes recorded separately. No acoustic/owner-device acceptance inferred. |

D browser inspection exposed another **reproduced no-WebGL fallback defect** within #86's changed surface: the persistent 100%-height scene host pushed the decorative SVG into the controls' area. Browser geometry showed SVG top 532/bottom 696 while Stop occupied 599–631; a pointer click could activate the orb/composer instead of Stop. The fallback is now absolutely contained in the orb, preserving the one persistent host and existing decorative pointer-events rule. This does not claim a WebGL or owner recording root cause. Browser pointer checks verify contextual controls and no duplicate control when the composer opens.

[Issue disposition](ISSUE_DISPOSITION.md) covers #86–94, Astra TAI01–04, A.2, R.3, strict Qwen, brief quality and board deferral. [Targeted resmoke and resume](RESMOKE_AND_RESUME.md) gives independent checks, evidence to retain and the stop gate. The source ZIP contains a versioned top-level directory; full-history Git bundle and SHA-256 manifest accompany it. These are corrective review/backup artifacts, not release assets.

Confidence is high for the specifically reproduced cloud authority/lifecycle and browser defects. Remaining owner observations are open and explicitly bounded. No personal credentials, owner device, Serve/Funnel configuration, tag, merge, publication or version change was used.

### Native diagnostic follow-up (PR #95)

First bounded GitHub run `42147425238` at D source `e379aaa38289fb9db9980dc4a17d6d48eba9b5cf`: native compilation **FAILED**; barge-in and playback bookkeeping steps succeeded. Initial workflow retained only the build command's summary, which points at `.locai/native/report.json`; it omitted that report. GitHub artifact/log downloads redirect to an Azure host unavailable under this cloud's network allowlist. The check now retains the full native report and emits bounded compiler diagnostics as check annotations readable through GitHub's API. Failure is not waived or classified before those diagnostics are obtained. This is a check-observability follow-up; product source is unchanged from D.


### Strict-close and SDK follow-up

Native diagnostic run `42147748017` at `e3ee663d86468856a272f1f45f0d7b034abca7e3` again failed compilation; annotations expose missing `FoundationModels`, `SpeechAnalyzer` and related macOS 26 APIs under the runner default toolchain. The bounded workflow now selects an already-installed **Xcode 26**, records the selected developer directory/SDK/compiler, and does not download an SDK or migrate product APIs. Full diagnostic annotations are retained under `evidence/checkpoint-d/native-initial-annotations.jsonl`. Both bookkeeping simulations passed even when whole-app compile failed; neither proves acoustic behavior.

Additional #92 source regression: an outstanding `/next` long poll could outlive a closed browser connection, wake at the due time and mark the run Running even though the result could not reach a window. The source was reproduced with a disconnected request: Running before the correction, Missed after. The route now checks the socket both before registering presence and **after** its wait, invalidates only that runner's lease, and never claims through a dead connection. The existing live-window and replacement-epoch cases remain unchanged. Final strict schedule **5/5 PASS** adds isolated disconnect and actual loopback HTTP abort checks to the three original cases; existing triggers **10/10 PASS**, two files freshly executed with no reuse. Source contract dependencies are rerun directly; the final PR checks repeat the bounded set. No full-grid run is authorized.


Run `42148165761` exposed why environment-only selection was insufficient: workflow facts reported SDK 26.2/Xcode 26.3 on arm64/macOS 15.8.2, but `scripts/tai-native/build.mjs:defaultRun` deliberately passes only PATH/HOME to compiler children, discarding DEVELOPER_DIR. The workflow now switches **the ephemeral GitHub runner's** active Xcode via `xcode-select` as well. Product build environment filtering and the owner's machine remain unchanged. Initial failed compiles and successful simulations are retained; the final CI receipt records the result after this runner correction. Linux focused checks at `e3ee663` passed in full (14 live files, 10 mounted files), before the isolated disconnected-pickup follow-up.
