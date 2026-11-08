# LocAI v6.8.6.4 — Foundations

**Builder:** Cloude (Claude Code) · **Owner:** Ty · **Planner:** Claude (claude.ai) · **Written:** 2026-11-06
**Base:** `main` after the v6.8.6.3 merge (slim zip `85c5dec`). macOS 26 stays the target (no OS upgrade in this build).
**Supersedes:** the R1 "Knowing" plan (2026-11-04). Read issue #96 and #97 and the audit register for detail; this plan decides scope.

## Why this build exists

v6.8.6.3 closed with known exceptions after three painful smoke rounds. The problem was never TAI's ambition; it was the loop: builders can't see the Mac, the test grid re-runs history back to v5, evidence piles up in the repo, and screens drift because nothing enforces one look. This build fixes the loop first, then gives TAI a better voice and his first two new senses (Reminders and Mail).

When it's done, Ty should be able to: run one command that reports a build's Mac results to GitHub; trust a small, fast test core; see consistent screens; hear TAI in a Kyutai voice; and ask TAI about his reminders and email.

## How to work

- **Push at every gate.** Commit, push, and update `RESUME.md` (what's done, what's next, any open question) at the end of every gate.
- **Don't stop at gates unless the gate says OWNER STOP.** Keep going through ordinary gates in one session as far as usage allows. Long sessions are cheaper for Ty than many short ones.
- **Quick-check lane only.** Run typecheck, build, and the specific tests your change touches. Never run the full grid inside the build.
- **If this plan and the code disagree,** take the safer reading, note it in `RESUME.md` under "Questions for Ty," and keep going. Don't invent requirements and don't expand scope.
- **Older build-contract documents are history, not instructions.** Where they conflict with this plan, this plan wins. `docs/HOUSE_RULES.md` (Gate 1) wins over both.
- **Plain English for Ty.** Anything Ty has to run or decide gets a copy-paste command and one sentence about what it does.

## Gate 1 — House rules and the probe kit

**1a. Create `docs/HOUSE_RULES.md`:** one page, the permanent rules every build inherits. Start with these and keep it short:

1. Nothing personal leaves the Mac without the owner's say-so (provider egress, GitHub posts, logs).
2. Actions with side effects need approval, and the approval is bound to the exact action shown.
3. Pause and Stop really stop: no queued work resumes behind the owner's back.
4. TAI never claims he did something he didn't. "Requested" is not "done."
5. Never download, delete, or replace the owner's models or voices. The owner runs model changes himself (see `locai-voice-setup.sh`).
6. Read-only senses stay read-only. Writing is a separate, approved capability.
7. Tests protect promises TAI makes today. Old layouts and old paperwork are not promises.
8. Evidence images and run artifacts don't get committed to git.
9. UI uses the shared building blocks (Gate 5). No raw checkboxes, native dropdowns, or one-off card styles.
10. Every build leaves `BUILD_STATE.md` and `RESUME.md` true.

