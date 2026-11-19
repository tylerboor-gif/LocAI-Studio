# v6.8.7.5 Gate 10 - report (carried items)

**Verdict: Gate 10 is built and verified on Linux. NOT RELEASED · NOT QUALIFIED · Linux-verified only; nothing here is owner-Mac acceptance.** Start tip `d518d89e` era. Code commits: `8e2df6e5` (items 1-4), `ced1d06c` (item 5), `fc95138a` (item 6). Item 7 is a decision that waits for numbers; no code.

## Item 1 - new models, checked everywhere

Before: OpenAI's model list was read only on entering the GPT space or Compare (the space-entry branch in `App.tsx`). Gemini, Kimi, Claude and xAI were read at launch or on a key change. Nothing was re-checked during a session except the manual Model Sweep.

Now: new `src/utils/modelCheck.ts`. Every provider with a key (OpenAI, Claude, Gemini, Kimi, xAI) has its free model-list call run 15 seconds after launch and then every 4 hours (`MODEL_CHECK_INTERVAL_MS`), whichever space is open. It uses the same fetch functions, so what it sees is recorded by the existing `recordRawCatalog` path. A list read in the last 10 minutes (`MODEL_CHECK_FRESH_MS`) is skipped, so the launch-time key fetches are not repeated. `recordRawCatalog` now marks the provider checked (`noteCatalogChecked`). A failed read is recorded per provider with its reason, never hidden. One ref and one effect in `App.tsx`, beside the xAI discovery effect.

Not included: Alibaba. Its list needs a chosen profile, so it stays on Inspect catalog.

## Item 2 - the pill stays

`src/components/NewModelsIndicator.tsx` no longer returns nothing at zero. With nothing new it is quiet: label "Models", no dot, no count, and "checked N min ago" (or "not checked yet"). Hover: "No new models since you last looked · model lists checked …", plus "Could not read: <provider>" for a failed provider. Its popover says "Nothing new since you last looked" and still opens New models. With new models it shows the count as before. Styles are in `src/styles/39-v6665.css` (`.nm-pill--quiet`, `.nm-checked`).

Three older assertions that promised the pill "steps away" were rewritten to the quiet state (`tests/mounted-ui/v6872-new-models.tsx` two, `tests/model-discovery/v67-discovery-truth.tsx` one). The owner overturned that promise in this gate (house rule 7).

## Item 3 - claude-sonnet-5 exact cache rates

Before: priced from `CLAUDE_PRICING` with no cache-write rate, so the pre-send bound (`billingEnvelope` `boundedTextRequestUsd`) priced new cached input at 1x, and a first call could settle up to 25% over on that part.

Now: `CLAUDE_EXACT_CACHE_RATES` in `src/utils/anthropic.ts`, flowing through `pricingRegistry.ts` into `canonicalTextRates`: 5-minute write $2.50/MTok, 1-hour write $4/MTok, cache read $0.20/MTok (input $2, output $10). Source: Anthropic's pricing page, https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-19.

Note: like every model with an exact 1-hour rate (Sonnet 5.5 included), the pre-send bound now uses the largest write rate ($4), though LocAI only sends 5-minute markers. Sonnet 5 and Sonnet 5.5 now estimate the same. The cache planner reads the published rates directly.

## Item 4 - Gemini delete addresses

Google's reference page (ai.google.dev/api/interactions-api) now redirects to aistudio.google.com. That host was blocked by the session's network. It was added to the environment's allowed hosts with the owner's approval, but the page fetch itself was then refused by the session's permission check, so the human reference was NOT read.

Instead Google's machine-readable API description for generativelanguage v1beta (the discovery document, revision 20261118, fetched 2026-11-19 from generativelanguage.googleapis.com) was used. It lists the environment delete as `DELETE v1beta/environments/{id}:delete`. `src/utils/providerCopy.ts` now sends that path for a Gemini agent environment (it was `/environments/{id}`).

