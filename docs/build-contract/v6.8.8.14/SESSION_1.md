# v6.8.8.14 Session 1 — Archive `.13`, Free Home Screen Pocket PWA (`pocket/`) Core Shell, Live TIA over `TIA Link`, D56 Phone Audio & 5-Spike iPhone Diagnostic Drawer

## START & GUARDRAILS (verify before touching any file)
1. Confirm `v6.8.8.13` is merged onto `main` (`package.json` reads `6.8.8.13`). If `main` does not yet include `v6.8.8.13`, **STOP** and report it.
2. **Archive branch (House Rule 16):** Create and push `archive/build-contracts-to-v6.8.8.13` from merged `main` BEFORE trimming anything. Then cut a fresh feature branch from `main` for `v6.8.8.14`. Keep `package.json` at `6.8.8.13` until Gate Z.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.13/CLOSEOUT.md`, `contracts/tia-link/schema.json`, `scripts/remote/remote-tai.mjs`, `scripts/remote/tia-link.mjs`, `src/utils/tai/link/client.ts`, and `src/utils/tai/link/composerContract.ts`.
   - **Prototype design reference:** Check if branch `origin/design/tia-ios-companion` (`docs/ios-companion/`) is reachable via `git show`. If accessible, inspect `tia.js`, `style.css`, `app.js`, and `DECISIONS.md` (D1–D67) directly so `pocket/` faithfully matches Ty's approved planetary companion aesthetic (`tia.js` 240-node geodesic graph `seed 0x7a1`, 5 clusters, dual icosahedra, photon ring, altitude springs, New York serif for TIA vs SF UI font, night/daylight themes, `Calm` mode). If that branch is not fetched in the container, port TIA's exact `src/components/tai/taiModel.ts` / `horizonBus.ts` geometry & state colors cleanly.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
4. **ZERO SWIFT CHANGES in `v6.8.8.14`:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps (`Voice`, `Senses`, `Browser`, `Shape`, `Vault`) stay untouched — `.13` Session 1 already built the D56 `remoteAudioStart`/`Chunk`/`End` & `holdForRemote` Swift hooks.
5. Save the 3-session `.14` plan as `docs/build-contract/v6.8.8.14/PLAN.md` and this kickoff verbatim as `docs/build-contract/v6.8.8.14/SESSION_1.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.14/GATE_S1.md` (one row per item, DONE with file:line or NOT DONE with reason).
6. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/*.test.mjs`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 1. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Archive v6.8.8.13 Build Contracts (House Rule 16)
- After pushing `archive/build-contracts-to-v6.8.8.13` from merged `main`, trim `docs/build-contract/v6.8.8.12/` and superseded `v6.8.8.13` session files (`SESSION_1.md`–`SESSION_5.md`, `GATE_S1.md`–`GATE_S5.md`) on the `.14` branch per House Rule 16, keeping `v6.8.8.13/CLOSEOUT.md` and `SESSION_Z.md`, and rewrite any broken links in `AGENTS.md`, `BUILD_STATE.md`, `RESUME.md`, and `docs/LocAI_CODEMAP.md` to point at `archive/build-contracts-to-v6.8.8.13`. Verify `node scripts/check-no-artifacts.mjs` passes.

---

## Gate A: `pocket/` Build Pipeline, `:8891` Serving, Standalone Pairing & WebCrypto P-256 Identity

Stand up the `$0` Home Screen Pocket PWA served by `scripts/remote/remote-tai.mjs` on `127.0.0.1:8891` (behind Tailscale Serve), replacing the old text-only `remote-page.mjs` UI while **keeping every existing `/remote/api/ask`, `/remote/api/trigger`, and `/remote/api/notices` iPhone Shortcut route 100% intact**:

### A1. Clean `pocket/` Source + Bundled Serving (`src/pocket/` → `scripts/remote/pocket-assets.mjs` or built static bundle)
- Build `src/pocket/` cleanly in TypeScript/CSS (reusing `src/utils/tai/link/client.ts` and `src/utils/tai/link/protocol.ts` directly — zero duplicated protocol logic!) bundled via Vite/esbuild into self-contained static assets served from `127.0.0.1:8891` under strict `REMOTE_ROUTES` allowlist:
  - `GET /remote` and `GET /remote/` (and `GET /pocket` / `GET /pocket/`) serve `pocket/index.html` with strict CSP (no external scripts, no external fonts, `connect-src 'self' wss: ws:`, `img-src 'self' data: blob:`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'`).
  - `GET /remote/manifest.webmanifest` (`name: "TIA"`, `short_name: "TIA"`, `start_url: "/remote/"`, `scope: "/remote/"`, `display: "standalone"`, `background_color: "#05070f"`, `theme_color: "#05070f"`, local icons).
  - `GET /remote/sw.js` (minimal Service Worker supporting Web Push notification display + click routing + `"Already handled"` handling; never caches API responses or credentials).
  - Serve bundled JS/CSS/worklet assets strictly from an explicit filename allowlist (never arbitrary filesystem reads).
  - Keep `GET /remote/legacy` (or keep legacy `/remote/api/*` endpoints untouched) so existing Ask TAI Shortcuts never break.

### A2. Standalone Home Screen Guard & WebCrypto ECDSA P-256 Pairing
- **Standalone storage isolation guard (iOS 26/27 security rule):**
  - On iOS Safari (`navigator.standalone !== true` and not `matchMedia('(display-mode: standalone)')`), do **NOT** generate a device key or pair inside Safari's separate storage bucket. Show a crisp, plain-English 3-step install guide (**Share → Add to Home Screen** with **Open as Web App** on → open **TIA** from your Home Screen to pair), with a quiet `"Pair in browser anyway (for desktop testing)"` escape hatch strictly for desktop/non-iOS testing.
- **WebCrypto non-extractable P-256 device key (`src/pocket/deviceKey.ts`):**
  - Generate an ECDSA P-256 keypair with `extractable: false` (`crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])`), stored directly as a `CryptoKeyPair` in IndexedDB (`tia-pocket-keys`), exporting only the public key SPKI/JWK for pairing.
  - Sign `TIA Link` challenges (`proofText(nonce, deviceId, epoch)`) producing the exact 64-byte raw `r||s` base64url signature required by `contracts/tia-link/schema.json` (`signing.signature`).
- **3-Word Pairing Flow (with honest mismatch abort):**
  - Connects cleanly to Session 4's `POST /link/v1/pair` + `GET /link/v1/pair` commit-reveal protocol: enter the 8-char code shown on Mac (`System & Remote`), show the derived 3 words on phone, and wait for Mac confirmation.
  - Clicking **"They're different"** (or receiving `'refused'` from Mac) **aborts pairing cleanly**, wipes any half-paired state, and returns to the pairing screen with a clear warning (fixing the prototype audit bug where "They're different" dropped into the connected screen!).
  - **Unpair & wipe button** in `This iPhone` genuinely deletes the IndexedDB keypair, clears `lastSeq`/local state, revokes the device if reachable, and returns to the pair screen.

---

## Gate B: Planetary TIA Core UI, Live `TIA Link` State, D56 Phone Ears & Safety Rules

Wire the real TIA companion experience inside `pocket/` over live `TIA Link` (Generate / Interact / Gallery / Hub Review land in Sessions 2–3; leave their clean side-entry pills showing `"Coming in Session 2"` or hidden until wired so nothing lies):

### B1. TIA's Living Body & Altitude Navigation (`src/pocket/tiaBody.ts` + views)
- Port TIA's real WebGL2 neural planet (240-node geodesic graph `seed 0x7a1`, 5 clusters, dual icosahedra, photon ring, desktop state colors, altitude springs, `daylight` + `Calm` + `prefers-reduced-motion` support, automatic canvas pause on `document.hidden`) with a clean 2D fallback if WebGL2 fails.
- Two-typeface language: serif (`ui-serif, "New York", Georgia, serif`) for TIA's words; system sans (`-apple-system, "SF Pro Text", sans-serif`) for software UI; respects iOS Dynamic Type / relative `rem` sizing (fixing the prototype's fixed-px accessibility catch).
- **Screens wired live to `TIA Link` (`client.ts`):**
  1. **Now (Resting planet):** Greeting, connection pill (`Home · <brain>` / `Blocked: Zero-egress` / `Reconnecting…`), at most 1 urgent `Needs you` card, next-up item, bottom thumb controls (**Tap to talk**, **Type**, **Today**, **Brains**). Every swipe gesture has a visible button (`D25`).
  2. **Thread (Type & Read):** Real unified conversation (`turns` from `snapshot` + live `turn.user` / `response.started` / `response.delta` / `response.thought` / `response.route` / `response.completed` / `response.cancelled`), clear `"From your Mac"` vs `"From this iPhone"` attribution, scoped **Stop** (`stop { responseId }`), and honest offline/Zero-egress refusal messages.
  3. **Talk (D56 One Pair of Ears + Honest Mute + Spoken Playback):**
     - Requests `voice.start { sampleRate: 16000, channels: 1 }` before opening the phone mic. If Home answers `voice.busy { owner, input }`, keeps the phone mic **shut** and shows `"Your Mac is listening through <input>. Talk here instead?"` (never silently steals the Mac's Continuity mic!).
     - Streams `16 kHz Int16 PCM` via `AudioWorklet` (`voice.sound` with `seq`, `voice.keepalive` during pauses, explicit `voice.end` on stop). Watches `voice.ack { seq }`: if acks stall past the watchdog, drops `"Listening"` honestly instead of listening to nobody!
     - **Real Mute button:** Actually stops/mutes the active microphone track (never just toggles a CSS highlight).
     - **Graceful dictation fallback:** If `AudioWorklet` / `getUserMedia` fails on iOS PWA, clearly tells Ty and drops focus straight into the text composer for iOS keyboard dictation.
     - Streams TIA's spoken replies back cleanly when audio is unlocked by tap (never blurts audio that arrived while the screen was locked).
  4. **Today & Memory:** Live `today`, `errand`, `needs`, and `sleep` changes from `TIA Link` (with `sleep.undo` and `errand.close`).
  5. **Brains & Abilities (`This iPhone` + Monotonic Tightening):**
     - Shows TIA's brain list (`brains` event), lets Ty pick a **phone-scoped paid brain** (per Session 5 Gate 0, showing daily phone spend vs cap from Home) or switch back to a free brain.
     - Displays Mac `controls` read-only for loosening — **tightening controls** (turn an ability OFF, turn Zero-egress ON, hit remote kill switch) send `control.set` live; attempting to loosen displays `"Change on your Mac"` cleanly (matching server-side `mac-only-loosen`).
     - **Ordinary approvals** (reminders, guest-free events) can be approved/declined cleanly from the phone with a **hold-to-confirm** control PLUS a **VoiceOver-accessible tap + confirm fallback** (fixing the VoiceOver audit finding); **send / delete / spend** approvals clearly display `"Approve on your Mac"` (until Passkey/native Secure Enclave proves safe).

---

## Gate C: Built-In 5-Spike iPhone 16 Pro Max Diagnostic Panel (`This iPhone › Phone checks`)

Add a clean, self-contained **"Phone checks (5 hardware tests)"** screen inside `pocket/` › `This iPhone` so Ty can test every real iOS 27 Home Screen PWA unknown on his actual iPhone 16 Pro Max in ~3 minutes right after Session 1 lands:
1. **1. Home Screen Mic (`AudioWorklet` 16 kHz PCM):** Records 3 seconds of live mic frames, confirms real non-zero Int16 PCM chunks + `voice.ack` round-trip from `LocAI Voice` on Mac, and verifies D56 mic release leaves Mac's Continuity mic intact.
2. **2. Passkey / Face ID (`WebAuthn` on `ts.net`):** Runs a standalone non-destructive `navigator.credentials.create` + `.get` passkey test (saved locally only for the test, never granting real spend authority yet) and reports exact pass/error wording on iOS 27.2.1.
3. **3. Wi-Fi ↔ Cellular Reconnect (`lastSeq` Resume):** Sends a ping, pauses while Ty toggles Wi-Fi off/on, and reports exact reconnect ms + whether `resume: 'delta'` recovered cleanly without missing events.
4. **4. Safari Sealed Preview Sandbox:** Opens a test harmless diagnostic artifact at `/link/v1/run/<test-ticket>` (served with Session 4's strict CSP + `sandbox="allow-scripts allow-forms"`) that tests whether inline JS renders, whether `fetch`/`top.location` navigation is blocked, and whether `RTCPeerConnection` is blocked — reporting exact PASS/FAIL per vector.
5. **5. Web Push Notification:** Checks `Notification.permission` + `serviceWorker.ready` + `PushManager` availability (and offers a local test notification via the Service Worker) so Session 3 knows exact iOS 27 Push behavior before wiring VAPID keys.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
   - Required test coverage:
     - `scripts/remote/pocket-serve.test.mjs`: proves `:8891` serves `pocket/index.html`, `manifest.webmanifest`, `sw.js`, and allowlisted assets with strict CSP, blocks path traversal / unlisted files, blocks everything when Zero-egress is ON, and keeps `/remote/api/ask` + `/remote/api/trigger` working untouched.
     - `tests/live-session/v68814-s1-pocket-link.ts`: proves `pocket/` WebCrypto P-256 key generation + signing matches `tia-link.mjs` server verification, mismatching 3 words aborts pairing cleanly, `say`/`stop`/`brains`/`control.set` tightening/loosening work end-to-end, D56 `voice.busy` keeps mic shut, and Mute really stops the mic track.
     - `tests/mounted-ui/v68814-s1-pocket-ui.tsx`: renders `pocket/` at `440×956` (iPhone 16 Pro Max) and `375×812` in night & daylight themes, verifying standalone install prompt in non-standalone iOS Safari, Now/Thread/Talk/Today/Brains/Abilities/Phone checks screens, accessible button labels (no unnamed camera/back buttons), and VoiceOver tap fallback on approvals.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/*.test.mjs`.
3. Write `docs/build-contract/v6.8.8.14/GATE_S1.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` noting **zero Swift changed** plus a **≤10-minute real iPhone 16 Pro Max walkthrough** (start `tailscale serve --bg --https=443 http://127.0.0.1:8891`, open `https://<mac>.<tailnet>.ts.net/remote/` in Safari → **Add to Home Screen** → open from Home Screen → 3-word pair → run the 5 Phone Checks in `This iPhone` and report all 5 results before Session 2!).
4. Make **one single CI-triggering push** on the new `.14` branch. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`).

Beta design attached for design consistency. You are allowed to improve upon the design, but document your choices. 

Target total time from start to final push: ~1hr (goal, not a requirement)

/autocompact 1m