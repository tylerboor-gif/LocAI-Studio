# LocAI v6.8.6.6 — Ready to Act

**Builder:** Cloude (Claude Code) · **Owner:** Ty · **Planner:** Claude (claude.ai), with Astra's .5 review folded in · **Written:** 2026-11-09
**Base:** `main` at `43e88925768c43ef7c37bbc89512d259e109144e` (v6.8.6.5 merged with named owner exceptions). macOS 26 stays the target; macOS 27.2 is its own checkpoint after this build.

**Read first, in order:**
1. `docs/HOUSE_RULES.md` (rules 1–14). This wins over everything.
2. `docs/TESTING.md`, the builder test budget.
3. `docs/DESIGN_RULES.md`, which applies to every screen you touch.
4. This plan.
5. `docs/build-contract/v6.8.6.5/OWNER_EXCEPTION_RCA_2026-11-08.md`, which lists the six grid failures and the obligations this build inherits.
6. `docs/build-contract/v6.8.6.5/AUDIT_FINDINGS_v6_8_6_5.md` (card A03) and Astra's roadmap in the same folder (R64-07).

**Precedence:** house rules, then this plan, then the reference documents.

## Why this build exists

v6.8.6.5 made TAI's knowledge inspectable. This build makes him **dependable enough to act**, which is what the first Hands pilot (booking Ty's Chicago parking) needs. Five prerequisites:

- **One voice in charge:** exactly one thing speaking at a time, and TAI's own voice heard first, not a fallback.
- **TAI yields to Ty:** background work gets out of the way the moment Ty speaks.
- **TAI remembers what he did:** what was approved, attempted, completed or left uncertain, durably.
- **Stable identities** for the people and accounts actions touch.
- **A Shelf that finds by meaning** and is honest about what "local" means.

Two smaller things ride along. Ty's two composer bugs and the grid's carry-forward failures get fixed, and the retired Qwen voice code comes out. Last and optional, a **Desk Lab** in Test Lab lets Ty start experimenting with Apple's hand tracking for the future projected workspace.

When it's done, Ty should be able to:
- start LocAI and hear Jean answer first, every time, even while TAI is busy;
- interrupt anything, with TAI stopping within a measured, bounded time;
- see a trustworthy record of everything TAI did;
- ask the Shelf a question in his own words;
- ask TAI about a contact;
- let TAI run one of his approved Shortcuts;
- open the Desk Lab and watch his hand joints tracked live.

## How to work

- **Git hygiene (house rule 14).**
  - Start every session with `git fetch origin`, then check out this build's branch and `git pull --ff-only`. Never work from a stale checkout.
  - The candidate is always the branch tip. Never ask Ty to check out a commit, and never push after naming a candidate.
- **Push at every gate and keep `RESUME.md` short.** Don't stop until an OWNER CHECKPOINT, or until you need something only Ty can do on the Mac.
- **Builder test budget.**
  - Run the quick lane only.
  - Note escalations in `RESUME.md`.
  - Ty triggers the one milestone run at the end. Read only the verdict and the names of failing files.
- **Fixtures, not real data,** until a checkpoint says otherwise. No paid provider calls.
- **Probe stages:** `ready-a` for Checkpoint A and `ready-b` for Checkpoint B. Each checkpoint ends with a VALID exact-SHA receipt.
- **If this plan and the code disagree,** take the safer reading, note it under "Questions for Ty," and keep going.
- **Cut line.** If usage runs short, Gate 6 (the Desk Lab) is cut first. After that, the parts of Gate 4 marked *(may slide)*. Gates 1, 2 and 5 are not cuttable.

## Gate 1 — One voice in charge, and TAI yields to Ty

The v6.8.6.5 RCA leaves this open. In a real conversation, `pocket:jean` was requested, the launcher reported `fallback: slow-first-audio`, and Apple spoke instead. The controlled readiness probe passed anyway, so readiness alone doesn't explain it.

**1a. Measure first, then fix.** Add a probe scenario that runs Astra's acceptance sequence on Ty's Mac with his selected voice:
1. cold start;
2. a warm reply;
3. a warm reply **while Qwen is generating the next sentence**. This must actually overlap: the probe starts speaking sentence 1 through Pocket while the same reply's sentence 2 is still streaming tokens from Qwen, and records the measured overlap. If the two didn't overlap, the step is reported as not exercised, not as passed;
4. a reply while a Shelf index job runs;
5. a worker failure;
6. Stop mid-reply;
7. a new reply within 1 s of Stop.

