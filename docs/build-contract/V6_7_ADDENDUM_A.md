# 24A. OWNER ADDENDUM A — DECISIONS, FROZEN PRICING, AND STANDING MODEL-INTEGRATION RULE
**Dated 2026-09-29 · supersedes any conflicting text above · frozen before implementation began**

This addendum records owner decisions taken after the baseline audit, and freezes the pricing inputs the plan
referenced but did not state. Where it conflicts with §§0–24, **this addendum wins**.

## A.1 Execution mode (amends §1.1, §19, §24)
This release is implemented by an isolated cloud engineer against the supplied v6.6.6.9 ZIP
(`fc54c5fa0ffab917868584d5433d814459a728dfec79b89da16321bd10609ce4`, candidate identity 1094 files ·
`3b14a96ec53ee935f37efc3d6a57f84b1b342cafdbf414c95e1f68a5ab50cc09`). It is **not** a Self-Build run.
The `selfbuild.gemini.*` claims are therefore **not earned by this delivery**; they remain in the appendix as
`required: true` and are graded `OWNER_SMOKE`/deferred to the first Self-Build run of the finished v6.7 product.
The v6.7 product milestone is earned on scope + owner smokes; the Self-Build benchmark is earned later.

## A.2 Evidence honesty for the browser-path proof (amends §17.14, §1.7)
No headless browser is used. The hidden Runtime-II verifier is exercised through the **real, unmodified
`iframeRuntimeRunner` production code** against a deterministic `linkedom` iframe / `MessageChannel` shim.
Evidence text MUST read **"production runner code · emulated browser/DOM"**. It MUST NOT be described as proof of a
real browser. `OWNER_SMOKE I` remains the sole real-browser proof.

## A.3 Sonnet 5.5 effort lock (amends §13.6)
With `thinking:{type:"between_tools"}` effort is locked for the conversation (a per-message `output_config.effort`
that differs from the in-force level is a provider 400; changing top-level effort also invalidates the prompt cache).
`display`, `budget_tokens`, `block_binding` MUST NOT accompany `between_tools`. If the owner changes effort
mid-thread, LocAI transitions that conversation to **adaptive** thinking and makes the transition visible
(inline notice + request receipt), never silently mutating the request. `xhigh`/`max` always use adaptive.

## A.4 Exact contract beats family inference — ALL paths (amends §13.6, §1.4)
Every family-regex or prefix path able to hand `claude-sonnet-5-5` a neighbour's contract is in scope:
`modelCapabilities.ts` (temperature, thinking, effort ladders), `anthropic.ts` (`fetchClaudeCatalog` prefix match,
`CLAUDE_PRICING` fallback to Sonnet 5), `toolCapabilities.ts` family tests, `exactModelContracts.ts`.
An exact Sonnet 5.5 contract takes precedence. A test MUST fail whenever a family rule serves an ID that has an exact
contract with a different answer. Earlier Claude models keep their own contracts unchanged.

## A.5 Gemini defaults and aliases (amends §7, §15)
`gemini-flash-latest` / `gemini-flash-lite-latest` are **dynamic hot-swapped aliases**, not fixed contracts. They never
inherit a neighbour's sampling/thinking/capability/price rules: sampling and thinking fields are omitted, capability
facts are `unknown`, price is `alias-unresolved` until resolved. Normal production default for chat/worker surfaces
everywhere appropriate is the pinned current stable Flash **`gemini-3.8-flash`**. Image/video surfaces default to the
current supported model for their own modality (never a forced "Flash" id). The per-model capability/profile authority
is the ONLY source of Gemini settings on Interact, Projects, Roundtable, Hub, Compare and creative surfaces; no page
invents Gemini settings.

## A.6 Omni Preview (amends §11.1)
No `.9` hotfix; the baseline is preserved. In v6.7 `gemini-omni-flash-preview` is removed as a normal generation
option; default is GA `gemini-omni-1.1-flash`; minimal legacy metadata remains to open/explain historical records.

## A.7 Standing rule — existing authorities are authoritative
Do not integrate Sonnet 5.5 or modernised Gemini behaviour by scattering model IDs, prices, limits, tools or parameter
rules across pages. Update the shared authorities first: `exactModelContracts.ts` (exact qualified frontier contracts),
`modelCapabilities.ts` (thinking/effort/sampling policy), `toolCapabilities.ts` (hosted-tool availability),
`modelProfile.ts` / `providerProfiles.ts` (modalities, limits, lifecycle, tri-state capabilities),
`modelDiscovery.ts` (discovery/qualification lifecycle), `hubRoster.ts` (qualified selectability), and the canonical
pricing path (`pricingRegistry.ts` / `exactPricing.ts` + the provider source table). `hubModelContract.ts`,
selectors, Hub, Interact, Projects, Roundtable, Compare and creative pages CONSUME these; they do not grow model truth.
No new model registry. No new pricing table. Static/fallback rosters that must exist stay synchronised with the
qualified profile and a parity test enforces it. Exact contracts take precedence over family regex/prefix inference.

