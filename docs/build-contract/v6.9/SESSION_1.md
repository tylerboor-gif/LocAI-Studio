_The kickoff for v6.9 session 1, as Ty gave it (26 December 2026)._

# v6.9 ("First Light") Session 1 — Archive `.14`, Single Batched Swift Pass, Unified `Today`/`Needs` Truth, Hub `Revise` Mac-Only Lock & iPhone Shelf Pictures / Standing Spotlight Search

## START & GUARDRAILS (verify before touching any file)
1. Confirm `v6.8.8.14` is merged onto `main` at `992bd7eb` (`package.json` reads `6.8.8.14`). If `main` does not yet include `v6.8.8.14`, **STOP** and report it.
2. **Archive branch (House Rule 16):** Create and push `archive/build-contracts-to-v6.8.8.14` from merged `main` (`992bd7eb`) BEFORE trimming anything. Then cut a fresh feature branch from `main` for `v6.9`. Keep `package.json` at `6.8.8.14` until Gate Z.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.14/CLOSEOUT.md`, `scripts/tai-native/Voice/VoiceModule.swift`, `scripts/tai-native/Voice/BargeIn.swift`, `scripts/tai-speech/TaiSpeechHelper.swift`, `scripts/tai-native/Senses/DesktopBridgeModule.swift`, `src/components/TaiToday.tsx`, `src/utils/tai/standing/today.ts`, `src/utils/tai/controls/hostApp.ts`, `src/pocket/review.tsx`, `src/pocket/files.tsx`, and `scripts/remote/tia-link.mjs`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
4. Save the 5-session `v6.9` plan as `docs/build-contract/v6.9/PLAN.md` and this kickoff verbatim as `docs/build-contract/v6.9/SESSION_1.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9/GATE_S1.md` (one row per item, DONE with file:line or NOT DONE with reason; explicitly flag every Swift file that was syntax-checked only in Linux and compiles/runs on the CI Mac VM).
5. **Single Batched Swift Pass (Sessions 1–4):** All Swift edits for `v6.9` Sessions 1–4 happen strictly in **Gate A** of this session (zero Swift in Sessions 2, 3, or 4).
6. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/*.test.mjs`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 1 push after Gate C and local verification pass. Wait for `sandbox-ci` on `locai-sandbox` (which compiles the Swift changes, runs Swift tests & native simulations, and verifies the quick lane) to turn green, then record the run URL (`[skip ci]`).
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Archive `v6.8.8.14` Build Contracts (House Rule 16)
- After pushing `archive/build-contracts-to-v6.8.8.14` from merged `main`, trim superseded `.14` session files (`SESSION_1.md`, `SESSION_2.md`, `GATE_S1.md`, `GATE_S2.md`) and `.13` leftovers if any per House Rule 16 (keeping `v6.8.8.14/PLAN.md`, `SESSION_3.md`, `CLOSEOUT.md`), and update any stale doc links in `AGENTS.md`, `BUILD_STATE.md`, `RESUME.md`, and `docs/LocAI_CODEMAP.md`.
- Write `docs/build-contract/v6.9/PLAN.md` summarizing the locked 5-session `v6.9` ("First Light") roadmap:
  - **Session 1:** Archive `.14`, single batched Swift pass (`interruptionRecognitionWindowMs` + `DesktopBridgeModule`), unified `Today`/`Needs` truth across Desktop & Mobile, Hub `Revise` Mac-only lock, opt-in iPhone Shelf pictures & standing Spotlight search.
  - **Session 2:** Mobile Generate i2i/video UX + full Redo + `gallery.add` upload with prompts; headless `runDebate` unlocking live iPhone Roundtable; 1-click "Distill to Build Plan".
  - **Session 3:** Cross-LocAI header & sub-view pill alignment sweep + `ActionsRunner.tsx` size-matched historical CI ETA progress bars.
  - **Session 4:** Desktop First Light Rev 8 + Mobile First Light v2 (`origin/design/tia-phone-first-light`) + live Pocket (Azelma) & local-weight warmup with rotating welcome lines + Cockpit-Free Welcome Front Door (Option A: quiet translucent top bar, sidebars collapsed until nav/expand).
  - **Session 5 + Gate Z:** Real-site errand acceptance, desktop app wrapper decision, `v6.9` closeout & milestone grid.

