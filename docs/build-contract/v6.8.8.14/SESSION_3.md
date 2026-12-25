# v6.8.8.14 Session 3 + Gate Z Closeout — Pocket & Desktop Polish, Preview-First Mac Files, Hardened Hub Review, Real Web Push & `v6.8.8.14` Release Closeout

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/zealous-tesla-023iat` at tip `25b4a392` (Session 2 CI run `51835018577` green on `b5d2c055`).
2. **Real iPhone 16 Pro Max verification results (all 5 of 5 Phone Checks now PASS on iOS 27.2 Safari):**
   - Check 1 (Home Screen Mic 16 kHz PCM → `LocAI Voice`): **PASS** (33/33 @ 13 ms avg, Mac mic cleanly returned).
   - Check 2 (Passkey / Face ID on `ts.net`): **PASS** (4.4 s create, 2.8 s verify, face checked).
   - Check 3 (Wi-Fi → cellular): **PASS** (`796 ms` gap, reconnected in `1.0 s`, `delta` resume, `0` events missed, same Home).
   - Check 4 (Sealed preview on real iOS 27.2 Safari): **PASS** (script ran; fetch, images, storage, cookies, top-nav, WebRTC, AND nested iframe escape all refused — `0 frames stand`).
   - Check 5 (Web Push Notices): **PASS** (`PushManager` yes, `granted`, real iOS banner received with TIA icon).
3. **Scope boundary:** Do **NOT** build First Light here — First Light belongs strictly to **`v6.9`**. Session 3 completes `.14` (Gate 0 polish, Mac Files, Hub Review, Real Web Push) and closes `v6.8.8.14` (Gate Z + PR to `main`). Keep high-consequence **send / delete / spend** approvals Mac-only in `.14` (note in `CLOSEOUT.md` that Check 2 proved iOS 27.2 Face ID Passkey works when ready to unlock later).
4. **ZERO SWIFT CHANGES in `v6.8.8.14`:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
5. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.14/PLAN.md`, `docs/build-contract/v6.8.8.14/GATE_S2.md`, `docs/build-contract/v6.8.8.13/CLOSEOUT.md` (closeout pattern), `scripts/remote/link-tickets.mjs`, `src/pocket/sw.ts`, `src/utils/hubReviewCard.ts`, and `src/utils/tai/appleSpeechAdapter.ts`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
6. Save this kickoff verbatim as `docs/build-contract/v6.8.8.14/SESSION_3.md` (`[skip ci]`). Your closeout report is `docs/build-contract/v6.8.8.14/CLOSEOUT.md`.
7. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate Z.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/*.test.mjs`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Gate Z closeout push (version bumped to `6.8.8.14`, all docs/reports complete). Wait for `sandbox-ci` green, record the run link (`[skip ci]`), and open the Pull Request into `main` — **do NOT merge and do NOT dispatch `milestone-full-grid.yml`** (Ty runs the sanity-checked full grid and merges).

---

## Gate 0: Session 2 Real-iPhone Polish & Desktop Lifecycle Fixes

### 0.1 Pocket Home Screen Rhythm, Bidirectional Swipe Navigation & Update Polish (`src/pocket/`)
- **Shift Now screen down slightly (`image_913db2.png`):** Give the top bar (`Today`, `Home · <brain>`) and greeting block (`Afternoon, boss.` + subtitle) ~14–18 px more vertical breathing room below `env(safe-area-inset-top)` so the top pills don't crowd the Dynamic Island/status bar and the greeting sits comfortably balanced above the planet.
- **Swipe back to TIA from Generate & Interact:** Enable horizontal swipe-back to Now/TIA from **Generate** (swipe left) and **Interact** (swipe right) anywhere the touch gesture does not originate inside a horizontal scroller, slider/range input, or Gallery full-screen image pager — keeping visible Back buttons intact (D25).
- **Smooth PWA updates (`src/pocket/sw.ts`, `src/pocket/settings.tsx`):** When a new Service Worker activates (`controllerchange`), show a quiet `"App updated — tap to refresh"` banner (or auto-reload safely when idle with no active voice/make in flight) AND add a 1-tap **"Reload app"** button in `This iPhone` so future builds never require double force-quits. Also include a 1-line tip in `This iPhone` under Microphone noting that setting **Safari › Website Settings › Microphone: Allow** once for this Mac's `*.ts.net` address keeps iOS from re-prompting.

### 0.2 Auto-Settle Phone-Started Desktop Sessions & Fix False Warning Badge (`image_90df25.png`)
- **Auto-settle phone-started desktop sessions (`src/utils/tai/host.ts`, `src/utils/tai/remote/remoteRelay.ts`, `src/utils/tai/link/desktopLink.ts`):**
  - Track when a desktop `Mic off · Waiting` session was opened **solely** by incoming phone turns (no local Mac voice/typed turn in that session).
  - Once all phones disconnect — or after a quiet idle window (~75 s) with no reply in flight and no pending approval — automatically end/settle that desktop session back to idle (saving the transcript cleanly, never shutting out `TIA Link` or Remote Access).
- **Clean desktop transcript badge (`image_90df25.png`):** On desktop turns whose user turn originated from the phone (`from: 'iPhone'` / remote origin), stop displaying the misleading amber **`Text only · voice not ready`** warning badge (since Mac audio is intentionally silent per D15) — render a calm **`Answered on iPhone`** note instead.
- **Auto-clear transient `"Speech events lost"` on Mini-TIA (`src/utils/tai/appleSpeechAdapter.ts:1739` / `TaiAppHost.tsx`):** When `Speech events lost: network error` fires during a transient launcher restart or sleep wake, clear the stale error bubble automatically once the loopback helper/event stream reconnects or a new session starts cleanly.

---

## Gate A: Preview-First Mac Files & Hardened Hub `ReviewCard` on iPhone

Now that Check 4 proved `/link/v1/run/<ticket>` is completely sealed on real iOS 27.2 Safari (WebRTC and nested-iframe escapes both refused), wire **Mac Files** and **Hub Review** end-to-end into `src/pocket/` and `scripts/remote/tia-link.mjs`:

### A1. Preview-First Mac Files (`file.find` & `file.open` over `/link/v1/file/<ticket>`)
- **Server side (`scripts/remote/tia-link.mjs`, `scripts/tai-store/` / Shelf bridge):**
  - Wire `file.find { query, limit }` cleanly against consented Shelf folders (and consented Spotlight scopes if available, strictly returning opaque `fileId`, `name`, `size`, `modifiedAt`, `kind` — **never raw filesystem paths**).
  - Wire `file.open { fileId }` issuing a 2-minute, single-device random ticket via existing `tickets.file(...)` (`/link/v1/file/<ticket>`, re-checking Shelf folder consent on every read and logging 1 Activity row).
- **Phone UI (`src/pocket/files.tsx`):**
  - Add a clean **Files** screen (reachable from Today / Now search / Brain drawer): search box + recent Shelf files, tap any file to open a **preview-first viewer** (inline text/Markdown reader, inline image/PDF preview via `/link/v1/file/<ticket>`, plus iOS Share/Save button — honest `"Saved"` only after share completes, never auto-downloading blind!).

### A2. Hardened Hub `ReviewCard` & Interactive Web Preview (`review` + `verdict` + `file.open { run }`)
- **Server & desktop tab bridge (`scripts/remote/tia-link.mjs`, `src/utils/tai/link/desktopLink.ts`, `src/utils/tai/link/mindSide.ts`, `src/utils/hubReviewCard.ts`):**
  - Publish live finished `ReviewCard`s (`review` event) from the awake Chrome tab (respecting D67 `"LocAI tab isn't awake on your Mac"` when Chrome is closed/frozen).
  - Wire `file.open { run: { jobId, artifactId, revision, contentHash } }`: verifies the card is current (not stale via `cardIsStale`), pulls the compiled interactive-web HTML from the awake tab, and issues a 2-minute single-device `/link/v1/run/<ticket>` URL served with Session 2's proven `RUN_HEADERS` + `sealPage()` WebRTC/iframe lockdown!
  - Wire `verdict { jobId, artifactId, revision, contentHash, action, note? }`:
    - Re-verifies `revision` and `contentHash` via `cardIsStale` (returning `stale` if the job moved on).
    - Enforces Session 4's safety rule: **`code` accept** and **`reject`** stay **Mac-only** (returning `mac-only` with clear words; phone UI shows `"Accept code on your Mac"` / `"Reject on your Mac"` instead of dead buttons).
    - Allows **`accept`** (non-code finished deliverables: interactive-web, document, answer) and **`revise`** (with owner note) cleanly, applying through the Hub's single command seam and clearing the corresponding `Needs Ty` alert across all devices!
- **Phone UI (`src/pocket/review.tsx`):**
  - Surface pending Hub reviews cleanly on **Today** / **Needs you** (and in a dedicated **Reviews** drawer): displays title, checks passed (`N of M checks passed`), workers, spend, kind-specific body (interactive preview button opening a full-bleed sealed `sandbox="allow-scripts allow-forms"` `<iframe>` loading `/link/v1/run/<ticket>`, document file list with preview-first links, code diff file summary, or answer text), and clean `Accept` / `Revise` actions.

---

## Gate B: Real Mac → iPhone Web Push (`VAPID`) & Sealed `Needs Ty` Alerts

Check 5 proved `PushManager` works natively on Ty's iPhone 16 Pro Max in the installed Home Screen TIA app. Wire real, zero-dependency, privacy-sealed Web Push straight from the Mac launcher to the iPhone:

1. **Local VAPID Keypair & Zero-Dependency Web Push Sender (`scripts/remote/link-push.mjs`):**
   - Generate and persist a local ECDSA P-256 VAPID keypair (`publicKey`, `privateKey`, `subject: 'mailto:tia@locai.local'`) in `.locai/tai/remote/vapid.json` (`0600`) on first use.
   - Implement RFC 8292 (VAPID `vapid t=<jwt>, k=<pub>` Authorization header) + RFC 8291 (`aes128gcm` content encryption using `node:crypto` ECDH P-256 + HKDF-SHA256 + AES-128-GCM — zero new npm packages!).
   - **Strict egress & allowlist gate:** Refuse sending if Remote Access is OFF OR **Zero-egress is ON** (fail-closed via `egress()`). Validate push subscription endpoint hosts against an explicit push-service allowlist (`*.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`) over `https:` only (never SSRF arbitrary URLs!).
   - **Sealed payload invariant (House Rule 1):** The encrypted Web Push payload carries ONLY `{ id, kind }` (`kind`: `'approval' | 'review' | 'need' | 'check'`) — **zero personal text, zero model replies, zero file names, zero dollar amounts** ever traverse Apple's push servers! `src/pocket/sw.ts` maps `kind` to fixed local wording (`"TIA needs your yes"`, `"A Hub result is ready for you"`, `"TIA has something for you"`).
2. **Subscription Routes & Phone Toggle (`scripts/remote/remote-tai.mjs`, `src/pocket/settings.tsx`, `src/pocket/main.tsx`):**
   - Add `GET /link/v1/push/key` (returns VAPID public key for paired device) and `POST /link/v1/push/subscribe` / `POST /link/v1/push/unsubscribe` (behind paired device signature / `Tailscale-User-Login` + Zero-egress check), storing subscriptions per device in `.locai/tai/remote/state.json` and pruning `404`/`410` expired endpoints automatically.
   - Add **"Notices on this iPhone"** toggle (plus **"Send test notice from Mac"** button) in `This iPhone`, subscribing `PushManager` with the Mac's VAPID key.
   - Trigger sealed push notifications from `tia-link.mjs` whenever a new `approval.asked`, `review` card waiting for Ty, or urgent `need` arrives while no active socket for that phone is foregrounded (rate-limited/deduped by `id` so a burst never spams the lock screen).
   - When Ty taps a push banner (`#need=<id>`), `pocket/` connects over `TIA Link`, checks whether `<id>` is still pending: if yes, opens directly to that approval/review/need; if already settled on Mac, shows a calm **"Already handled"** toast and tells `sw.ts` to close the notification!

---

## Gate Z: `v6.8.8.14` Release Closeout & Pull Request

1. **Version bump to `6.8.8.14` in all 5 standard places** (`package.json`, `package-lock.json` twice, `src/types.ts` `APP_VERSION`, `src/utils/bench/suites.ts` `DEVELOPMENT_RELEASE` + release manifest — verify with `node scripts/preflight.mjs --runs-ci`). Keep all 5 native Swift app versions untouched.
2. **Required Session 3 tests (registered in `src/utils/bench/suites.ts` & `docs/TEST_DISPOSITION.md`):**
   - `scripts/remote/link-push.test.mjs`: proves VAPID key persistence (`0600`), RFC 8292 JWT + RFC 8291 `aes128gcm` encryption format, push endpoint host allowlist (blocks arbitrary/loopback SSRF URLs), Zero-egress refusal, `410` auto-prune, and sealed payload invariant (zero private text).
   - `tests/live-session/v68814-s3-files-review-push.ts`: proves `file.find` / `file.open` (no raw paths, 2-min ticket, Shelf re-check), `review` + `verdict` (`accept`/`revise` succeed, `code` accept & `reject` return `mac-only`, stale `contentHash` returns `stale`, `file.open { run }` serves sealed WebRTC-blocked HTML), and phone-started desktop session auto-settle + `"Answered on iPhone"` badge.
   - `tests/mounted-ui/v68814-s3-pocket-files-review.tsx`: renders `pocket/` Files, Hub Review (with sealed iframe + stale/mac-only states), Notices toggle, `"Already handled"` deep-link state, and bidirectional swipe-back from Generate/Interact in Chromium at `440×956` and `375×812`.
3. **Release paperwork:**
   - Add **`v6.8.8.14`** entry at the top of `src/pages/Releases.tsx`.
   - Write **`docs/build-contract/v6.8.8.14/CLOSEOUT.md`** covering Sessions 1–3, all CI runs (`51816025590`, `51835018577`, and this Gate Z run), **all 5 real iPhone 16 Pro Max PASS proofs** (Mic 33/33 @ 13 ms, Passkey Face ID, Wi-Fi→cellular 1.0 s delta resume, Sealed Preview WebRTC + nested iframe refused on iOS 27.2 Safari, Web Push Notices), real-iPhone Generate/Interact/Gallery/Camera & desktop signal-bars/Activity smokes, and honest "Carried cleanly to `v6.9` First Light" section (First Light Rev 8 + mobile intro with live Azelma warmup, `runDebate` headless runner, `Distill to Build Plan`, cross-LocAI header/pill alignment sweep + Test Bench historical ETA progress bars, desktop wrapper decision, and carried `BargeIn` / `DesktopBridge` Swift pass).
   - Update `BUILD_STATE.md`, `AGENTS.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md` with a crisp **≤8-minute final iPhone + Mac check** (verify shifted Home screen + swipe-back from Generate/Interact, open a Mac file preview, open a Hub Review interactive preview on iPhone, toggle **Notices on this iPhone** and tap **"Send test notice from Mac"** with TIA locked/closed, confirm phone-started desktop session settles cleanly with `"Answered on iPhone"`) PLUS exact instructions for Ty to run the sanity-checked **`milestone-full-grid.yml`** on `locai-sandbox` before merging PR **`v6.8.8.14`** into `main`!
4. **Local pre-push checks:** `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, plus all new/touched tests & `node --test scripts/remote/*.test.mjs`.
5. **One single CI-triggering push** on `claude/zealous-tesla-023iat`. Wait for `sandbox-ci` green (fix if red), record the green run link (`[skip ci]`), and open the Pull Request from `claude/zealous-tesla-023iat` → `main` titled **`v6.8.8.14: TIA in Your Pocket — Free Home Screen iPhone App, Living Void Composer, Mac Files, Sealed Hub Review & Web Push`**. **Stop there — do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**

Target total time from start to final push: 45min - 1hr (goal, not a requirement)