For each step, record:
- the selected voice and the engine that actually spoke;
- `warmAtEnqueue`;
- three separate timings: **time waiting for the worker** (enqueue to synthesis start), **synthesis time** (synthesis start to first audio chunk), and **playback-start time** (first chunk to audible playback in LocAI Voice);
- the fallback reason;
- whether any audio from a stopped reply played afterward.

**Pass criteria by step:**
- In the normal steps (1–4, 6 and 7), the selected voice speaks.
- In the intentional worker failure (step 5), Jean is *not* required. What's required is the correct fallback, with its reason recorded on the receipt.

**1b. The selected voice comes first.**
- **Prepare the selected voice (Jean) first, always.** A reliable first response matters more than instant voice switching.
- **Jean is Ty's chosen voice.** The resolver's saved choice already wins. Make sure every path, the probe included, reads that same effective voice.
- **Other voices are a measured option, not the default.** Measure each additional voice's load time and memory. Warm extra voices only opportunistically: after the selected voice is ready, while TAI is idle, and never during the contention investigation. Report the numbers so Ty can decide whether to warm all of them later.

**1c. Find the slow-first-audio cause.**
- **Leading suspect:** CPU contention. Pocket runs on the CPU while Qwen generates the reply.
- **Investigate, and report what the numbers show:**
  - Pocket's thread count (`torch.set_num_threads`) versus Qwen's load;
  - starting synthesis of the first sentence as soon as it's complete;
  - whether the 1,500 ms first-audio limit is counted from the right moment.
- **The fix must be proven by 1a's measurements.** Don't just raise the limit to hide the problem. If the honest answer is "Pocket's first audio under load is X ms," report it, and Ty sets the limit at Checkpoint A.

**1d. One playback owner.**
- At most one reply's audio plays at any moment.
- A fallback states its reason on the receipt.
- After Stop, no queued or late chunk from the stopped reply plays. This holds for Pocket, Apple, and a worker restart.

**1e. Background work yields mid-run (Astra).** Today the v6.8.6.5 priority layer favors interactive work *waiting in the queue*, but it doesn't interrupt background work already running. One example: an Apple summarization with a 15 s deadline.
- **When Ty speaks or types,** a running background summary or index step must cancel or yield at its next safe point, within a **bounded time** that the probe measures and reports. Don't promise "instantly." Atomic commits are never cut halfway, and stale results are discarded.
- **Confirm the underlying worker actually stops** or releases its resource (CPU, model, lock). It isn't enough for the browser to stop waiting while the worker keeps running.
- **Resume background work fairly** after the interaction ends, so it still finishes, without restarting completed work from scratch.
- **Use a heavier probe load:** chat plus TAI voice plus a large Shelf index plus a background summary at once. Report first text, first audio, cancel latency and queue wait at p50/p95.
- **Ty sets the regression budget at Checkpoint A** from these numbers.

## Gate 2 — TAI remembers what he did, and who he did it to

This is the core Hands prerequisite.

**2a. Durable action records (A03).** Read Astra's A03 card. Today, recording an action happens on a best-effort basis *after* it executes, so what happened and what's recorded can diverge. Fix that:
- **Write the intent first.** Before any consequential action runs, write a durable record: what was approved, the exact parameters, the approval identity, and the attempt time.
- **Then update it** to `completed` or `failed`. If the outcome can't be confirmed, for example after a timeout, record `uncertain` explicitly.
- **An unfinished attempt means uncertain.** A durable record that was attempted but never got an outcome written is treated as **uncertain** wherever it's read: on recovery, in TAI Activity, and by TAI. That covers a failed outcome write, a crash, or a lost tab. The record can't change itself after the fact; the reader's interpretation is what makes it uncertain.
- **Uncertain is never retried blindly.** The next step is to inspect, then ask Ty.
- **Failed writes are loud.** If the durable intent write fails, the action doesn't run. If the outcome write fails, Ty is told right away that the outcome is unrecorded.
- **Stable action IDs and duplicate suppression.** Each approved action gets a stable ID before it runs. A retry, a second tab, or a restart that presents the same action ID never executes it twice. It reads the existing record instead.
- **Recovery after restart is truthful:** nothing shows as done that wasn't confirmed.
- **Covers every existing consequential action:** calendar create and delete, reminders, sends, and Shortcuts runs (Gate 4).
- **Shown in TAI Activity** using the v6.8.6.4 building blocks.

