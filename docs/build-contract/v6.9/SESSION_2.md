_The kickoff for v6.9 session 2, as Ty gave it._

# v6.9 ("First Light") Session 2 — Mobile Generate Modes, Full Video/Source Redo & `gallery.add`, Shared Headless `runDebate` (Live iPhone Roundtable), 1-Click "Distill to Build Plan"

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/loving-wright-aojtfz` at tip `90de1f8b` (Session 1 CI run `52028801433` green on `3d9e635b`; `package.json` stays `6.8.8.14` until Gate Z).
2. **ZERO SWIFT CHANGES in Session 2:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/PLAN.md`, `docs/build-contract/v6.9/GATE_S1.md`, `contracts/tia-link/schema.json`, `src/utils/tai/link/protocol.ts`, `scripts/remote/tia-link.mjs`, `scripts/remote/link-look.mjs`, `src/pocket/composer.ts`, `src/pocket/gallery.ts`, `src/pocket/rim.ts`, `src/pocket/camera.ts`, `src/pocket/link.ts`, `src/utils/tai/link/worldsDesk.ts`, `src/utils/tai/link/worldsGallery.ts`, `src/utils/tai/link/worldsMake.ts`, `src/utils/roundtable.ts`, `src/utils/tai/transcriptStore.ts`, and `src/components/TaiTranscriptHistory.tsx`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
4. Save this kickoff verbatim as `docs/build-contract/v6.9/SESSION_2.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9/GATE_S2.md` (one row per item, DONE with file:line or NOT DONE with reason).
5. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node --test scripts/remote/*.test.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 2 push after Gate C and local verification pass. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Deflake Older TIA Link Test Helper Timing Race
- Session 1 noted an older TIA Link network test (`scripts/remote/tia-link.test.mjs` or `tests/support/pocket-app/rig.mjs`) can occasionally flake under load when the server refuses a request while the test client is still writing its request body (EPIPE / early socket close before response read).
- Locate that exact test helper race, ensure the client drains/reads the refusal cleanly instead of racing socket close, verify it passes cleanly across 10 consecutive runs, and log the fix in `GATE_S2.md`.

---

## Gate A: Mobile Generate Modes Discoverability, Full Video/Source-Image Redo & `gallery.add`

### A1. Make i2i, Multi-Image Edit, Text-to-Video & Image-to-Video Unmistakable on `pocket/` Generate (`src/pocket/composer.ts`, `src/pocket/worlds.tsx`, `src/pocket/pocket.css`)
- **Reality check:** `worldsMake.ts` already executes `text-to-image`, `image-to-image`, `multi-image-edit`, `text-to-video`, and `image-to-video`, and `composer.ts` already has the `+` attach button and caption line — yet on iPhone Generate (especially after Redo), users only notice text-to-image.
- **Fix:**
  1. Surface a crisp, always-visible **mode indicator pill/line** right inside the Generate composer header/caption (`Text → Image`, `Image → Image`, `Multi-Image Edit`, `Text → Video`, `Image → Video`) AND show a clear **`+ Photo` / `Add image`** affordance when the chosen model accepts source images (`M()?.sources?.max > 0`), plus a quick **`Pictures` / `Video`** filter pill on the `Choose` screen so jumping straight into Video or Image-to-Image takes one tap.
  2. When a Gallery image lands via **Redo**, do **NOT** trap the user behind `tweak: true` with `Change it` / `Make it move` hidden: keep the controls editable AND offer direct **`Change it` (i2i edit)** and **`Make it move` (i2v)** actions right on the redone image (or a 1-tap toggle between editing the recipe vs. using the redone image as a source input!).

### A2. Full Redo Hydration — Video Clips & Stored Source Input Images (`src/utils/tai/link/worldsGallery.ts`, `src/pocket/gallery.ts`, `src/pocket/composer.ts`)
- **Fix `worldsGallery.ts` (`redoOf` + `gallery('redo', ...)`):**
  1. **Support video clips:** Remove `if (isClip(r)) return no('refused', 'Redo works on pictures for now.');`. For video entries, look up the matching video maker in `makers`, hydrate `duration`, `resolution`, `shape` (`aspectRatio`), `negativePrompt`, and mode-specific values via `fitValues()`, and return them cleanly (returning `retired` with kept prompt if the video model is no longer offered).
  2. **Preserve stored source images on Redo:** Read stored source images from IndexedDB using the same tiered keys `useStorage.ts` writes: `in:<id>:0..n-1` (falling back to `prev-in:<id>:<i>`), or singular `in:<id>` (falling back to `prev-in:<id>`). Include lightweight thumbnail/preview references (e.g., `sources: Array<{ gallerySource: { id, index }, thumb, ratio }>` or `gallery` reference resolved server-side on `make` without blasting giant base64 strings over the WebSocket!) so redoing an `image-to-image`, `multi-image-edit`, or `image-to-video` entry restores the original source picture(s) straight into `composer.ts`'s `sources` strip and immediately switches the composer into `Image → Image` / `Multi-Image Edit` / `Image → Video`!
  3. **In `src/pocket/gallery.ts`:** Show the **`Redo`** button (and allow press-and-hold **Redo** bud) on **video clips** too, removing `"Redo works on pictures for now"` from the video caption.

### A3. Mobile Upload to Gallery With Prompts (`gallery.add`)
- **Contract & Lane (`contracts/tia-link/schema.json`, `src/utils/tai/link/protocol.ts`, `scripts/remote/tia-link-protocol.mjs`, `scripts/remote/link-look.mjs`, `scripts/remote/tia-link.mjs`, `src/utils/tai/link/worldsGallery.ts`, `src/utils/tai/link/worldsDesk.ts`, `src/pocket/camera.ts`, `src/pocket/link.ts`, `src/pocket/gallery.ts`, `src/pocket/worlds.tsx`):**
  1. Add `'gallery'` to `look.for` (`enum: ["her", "composer", "gallery"]` in `schema.json`, `protocol.ts`, `link-look.mjs` with `EACH.gallery = 8`) AND add `'gallery.add'` intent (`{ picture: string, prompt?: string }`) to `schema.json`, `protocol.ts`, `tia-link.mjs`, and `FEATURES`.
  2. **Respect Gallery Lock:** `gallery.add` checks `locked(b.device)` just like every other Gallery intent (refusing with `locked` if the Gallery is locked on Mac and not unlocked for this phone).
  3. **Crisp upload quality (`src/pocket/camera.ts`):** Add an optional `maxDim` parameter to `readyPicture` / `readyFile` (defaulting to `LONGEST = 1600` for `her` and `composer`, and `3072` px JPEG/PNG up to `6 MB` with EXIF/GPS stripped for `to: 'gallery'`) so uploaded photos stay crisp in the Mac Gallery.
  4. **Mac filing (`worldsGallery.ts` / `worldsDesk.ts`):** On `gallery.add`, take the uploaded picture once from the single-use `look` slot, file it through `App.tsx`'s existing `addEntryFiled` (`provider: 'upload'` or the Gallery's canonical manual-upload `HistoryEntry` shape — inspect `Gallery.tsx` / `useStorage.ts` to match LocAI's exact manual upload record format!), verify it landed in `idbGet('meta:<id>')`, and return `{ id, ratio, day }` so the phone wall refreshes immediately.
  5. **Phone UI (`src/pocket/gallery.ts` / `src/pocket/worlds.tsx`):** Add a clean **`+ Add`** button in the mobile Gallery header (disabled/honest when Gallery is locked or tab isn't awake) opening a compact sheet: pick a photo from Photo Library or Take a picture, type an optional prompt/note (stored as `prompt`), tap **Add to Gallery**, and show honest `"In your Gallery on your Mac"` only after `gallery.add` confirms filing.

---

## Gate B: Shared Headless `runDebate` Engine & Live Multi-Seat iPhone Roundtable

### B1. Extract Shared `runDebate` Engine + Safe Store Sync (`src/utils/roundtableRunner.ts`, `src/utils/roundtableStore.ts`, `src/components/RoundtableWorkspace.tsx`, `src/App.tsx`)
- **Critical architecture notes from code inspection:**
  - `RoundtableWorkspace` is already kept alive via `<KeepAlive>` in `App.tsx` (so tab switches already preserve it).
  - **HOWEVER**, `RoundtableWorkspace.tsx:326` runs `useEffect(() => { if (loaded) void saveProjects(PROVIDER, projects); }, [projects, loaded]);` — meaning if an external caller (`worldsDesk.ts`) writes a phone-started Roundtable directly into IndexedDB without syncing the mounted `RoundtableWorkspace`, React's next save will overwrite and lose the phone's Roundtable!
- **Clean solution (zero state race, one single orchestration engine):**
  1. Create **`src/utils/roundtableRunner.ts`** extracting the core sequential turn-rotation, `viewFor`/`viewIdsFor`, `systemFor` + `verdictInstruction`, `seatParamsFor`, shared broker `BudgetRef` (`hard` / `advisory`), `shouldRecoverSeat` single-continuation recovery, `outputLimitNotice`, `takeInterruptedUsage` honest Stop booking, and `spendRefusalLine` / `operationStopSummary` loop out of `RoundtableWorkspace.tsx` into a pure, framework-free async runner (`runRoundtableDebate(...)`) with clean callbacks (`onSeatStart`, `onChunk`, `onMessage`, `onSpend`, `onOutcome`, `onDone`).
  2. Create a lightweight shared store/sync seam (e.g., `src/utils/roundtableStore.ts` wrapping `loadProjects('compare')` / `saveProjects('compare')` with a listener subscription) that BOTH `RoundtableWorkspace.tsx` and `worldsDesk.ts` use — so any Roundtable created or appended from Ty's iPhone appears live inside desktop **Roundtable** immediately and can never be clobbered by stale React state!
  3. Refactor `RoundtableWorkspace.tsx` to call `runRoundtableDebate(...)` directly (keeping all existing desktop features intact: Producer `write_file`, project files, LocAI Source blackboard, draft tickets, `onRunAppTool`, `onSeatSpend`, `onStartHubJob`).

### B2. Wire Live Multi-Seat Roundtable Over `TIA Link` (`src/utils/tai/link/worldsDesk.ts`, `src/pocket/rim.ts`, `src/pocket/composer.ts`, `src/pocket/state.ts`, `src/pocket/link.ts`)
- **Remove `TABLE_LATER` stub in `worldsDesk.ts` and `rim.ts`!**
- **Honest D67 boundary:** Runs whenever LocAI's Chrome tab is awake (same `"LocAI tab isn't awake on your Mac"` banner when Chrome is closed/frozen, because provider keys, senders, and project store live in the page).
- **Server / Desk side (`worldsDesk.ts`):**
  1. Update `admitAsk` for `surface === 'roundtable'`: validate `seats` (≥ 2 valid seats from `composerContract.roundtable.seats`, each with an available key via `d.hasKeyFor`), `preset` (from `STANCE_PRESETS`), `rounds` (clamped to `1..MAX_ROUNDS`), `hard` / `target` spend posture, and per-seat `values` via `fitAsk`.
  2. Compute pre-flight estimate using `tableCost` logic and enforce BOTH Zero-egress, phone daily spend cap (held in `tia-link.mjs` from `work.quote`), and the room's Hard Stop / Spend Target!
  3. Create or continue a real `ChatProject` Roundtable in the shared `roundtableStore` (titled from the first prompt, with `cfg` built from the phone's seats, models, per-seat params/tools, preset, rounds, and spend posture — leaving the user's open desktop Roundtable selection untouched unless they open it), and execute `runRoundtableDebate(...)`!
  4. Stream each speaker's turn cleanly back to the phone via `ask.delta` (carrying optional `speaker`, `label`, `model`, `turnIndex` metadata — add optional fields to `schema.json` / `protocol.ts` so existing single-model Interact `ask.delta` stays 100% backwards-compatible!), settle actual total spend on `ask.done`, and support **Stop** (`work.stop`) mid-debate (aborting cleanly and booking any partial spend honestly).
- **Phone UI (`src/pocket/rim.ts`, `src/pocket/composer.ts`, `src/pocket/state.ts`):**
  1. Remove the `"arrives in v6.9"` copy from `rim.ts`'s `empty()` message (`"They answer in turn, and each one hears the others. What you ask is kept in Roundtable on your Mac."`).
  2. Render multi-seat streaming and completed Roundtable responses cleanly in the Interact/Roundtable thread view (`composer.ts` `drawChat()`), attributing each seat's reply with its colored provider dot + speaker name (`Claude`, `Gemini`, `Grok`, etc.) and spend/receipt metadata, and retaining `conversation` (`projectId:chatId`) so follow-up turns continue the same table!

---

## Gate C: 1-Click "Distill to Build Plan" (TIA, Interact & Roundtable → Frozen `.md` + Hub Handoff)

### C1. Shared Verbatim Transcript Distiller (`src/utils/distillBuildPlan.ts`)
- **Reality check:** TIA's retained conversations are full JSON records in `.locai/tai/store/kv` (`loadTaiTranscript()` / active `TaiSessionV1`, keeping up to 20 conversations / 30 days by default), Interact chats live in `conversationStore`, and Roundtable debates live in `roundtableStore`.
- **Build one clean, shared distillation module (`src/utils/distillBuildPlan.ts`):**
  1. Normalize any of the three conversation shapes into one verbatim turn stream (`normalizeTranscript` for TIA `TaiSessionV1`, Interact `ChatMessage[]`, and Roundtable `RoundtableMessage[]` — preserving speaker attributions, file names, and concrete decisions without silently dropping turns).
  2. Build a crisp, registered distillation prompt (register in `src/utils/instructions/registry.ts` so `tai-persona-registry` passes on the first try!) that produces a **frozen Markdown Build Plan** formatted cleanly for `Hub › Build from a plan`:
     - `# <Title> — Build Plan`
     - `## Goal & Scope`
     - `## Locked Decisions`
     - `## Architecture & Files`
     - `## Ordered Phases / Steps`
     - `## Verification & Acceptance Checks`
     - `## Out of Scope`
     - `## Claim Appendix` (grounded facts/decisions traced back to turn numbers `[T1]`, `[T4]`, etc., never inventing unverified file paths or claims).
  3. **Respect Zero-egress & cost honesty:** Let the user run distillation with either their chosen paid model (showing estimated cost upfront and booking real spend to Global Ledger) OR a local model (Qwen/Gemma, `$0`, works offline under Zero-egress). Support **Stop / Cancel** cleanly!
  4. Never silently claim a plan was saved or sent to Hub until the user explicitly clicks **Download `.md`** or **Open in Hub › Build from a plan** (which pre-fills Hub's "Build from a plan" composer/upload slot without starting any job automatically — House Rule 2!).

### C2. Wire the 1-Click Button Across All Three Surfaces
- **TIA (`src/components/TaiTranscriptHistory.tsx`):** Add a clean **`Distill to Build Plan`** button inside `TaiTranscriptReview` (beside `Export conversation`, working on both the active live conversation and any retained conversation in `TIA › Activity`, with an honest note when a conversation has no turns yet).
- **Interact & Roundtable:** Add the same compact **`Distill to Build Plan`** action in Interact's conversation header/actions and Roundtable's room header/actions (alongside existing Export / Send to Hub) opening one shared preview modal (`src/components/DistillPlanModal.tsx`, built strictly from shared `src/components/ui` blocks — zero new design-lint allowlist entries!) showing:
  - Model picker (defaulting to current conversation model or local free model if Zero-egress is on) + estimated cost,
  - Live streaming preview of the generated `.md` build plan + Claim Appendix,
  - Two clean buttons once ready: **`Download .md`** and **`Open in Hub › Build from a plan`** (navigating straight to Hub with the frozen plan loaded and ready for Ty's review — never auto-starting!).

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and log any Rule 19 test updates in `docs/TEST_DISPOSITION.md`:
   - `tests/live-session/v69-s2-mobile-gen-and-gallery.ts`: proves `gallery.redo` works on video clips AND hydrates stored source images (`in:<id>`, `in:<id>:<i>`, `prev-in:<id>`); proves `gallery.add` over `TIA Link` honors Gallery lock, enforces `look` slot SHA-256 + EXIF strip, files into Mac Gallery, and returns valid metadata.
   - `tests/live-session/v69-s2-roundtable-and-distill.ts`: proves shared `runRoundtableDebate` runs multi-seat Roundtable over `TIA Link` (`ask { surface: 'roundtable' }`), streams per-seat `ask.delta`, enforces Hard Stop & phone daily spend cap, supports mid-debate Stop with honest spend booking, syncs cleanly with `roundtableStore` without React clobbering, and proves `distillBuildPlan.ts` normalizes TIA/Interact/Roundtable transcripts verbatim, respects Zero-egress, and hands a frozen `.md` + Claim Appendix to Hub without auto-starting.
   - `tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx`: renders `pocket/` Generate (mode badge, video/picture filter, Redo with source image + `Change it` / `Make it move`), Gallery (`+ Add` sheet + video Redo), multi-seat Roundtable chat attribution in Chromium (`440×956` & `375×812`), plus desktop `TaiTranscriptReview` & `DistillPlanModal` UI.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node --test scripts/remote/*.test.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
3. Write `docs/build-contract/v6.9/GATE_S2.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` noting **zero Swift changed** plus a **≤10-minute Mac + iPhone check** (test i2i & video Redo on iPhone, upload 1 photo with a prompt via Gallery `+ Add`, run a cheap 2-seat 1-round Roundtable from iPhone and verify it appears live in desktop Roundtable, and click **Distill to Build Plan** on a real TIA conversation and hand it off to `Hub › Build from a plan`).
4. Make **one single CI-triggering push** on `claude/loving-wright-aojtfz`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`). Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

Target total time from start to final push: ~1hr (goal, not a requirement)