The same document lists no delete for an interaction: its interactions resource carries only `auth_tokens`. The interaction delete path (`/interactions/{id}`) is unchanged and remains unconfirmed; if Google offers none, it fails visibly as "provider copy not deleted". Provider-wire test `tests/provider-wire/v6875-provider-copy.ts` assertions updated for the `:delete` path.

## Item 5 - check-up speeds

Decision Lab › Governor › Candidates now shows "Reading and writing speed". For Qwen3.5-4B and Apple Intelligence it shows two readouts side by side, in tokens a second: the middle value of the last 30 days of turn receipts.

- Launcher: `scripts/tai-store/telemetry.mjs` `insightsSummary` adds `readingTokensPerSecond` and `writingTokensPerSecond` per model.
- Qwen reading = prompt tokens it actually read (prompt minus prefix-cache tokens) over its prompt-read time. Qwen writing = its reported generation rate.
- Apple reports no prompt token count, so its reading speed says "Not measured: Apple reports no prompt token count." Its writing speed = estimated tokens (characters ÷ 4) over the time after first words, labelled estimate.
- Luna (cloud) is not shown: its receipts carry one whole-call time.
- New component `src/components/CandidateSpeeds.tsx` (shared Surface/Readout blocks, no native dropdowns), mounted in `src/pages/DecisionLab.tsx`; client type in `src/utils/tai/insights/client.ts`. Read once when the tab opens; nothing polls.
- The launcher must be restarted to see the new fields (an older launcher shows "Not measured").

## Item 6 - the Bench tests the candidate

Current state first: `src/utils/bench/report.ts` already picks the newest manifest by version (6.8.7, the development manifest every 6.8.7.x build adds to; fixed in Gate 0), so no change there.

The remaining half: `scripts/bench-run.mjs` hashed `--candidate` but ran every lane in `process.cwd()`. Now new `scripts/bench-candidate.mjs` resolves the candidate's folder (a folder as given; a .zip unpacked once under `.locai/bench-candidates/<sha12>/`; with no `--candidate`, the live folder as before) and links the live `node_modules` into a candidate folder that has none. `bench-run.mjs` runs every lane, the version read, and the finalization archive/dist checks there, records `laneFolder {kind, linkedDependencies}` on the run, and accepts `--cases <ids>` (the `runLanes` `only` option in `src/utils/bench/lanes.ts`).

First proof, `scripts/bench-candidate.test.mjs`: from a healthy live tree, the real `bench-run.mjs` fails a deliberately broken candidate (APP_VERSION changed; "version: CONTRADICTED (exit 1)") while main passes ("version: PROVEN (exit 0)"). Mutation check: with the lanes put back in `process.cwd()`, the broken candidate read PROVEN and the proof failed.

## Item 7 - streams

Nothing moved to a WebSocket. Gate 6c made the always-on polls give way during a Hub run. The decision waits for the numbers from the next paid Hub run: `openWorst`, `openHub` and `launcherWaitWorstMs` (hub-chess and hub-build receipts). Rule from the plan: six or more connections held, or a launcher request stalled over 500 ms during a Hub run, moves the always-on streams onto one WebSocket; otherwise record the numbers and carry it.

## New tests

- `tests/model-discovery/v6875-gate10-model-check.tsx` (items 1 and 2; two proofs).
- `tests/pricing/v6875-gate10-cache-rates.ts` (item 3).
- `tests/mounted-ui/v6875-gate10-candidate-speeds.tsx` (item 5).
- `scripts/tai-store/insights-summary.test.mjs`: one new case (item 5, launcher).
- `scripts/bench-candidate.test.mjs` (item 6, two cases).
- Provider-wire assertions (item 4).
- The three TypeScript files are registered in `src/utils/bench/suites.ts` (`V6875_REGRESSIONS`), path lines only. Script tests are discovered automatically.

## Test results (Linux)

Builder runs before the close: all of the above passed alone. Neighbours passed: model-discovery discovery-qualification, lifecycle-registry, v67-discovery-truth, v6872-new-models; provider-wire v6875-provider-copy, anthropic-cache-wire, billing-allowance, canonical-cost-authority; pricing canonical-registry; Decision Lab local-model-retirement, decision-lab-apple-candidate, decision-lab, v6872-insights-lens; bench-integrity build-contract, reissue-flow, permanent-suites. Typecheck exit 0 after each slice; design rules PASS.