---

## Gate A: Single Batched Swift Pass (`VoiceModule.swift`, `TaiSpeechHelper.swift`, `DesktopBridgeModule.swift`)

### A1. Widen `interruptionRecognitionWindowMs` From `1500` → `3500` (`VoiceModule.swift` + `TaiSpeechHelper.swift`)
- **Cause:** Dec 24 owner-Mac live smoke showed Apple SpeechAnalyzer reporting recognized words `2,731 ms` after loud speech energy qualified, causing `interruptionDecision()` to reject valid barge-in with `energy-expired` (`> 1500 ms`).
- **Fix (exact parity across BOTH files):**
  1. Update `let interruptionRecognitionWindowMs: Double = 3500` in **`scripts/tai-native/Voice/VoiceModule.swift:63`** AND **`scripts/tai-speech/TaiSpeechHelper.swift:65`** so the `R2-POLICY` parity block matches identically.
  2. Inspect every caller in `scripts/tai-native/Voice/BargeIn.swift` (`safeToRetune`, `speechInProgress`, `energy`) and `VoiceModule.swift:721` (`ambient.echo`) to ensure `3500 ms` behaves cleanly (e.g., if `ambient.echo` or `safeToRetune` should keep its own bound or works cleanly at `3500 ms`, document the reasoning explicitly).
  3. Update any Swift/barge-in simulation tests (`tests/support/voice-bargein/`, `bargein-sim.mjs`, etc.) pinned to the old `1500 ms` threshold under Rule 19, and add a regression case proving a `2,731 ms` recognition arrival after qualified energy now returns `interrupt-speech` instead of `energy-expired` (while `> 3500 ms` still expires). Record all test updates in `docs/TEST_DISPOSITION.md`.

### A2. `DesktopBridgeModule.swift` Multi-Window Chrome Read & Stale Wording Audit
- Inspect `scripts/tai-native/Senses/DesktopBridgeModule.swift` (and `scripts/tai-native/Senses/DesktopBridgeRules.swift` / `fixture-senses.mjs`):
  1. Verify multi-window Chrome active-tab resolution (`windowsScript` / `browserTab`) cleanly skips LocAI's own loopback tab across all open Chrome windows AND also checks non-active tabs / secondary windows without failing when WindowServer order puts a minimized or utility Chrome window first; return clear structured `reason` codes for `route.desktopRead`.
  2. Sweep `DesktopBridgeModule.swift` and `fixture-senses.mjs` for any leftover `"Abilities › This Mac"` string and update it to `"Abilities › Permissions & Sources"` (closing the `.11` carried item).
  3. Update `scripts/tai-native/build.mjs` / Swift tests cleanly; flag every touched `.swift` file in `GATE_S1.md` for macOS compilation on `locai-sandbox`.

---

## Gate B: Unified `Today` / `Needs you` Truth Across Desktop `Today`, Desktop Neural Web & iPhone `Now`

### B1. Root-Cause Reconciliation (`src/components/TaiToday.tsx`, `src/utils/tai/standing/today.ts`, `src/utils/tai/needsTy.ts`, `src/utils/tai/link/mindSide.ts`, `src/pocket/screens.tsx`)
- **Observed on Ty's Mac & iPhone (Dec 26):** Three surfaces disagreed on the same Mac at the same second:
  - Desktop `TIA › Today`: showed **`NEEDS YOU: 14`** (`5 yours · 0 suggestions · 9 ideas`) and zero Hub jobs, plus the stale subtitle **`"TIA keeps an eye on things only while LocAI is open."`** even while `TIA Home` (`Keep going when LocAI is closed`) was active.
  - Desktop TIA Neural Web: showed **`9 ideas`** and **`17 changes while you were away`**.
  - iPhone `Now`: showed **`Today 11`** / **`"Afternoon, boss. 11 things need you."`** (the 11 waiting/stopped Hub jobs from `needsTy.ts` like `"smoke"`), with zero open loops or ideas.
