# LocAI v6.8.3.2 — Gate D DEV checkpoint

**CANDIDATE / BLOCKED. No paid calls. Browser geometry / owner visual review, provider-live checks and Gate E qualification remain pending.**

Restore the full-history bundle with:

```sh
git clone -b v6.8.3.2 LocAI-v6.8.3.2-gateD-DEV.bundle LocAI
cd LocAI
npm ci --no-audit --no-fund --ignore-scripts
```

Checkpoint ref: `gate-d-dev`. Baseline `c99de3e`; supplied Gate C `474df17`; useful Hub Batch correction `696bdd2`. Full exact commit, bundle and source-ZIP SHA-256 are in the accompanying checksum manifest. The external delivered RESUME includes the resolved checkpoint commit.

Authority: the frozen 2026-10-11 source-annotated v6.8.3.2 plan (SHA-256 `9a56c3f443212dbdc8b95eaf51d5db4f8d0c5c0a857da958009691e703a844ae`), supplied handoff/resume, and owner correction: provide a useful eligible Batch path, complete D, then stop. No paid provider calls without owner approval. Stable tree, no source overlays.

Gate C is corrected: Hub has explicit independent Batch work for eligible catalog models, standard-bound broker admission, durable generated outputs and Ledger settlement. The existing scheduler remains standard. `HubBatchWork` is actually mounted by HubWorkspace; deterministic fixtures exercise the complete OpenAI path and shared Anthropic lifecycle.

Gate D changes and evidence: `docs/qualification/v6.8.3.2/gate-d/report.md`, `targeted-results.json`, raw runner summaries/logs, source fingerprints and build evidence. 37 targeted files / 169 assertion packets pass. This is development evidence, not the full release grid. `npm run build` passes; app version remains 6.8.3.1 intentionally (Gate E owns the bump). No Compare-specific changes or claims.

First follow-up: complete actual-browser geometry at 1366×768, 1440×900, 1680×900, 1920×1080, wide/narrow/large text; current environment had no browser and download failed. Owner screenshot acceptance remains separate. Retain the open issue table in the Gate D report. Preserve documented/offline-tested/provider-live distinctions and unknown costs; no universal savings claims.

Only after owner instruction: Gate E document archive/master-doc updates and pin checks, version bump, single frozen-commit full grid, HX-502 confirmation and final package. Do not launch Gate E or any paid menu merely by restoring.

Targeted reruns, only when affected:

```sh
node scripts/run-suites.mjs --suite mounted-ui hub-batch-work batch-offer tai-companion tai-composer taui-stage test-lab radial-wheel radial-slot-closure --compile-cache --report --timeout 45
node scripts/run-suites.mjs --suite surface-parity provider-evidence-v6832 gemini-evidence-in-turn gemini-search-widget conversation-workspace-lifecycle conversation-presentation-parity --compile-cache --report --timeout 45
node scripts/run-suites.mjs --suite provider-wire batch-lifecycle economics-optimization-off anthropic-cache-wire openai-settlement current-native-tools moonshot-standalone-tools deepseek-control-normalization --compile-cache --report --timeout 45
node scripts/run-suites.mjs --suite live-session session-contract xai-realtime apple-bridge --compile-cache --report --timeout 45
node scripts/run-suites.mjs --suite bench-integrity --compile-cache --report --timeout 45
npm run build
```

Verified: deterministic production paths and mounted hosts, existing financial authority, stable canvas/session behavior, production compile and built CSS, clean committed tree and restorable full-history bundle. Not verified: paid service execution/invoices, browser pixel geometry, owner visual judgment, Gate E release qualification. Stop and await instruction.
