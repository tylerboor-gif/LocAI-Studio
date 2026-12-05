# Gate V (session 1): she shows what she is doing

Kickoff: [SESSION_1](SESSION_1.md), section "Gate V" (plan V1 to V3). Branch `claude/exciting-lovelace-bouhrn`.

**Nothing in this gate has run on the CI Mac yet.** The session's last push runs it. Gate V's push carries `[skip ci]`. Everything below was run in the container only. The Swift file was not compiled (no Swift on Linux).

Cost for Ty: $0; 0 private-cloud calls.

## Items

### V1: one working state

The plan said to extend `publishExecution`'s one mechanism. It is extended, not copied. In `src/utils/tai/hands/events.ts`, beside the one execution view and through the same listeners, there are now `beginWork`, `endWork`, `whileWorking`, `currentWork` and `settleExecution`. `currentWork()` is the working browser execution view first, else the newest job. It is null when nothing is working.

**The look.** `TaiCompanion` has a new `working` prop (`src/components/tai/TaiCompanion.tsx`). While she is otherwise at rest with the mic off, it turns her runtime to `processing`. That is the look of a turn's "doing": the purple core, not a new look. Listening, speaking, a turn of her own, scribing and a simulation keep their own look; the ambient-hot ring keeps its look and the core shows processing. The stage and Mini TIA are one scene, so both show it.
- Mini's doing line (`TaiDoingLine` in `src/components/TaiJobs.tsx`) falls back to the work caption when the job board has nothing open.
- `TaiAppHost.tsx` reads `currentWork` and passes it as `working`.

**What sets it:**
- "Ask TIA to gather the facts": `preparePacketFor` in `src/utils/tai/analyst/live.ts`. Ty said on 12-05 that this had no indicator. The whole run is working, and ends however it ends.
- Web lookups. They already published. Now a halt or an error between steps is settled to 'stopped' instead of left 'working': `lookUpTask`'s `finally` in `src/utils/tai/browser/webLookup.ts`, and on abort in `liveWeb.read` (in `analyst/live.ts`).
- Minutes: `src/utils/tai/scribe/scribeSession.ts`. "Taking minutes" while starting, scribing and stopping (the scribing look stays), then "Writing the minutes", which shows processing.
- A Hub job TIA started, while its phase is planning or working: `hubWorkLines` and `watchHubWork` in `src/utils/tai/controls/taiHub.ts`, started in `registerTaiHub` in `src/utils/tai/controls/hostApp.ts`.
- The sleep pass, with practice in it: new `src/utils/tai/sleep/sleepWork.ts`, mounted by `TaiAppHost`. Practice is a step of the pass, and the pass runs in the launcher. So "when the page is open" means polling. The page asks `sleepStatus` every 20 s while it is visible. The first ask waits 30 s, because TIA appearing reads nothing from the launcher.
- Mail, reminder, contact and calendar reads: `src/utils/tai/capabilities/dispatch.ts`, around the executor only. A refused read, or one waiting for approval, never shows.
- "Save this": `src/utils/tai/save/saveThis.ts`.

**What still does not set it:**
- Work in the launcher with the page closed. The page cannot see it.
- The in-turn job board's own jobs. They already show in the doing line.
- A turn's own reads. They already show the turn's processing.

**Corrections to the pointers in the kickoff and plan:**
- `taiHub.ts:54` was `setTaiHubHost`. The start executor is further down.
- `deliveryBus` live in `src/components/tai/`.
- The sleep pass and practice run in the launcher, so the page polls.

### V2: two neurons

**Placement.** `src/components/tai/taiModel.ts` has `CHANGES_MIN_HOPS = 3`, `changesCandidates` and `pickChangesNode` (which reuses `hopDistances`). The ideas neuron stays as before, warm. The changes neuron is `#7fe3ff`. In `taiScene.ts` its place is chosen once per page load as a direction (module state). Each build takes the eligible node nearest that direction, so a quality rebuild keeps its place. The test measured at least 0.97 agreement across tiers.

**Each neuron has:**
- Its own glow, steady under reduced motion.
- Its own pulse and ripple when its items change, none under reduced motion.
- Its own count and label.

Both are drawn on the stage and in Mini's orb. In Mini (compact) they are smaller and dimmer behind.

**The bus.** `src/components/tai/deliveryBus.ts` has one per-kind bus (`setOpenNode`, `openNodeState`, `publishOpenNode`, `openNodeAt`, `clearOpenNode`). It replaces the ideas-only API.

**The delivery layer.** `src/components/TaiDelivery.tsx` has two node buttons, `data-tai-open-node="ideas|changes"`. Changes means the sleep-pass changes plus finished jobs.
- Clicking a node opens the drawer on that node's list. A second click closes it.
- "What's waiting" (typed) opens everything.