- **Architectural fix (one canonical model, honest category separation):**
  1. Create/unify one pure helper (e.g., `src/utils/tai/standing/todayTruth.ts` or extending `today.ts` + `needsTy.ts`) that classifies every pending item cleanly into **distinct, non-overlapping buckets**:
     - **Needs your decision (`decisions`):** Pending TIA approvals, waiting/stopped Hub jobs from `needsTy.ts` (including results waiting for Ty), and open errands awaiting input.
     - **Your list (`yours`):** Open personal loops (`loops`).
     - **Suggestions (`suggestions`):** Proactive beat suggestions.
     - **Ideas (`ideas`):** Analyst proposals (`openProposals`).
     - **While you were away (`away`):** Unseen `TIA Home` / Sleep changes since last looked.
  2. **Desktop `TIA › Today` (`TaiToday.tsx`):**
     - Subscribe to `needsTy` (Hub jobs waiting for Ty) and show a dedicated **`Hub & Decisions`** filter chip + rows right inside `Needs you` (each with **Open in Hub** and a quiet **Archive / Dismiss** action so old stopped `"smoke"` jobs can be cleared cleanly in one click instead of haunting both Mac and iPhone forever!).
     - Display clear sub-counts in the `NEEDS YOU` stat card (`X decisions · Y yours · Z suggestions · W ideas`) so the headline number is 100% transparent and matches the chips below it.
     - **Fix the stale subtitle:** Read `TIA Home` / `Keep going when LocAI is closed` state — when enabled, say **`"TIA keeps an eye on things even while LocAI is closed."`**; only say `"only while LocAI is open"` when `TIA Home` is actually turned Off.
  3. **iPhone `Now` & `Today` (`mindSide.ts`, `src/pocket/screens.tsx`):**
     - Carry the same canonical category counts over `TIA Link` so iPhone's `Now` badge (`Today N`) and headline (`"N things need your decision"`) strictly count **`decisions`** (approvals + Hub jobs needing Ty — matching Desktop `Today`'s `Decisions` count **to the exact integer!**), while iPhone's `Today` screen clearly lists **`Needs your decision`**, **`Your list`**, and **`Ideas`** in clean sections so nothing conflicts or disappears.
  4. **Desktop Neural Web (`TaiCompanion.tsx`):** Keep the neural web focused on concise non-urgent background lights (`N ideas`, `M changes while you were away`) and add a clear tooltip/label consistent with `Today`'s exact bucket names (and make sure dismissing/clearing an item updates all three surfaces immediately).

---

## Gate C: Hub `Revise` Locked Mac-Only & Opt-In iPhone Shelf Pictures + Standing Spotlight Search

### C1. Lock ALL Remote Hub `Revise` Actions Mac-Only (`src/utils/tai/controls/hostApp.ts`, `src/pocket/review.tsx`)
- **Ty's ruling (Dec 26):** Keep Hub `Revise` Mac-only across all Hub job kinds for `v6.9` (mobile `Revise` returns post-`v6.9` after the Hub harness redesign).
- **Fix:**
  1. In `src/utils/tai/controls/hostApp.ts` (`linkDesk.verdict`), enforce:
     `if (a.remote && a.action === 'revise') return { ok: false, code: 'mac-only', reason: 'Revising a Hub job stays on your Mac for now.' };`
     (alongside existing `reject` and `code` `accept` Mac-only rules; non-code `accept` and sealed `Try it here` / document file previews stay live on iPhone!).
  2. In `src/pocket/review.tsx`, remove the `Revise` button / revise form on remote review cards and show a calm Mac-only line (`"Revise or reject on your Mac."`), keeping `Try it here`, file reader, and non-code `Accept` untouched.
  3. Update `tests/live-session/v68814-s3-files-review-push.ts` and `tests/mounted-ui/v68814-s3-pocket-files-review.tsx` under Rule 19 (log in `docs/TEST_DISPOSITION.md`) to assert remote `revise` returns `mac-only` and never invokes `commands.sendBack`.

