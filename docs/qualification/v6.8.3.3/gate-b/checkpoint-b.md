# v6.8.3.3 Checkpoint B — Hub correctness

## B1 · #2 C-01 — owner verification-exception path

**Disposition: OPEN — OWNER-LIVE REQUIRED.** The owner's retained IndexedDB job is not reachable from the cloud container, so recovery of that record is not claimed.

What the evidence shows:
- The exported real revision-3 bytes hash to `3526af11` and pass native validity on all six files. The write-path native gate (`acceptArtifactWithExceptions`) would accept them.
- Every **evidence-side** guard holds on the real exported contract and evidence (`revision-evidence`, `pinned-revision`, `verification-not-passing`, `interactive-web-producer`, `native-checks-clean`).
- A reconstruction (exported contract/evidence/artifact plus the producer → repair → repair ceiling task graph named by the economics ledger, in the states `hubRepair.requestScopedRepair` writes) is **eligible**. The owner's locked record must therefore differ in a task-state guard that the export does not carry. Two plausible divergences are tested and named: an unfinished V&V task (`other-work-settled`) and an inconclusive failure class (`verification-only-failures`). Neither is asserted to be the owner's case.
- ac1–ac4 approved scripts use quoted `"1"` counts, and ac1 additionally counts an asset that LocAI inlines. Current `validateAcceptanceScript` refuses both for new approval. That makes them a host contract issue recorded under older validation. **The stored FAIL results are unchanged**; the diagnostic only discloses this.

What changed (no guard relaxed):
- `hubLifecycle.ts`: the former single `safeHalt && hasRevisionEvidence` conjunction is now `exceptionEligibilityTerms()`, 16 **named** guards with identical logic. `canAcceptWithExceptions` is `!ready && every term ok`. New read-only `exceptionEligibilityDiagnostic()`.
- `HubWorkspace.tsx`: `ExceptionEligibilityWhy` is a compact `<details>` under a stopped job's result card, shown only when the existing offer is closed. It lists the failing guard(s) and any host contract issue. It has no button, writes nothing, and reuses the existing `OwnerExceptionSheet` path when eligible.
- Untouched: `acceptArtifactWithExceptions` (lease, pinned bytes, native recheck, immutable exception note), `ownerReviewControlsAvailable`, all recorded evidence.

Owner action (Mac): open the retained Tesseract job and expand **"Why there is no owner-exception path"**. It names the exact guard. Report it, and the next build can fix a demonstrably wrong predicate or classification, or confirm the lock is correct.

Tests (targeted, executed in this session):

| File | Result |
|---|---|
| `tests/artifact-contracts/owner-exception-eligibility.tsx` (new) | PASS 5/5 |
| `tests/artifact-contracts/owner-verification-exceptions.ts` | PASS 4/4 |
| `tests/artifact-contracts/verification-truth.ts` | PASS 5/5 |
| `tests/hub-execution/gate-b-lifecycle.tsx` | PASS (all) |

## B2 · #3 D-01 — Mission Control full height

**Disposition: FIXED — OWNER VISUAL PENDING.**

Root cause (measured, Gate A): the bounded fill chain (`.main-content` → page mount → `.hub` → `.hub-main`) was already correct. `.hub-main` is the only vertical scroller and ends at the 12 px shell tail. The lost height was **above** `.hub`, in the Hub's `.studio-pagehead`:
1. an eyebrow ("HUB · STUDIO") repeating the active nav item;
2. a hero scoreboard whose 260 px role-lane column (`38-v6664-reissue.css`, `minmax(260px,1fr)`) stayed reserved after the lanes were folded, forcing the five KPIs onto two rows.

Fix, in the existing Hub height authority `29-v662.css` (no new override layer, no `vh` arithmetic):
- the Hub page head is compact: tighter padding, no redundant eyebrow, 22 px title, 22/15 px scoreboard numerals;
- a container query on the banner (`hub-banner`) folds the role lanes **and their reserved column** only when the banner itself is narrower than 1040 px. Lanes stay in Ledger and the rail; all five KPIs stay visible.

Measured after (`harness/b2.mjs`, FIXTURE job, Chromium):

| Viewport | Rail | Theme | Page head before → after | `.hub` height after | Doc scroll |
|---|---|---|---|---|---|
| 1920×1080 | pinned | dark | 147 → **97** px | 871 px (+50) | 0 |
| 1920×1080 | unpinned | dark | → 97 px | 871 px | 0 |
| 1440×900 | pinned | dark | 240 → **132** px | 656 px (+108) | 0 |
| 1440×900 | unpinned | light | → 97 px | 691 px | 0 |
| 1280×800 | pinned | dark | → 132 px | 556 px | 0 |

In every case `.hub` ends 12 px above the viewport (the shell tail), `.hub-main` is the only vertical scroller, and all five KPI labels are present. Screenshots: `gate-b/shots/b-hub-*.png`. Board/Team/Crew/Ledger, the expanded artifact preview and side-rail scrolling were not changed. Not tested here: real macOS rendering, zoom levels, touch.
