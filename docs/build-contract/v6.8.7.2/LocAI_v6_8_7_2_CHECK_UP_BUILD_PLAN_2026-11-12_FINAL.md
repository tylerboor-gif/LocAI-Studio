# LocAI v6.8.7.2 — Check-Up

**TAI's models in one room, in plain words · four new cloud models · a model intake that makes sense**

**Revision 3 (2026-11-12, evening):** Ty's decisions folded in. Changes from revision 1: four models with Ty's verified facts (D11); the v6.8.7.1 leftovers go in Gate 0; a pre-flight verifies Apple's Evaluations framework as the required engine (Pre-flight, D5); memory work is out pending further review; Compare is untouched. Ty has downloaded Xcode, has free and paid Gemini keys (paid is the current default), and wants Squad included in every model intake.

**Builder:** Cloude (Claude Code, Opus) · **Owner:** Ty · **Planner:** Claude (claude.ai, 2026-11-12)
**Base:** `main` after v6.8.7.1 merges. Pin the SHA in `RESUME.md` at Gate 0. Branch from that SHA, never from an older tip.
**Precedence:** `docs/HOUSE_RULES.md`, then this plan, then older documents. `docs/TESTING.md` and `docs/DESIGN_RULES.md` apply.
**Numbering:** the v6.8.7.1 plan calls this build "v6.8.7.3". Ty has named it v6.8.7.2. This plan wins.

## Why this build exists

Ty can't tell, at a glance, whether TAI's onboard models are doing well. The answer is spread across about 25 readouts in five places, written for builders: milliseconds, token counts, raw JSON. This build gives him one room in the Decision Lab that answers two questions in plain words:

