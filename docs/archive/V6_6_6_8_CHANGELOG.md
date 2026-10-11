# LocAI v6.6.6.8 — Pricing Truth, Release Bench UX, Cohesion Polish & Artifact Runtime II

Release contract:
- Primary plan: `LocAI_v6_6_6_8_PRICING_TRUTH_TEST_BENCH_AND_ARTIFACT_RUNTIME_II_BUILD_PLAN.md`.
- Corrective addendum 1: `docs/build-contract/V6_6_6_8_ADDENDUM_1_AR2_CLARIFICATION.md`.

Baseline: v6.6.6.7. Qualification: `npm test` runs release manifest 6.6.6.8 (16 release-blocking suites), plus typecheck and production build. See `docs/qualification/v6.6.6.8-qualification.md`.

Standing rule, from the v6.6.6.6 stack-overflow RCA: reads and renders stay pure. Nothing saves or notifies during a read or render. Everything added here publishes from effects or event handlers only.

## UI cohesion (UI-01/02/03, NM-01, LB-01)
- **Local nav in the page header.** Squad and Global Ledger nav is now in the page-header row beside the title. `LocalSurfaceHeader` publishes into the StudioPageHeader `BannerSlot` only while the page is active. The v6.6.6.7 body slab is gone. Tests mount the real header and prove title and nav share one row.
- **Layer order (UI-03).**
  - Root cause: `.topbar` had no z-index, so it formed no stacking context. The New Models popover therefore lost to workspace sticky headers.
  - Fix: named `--layer-*` tokens in `styles/41-v6668.css`, and the topbar is now a real layer.
- **New Models cards** have bounded regions (exact id / meta / chips / facts / actions). Long text clamps or wraps and the full value stays available as a title.
- **Leaderboard evidence map** has a Compact / Standard / Expanded size (240 / 350 / 520). It is a local UI preference only; data, rows and selection are unchanged.

## Pricing truth (PP-01/02/03) and estimates (EST-01/02, GEM-01/02)
- **One registry.** `utils/pricingRegistry.ts` normalizes every exact rate LocAI stores:
  - exact contracts and Gemini;
  - OpenAI chat, audio tokens and image tokens;
  - Claude, Kimi, xAI chat and xAI Imagine image/video (`XAI_IMAGINE_PRICING`);
  - Qwen region tiers.
  
  It is consumed by the `exactPricing` resolver, so Published Pricing, the Hub, Generate and Squad agree (cross-surface matrix test).
- **Aliases are deliberate.** A fixed alias (xAI quality aliases) is shown as "Alias of X · uses canonical model pricing". A rolling alias (Google `*-latest`) is Unknown by design and is not counted as a gap.
- **Missing-price report:** `docs/qualification/pricing-coverage.json` lists 10 real gaps plus 2 rolling aliases.
- **Typed estimates** (`utils/costEstimate.ts`) have four kinds: exact, partial, rate-known-usage-unknown and rate-unknown.
  - The Hub shows a known subtotal plus explicit incomplete or unpriced tasks.
  - Ranges from 5 or more comparable local tasks are labelled "local observed history … (not a provider quote)".
  - Only exact rates back an estimate. Found: Kimi K2.7 Highspeed had been prefix-priced as if its rate were exact.
- **Gemini (GEM-01/02).**
  - The media envelope contributes no text tokens, so an attached audio clip is no longer counted as millions of fake tokens. Media gives a partial estimate.
  - Pre-dispatch spend-policy denials are never retried, never trigger a fallback, never mark the model overloaded, and are never reported as network failures.

## Test Bench (TB-01..04)
- **Readiness.** A disabled Run states exactly what is missing (Baseline / Build contract / Candidate / launcher / lanes).
- **Suites list** is a bounded, keyboard-scrollable pane.
- **Guidance.** Page purpose, an input guide and Tips.
- **Build contract** = primary plan + ordered corrective addenda. Each document is named and hashed, and text is never merged. A later document's claim with the same id is a recorded override.
  - The CLI takes `--addendum`, and parser completeness is checked per document.
  - Defects found by the end-to-end test:
    - the CLI bundle lacked the composer;
    - the addendum text had been merged into the plan;
    - completeness was being reported as unverified.

## Artifact Runtime II (AR2-01..08 + addendum)
- **Authority** (`utils/runtimeAuthority.ts`): the effective limit is manifest request ∩ host policy ∩ owner grant, for models, tools, file sources, calls, output tokens and spend. A manifest cannot raise its own authority.
- **Host** (`utils/artifactRuntimeHost.ts`), the "front desk phone":
  - **Checks on every message:** session, host nonce, artifact, revision, request id, size and schema.
  - **Permission:** Deny, Allow once, or Allow for this session.
  - **Spend:** the canonical estimate and spend policy apply before anything is sent.
  - **Tools and files:** `web.search` is the only tool, and a tool result counts only with a receipt. `file.read` is bounded and path-safe.
  - **Structured output** is validated by the host.
  - **Receipts** record lifecycle states, and timeout and cancel work before or after dispatch.
  - **Revision isolation:** results are delivered only to the live session and revision that asked.
- **Guest API** `window.locai` v2 (`utils/artifactRuntimeGuest.ts`), carried over a host-created MessagePort.
- **Hub authoring** (`utils/runtimeContract.ts`): the Runtime II contract is part of the interactive-web producer brief and the planner note.
- **Hub verification** boots the artifact through the real bridge on the deterministic stub host: a sandboxed iframe in the app, a vm in tests.
- **Saved revisions:** `locai.runtime.json` is persisted with each revision, and a repair produces a new evaluation.
- **Viewer:** one runtime session per iframe load; a permission card showing egress, target, estimate state, effective ceiling and the requested manifest; and a panel with grants/Revoke, spend, receipts and the fresh-state notice.
- **Live model.invoke** uses the Hub's speaker sender with the session ceiling as a broker budget. There is no Runtime-II-specific pricing or provider bypass.
- **Chess vs Grok** is now an active benchmark.
  - Proof #1: reference artifact (`data/chessArtifact.ts`) plus the $0 canary.
  - Proof #2: the Hub builds its own Chess artifact (owner smoke).
  - Legality is decided by `utils/chessValidator.ts`, which shares no code with the artifact.
- **Defects found and fixed:**
  - Allow-once hit the session call counter;
  - the reference artifact double-loaded state and reset the board;
  - `window.locai.state.*` was not detected as declared state capabilities.
