# LocAI v6.4.6 changelog

Date: 2026-09-14

## Hub Mission Control

- Added local, zero-provider preflight for Project, goal, roles/models, explicit source policy, output target, dependency graph and exhausted Job ceiling.
- Made `deriveJobPhase` the shared lifecycle authority for Draft, Team, Planning, Approval, Run, Review, Blocked, Complete and Stopped.
- Preserved Draft jobs immediately, made Team a visible phase, exposed dependency editing, and made Blocked conditional.
- Replaced the floating task popup with a stable Task Inspector. Worker report, observed tool work, deterministic verification and final outcome are separate records.
- Added actual/estimate ratio, live burn, Job headroom, unpriced call count and per-seat spend/ceiling presentation.
- Restored semantic attention: plan approval, task review, blockers, write/memory approvals, verifier failure and completion are independently acknowledged.

## Evidence and recommendations

- Telemetry now publishes one versioned immutable snapshot per revision and canonicalizes provider aliases without merging unknown identities.
- Legacy outcomes remain factual history but are marked `legacy-unverified` and excluded from strong quality recommendations.
- Models & Roles filters consume existing capability and eligibility truth; no parallel capability table was added.

## Project documents and Deep Work

- DOCX and PDF uploads preserve original bytes in a Project-only IndexedDB namespace and create separate structured derivatives.
- DOCX extraction keeps headings, paragraphs, lists, tables, footnotes/endnotes, emphasis and safety warnings. PDF extraction keeps page locators and flags image-only/scanned files; OCR is not claimed.
- Full/records backup includes original Project sources; state-only backup explicitly does not. Removal cleans only the selected Project source and its derivatives.
- Shared Preview adds Rendered/Text/Original modes, original and extracted downloads, find counts and heading/page jumps.
- Prepare for Deep Work builds deterministic profile-driven chunks/hashes and a local lexical index. `search_sources` ranks authorized Project chunks; `read_file` remains exact authority.
- Optional semantic Project indexing is deferred. Gallery embeddings remain untouched and isolated.

## Studio and benchmark readiness

- The central generation workspace owns vertical scrolling; result cards are ordinary content and no longer create a nested wheel trap.
- Gallery's left sidebar is a provider-neutral master index with no xAI creative child routes. New provider labels/tints are recognized.
- Added an owner-run lowercase `behold` preset for `SEVEN_BEAT.svg`, including deterministic existence, SVG marker, no-external-resource and exact seven-beat checks plus verified Project artifact registration.

## Validation boundary

The build session runs deterministic `$0` suites, typecheck and the production build. No paid provider call or autonomous browser smoke is performed. The owner runs the documented Hub/document/Studio and lowercase `behold` acceptance laps.
