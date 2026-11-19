# v6.8.8 U1, part 1: TAI's own screens, five fixes

**Status.** Built on the branch `claude/zealous-lamport-joay5y`, builder session. The commit is the branch tip, named in the session report. Checked on Linux only. This is not owner-Mac acceptance, and it is not released. The owner check at the end is still to be run.

**Scope.** TAI's own screens only. Not touched: `src/utils/hub.ts` (only read), Desk Lab, Senses, and TAI's turn decision (one word list in `taiHub.ts` is noted under item 2).

## Items 1 to 5

### 1. Mini TAI said "Simulation · completed" and "Stop simulation" during real work
- **Cause.** `src/components/tai/TaiCompanion.tsx` built its status line and its Stop button from the `hands` prop whenever it existed. The host (`TaiAppHost.tsx`) passes it whenever a Hands task exists. `handsPresence()` in `src/utils/tai/hands/pilot.ts` returns any started task, finished ones included, and `nativeExecution.ts` keeps its last view. So a finished simulation kept the spot.
- **Fix.** `TaiCompanion` shows the simulation line and Stop only while a simulation is running (preparing, observing, planning, acting, verifying, or awaiting owner approval mid-run: `HANDS_LIVE`). Otherwise the spot shows a new `doing` prop. The host passes `<TaiDoingLine />` (`src/components/TaiJobs.tsx`): one short line built by `doingNow()` from TAI's existing job board (`src/utils/tai/jobs/queue.ts`). Order: a lookup a turn is waiting on, then a running job, then a Hub job waiting on Ty, then a queued job. Format "Title · state", plus "· N more". A long line ends with an ellipsis and the full text is in the tooltip (`src/styles/90-v688-u1.css`, imported in `src/index.css`). No new state or machinery.
- **Files.** `TaiCompanion.tsx`, `TaiAppHost.tsx`, `TaiJobs.tsx`, `src/styles/90-v688-u1.css`, `src/index.css`.
- **Test.** `tests/mounted-ui/v688-u1.tsx`: `v688.u1.doing_line_reads_tais_board`, `v688.u1.mini_shows_simulation_only_while_it_runs`.

### 2. An accepted, rejected or stopped Hub job stayed under "What TAI is working on" until a restart
- **Cause.** Today's `TaiJobs` drew every row on TAI's board, ended ones too (Gate 8's design; Gate 0b fixed only the restart case). A second cause: a REJECTED job (`hub.ts` `ownerReject` sets status done, objectiveDisposition rejected) read in TAI's view (`src/utils/tai/controls/taiHub.ts` `taiHubView`) as the Hub's "complete". It became "Waiting on you: the crew has finished its tasks…" and its row never ended.
- **Fix.** `TaiJobs` on Today hides Hub rows that ended (done or cancelled). TAI Activity › Actions › Activity history renders `<TaiJobs history />`, which still lists them with the result card (until a restart, as before Gate 0b; the Hub always keeps the job). `taiHubView` now returns phase `rejected`, state `cancelled`, line "Rejected by you." for a rejected job.
- **Knock-on, kept minimal, for the later session that owns TAI's turns.** In `taiHub.ts`: the `PHASE_WORDS` table (the fact line the turn's routing model reads) gains "rejected by the owner" (the type requires an entry; before, a rejected job was described there as "has a result, waiting for the owner's decision", which was false). `reportOn` gains a `rejected` case ("... has ended: you rejected the result."). `hubFactLine` ages rejected jobs out after 6 hours, like accepted and stopped ones.
- **Unchanged.** A job of TAI's own that Ty cancels stays on Today as Cancelled. Only Hub jobs were in Ty's decision.
- **Files.** `TaiJobs.tsx`, `TaiActionsWorkspace.tsx`, `src/utils/tai/controls/taiHub.ts`.
- **Test.** `tests/mounted-ui/v688-u1.tsx`: `v688.u1.ended_hub_jobs_leave_today_at_once`. `tests/hub-execution/v688-u1.ts`: `v688.u1.a_rejected_hub_job_ends_on_tais_side` (real start, Go, run, then `hub.ownerReject`; with the `taiHub` fix removed it fails).

### 3. "Said by your automations" was in TAI Activity, and the Vision fold showed again under Automations
- **Cause.** `TaiActionsWorkspace` rendered `TaiTriggerSaid`. `TaiAppHost.tsx` passed `capabilities={<><TaiCapabilitiesWorkspace />{Vision fold}</>}`, so the Vision fold was added after the whole workspace and shown under every sub-area (Discover, Automations, Shelf).
- **Fix.** `TaiTriggerSaid` is now a board panel ("said") inside `TaiTriggersPanel` (What TAI can do › Automations), shown when there is something said. It reads the panel's own view (one read loop). It is removed from `TaiActionsWorkspace`. `TaiCapabilitiesWorkspace` takes a `vision` prop and shows it only on Discover capabilities (the main space). It is also gone from Shelf, which had the same duplicate.
- **Files.** `TaiTriggersPanel.tsx`, `TaiActionsWorkspace.tsx`, `TaiCapabilitiesWorkspace.tsx`, `TaiAppHost.tsx`.
- **Test.** `tests/mounted-ui/v688-u1.tsx`: `v688.u1.said_moves_to_automations_and_vision_once`.

