# Ollama removal inventory (build plan D13)

LocAI no longer uses Ollama. Nothing offers, starts, pings or proxies it. Stored data that names an Ollama seat still reads.

Skipped on purpose: `docs/` (history), `artifacts/`, `src/pages/Releases.tsx` (release notes), `.gitignore`, `scripts/design-rules-allowlist.json` (shrunk by the lint tool, see below).

| File | What happened | Why |
|---|---|---|
| src/components/OllamaDiagnostics.tsx | Deleted | The widget itself |
| src/utils/ollama.ts | Deleted | Client for the local server; no callers left |
| src/App.tsx | Removed import and the "Local Inference / Ollama" Settings widget; dropped a stale comment | Settings widget |
| src/components/DiagnosticsPanel.tsx | Removed the operator widget (Archive Maintenance stays) | App Diagnostics widget |
| src/pages/DecisionLab.tsx | Removed the readiness button, its status line, the `ollama::` worker creation and the local-worker state | Governor Preferences; `context.localWorkers` is still honoured if a caller passes one |
| src/components/GovernorPreferences.tsx | No change | Had no Ollama reference; the button lived in DecisionLab |
| src/components/HubWorkspace.tsx | Removed discover/start button, "Add Local Scribe" button, model picker and discovery state. A stored Ollama seat now shows "Local Scribe is retired... will not run" and is labelled "Retired local" | Stop offering; old jobs stay readable |
| src/utils/hub.ts | Removed the `localScribe` import and dispatch: a stored Ollama seat now throws "Local Scribe is retired" and `workerFitness` marks it unfit. `resource?: 'ollama'` type and the `resource === 'ollama'` guards kept. One old comment ("until Ollama lands") kept | Stored jobs must still parse; the guards keep a stored seat out of cost, preflight and planner choices |
| src/utils/buildCrew.ts | Removed the `ollama` failover provider branches; a stored Ollama seat is skipped as a replacement candidate | Never offered as an option |
| src/utils/normalSurfacePricing.ts | Price gate no longer special-cases `ollama` (generic `local` stays) | Not created any more |
| src/utils/executionEconomics.ts | Removed the `ollama.local` surface row | A surface LocAI no longer has |
| src/utils/instructions/registry.ts | Removed the entry for the deleted file | File gone |
| src/utils/enrichment.ts, fakeProvider.ts, ledger.ts, data/benchmarks.ts | Comments reworded | Comments only |
| src/pages/AboutLocai.tsx | Removed the sentence saying Ollama remains an eligible worker | No longer true |
| src/utils/requestTrace.ts | Kept `'ollama'` in the TraceProvider union | Old trace records still parse |
| src/utils/knowing/modelSaw.ts | Kept `ollama` in the on-device regex | Privacy: an old Ollama record must still count as on-device |
| src/components/HubRoleControls.tsx, src/utils/hubPreflight.ts, src/utils/hubLifecycle.ts | Kept the `resource === 'ollama'` guards | Skip a retired stored seat safely |
| vite.config.ts | Removed the `/ollama` proxy | Dev proxy |
| scripts/dev-local.mjs | Removed port constant, ping, start/stop, `/launch/ollama`, `/stop/ollama`, and `ollama`/`ollamaLaunching`/`ollamaError` in the status reply | Launcher |
| scripts/diagnostics/tai-lifecycle.mjs | Dropped `ollama` from the blocked-route pattern | Route no longer exists |
| scripts/probe/probes/launcher.mjs | Removed a leftover comment (the `ollamaUp` metric was already gone) | Probe |
| scripts/probe/probe.test.mjs | Status stub no longer returns `ollama`; asserts no `ollamaUp` metric | Probe test |
| scripts/design-rules-allowlist.json | `--update`: OllamaDiagnostics entry removed, HubWorkspace 21 to 20. Nothing grew | Design rules |
| tests/live-session/local-model-retirement.tsx | Rewritten, not deleted. Dropped the readiness test (Ollama only). The Hub test now proves no local worker is offered. The Laya retired-card test is unchanged | Governor test; only the Ollama part removed |
| tests/provider-wire/governor-decisions.ts | Deleted one test block (`v680.local.capability_readiness`) | Its only promise was Ollama readiness; the rest of the file is untouched |
| tests/storage-integrity/governor-evidence.ts, governor-evidence-integrity.tsx | Fixture worker renamed from `ollama` to `local` | The tests protect the generic local-worker rules |
| tests/provider-wire/economics-optimization-off.ts, tests/mounted-ui/product-truth.tsx | Fixture provider `ollama` changed to `local` | Same assertions |
| tests/mounted-ui/app-root.tsx | Settings widget count 10 to 9; `ollama` id removed | Widget removed |
| tests/storage-integrity/v6863-launcher-boundary.ts | `/launch/ollama` replaced by `/launch/forge` as the example legacy mutating route | Route removed; boundary check unchanged |
| docs/TEST_DISPOSITION.md | One sentence in the local-model-retirement row updated | Matches the rewrite |

No test file was deleted, so `suites.ts` and `quick-lane-data.json` are unchanged.
