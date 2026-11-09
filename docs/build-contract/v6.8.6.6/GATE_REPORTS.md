# v6.8.6.6 Ready to Act — gate reports

Plan: [LocAI_v6_8_6_6_READY_TO_ACT_BUILD_PLAN_2026-11-09.md](LocAI_v6_8_6_6_READY_TO_ACT_BUILD_PLAN_2026-11-09.md). Base: `main` `43e88925768c43ef7c37bbc89512d259e109144e`. Branch `claude/ecstatic-noether-xbuqcm`.

## Owner addition — the desk look (`c6a24cad`)

Ty added, with the plan: "TAI, look at my desk" / "What's on my desk?" as a voice trigger and response, visually related to "what's on my screen" but distinct.

- **Trigger.** `deskLookRequest` / `lookRequest`: "look at my desk", "what's on my desk", "check my desk", "can you look at my desk and find my keys", with or without "TAI"/"hey TAI". "What's on my desktop" is a **screen** look. Quoted words never trigger it.
- **Source.** Desk View (iPhone) first; otherwise the **desk camera** Ty chooses in TAI Tuning › Diagnostics › Preferred look sources (new row, shared `Select`). Neither: TAI says so and captures nothing. A chosen desk camera that is disconnected is never silently replaced.
- **Response.** A desk-specific instruction to local Qwen (what is on the desk surface and where; legible text only; answer the specific question first; no identifying people). The image receipt records `subject: desk`.
- **Visual state.** A new horizon kind `desk`: an amber tabletop drawn in perspective (narrow far edge), round object markers while Qwen examines, and a scanner bar crossing left to right. The screen look stays violet window frame, rectangular panes and a line running down; the camera look stays the lens. The Mini dock ring draws a trapezoid with ellipses. Ambient-confirmation copy says "your desk".
- **Same safety as every look:** origin-bound authorization, the 8 s ambient confirmation, per-use native consent, SHA-bound single-use image, workspace binding.
- Tests: `tests/live-session/v6866-desk-look.ts` 5/5; existing look tests 4/4.

## Gate 1 — One voice in charge, TAI yields

**1a measure first (`64602f3c`).** Every generated sentence's Pocket receipt carries `timings.waitForWorkerMs` (enqueue → synthesis start), `timings.synthesisMs` (→ first chunk) and `timings.playbackStartMs` (first chunk, or the due moment if later, → LocAI Voice accepted it), plus `warmAtEnqueue`, `pocketThreads`, `qwenChatActiveAtStart`, the fallback reason, and `chunksAfterStop`. New probe stage **`ready-a`** runs Astra's sequence in the app's selected voice: `ready-voice-cold-warm` (steps 1–2), `ready-voice-overlap` (3: local Qwen streaming a fixed prompt while Pocket synthesizes; the measured overlap is reported and no overlap is **NOT_EXERCISED**), `ready-voice-background` (4: Shelf re-scan loop), `ready-voice-failure` (5: Pocket worker stopped; the pass is the reasoned fallback, not Jean), `ready-voice-stop` (6–7: Stop, then a late sentence of the stopped reply and a new reply within 1 s), then `knowing-responsiveness` (the heavier p50/p95 load) and `ready-voice-extra`.

**1b selected voice first.** Unchanged resolver (saved choice → manifest default → first installed); every probe reads the app's own trace. Other voices are **measured only** (`ready-voice-extra`: load p50/max, worker memory before/after, per extra voice), after the contention steps; nothing warms them automatically. Ty decides from the numbers.

**1c slow first audio — what the code shows.** For Pocket, while Apple may still take the reply, the 1,500 ms limit is counted from **when the job started** (`job.at`), not from synthesis start: time spent waiting for the worker (behind a prefetch or another sentence) is inside the limit. A miss now records `slowPhase` (`waiting-for-worker` / `synthesizing`) and `deadlineFrom`. `LOCAI_POCKET_THREADS=<n>` pins torch's threads for the experiment (unset = torch default). **No limit was changed**: Ty sets it at Checkpoint A from the `ready-a` numbers.

