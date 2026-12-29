# v6.9 ("First Light") Session 5 + Gate Z — First Light Label Polish, Pre-Errand Safety Hardening, 5 Daily-Use Honesty Fixes & Golden Build Closeout (`6.9.0`)

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/loving-wright-aojtfz` at tip `9be3b6f2` (Session 4 CI run `52410050544` green on `1dafc1a7`).
2. **ZERO SWIFT CHANGES in Session 5:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. Only `scripts/tai-native/commit-rules.mjs` changes among native bundle inputs, which rebuilds **only `LocAI Browser.app`** (Voice, Senses, Shape, and Vault stay untouched).
3. **Explicitly deferred post-`v6.9` (do NOT build in this session):**
   - **Desktop App Wrapper** (`WKWebView` / Electron): decoupled by Ty into its own dedicated session right after `v6.9` merges (pending Ty's 10-min Safari check).
   - **Moving `Gallery` out of the top bar:** stays in the top bar for `v6.9`, deferred post-`v6.9`.
4. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/PLAN.md`, `docs/build-contract/v6.9/GATE_S4.md`, `src/components/firstLight/film.ts`, `scripts/tai-native/commit-rules.mjs`, `src/utils/tai/errands/errand.ts`, `src/utils/tai/remote/phoneSettle.ts`, `src/utils/tai/senses/reminderDraft.ts`, `src/utils/tai/router/commandRead.ts`, `src/utils/tai/senses/readers.ts`, `src/utils/tai/localBrain.ts`, `src/utils/tai/triggers/nextConversation.ts`, `src/utils/tai/standing/live.ts`, `src/utils/tai/jobs/conversation.ts`, `src/types.ts`, `src/utils/bench/suites.ts`, and `src/pages/Releases.tsx` (top entries only).
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
5. Save this kickoff verbatim as `docs/build-contract/v6.9/SESSION_5.md` (`[skip ci]`). Your gate report is `docs/build-contract/v6.9/GATE_S5.md` (one row per item, DONE with file:line or NOT DONE with reason), and your close report is `docs/build-contract/v6.9/CLOSEOUT.md`.
6. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate Z.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs` (verify `docs/build-contract/v6.9/` stays under the 400 KB limit!), `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node --test scripts/remote/*.test.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Gate Z code/version push. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Open PR to `main` after green CI — NEVER merge and NEVER dispatch `milestone-full-grid.yml`.** Ty runs the final owner checks (including ParkRDU, paid web comparison, and Mobile Roundtable), dispatches the milestone full grid on `locai-sandbox`, and merges.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`.

---

## Gate 0: First Light Colliding-Worlds Label Polish (`src/components/firstLight/film.ts`)
- **Ty's ruling (Dec 29):** Keep the reverse planetary collision visual 100% untouched, and replace the retired `"Compare · Roundtable"` label with **`"Roundtable"`** (also check the individual colliding-body pull-back label / cluster label in `src/components/firstLight/film.ts` so `"Compare"` no longer appears as an active LocAI space). Update any First Light test referencing `"Compare · Roundtable"` under Rule 19 (`docs/TEST_DISPOSITION.md`).

---

## Gate A: Pre-Errand Safety Hardening (`commit-rules.mjs` Never-List & Mac-Only `reviseBooking`)

### A1. Money-Move Never-List & `Complete booking` / `Complete payment` Coverage (`scripts/tai-native/commit-rules.mjs`)
- **Critical constraint:** `scripts/tai-native/commit-rules.mjs` is injected directly into `LocAI Browser`'s `act.js` (`BrowserModule.swift` strips `\nexport `), so it MUST remain a plain script with **zero imports** and only `export` before top-level declarations!
- **Observed gap:** Outside a submit button, controls named `Transfer`, `Sell`, `Trade`, `Withdraw`, `Place bid`, `Complete booking`, and `Complete payment` currently pass as ordinary `interact` presses (`book` and `pay` had word-boundary checks that missed `booking` and `payment`, and money-move verbs weren't listed).
- **Fix:**
  1. Add `'booking'`, `'payment'`, `'transfer'`, `'sell'`, `'trade'`, `'withdraw'`, `'place bid'` to `COMMIT_WORDS` (ensuring multi-word phrases like `place bid` match across spaces/hyphens just like `sign in` / `create account`).
  2. Add `'payment'`, `'transfer'`, `'sell'`, `'trade'`, `'withdraw'`, `'place bid'` to `PAYMENT_WORDS` (making `PAY_RE` handle multi-word phrases cleanly like `WORDS_RE` does!), so:
     - `Transfer`, `Sell`, `Trade`, `Withdraw`, `Place bid`, and `Complete payment` are **unconditionally refused** (`takesPayment(c) === true` → `payment-is-his` in `nativeRefusal`, never pressed even with a yes!).
     - `Complete booking` classifies as **`commit`** (`takesPayment === false`), so it **requires Ty's explicit yes** on `TaiTermsCard` / step card and stops unconditionally in `computerUseDriver.ts`!
  3. Add unit & browser-sim regression tests proving all seven labels (`Transfer`, `Sell`, `Trade`, `Withdraw`, `Place bid`, `Complete payment`, `Complete booking`) outside a submit button behave exactly as specified in `classifyStep`, `takesPayment`, `nativeRefusal`, and `computerUseDriver.ts` `stepWall`.

### A2. Keep Booking-Press Approvals Strictly at the Mac (`src/utils/tai/errands/errand.ts`)
- **Observed gap:** `reviseBooking()` in `src/utils/tai/errands/errand.ts` never checks whether the incoming turn came from a remote iPhone (`phoneSettle.ts` / `turnOrigin.ts`). A spoken/typed `"yes"` from the iPhone could press a booking commit button (`routes.yes(r.bookingId, r.digest)`).
- **Fix (prove with a test first!):**
  1. Inspect `src/utils/tai/remote/phoneSettle.ts` and `src/utils/tai/origin/turnOrigin.ts` to use the exact same canonical origin check LocAI already uses to spot a remote phone turn.
  2. In `reviseBooking()`, when `r.kind === 'yes'` and the user's reply resolves to `v.answer === 'yes'` on a **remote phone turn**:
     - Do **NOT** call `routes.yes(...)`!
     - Keep `read = r` intact (so the booking stays waiting on the Mac for Ty's real Mac approval), record the route reason, and reply honestly: `"Pressing a booking button stays on your Mac. Confirm it there."`
     - Allow `'no'` / `'change'` (stopping the booking) from the phone cleanly (monotonic tightening: a phone may always stop, never commit a booking press!).
  3. Add a focused test in `tests/live-session/v69-s5-safety-and-daily-use.ts` proving a remote phone `"yes"` is refused and never invokes `routes.yes`, while a local Mac `"yes"` succeeds and a remote `"no"` stops cleanly.

---

## Gate B: 5 Small Zero-Swift Daily-Use Honesty Fixes (From Dec 28 Code Trace)

Keep each fix tight, architectural, and zero-Swift (no big brain redesign — the unified tool/capability spine is post-`v6.9`):

1. **Honest refusal on repeating intervals (`"every ... minutes/hours"` — `src/utils/tai/senses/reminderDraft.ts`, `src/utils/tai/router/commandRead.ts`):**
   - When a reminder request asks for a repeating interval (e.g., `"every 30 minutes"`, `"every half hour"`, `"every 2 hours"`), do **NOT** draft an untimed reminder card (e.g., `"Stretch"` or `"Stretch every 30 minutes"` with no due time).
   - Return a plain, honest answer explaining that TIA can't set repeating reminders yet and offering a single timer or one-off reminder (e.g., `"I can't set repeating reminders every 30 minutes yet, boss — want a single 30-minute timer to stretch instead?"`).
2. **Honest, filter-aware Inbox summary + stale Routing copy fix (`src/utils/tai/senses/readers.ts`, `src/utils/tai/localBrain.ts:56`):**
   - **Coverage count from the real read (never model-invented):** Pass the true total/fetched header count (`N` messages fetched/waiting vs. `3` bodies opened) and ensure the inbox summary ends with an honest host-grounded line (e.g., `"That's your 3 newest of 40."` / `"That's your 3 newest unread of 12."`), plus list the unread senders & subjects from the headers she already fetched and mention she can read the next three if asked.
   - **Honor `"unread"` and `"this week"` qualifiers:** Stop collapsing `"Summarize my unread emails"` and `"Summarize all my emails from this week"` into a plain newest-3 summary — filter by unread and/or date window before selecting the 3 bodies to open (and say honestly if zero match).
   - **Fix stale Routing tab line (`src/utils/tai/localBrain.ts:56`):** Update the outdated text claiming `"Mail and other private sources never go"` to Apple's private cloud so it accurately reflects Ty's Nov 24 rule (`cloudLane.ts:32-38`).
3. **`"Good morning, TIA"` opens the morning brief (`src/utils/tai/triggers/nextConversation.ts:14`):**
   - Update the greeting matcher so `"Good morning, TIA"` (and `"Hey TIA"` / `PERSONA_RECORD.spokenName` spellings alongside `"Tai"`) matches identically to `"Good morning, Tai"`.
4. **Mac notification when TIA waits on an approval yes (`src/utils/tai/standing/live.ts:140-170`):**
   - When an approval card waits on Ty, trigger a Mac notification (honoring quiet hours and the Mac notifications switch, deduped per `requestId` so it notifies once per card and clears cleanly when settled), matching the existing phone push.
5. **Tighten unbacked reminder-claim truth guard (`src/utils/tai/jobs/conversation.ts:63-69`):**
   - Catch unbacked promises/claims like `"I'll remind you to ..."`, `"Got it, a ... reminder ..."`, and `"I've set a reminder ..."` when no reminder or timer was actually created on that turn, correcting them honestly (House Rule 4) instead of letting soft bluffs through unchanged.

---

## Gate Z: `v6.9.0` ("First Light") Golden Build Closeout

1. **Bump version to `6.9.0` across all 5 canonical locations:**
   - `package.json` (`"version": "6.9.0"`)
   - `package-lock.json` (both top-level `"version"` and `packages[""].version`)
   - `src/types.ts` (`APP_VERSION = '6.9.0'`)
   - `src/utils/bench/suites.ts` (`DEVELOPMENT_RELEASE = '6.9.0'` + matching `RELEASE_MANIFESTS['6.9.0']` entry)
   - `src/pages/Releases.tsx` (top entry for `v6.9.0` "First Light" summarizing Sessions 1–5 accurately in Ty's plain language, clearly marking status as Candidate / pending Ty's final Mac + iPhone check and milestone grid)
   - Verify BOTH `node scripts/preflight.mjs --runs-ci` AND `node scripts/check-version.mjs` (if present) pass cleanly.
   - Check if `contracts/tia-link/` fixtures need regeneration for `6.9.0` (as in commit `8f247836`); regenerate if needed and verify all `scripts/remote/*.test.mjs` pass.
2. **Write `docs/build-contract/v6.9/CLOSEOUT.md`:**
   - Summarize Sessions 1–5 + Gate Z with green CI run links and commit SHAs.
   - Account explicitly for every session's `"Not done and not claimed"` (carrying real-Mac/iPhone acceptance items cleanly into Ty's closing checklist and marking **Desktop App Wrapper** and **Gallery top-bar relocation** as deliberately deferred post-`v6.9` per Ty's Dec 29 calls).
   - Check `docs/build-contract/v6.9/` total size via `node scripts/check-no-artifacts.mjs` (must stay under the 400 KB folder cap!).
3. **Update `BUILD_STATE.md`, `AGENTS.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md`:**
   - Write a crisp, ordered **Final `v6.9` Owner Acceptance Checklist** in `RESUME.md`:
     1. **Pull & rebuild `LocAI Browser.app` only:** Pull `claude/loving-wright-aojtfz` in GitHub Desktop, stop launcher, run `npm run tai:native-check` (only `LocAI Browser.app` rebuilds for `commit-rules.mjs`; Voice/Senses/Shape/Vault stay up to date), restart launcher, open a fresh Chrome tab.
     2. **First Light check (Desktop + iPhone — includes `"Roundtable"` label check):** Confirm `"Roundtable"` on the colliding planets, `Flutter` default + `Organ` toggle, live rotating Azelma, Option A front door, `Cmd+K`, and iPhone First Light + clip uploader.
     3. **Gate B daily-use checks ($0):** `"Good morning, TIA"` opens brief; `"Summarize my inbox"` reports `"3 newest of N"` + unread headers; `"TIA remind me every 30 minutes to stretch"` gives honest refusal with no untimed card; approval card triggers a Mac notification.
     4. **Real-Site Errand #1 — ParkRDU Parking ($0 on Qwen + Apple):** Say `"Book parking on ParkRDU for a trip leaving <date> and coming back <date>"` (any future test dates; stops unconditionally at payment — nothing charged; also confirm a phone `"yes"` cannot press a booking button!). Record whether ParkRDU passed or note any page layout hitch.
     5. **Real-Site Errand #2 — Paid Web Comparison (~$0.03–$0.08 on Claude Sonnet 5.6 or Gemini Argon, `Browser computer use` ON):** Ask TIA to check current hours or ticket prices on a real public site (e.g., `https://ncartmuseum.org` or any public site you pick) → confirm LocAI Browser reads the page, answers accurately, and stops before any sign-in/commit/payment.
     6. **Deferred S2 Smoke — 1 Real Mobile Roundtable (~$0.03–$0.08):** Run one real 2-seat Roundtable from your iPhone on a topic you care about and verify it streams live and syncs to desktop Roundtable.
     7. **Qualify & Merge:** Copy the 40-char tip SHA (`git rev-parse HEAD | pbcopy`), dispatch `milestone-full-grid.yml` on branch `claude/loving-wright-aojtfz` with `AUTHORIZE_FULL_GRID` and runner **`locai-sandbox`**, and merge the PR into `main`. *(Next session after merge: 10-min Safari check → Desktop App Wrapper!)*
4. **Tests & Single CI Push:**
   - Add `tests/live-session/v69-s5-safety-and-daily-use.ts` covering Gate 0 (`Roundtable` label), Gate A1 (all 7 `commit-rules.mjs` labels), Gate A2 (`reviseBooking` remote phone `"yes"` refusal + Mac `"yes"` pass + remote `"no"` stop), and all 5 Gate B daily-use fixes. Register in `src/utils/bench/suites.ts` and record any Rule 19 rewrites in `docs/TEST_DISPOSITION.md`.
   - Run locally: `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node --test scripts/remote/*.test.mjs`, and all new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - Make **one single CI-triggering push** on `claude/loving-wright-aojtfz`. Wait for `sandbox-ci` green; fix if red; record the green run URL (`[skip ci]`).
   - Open the PR into `main` (e.g., `v6.9.0 — First Light`) with a concise summary — **do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**

Target total time from start to final push: ~1hr (goal not a requirement).

---

## Added by Ty during the session (2026-12-29)

Please add one item before the Gate Z closeout: Face ID approval of bookings on TIA's own phone page (src/pocket). It changes Gate A2. A typed or spoken phone "yes" still presses nothing, but now brings the exact terms up on the phone to approve. The rest of the kickoff stands: zero Swift, one CI run, no merge. Don't use the native iPhone app's code; it's on ice.

How it works:
- Setup: a phone Settings row makes a passkey for TIA's address. It counts only after a yes at the Mac. Removing the phone removes it.
- The phone shows the exact terms, page and button. Hold, then Face ID.
- The Mac requires both the phone's own key and the passkey, over that one approval. Check origin, rpId, challenge, user-verified flag and signature.
- TIA rereads the page, presses once, and tells the phone how it went.
- Nothing is pressed if Face ID fails or belongs to another approval or phone, the phone isn't allowed, the terms changed, or 10 minutes pass. A remote "no" stops it. Payment pages raise no approval.
- Bookings only. Use a separate tier and leave consentKey alone, because setting it opens sending, deleting and spending too.

Traps:
- Safari shows Face ID only right after a touch, so prepare first and trigger it as the finger lifts. That's untested on a real iPhone, so include a "Confirm with Face ID" button as a fallback.
- Home waits 10 seconds for an answer: take the yes, then press.
- Home won't raise an expired approval again under the same id.
- iPhone lets the passcode stand in for Face ID, so word it honestly.

Update the A2 test, the tia-link contract and fixtures. Add to the RESUME.md checklist: set it up on iPhone and Mac; approve a practice-site booking on the phone; check that typing "yes" and cancelling Face ID each press nothing.

If it doesn't fit safely in this session, say so here instead of shipping part of it.