### 4. Apple Cloud: two switches in two styles
- **Cause.** `src/components/TaiCloudLanes.tsx` `AppleCloudSettings` drew "Apple Cloud" with the older `CapabilitySwitch` (inline-styled) and "Let TAI use Apple's private cloud when he needs to" with the shared `Toggle`.
- **Fix.** One shared `Segmented` control (a radiogroup, house style, no dropdown) labelled "Use Apple Cloud": Off; When I say "think harder"; When TAI decides. Same stored settings. Off = `appleCloud` false (`autoEscalate` left as Ty had it). Think harder = `appleCloud` true, `autoEscalate` false. TAI decides = both true. Reading back: not `appleCloud` is Off; `appleCloud` and `autoEscalate` is TAI decides; else think harder (the same reading the old second switch used). One line of help per choice.
- **Files.** `TaiCloudLanes.tsx`.
- **Test.** `tests/mounted-ui/v688-u1.tsx`: `v688.u1.apple_cloud_is_one_three_way_choice`.

### 5. Older-style switches on these panels are now the shared Toggle
Same stored settings, same data attributes.
- MacGPT "Share memory and what TAI has seen with MacGPT" (`TaiCloudLanes.tsx`, was `CapabilitySwitch`).
- What TAI can do: "Let TAI decide", "Zero-egress", and each capability row's switch (`TaiCapabilitiesView.tsx`, were raw checkboxes in a `gp-switch` label). `scripts/design-rules-allowlist.json` shrank: the 3 grandfathered checkboxes in `TaiCapabilitiesView.tsx` are gone.
- **Not changed, and why.** Calm motion and Show horizon (`CapabilitySwitch` in TaiCompanion's full-stage graphics settings), Rehearsal sessions (TaiAppHost, TAI Voice engines), Ambient listening and Hey Ty (model settings rail) are on other panels than these five items.
- **Test.** `tests/mounted-ui/v688-u1.tsx`: `v688.u1.old_switches_are_the_shared_toggle`.

## Tests

New, registered in `V688_REGRESSIONS` (`src/utils/bench/suites.ts`), claims declared in `src/utils/bench/planIntent.ts`:
- `tests/mounted-ui/v688-u1.tsx` (6 proofs, named above). Claims: `v688.u1.mini_says_what_tai_is_doing`, `v688.u1.ended_hub_jobs_leave_today`, `v688.u1.said_in_automations`, `v688.u1.apple_cloud_three_way`, `v688.u1.current_toggles`.
- `tests/hub-execution/v688-u1.ts` (`v688.u1.a_rejected_hub_job_ends_on_tais_side`). Claim: `v688.u1.ended_hub_jobs_leave_today`.

Gate 0 and Gate 0b added no rows to `docs/TEST_DISPOSITION.md` or `scripts/quick-lane-data.json`, so none were added.

Changed, updated to Ty's decisions, none weakened:
- `tests/mounted-ui/v6875-gate8.tsx`: an accepted Hub row leaves Today and is checked, with its result card, in the history view; the Hub capability switch is read as the shared Toggle button.
- `tests/mounted-ui/v6862-capability-surfaces.tsx`: switches clicked as Toggle buttons.
- `tests/live-session/v6863-r2-corrections.tsx`: Apple Cloud is one three-way radiogroup with no Apple Cloud switches; Ambient listening is still the last switch, beneath it.
- `tests/mounted-ui/v6873-automation-builder.tsx`: sourceRef wording only.

## Test results

Builder's results (Linux): see the session report. Facts so far:
- Typecheck: pass.
- Touched tests pass: `v688-u1.tsx`, `v688-u1.ts`, `v6875-gate8.tsx`, `v6862-capability-surfaces.tsx`, `v6863-r2-corrections.tsx`, `v688-gate0b.ts`, `v688-gate0.ts`, `v6873-automation-builder.tsx`, `v6874-today.tsx`, `v6874-jobs-board.tsx`, `v687-hands-activity.tsx`, `tai-model-cards.tsx`, `tai-companion.tsx`, `tai-vision-evidence.tsx`, `tai-rail-rehome.tsx`.
- `tests/hub-execution/v6875-gate8.ts` fails the known way (in `KNOWN_FAILING`: "timed out waiting for the Hub stopped planning at its limit").
- Preflight: exit 0, `PREFLIGHT_METADATA_PASS`. Boot check and pre-push lane: to be filled in by the builder in the session report.

## Not verified

Anything on the Mac. The look in light and dark.

## Owner check

Free, about 4 minutes, VM off.
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin; quit and restart LocAI.
2. Mini TAI (bottom-right orb) on any page while TAI does something (ask him to look something up, or start a Hub job): the line under him names that work. No "Simulation · completed" and no "Stop simulation" unless TAI › Activity › Parking simulation is running.
3. TAI › Today › What TAI is working on: accept, reject or stop a Hub job TAI started (Hub › Mission Control › that job). It leaves the list at once. TAI › Activity › Actions › Activity history still shows it.
4. TAI › What TAI can do › Automations: "Said by your automations" is there (once a Say automation has run) and no Vision fold below. TAI › What TAI can do › Discover capabilities: the Vision fold, once. TAI › Activity: no "Said by your automations".
5. TAI's settings rail on a local model card (Qwen + Apple, Apple Intelligence or Qwen) › Apple Cloud: one three-way control, Off / When I say "think harder" / When TAI decides, showing what you had set. Same rail on MacGPT's card, and TAI › What TAI can do (Let TAI decide, Zero-egress, each capability): the round On/Off toggle.

## Questions for Ty

- (a) Activity history keeps an ended Hub job only until LocAI restarts (the board is rebuilt from the Hub at boot and Gate 0b leaves ended jobs off it); the Hub keeps it always. Is that enough, or should Activity history keep a record across restarts?
- (b) A job of TAI's own that you cancel still shows on Today as Cancelled. Should it leave at once too?
