# v6.8.4.2 CORRECTIVE REISSUE R1 — owner-smoke handoff

ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION PENDING / NOT OFFICIALLY RELEASED.

Branch: `fix/v6.8.4.2-r1-owner-smoke`. Parent delivery: `2f0bd88db559c416f338e82704b077284c0820a6`; initial frozen engineering source: `3770582f448742366a72b313a0432a733d8d6f72`; qualified parent: `c856114b522517e9fb75e5ab96e066ea7be484b5`. Version remains **6.8.4.2**. All 1,053 parent non-documentation inventory entries were verified before edits. The exact R1 frozen source/tree, final documentation-closeout SHA, fingerprints and external checksums are recorded in the delivery receipts. First corrective source checkpoint `58d459b` is pushed and preserved.

## Preserved owner decisions

OWNER PASS from initial 6.8.4.2: Hub contextual artifact actions (#7 owner-closed), Ledger period/provider/surface/confidence filters, financial confidence, model breakdown/transaction exploration, composer draft persistence and TAI mini/full transitions. The owner's 1,255 retained Ledger rows are not a coverage failure; 4,000 was a hot-memory cap, never a minimum expected population. No chart/filter/history-query redesign or historical attribution backfill occurred. Event Horizon, Black point, voice, Gemini and earlier qualification evidence/exceptions remain intact.

## Per-defect RCA and changes

| Correction | Source-supported cause | Implementation / evidence |
|---|---|---|
| B: TAI right rail | Prior checks measured the inner contextual section, missing overflow at the real scrolling rail boundary. The 272px rail held a two-column history row with conflicting full-width button rules, inline transcript/provenance, and dense session content. Populated baseline measured outer scroll/client **283/271**, despite no obvious inner-section overflow. | `66-v6842-r1.css` fixes the real wrapper/intrinsic sizing and incompatible history rows; no horizontal overflow clipping rule added. `TaiConversation.tsx` puts a prominent Conversations card immediately below primary intelligence/voice; long usage diagnostics fold separately. Existing consent/start/stop handlers, left graphics and transports unchanged. All 12 width/theme/pin cases measured **271/271**; tier cases also fit. A separate actual TaiSessionUsage fixture exposed a further cause: the usage slot is a sibling outside contextual settings, so previous scoped wrapping missed long response/economic IDs. Its populated baseline measured **8698/271**; the sibling-scoped correction measures **271/271**, with no clipping rule. Owner visual review remains pending. |
| C: View / Export | Old row Export only selected a record and hid its inline view; the actual format selector was elsewhere down the rail. | `TaiTranscriptHistory.tsx` uses existing HubSheet for readable review outside the narrow rail. Each retained row offers View and immediate Markdown/JSON choices. Existing store, formats, IDs, provenance, retention settings/limits and clear confirmation retained; individual delete also explicitly confirms. Selected records are never replayed or made current. Current export retains its original ability to export a local snapshot even when persistence flush fails; no save claim is invented. |
| D: Hub cold entry | `hydrateBudgets` always used the read/write atomic path, even for unchanged durable wallets. Profiling also showed Ledger flush was the dominant synthetic cost. | `hubStartupMetrics.ts`, minimal `HubWorkspace` frame hook, `hub.ts` phases and `idb.ts` transaction samples record bounded non-sensitive timings. `durableBudget.ts` reads every valid unchanged wallet in one strict readonly snapshot per wave. Missing/legacy or changed-ceiling records are re-read/migrated atomically, preserving concurrent writes. Admission, settlement, leases, prices, Unknown exposure and versions keep their existing authority. No readiness publication until hydration completes. |
| E: Creative attribution | Affected xAI/GPT/Gemini pages dropped model/receipt at amount-only callbacks. Reference video pre-charged a forecast; Gemini video re-derived an amount separately from the transport's settled receipt. | New `creativeSpend.ts` carries exact selected/executed model, surface, original broker economic ID, reported units, canonical pricing basis (GPT/Gemini image token pricing remains tokens) and confidence into the existing canonical projection. App wrappers bypass the old second Ledger write and apply only net known session deltas. Estimated/unknown or missing-amount receipts remain Unknown (forecast retained separately, not known/actual USD). Duplicate/late IDs update one projection; original prior bytes remain linked by the established correction mechanism. Unavailable units stay absent. |
| F: Transaction rows | Only timestamp / receipt buttons selected the existing detail. | `FinancialObservatory.tsx` reuses that same selection/detail/trace for row click and Enter/Space. Nested controls are excluded from the row handler to prevent double activation; selection/focus are visible and details scroll into reach. Table semantics, filters, sums and paging unchanged. |
| G: Composer | Earlier visual change was marginal, although draft behavior already passed. | Scoped CSS uses the same single composer. At 1920px, measured width **920→1056px**, height **131→123px**, top **927→935px**; background alpha **.74→.48**, blur 22→24px. At 1440px, available stage width constrains width (572→576px). Five-line draft grew to 111px, survived minimize/restore, and slash menu remained available. No execution semantics or renderer changes. |

Creative source owners: `src/pages/{TextToImage,ImageToImage,MultiImageEdit,GptImage,GeminiImage,TextToVideo,ImageToVideo,ReferenceToVideo,GptVideo,GeminiVideo}.tsx`, `src/App.tsx`, `src/utils/{creativeSpend,api,gemini}.ts`. API changes only forward original settlement receipts / returned image counts; no request body, sender route, price or permission was changed. Already-attributed Alibaba/Z.ai App branches remain byte-for-byte unchanged and their request-contract regression passes. No historical unattributed row is rewritten. Missing broker correlation, if genuinely absent, remains unlinked; no historical request ID is synthesized.

Hub artifact actions and `ArtifactViewer` implementation remain unchanged. The only `HubWorkspace` diff is the startup-frame import/effect; no action row, handlers, revisions, acceptance exceptions or iframe mounting code changed. Neural renderer and voice/session authority files retain their original frozen hashes. The previously frozen hash inventory remains unchanged; a narrow R1 source binding authorizes only the durableBudget hydration implementation delta and is checked alongside the original authority inventory.

## Performance and limitations

Same 30-job / 6,000-request Node/fake-IDB fixture:

| Phase | Instrumented parent | Read-only hydration correction |
|---|---:|---:|
| Job read/decode | 3.00ms | 1.16ms |
| Wallet references | 57.11ms | 142.19ms |
| Wallet hydration | 1,484.48ms | 1,015.74ms |
| Synchronous economic projection | 359.17ms | 226.40ms |
| Ledger flush | 3,256.90ms | 2,552.35ms |
| Cold ensure + flush | 5,169.59ms | 3,942.42ms |
| Write-capable startup transactions | 6,001 | 6,000 |

One large unchanged-wallet transaction is eliminated. The remaining 6,000 no-op Ledger projection transactions are not reworked in this correction. All 6,000 Ledger / 6,000 telemetry keys and total 6 USD remain; historical execution re-emissions are zero, repeated no-op/foreign wallet notifications add zero Hub emissions. Single samples have variance: unrelated phase timing differences are not attributed to the wallet optimization. The owner Mac stall was not independently reproduced or declared fixed. **Mac performance acceptance PENDING.**

Instrumentation reports read/decode, reference construction, hydration, atomic-write count/duration, projection, flush, readiness publication and double-rAF first useful frame where a real browser supplies it. Async sample generations are isolated so a prior load cannot contaminate a later one; a focused regression covers this. The first browser timing capture was incomplete and is preserved as such, not a performance PASS; subsequent harness attempts using a separate module identity/resource-timing lookup were also incomplete and remain preserved. The final resource-buffer-aware capture is complete: job read/decode 621.9ms, wallet references 1.2ms, wallet hydration 695.1ms, synchronous projection 141.2ms, first useful frame 1,694.7ms after startup, and Ledger flush 13,169.6ms. All 6,000 projection transactions remain; this is a single cloud-browser sample, not a comparative Mac PASS. `HUB_BROWSER_STARTUP_COMPLETE.json` preserves the complete record. Node has no meaningful screen-paint receipt. No neural rendering optimization was attempted.

## Focused verification / lint

Fifteen distinct directly affected files have successful uncached engineering receipts, covering strict wallet read/no-write, required migrations, fresh cross-tab state, Unknown admission, existing durable economics, R3 Gemini start freeze, actual composer/history host, exact Markdown/JSON identity, whole-row selection, Observatory financial invariants, creative sink confidence/correlation/late settlement, real xAI senders and a real mounted text-to-image Generate callback, Alibaba contracts and strict manifest/claim/current-version integrity. Complete per-file pass/fail provenance is in TARGETED_PASS_INDEX.json and the separate evidence archive. These are source-specific development checks, not a release grid.

Initial failures and corrections are preserved: stale inline-provenance assertion moved to the actual review sheet; renderer-only history fixture changed to a real DOM portal mount; fixed sleep in the rehearsal test replaced by a bounded wait for the same required reply; sender fixture corrected to the actual export/File input; actual-with-missing-amount bug corrected to Unknown; mounted Generate fixture selected the real titled control. No assertion weakened and no historical result rewritten.

Version check, project typecheck and production build pass (final logs/exit codes are in delivery evidence; inherited chunking warnings remain nonblocking). No dependency/version bump beyond 6.8.4.2. Permanent current manifest retains 17 blocking suites; original 11 claims plus 5 additive R1 claims remain registered. Sol did **not** run the complete grid.

**Lint remains FAIL due to pre-existing debt.** Initial whole-source baseline: 346 errors / 194 warnings. Final touched-file run: 94 errors / 57 warnings across 25 files. No new diagnostics after matching rule/severity/AST node/message/multiplicity and normalizing only embedded source line numbers. New/rewritten transcript, creative sink and timing modules are lint-clean. Existing hooks/lifecycle/compiler debt was not suppressed or refactored across unrelated accepted behavior. Full raw baseline/final diagnostics and the first line-number-sensitive comparison are preserved. This is an explicit residual engineering limitation, not a lint PASS.

Browser: Chromium 154, disposable synthetic transcript/profile/financial fixtures with external/provider paths blocked; 1920×1080, 1440×900, 1000px, light/dark, pinned/unpinned; long Free/Paid profiles, row-local exports and selected transcript sheet. Exact selected session `r1-browser-history-2` appears in both downloads. No owner DB, deletion, provider start or paid action. Screenshots and geometry are deterministic presentation evidence, not owner visual acceptance. Composer/menu/draft checks also have a final focused capture. The published Gemini voice menu fits the narrow viewport (x753, width220), selection/dismissal and Escape focus restoration pass; this is not native/provider-live voice acceptance. Browser harness selector and CJS-module interop corrections are preserved alongside their earlier failures.

## Owner smoke / startup

Use a separate clone; preserve existing Mac application data and credentials. Check the exact delivered SHA in DELIVERY_RECEIPT.json:

```bash
git clone --branch fix/v6.8.4.2-r1-owner-smoke https://github.com/tylerboor-gif/LocAI-Studio.git LocAI-v6842-R1-smoke
cd LocAI-v6842-R1-smoke
git rev-parse HEAD
npm ci
npm run dev
```

1. Pin/unpin the populated TAI rail at your usual and narrow widths; reach provider/voice, consent, session controls and transcript actions with pointer and keyboard. Confirm no lateral scroll or clipped right-edge controls.
2. View a retained conversation; read the full sheet, export Markdown and JSON from that exact row, compare ID/content, then Escape/Close. No deletion, replay or new session should occur.
3. Check the floating composer's appearance at 1920 and 1440; type multiline text and slash commands, navigate/minimize/restore, and confirm the draft remains unsent.
4. Enter Hub cold and re-enter/navigate/reload with your existing jobs, observing whether the actual Mac stall improves. This is still pending acceptance; no job execution is needed.
5. Check new creative attribution using the supplied deterministic receipts. Old Unrecorded-model rows should remain unchanged. No paid provider test is requested or authorized by this checklist.
6. Click model, amount, surface and blank parts of transaction rows; try Enter/Space and original ID buttons. Check exact detail/trace identity and accepted filters/totals.
7. Preserve the existing Hub artifact OWNER PASS and all historical exceptions; no new artifact or visual qualification is requested.

Source ZIPs, full-history bundle, raw evidence, changed-file inventory and external SHA256SUMS are delivered separately. No historical qualification artifact was relocated/deleted. Stable is untouched. Stop for owner smoke; Luna independent qualification requires separate authorization. No merge, issue closure or official release tag.