**2b. Stable identities (R64-07).**
- **Mail.** Replace account *kind* (`icloud`/`gmail`) with real per-account identity. The allowlist names individual accounts, and message references survive account reordering. Make an explicit decision for multiple Gmail accounts, and test that reordering doesn't break references.
- **Contacts.** Contacts (Gate 4) use stable contact identifiers, never a name match.

**Done when:** fixtures cover a failed intent write, a crash between action and outcome (read back as uncertain), a timeout leading to `uncertain`, a restart recovery, the same action ID presented from two tabs and after a restart (it executes once), Mail account reordering, and a duplicate contact name.

### OWNER CHECKPOINT A

Ty pulls the branch, restarts LocAI, and runs `ready-a`. Then he:
1. talks with TAI normally, including stopping a long reply and asking again right away;
2. checks that TAI Activity shows the records from that session;
3. reviews the Gate 1 numbers and **sets the voice first-audio limit and the regression budget.**

## Gate 3 — Shelf: honest about local, and finds by meaning

**3a. A real "local only" check on macOS (Astra).** Today, network-volume rejection uses Linux filesystem identifiers and lets unrecognized Mac volumes through.
- **Classify volumes with macOS itself,** through Senses (for example, URL resource values for local and internal volumes, or `statfs` `MNT_LOCAL`).
- **Fail closed:** an unknown or network volume is refused with a clear reason.
- **Check at add time and at read time.**

**3b. Measure scale before adding anything.**
- **Measure the supported maximum first.** v6.8.6.5 set the Shelf's limit at 2,000 files. Report search latency and memory at 200 and 2,000 files.
- **10,000 files is a separate stress experiment.** It's labeled as a stress test in the report, and it **doesn't raise the product limit**. Only Ty can change the limit, from these numbers.
- If whole-collection scoring per query is too slow at the supported size, add a bounded index **before** meaning search, so a second full scan doesn't stack on top.

**3c. Meaning search, local and free.**
- **Use the same embedder as TAI's memory:** Apple's built-in NaturalLanguage embeddings, through the launcher. Nothing is downloaded, ever.
- **Hybrid search:** keep word search for names, IDs, dates and exact phrases, and combine the two result lists.
- **Index only changed content.** Each vector records its embedder model and version and its source revision, per the v6.8.6.5 rules.
- **If Apple's embedder is unavailable,** search falls back to words only and says so.
- **The new vector path keeps every v6.8.6.5 guarantee:**
  - revision checks before sending;
  - deletion and revocation removing results immediately;
  - source privacy restrictions carried through to answers.

  A vector from a stale revision, or from a revoked or deleted source, is never ranked or supplied.

**Relevance checks, not just "a match was found."** A small synthetic question set, with expected results, covering:
- **meaning-only matches:** a question whose answer uses none of the question's words;
- **exact matches:** a name, ID, date or exact phrase, where word search must win;
- **similar but wrong:** a passage that looks related but doesn't answer the question, which must rank below the right one;
- **no-answer questions:** nothing on the Shelf answers it, and TAI says so instead of citing the nearest passage.

Report hit rates for both modes (words only and hybrid) side by side.

**Done when:** fixtures cover a network volume, an unknown volume, a volume that disappears mid-index, the relevance set above, an embedder that's unavailable, incremental re-indexing after an edit, and a revoked or deleted source's vectors never appearing. The scale numbers are reported.

## Gate 4 — Useful workflow

**4a. Contacts reader (read-only).**
- Same pattern as Reminders: Contacts framework, via Senses.
- Uses stable identifiers (2b).
- TAI can answer "what's Sam's number" or "when's Mom's birthday."
- Respects the source privacy rules from v6.8.6.5.

**4b. Shortcuts as a TAI tool.** LocAI already has `ShortcutsRunner`.
- **Ty's allowlist:** TAI can list Ty's shortcuts, and Ty marks which ones TAI may run.
- **Approval is bound to what was reviewed.** It names the specific shortcut by its stable identifier, a fingerprint of its definition where macOS exposes it, and the inputs and effects that are permitted.
  - **A changed shortcut loses its trust.** If the definition changed after approval (detected by the fingerprint), the approval and any standing consent no longer apply, and TAI asks again.
  - **Where a change can't be reliably detected,** standing consent isn't offered. Every run needs a fresh approval showing the exact inputs. Record which shortcuts fall into this category.
  - **Inputs outside the approved set** need a fresh approval.
