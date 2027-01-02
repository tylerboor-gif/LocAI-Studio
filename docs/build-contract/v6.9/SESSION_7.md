# v6.9.0 ("First Light") Session 7 — Errand/iPhone Completion Fixes, Spine Trap #6 Warm-Cache Preservation, iPhone Live Working State & Desktop Stage Polish

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/loving-wright-aojtfz` at tip `48bcebf9` (Session 6 CI run `53049155526` green on `59874ee7`; **PR #137** is open into `main` and ON HOLD pending clean real Mac + iPhone acceptance). Keep version at **`6.9.0`** in all 5 canonical places (`package.json`, `package-lock.json` twice, `src/types.ts`, `src/utils/bench/suites.ts`, `src/pages/Releases.tsx`).
2. **GOLDEN RULE (zero band-aids):** Every fix in this session must be a first-class, product-wide design solution that permanently elevates LocAI/TIA and carries forward intact into the post-`v6.9` Unified Spine.
3. **ZERO SWIFT CHANGES in Session 7:** Do NOT touch any `.swift` file, `scripts/tai-native/build.mjs`, `observe.js`, or `commit-rules.mjs`. All 5 Mac apps stay untouched (`npm run tai:native-check` should report all 5 "up to date").
4. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/GATE_S6.md`, `docs/build-contract/v6.9/CLOSEOUT.md`, `src/utils/tai/errands/errand.ts`, `src/utils/tai/turn/tools.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/brains/hybridBrain.ts`, `src/utils/tai/capabilities/actionTruth.ts`, `src/utils/tai/capabilities/actionState.ts`, `scripts/remote/link-bookings.mjs`, `scripts/remote/tia-link.mjs`, `scripts/remote/remote-tai.mjs`, `contracts/tia-link/schema.json`, `src/utils/tai/link/protocol.ts`, `src/utils/tai/link/mindEvents.ts`, `src/utils/tai/sessionController.ts`, `src/utils/tai/remote/remoteRelay.ts`, `src/pocket/talk.ts`, `src/pocket/screens.tsx`, `src/pocket/state.ts`, `src/pocket/main.tsx`, `src/pocket/tiaBody.ts`, `src/components/TaiTermsCard.tsx`, `src/components/TaiAppHost.tsx`, `src/components/TaiDelivery.tsx`, `src/components/tai/TaiCompanion.tsx`, `src/components/tai/stageLayout.ts`, `src/components/tai/useTaiDock.ts`, `src/App.tsx`, and `src/utils/firstLight.ts`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
5. Save this kickoff verbatim as `docs/build-contract/v6.9/SESSION_7.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9/GATE_S7.md` (one row per item, DONE with file:line or NOT DONE with reason). Keep `docs/build-contract/v6.9/` strictly under the 400 KB limit enforced by `node scripts/check-no-artifacts.mjs`.
6. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node --test scripts/remote/*.test.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 7 code push after Gate C and local verification pass. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Do NOT merge PR #137 and do NOT dispatch `milestone-full-grid.yml`.** Ty runs real Mac + iPhone acceptance first, then runs the milestone grid on `locai-sandbox` and merges.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.

---

## Gate 0: Close the 4 Live-Smoke Root Causes in Errands, `sendLonger`, `booking.needs` & Promise Truth

### 0.1 Never Allow AFM3's Enum to Overwrite `booking.site` (`src/utils/tai/errands/errand.ts`)
- **Live smoke root cause (Jan 1 Step 2d, `tai-mydim24l-m9oh27.json`):** Turn 0 created an errand for `site: 'practice'`. On Turn 2 (*"Leaving January 19th and returning January 21st."*), Ty did not repeat the site name, yet `reviseErrand()` fell back to `v.site` from AFM3's `REVISE_SCHEMA` enum (`['parkrdu', 'practice', 'none']`) — AFM3 hallucinated `'parkrdu'` (choice #0), silently overwriting `'practice'` with `'parkrdu'` and launching **ParkRDU** in `LocAI Browser`!
- **First-class fix:**
  1. Never trust AFM3's `v.site` enum over Ty's actual words: only set or change `site` when `siteNamed(text)` matches his message (or, on `startErrand` with a `hint` when `text` has no site, `siteNamed(hint)` — and NEVER overwrite an already-set `e.booking.site` when `siteNamed(text)` is `null`).
  2. Put `'none'` first in `ERRAND_SCHEMA` and `REVISE_SCHEMA` `site` choices (`['none', 'parkrdu', 'practice']`) and reinforce in its description: `"Only when he explicitly names it in this message; otherwise none."`

### 0.2 Route `booking.state === 'needs'` Directly at Host AND Support `needs` Natively on iPhone (`src/utils/tai/errands/errand.ts`, `scripts/remote/link-bookings.mjs`, `scripts/remote/tia-link.mjs`, `contracts/tia-link/schema.json`, `src/utils/tai/link/protocol.ts`, `src/pocket/`)
- **Live smoke root cause (Jan 1 Step 2b, `tai-mydhxrjw-hzmbjs.json`):** TIA asked *"To go on with the practice site I need the licence plate. What is it?"* (`booking.state === 'needs'`, `read.kind === 'values'`). Ty replied **`"123 DMO."`** on iPhone:
  1. `answersPlainly()` (`errand.ts:489`) returned `false` because `'kind' in q`, bypassing `reviseBooking()` and dumping `"123 DMO."` onto Qwen (which called 0 tools and bluffed *"Got it, 123 DMO. I'll book the parking..."*).
  2. `link-bookings.mjs` only pushed `'asking' | 'step' | 'changed'` steps to iPhone — never `'needs'` — leaving the licence-plate form trapped on a Mac-only popover while Ty was away from his Mac!
- **First-class fix (both voice/text AND visual card parity on iPhone):**
  1. **Host conversational routing (`errand.ts`):** When `read?.kind === 'values'` (waiting for plate, lot, times, etc.) and Ty's next message in the same conversation is not a question (and not a brand-new `asksPlainly` booking), `answersPlainly()` MUST return `true` so `reviseBooking()` extracts the requested detail immediately at the host (with a clean deterministic fallback for single-need values like a licence plate when `plateOf(text)` is valid and AFM3 misses or stalls), sends it to `routes.provide(...)`, and advances directly to the exact-terms / Face ID step without touching Qwen!
  2. **Native iPhone `needs` prompt (`link-bookings.mjs`, `tia-link.mjs`, `contracts/tia-link/schema.json`, `src/pocket/`):**
     - When a booking enters `state === 'needs'` (for an active/recent remote turn or visible in iPhone `Today` / `Needs you`), publish the waiting detail request over `TIA Link` (using the booking's real `bookingId`, `siteName`, `needs` labels from `NEED_WORD`, and `page` host — never model-written strings) and allow the paired iPhone to submit the detail(s) back to `bookings.provide(...)` (or `bookings.stop(...)`) over `TIA Link` (validated by the launcher's existing kind checks; no Face ID needed just to supply a plate/time, while commit button presses stay strictly Face ID–gated!).
     - Render a clean, dismissible detail form in `src/pocket/` (accessible right on `Talk`/`Thread`/`Today` when waiting, and auto-dismissed the instant the booking advances — e.g., if Ty answered by voice `"123 DMO."` instead of typing in the form!).
     - Update `contracts/tia-link/schema.json` + fixtures cleanly so all `scripts/remote/*.test.mjs` pass.

### 0.3 Atomic `sendLonger` (`goesOn`) Around In-Flight Errand/Browser Transitions (`src/utils/tai/errands/errand.ts`, `src/utils/tai/sessionController.ts`, `src/utils/tai/remote/remoteRelay.ts`)
- **Live smoke root cause (Jan 1 Step 2d, `tai-mydim24l-m9oh27.json`):** Part 1 (`"Leaving January 19th and returning January 21st."`) marked `errand-mydim2dqvgam` `ready`, cleared `asked` (`setAsked(null)`), and started `goOn()` (launching `LocAI Browser`). 3.8 s later, `"Please proceed with booking."` arrived via `goesOn` (`sendLonger`), aborted `a-apple-r2` mid-`goOn()`, and re-ran the full sentence — which found `asked === null` and `read === null`, missed the errand completely, and dumped onto Qwen while the orphaned browser window sat stalled!
- **First-class fix:**
  1. Do **NOT** drop `asked` before `afterReady()` / `goOn()` settles, AND track an active in-flight errand/booking transition keyed by `(turnId, sessionId, errandId, dates, site)`.
  2. If `sendLonger` re-invokes the same `turnId` while `goOn()` is in flight (or just finished for that `turnId`):
     - If the longer text carries the **same** dates & site (e.g., adding `"Please proceed with booking."`), **do NOT abort the browser launch or drop to Qwen** — coalesce onto the in-flight/completed `goOn()` result (or re-read the active booking's current `outcomeLine`) and return it cleanly!
     - If the longer text genuinely **changes** dates or site, cleanly stop the stale booking attempt and re-run `errandTurn` against the errand record so it always opens the right site and dates.
  3. Ensure `errandTurn` / `revise` checks the launcher's active `asking`/`ready` errand + `needs`/`asking`/`step` booking state whenever `syncErrandQuestion` runs, so an aborted turn can never orphan a ready errand in limbo.

### 0.4 Catch Unbacked Booking/Errand Future-Tense Promises When Nothing Ran (`src/utils/tai/capabilities/actionTruth.ts`, `src/utils/tai/capabilities/actionState.ts`)
- **Live smoke root cause (Jan 1 Steps 2b & 2d):** When Qwen called 0 tools and replied `"Got it, 123 DMO. I'll book the parking for you from January 12th to 14th."` and `"Got it, boss. I'll book parking at the practice site for your trip from January 19th to January 21st."`, `actionTruth.ts` let both pass because they were phrased as future promises (`"I'll book..."`) rather than past-tense completions (`"I booked..."`).
- **First-class fix:**
  - When `books.now` is true (Ty explicitly asked to book/start an errand or answered a waiting errand/booking) AND **no errand/booking actually ran on this turn** (`!errand`), catch unbacked booking/errand promises (*"I'll book..."*, *"I'll get that parking booked..."*, *"Let me check the status of the parking booking"*, *"Let me get that done for you"*) in `actionTruth.ts` and replace/append `ERRAND_NOT_STARTED` (`errandClaim: 'replaced'`, `actRan: false`). Keep ordinary conversational promises untouched when `books.now` is false (preserving Nov 24 B5 semantics).

---

## Gate A: Spine Trap #6 — Static Tool Prefix (Restore 100% Warm KV-Cache) & Trim 5 s `commandFirst` Drag

### A1. Restore 100% Warm KV-Cache Prefix (`toolsSame: true`) When an Errand Waits (`src/utils/tai/turn/tools.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/brains/qwenResponder.ts`, `src/utils/tai/host.ts`)
- **Live smoke root cause (`tai-mydhxrjw-hzmbjs.json`):** Mutating `start_errand.function.description` dynamically with `errandQuestion` broke Qwen's 4,595-token warm prefix (`warmRead.differs: { kind: "system-slow", toolsSame: false }`, `cachedPromptTokens: 0 / 5241`), causing **13.9 s, 14.8 s, and 14.7 s** cold prefills on Turns 2, 4, and 6!
- **First-class Spine fix:**
  1. Keep `start_errand`'s tool definition (and `toolRuleFor` in the pinned system prefix) **100% static** whether an errand is waiting or not — so `toolsSame` stays **`true`** and `cachedPromptTokens` hits the full warm prefix (`4,595+` tokens, dropping TTFT from ~14 s back to ~1.5–3 s!).
  2. Move the dynamic waiting-errand notice (`"One errand waits for Ty now: …"` / `ERRAND_WAITS_RULE_LINE`) out of the static tool schema and into the **per-turn dynamic turn-note** (right alongside today's date and per-turn context, *after* the pinned KV-cache boundary!).
  3. Also inspect why `warmRead.differs` reported `kind: "system-slow"` (`offset: 6510`) on Turns 2, 4, 6 of `tai-mydhxrjw-hzmbjs.json` — ensure dynamic turn/errand state NEVER leaks into the pinned `system-fixed` or `system-slow` layer. Prove `toolsSame === true` and zero prefix diff before the turn boundary in a live-session test!

### A2. Skip 5-Second `commandFirst` Drag While an Errand/Booking Waits (`src/utils/tai/brains/hybridBrain.ts`)
- **Live smoke root cause (`tai-mydhxrjw-hzmbjs.json` & `tai-mydim24l-m9oh27.json`):** `commandFirst` burned **4.6–5.4 seconds** (`4761 ms`, `5253 ms`, `5425 ms`, `5058 ms`) guessing `"open"` before failing over to Qwen while an errand/booking was waiting in the thread — turning 14 s waits into **20–27 seconds of dead silence** on iPhone!
- **First-class fix:** When an errand or booking is currently waiting in this conversation (`errandQ`), skip `commandFirst` (recording `commandFirstSkipped: 'errand-waiting'`, matching existing `'answers-her-question'`) so conversational follow-ups about the waiting errand/booking don't waste 5 seconds in the Mac command reader before reaching the errand/deep brain. (If Ty actually says an unambiguous Mac command after an errand closes, `commandFirst` runs normally.)

---

## Gate B: iPhone Live Working State + Acknowledgement & All 4 Desktop Stage / Card / HUD / `v6.9` Polish Items

### B1. Dismissible `TaiTermsCard` + Clean Positioning (Zero Overlap With Mini-TIA or Stage HUD) (`src/components/TaiTermsCard.tsx`, `src/components/TaiAppHost.tsx`, `src/components/TaiDelivery.tsx`, `src/components/tai/useTaiDock.ts`)
- **Observed (`image_45387e.png` & `image_44bf86.png`):** The floating `TaiTermsCard` popover cannot be dismissed/minimized from the Companion stage or Mini-TIA, covers the top-right stage readout, and sits directly on top of Mini-TIA's buttons and `Activity` rows.
- **First-class fix:**
  1. Add a clean **`Hide` / minimize button (`×` / `Minimize`)** in the header of floating `TaiTermsCard` popovers (leaving embedded `Today` cards untouched). Hiding tucks the card cleanly into a small, non-blocking pill (e.g., `"Booking waiting · Practice site"` in the stage corner / Mini-TIA status strip) **without stopping or cancelling the booking** — clicking the pill re-opens the card, and any booking state/digest change automatically surfaces the new moment!
  2. Fix the popover's anchor/z-index and register `[data-tai-terms-cards]` as a hard obstacle in `useTaiDock.ts` (and keep Mini-TIA's buttons/orb strictly clear of the card on `Activity` and every other space) so `TaiTermsCard` NEVER overlaps Mini-TIA controls or the stage header!

### B2. iPhone Companion Live Working State & Delayed Verbal/Visual Acknowledgement (`contracts/tia-link/schema.json`, `scripts/remote/tia-link.mjs`, `src/utils/tai/link/protocol.ts`, `src/utils/tai/link/mindEvents.ts`, `src/pocket/talk.ts`, `src/pocket/screens.tsx`, `src/pocket/state.ts`, `src/pocket/main.tsx`, `src/pocket/tiaBody.ts`)
- **Observed by Ty:** While TIA worked (opening LocAI Browser, calling a tool, thinking), the iPhone companion appeared completely stalled — no distinctive active-work visual state and no verbal acknowledgement.
- **First-class fix:**
  1. **Live working-phase stream over `TIA Link`:** Emit lightweight `mind.working` (or `working` detail on existing mind state/events) from `mindEvents.ts` / `tia-link.mjs` carrying a plain, truthful label whenever TIA is actively executing work (`"Opening practice site…"`, `"Opening ParkRDU…"`, `"Reading the page…"`, `"Searching the web…"`, `"Checking your calendar…"`, `"Thinking…"`), clearing immediately when the reply begins or finishes.
  2. **Unmistakable iPhone working visual state (`src/pocket/tiaBody.ts`, `screens.tsx`, `pocket.css`):** Give `pocket/`'s planet a visibly energetic, alive **working/processing** state (pulsing orbital shimmer/acceleration + clear live status label e.g. **`Working` · `Opening practice site…`** right in the Talk/Now status bar and subtly beside the composer on Thread) — respecting `Calm` mode and `prefers-reduced-motion` (calm steady glow + live text label).
  3. **Delayed spoken acknowledgement on slow voice turns (`scripts/remote/link-speech.mjs` / `tia-link.mjs`):** On spoken iPhone turns (`aloud: true`), if TIA is still executing work (browser/errand/tool/deep thinking) and has not emitted her first reply audio chunk after **~2.2 seconds**, play one short, natural acknowledgement cue through her own voice (e.g., `"On it, boss."` / `"One sec, opening that up."` / `"Checking now."`, rotating cleanly, cancelled immediately if her real reply starts, and **never** written into the conversation transcript or history!).

### B3. Small-Screen Companion Stage Layout — Zero Transcript Overlap Over TIA (`src/components/tai/TaiCompanion.tsx`, `src/components/tai/stageLayout.ts`, `src/styles/`)
- **Observed (`image_45387e.png`):** On smaller viewports when both left and right sidebars are open, the bottom-left transcript overlaps TIA's horizon sphere and signal bars.
- **First-class fix:** Make the Companion stage layout responsive to the live center-pane width and height (`stageLayout.ts` / `TaiCompanion.tsx`): when the center stage narrows (e.g., both sidebars open on a laptop screen), scale down and gently lift the orb center while bounding the transcript dock cleanly to the space **below** the orb's lower edge (with smooth top fade + vertical scroll) so transcript bubbles NEVER collide with TIA's sphere or orbital nodes. Verify in headless Chromium at `1280×800` and `1440×900` with both sidebars pinned open!

### B4. Move `QUALITY / FRAME RATE / ENERGY / FOCUS / BLOOM` Pill Into Companion Stage Header Row (`src/components/tai/TaiCompanion.tsx`, `src/components/tai/StageReadoutDrawer.tsx` or telemetry HUD component, `src/styles/`)
- **Ty's request:** Move the compact `QUALITY / FRAME RATE / ENERGY / FOCUS / BLOOM` telemetry pill out of the floating upper-right stage area and seat it cleanly in the **header row of TIA's main Companion stage** (aligned beside `Focus stage` / greeting header), keeping the **Visualizations drawer and slideout functioning identically visually** (tabular-nums, smooth open/close, zero horizontal jitter) while completely freeing the upper-right stage quadrant.

### B5. Two-Integer Top-Bar Version Badge (`v6.9`) + Post-First-Light Shimmer (`src/App.tsx`, `src/utils/firstLight.ts`, `src/styles/`)
- **Ty's request:**
  1. Display the top-bar version badge as **two integers** (`v6.9`, formatted via a clean helper like `shortVersion(APP_VERSION)` → `'v' + APP_VERSION.split('.').slice(0, 2).join('.')`), so every subsequent build on the `6.9.x` branch reads `v6.9` in the translucent top bar while About LocAI and Release Notes still show the full semantic version (`6.9.0`).
  2. The moment **First Light** finishes and settles onto TIA's live stage (`onFirstLightEntered` / settlement hook), trigger a prominent, tasteful one-shot **shimmer sweep** across the `v6.9` top-bar badge (~1.4 s luminous highlight + subtle border sheen, respecting `prefers-reduced-motion` / Calm mode so reduced-motion users get a gentle opacity pulse instead of motion).

---

## Gate C: Verification, Regression Suite, Paperwork & Single CI Push

1. **Automated tests (registered in `src/utils/bench/suites.ts` and logged in `docs/TEST_DISPOSITION.md`):**
   - `tests/live-session/v69-s7-errands-needs-cache-and-working.ts` proving:
     1. **0.1:** `reviseErrand` with Turn-0 `site: 'practice'` and Turn-2 `"Leaving January 19th and returning January 21st."` keeps `site: 'practice'` even if AFM3 returns `site: 'parkrdu'`; explicit `"actually use ParkRDU"` still switches to `'parkrdu'`.
     2. **0.2:** When `booking.state === 'needs'` (`read.kind === 'values'`), `"123 DMO."` routes directly to `reviseBooking` (`answersPlainly === true`) without hitting Qwen, calls `routes.provide`, and advances to terms; AND `TIA Link` publishes the `needs` card to iPhone and accepts remote `provide` / `stop` cleanly.
     3. **0.3:** `sendLonger` (`"Please proceed with booking."`) arriving while `goOn()` is in flight coalesces cleanly instead of aborting the browser launch or falling through to Qwen.
     4. **0.4:** Unbacked future-tense booking promises (*"Got it, 123 DMO. I'll book the parking for you..."*) on a `books.now` turn where `!errand` are caught by `actionTruth.ts` (`errandClaim: 'replaced'`, `actRan: false`).
     5. **A1 & A2:** Waiting errand context rides in the per-turn note (NOT mutating `start_errand.function.description`), keeping `toolsSame === true` across warm/live requests; `commandFirst` skips (`commandFirstSkipped: 'errand-waiting'`) while an errand waits.
     6. **B2:** Live `working` phase events stream over `TIA Link` and delayed spoken ack fires after threshold when reply audio hasn't started (and cancels cleanly when reply starts early, never entering transcript history).
   - `tests/mounted-ui/v69-s7-stage-cards-hud-and-badge.tsx` (also add to `SERIAL_TESTS` in `scripts/quick-lane.mjs` if it mounts multiple Chromium pages!) proving in real Chromium:
     1. Floating `TaiTermsCard` has a working **Hide / minimize** control that tucks into a quiet pill without stopping the booking, re-opens on click, and does NOT overlap Mini-TIA controls or the stage header.
     2. Companion stage at `1280×800` with both sidebars open has **zero bounding-box overlap** between the transcript dock and TIA's horizon orb.
     3. `QUALITY / FPS / ENERGY / FOCUS / BLOOM` telemetry pill sits in the Companion stage header row and opens the Visualizations drawer/slideout cleanly.
     4. Top-bar badge displays **`v6.9`** (while Release Notes / About still show `6.9.0`) and triggers the post-First-Light shimmer class on First Light settlement.
     5. iPhone `pocket/` renders the `needs` detail prompt (submit & auto-dismiss) and the active `working` visual state + live step label cleanly at `440×956` and `375×812`.
2. **Paperwork:**
   - Write `docs/build-contract/v6.9/GATE_S7.md` and update `docs/build-contract/v6.9/CLOSEOUT.md`, `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md`:
     - Explicitly confirm in `RESUME.md`: **zero Swift changed — no Mac app rebuild needed** (restart launcher, reload Chrome, tap **App updated** on iPhone).
     - Keep Steps 2–9 crisp and ordered: Step 2b (iPhone spoken dates + `"123 DMO"` OR iPhone plate form → real practice-site terms → Face ID hold/lift!), Step 2d (Turn-1 no dates → Turn-2 dates + `"Please proceed with booking"` → opens **practice site**, never ParkRDU, never stalls!), Step 3 (First Light → watch `v6.9` badge shimmer + header-row HUD + small-screen non-overlapping transcript + hideable `TaiTermsCard`), Steps 5–8 (Face ID, ParkRDU, paid web look, Mobile Roundtable), then Step 9 (`milestone-full-grid.yml` on `locai-sandbox` → merge PR #137).
3. **Local pre-push verification:**
   - `npx tsc -b`
   - `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`)
   - `node scripts/check-no-artifacts.mjs` (verify `docs/build-contract/v6.9/` < 400 KB)
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node --test scripts/remote/*.test.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
4. **One single CI-triggering push** on `claude/loving-wright-aojtfz`. Wait for `sandbox-ci` green; fix if red; record the green run URL (`[skip ci]`). Update PR #137 description with Session 7 summary — **do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**