### C2. Opt-In Shelf Pictures & Standing Spotlight File Search on iPhone (`src/components/TaiShelfPanel.tsx`, `scripts/tai-store/`, `scripts/remote/tia-link.mjs`, `scripts/remote/link-tickets.mjs`, `src/pocket/files.tsx`, `src/pocket/reader.tsx`)
- **Privacy invariant (House Rule 1):** Both capabilities are **OFF by default** and can **only be turned ON at the Mac** (under `TIA › Abilities › Permissions & Sources` — monotonic tightening means the phone can turn them OFF or view them read-only, never loosen them!). Never expose raw filesystem paths over `TIA Link`.
- **Shelf Pictures (opt-in toggle on Mac: `"Include Shelf pictures on your phone"`):**
  1. When enabled on Mac, `file.find` includes safe image files (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.heic`) inside Ty's consented Shelf folders (still re-checking Shelf folder consent, symlinks, and exclusions on every read!).
  2. In `scripts/remote/link-tickets.mjs`, add `png`, `jpg`, `jpeg`, `webp`, `gif`, `heic` MIME types to `typeOfFile` so `/link/v1/file/<ticket>` renders inline previews cleanly in `src/pocket/reader.tsx` (preview-first + iOS `"Share or save"`).
- **Standing Spotlight Search (opt-in toggle on Mac: `"Let your phone search files in approved folders with Spotlight"`):**
  1. Scoped strictly to Ty's **approved Shelf folders** (passed as `-onlyin <folder>` arguments to `mdfind` / existing Spotlight helper, never whole-disk unscoped searches!) so searching in `pocket/` › `Files` can find matching files by content/metadata inside consented folders without popping a Mac card per search.
  2. Return opaque `fileId`, `name`, `folder`, `size`, `modifiedAt`, `kind`, and `matchedBy: 'name' | 'spotlight'` — zero raw paths! When off, `Files` behaves identically to `.14` (name match on Shelf text/Markdown/PDF/Word only) and shows a quiet 1-line hint pointing to `TIA › Abilities › Permissions & Sources` on Mac.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and log any Rule 19 test updates in `docs/TEST_DISPOSITION.md`:
   - `tests/live-session/v69-s1-today-and-files.ts`: proves unified `Today`/`Needs` bucket parity across Desktop `Today`, Desktop Neural Web, and `TIA Link` (`decisions` count matches identically across desktop & phone; stale `"only while LocAI is open"` copy updates when `TIA Home` is on); proves Hub `revise` returns `mac-only` remotely; proves Shelf pictures and scoped `-onlyin` Spotlight search are OFF by default, monotonic (phone cannot turn ON), return zero raw paths, and serve valid image MIME types via `/link/v1/file/<ticket>`.
   - `tests/mounted-ui/v69-s1-today-ui.tsx`: renders `TaiToday` verifying Hub waiting jobs appear cleanly under `Needs you` with transparent counts, truthful `TIA Home` subtitle, and one-click Hub open/dismiss.
   - Swift/barge-in parity & regression tests updated for `interruptionRecognitionWindowMs = 3500` (proving `2,731 ms` passes and `> 3500 ms` expires, plus `VoiceModule.swift` === `TaiSpeechHelper.swift` parity).
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node --test scripts/remote/*.test.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
3. Write `docs/build-contract/v6.9/GATE_S1.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` with a crisp **≤8-minute Mac + iPhone check** (including rebuilding the 2 touched Swift apps `LocAI Voice.app` & `LocAI Senses.app` via `npm run tai:native-check`, testing barge-in interruption, confirming Desktop `Today` and iPhone `Now` agree on `Decisions`, confirming Hub `Revise` is Mac-only on iPhone, and toggling Shelf pictures + scoped Spotlight on Mac and opening a Shelf picture on iPhone).
4. Make **one single CI-triggering push** on the new `v6.9` branch. Wait for `sandbox-ci` on `locai-sandbox` to finish green (confirming Swift compilation + Swift tests + quick lane all pass); record the green run URL (`[skip ci]`). Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

Target total time from start to final push: ~1hr (goal, not a requirement).