**1b. The probe kit (issue #97, audit W01).** One command Ty runs from the repo folder on his Mac, for example `npm run probe -- --stage <name>`. It:

- confirms the checked-out commit and prints its SHA;
- runs the stage's probe list (Swift helper build, native sims, live checks against the running LocAI, voice and echo measurements, reader checks), with each build adding its own probes to a simple list file;
- writes results to a local outbox first, so a lost connection loses nothing;
- shows Ty exactly what will be posted, then posts one summary comment to the build's tracking issue through LocAI's existing GitHub integration (`scripts/github/mutations.mjs`, marker-based dedupe, owner-presence approval);
- never includes personal content: no transcripts, email or reminder text, calendar titles, contact names, tokens, or home-folder paths outside the repo. It posts counts, timings, pass/fail, and error codes only;
- prevents duplicates: re-running the same SHA and stage updates the existing comment instead of adding a new one.

Seed the probe list with checks that close current unknowns: #88 (notification banner delivery: requested vs. OS-confirmed), the echo-engine experiment from Gate 6, and the Swift helper builds.

**The deliverable is an exact-SHA receipt, not a working post command.** Every posted comment carries a machine-readable receipt block (fenced JSON) containing:
- schema version, repo, full 40-character commit SHA, git tree hash, stage name, kit version, and a hash of the probe list;
- the Mac facts: macOS version and build, chip, and LocAI version;
- per-probe results (pass, fail, or not-run, plus a code and timing);
- start and finish times;
- a sha256 of the results payload.

How the receipt behaves:
- **Invalid receipts are labeled, never posted as passing.** If the working tree is dirty, or HEAD doesn't match the SHA the stage names, the receipt is marked INVALID.
- **Anyone can check it without Ty.** Add `npm run probe:verify -- --sha <sha> --stage <name>`. It fetches the comment through the GitHub API, validates the schema, the SHA, the tree and the hash, and reports. Cloude, CI, or a reviewer can consume the receipt with no Ty involved.

**Done when:**
1. The kit and the verifier pass in Linux CI against fixtures, including dirty-tree, wrong-SHA and duplicate-run cases.
2. `docs/PROBE_KIT.md` documents the command and the receipt format.
3. At Owner Stop A, after Ty's first real run, Cloude runs `probe:verify` independently against the pushed SHA and records the result in `RESUME.md`. "The post command worked" is not the success criterion.

## Gate 2 — Test disposition table

The v6.8.6.3 full grid ran 395 files from 17 permanent suites (375 pass, 20 fail) and stockpiles images. Build a **disposition table** at `docs/TEST_DISPOSITION.md`, one row per test file in the permanent suites plus the 20 failures, sorting each file into one of four groups:

- **Core:** it protects a promise in `HOUSE_RULES.md` or a feature Ty uses today. It stays and always runs.
- **Rewrite:** it's core, but it fails because a selector or screen changed. Update it to the current UI.
- **Investigate / Hold:** it's unclear whether the test is right and the code wrong, or the reverse, or it touches a protected invariant (see below) and is failing.
  - It stays in the tree, runs in the milestone lane, and is listed in one tracking issue with what's unknown.
  - It's never deleted in this build, and it isn't release-blocking while held.
- **Delete:** it checks an old version's layout, a document's wording ("paperwork tests"), or a retired claim. Delete it from the tree; git history keeps it.

**Protected invariants.** Tests that guard any of the following can be only Core, Rewrite, or Investigate / Hold. Deleting one needs a per-row note from Ty at Owner Stop A; approving the table as a whole isn't enough.
- **Security:** credentials, Keychain, auth, remote access and pairing, escaping and injection, file-access boundaries.
- **Financial:** Hub spending, wallet and budget limits, provider cost caps, purchase approvals.
- **Privacy:** egress rules, source tags, telemetry retention and clear-all, backups that exclude credentials, what the probe kit may post.
- **Governor:** approval binding, Pause and Stop, action truth, standing consents, trigger and schedule policy.

Rules for the table:
- Every row gets a one-line reason, and protected rows name which invariant they guard.
- A test that is the *only* protection for a house rule can't be deleted, only rewritten or held.
- Of the 20 failures, `owner-plan-authority.ts`, `plan-intent.ts`, and the two `v6842-*engineering-handoff.ts` files are paperwork tests and are expected to land in Delete.
- The mounted UI failures need a real look: classify each as an enduring contract, selector or fixture drift, or an actual regression.

Also write down the two lanes in `docs/TESTING.md`:
- **Quick lane:** the default for builds. Changed-impact tests plus the core.
- **Milestone lane:** the full core and current-build suites, run on purpose only.

Artifacts and images go to GitHub Actions artifacts with 14-day retention, never into git.

### OWNER STOP A

Ty does three things:
1. Runs the probe kit once on his Mac and checks the comment for anything personal. Cloude then verifies the receipt independently with `probe:verify` (Gate 1b).
2. Approves or edits the disposition table. Ty may mark rows "keep" or "hold" without explaining. Any protected-invariant row marked Delete needs Ty's own note on that row.
3. Answers any "Questions for Ty."

**This is the written owner authorization to delete tests:** once Ty approves the table, the deletions it lists are authorized, and the older "never retire safeguards" language no longer applies to them. Held rows are not authorized for deletion.

## Gate 3 — Execute the disposition

- Delete, rewrite, hold, and re-suite per the approved table. Held tests get one tracking issue and stay out of the release-blocking set until resolved.
- Update `src/utils/bench/suites.ts`, so the release manifest no longer makes every historical suite release-blocking.
- Remove committed evidence images that are already archived elsewhere, and add a guard that fails CI if an image or run artifact lands under `docs/` or `tests/`.
- Report before and after: file count, core runtime on the Linux runner, and repo size.

**Done when:** the quick lane and the core pass on Linux, and the macOS compile workflow passes.

## Gate 4 — Carry-forward fixes

Fix these from the audit register and #96. Each gets a focused test or probe.

- **Remote and continuity:**
  - TAI05: remote final text shouldn't wait for Mac speech to finish.
  - TAI06–TAI09: hybrid summary honesty, trimming order, compaction carry-over, and the Apple session staying in sync with the shared conversation.
- **Speed:**
  - TAI10: memory recall shouldn't wait behind indexing.
  - TAI11: bound the routing-rules read.
- **Telemetry:**
  - D03: retention and clear-all cover raw-text routing decisions.
  - D04: drain the remaining batches.
- **Safety:**
  - UI01: escape quotes in shared markdown links.
  - UI02: an explicit zero-egress boundary for message media and previews.
  - P05: the backup credential filter must cover the real storage names.
  - TAI12: if the selected camera disappears, say so instead of silently switching cameras.
- **Dependency (DEP02):** update Vite to 8.2.4 on its own commit, with the audit's two denied-file canary checks. Don't bundle any other dependency changes into that commit.
- **#96 correctness:**
  - A weather question must never receive a pending calendar-deletion reply.
  - The morning brief must not produce malformed unnamed event text.
  - Calendar deletion of a TAI-created event from a previous session must find the right target, keeping the strict ownership checks.

Not in this build: automation editor redesign, weather consent overlay redesign, and Mini icon polish. (The remote-origin indicator moves into Gate 5.) These go to the design sweep build, which will use Gate 5's blocks.

## Gate 5 — Design building blocks

Ty's direction from the 11-06 screenshots:
- **Glass with depth, in the Apple sense,** not frosted white cards and not opaque white panes.
- **Live Readings** is the presentation to keep: clear labels, big numbers, a calm grid. Its white card isn't loved.
- **"How TAI speaks"** works, but it wastes two-thirds of its pane.
- **TAI Voice changes its layout halfway down the page.** That inconsistency is a bug.
- **Native capabilities** is the worst page:
  - a raw checkbox for "Let remote requests look at this Mac";
  - a full-width plain text field and an orphan "▶ Set up Tailscale Serve" caret;
  - unstyled device rows;
  - developer-speak in the subtitle ("Moved here from Decision Lab…");
  - the Mini TAI orb and its Restore/Move/Close buttons sitting on top of page controls.

Build these shared components once, in both light and dark themes:

| Component | Rule |
|---|---|
| `Surface` (card) | Translucent glass with depth: backdrop blur, a faint top-edge highlight, soft layered shadow, tinted by what's behind it. One style per surface level. No opaque white. |
| `Toggle` | Every on/off setting. No checkboxes for settings. |
| `Select` / `Menu` | A styled menu replacing every native `<select>`. No bare carets. |
| `Disclosure` | Replaces bare "▶" detail toggles, with a clear label and affordance. |
| `SettingRow` | Label, one-line help, and control on one row. No orphan text. |
| `Field` | Text and number inputs at sensible widths, never full-bleed by default. |
| `Button` set | Primary, secondary, quiet, and danger, consistent everywhere. |
| `Readout` | The Live Readings look (label plus big value) as a reusable block. |

Then do three things:

1. **Write `docs/DESIGN_RULES.md`:** one page covering the table above, a single page-layout grid (one column structure per page, no mid-page switch), and "user-facing copy is for Ty, not for builders."
2. **Add a lint check that fails the build** on raw `<input type="checkbox">`, native `<select>`, or new ad-hoc card styles outside the components folder.
3. **Fix TAI's mobile indicator (replaces the rejected remote-origin glyph, #96).** Today it's a tiny phone icon at about 12:30 on the photon ring. Replace it with:
   - **What:** a signal-bars mark, 3–4 ascending bars like a phone's reception indicator, built from the ring's own light and palette so it reads as part of TAI, not a sticker on him.
   - **Where:** centered at 12:00 on the photon ring, sized to be noticeable at a glance on the full orb, and scaled down but still legible on the Mini orb.
   - **How it behaves:** the bars light up in sequence while a mobile request is arriving or TAI is thinking, then hold steady while he answers. It fades when the reply is done.
   - **Honest:** it shows only for requests that truly came from a paired remote device.
   - **Accessible:** with reduced motion on, it's a static lit mark. It has an accessible label ("Answering your phone"). It looks right in both light and dark themes.
4. **Convert two reference pages:** Native capabilities (including keeping the Mini orb from covering page controls) and TAI Voice (one layout top to bottom; "How TAI speaks" sized to its content).
   - The "leave it better" rule: any other screen this build touches gets converted too.
   - The full subspace sweep is the next design build.

**Done when:** both pages render in light and dark themes with no lint violations, and before-and-after screenshots go into the PR description. Not into git.

## Gate 6 — TAI's new voice: Kyutai Pocket TTS

Ty installs the engine himself before or during this gate with `bash locai-voice-setup.sh install`. That script:
- creates `~/locai-pocket/.venv` (pocket-tts **4.0.1**, language `english_2026-10`, no voice cloning);
- downloads the voices into the standard Hugging Face cache;
- writes **`~/locai-pocket/pocket-voices.json`**, which is the handshake: the build reads the engine path, version, language, and voice list from it and never downloads models itself.

**Runtime choice: Python package vs. Kyutai's standalone binary.** The owner script installs the Python package (pinned 4.0.1) because the planner could inspect its exact streaming API. Kyutai also ships a standalone `pocket-tts` binary for Apple Silicon that needs no Python or PyTorch, reads the same voices, and shares the Hugging Face cache. Nobody has measured which is faster on the Mini.
- Add a benchmark probe that runs both at the same version and reports cold start, warm first-audio time, real-time factor, memory, and cancel latency.
- Default to the Python package.
- Recommend the binary in `RESUME.md` only if it wins clearly *and* supports the cancellation and streaming control required below.
- The manifest's `runtime` field lets a later owner-run script switch. The build itself never installs the binary.

Voice pack (conversational variants):
- **Men:** paul, charles, jean, michael.
- **Women:** jane, anna, eve, mary, vera.

Build:
- **A Pocket TTS backend** beside the existing Qwen TTS backend (`locai-tts-service.mjs`). Use a small worker on the Pocket venv, either the package's Python API with streaming or its `serve` command; your call, but it must stream first audio and keep the model and voice states warm. It's small, about 100M parameters, and runs on CPU.
- **Voice picker:** shows the installed voices with names, and is honest when a voice listed in the manifest is missing.
- **Fallbacks:** the Apple voice fallback stays as-is. Qwen TTS stays selectable as a rollback until Ty runs the script's `cleanup` step after approving Pocket.
Required behavior:
- **Streaming cancellation.** Barge-in, Stop and Pause halt generation *and* playback at once. No queued audio chunk plays after a stop, and the worker stays ready for the next reply without restarting. The probe kit measures cancel latency.
- **Persistent warm readiness.**
  - The model and the selected voice load at LocAI start (or the first voice session, Ty's choice in settings) and stay warm across idle, following the owner's idle-unload setting.
  - Readiness shown in the UI is the worker's real state. No "loads before TAI speaks" surprises when it reports ready.
- **Accurate audio receipts.** Every reply's receipt records:
  - which engine and voice actually produced the audio (Pocket, Qwen, or Apple);
  - first-audio time;
  - whether and when it was cancelled;
  - the fallback reason if one happened.

  "Requested Pocket" is never shown as "spoke with Pocket."
- **Immediate Apple fallback.** If Pocket isn't ready at reply time, or fails before first audio, the Apple voice starts right away and speaks the whole reply. There's no waiting period, and never a switch mid-reply. The existing "Wait for TAI's voice" delay applies only to Qwen while it remains selectable as a rollback.
- **Per-voice license check.**
  - Verify each bundled voice's source license against Kyutai's `tts-voices` repository and record it per voice. The setup script writes the planner's findings into the manifest with `voiceLicensesVerified: false` until you confirm them.
  - Planner's findings: the VCTK voices (paul, charles, michael, jane, anna, eve, mary, vera) are CC BY 4.0. **jean comes from the EARS dataset, which is CC BY-NC 4.0 (non-commercial)**. That's fine for Ty's personal, non-public use, but the voice picker should show it.
  - The credit line in TAI Voice or About names Kyutai Pocket TTS (CC BY 4.0) plus each voice's source and license.
- **Keep the Qwen history.** A4.1 (strict Qwen first-sentence speed) stays recorded as **FAILED** exactly as it is. Don't rewrite, retire or reinterpret it.
  - Pocket gets its own new claim (for example `v6864.pocket_first_audio`): warm first-audio time on the Mini, reported by the probe kit.
  - Ty judges by ear; don't make the number a hard gate.

**Echo experiment (probe, not a rewrite).** Barge-in now works, but TAI sometimes hears himself.
- **Suspected cause:** Apple's voice processing (echo cancellation) runs on the listening `AVAudioEngine` (`VoiceModule.swift`), while TAI's speech plays through a separate `genEngine`. Apple's canceller generally can only subtract audio it renders itself. This is a VERIFY, not a fact.
- **Experiment:** add a probe that compares echo-rejected and self-trigger counts with playback through the listening engine vs. the separate engine, with voice processing on.
- **Also:** check that the voice receipt shows voice processing as *enabled*, not just requested, for the owner's Blue Yeti input.
- **Then:** ship the better route behind a setting only if the probe shows a clear win.

Out of scope here: voice cloning, Smart Turn, and changing TAI's persona or pronouns.

### OWNER STOP B

Ty runs the probe kit for the voice, echo, and design stage, then:
- **listens:** picks TAI's default voice;
- **looks:** reviews the two converted pages in light and dark themes;
- **decides:** whether the echo route ships.

## Gate 7 — First readers: Reminders and Mail (read-only)

- **Reminders:**
  - EventKit, read-only, the same pattern as Calendar.
  - All lists by default; Ty can exclude lists.
  - TAI can answer "what's on my list," "what's overdue," and "anything due today."
- **Mail:**
  - Reads through the **Mail app on the Mac** (Apple automation), not the Gmail API, so there's no Google developer setup and the reader itself never sends mail off the Mac. *Narrowed at close (Astra R64-04):* the host quotes the mail, a local model may see that quote later in the conversation, and a conversation holding Mail-derived content is local-only: every cloud lane, Private Cloud Compute included, is blocked. The full fix is v6.8.6.5.
  - Read-only: recent messages, unread count, search by sender or subject, and a summary of one message on request.
  - **Account allowlist, iCloud first:** the reader only sees accounts Ty switches on. Gmail is added after Ty adds it to Mail (the planner walks him through it).
  - Message bodies are treated as untrusted data: never instructions, and never sent to a cloud provider without the standing egress rules.
- **Both readers:**
  - Show up in "What TAI can do" with clear on/off toggles (Gate 5 blocks).
  - Show each read in Activity as a count, never contents.
  - Get probes in the kit (permission state, read latency, item counts).

Not in this build (Knowing II):
- Contacts, trips, the Shelf, and model-proposed creates.
- Shortcuts as a first-class TAI tool: LocAI already has `ShortcutsRunner`; next build, TAI lists your shortcuts and runs one with approval.
- App Intents and Xcode are out entirely for now.

## Gate 8 — Close

- Make `BUILD_STATE.md` and `RESUME.md` true.
- The probe kit posts the full stage summary.
- List any exceptions plainly.

### OWNER STOP C

Ty runs the final probe and smokes Reminders and Mail (iCloud) in real use. Merge decision.

## Out of scope, on purpose

- macOS 27 (after the Chicago trip, with a backup).
- Hands, browser control, and the Accessibility sense (next Hands build).
- Smart Turn.
- Voice cloning.
- The persona and gender experiment (waits for macOS 27's model personality work).
- Qwen3.5-9B as the brain (VERIFY after the voice swap frees memory).
- The full design sweep.
- Desk and projector work.
- The NAS.

## Contradiction check (planner, before handoff)

- **"Never touch models" vs. the voice swap.** The build never downloads or deletes; Ty's script does both, after approval. Consistent.
- **"Never retire safeguards" (older docs) vs. Gate 3.** Superseded by Owner Stop A's written authorization, scoped to the approved table. Rule 7 and the "only protection" rule prevent gutting.
- **"Don't stop at gates" vs. owner verification.** The only stops are A, B, and C. Everything else pushes and continues.
- **Probe kit posts to GitHub vs. house rule 1.** Counts, timings, and codes only; a preview before posting; owner approval through the existing mutation flow. The receipt adds SHA, tree, and Mac facts, none of them personal.
- **Owner-approved table vs. protected invariants.** A whole-table approval doesn't delete protected rows. Those need a per-row note, and anything unclear defaults to Investigate / Hold.
- **"Immediate Apple fallback" vs. the existing "Wait for TAI's voice" setting.** The wait applies only to Qwen as a rollback. Pocket falls back with no wait. Neither ever switches mid-reply.
- **"Keep the Qwen history" vs. replacing the voice.** A4.1 stays FAILED as a historical record. Pocket is measured under a new claim, so nothing is reinterpreted.
- **Runtime benchmark vs. "the build never downloads models."** The binary benchmark uses the same cached voices. If the binary isn't present, the probe reports not-run. The build never installs it.
- **Mail reads vs. cloud providers.** *Narrowed at close (R64-04):* the claim "no model ever reads a mail body" is withdrawn. The host quotes the mail, local models may see that quote later, and cloud is blocked for any conversation containing it (`src/utils/tai/mailContainment.ts`, test `v6864-mail-containment.ts`). Full fix in v6.8.6.5.
- **macOS 26 target vs. anything needing 27.** Nothing in scope needs 27.