- **Records:** every run is recorded through 2a.
- **Output is untrusted data,** never instructions.

**4c. Local-only Mail summaries.**
- TAI can summarize one message, or a few, using only on-device models (Qwen or Apple's on-device model, never PCC or cloud).
- The summary inherits the Mail source's privacy restrictions.

**4d. *(may slide)* Trips and model-proposed creates.** These are reviewable proposals TAI drafts and Ty approves. Do them only if usage allows; otherwise they move to a later build.

## Gate 5 — Fixes, carry-forwards and cleanup

**5a. Composer: the slash menu opens only on `/`.**
- **The bug:** in both the full composer and Mini-TAI's composer (`LabComposer.tsx`), clicking into the field opens the "Choose a destination" list.
- **The rule:** it opens only when `/` is the first character typed, and closes when that `/` is deleted or Esc is pressed.

**5b. Mini-TAI's composer never gets stranded.** Navigating while the Mini composer is open can leave it separated from Mini-TAI at the new page. On navigation, the composer travels with Mini-TAI, or closes cleanly with its draft kept. It's never orphaned or mispositioned. Test navigation between at least three surfaces.

**5c. Grid carry-forwards (from the .5 RCA).**
- **`tai-void-composer` and `v684-tai-stage`:** capture the exact launcher calls, then replace the total-call counters with route-aware assertions that forbid actual sends, spends, mic starts and provider sessions. The privacy, no-spend and no-mic contract stays exactly as strong.
- **`tai-ambient`:** this is likely a real defect. Ambient listening stops at timeout, but `ledger.expiresAt('ambient-listening')` still returns a timestamp. Make expiry consistent: authorization denies it, raw status shows it expired, capture stops, and events are in order. Prove it with one targeted fixture. Not waived.
- **`app-root`:** re-run after the .5 release-notes correction, and confirm it passes.
- **#102, the two held vision tests:** re-examine them. Gate 6 touches the same camera code. Fix them if the cause is now clear; otherwise keep them held, with what's still unknown.

**5d. Retire the Qwen voice code, surgically.**
- **Remove:** the Qwen3-TTS backend, its panels, settings and widgets, and the tests that exist only for it. That includes the two Qwen saved-voice tests held for this build. Ty authorizes retiring those with the reason "feature removed."
- **Keep:** Qwen's reasoning and vision model and its worker, the shared playback path in LocAI Voice, Pocket, and the Apple fallback.
- **Migrate saved Qwen voice choices** to the effective-voice resolver (saved choice, then the manifest default).
- **Afterward, Ty runs** `bash locai-voice-setup.sh cleanup` to delete the Qwen voice models himself (house rule 5). Note it in `RESUME.md`.

**5e. Laya.** Remove the retired Decision Lab "Laya" code that nothing uses. Keep everything the current Governor uses. One isolated commit.

## Gate 6 — Desk Lab (optional; cut first)

A new **Test Lab subspace**, "Desk Lab," added as a header pill after Native capabilities (`TaiTuningWorkspace.tsx` areas and the Test Lab header). It's Ty's workbench for testing Apple's hand-pose detection, ahead of a future projected desk workspace. **It is not TAI watching.** TAI gets no access to it.

**Camera sources.** Any camera the Mac offers, including Ty's webcam and Desk View (iPhone) when connected; `ImageSources.swift` already discovers `.deskViewCamera`. A source picker built from the shared `Select`. If the selected camera disappears, say so; never silently switch (the TAI12 rule).

**Hand tracking.**
- **Engine:** Apple Vision's hand-pose detection (21 joints per hand, up to two hands), run in Senses on live frames.
- **Data:** Senses streams joint coordinates and confidences to the page at a capped rate, along with the analyzed frames themselves (downscaled for display, but the same frames Vision processed) for the live view.
- **Nothing is saved, nothing leaves the Mac, and nothing goes to any model.**

**What Ty sees**, built from the `Readout` and `Surface` blocks:
- **a live view of exactly what's being analyzed:** the camera frames Vision receives, after any crop or rotation, with the detected joints and hand outlines drawn on top in real time. A preview of the raw camera feed alone doesn't count, because Ty needs to see what the detector sees;
- a mirror toggle;
- frame rate, end-to-end delay, per-joint confidence, and CPU use.

**Gesture tests:** pinch, point and open palm. Each shows a live detected or not-detected state, with a sensitivity control, so Ty can learn what works and what doesn't.

**Compare mode:** the same short test run on two sources, with a numbers-only summary (frame rate, delay, detection rate and confidence per source). This lets Ty choose between the webcam and Desk View with data.

**Consent and lifecycle:**
- The camera turns on only when Ty presses Start, with a visible indicator.
- It turns off on Stop, on leaving the subspace, when the tab is hidden, or when the screen locks.
- It uses the existing camera permission. No new standing consent is created.

**Design:**
- It follows `docs/DESIGN_RULES.md` exactly: one layout top to bottom, glass surfaces with depth, and toggles, selects and readouts from the shared blocks. The lint check passes.
- Before-and-after screenshots go in the PR description, not in git.

**Done when:** fixtures cover start, stop, leaving the page, the camera disappearing, and two sources. The `ready-b` probe reports hand-tracking frame rate and delay for each available source on Ty's Mac.

## Gate 7 — Close

- **Make `BUILD_STATE.md` and `RESUME.md` true,** with the source SHA, exceptions, and migration and rollback notes.
- **Move gate reports to this build's folder** (house rule 12).
- **Set the app version** to 6.8.6.6 and write the release-notes entry.
- **Prepare `ready-b`,** name the branch tip as the candidate, and stop. Ty pulls, runs `ready-b`, triggers the milestone run, and decides the merge.

### OWNER CHECKPOINT B

Ty runs `ready-b`, then:
1. asks the Shelf a question in his own words;
2. asks TAI about a contact;
3. runs an approved Shortcut through TAI and checks its record;
4. checks the slash menu and Mini-TAI navigation;
5. opens the Desk Lab and tracks his hands on each available camera.

Then the merge decision, and he runs the voice cleanup script.

## Out of scope, on purpose

- **Hands:** its own small pilot plan right after this build, sized for booking the Chicago parking, on macOS 26, with Ty watching and approving at the pay step.
- **macOS 27.2:** a separate compatibility checkpoint after the trip, before Hands grows past the pilot.
- **Projector calibration and gesture control of anything:** the Desk Lab only observes.
- **TAI using the camera on his own.**
- **The remaining design sweep, the echo route, #88 Mac banners, App Intents,** and any new financial authority.

## Contradiction check (planner, before handoff)

- **Selected voice first vs. warming extra voices.** The selected voice always comes first. Extra voices are only warmed opportunistically after measurement, and never during the contention tests, so they can't confuse the diagnosis.
- **"Jean first" vs. the intentional worker failure.** The failure step requires a correct, recorded fallback, not Jean.
- **"Unfinished means uncertain" vs. records that can't change themselves.** Uncertainty is decided when the record is read, from the absence of an outcome, so no impossible write is needed.
- **Shelf stress test vs. the product limit.** 10,000 files is an experiment only. The 2,000-file limit stays until Ty changes it.
- **Shortcut standing consent vs. edited shortcuts.** A fingerprint mismatch voids trust. Shortcuts whose changes can't be detected never get standing consent.
- **Slow-first-audio fix vs. "don't hide failures."** The limit is set by Ty from measured numbers. Raising it without a measured cause doesn't count as a fix.
- **Background yields mid-run vs. data integrity.** Yield at safe points only; atomic commits are never cut, and stale results are discarded.
- **Action records vs. "don't block TAI."** A failed intent write blocks the action. That's the point. A failed outcome write marks the record `uncertain` and tells Ty; it never claims success.
- **Retiring Qwen voice tests vs. house rule 7.** The feature is removed, and Ty authorized it. Qwen reasoning and vision tests are untouched.
- **Desk Lab camera vs. house rules 1 and 6.** Owner-started, local only, nothing saved, no model access, and the existing camera permission. It reads and never acts.
- **The cut line vs. Hands prerequisites.** Only the Desk Lab and the *(may slide)* items can be cut. Everything Hands needs (Gates 1, 2 and 5) can't be.
- **Test rewrites (5c) vs. protected invariants.** The two counter tests keep their privacy, no-spend and no-mic protection. Only the measuring method changes, from total counts to route-aware checks.
