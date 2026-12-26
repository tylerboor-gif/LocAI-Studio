# v6.8.8.14 Session 2 — S1 Phone Fixes (WebRTC Lockdown, UI Polish), Desktop Activity & Mobile Signal-Bars Neural State, Milestone Grid Hygiene & Living Void Composer (Generate, Interact, Gallery, Phone Camera `look`)

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/zealous-tesla-023iat` at tip `f7c4b708` (Session 1 CI run `51816025590` green on `4a1aa8f4`; Ty verified `pocket/` live on his real iPhone 16 Pro Max over Tailscale Serve with Check 1 Mic PASS 33/33 @ 13 ms, Check 2 Passkey Face ID PASS, Check 3 Wi-Fi/cell UNKNOWN, Check 4 Sealed Preview FAIL on WebRTC only, Check 5 Notices PASS).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.14/PLAN.md`, `docs/build-contract/v6.8.8.14/GATE_S1.md`, `contracts/tia-link/schema.json`, `src/utils/tai/link/composerContract.ts`, `src/components/tai/docWork.ts`, and `src/components/TaiTranscriptHistory.tsx`.
   - **Prototype design reference:** Read `goo.js`, `studio.js`, `rim.js`, `gallery.js`, and `style.css` from `origin/design/tia-ios-companion` (`docs/ios-companion/`) via `git show` so the Void Composer, rim beads, and Gallery match Ty's approved design faithfully (never hardcoding models — all models/controls/prices come strictly from `composerContract.ts`).
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
3. **ZERO SWIFT CHANGES in `v6.8.8.14`:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
4. Save this kickoff verbatim as `docs/build-contract/v6.8.8.14/SESSION_2.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.14/GATE_S2.md` (one row per item, DONE with file:line or NOT DONE with reason).
5. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/*.test.mjs`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 2. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Keep `package.json` at `6.8.8.13`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Session 1 Real-iPhone Fixes, Desktop Activity & Signal-Bars Visual State, Milestone Grid Hygiene

### 0.1 Close WebRTC Exfiltration Hole in Sealed Previews (Check 4 FAIL on Real iOS Safari & Chromium)
- **Observed:** On both Chromium and Ty's iPhone 16 Pro Max (iOS 27.2 Safari), Check 4 blocked `fetch`, images, storage, cookies, and top-level navigation — **only WebRTC leaked** (`2 addresses found: a connection could be tried`), because neither Safari nor Chromium ships CSP `webrtc 'block'` yet.
- **Defense-in-depth fix (`scripts/remote/link-tickets.mjs`, `scripts/remote/link-check-page.mjs`, `src/utils/interactiveArtifact.ts`):**
  1. **Tighten HTTP response headers** on `/link/v1/run/<ticket>` (and the Check 4 probe page):
     - `Content-Security-Policy`: keep `sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'` AND add **`frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; webrtc 'block'`** (blocking nested frames/workers and future-proofing CSP3).
     - Add **`Connection-Allowlist: ()`** (blocks WebRTC natively in Chromium 152+) and **`Permissions-Policy: camera=(), microphone=(), geolocation=()`**.
  2. **Inject a non-configurable bootstrap lockdown `<script>`** at the very start of `<head>` inside every served sealed preview HTML (before any artifact markup/script runs):
     - Delete and redefine as `configurable: false, writable: false` throwing `SecurityError`: `RTCPeerConnection`, `webkitRTCPeerConnection`, `mozRTCPeerConnection`, `RTCDataChannel`, `RTCSessionDescription`, `RTCIceCandidate`, `WebSocket`, `EventSource`, `Worker`, `SharedWorker`.
     - Guard against nested `srcdoc`/`about:blank` frame escapes (which could spawn a fresh window global with an unpatched `RTCPeerConnection`) by intercepting/blocking `HTMLIFrameElement` creation and `contentWindow`/`contentDocument` getters (and `document.createElement` for `iframe`/`object`/`embed`/`frame`) inside the lockdown script, freezing critical prototypes before artifact scripts run.
  3. **Verify Check 4 proves BOTH direct `new RTCPeerConnection()` AND a nested `<iframe srcdoc>` escape attempt are blocked** — passing cleanly in Chromium AND ready for Ty to re-run Check 4 on real iOS 27.2 Safari!

### 0.2 Session 1 Real-iPhone UI Polish & Owner Rulings (`src/pocket/pocket.css`, `src/pocket/screens.tsx`, `src/pocket/checks.ts`, `src/components/TaiRemoteAccessPanel.tsx`)
- **Crisp top pill buttons (`image_9ee001.png`):** On iPhone, `Today`, `Home · Qwen`, and the `< This iPhone` back pill currently look overly dimmed/shadowed against the black sky. Raise their text brightness, crisp 1px edge border (`rgba(210, 224, 255, 0.24)`), and subtle contrast so they read cleanly in both night and daylight themes.
- **Bottom safe-area & shoulder room (`image_9ee001.png`):** Tighten bottom padding slightly (`env(safe-area-inset-bottom)`) while cleanly seating the new **Generate** (left shoulder) and **Interact** (right shoulder) buttons and adding the **Show (Camera)** round button beside Keyboard/Brains on the bottom limb.
- **Check 3 (`Wi-Fi to cellular`) UX clarity:** Show an unmistakable live step prompt while Check 3 runs (*"Running (30 s): swipe down Control Center, turn Wi-Fi OFF until cellular connects, then turn Wi-Fi back ON"*) plus a live status line showing current ping latency and whether a disconnect+resume was seen yet.
- **Mac `System & Remote` clarity:** Keep the `lookSenses` privacy toggle (do NOT remove it — it gates remote access to the *Mac's* own screen/webcam, distinct from the iPhone's camera), and clarify its label to **"Let remote requests view this Mac's screen or camera"**.
- **Confirm D15 (Mac silent on phone messages):** Record Ty's confirmation in `GATE_S2.md` — Mac stays silent when requests originate from the phone (she answers where asked).

### 0.3 Desktop `TIA › Activity` Clickable Conversation Rows & Mini-TIA Reader Header Dodge
- **Clickable conversation rows (`src/components/TaiTranscriptHistory.tsx`):**
  - Make clicking anywhere on a `.tai-history-row` (not only the `Open` button) open that conversation in the right-side transcript preview (with clear pointer cursor + subtle hover/selected highlight, keyboard `Enter`/`Space` support, and `e.stopPropagation()` on `Open`, `Export`, `Delete`, and delete-confirmation buttons so row clicks never collide with action buttons).
  - Keep the `Open` button (or clean visual indicator) intact so existing selectors/tests keep working without regressions.
- **Mini-TIA dock over Activity transcript reader (`src/components/tai/useTaiDock.ts`):**
  - Observed in `image_9fe71f.png`: Mini TIA parked directly over the `"What time is it?"` title and `"Review only..."` subtitle inside `.tai-history-reader`.
  - Add `.tai-history-reader .ui-surface-head` (and `.tai-history-reader .tai-review-actions`) to `PAGE_CONTROLS` / `TAI_HARD` in `useTaiDock.ts` so Mini TIA never covers the preview title, subtitle, close button, or export button. Add a regression test.

### 0.4 Desktop TIA Mobile-Use Visualization State — Cellular Signal Bars (`src/components/tai/mobileWork.ts`, `taiScene.ts`, `TaiCompanion.tsx`, `visualPreview.ts`)
- **Ty's request:** While desktop TIA is actively answering/handling a turn from the iPhone (`remotePresence` active — e.g., `responding` or `waiting` from a phone turn in `src/utils/tai/remote/remotePresence.ts` / `desktopLink.ts`), rearrange her desktop neural web smoothly into **4 ascending cellular signal bars** (inspired by `docWork.ts`'s neural-node choreography — nodes glide from the sphere into 4 crisp ascending vertical bar clusters inside the horizon ring, pulsing left-to-right like an active signal beam in cool cyan/blue-violet), and smoothly dissolve back into her geodesic neural sphere once the phone reply completes.
- Respect `prefers-reduced-motion` and Calm mode (calm static bars with gentle opacity breathing instead of fast sweeps).
- Register this new state (`'remote-mobile'`, label `"Answering iPhone"`) in `src/components/tai/visualPreview.ts` so Ty can also preview it anytime from the Stage Readout Visuals drawer! Add a unit test for the bar geometry & state wiring.

### 0.5 Milestone Full Grid Workflow Hygiene (`.github/workflows/milestone-full-grid.yml`)
- Replace the legacy `python3 -m venv` + `pip install` loop in `.github/workflows/milestone-full-grid.yml` with `scripts/ci-python.mjs` (matching `sandbox-ci.yml` from `.11` S1 so the self-hosted Mac VM reuses its kept Python environment without PyPI network flakiness).
- Verify `scripts/preflight.mjs` includes `vault-sim.mjs` when `native: true` so the full grid covers all 5 native apps/sims cleanly.

---

## Gate A: Living Void Composer (`goo.js`, `studio.js`, `rim.js`) & Gallery (`gallery.js`) in `src/pocket/`

Port Ty's approved universal composer & Gallery into `src/pocket/` — driven **100% dynamically** from `TIA Link`'s live `composer` contract (`src/utils/tai/link/composerContract.ts`, zero hardcoded model lists):

### A1. WebGL2 Void Composer & Worlds (`src/pocket/goo.ts`, `src/pocket/composer.ts`, `src/pocket/rim.ts`)
- Port the WebGL2 SDF liquid void body (`goo.js` — obsidian interior, lit rim, spring physics, scissored rendering, `Calm` mode with crisp snapping & zero bloops, `prefers-reduced-motion` instant snap, `navigator.audioSession.type = 'ambient'` water bloops with Calm/Bloops toggle in `This iPhone`).
- **Two Worlds reachable from Now's shoulders (and sideways swipe, with visible buttons per D25):**
  1. **Generate:** Starts with *"Who's making it, boss?"* provider drops + **2 quick seats** at the bottom pool (Last used + 1 Pinned, validated against today's `composerContract` so retired settings never get sent). Picking a provider buds its real models, aspect/size/resolution/count/duration/quality controls, live estimated price from `composerContract`, and image-to-image / image-to-video attachment handling (mode derived automatically from composer contents per D39).
  2. **Interact (+ Roundtable rim prep):** Same universal composer facing chat — provider drops + quick seats; picking a model grows its real effort/thinking, temperature, Fast mode, and hosted tool controls from `composerContract`.
     - Include the **Rim** (`rim.ts`) for multi-seat Roundtable (or multi-brain settings in `Brains`): **tighten 8-seat readability per our audit** by showing a 1–2 char monogram on shrunk beads (`O5`, `S5`, `G4`, etc.), a tiny non-default indicator dot whenever a seat diverges from defaults, sticky cross-seat setting travel, smart `Copy to all`/`Copy to N` → `Copied`, and tapping the price/seat summary opens a compact read-only **Pre-Flight Roster Receipt** (one line per seat: model, effort, tool count, estimated spend) before sending.
- **Four mandatory prototype-audit rules enforced in real code:**
  1. **Hard Stop pre-check:** Always verify estimated cost against Hard Stop ceiling (and phone daily spend cap) *before* dispatching any `make` or `ask`.
  2. **Honest `"Saved"` / `"Kept"`:** Never display `"Saved"` or `"Kept"` until the save/download has genuinely completed.
  3. **Real Mute:** Always stops the active microphone track.
  4. **Contract freshness:** Every `make` and `ask` carries `composerContract.contract` SHA-256; if Home answers `stale`, `pocket/` refreshes the contract and regrows controls automatically.

### A2. Mobile Gallery (`src/pocket/gallery.ts`)
- Opens on the **Timeline** (days newest-first + draggable right-edge time spine with stretching date bead), with **Randomize** (fresh shuffle on press, new items pinned at top), tap to open full-screen with swipe prev/next, **Redo** as the single action button (on open picture + press-and-hold bud on wall, landing cleanly on the Generate stage with its prompt, model, and shape — nothing sent until Send), and voice/text **"Ask her for one"** semantic search.
- Respects Mac Gallery PIN lock (locks wall behind Face ID / unlock prompt when locked on Mac).

---

## Gate B: Live `TIA Link` + Desktop Tab-Bridge Handlers for `make`, `ask`, `gallery.*` & Phone Camera `look`

Replace the `.13` `"not-in-this-build"` stubs for `make`, `ask`, `gallery.*`, and `look` with real, safe, end-to-end handlers on `:8891` + desktop Chrome tab (`scripts/remote/tia-link.mjs`, `src/utils/tai/link/desktopLink.ts`, `src/utils/tai/link/mindSide.ts`, `contracts/tia-link/schema.json`):

### B1. Tab-Proxied `make`, `ask` & `gallery.*` (D67 With Honest Awake Check)
- **Explicit D67 awake check:** Because Generate, Interact, and Gallery storage (`idb.ts`) currently live in the open LocAI Chrome tab, every remote `make`, `ask`, and `gallery.*` intent checks `chrome.awake` first (with the existing 3-second `tab.ack` timeout). If Chrome is closed or frozen, immediately return `{ ok: false, code: 'tab-not-awake', reason: "LocAI tab isn't awake on your Mac" }` and show a crisp, honest banner in `pocket/` (never spinning forever!).
- **`make` (Generate):** Validates `contract` hash against live `composerContract`, enforces Zero-egress AND the phone's Mac-enforced daily spend cap (`remoteDailySpendCapUsd`, holding estimated cost before dispatch and settling actual cost on finish), forwards to the awake desktop tab's real provider generator, streams `make.progress` / `make.done` with a preview image ticket (served via `/link/v1/file/<ticket>` or thumbnail data URI), and saves full originals to LocAI's Gallery on Mac.
- **`ask` (Interact — plus honest Roundtable gate):** Validates `contract` hash, enforces Zero-egress + phone daily spend cap, runs an Interact turn through the awake desktop tab's real provider sender (reusing Session 2's unified `modelRequestOptions.ts` + honest Stop booking!), streams deltas back to `pocket/`, and saves to the unified Interact conversation store. *(For Roundtable `ask`: if `runDebate` is still screen-mounted until v6.9, either proxy cleanly when the tab is awake OR answer clearly that multi-seat Roundtable runs arrive in v6.9 — never silently drop or fail.)*
- **`gallery.*` (`gallery.days`, `gallery.thumbs`, `gallery.open`, `gallery.redo`, `gallery.find`):** Add these intents to `contracts/tia-link/schema.json` + `protocol.ts` / `tia-link-protocol.mjs`, served from the awake Chrome tab's real `idb.ts` Gallery index & thumbnails (re-checking retired models on `gallery.redo` so the phone never guesses, and honoring Gallery lock state).

### B2. Phone Camera `look` (D11 — Shutter Is Consent, Single-Use Slot, Zero Retention)
- Wire `POST /link/v1/look/<id>` (authenticated paired device + `Tailscale-User-Login` + Zero-egress check, max `6 MiB`, JPEG/PNG only, EXIF/GPS stripped on client before upload) + `look` intent over `TIA Link`.
- **In `src/pocket/`:** Add the **Show (Camera)** screen (`getUserMedia({ video: { facingMode: 'environment' } })` with file-input `<input type="file" accept="image/*" capture="environment">` fallback if camera stream is unavailable in iOS PWA!). Always display the exact destination label above the shutter button (e.g., `"Goes to Qwen on your Mac"` / `"Goes to Claude Sonnet 5.6"` / `"Goes to Apple's private cloud"`, or honest offline notice when unreachable) — pressing the shutter captures 1 frame, strips EXIF via canvas re-encode, computes SHA-256, uploads once into LocAI's existing single-use hash-checked look slot, and hands it to TIA's active brain so she answers aloud/in text and discards the frame immediately.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
   - Required test coverage:
     - `scripts/remote/sealed-preview-webrtc.test.mjs` (or in `pocket-serve.test.mjs`): verifies `/link/v1/run/<ticket>` and Check 4 inject the non-configurable WebRTC + nested-iframe lockdown, send `Connection-Allowlist: ()` + `frame-src 'none'; worker-src 'none'`, and pass Check 4 in real Chromium (`webrtcBlocked === true`!).
     - `tests/mounted-ui/v68814-s2-activity-and-mobile-state.tsx`: proves (a) clicking a conversation row in `TaiTranscriptHistory.tsx` opens the preview while Export/Delete don't trigger row click; (b) Mini-TIA avoids `.tai-history-reader .ui-surface-head`; (c) desktop TIA's `remote-mobile` signal-bars visual state activates on phone turns and appears in `visualPreview.ts`.
     - `tests/live-session/v68814-s2-pocket-worlds.ts`: proves `make`, `ask`, `gallery.*`, and `look` end-to-end over `TIA Link` (validating `contract` hash rejection on stale contract, `tab-not-awake` honesty when Chrome is closed, phone daily spend cap + Hard Stop pre-check, Zero-egress blocking, and single-use SHA-256 look upload).
     - `tests/mounted-ui/v68814-s2-pocket-composer.tsx`: tests `pocket/` Generate, Interact, Gallery, and Camera screens in real Chromium at `440×956` and `375×812` (confirming dynamic contract rendering, quick seats, rim shrunk-bead monograms + non-default ticks + pre-flight roster receipt, and crisp top pills).
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/*.test.mjs`.
3. Write `docs/build-contract/v6.8.8.14/GATE_S2.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` noting **zero Swift changed** plus a **≤10-minute iPhone 16 Pro Max + Mac smoke**:
   - Re-run **Phone Check 4 (Sealed preview)** on iPhone Safari → confirm **PASS** (WebRTC blocked!).
   - Re-run **Phone Check 3** with live Wi-Fi toggle instructions → confirm clean `lastSeq` delta resume.
   - Test **Generate** (1 cheap image via Grok/Nano Banana), **Interact**, **Gallery** (timeline + spine + Redo), and **Camera Show** (1 photo look) from iPhone — and verify honest `"LocAI tab isn't awake on your Mac"` when Chrome is closed.
   - Glance at desktop Mac while talking from iPhone → watch TIA's neural web morph into **4 ascending cellular signal bars** and back!
   - Open `TIA › Activity` on Mac → click any conversation row to open the right-side preview and verify Mini TIA stays clear of the preview title.
4. Make **one single CI-triggering push** on `claude/zealous-tesla-023iat`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`).

Target total time from start to final push: ~1hr (goal, not a requirement)