**Mini, choice A:**
- The 3 o'clock pill is removed. `waiting.ts` now says "It's on the lit nodes in my network." The mock-up source is `docs/reference/tia-design/mini-nodes.dc.html`.
- Labels show only on hover, focus or click.
- Each node has a 32 px hit area that follows the neuron.
- A node behind the orb is dimmed.
- When her network draws nothing (no WebGL), the nodes sit at 2 and 4 o'clock on the rim. That is the mock-up's B, as a fallback only.

### V3: probes

**`notify-0`.** One LocAI native app asks for notification permission and posts one local notification.
- App: a new module `notify` in LocAI Senses, `scripts/tai-native/Senses/NotifyModule.swift`. It has a status call and a post call, with fixed text, through `UNUserNotificationCenter`. It is registered in `SensesModules.swift`.
- Linux twin: `scripts/tai-native/fixture-senses.mjs` (and one line in `fixture-broker.mjs`).
- Probe: `scripts/probe/probes/notify.mjs`. Stage `notify-0` in `scripts/probe/probe-list.json`. A section in `docs/PROBE_KIT.md`.
- **Why Senses.** It already asks macOS for permissions and has its own bundle id (`local.locai.senses`). It is signed with LocAI's free local identity or ad hoc, never Developer ID. So the probe is exactly the test of "no paid developer account".
- **Not compiled here.** The CI Mac's native build step compiles it at the session's last push.
- **Risk named.** UN notifications from an ad hoc signed agent app (LSUIElement, no AppKit run loop) are unproven until Ty runs it. Senses uses the broker's main-queue loop. The failure codes say which part failed.

**`turn-1` with the Smart Turn trial.** A mapping agent checked that every import, route and op name the trial uses exists at this tip. `scripts/turn-trial.test.mjs` and `scripts/probe/turn-1.test.mjs`: 26 pass, 1 skipped (it needs `swiftc`). Ty's exact steps are in `RESUME.md` and the `turn-1` section of `docs/PROBE_KIT.md`.

**Gap.** The recorder is fed only when LocAI Voice's input is 16 kHz mono. If the clip folder is empty after the stage, look there first.

## Fixed tests

Rule 19 rewrites, rows in `docs/TEST_DISPOSITION.md`:
- `tests/mounted-ui/v6882-gate-e-delivery.tsx`: the pill and `data-tai-open-node` pins are rewritten for the two nodes. Two claim ids are retired for their replacements.
- `tests/mounted-ui/v6882-ui-notes.tsx`: moved to the per-kind bus. The theme-token rule targets `.tai-open-node`.
- `tests/live-session/tai-native-broker.ts`: one line. The senses manifest gains `notify`.

New:
- `tests/live-session/v6886-gate-v-working.ts`: V1, the working state and each place that sets it.
- `tests/mounted-ui/v6886-gate-v-nodes.tsx`: V2, placement at every quality tier, the bus, the two nodes, Mini's doing line, and the `working` prop.
- `scripts/probe/notify-0.test.mjs`: V3, 13 of 13.

## Tests run

In the container only:
- The three new tests and the rewritten ones all pass.
- `npx tsc -b`: clean. `node scripts/preflight.mjs`: exits 0. Swift-only tests NOT RUN.

## Done when

Each point of the kickoff is met:
- **V1, one mechanism, no second; the stage and Mini show the "doing" look; it ends with the work.** Met. `hands/events.ts`, `TaiCompanion.tsx`, `TaiJobs.tsx`; `v6886-gate-v-working.ts` and `v6886-gate-v-nodes.tsx`.
- **V1, set for every named job, and what does not set it said.** Met, above. "Gather the facts" is added, as Ty asked on 12-05.
- **V2, ideas neuron unchanged; changes neuron placed once per load, 3 or more hops away, kept through a rebuild.** Met. `taiModel.ts`, `taiScene.ts`.
- **V2, own glow, colour, pulse, label and count; a click opens that node's list; reduced motion.** Met. `taiScene.ts`, `deliveryBus.ts`, `TaiDelivery.tsx`.
- **V2, Mini choice A; mock-up source saved; pinned tests rewritten.** Met. `TaiDelivery.tsx`, `78-ui-blocks.css`, `docs/reference/tia-design/`, and the rewrites above.
- **V3, `notify-0` built; app named and why; blocker named.** Built, not run, not compiled here.
- **V3, `turn-1` trial confirmed at this tip; steps written.** Met. `RESUME.md`, `PROBE_KIT.md`.

## Questions for Ty

Each has the builder's default. Nothing waited on them.
- Q1: the working look is the turn's processing (purple) look, not a new one. Default: as built, per the plan's "the same look".
- Q2: Mini's fallback nodes sit at 2 and 4 o'clock when WebGL is off. Default: as built.
- Q3: a Hub job's working look lasts the whole planning or working phase, which can be long. Default: as built. Ty asked for it while the job runs.

## Not proven

- Everything on Ty's Mac: the two orbs, the working look, and the banner.
- The Swift compile, until the CI Mac's run at the session's last push.
- Whether macOS lets an ad hoc signed Senses post a notification. `notify-0` is the test.
