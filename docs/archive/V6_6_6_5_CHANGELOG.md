# LocAI v6.6.6.5: Tablature Closure, Frontier Model Lifecycle & Self-Build Readiness

**Baseline:** the v6.6.6.4 corrective reissue (candidate `fe469cad…`) · **Plan:** `LocAI_v6_6_6_5_TAB_CLOSURE_FRONTIER_MODEL_LIFECYCLE_BUILD_PLAN.md`
**Qualification:** `docs/qualification/v6.6.6.5-qualification.md` · **Owner smokes:** `docs/V6_6_6_5_OWNER_SMOKE.md`

## Owner Request Ledger

| Gate | State | Where |
|---|---|---|
| A · Tablature analysis vs deliverable obligations | **IMPLEMENTED** | `hub.ts` `isAudioAnalysisTask`, `taskDisclaimsFileWrites`, `separateAnalysisObligations`, runs before any routing. The regression fails on v6.6.6.4 with the smoke symptom. |
| B · Exact frontier contracts (Opus 5.5, Grok 4.7, GPT-6 Sol, GPT-6 Luna) | **IMPLEMENTED** | `src/data/exactModelContracts.ts` (facts, sources, verifiedOn, unknowns), wired into `hubModelContract`, the registry policies, catalogs, pricing, cache rates, the census provenance and `priceChangeLog`. |
| C · Raw provider discovery before curation | **IMPLEMENTED** | `modelDiscovery.recordRawCatalog`, hooked into the OpenAI, Anthropic, Kimi and Gemini fetches, plus a new `api.discoverXaiModels`. |
| D · New-model notification + Learn & Integrate | **IMPLEMENTED** | `components/NewModelsIndicator.tsx`, beside ＋ Ticket. |
| E · Portable Qualification Packet + Model Integration preset | **IMPLEMENTED** | `learnAndIntegrate` / `routePacket` / `packetBrief` (exact-id facts only), and the `model-integration` preset. The Hub route is seeded directly. Interact, Project and Roundtable open with the packet brief on the clipboard; those surfaces have no prefill API, so the packet records the handoff and the brief carries the known facts forward. |
| F · Published Pricing + Gemini audio estimate | **IMPLEMENTED** · Gemini audio **BLOCKED (documented)** | Filters, reactive rows, exact rows. Google publishes no per-model audio-input rate or conversion for the Gemini 3.x workers (checked 2026-09-23), so the estimate stays Unknown and the reason is shown on the estimate. |
| G · Sources & Freshness UX | **IMPLEMENTED** | One primary action ("Mark re-checked", with the optional note in a confirm step) and an "Official page ↗" link. |
| H · Mission Control corrective polish | **IMPLEMENTED** | Lane/role glow room; drafts use the compact header-row lifecycle and the legacy strip is removed; the approval summary is a left popup pill with actions on the right. |
| I · Crew-card default duplication | **IMPLEMENTED** | The effective default is the selected segment; transmitted parameters are unchanged (proven). |
| J · Waveform selection emphasis | **IMPLEMENTED** | Visual only (`waveBarSelected` plus the green selection token). Clipping and bytes are untouched. |
| K · Package fingerprint ordering | **IMPLEMENTED** | `canonicalPathCompare` / `manifestFingerprintEntries` at the manifest source and in every consumer. The reissue folder is back at `tests/v6664-reissue` as live proof. |
| L · Preserve v6.6.6.4 | **VERIFIED** | Every v6.6.6.4 and reissue suite is green. Retained tests that pinned replaced layouts were updated to the new invariants. |

## Also fixed while building

- **Evidence harness precision:** the source-inspection detector now considers only files inside the repository. Checks that build fixture trees in temporary directories are no longer mislabelled static.
- **Packet honesty:** a packet for a new ID carries **no** facts from LocAI's family rules (for example `gpt-[5-9]`); only exact-contract or exact-ID price facts count.

## Housekeeping

- Suites, runners and fixtures from before v6.6.6.4, plus the v6.6.3.1 to v6.6.6.4 changelogs, owner smokes, build plans and qualification reports, are archived under `docs/archive/`.
- `Hub Mockups/` is deleted.
- 49 dangling package scripts were removed.
- `npm test` runs every current suite.
- The Test Bench runs one case per current gate.

## Carry-forward

- **Grok 4.7:** max output and temperature are Unknown, and its rates were confirmed via sources citing xAI's page.
- **Opus 5.5:** the Fast Mode rate is Unknown.
- **Gemini audio:** the per-model audio rate is Unknown.
- **Qualification destinations:** direct composer prefill for Interact, Project and Roundtable would need their own seed APIs.