Close-out session:

- **Quick lane** (`npm run test:quick`, against `origin/main` after `git fetch --unshallow`): 245 changed files, 25 always-on, 222 change-impact, selection 1404 s against the 240 s budget. Verdict line: `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, UNCOVERED, UNCOVERED, E1, E4). Not a pass.` Escalation codes: UNCOVERED `scripts/heal/remote-verify/verify.mjs`, `scripts/hub/plan-check.mjs`, `scripts/hub/planCheckEntry.ts`; E1 `src/utils/bench/suites.ts`; E4 (ran 222 protected tests, deferred 247). The changed range includes other sessions' work on this branch.
- Three scenario lines print `FAIL` inside the Swift tests (`v685.gate_d.senses_parses_browser_iso_dates`, `v685.gate_d.vision_tiles_plan_and_merge`, `v686.e.input_choice_sim`), each reading "NOT RUN: Swift toolchain missing". They are the known macOS-only simulations, not failures. `tests/live-session/tai-senses.ts` and `tests/live-session/v686-mic.ts` show NOT RUN (needs macOS).
- Run alone with `node scripts/run-suites.mjs <file> --no-cache`, all passed: `tests/model-discovery/v6875-gate10-model-check.tsx`, `tests/pricing/v6875-gate10-cache-rates.ts`, `tests/mounted-ui/v6875-gate10-candidate-speeds.tsx`, `tests/provider-wire/v6875-provider-copy.ts`, `tests/mounted-ui/v6872-new-models.tsx`, `tests/model-discovery/v67-discovery-truth.tsx`.
- `node --test scripts/bench-candidate.test.mjs scripts/tai-store/insights-summary.test.mjs`: 6 of 6 pass.
- `npm run check:artifacts`: OK.

## Sandbox CI

Not read; this gate does not wait for it.

## Environment note

The builder added `aistudio.google.com` to this cloud environment's allowed hosts (the owner approved the prompt).

## Not verified

- Anything on the Mac.
- The pill and the speeds panel in a real window.
- A real provider list call or delete.
- The Bench on a full candidate run (only the version case was run end to end).

## Questions for Ty

- (i) `claude-sonnet-5-5` cache read: Anthropic's pricing page (read 2026-11-19) says $0.10/MTok (0.05x). LocAI's exact contract and `claudeCacheReadMultiplier` use $0.20 (0.1x), so LocAI over-states Sonnet 5.5 cache reads (the safe direction). Correct it in a later change? Not changed here (one change per item).
- (j) Gemini: the interaction delete is still unconfirmed (Google's API description lists none). That description also lists the environment read as `GET environments/{id}:get`, while LocAI's reuse check reads `GET /environments/{id}`; not changed here. Check both against the reference page on a machine that can read it?
- (k) Alibaba is left out of the scheduled model check (it needs a chosen profile). Include it later?

## /context

The builder could not run /context from inside the session (it is a CLI command, not a tool), so no stop rule was invoked.

## Owner check

```
OWNER CHECK (no spend, about 2 minutes)
 1. GitHub Desktop › this branch › Pull origin. Quit LocAI and start it again. Do not open the GPT space or Compare.
 2. Wait about 20 seconds on whatever space opens. In the top bar, just left of the ticket pill, the models pill is there. With nothing new it reads "Models" and "checked just now" (or "checked N min ago"), with no count. Hold the pointer over it: "No new models since you last looked · model lists checked …". If a provider's list could not be read, it also says "Could not read: <provider>". If something new arrived, it reads "New models" with a count, as before.
 3. Hub › Labs › Decision Lab › Governor › Candidates. Under the candidate cards, "Reading and writing speed" shows Qwen3.5-4B and Apple Intelligence, each with "Reading speed" and "Writing speed" side by side in tokens/s from the last 30 days. Apple's reading speed reads "Not measured: Apple reports no prompt token count." and Apple's writing speed is marked "estimate". Nothing is sent.
```