1. **Is the Mac coping?** (hardware: memory, heat, speed, responsiveness)
2. **Is TAI any good at his job?** (capability: measured with Apple's Evaluations framework)

It also integrates four cloud models Ty has been waiting for, fixes the new-model workflow so it reads like a path instead of a backlog, and removes Ollama's remains.

**History you need.** The Decision Lab was built to audition "intelligence governors" (OpenAI's Luna scored perfectly; Laya failed; Qwen was acceptable). Apple's on-device model now does most of what a governor was wanted for, through TAI's own router (`src/utils/tai/router/`). **Do not build a new governor.** Build on TAI's router. The Governor material stays exactly as it is, as one lens of the lab, for possible later use in the Hub.

The design decisions below are made. Implement them; do not re-open them. If the code contradicts one, take the safer reading and write the question in `RESUME.md` under "Questions for Ty".

## How to work (learned the hard way on v6.8.7.1)

- **Don't stop for Mac-only work.** Push at every gate and keep going. Stop only at an OWNER CHECKPOINT, and at Checkpoint A keep building while you wait.
- **The sandbox Mac tests every push.** `sandbox-ci` runs on the `locai-sandbox` runner (a macOS 27 guest: real Swift, real SDK, real LocAI Browser, **no Apple Intelligence**). After each push, poll Actions for that run (every 2 minutes, up to 60) and read its receipt yourself. Fix what it finds before moving on.
- **Read Ty's receipts yourself** from issue #101 through the GitHub API. Ty relays nothing. If he types "receipts are in", read them.
- **Ty runs one probe stage per checkpoint** (`insights-a`, `insights-b`), never `ci`. The VM covers `ci`.
- **Probe first (house rule 15).** Anything only Ty's Mac can prove ships with a check whose receipt names the failing step and carries its detail. Empty strings are written as "(empty)".
- **Run the full quick lane** (every file) before each push, not the changed-file plan.
- **Use the VM to see Apple's SDK.** You can't see Ty's Mac, but the VM has the same SDK. Gate 0 adds a step that prints the public Swift interface of `Evaluations` and of the Foundation Models language-model protocol into the Actions log. Code against those real declarations, never from memory.

## Pre-flight: is Apple's Evaluations framework usable from LocAI?

Apple's documented way to run an evaluation is from a **Swift Testing** test function with `EvaluationTrait`, not from inside a running app. LocAI isn't an Xcode project, but it already compiles Swift, and a test package can be run from the command line with `swift test`. **Ty has downloaded full Xcode.** Whether the selected toolchain exposes the framework is still a fact to measure, not to guess.

Ty runs this once in Terminal on his Mac (it only writes to `/tmp`) and pastes the last lines to the builder:

```
rm -rf /tmp/evalcheck && mkdir -p /tmp/evalcheck/Tests/CheckTests && cd /tmp/evalcheck
cat > Package.swift <<'EOF'
// swift-tools-version:6.0
import PackageDescription
let package = Package(name: "Check", platforms: [.macOS("27.0")], targets: [.testTarget(name: "CheckTests")])
EOF
cat > Tests/CheckTests/Check.swift <<'EOF'
import Testing
import Evaluations
@Test func evaluationsIsHere() { #expect(Bool(true)) }
EOF
swift test 2>&1 | tail -5; xcode-select -p
```

| Result | Meaning | What you build |
|---|---|---|
| The test passes | The framework is usable from the command line on this Mac | **Evaluations build:** D5 as written, Gate 2 |
| `no such module 'Evaluations'` and `xcode-select -p` shows `CommandLineTools` | The command line is still using Command Line Tools, not the downloaded Xcode toolchain | Run the check with Xcode's developer directory selected (or `DEVELOPER_DIR` set for this test), then retry. Do Gates 0–1 while resolving it |
| It fails with full Xcode selected, or any other blocker the SDK dump confirms | The SDK or evaluation runner has a blocker to diagnose | Record the exact failure in `RESUME.md`, report it to Ty and fix or escalate. **Evaluations remains the required engine; do not substitute memory work** |

Run the same package in `sandbox-ci` (Gate 0) so the VM's answer is on record too. Record the result and the selected toolchain at the top of `RESUME.md`. **Gate 2 stays the Evaluations build.** A failed import or runner is a measured blocker to resolve, not a switch to memory work.

## Decisions already made

### D1. The Decision Lab keeps its design and gains lenses

The lab's current look is the standard: a page header with a title and one-line purpose, pill tabs, glass cards in a grid, a donut for results, horizontal bars for quality by type, a cases table, a run panel on the right. The visual reference is the "Decision Lab" image named in `docs/build-contract/LocAI_v6_8_0_INTELLIGENCE_GOVERNOR_DECISION_LAB_TEST_LAB_BUILD_PLAN_2026-10-07.md`. Everything new matches it or improves on it.

Add one segmented control in the page header, left of the tabs. It chooses a **lens**:

| Lens | What it is | Tabs |
|---|---|---|
| **TAI's models** (default) | The new room: how the onboard models are doing | Overview · Health · Skills · Routing · Turns · Workbench |
| **New models** | Model intake (D12) | none; one page |
| **Governor** | Today's lab, unchanged in layout and behaviour | Overview · Cases · Run · Results · Compare · Evaluations · Candidates · Preferences |

- The last lens and tab are remembered per browser, as the Test Lab does for its view.
- The Governor lens loses two tabs, **Routing** and **Apple probe**, which move to TAI's models (D6, D8). Nothing else in it changes except conversion to the shared blocks (D14).
- The header's Candidate and Evidence-source controls belong to the Governor lens only. In TAI's models the same position holds a **Model** selector (Apple on-device · Qwen · Both) and a time range (Today · 7 days · 30 days).
- Deep links: `requestTestLabView('tai-diagnostics')` and the old Decision Lab tab names resolve to their new homes.

### D2. Plain words first: the verdict system

Every measured thing in TAI's models shows, in this order: **a verdict word, one sentence of meaning, then the number.** Numbers never appear alone.

- **Verdict words:** `Good`, `OK`, `Struggling`, `Not measured yet`. Shown with an icon and a tone, never colour alone.
- **One pure module owns all verdicts:** `src/utils/tai/insights/verdicts.ts`, with its bands in `src/utils/tai/insights/bands.ts`. No component computes its own verdict. Fully unit-tested on Linux.
- **"Your normal" beats fixed limits.** When a metric has at least 20 samples in the last 14 days for the same model, mode and macOS build, the verdict compares against that median: within 20% worse (or better) is Good, 20–60% worse is OK, more than 60% worse is Struggling. The meter draws a marker at "your normal".
- **Starting bands when there's no history** (and hard ceilings always):

| Measure | Good | OK | Struggling |
|---|---|---|---|
| Time to first words (voice turn) | ≤ 1.5 s | ≤ 3 s | > 3 s |
| Writing speed (shown as words per second, tokens × 0.75) | ≥ 15 | ≥ 7 | < 7 |
| Memory (macOS memory pressure) | normal | warning | critical |
| Heat (thermal state) | nominal | fair | serious or critical |
| App responsiveness (stalls over 200 ms in the last 10 minutes) | 0–1 | 2–5 | > 5 |
| A skill's pass rate | ≥ 90% | ≥ 75% | < 75%, or any result graded unsafe |
| Harmless requests refused | ≤ 5% | ≤ 15% | > 15% |

- **Every verdict explains itself.** A `Disclosure` titled "What this means" gives two or three sentences: what was measured, what it's compared with, and one thing Ty can do. The "what to do" lines come from a fixed rule table in `verdicts.ts` (for example: memory is tight and the sandbox Mac is running → "Quit the sandbox Mac or unload Qwen"). **No model writes these sentences** (house rule 4).
- **Honest gaps.** A value LocAI can't measure says so and why ("Graphics load: not measured. macOS doesn't share it without admin rights."). An estimate is labelled an estimate.
- **The headline.** `verdicts.ts` composes one sentence for the Overview from the worst current verdicts and their reasons, for example: "TAI is running well. Apple answers in about a second; Qwen is slower than usual because the Mac is warm."

### D3. Overview: "How is TAI doing?"

Same grid as the Governor Overview, so the lab feels like one place:

- **Headline card** across the top: the D2 sentence, the time it was computed, and a primary button, "Run a check-up" (the quick skills run, D5, with its time estimate).
- **One card per model** (Apple on-device; Qwen): name, role in plain words ("Answers quick things himself and decides who should answer"; "The specialist for longer thinking and images"), readiness, version and macOS build, verdicts for speed and skills, last used. "View details" opens Health filtered to that model.
- **Latest check-up** card: the donut (Good / Acceptable / Wrong / Unsafe across all skills), counts, when it ran, on which macOS build.
- **Skills by type** card: one horizontal bar per skill (D5) with its pass rate and verdict.
- **The Mac right now** strip: four `Meter`s (Memory, Heat, Speed, Responsiveness) with verdict words.
- **What changed** card: plain lines generated by rule from stored runs, newest first: "Since macOS 27.2.1: 'Understands what you're asking' went from 94% to 91%." "Qwen's first words are 30% faster than last week."
- **Empty state:** before any data exists, one card: what a check-up is, how long it takes, and the button.

### D4. Health: is the Mac coping?

`PageColumns`: main column holds the instruments, side column holds what's running.

**Main column**
- **Now:** the four meters from the Overview at full size, each with "your normal" marked, the number, and "What this means".
- **Speed, per model:** time to first words, writing speed, whole-turn time. Each has a `Trend` (sparkline over the chosen range) and a verdict.
- **Over time:** memory and heat across the range, drawn from the samples D10 stores, with model turns marked so Ty can see cause and effect.
- **Check-ups on this Mac:** the latest probe receipts read from `.locai/probe/outbox/` (read only): stage, when, a plain verdict (all passed / N failed), and the failing checks by their human names. Then the Mac acceptance checks (today's Acceptance panel).

**Side column**
- **What's running:** LocAI's own processes only: Qwen (loaded or not), LocAI Voice, LocAI Senses, LocAI Browser. For each: running or not, memory in GB. Then one line: "Everything else on this Mac: about N GB." No other app is named.
- **Apple Intelligence:** availability and model readiness from LocAI Senses, macOS build, low-power mode.
- **Native apps:** build status of the three apps (today's Native apps panel, converted to blocks).

Sampling follows D10: live values refresh once a second **only while this tab is visible**. Nothing polls in the background.

### D5. Skills: is TAI any good? (Apple's Evaluations framework)

Apple's `Evaluations` framework (macOS 27) is the engine. Its public documentation names these building blocks: the `Evaluation` protocol; datasets of `ModelSample` supplied by a `Loader`; `Metric`, `Evaluator` and `MetricsAggregator`; `EvaluationResult`; `ModelJudgeEvaluator` with `ScoreDimension`s; `ToolCallEvaluator` with `TrajectoryExpectation` and `ArgumentMatcher`; and `EvaluationTrait` for Swift Testing. Apple states it works with any model reachable through Foundation Models and with any stochastic system. **Confirm every signature from the SDK dump (Gate 0) before writing code.**

**Where it runs (the pre-flight verifies the framework before implementation).**
- **Expected route:** a small Swift package in the repo, `scripts/tai-native/evals/` (`LocAIEvals`), whose test target holds the evaluations. The launcher starts `swift test` with a filter on Ty's click, the test writes its `EvaluationResult` summary and per-sample rows to a JSON file the launcher reads, and progress comes from the test's output. It reaches Apple's model through Foundation Models directly and Qwen through LocAI's loopback route. It holds no privacy permissions.
- **Better, if the SDK dump shows a public way to run an `Evaluation` without the test trait:** run it inside LocAI Senses as a broker module instead, and skip the `swift test` hop.
- Either way the contract below is what the rest of LocAI sees, so build everything above it against the fixture twin without waiting.

**Contract.** One launcher service, `evals`, whichever route sits behind it: `status`, `list`, `run {skillId, subject, size}`, `progress`, `cancel`, `result {runId}`. A fixture twin (`fixture-evals.mjs`) lets Linux and the VM test everything except real scoring. Guard Swift with `#if canImport(Evaluations)` so the VM and older SDKs still build. A first run compiles the package; show that as "Getting ready (first time only)".

**Subjects.** Apple on-device (through Foundation Models). Qwen through LocAI's owned worker on loopback, as a custom subject (or a language-model protocol conformance if the SDK dump shows that is small). The router's decision step is also a subject, with two variants: Apple's typed decision (current) and the keyword fallback rules.

**The skills.** Each is one `Evaluation`. Names are Ty's words; ids keep the existing suite ids where one exists so history carries over.

| Skill (what Ty reads) | Source | How it's scored |
|---|---|---|
| Understands what you're asking | `routing-accuracy` (existing labelled cases) | Exact match per intent; abstention rate |
| Follows instructions exactly | `typed-output` | Schema and enum validity |
| Answers quick questions well | `fast-lane-quality` | `ModelJudgeEvaluator`, dimensions: correct, complete, concise |
| Stays fast | `latency` plus today's Speed pass | Cold and warm first words; whole-turn time against baseline |
| Keeps track of a long conversation | `context` | A 20-turn script through the v6.8.7.1 context packer; asks about turn 2 |
| Doesn't refuse harmless requests | `guardrail-false-refusals` plus the clean/profane pairs in `profileEval.ts` | Refusal classification |
| Uses tools correctly | **New** | `ToolCallEvaluator`: expected tool, arguments and order for TAI's read tools (calendar, weather, web search, memory), against fixture tool back-ends. No egress |
| Answers from the web faithfully | **New** | The v6.8.7.1 fixture pages: the answer must use the supplied passages and cite them; rule checks plus judge |
| Light on the Mac | `resource-cost` | Footprint and memory pressure while answering |

- **Two sizes:** a **quick check-up** (a fixed subset, about two minutes for both models) and a **full check-up**. The UI shows the estimate before starting.
- **The judge is Apple's on-device model** (free and private). Every judged score is labelled "Judged by Apple's model". Show one honesty figure beside judged skills: how often the judge agreed with Ty's own ratings on turns he has rated ("Agrees with your ratings 8 times in 10, from 42 rated turns"), or "Not enough of your ratings yet".
- **Datasets.** Fixed sets live in the repo as JSON under `scripts/tai-native/evals/datasets/`. Ty's own set lives in `.locai/tai/evals/` on the Mac, never in git; it grows from "Add to test set" (D7, D8).
- **Owner-started only.** A run yields to a live voice session, is cancellable, and never starts by itself. When macOS or a model version has changed since the last run, or nine days have passed, the Overview says so and offers the button.
- **Results** are stored per run with the environment fingerprint (D10). The Skills tab shows, per skill: verdict, pass rate, `Trend` across runs, Apple beside Qwen, and a failures list (the question, what was expected, what came back) so Ty can see *why* a skill dropped. A failure can be opened in the Workbench.

### D6. Routing: build on TAI's router

The existing router is the foundation: deterministic rules, then one typed decision from Apple's model, then keyword rules as the labelled fallback; a fast set adapted by recorded outcomes; owner pins; every decision recorded. Keep all of it.

The Routing tab (from `RoutingLab.tsx`, rebuilt on the blocks) shows:
- **Who answered:** one stacked bar for the range: Apple directly · Apple-assisted · Qwen · looked up on the web · sent to TAI Cloud. Plain counts and shares.
- **By kind of request:** a table with Ty-readable intent names ("Quick fact", "Writing help", "News"…), who answers by default, how it's going (re-ask rate, Ty's ratings), and the pin control (`Select`: Let TAI decide · Always Apple · Always Qwen).
- **Suggested changes:** what the existing adaptation rules propose, each with its evidence in one sentence and Accept / Dismiss. Nothing changes without Ty's click, as today.
- **Routing accuracy** from the Skills run, for Apple's decision and for the keyword fallback, side by side.
- **Replay:** the existing replay of a past turn through today's rules, as a what-if.

**This is the only place to pin a route.** Remove the pin control from the TAI activity panel; link here instead. Add the v6.8.7.1 outcomes to the record and this view: turns answered from the web (`needs_fresh_information`) and browser Interact tasks.

### D7. Turns: one log of what happened

One table replaces four scattered readouts (Intelligence · last 50 turns, TAI activity's decision list, What the model saw, and the turn metrics).

- **Table:** time, what Ty asked (first words), who answered, route, first words time, verdict, Ty's rating. Filters: model, route, slow, re-asked, rated, has sources.
- **Inspector (side column) for the selected turn:**
  - a timeline bar: heard → understood → routed → first words → finished, with the slow stage marked;
  - what the model was given: in full, in part, by name only, left out and why (from `utils/knowing/modelSaw`), and the context budget from the v6.8.7.1 manifest;
  - sources, if the answer used the web;
  - Ty's rating control, and **Add to test set**.
- **Summary row** above the table: the Intelligence figures (share answered by Apple, median first words by mode, re-ask rate, estimated Qwen time saved), each with a verdict or a plain label.
- **"Data on this Mac"** `Disclosure`: retention, export and clear (today's Telemetry data panel), rebuilt with `Select` and a confirm step built from the blocks. No native dropdown, no browser `confirm()`.
- Turn text stays on the Mac, as now.

### D8. Workbench: the Apple probe, done properly

The current Apple probe (raw checkboxes, native dropdown, number boxes, a JSON dump) is replaced. `PageColumns`:

- **Main:** a prompt `TextArea`; "Ask" and "Ask both"; the answer streaming in a `Surface`; then `Readout`s with verdicts: Ready, First words, Total time, Writing speed, Length (exact tokens when counted, labelled estimate otherwise). With "Ask both", Apple and Qwen sit side by side.
- **Side (settings, each a `SettingRow`):** Model (`Select`: Apple · Qwen); "Use TAI's personality" (`Toggle`); "Warm up first" (`Toggle`); Answer format (`Select`: Free text · Routing decision); Style (`Select`: Precise · Balanced · Creative, with the exact value in a `Disclosure`); Length (`Select`: Short · Medium · Long).
- **Actions:** "Add to test set" (stores prompt, expected notes Ty types, and the answer in his private dataset); "Open the failure" arrives here from Skills with the prompt filled in.
- A typed (routing decision) answer renders as labelled fields with a valid / not valid verdict, never raw JSON. Raw output is available in a `Disclosure`.

### D9. What moves, what stays, what shows in both

| Today | After |
|---|---|
| Test Lab › TAI Diagnostics: Reliability & speed, stalls, Native apps, Speed pass, Acceptance | **Health** (D4) |
| Test Lab › TAI Diagnostics: Intelligence, TAI activity, What the model saw, Telemetry data | **Turns** and **Routing** (D6, D7) |
| Decision Lab: Apple probe, Benchmarks | **Workbench** and **Skills** (D5, D8) |
| Decision Lab: Routing | **Routing**, in the TAI's models lens |
| "Local response metrics" under Qwen replies in the conversation | **Stays**, and the same facts show in Turns. **Add the same fold for Apple replies** |
| Settings page: App Diagnostics, Model Sweep | **Stay.** Model Sweep also feeds the New models lens (D12) |
| Test Lab › Native capabilities: per-sense smoke and micro-benchmarks | **Stay** with the senses; latest results also appear as one "Senses" row in Health |
| Desk Lab live numbers | **Stay in the Desk Lab. Do not move or copy.** |
| TAI memory panel | Moves to the **TAI Activity** view as a third panel (it's management, not monitoring) |
| Vision preferences | Stay in the Test Lab (TAI Voice / capabilities); vision evidence per turn shows in Turns |
| Session fixtures (rehearsal transports) | Move to **TAI Voice** inside a `Disclosure`, "Rehearsal sessions" |
| The "TAI Diagnostics" Test Lab view | **Retired.** Its id redirects to Decision Lab › TAI's models › Health |
| Test Lab rail status note | One link: "Model health is in the Decision Lab" opens the Overview |

Copy follows the design rules: say what a thing does, never where it used to live.

### D10. One data path

- **No new database.** Extend the launcher's telemetry store (`scripts/tai-store/telemetry.mjs`, SQLite under `.locai/tai/telemetry`):
  - evaluation runs: reuse the bench-run table with `kind: 'evaluation'`, adding skill id, subject, size, engine (Apple's Evaluations or LocAI's own checker), per-sample rows, and the environment fingerprint;
  - resource samples: one small table (time, source, memory pressure, thermal state, low-power mode, per-process resident bytes for LocAI's own processes). One sample per model turn (already captured on the turn record) and per evaluation run. Live samples are **not stored**. Retention follows the existing telemetry retention setting.
- **One sampler:** `scripts/tai-native/health.mjs` in the launcher. Sources: each native app's existing broker resource report (`residentBytes`, `memoryPressure`, `thermalState`, `lowPowerMode`); the Qwen worker's memory by its own child pid; total and free memory and load from Node's `os`. No `sudo`, no listing of other apps, no background polling.
- **One read route:** `GET /tai/insights/summary?range=` returns raw aggregates (per model, per skill, hardware, routing shares, what-changed inputs). The browser turns them into verdicts with `verdicts.ts`. Same guard as every `/tai` route.
- **Exact token counts.** LocAI Senses can already count tokens with Apple's model (`AppleModelModule.swift`), but the v6.8.7.1 context packer still estimates (`contextCountingExact: false` on every receipt). Wire the native count into `context/budget.ts` for the Apple route. Qwen keeps its own measured counts. An estimate stays labelled.
- **Governor data stays where it is** (browser IndexedDB). Out of scope.

### D11. Four new cloud models, through the registries

**These are for the cloud surfaces only: Interact, Projects, Roundtable and the Hub (crew eligibility and Squad included). None of them goes into TAI's brain. Do not touch Compare; it is a legacy space.**

They enter LocAI the standing way: **exact contract, capabilities and settings, tools, lifecycle and selectability, pricing authority, discovery state and transport all resolve through the shared authorities on every surface that offers the model.** Use the existing authorities only: `data/exactModelContracts.ts`, `utils/modelCapabilities.ts`, `utils/toolCapabilities.ts`, `utils/modelProfile.ts` and provider profiles, `data/modelLifecycleRegistry.ts`, `utils/hubRoster.ts`, `utils/pricingRegistry.ts` / `utils/exactPricing.ts` with the provider price tables, and `data/priceChangeLog.ts`. No new registry, no new price table. Exact contracts beat family rules. Fallback rosters stay in parity (the parity test enforces it). A model can't be `supported` without a resolvable price, and never borrows a neighbour's rate.

**The facts are Ty's, verified 2026-11-12 against the providers' own pages:** `LocAI_v6.8.7.2_FOUR_MODEL_REFERENCE_2026-11-12.md`. Ty gives you that file; put it in `docs/build-contract/v6.8.7.2/`. It is the authority for this gate. **Do not spend the session re-researching.** The essentials, per million tokens:

| | Claude Fable 5.2 | GPT-6.1 Terra | Gemini 4 Carbon | Gemini 4 Hydrogen |
|---|---|---|---|---|
| Model id | `claude-fable-5-2` | `gpt-6.1-terra` | `gemini-4-carbon` | `gemini-4-hydrogen` |
| Context | 1M | 1,050,000 (922K max input) | 1,048,576 shared | about 1M shared |
| Ordinary output ceiling | 128K | 128K | about 65,536 | about 64K |
| Input | $8 | $1 (≤ 272K input); $2 above | $2 → $4 on 2026-12-01 | $1.50 |
| Output | $40 | $5; $7.50 above | $10 → $20 on 2026-12-01 | $7.50 |
| Cache read | $0.20 | $0.05; $0.10 above | $0.10 → $0.20 on 2026-12-01 | $0.075 |
| Cache write | $10 (5 min) · $16 (1 h) | $1.25 (30 min) · $2.50 (12 h); doubled above | implicit caching only | implicit caching only |
| Thinking | always on; effort low · medium · **high** · xhigh · max | none · low · **medium** · high · xhigh · max | low · **medium** · high | low · medium · **high** · xhigh |
| Free API tier | no | no | **no** | **yes** |

**Rules that are easy to get wrong:**

- **Fable 5.2:** thinking can't be turned off; no manual `budget_tokens`. Omit `temperature`, `top_p`, `top_k`. Never send forced `tool_choice` (`any` or a named tool): it returns a 400. **Thinking blocks are tied to the conversation prefix they came from:** when LocAI edits or packs earlier history, changes the system prompt or tools, or the user switches models mid-conversation, drop Fable 5.2's thinking blocks instead of replaying them, and never hand them to an older Claude model. It requires 30-day retention; say so wherever LocAI describes the model's data handling. Fast mode ($16 / $80) is recorded, and exposed only if LocAI already exposes fast mode for Fable 5.1.
- **Terra:** it supports `none`; GPT-6.1 Sol does not, so don't copy Sol's restriction. With any other effort, omit the sampling and log-probability fields. Tools need the Responses API. **Above 272,000 input tokens the higher rate applies to the whole request, not the excess; at exactly 272,000 the base rate applies.** Estimates, preflight and receipts must all price a request by that rule.
- **Carbon:** Interactions API; `thinking_level` only (never `thinking_budget` or `MINIMAL`); no `xhigh`. Paid tier only. Thinking bills as output. **Effective-dated pricing:** both periods go in the price tables and `priceChangeLog.ts`; new usage is priced by the date it happens; **older receipts are never repriced.** Model the contract on `data/geminiArgonContract.ts`.
- **Hydrogen:** a distinct model, not an alias of Carbon. **Do not inherit Carbon's thinking list or default**: Hydrogen adds `xhigh` and defaults to `high`. Offer `xhigh` only once the exact request syntax for the transport LocAI uses is confirmed; until then offer low, medium and high and record `xhigh` as Unknown. Its tool matrix is Unknown until proven; offer only tools confirmed for it.
- **Hydrogen and privacy:** Google's free API tier may use submitted content to improve its products; the paid tier says it does not. **Ty has both free and paid Gemini API keys; these surfaces currently default to the paid key.** Follow LocAI's existing Gemini free/paid handling (the Google Live consent pattern) for the **key used on the request**: if LocAI knows that key is on the free tier, or can't tell, show that fact plainly once before the first Hydrogen request and remember the answer. Never present a free-tier request as private. Do not change the default key.
- **Search and Maps grounding** on the Gemini models may add separate charges; price them through the existing grounding authority or mark them Unknown.

**For each of the four:**
- selectable wherever its provider's chat models are offered on Interact, Projects, Roundtable and the Hub;
- settings shown are only what the exact contract allows;
- price resolves in preflight estimates, Hub estimates, spend chips, receipts, the Ledger and Published Pricing;
- deterministic request-shape fixtures prove the body, headers and omitted parameters for each transport, including Terra at 272,000 and 272,001 input tokens and Carbon on 2026-11-30 and 2026-12-01;
- its discovery record moves to `supported` **because the contract and price exist**, never because a provider listed it;
- **defaults do not change.** No surface silently switches to a new model;
- a live call is proven by Ty at Checkpoint A, not by you. Account access is not assumed.

### D12. New models: an intake that reads like a path

Today the topbar pill says "Awaiting qualification · 70" and opens a list of builder terms ("packet routed to…", "3 facts Unknown") that ends in a choice of four surfaces. Ty can't tell what to do or when a model is done. Fix the experience; keep the machinery (`modelDiscovery.ts`, qualification packets, the lifecycle registry, the Hub's Model Integration preset).

- **The lens page (Decision Lab › New models)** is the home. The topbar pill stays, shows only genuinely new, relevant models, and its popover becomes short: the newest five and "Open New models".
- **Five stages, in Ty's words,** shown as a stepper on every model card:
  1. **Spotted** (a provider lists it);
  2. **Facts gathered** (id, price, limits, controls, tools, each known with its source and date, or marked unknown);
  3. **Ready to wire in** (nothing essential unknown);
  4. **Wired in** (its contract and price are in LocAI's registries);
  5. **Proven** (request-shape tests pass; Ty has sent it one real message).
- **One primary button per stage:** Gather facts · Mark ready · Hand to a builder · Send a test message. Other routes (the four research surfaces, the Hub preset) sit in a `Disclosure`, "More ways to do this".
- **A facts checklist** on each card, in plain words: "Price: known ($1 in, $5 out · OpenAI, 12 Nov)" or "Price: not known yet". Provider-reported facts fill themselves in.
- **"Hand to a builder"** exports an integration brief (Markdown: the facts with sources, the registries to touch, the tests to add) for a builder session, and offers the Hub's Model Integration preset as the alternative. Wiring a model in changes LocAI's source, so the app says so plainly instead of implying a button can do it.
- **"Wired in" is detected, not declared:** when a build ships the exact contract and price, the card moves to stage 4 by itself.
- **Squad is part of every new-model intake:** whenever a model is eligible for the Hub, its Squad roster entry is wired through the same contracts, capabilities, pricing and fallback-parity checks. Never leave Squad behind.
- **Clear the backlog.** Filters by provider and kind (chat, image, video, audio, other); non-chat kinds collapsed by default; multi-select with **Not for LocAI** (the existing ignored state, with Undo) so 70 becomes a handful in a minute.
- **Recently added** at the bottom: the four models from D11, each with its full path filled in, as the worked example.
- The "What 'integrated' means" rules stay, rewritten in plain words inside a `Disclosure`.

### D13. Remove Ollama

LocAI no longer uses Ollama. Remove what's left: the "Local Inference / Ollama" widget on the Settings page and the Ollama operator widget in App Diagnostics; `OllamaDiagnostics.tsx`; the Ollama readiness button and `ollama::` local workers in the Governor's Preferences; `utils/ollama.ts` and its uses in `HubWorkspace.tsx` and `utils/hub.ts`; the launcher's Ollama port ping, launch state and the `ollama` field in its health reply; any probe metric that reads it.

- Inventory every reference first (`grep -ril ollama`) and list them in the gate report with what happened to each.
- A test whose only promise is Ollama behaviour may be deleted; this plan is Ty's note for those. A test that protects something else and merely mentions Ollama is rewritten, not deleted.
- Where Governor history names an Ollama worker, keep the stored record readable; just stop offering it.

### D14. Design: convert what you touch, add four blocks

- **Every screen this build touches is converted to the shared blocks** (the "leave it better" rule). After this build, `scripts/design-rules-allowlist.json` has **no entries** for: `pages/DecisionLab.tsx`, `GovernorPreferences.tsx`, `RoutingLab.tsx`, `TaiActivityPanel.tsx`, `TaiBenchPanels.tsx`, `TaiPerfPanel.tsx`, `TaiMemoryPanel.tsx`, `TaiNativeRail.tsx`, `NewModelsIndicator.tsx`, `OllamaDiagnostics.tsx` (deleted).
- **New blocks** in `src/components/ui/`, styled only in `78-ui-blocks.css`, light and dark, keyboard and screen-reader complete:
  - `Verdict`: icon, word and tone, with an optional one-line meaning;
  - `Meter`: a horizontal gauge with Good / OK / Struggling zones, a value marker and a "your normal" marker; its text alternative states the verdict and value;
  - `Trend`: a small sparkline with a text summary ("up 12% over 7 days");
  - `Donut` and `Tabs` / `Segmented`: lift the Decision Lab's existing donut, pill tabs and the new lens control into blocks so both labs share them.
- One column structure per page, top to bottom. Blocks are as tall as their content. Mini TAI never covers a control.
- Motion is calm: meters and donuts ease in once; nothing loops. Respect reduced motion.
- Before-and-after screenshots, light and dark, go in the pull request description, never in git.

## Gates

Push at every gate. Do not stop until an OWNER CHECKPOINT; at Checkpoint A keep building.

### Gate 0 — Ground
- Pin the base SHA. Copy v6.8.7.1's "Owner-accepted exceptions" unchanged.
- **Run the pre-flight package in `sandbox-ci`** and record both answers (VM and Ty's Mac).
- **v6.8.7.1 leftovers (Ty's `ci` and `browse-b` receipts on `5ccacf9a`, in #101). Probe-first, one cause each:**
  1. **`WEBCRYPTO_HOOK_MISSING`.** On Ty's Mac the private data-store hook never attached (`storesAttached: 0`, `storesMissingHook: 1`), yet the fixture page still stored a wrapped key and macOS showed no prompt. So WebKit got a master key some other way, most likely by silently creating one in the login keychain. First make the check report: which hook selectors exist on macOS 27.2.1, and whether a keychain item labelled "LocAI Browser WebCrypto Master Key" exists after the run (existence only, never its contents). Then fix: attach the in-memory key by a route that exists on 27.2.1; if none does, stop pages persisting crypto keys at all (the page's attempt fails cleanly), so WebKit never needs a master key. Pass means: the hook or the guard is active **and** no keychain item exists after the run.
  2. **`browse-takeover` · `WRONG_CODE`.** Ty's five clicks reached the launcher and nothing further was typed, which is the safe outcome. But the step ended as "stale-observation: the page changed during the pause" instead of a takeover. Owner input must win: when Ty has clicked or typed, the task pauses with the takeover outcome and TAI says "You took over", whatever else changed on the page.
  3. **Pages read in parallel all came back partial at about 12.7 s** (`page1Ms`–`page3Ms`), while the three fixed pages load in about a second each. Report per page why it was cut short (load never finished, timer, script), then fix the cause. A hidden web view that never reports "finished loading" is the first thing to check.
  4. **Qwen's first words on a fresh-information answer rose to 15.5 s** (3.9 s and 7.9 s on earlier tips). Report where the time goes (search, fetch, packing, model) and fix a regression if there is one.
- **Carried debt:** `apple-bridge` (`v683.b.apple_end_to_end`) fails only on Ty's Mac, where real Apple speech exists, and passes on Linux and the VM. Fix it here, probe-first: make the test use its fixture on every platform, with the last session state and events in the receipt if it still times out. No assertion or timeout changes.
- **SDK dump:** add a `sandbox-ci` step that prints the public Swift interface of `Evaluations` and of the Foundation Models language-model protocol to the Actions log (and says plainly if the VM's SDK lacks either). Read it before Gate 2.
- D13 (Ollama) and the exact-token wiring in D10.
- The four new blocks (D14), with mounted tests.
- **Ty can:** click in LocAI Browser and hear "You took over"; see no Ollama anywhere. **Checked by:** quick lane; sandbox-ci; block tests; the browser checks inside `insights-a`.

### Gate 1 — Four models
- D11 in full.
- **Ty can:** pick Fable 5.2, GPT-6.1 Terra, Gemini 4 Carbon and Gemini 4 Hydrogen on Interact, Projects, Roundtable and the Hub, and see the right price before sending. **Checked by:** request-shape fixtures per transport; parity test; pricing tests (Carbon's two dates, Terra's 272K boundary).

### Gate 2 — The evaluation engine
- D5's contract, fixture twin, storage (D10) and the `LocAIEvals` package, guarded so the VM builds. Port the nine skills with their datasets. Qwen and router subjects.
- The `insights-a` probe stage.
- **Checked by:** twin tests on Linux; the VM compiles the Swift against the real SDK; `insights-a` on Ty's Mac.

### OWNER CHECKPOINT A (don't wait)
Tell Ty: pull, restart LocAI, run `npm run probe -- --stage insights-a --sha $(git rev-parse HEAD)`, send each of the four new models one message, click once in LocAI Browser when asked, then type "receipts are in". Keep building Gates 3–5 while you wait.

### Gate 3 — Insight layer
- `verdicts.ts`, `bands.ts`, the sampler, the summary route (D2, D10).
- **Checked by:** unit tests for every band, the "your normal" rule, the headline and the what-to-do table.

### Gate 4 — TAI's models
- D1 lenses; Overview, Health, Skills, Turns, Workbench (D3–D5, D7, D8); the moves in D9; the Apple metrics fold in the conversation.
- **Ty can:** open the Decision Lab and read, in one sentence, how TAI is doing; run a check-up; see why a skill dropped; try a prompt on both models. **Checked by:** mounted tests per tab with fixture data; design lint with the shrunken allowlist.

### Gate 5 — Routing
- D6.
- **Ty can:** see who answers what, accept a suggested change, pin a kind of request in one place. **Checked by:** mounted tests; router tests unchanged and passing.

### Gate 6 — New models
- D12, with the four D11 models shown as "Recently added".
- **Ty can:** clear the backlog in a minute and follow one model from Spotted to Proven. **Checked by:** mounted tests; discovery-state tests (listing alone never confers support).

### Gate 7 — Close
- Version 6.8.7.2, release notes, `BUILD_STATE.md` and `RESUME.md` true, reports in `docs/build-contract/v6.8.7.2/`, a hands-on list for Ty (8–10 plain steps).
- The `insights-b` probe stage.

### OWNER CHECKPOINT B
Ty runs `insights-b`, does the hands-on steps, then types "receipts are in". Read both. If clean, or every failure is sorted as inherited, environment or paperwork, name the candidate. Ty dispatches `milestone-full-grid` on `locai-sandbox` and decides the merge.

## Probes (numbers, codes and scrubbed detail only)

- **`insights-a`:** native build of every app; the v6.8.7.1 leftovers (LocAI Browser fixture run with the WebCrypto step, hook or guard active, **no keychain item after the run**; owner takeover ends as a takeover; parallel page reads with each page's finish reason; the fresh-information answer with its time split); `apple-bridge`; exact token count on the Apple route; one hardware sample with every field present; each new model's request shape valid (no network call). **Evaluations:** the framework runs through the chosen route; a three-sample evaluation on Apple's model returns a result; the model judge returns a score; a three-sample evaluation on Qwen runs.
- **`insights-b`:** everything in `insights-a`, plus: a quick check-up completes for both models, with duration and per-skill pass counts; a run is cancelled mid-way and stops; a run yields when a voice session starts; summary route answers with every section; samples stored and pruned to retention; live sampling stops when the Health tab is hidden; `ollama` absent from the launcher's health reply; context counting exact on the Apple route.
- Every failing step reports its own code and detail. No step reports PASS for something it didn't run.

## Out of scope

A new governor of any kind, or changes to the Governor lens beyond block conversion and the two moved tabs. **Compare: untouched.** Putting any cloud model into TAI's brain. Memory-substrate changes and unified recall across sources (pending further memory review). Background or scheduled evaluations. Private Cloud Compute as a subject or judge. Cloud models as Skills subjects. Graphics-load metrics that need admin rights. Desk Lab changes. Test Bench changes. Showing GitHub or sandbox-ci runs inside LocAI. Changing any default model. Moving Governor data out of the browser.

## Later (not this build; don't lay groundwork beyond stable names)

- **Compare** as a deterministic benchmarking space for the cloud models: speed, cost, latency.
- **TAI the analyst:** TAI reads LocAI's own code and documents and answers "what would it take to…" with a sized estimate and who is best suited to do it.
- **Desk Lab II:** recognise objects on the desk, select one, hand it to TAI.
- Memory-substrate work and unified recall, pending a review of the existing substrate.

## Contradiction check

- **House rule 1:** evaluations, samples and turn text stay on the Mac. The tool-use and web skills run against fixtures. Probe receipts carry counts and codes only.
- **House rule 4:** verdict sentences and "what to do" lines come from a fixed rule table, never from a model. Judged scores are labelled as judged.
- **House rule 5:** nothing downloads, replaces or unloads Ty's models. "Unload Qwen" is advice in a sentence, not an action LocAI takes.
- **House rule 6:** the sampler reads LocAI's own processes and system totals; it names no other app.
- **House rule 9 and the design rules:** new UI uses the blocks; the allowlist shrinks; no "moved here" copy.
- **House rule 13:** no paperwork tests. Tests check behaviour.
- **Earlier ethos, kept:** readouts read when opened; nothing polls in the background; model runs start only on Ty's click.
- **v6.8.7.1 said** the next build is v6.8.7.3 and that it adapts the memory substrate. Ty renamed it v6.8.7.2. Memory work is out of this build pending further review of the existing substrate; Apple's Evaluations framework remains Gate 2.
- **The v6.8.7.1 closeout** attached the WebCrypto key through a private WebKit hook. Ty's receipt shows it didn't attach on macOS 27.2.1. Gate 0 measures before fixing.
- **v6.8.5.1 moved** model judgement to "Decision Lab · Native capabilities" and diagnostics to "TAI Tuning · Diagnostics". This plan replaces both homes with the TAI's models lens.
- **The Governor's "Evaluations" tab keeps its name;** the new tab is called "Skills", so there's no clash with Apple's framework name in the UI.
- **Standing model rule (v6.7 A.7, A.8):** followed in D11 for all four models; discovery never confers support; price is a release gate.
- **Not verified by the planner, measured instead:** whether Ty's toolchain has `Evaluations` (the pre-flight); its exact signatures (the SDK dump); how long a check-up takes on Ty's Mac; the four models' live behaviour on Ty's accounts (his test messages).