**A model is not fully integrated until its exact contract, capabilities/settings, tools, lifecycle/selectability,
pricing, discovery state and effective transport behaviour all resolve correctly through the shared authorities on
every surface that offers it.** These rules MUST be shown inside the New Models widget / popover / Learn & Integrate
workflow.

## A.8 Pricing is a release gate, not metadata (amends §14)
Pricing flows through the one shared authority to every consumer of money: preflight estimates, Hub estimates, spend
chips, token/cost calculators, request receipts, actual settlement, lifetime/global spend, published/model pricing,
creative estimates, cache/search extras. Effective-dated rates are used wherever the provider has promotional/future
pricing. **Standing requirement:** a model cannot become `supported` without a resolvable price; a model must never
silently fall through to a neighbour's rate (unknown stays unknown / `estimated`, never borrowed).

## A.9 FROZEN PROVIDER PRICING (verified 2026-09-29 against the official pages)
Sources: https://ai.google.dev/gemini-api/docs/pricing · https://platform.claude.com/docs/en/models/sonnet-5-5/overview

### Gemini text — USD per 1M tokens, Standard, paid tier
| Model | Input | Output (incl. thinking) | Cache read | Storage /M/hr | Effective |
|---|---|---|---|---|---|
| gemini-3.8-flash · 3.7-flash · 3.6-flash | 0.75 | 3.75 | 0.075 | 0.50 | through 2026-12-31 |
| (same three) | 1.50 | 7.50 | 0.15 | 1.00 | from 2027-01-01 |
| gemini-3.5-flash | 1.50 | 9.00 | 0.15 | 1.00 | — |
| gemini-3.5-flash-lite | 0.30 | 2.50 | 0.03 | 1.00 | — |
| gemini-3.1-flash-lite | 0.25 (audio 0.50) | 1.50 | 0.025 (audio 0.05) | 1.00 | — |
| gemini-3.1-pro-preview ≤200k | 2.00 | 12.00 | 0.20 | 4.50 | — |
| gemini-3.1-pro-preview >200k | 4.00 | 18.00 | 0.40 | 4.50 | whole request |
Search grounding (all Gemini 3.x): 5,000 free requests/month shared across 3.x models, then **$14 per 1,000 search
queries**; billed per individual search query performed (one request may perform several). Maps: same allowance/rate.
Service tiers (Batch/Flex = 50%; Priority = 1.8× on 3.8 Flash) are recorded but **not exposed** by LocAI in v6.7.
`gemini-flash-latest` / `gemini-flash-lite-latest`: **never priced**; follow the resolved model or show alias-unresolved.

### Gemini image
| Model | Input | Text out | Image out /M | Per image |
|---|---|---|---|---|
| gemini-3.1-flash-image | 0.50 | 3.00 | 60.00 | 0.5K 747 tok $0.045 · 1K 1120 tok $0.067 · 2K 1680 tok $0.101 · 4K 2520 tok $0.151 |
| gemini-3.1-flash-lite-image | 0.25 | 1.50 | 30.00 | 1K 1120 tok $0.0336 |
| gemini-3-pro-image | 2.00 (image input 560 tok = $0.0011) | 12.00 | 120.00 | 1K/2K 1120 tok $0.134 · 4K 2000 tok $0.24 |
Web/Image Search grounding on image models: same 5,000 free / $14 per 1,000 queries.

### Gemini Omni 1.1 Flash (`gemini-omni-1.1-flash`; Preview id historical, identical rates)
Input **$1.50/M** (text/image/video/audio) · text+thinking output **$9.00/M** · video output **$17.50/M**.
Video output is billed **5,792 tokens per second of 720p** ⇒ ≈ **$0.1014 / output second at 720p**.
Google publishes **no separate 360p / 1080p / 4K per-second rate** (third-party figures are unofficial and are NOT
frozen). Therefore: **actual settlement = returned usage tokens × published per-token rates**; preflight for a
non-720p request is an **estimate** at the 720p rate with confidence = `estimated` (never presented as exact).
No free tier, no batch discount.

### Veo 3.1 — USD per second of generated video with audio (unchanged from baseline; re-verified)
Standard 720p/1080p $0.40 · 4K $0.60 · Fast 720p $0.10 · 1080p $0.12 · 4K $0.30 · Lite 720p $0.05 · 1080p $0.08 · Lite 4K unsupported.

### Claude Sonnet 5.5 (`claude-sonnet-5-5`, released 2026-09-28)
Input $2 · output $10 · cache write 5-min $2.50 · cache write 1-hour $4 · cache read $0.20 · Batch $1/$5 (per MTok).
1M context (no long-context premium) · 128K max output (300K Batch beta) · text+image → text · adaptive thinking on by
default · efforts low/medium/high/xhigh/max · default effort **high** (API) · reliable cutoff Jun 2026 · active,
retirement not before 2027-09-28 · `between_tools` valid only at low/medium/high.

## A.10 Errata
- §6.5 "legacy pre-v7 chat" is corrected to **"legacy pre-v6.7 chat"** (v7 is reserved for Self-Build graduation).

## A.11 Additional claims (appended to the §25 appendix)
See appendix rows tagged `# addendum-A`.