**1d one playback owner.** After Stop, a chunk of a stopped reply is refused before hand-off and counted (`chunksAfterStop`); fixture shows no late sentence (Pocket or Apple) and one new reply after Stop.

**1e background yields mid-run (`ec069d93`).** `workPriority`: a running background job is preempted when interactive work queues on its worker or when Ty speaks/types (`noteOwnerActivity` from speech start/partials and composer typing); its own signal aborts (the native call is cancelled end to end, so Apple's model is released), it is re-queued at the head with its original wait, finished atomic steps are never re-run, and after `MAX_PREEMPTIONS` it is left to finish. The Shelf index waits between files while Ty is active (`yieldToOwner`). Yield latency is measured (`yieldP50/P95Ms`).

Tests: `v6866-voice-receipts.ts` 3/3, `v6866-background-yield.ts` 4/4, `probe:test` 31/31.

## Gate 2 — What TAI did, and to whom

**2a durable action records, A03 (`94c55ac0`).** `capabilities/actionRecords.ts`, wired into the one dispatcher for every consequential effect (create/send/delete/unknown: calendar create/delete, reminders, sends, Shortcuts runs). Intent first, durably (no in-memory fallback): approved capability, exact parameters (digest + brief), approval identity, attempt time. Outcome after: `completed` / `failed` / `uncertain` (a timeout or a cancel after the action started). An attempt with no outcome **reads** as uncertain everywhere (no impossible write). Stable action id (`request.actionId`, else the single-use confirmation): a retry, second tab or restart reads the record and never executes twice; uncertain is never retried blindly. Failed intent write → the action does not run; failed outcome write → said on the reply and shown in TAI Activity. Recovery records unfinished attempts as `uncertain` (was `interrupted`); TAI Activity labels both "Uncertain · check it". `v6866-action-records.ts` 7/7 (failed intent write, crash between action and outcome, timeout, restart recovery, same id from two tabs and after restart, outcome write failure).

**2b stable identities, R64-07 (`025dde60`).** Mail accounts carry their own id (Mail's `id of account`); grants name accounts `acct:<id>`; message refs are `<account id>/<message id>`, so reordering cannot redirect one, and an old index ref is refused. **Decision for several Gmail accounts:** each is its own switch; a legacy `gmail`/`icloud` grant reads an account only while it is the only one of that kind, otherwise none and TAI says so. What TAI can do shows one switch per account. `v6866-mail-identity.ts` 2/2. Contacts' stable identifiers arrive with the Contacts reader (Gate 4a).

## Gate 5 — done so far

- **5a** slash menu only on a typed `/` (full and Mini) — `c9d73acf`; `v6853-composer-action` and `taui-stage` rewritten (they asserted the focus-opens behaviour Ty called a bug).
- **5b** Mini composer travels with Mini-TAI or closes with its draft kept — `8846ce90`; `v6866-mini-navigation.tsx` (three workspaces; fails without the fix).
- **5c** `tai-void-composer` / `v684-tai-stage` captured calls (`POST /tai/pocket/trace`; `GET /tai/pocket/voices`, `/tai/retired/background-presence`) and now use `tests/support/launcherRoutes.ts` (every write except named local readiness writes, and every provider call, still forbidden; self-tested). `tai-ambient` expiry made consistent (ledger read expires, timer orders ledger → capture stop → event); targeted fixture in `v6866-gate5-fixes.tsx`. `app-root` re-run: passes. #102: `tai-vision-evidence`'s Stop step was selector drift (fixed); it now fails later ("Screen or camera?" never shown) — still held, reason updated; `tai-vision-turn-evidence` still held.
- **5e** retired Laya decide path and worker card removed — `8e260b22`.
- **5d** Qwen voice retirement: **done** (see below).

## Quick lane at Checkpoint A

- `npm run test:quick` vs `origin/main` (65 changed files): **E1** `suites.ts`; **E2** `TaiReadersPanel.tsx`, `governor/laya.ts`; **E3** `consent.mjs`, `activity.mjs`, `TaiLookConsent.tsx`, `activity/client.ts`, `actionRecords.ts`, `dispatch.ts`, `pendingActivity.ts`; **E4** 492 s selected (102 protected run, 44 deferred); **deleted code** `src/utils/governor/layaWorker.ts`.
- Results: every executed test passed except the Swift simulations, which report NOT RUN without `swiftc` (`tai-senses`, `v686-mic`, `v6861-tts-playback`, `tai-ambient` engine sim, `v6862-apple-tools`, `v6861-scribe-capture`, `v686-shortcuts`). The deferred files were then run one by one: all pass except Swift NOT RUN (`tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`) and the two held #102 tests. `tai-persona-registry` caught the new probe's fixed Qwen prompt; registered.
- `npm run probe:test` 31/31; `scripts/preflight.mjs` PREFLIGHT_METADATA_PASS (new claims declared in `planIntent.ts`, which also joins the E2 list); `npm run typecheck` and `npm run build` pass. Swift Mail module change (account ids) is compiled and checked on Ty's Mac (`native-apps-build`, `mail-reader` in `ready-a`).

## Owner Checkpoint A — results and follow-ups

Ty: **passed** (Pocket ready on first use, the desk look works, action records look good). `ready-a` receipt on #101 for `34fa41ed`: VALID, 11 pass · 2 fail · 1 not run.

**What the receipt shows (selected voice, Pocket, M2 Pro, `pocketThreads` 1):**

| Step | First audio = wait + synthesis + playback start | Notes |
|---|---|---|
| 1 cold-ish (`warmAtEnqueue` true) | 0 + 69 + 188 = **257 ms** | selected voice spoke |
| 2 warm | 0 + 66 + 16 = 82 ms | |
| 3 while Qwen streams | 0 + 72 + 5 = 77 ms | overlap 72 ms: the whole synthesis ran inside Qwen's stream (152 text events). Exercised, if briefly |
| 4 while the Shelf is read | 0 + 90 + 7 = 97 ms | 268 Shelf scans during the step. Exercised |
| 5 worker stopped | Apple, reason `worker-crash` | correct fallback |
| 6–7 Stop, new reply | **NOT RUN** `S6_NEVER_AUDIBLE` | see below |
| extra voices | 8 voices, load p50 1 ms, max 5 ms, +0 MB | warming them all is cheap |
| load (recall) | p50 192, **p95 198 ms**, query wait p95 194 ms | `qwenSamples` 0: no Qwen first-text or cancel number |

**Defects found in the receipt and fixed:**
- `ready-voice-stop` used fixed reply ids. The launcher remembers every reply that was due when Stop was pressed (house rule 3), so a second run's step 6 was dropped before it spoke. Reply ids are now unique per run, and "no receipt at all" reports `S6_NO_RECEIPT`.
- `knowing-ready` failed `FIRST_REPLY_NOT_POCKET`, but the receipt keeps only 24 metrics and the first-reply facts were cut. The verdict's facts now come first (plus `firstReplyNoReceipt`, the fallback reason and slow phase). Cause still unknown; `appPrepared` was false at that moment. In `ready-b`.
- `knowing-responsiveness` took no Qwen sample (`"Say OK."`, 8 tokens). It now asks a short sentence with room to answer, and records the refusal status. No sample under load is NOT RUN, never in-budget.
- `mail-reader` `BROKER_EXITED` after 3,984 ms: Mail's AppleScript ran on LocAI Senses' main thread, so a read longer than the launcher's 3.5 s heartbeat limit got Senses restarted mid-read. Scripts now run one at a time on a background queue; answers go back on the main queue. Swift compile and the read are Mac checks (`ready-b`).

**Desk look camera picker** moved to Test Lab › Native capabilities › **Where TAI looks** (shared `Select` and `SettingRow`): every camera the Mac offers, the current choice, and the order in plain words ("TAI uses Desk View…; when it isn't, Logitech C960. If neither is there, TAI tells you and captures nothing"). Camera for other looks and the display are there too. Diagnostics keeps a read-only line. The camera list is shared (`senses/cameraList.ts`) for the Desk Lab; each keeps its own choice. `v6866-look-sources.tsx` 2/2; the held `tai-vision-evidence` updated to the read-only line.

## Gate 3 — Shelf: honest about local, and finds by meaning

**3a local only, asked of macOS (`c3cb331e`).** LocAI Senses has a read-only `volume` module: `statfs` `MNT_LOCAL` plus the volume's own local / internal / removable values and its remounting URL (only network volumes have one). Local only when all agree. The launcher refuses network **and unconfirmed** volumes (Senses not answering, no answer from macOS) with the reason, at preview and add (always fresh) and before every scan and read (remembered per drive for 15 s, so indexing 2,000 files isn't 2,000 checks). Linux (CI) uses a known-local `statfs` list; anything unrecognised is refused. A drive that stops being confirmed mid-index stops the index (`not-local`) without deleting what was indexed, and search drops those passages before any model sees them. `v6866-shelf-local.ts` 3/3. Mac check: `shelf-volume` in `ready-b`.

**3b scale, measured first.** Production launcher and index on synthetic folders (Linux runner with fake IndexedDB: an order-of-magnitude reference, not Mac numbers):

| Files | Index | Search before (whole-collection scoring) | Search after (bounded in-memory index) | Heap |
|---|---|---|---|---|
| 200 | 0.4 s | p50 14 ms, p95 21 ms | p50 0.7 ms, p95 2.4 ms | +10 MB |
| 2,000 (product limit) | 4.7 s | **p50 3,985 ms, p95 5,284 ms** | **p50 3.9 ms, p95 5.8 ms** (first search after a change 0.7 s) | +25 MB |
| 2,100 | 10.5 s | — | p50 7.7 ms (100 files listed `over-limit`) | — |
| 10,000 (**stress only**, limit raised for that run) | 96 s | — | p50 58 ms, p95 66 ms (first load after the index 61 s, with 16,000 sources in the process) | +232 MB |

Scoring by re-reading every chunk list per question was too slow at the supported size, so a bounded index came first, before meaning search: postings and vectors per exact revision in memory (bounded by 5 folders × 2,000 files), refreshed only when a generation stamp says a write happened, and then only for revisions it doesn't hold. **The product limit stays 2,000 files**; only Ty changes it.

**3c meaning search, local and free.** The same embedder as TAI's memory: Apple's NaturalLanguage sentence vectors through the launcher (`/tai/knowing/embed` → LocAI Senses, under the Language switch). Nothing is downloaded.
- Hybrid: BM25 and cosine lists fused by reciprocal rank; a question with an exact token (a number, `INV-20931`, a "quoted phrase") puts passages containing all of them first. A passage counts only if half the question's words are in it or its meaning is close enough (`SHELF_MIN_SIMILARITY` 0.55, provisional for Apple's vectors); otherwise TAI says the Shelf doesn't answer it instead of citing the nearest passage.
- Only changed content is embedded (the file's new revision); vectors are stored per exact revision with the model and chunker version; a model change (macOS update) is noticed at the next question (words only, said) and every file is re-embedded in the background. Files indexed before this build get vectors on the next index run without re-reading their text.
- Embedder unavailable (Language off, Senses down, slow > 600 ms for the question): words only, and TAI says so in the answer.
- Every v6.8.6.5 guarantee kept: a vector is used only with its own revision; deleted and revoked sources leave retrieval at once and their vectors are purged; passages are re-checked against the file before a model sees them; Shelf text stays local-only.

**Relevance set** (`knowing/shelfRelevance.ts`, 8 synthetic documents, 13 questions), test embedder:

| | Meaning | Exact | Similar-but-wrong | No answer | Total |
|---|---|---|---|---|---|
| Words only | 0/4 | 4/4 | 2/2 | 3/3 | 9/13 |
| Hybrid | 4/4 | 4/4 | 2/2 | 3/3 | **13/13** |

With Apple's real vectors the same set runs on Ty's Mac (`shelf-relevance` in `ready-b`), with the right answers' similarity and the best no-answer similarity, so the threshold can be set from real numbers. `v6866-shelf-meaning.ts` 8/8, `v6866-shelf-scale.ts` 2/2 (+ stress with `LOCAI_SHELF_STRESS=1`); `v6865-shelf.ts` unchanged and passing.

## Gate 5d — Qwen3-TTS removed, surgically

**Removed:** the Qwen3-TTS launcher service, worker, runtime setup, model cache resolver, model catalog and setup script (`locai-tts-service.mjs`, `locai-tts-worker.py`, `locai-tts-runtime.mjs`, `locai-tts-cache.mjs`, `tts-runtime/`, `tts-models.json`, `setup-locai-tts.sh`); the Qwen voice studio (`TaiVoiceStudio.tsx`) and its client (`ttsClient.ts`); the Apple / Qwen3-TTS / Both engine choice, its saved-voice count and the `LOCAI_QWEN_ROLLBACK` switch; Qwen readiness, warm and cold-check paths.
**Kept:** Qwen's reasoning and vision model and its worker (`locai-qwen-service.mjs`, `locai-qwen-worker.py`); the shared playback path in LocAI Voice (`GeneratedPlayback.swift`); Kyutai Pocket TTS; the Apple fallback. What remains of the old service is the fallback log (`locai-speech-fallbacks.mjs`): `/tai/tts/status` says Qwen3-TTS is retired and lists recent fallbacks; every other `/tai/tts/*` route is 410 `qwen-retired`. A Qwen voice id from an old caller is never synthesized: Apple speaks that reply, reason `qwen-retired`.
**Migration:** a saved Qwen voice is dropped when read (`voicePrefs`), so the effective-voice resolver decides: a saved Pocket choice, else the Pocket manifest's default (Jean on Ty's Mac), else the first installed. Before, it read as a hard-coded Paul. The Reliability card reads Pocket's receipts.
**Tests** (Ty authorized "feature removed"): deleted `v6861-managed-setup`, `v6861-tts-cache-resolution`, `v6861-tts-discovery`, `v6861-tts-host`, `v6861-tts-preview-path`, `v6861-tts-runtime`, `v6861-voice-studio`, `v6863-tts-scheduling` and the two held Qwen saved-voice tests (`v6863-voice`, `v6863-corrective-startup`), plus their Python fixtures. Rewritten: `v6864-qwen-retired` (now the removal: migration to the resolver, no Qwen in the menu, never synthesized, old routes gone), `v6861-voice-engines` (the settings without an engine choice), `v6861-tts-playback` (kept the Swift playback simulation and the adapter look-ahead, now with a Pocket voice; the Qwen fixture-worker proofs went — Pocket's equivalents are in `v6864-pocket-voice`, `v6865-keep-ready`, `v6866-voice-receipts`), `v6863-u-corrections` (attribution with Pocket), `v6863-r3-corrections` and `v6863-corrective-delivery` (their Qwen-only proofs removed). Four of the deleted files were tagged protected (Governor or Privacy); what they protected was the Qwen3-TTS worker, its downloads and its queue, which no longer exist.

**Ty, after the merge:** run `bash locai-voice-setup.sh cleanup` to delete the Qwen voice models yourself (house rule 5). LocAI never touches them.

## Gate 6 — Desk Lab

Test Lab › **Desk Lab**, a header pill after Native capabilities. Ty's workbench for Apple's hand tracking; **not TAI watching** (TAI has no route to it).
- **Native:** LocAI Senses `handPose.track` runs `VNDetectHumanHandPoseRequest` (2 hands × 21 joints) on live frames from the chosen camera and streams, per analyzed frame, **that frame** (the exact buffer Vision saw, downscaled, no crop or rotation) with the joints (normalized), confidences, Vision time, capture-to-send delay and Senses' CPU, at up to 15 fps. Ends on cancel, screen lock (`com.apple.screenIsLocked`), camera disconnect (said, never switched), or the 10-minute deadline. Nothing is saved; frames are in memory only.
- **Consent:** a per-use `desk-lab` grant on each Start (the launcher sets the purpose; a caller can't claim it). No standing consent is created. macOS's camera permission is the existing one.
- **Page** (shared blocks, one layout top to bottom): the live view draws the analyzed frames with joints and hand outlines (mirror toggle is display-only); readouts for frame rate, delay, Vision time, CPU, hands found and confidence; per-joint confidence in a disclosure; gesture tests (pinch, point, open palm) with a sensitivity setting; a two-camera comparison (5 s each, numbers only). Camera picker uses the shared camera list from Native capabilities with the Desk Lab's **own** choice (`locai.deskLab.camera`), separate from the desk look's.
- **Lifecycle:** camera on only after Start, with "● Camera on" shown; off on Stop, leaving the page, hiding the tab, a locked screen, or a disconnected camera.
- Tests: `v6866-desk-lab.tsx` 6/6 (gestures, meter, start/stop and no run without the grant, camera gone, two sources, page lifecycle incl. hidden tab and leaving). `ready-b` probe `desk-lab-tracking`: frame rate, delay, Vision time and hands-found per camera, each on for 4 s after Ty says yes.
- Not done: screenshots for a PR description (no PR in this build; Ty sees the page directly). Gestures are geometric rules over the joints, tuned on synthetic hands; Ty's Mac will show how well they hold.

## Gate 4 — Useful workflow

**4b Shortcuts as a TAI tool, approval bound to what was reviewed.** The listing now carries each shortcut's macOS identifier (`shortcuts list --show-identifiers`; Swift runner, fake CLI and twin). A confirmation is single-use, two minutes, and bound to the name, the identifier and the **exact input**; a different input, or a different shortcut under the same name (new identifier: its approval is cleared), needs a fresh approval. **macOS exposes no fingerprint of a shortcut's definition**, so an edit can't be detected: **no shortcut gets standing consent**. "Run freely" is no longer offered; an older "Run freely" reads as approved and every run asks "Run X with “input”? Say yes, or tap Run." (`SHORTCUT_CHANGE_DETECTABLE = false`; every owner shortcut is in that category on macOS 26). Spend-refused shortcuts and file inputs outside the chosen folders are refused at once, before asking. Runs keep going through the dispatcher's durable action records (2a); output stays data. Tests rewritten: `v686-shortcuts`, `v686-owner-shortcuts`, `v6862-tool-cards` (identity change, input binding, no standing run).

**4c Local-only Mail summaries.** "Summarize the email from Sam", "summarize my latest emails": the host reads up to three messages through the governed dispatcher (the Mail switch and per-account consent apply), then a **local** brain (Qwen, or Apple's on-device model) writes the summary from the bodies quoted as data in the owner's message, with tools off and no cloud lane; quoted replies are cut. A cloud brain (MacGPT) or an explicit cloud lane reads nothing and says why. The reply is Mail-derived, so the conversation becomes local-only (v6.8.6.5 source rules). "Read me the email from Sam" keeps the model-free extract. `v6866-mail-summary.ts` 3/3; `v6864-readers` and `v6864-mail-containment` updated to the new split. Also fixed a Gate 2b gap: the browser's Mail message executor accepted only position refs.

**4a Contacts reader (read only).** LocAI Senses `contacts` module (Contacts framework; `requestAccess`, `search`, `contact` by identifier; no write operation; `NSContactsUsageDescription` added). A standing read `contacts-read`, off until Ty turns it on (What TAI can do › Readers, a shared Toggle). "What's Sam's number", "when's Mom's birthday", "Sam Rivera's email", "do I have a contact for Dana": the host reads through the dispatcher and answers from the data, no model. Every person carries `CNContact.identifier`; two people with the same name are never merged: TAI lists them by what tells them apart and asks which. A gone identifier is said, never replaced. The reply carries the `contacts` source (local-only conversation, v6.8.6.5 rules). `v6866-contacts.ts` 3/3 (recognition, duplicate names, launcher + consent + twin by identifier). Also raised the Mail message capability's `ref` limit (20 → 80 characters) for account-id refs.

**4d (trips, model-proposed creates): slid** to a later build, as the plan allows.

## Final corrective after the `b999a9e` live session (Mail false-empty, scope and identity, Pocket warm-up, voice attribution)

Receipts stay as posted on issue #101: `e635473` (11 pass, 4 fail, 2 not run), `b999a9e` (16 pass, 1 fail, 0 not run) and Ty's macOS 26 `os-check` baseline. Nothing in them was edited; `os-check`, `docs/OS_UPGRADE.md` and the macOS 27 readiness code are untouched.

**Mail said "Your inbox in iCloud is empty. One account did not answer".** Causes, all in source: `MailModule.swift` returned `{0, 0, {}}` when `mailbox "INBOX"` did not resolve; `readers.ts` worded any empty list as "empty" even with a failed account; "there are no emails in my icloud inbox?" matched no Mail pattern and fell through to Qwen, which repeated the claim. Now: a read that no account answered is an error (`mailbox-unresolved`, `identity-*`, `permission`...), never zeros; a partly answered read says which account it did not cover and never calls the rest empty; no authorized account for what was asked is a refusal (`no-authorized-account`); the follow-up is a fresh governed read and the model is not consulted. Tests: `v6866-mail-truth.ts`.

**Scope, identity, time.** The AppleScript lookup used `account "<display name>"`; it now finds the account by `id` (refused when it matches none or several, and its id is re-checked inside the same script that reads). The owner's question carries `kind` (iCloud/Gmail) and, for today/yesterday, explicit `since`/`until` (a window that never reaches `since` says it may be incomplete); "latest" stays undated. Timings are split into queue wait, accounts, mailbox resolution, fetch and total. Queued work checks `cancelled`/deadline before it starts, between accounts and before opening a message. **Limit, exposed in the module manifest:** an Apple event already sent to Mail cannot be recalled, so a call that times out mid-script has its result discarded; only work not yet started is dropped. The 30 s conversational deadline is unchanged (`MAIL_LIST_DEADLINE_MS`); the probe measures cold with its longer deadline but fails `COLD_OVER_CONVERSATIONAL_DEADLINE` beyond 30 s, and `PARTIAL_COVERAGE` for partial coverage or any account failure.

**Pocket.** `/load` reports model loaded, voice loaded and warmed apart. A failed silent generation leaves the voice loaded, not warmed, with a bounded sanitized reason (class and short message, paths and long tokens removed); the next prepare retries only the generation (no reload, never while a sentence is generated, put off by the service while one is spoken); an already warmed voice is idempotent; a real sentence that produced audio also proves it. Readiness stays `ready` (a sentence can be spoken: the 1,500 ms fallback and its safety are unchanged) with `warmed: false` and the reason, and the app's prepare path retries. Receipts gain `warmState` and `warmupFailure`. The receipt for `apple-r1-7uic1t` lives on Ty's Mac and was not available here; its `warmAtEnqueue`, `queueWaitMs`, `slowPhase`, first-chunk timing and `fallbackReason` are on that receipt, so the warm-up defect is a candidate, not a proven cause. Tests: `v6866-pocket-warmup.ts` (also runs the real Python worker against a stand-in `pocket_tts`).

**Voice attribution.** `speechSource: apple-native` is the transport. The transcript now says who spoke from the reply's playback report (engine, voice, Apple fallback reason) and says "engine not yet reported" without one. The launcher marks events replayed from its buffer (`replayed: true`); a fallback is attributed to the current reply only when it is live and its reply id matches, and a historical one never changes the voice the app shows. The voice-picker subscriber rule and its test are unchanged. Tests: `v6866-voice-attribution.ts`.

**Not done here (Mac only):** compiling `MailModule.swift`; real Mail automation speed; the live local-brain summary of up to three real messages; the real Pocket worker. Owner smoke below.
