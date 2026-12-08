# v6.8.8.6 "Errand": session 1 kickoff (Ty, 2026-12-05)

Saved as written. The build's plan is [PLAN.md](PLAN.md) (locked by Ty, 2026-12-05).

---

Start LocAI v6.8.8.6 "Errand" from `main` (`fbb8d939`, v6.8.8.5). Work on the branch this session gives you.
Read `docs/HOUSE_RULES.md`, `docs/DESIGN_RULES.md`, `docs/reference/tia-design/README.md` and `https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.5/CLOSEOUT.md` ("Carried"). Create `docs/build-contract/v6.8.8.6/`, save this message there as `SESSION_1.md`, write RESUME.md and BUILD_STATE.md for the new build, and push (`[skip ci]`).
The build's aim (Ty): TIA and her functions optimized and poised to complete a real parking booking. This session is what he sees first: a CI lane he can trust, her settings rail in his order, and her showing what she is doing. *Additional user clarification*: The requested 'working' visual state refers to when she is searching info for the new model intake when 'Ask TIA to gather the facts' (previously no visual indicator of her working).
How you work, all session:

* You write code. Sonnet agents map code, write and run tests, register them, write the gate reports and read CI.
* Push at the end of every gate. Gate 0, R and V pushes carry `[skip ci]`; the session's last push does not, so the CI Mac runs once, at the end.
* Inside a gate: typecheck and only the tests of the code that gate touched. No full selection in the container.
* Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole. No word lists, no baked replies. Never merge, never dispatch the grid, never integrate a model by hand.
* Made-up data only. Nothing on Ty's Mac; the CI VM is the one exception.
* A test pinned to code you replace is retired or rewritten in the same gate (rule 19), with its row in `docs/TEST_DISPOSITION.md`.
* If something below is wrong when you read the code, stop that item, say what you found in the gate report, and carry on with the rest. Questions for Ty go in the report with your default; do not wait on them.

## Gate 0: a CI lane that can be trusted

What happened on 12-04 (the GPT-6.2 Sol and Astra Hub job, branch `locai/job-job_mx9fic89_l0dw`):

* Run 47425541068 went green on a commit where `tests/exact-models/frontier-contracts.ts` was failing. The lane plans from the branch's last green commit, else from the push's "before" commit (`scripts/probe/probes/ci-quick-lane.mjs:20-31`), so a test that failed on the push before was not re-run when the repair did not touch its files.
* Four tests used `gpt-6.2-sol` or `gpt-6.2-astra` as a made-up unknown model and broke when those became real (fixed at the close by renaming the fixtures; run 47450824830). The job's own lane never selected them: they name the id as text and do not import the record.
* Run 47426986154, attempt 1: the probe step printed "quick lane shard 3 of 3 ended" and then nothing for 37 minutes.
* The CI Mac warned of under 8 GiB free.

Build:

1. On any branch, the lane also runs every test file that failed in that branch's most recent finished sandbox run, whatever the new push changed.
2. When a model record file changes (`src/data/exactModelContracts.ts`, `src/data/geminiArgonContract.ts`, `src/data/generativeModelContracts.ts`), the lane also runs every test whose source names a model id that the change adds or edits.
3. `tests/exact-models/frontier-contracts.ts`: remove the count of records; keep the by-name requirements.
4. Sweep the tests for any real, listed model id used as an "unknown" or "not yet wired" example and move each to a fixture id. List what you changed.
5. Name what the probe step does after the last shard ends, give that part its own deadline and its own line in the log, and say in GATE_0.md what most likely hung.
6. The lane frees its own old caches on the CI Mac before it starts and prints the free space.
7. Report only: for run 47444777502 (a ten-line change to one data file), list the slowest files the lane chose and why each was chosen. Propose a rule to Ty; change nothing on this item.

Done when: a fixture shows item 1 and item 2 each selecting a test the old plan skipped. Push Gate 0.

## Gate R: her settings rail, in Ty's order

Ty, 12-05: move the selected model's parameters above the "macOS recognizes and speaks on this Mac…" text; Brains sits below that text and above the tools; "Model tools" and "Tools" become one section ("that seems like a really silly UI choice to have them separate and redundant like that. No more of those silly choices, please."). "No strays, no orphaned text, no unformatted ugly settings."
The rail for every brain card, top to bottom:

1. Working mode
2. Conversation style
3. The brain cards
4. The selected model's parameters
5. The cost line and the "macOS recognizes and speaks…" text
6. "Conversations and history · Activity"
7. Brains (Local brain, Deep brain), then "How TIA is set up"
8. Tools: one section holding what "Model tools" and "Tools" hold today
9. Wake phrases, Shortcuts, Readiness, session usage, as now

Starting points: `src/components/TaiModelSettings.tsx` (the card at `:31`, "Model tools" `:47`, "Brains" `:112`), `src/components/tai/TaiConversation.tsx:369` (the cost line and text), `src/utils/tai/modelConfig.ts:88-98` (card subtexts), `src/components/TaiAppHost.tsx`.
Also:

