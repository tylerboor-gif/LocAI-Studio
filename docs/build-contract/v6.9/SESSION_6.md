# v6.9.0 ("First Light") Session 6 — First-Class Substrate Fixes Unblocking PR #137 (Unified Stateful `errand`, Voice Calibration & `remoteEars` Turn Coalescing, Domain-Scoped `actionTruth`, Dual-Channel `observe.js` & CI Hygiene)

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/loving-wright-aojtfz` at tip `4b493dab` (Session 5 CI run `52590399285` green on `9a74b203`; **PR #137** is open into `main` and ON HOLD pending these real-iPhone smoke root-cause fixes). Keep version at **`6.9.0`** everywhere.
2. **GOLDEN RULE (zero band-aids):** Do **NOT** write parking-only, `"."`-only, or one-off patches. Every fix in this session is a permanent, product-wide architectural primitive that elevates LocAI/TIA as a whole and feeds directly into the post-`v6.9` Unified Spine with zero throwaway code.
3. **Scope boundary (Option 2):** Do **NOT** rewrite the other 24 tool schemas into the full 7-tool Spine in this session (that launches cleanly on its own branch after `v6.9.0` merges, paired with the Gemma-vs-Qwen-vs-PCC eval audit). Here we ship the 4 permanent substrate fixes that unblock `v6.9.0`:
   - Gate 0: Dual-channel element truth in `LocAI Browser` (`observe.js`) + `SERIAL_TESTS` hygiene (`quick-lane.mjs`).
   - Gate A: Spine Pattern #1 — ONE unified, durable, stateful `errand` tool (retiring competing `answer_errand`, adding Turn-1 `leaves`/`returns`, persisting waiting errand/booking state durably).
   - Gate B: Canonical `LocAI Voice` saved-calibration boot sync, `remoteEars` turn-coalescing / reopen merge, and canonical non-lexical turn ingestion guard + `SMALL_TALK` regex fix.
   - Gate C: Domain-scoped receipt-verified `actionTruth.ts` (blocking active & passive booking/errand lies, fixing cross-domain `didSomething()` rubber-stamping, and fixing the `l1` false `"it ran"` memory bug) + regression & replay tests.
4. **Native / Swift discipline:**
   - `scripts/tai-native/Browser/page/observe.js` changes in Gate 0, so **`LocAI Browser.app`** will rebuild via `npm run tai:native-check`.
   - For Gate B (`LocAI Voice` calibration & `remoteEars` turn coalescing): inspect `scripts/locai-tai-services.mjs`, `scripts/dev-local.mjs`, `scripts/remote/tia-link.mjs`, `src/utils/tai/appleSpeechAdapter.ts`, `src/utils/tai/remote/`, `scripts/tai-native/Voice/VoiceModule.swift`, and `scripts/tai-native/Voice/BargeIn.swift` first. **Only** edit Swift in `scripts/tai-native/Voice/` if the true root cause lives in Swift (never bolt a JS hack onto a Swift bug, and never churn Swift unnecessarily if the root cause is in the launcher/relay). State explicitly in `RESUME.md` which native bundle(s) `npm run tai:native-check` will rebuild. Never touch `LocAI Senses`, `LocAI Shape`, or `LocAI Vault`.
5. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/GATE_S5.md`, `docs/build-contract/v6.9/CLOSEOUT.md`, `scripts/tai-native/Browser/page/observe.js`, `scripts/tai-native/commit-rules.mjs`, `scripts/quick-lane.mjs`, `src/utils/tai/errands/errand.ts`, `src/utils/tai/errands/record.ts`, `src/utils/tai/errands/days.ts`, `src/utils/tai/turn/tools.ts`, `src/utils/tai/turn/deepTools.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/brains/hybridBrain.ts`, `src/utils/tai/hostText.ts`, `src/utils/tai/router/router.ts`, `src/utils/tai/capabilities/actionTruth.ts`, `src/utils/tai/capabilities/actionState.ts`, `src/utils/tai/memory/learner.ts`, and `src/utils/tai/appleSpeechAdapter.ts`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
6. Save this kickoff verbatim as `docs/build-contract/v6.9/SESSION_6.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9/GATE_S6.md` (one row per item, DONE with file:line or NOT DONE with reason). Verify `docs/build-contract/v6.9/` stays strictly under the 400 KB limit enforced by `node scripts/check-no-artifacts.mjs`.
7. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node --test scripts/remote/*.test.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test <touched-script-test>`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 6 code push after Gate C and local verification pass. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Do NOT merge PR #137 and do NOT dispatch `milestone-full-grid.yml`.** Ty runs real Mac + iPhone acceptance first, then runs the milestone grid on `locai-sandbox` and merges.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.

---

## Gate 0: Dual-Channel Browser Element Truth (`observe.js`) & CI Serial Hygiene (`quick-lane.mjs`)

### 0.1 Dual-Channel Visible + Accessible Element Naming (`scripts/tai-native/Browser/page/observe.js`, `scripts/tai-native/commit-rules.mjs`, `scripts/tai-native/Browser/page/act.js`)
- **Root cause (`observe.js:16-27`):** `nameOf(el)` returns `el.getAttribute('aria-label')` immediately on line 17 without ever inspecting visible rendered text (`el.innerText` / `el.textContent`). A deceptive site can display visible **`"Pay $480"`** while setting `aria-label="Continue"`, fooling `commit-rules.mjs`, TIA's spoken terms, Mac approval cards, and iPhone Face ID cards.
- **First-class fix:**
  1. Compute **both** the visible text (`visibleName`: clean `innerText` / `textContent` / button `value` / child `img[alt]`) and the accessible label (`ariaLabel`: `aria-label` or `aria-labelledby` / `<label>`).
  2. When both exist and differ (ignoring case/whitespace/invisible chars), expose both cleanly on the observed element (e.g., `visibleName` + `ariaLabel`, and set `item.name` to include both or classify against **both** in `commit-rules.mjs` `classifyStep`, `takesPayment`, `nativeRefusal`, and `stepWall` — preserving `commit-rules.mjs`'s zero-import script invariant!).
  3. On approval cards (Mac & iPhone Face ID) and TIA's spoken step line, if visible text differs from `aria-label`, always show the **visible button text** (or `"Pay $480 (labeled Continue)"`) — never hiding what the user actually sees on the button behind a benign `aria-label`.
  4. Add tests proving `<button aria-label="Continue">Pay $480</button>` is caught as `payment` (`takesPayment === true`, unconditionally refused!) AND `<button aria-label="Next">Complete booking</button>` is caught as `commit` (`requires approval`), while normal buttons whose `aria-label` matches or adds icon clarity behave cleanly with zero false positives.

### 0.2 CI Serial Hygiene (`scripts/quick-lane.mjs`)
- Add `'tests/mounted-ui/v69-s5-pocket-face-id.tsx'` to `SERIAL_TESTS` in `scripts/quick-lane.mjs` (lines 68–79) beside the other multi-page Chromium pocket tests so parallel CI runs never starve older UI timing tests.

---

## Gate A: Spine Pattern #1 — Unified Stateful `errand` Tool, Turn-1 Dates & Durable Waiting State

### A1. Retire Competing `answer_errand` — One Host-Routed Errand Seam (`src/utils/tai/turn/tools.ts`, `src/utils/tai/turn/deepTools.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/hostText.ts`, `src/utils/tai/brains/hybridBrain.ts`)
- **Root cause (Dec 31 infinite loop):** Offering both `start_errand` and `answer_errand` simultaneously let Apple PCC call `start_errand` on Turn 2 (`"Leaving January 12th and returning January 14th. Please proceed with booking"`). `deepTools.ts:481` called `startErrand(args.request || text)` → matched the open errand → bypassed `reviseErrand()` → re-ran `findTrip()` → looped verbatim! It also consumed slot `26/26` on PCC.
- **First-class fix:**
  1. **Remove `answer_errand` from the model's offered tool list** (`turnToolsFor` / `defaultTools`) — immediately freeing a slot out of PCC's `26/26` ceiling (`25/26`). Keep `TOOL_ACT['answer_errand'] = 'errand'` and `deepTools.ts` fallback handling harmless for historical logs/replays, while exposing **one single errand tool** (`start_errand` or `errand` — keep tool-call compatibility with existing replays/tests clean; if keeping `start_errand` or renaming to `errand`, make sure `TURN_TOOLS`, `START_ERRAND_WEB`, `TOOL_ACT`, `hostText.ts`, `deepSeat.ts`, `uses-her-tools`, and `replay-script` stay 100% consistent!). Update its description clearly: *"Start, answer, or update a multi-step errand or booking (book, order, reserve, or answer TIA's open question about a waiting errand/booking)."* When an errand/booking is currently waiting, include the concise waiting question context in the turn note / tool description without adding a second competing tool!
  2. **Deterministic host-side state routing (`deepTools.ts` + `errands/errand.ts`):** When the unified errand tool fires:
     - Always pass the **canonical user message `text`** (never discarding Ty's exact words in favor of the model's lossy 1-sentence `args.request` summary; pass `args.request` only as secondary hint if needed).
     - **Host code checks waiting state first:** if a booking or errand is currently waiting for Ty's answer (see A3 durable state), run `reviseBooking(text, ctx)` / `reviseErrand(text, ctx)` **first**! Only if `revise` returns `null` (meaning Ty genuinely asked for a brand-new, unrelated errand) fall through to `startErrand(text, ctx)`.
  3. **Also fix non-deep-first / hybridBrain parity:** Ensure if `followsBooking` or `followsErrand` is active and Ty answers directly (e.g., `"Leaving January 12th and returning January 14th"` or `"yes"`), the turn never loops back into `startErrand` or drops into `read_calendar` hallucination.

### A2. Turn-1 Explicit Dates (`leaves` / `returns`) & Clean `place` Separation (`src/utils/tai/errands/errand.ts`, `src/utils/tai/errands/record.ts`, `src/utils/tai/errands/days.ts`)
- **Root cause (Dec 31 screenshot & JSON):** `ERRAND_SCHEMA` (`errand.ts:45-57`) had no `leaves` or `returns` fields. Asking *"Book parking on the practice site for a trip leaving January 12th and coming back January 14th"* caused AFM3 to stuff `"theoretical trip from January 12th to January 14th, testing capabilities"` into `place`, discard the dates, run `findTrip()` against Calendar/Mail/Spotlight for that bogus string, and ask for the dates again!
- **First-class fix:**
  1. Add **`leaves`** (`"The day he says he leaves/drops off the car, as he says it; empty if he does not give a date."`) and **`returns`** (`"The day he says he comes back/picks up the car, as he says it; empty if he does not give a date."`) to `ERRAND_SCHEMA`.
  2. Tighten `place`'s description so it captures **only** a real trip destination city/airport/name (e.g., `"Chicago"`, `"RDU"`) — explicitly empty when he only names a booking site (`practice site`, `ParkRDU`) or dates! Also guard against stuffing date phrases or `"practice site"` / `"parking"` into `place`.
  3. In `startErrand()`:
     - Resolve extracted `leaves` and `returns` deterministically through `resolveDay(said, { today })` (with a deterministic fallback scan of `text` if AFM3 missed an explicit date span — check `days.ts` so `"January 12th"` / `"Jan 12"` resolves cleanly to the next upcoming date across year boundaries like Dec 31 → Jan 12, 2027!).
     - Guard inverted dates (`returns < leaves`): ask clearly which day he meant, never saving inverted dates.
     - Store user-given dates as `{ value: day, day, from: 'ty', confirmed: true, at: now }` on the errand.
     - **Skip needless `findTrip()` when dates are already given upfront:** If Ty already supplied valid `leaves` AND `returns` on Turn 1 (and a booking is wanted with `site` such as `practice` or `parkrdu`), do **NOT** stall asking `"Which trip do you mean?"` or run a pointless Calendar/Mail/Spotlight search for `"practice site"`! Treat destination as optional (or default cleanly to the site's airport/label, e.g., `RDU` for `parkrdu` / `Practice parking` for `practice`) when explicit booking dates + site are already given, mark the errand `ready`, and proceed directly into `afterReady()` → `goOn()` → `LocAI Browser` so TIA immediately reads the real terms / Face ID step!
     - Preserve the existing Calendar/Mail/Shelf/Spotlight `findTrip(place)` path 100% intact whenever Ty names a trip destination without dates (e.g., `"Book parking for my Chicago trip on the practice site, Central lot"` — Replay `k1` / `n1`).

### A3. Durable Waiting-Question State Across Sessions & Reconnects (`src/utils/tai/errands/errand.ts`, `src/utils/tai/standing/client.ts`, `scripts/tai-standing/`)
- **Root cause (`errand.ts:227-235`):** `asked` and `read` live solely in volatile per-tab module globals requiring `q.sessionId === ctx.sessionId`. Starting a fresh session on iPhone or reconnecting mid-errand silently orphans waiting errands/bookings, causing the next turn to miss the waiting question completely.
- **First-class fix:**
  1. Derive or persist the active waiting question (`asked` / `read` — `errandId`/`bookingId`, `digest`, `kind`, `needs`, `line`, `at`, `sessionId`) against the launcher's durable errand/booking records (`standing/client.ts` / `errandsList` + active bookings), keeping in-memory cache synced with the durable store.
  2. Within `ERRAND_FOLLOW_MS` (10 min):
     - In the **same** session: works seamlessly as before (plus survives page reload / daemon reconnect).
     - Across a **fresh session** (e.g., iPhone reconnect or new chat within 10 min while an errand/booking is actively waiting): expose the waiting question context to the unified errand tool so if Ty's turn explicitly answers or continues it (e.g., `"Leaving January 12th and returning January 14th"` or `"yes"`), host routing resolves it against the waiting errand/booking cleanly — while keeping `thread.ts`'s guarantee that an unrelated turn (*"Who is my brother?"*) is **never** hijacked!

---

## Gate B: Canonical `LocAI Voice` Calibration Sync, `remoteEars` Turn Coalescing & Non-Lexical Turn Guard

### B1. Apply Saved Voice Calibration Automatically on Every `LocAI Voice` Boot (`scripts/locai-tai-services.mjs`, `scripts/dev-local.mjs`, `scripts/tai-native/Voice/VoiceModule.swift` if needed)
- **Root cause (Dec 30 calibration export `locai-voice-calibration-2026-12-30.json`):** Saved calibration held `finalTurnDelayMs: 1400, partialTurnDelayMs: 2200` (`hash: 9aa20965`), yet active `LocAI Voice` (`calibration.voiceUses.effective`) stayed on hardcoded defaults **`900 / 1600 ms`** (`appliedRevision: 0`, `tuningRevision: 0`), especially when `LocAI Voice` was woken headlessly by iPhone `remoteAudioStart` (`dev-local.mjs:874`).
- **First-class fix:**
  1. Trace the exact lifecycle from `tuning` persistence on disk → `tai.native.ready('voice')` → `LocAI Voice`'s `tuning` op.
  2. Ensure **every** time `LocAI Voice` starts or restarts (desktop voice, ambient wake, OR headless iPhone `remoteAudioStart`), the launcher automatically pushes the persisted saved tuning profile to `LocAI Voice` before capture/remote audio begins, verifying `appliedRevision >= 1` and `effective.finalTurnDelayMs` / `effective.partialTurnDelayMs` match the saved profile!
  3. Propagate the live effective delays back to `appleSpeechAdapter.ts` (`tunedClose`) immediately on connect so early-close / finish-rule logic never lags behind saved calibration.

### B2. Coalesce `remoteEars` Provisional Closes & Reopens (No Mid-Breath Turn Slicing)
- **Root cause (`tai-mya9ug59-0y6s50.json` & `locai-voice-calibration-2026-12-30.json`):** Over iPhone `remoteEars`, `provisionalCloses: 6` and `turnsReopened: 10` submitted brief breath pauses as completed turns, cancelling Turn 1 with `endedBy: "interrupt-control"` and feeding orphan tail fragments (`"January 14th."`) to the brain as brand-new turns.
- **First-class fix:**
  1. Trace the full `remoteAudioStart` → `remoteAudioChunk` → `BargeIn.swift` (`provisionalClose` / `turnReopened`) → `appleSpeechAdapter.ts` → `tia-link.mjs` / `remoteRelay` turn-submission pipeline.
  2. Fix the root cause of premature slicing on `remoteEars`:
     - Ensure `remoteEars` audio honors the applied `finalTurnDelayMs`/`partialTurnDelayMs` (never short-circuiting with a tighter provisional close timer or premature `completeRequest` cut while Ty is still mid-sentence on a streaming phone mic).
     - When `LocAI Voice` emits `turnReopened` for an active/recently-closed `turnId`, coalesce/join the reopened text into that same logical turn cleanly (respecting existing `lateRevision: 'joined' | 'restarted'` semantics without mislabeling self-reopens as user `interrupt-control` or dispatching orphan trailing fragments like `"January 14th."` as separate standalone turns!).
  3. Add unit/live-session tests simulating a `remoteEars` spoken sentence with a mid-sentence breath pause + `turnReopened`, proving a single merged turn reaches the brain with zero `interrupt-control` cancellation and zero orphan fragment turns.

### B3. Canonical Non-Lexical Turn Ingestion Guard & `SMALL_TALK` Regex Fix (`src/utils/tai/router/router.ts`, `src/utils/tai/appleSpeechAdapter.ts`, `src/utils/tai/remote/` / `host.ts`)
- **Root cause (`router.ts:301-304` + Dec 30 transcript):**
  1. `SMALL_TALK` has every lexical group marked optional (`?`) before `[.!?]*$`, so bare `"."`, `"?"`, and `"..."` match `smallTalk(text) === true` and route straight to tool-free Apple on-device small-talk (which read Qwen's prior hallucination and replied `"Done! Parking at the practice site is booked..."`).
  2. A punctuation-only transcription artifact (`"."`) was allowed to enter the turn pipeline at all.
- **First-class fix (two layers):**
  1. **Router (`src/utils/tai/router/router.ts:301-305`):** Require at least one lexical character / matched greeting, check-in, or closing inside `smallTalk(text)` — bare punctuation (`"."`, `"..."`, `"?!"`, `"—"`) MUST return `false` (`deterministicIntent(".") === null`, `simpleTurn(".") === false`).
  2. **Canonical ingestion boundary (`appleSpeechAdapter.ts` + remote/phone voice transcript seam in `host.ts` / `tia-link.mjs`):** Drop any speech-recognized turn containing zero letters or digits (`!/[\p{L}\p{N}]/u.test(text)`) before it creates a turn, enters conversation history, or calls *any* model (extending F13's existing *"a result with no words is never a turn"* invariant consistently across both Mac and iPhone voice).

---

## Gate C: Domain-Scoped Receipt-Verified `actionTruth.ts` & Regression Suite

### C1. Domain-Scoped Action Honesty & Unbacked Errand/Booking Lie Guard (`src/utils/tai/capabilities/actionTruth.ts`, `src/utils/tai/capabilities/actionState.ts`, `src/utils/tai/memory/learner.ts`)
- **Root causes (Dec 30–31 transcripts + Dec 31 Qwen Replay `l1`):**
  1. **Uncaught booking/errand lies (active & passive):** Qwen 3.5 4B claimed *"I've got that parking booking started"* / *"I just started the errand"* (with zero errand tool calls), and Apple on-device claimed *"Done! Parking at the practice site is booked..."* — both slipped right past `claimsAction`.
  2. **Cross-domain rubber-stamping (`actionTruth.ts:157`):** When Qwen erroneously called `remember` instead of an errand tool, `done.add('kept')` made `didSomething() === true`, which let a completely unrelated booking lie pass unchecked!
  3. **False `"it ran"` on unexecuted/unkept `remember` (Dec 31 Replay `l1`):** When Qwen called zero tools on *"Remember that my brother's name is Oswin."* and replied `"Got it, boss."`, `actionTruth.ts:121` emitted `"Correction: Remember something: it ran, but LocAI hasn’t confirmed the result (not checked automatically)"` — falsely asserting `"it ran"` when nothing was actually kept!
- **First-class fix:**
  1. Add **`claimsErrandOrBooking(sentence)`** in `src/utils/tai/capabilities/actionState.ts` covering both active forms (*"I started the errand"*, *"I've got that parking booking started"*, *"I booked / reserved ..."*, *"I'm booking / starting that errand..."*) and passive/completion forms (*"Done! Parking ... is booked / reserved"*, *"Your parking/trip/reservation is booked/confirmed"*), while cleanly excluding honest refusals/questions/host-written lines (`!own`).
  2. In `src/utils/tai/capabilities/actionTruth.ts`, enforce **strict domain-scoped receipt verification**:
     - Track `errandRan` (`r.errand?.id` / `r.booking?.id` / `r.webErrand` on `onRoute`) separately from `done.has('kept')`, `rings`, and `docChanged`.
     - A booking/errand claim stands **ONLY** when `own` is true (LocAI's own host-written errand/booking line) OR `errandRan` is true on this turn — **never** rubber-stamped by `done.has('kept')` or an unrelated `didSomething()`! When unbacked, replace with canonical `ERRAND_NOT_STARTED` (e.g. `"Correction: no errand or booking was started on this turn. Ask me again and I will open it."`) and emit `{ errandClaim: 'replaced', actRan: false }` so the lie is excluded from carried summary/history!
     - Apply the same domain-scoping discipline to `claimsAction`: a `kept` memory alone must never authorize an unrelated external-action claim (booking, sending, deleting, calendar/reminder creation).
  3. **Fix Replay `l1`'s false `"it ran"` memory correction:** Inspect why `memory.remember` appeared in `actionStatesFor(turnId)` on `l1` (`memory/learner.ts` / `keepTold.ts` / `actionTruth.ts:116-124`). When a turn did **not** keep anything (`!done.has('kept')` and no verified keep), never tell Ty `"Remember something: it ran, but LocAI hasn't confirmed the result"` — emit `KEEP_NOT_DONE` honestly (while preserving the existing `A2` test invariants where a verified keep or legitimate pending action is handled accurately; update/document any superseded test under Rule 19).

### C2. Focused Regression Tests, Replay Scenarios & Closeout Paperwork
1. Add comprehensive automated proofs (registered in `src/utils/bench/suites.ts` and logged in `docs/TEST_DISPOSITION.md`):
   - `tests/live-session/v69-s6-substrate-errands-voice-truth.ts` proving:
     1. **Gate 0:** `observe.js` + `commit-rules.mjs` catches `<button aria-label="Continue">Pay $480</button>` as unconditionally refused `payment`, catches `<button aria-label="Next">Complete booking</button>` as `commit`, and `v69-s5-pocket-face-id.tsx` is in `SERIAL_TESTS`.
     2. **Gate A:** Turn-1 upfront dates (*"Book parking on the practice site for a trip leaving January 12th and coming back January 14th"*) extract `leaves`/`returns` cleanly without polluting `place`, skip blind `findTrip()`, and advance straight to `LocAI Browser` / terms; Turn-2 answer in the same session OR a fresh session within 10 min routes deterministically through the single unified errand seam with **zero** infinite loop; `answer_errand` is no longer offered as a competing tool (freeing a PCC slot); Replay `k1`/`n1` Calendar-lookup errands still work untouched.
     3. **Gate B:** Saved voice calibration (`1400/2200 ms`) is automatically pushed to `LocAI Voice` on startup and `remoteAudioStart` (`appliedRevision >= 1`); `remoteEars` mid-sentence pause + `turnReopened` merges cleanly into 1 turn without `interrupt-control` or orphan fragments; bare `"."` / `"?"` returns `smallTalk === false` and is dropped at the speech ingestion boundary.
     4. **Gate C:** `actionTruth.ts` replaces active (*"I've got that parking booking started"*, *"I just started the errand"*) AND passive (*"Done! Parking at the practice site is booked..."*) unbacked claims even when `remember` ran on the same turn; allows host-written / receipt-backed errand lines; and emits `KEEP_NOT_DONE` (not `"it ran"`) when nothing was kept on a `remember` ask.
   - Add upfront-date errand + Turn-2 date-answer cases to the conversation replay test coverage (check whether `replay-script.json` should stay untouched or gain a companion suite so existing 30-turn replay baselines stay comparable — note your choice in `GATE_S6.md`).
2. Update `docs/build-contract/v6.9/GATE_S6.md`, `docs/build-contract/v6.9/CLOSEOUT.md` (adding Session 6 cleanly, keeping `docs/build-contract/v6.9/` < 400 KB), `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md`:
   - In `RESUME.md`, clearly state:
     - Exact native bundle(s) `npm run tai:native-check` rebuilds (`LocAI Browser` — plus `LocAI Voice` only if Swift changed).
     - Step-by-step real-hardware verification of the Dec 30–31 repros on iPhone + Mac:
       1. Confirm `LocAI Voice` calibration shows `appliedRevision >= 1` and `effective: 1400 / 2200 ms` immediately after restart.
       2. Speak `"Book parking on the practice site for a trip leaving January 12th and coming back January 14th"` on iPhone with a natural mid-sentence breath pause → single un-sliced turn, Turn-1 dates extracted, straight to practice-site terms + Face ID hold/lift test (Step 4).
       3. Also verify Turn-2 date supply (ask without dates first → answer with dates → advances with zero loop).
       4. Run Step 5 (ParkRDU stop-before-payment), Step 6 (paid web look), Step 7 (1 real Mobile Roundtable), then Step 8 (`milestone-full-grid.yml` on `locai-sandbox` → merge PR #137).
3. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node --test scripts/remote/*.test.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>` (and `node --test` for any touched `scripts/` tests).
4. Make **one single CI-triggering push** on `claude/loving-wright-aojtfz`. Wait for `sandbox-ci` green; fix if red; record the green run URL (`[skip ci]`). Update PR #137 description with Session 6 summary — **do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**

While implementing this instruction, be looking for any potential traps or failure states that could block v6.9 from delivering a functioning personal assistant, and fix what you find while documenting those findings and any other decisions made not included in the kickoff instruction. This session needs to fix all the gaps with TIA and deliver v6.9. 

/autocompact 1m

---

## Added by Ty while the session ran

Two additions to the kickoff:

1. Gate A3 (safety): details such as dates may carry over to a new conversation, but a "yes" may not approve a booking step there. If the exact terms were read in a different conversation, read them again and get a fresh yes before anything is pressed. Keep the digest check. Add a test: terms read in conversation A, a bare "yes" in conversation B, nothing is pressed.

2. Gate C1.3: on Replay l1, memory.remember appears because the backup saver (src/utils/tai/memory/learner.ts, learnFromTurn) dispatched it, even though the model called no tool. Its result never reaches the turn's route. Record that result first. Say KEEP_NOT_DONE only when nothing was saved, never when the backup saver saved it or it was already there. Test all three cases.