* The cards say "Apple voice". Her voice is her saved Pocket voice, with an Apple voice only as the stand-in she may use while Pocket warms. Make each card's voice line true to the voice that will speak.
* Every line of help text sits under the control it explains. Nothing floats between sections.
* The rail's three caret folds (`TaiAppHost` in `scripts/design-rules-allowlist.json`, `tiaFolds`) go: detail opens on demand. Lower the allowlist count.
* Controls use the shared blocks; a toggle sits beside its label.
* Change no behaviour: every setting keeps its stored key and its effect.

Done when: the order above holds for each card (Apple Intelligence, Qwen, Apple + Private Cloud, MacGPT, Grok Realtime, both Gemini Live cards, Notes only) in a mounted test. Push Gate R. Ty comments on the live rail before it is extended to a paid card in v6.8.8.7; build nothing for that card now.

## Gate V: she shows what she is doing

V1. One working state. Ty, 12-02: "TIA should show her 'working' visual state when she is doing a job like this."

* Today `publishExecution` with `state: 'working'` (`src/utils/tai/hands/events.ts:61-68`) is set by web lookups (`browser/webLookup.ts:238`) and the model-facts run (`analyst/live.ts:105, 126`), and shows only as a line on Mini TIA (`TaiAppHost.tsx:212`). The stage has no such state (`horizonBus.ts:12`). During a turn she already shows a "doing" look (`floor/turnFloor.ts`).
* Extend that one mechanism; add no second. While an execution is working, the stage and Mini TIA show the same look she shows for "doing" in a turn, and it ends when the work does (done or stopped).
* Set it for: taking minutes (`scribe/scribeSession.ts:144`), a Hub job she started while it runs (`controls/taiHub.ts:54`), practice and the sleep pass when the page is open, mail, reminder, contact and calendar reads (`senses/readers.ts:261-275`), and "save this" (`save/saveThis.ts:64`).
* Say in GATE_V.md what the look is and anything that still does not set it.

V2. Ideas and changes on separate nodes. Mock-up for Mini TIA: `https://claude.ai/artifact/Tk39ft9dgx4cG6fVv8as2h` (its source goes into `docs/reference/tia-design/` in this gate).

* Today: one neuron (`src/components/tai/taiScene.ts:156-158`, drawn at `:528-549`, big stage only), one bus state (`deliveryBus.ts:246-261`), one pill and one count for changes, ideas and finished jobs (`TaiDelivery.tsx:54-61, 161-171`), placed at `:118-131, 182-193`, drawn at `:221-230`, styled in `src/styles/78-ui-blocks.css:607-629`.
* The ideas neuron stays as it is, in its warm colour.
* A second neuron carries changes (overnight changes and finished jobs). Ty: its place "should be randomized… just not right next to the existing neuron". Choose it once per page load among nodes with edges: not the ideas neuron, not one of its neighbours, not two hops away. It keeps its place through a quality rebuild.
* Its own glow, colour `#7fe3ff`, its own pulse when its count changes, its own label, and its own count. Clicking a node opens the drawer on that node's list.
* Mini TIA: choice A. The same two neurons are drawn in the small orb (lift the big-stage-only condition at `taiScene.ts:530` for both, at a size that suits 150 px). No label shows until the node is hovered, focused or clicked. A node behind the orb dims. Each has a 32 px hit area that follows it. The fixed pill at 3 o'clock goes. (If Ty writes B here: two fixed points on the rim at 2 and 4 o'clock, the same label rule, no neurons in the small orb.)
* Reduced motion: glows hold steady, no pulses.
* Rewrite the tests pinned to `data-tai-open-node` and `data-tai-open-pill`.

V3. Two probes for later sessions (built now, run by Ty at the end).

* `notify-0`: one LocAI native app asks for notification permission and posts one local notification; the receipt records the permission state and whether the post was accepted. No paid developer account may be assumed. Say which app you used and why. If it cannot work, say what blocks it.
* `turn-1` with the Smart Turn trial on: confirm the trial still runs at this tip (`scripts/turn-trial.mjs`, `scripts/turn-setup.mjs`, `Voice/TurnTrial.swift`) and write Ty's exact steps.

Push Gate V.

## End of the session

1. Sonnet: run the touched tests and the quick lane once in the container's allowed way, register the new tests (`suites.ts`, `planIntent.ts`, `TEST_DISPOSITION.md`), write GATE_0.md, GATE_R.md, GATE_V.md.
2. Rewrite RESUME.md and BUILD_STATE.md. Push without `[skip ci]` and read the CI Mac's run. Fix what is yours; report what is not.
3. RESUME.md opens with Ty's steps, in order, each with its minutes and its private-cloud calls:
   * pull and restart (say whether `npm install` is needed);
   * `turn-1` with the Smart Turn trial on, at his normal microphone gain: tell him not to change any setting first;
   * `notify-0`;
   * what to look at on the rail and on both orbs, as a short list. List nothing else. A probe with no changed code behind it does not belong.
4. Stop. Session 2 is a new session.
