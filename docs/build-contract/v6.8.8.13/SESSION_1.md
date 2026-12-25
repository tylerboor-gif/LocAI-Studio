# v6.8.8.13 Session 1 — Security Cleanup (`grok.com` Script + Zero-Egress Audit) & Single Batched Swift Session (`LocAI Vault.app`, Desktop Bridge, Media, Barge-In, D56 One Pair of Ears)

Ty's kickoff, 2026-12-24, as given.

## START & GUARDRAILS (verify before touching any file)
1. Confirm `v6.8.8.12` is merged onto `main` at `4a4e4ff5` (`package.json` reads `6.8.8.12`). If not on `main` at `4a4e4ff5` or newer, **STOP** and report it.
2. **Archive branch (House Rule 16):** Create and push `archive/build-contracts-to-v6.8.8.12` from merged `main` (`4a4e4ff5`) BEFORE trimming anything. Then cut a fresh feature branch from `main` for `v6.8.8.13`. Keep `package.json` at `6.8.8.12` until Gate Z.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and `docs/build-contract/v6.8.8.12/CLOSEOUT.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
4. Save the 5-session `.13` plan outline as `docs/build-contract/v6.8.8.13/PLAN.md` and this kickoff as `docs/build-contract/v6.8.8.13/SESSION_1.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.13/GATE_S1.md` (one row per item, DONE with file:line or NOT DONE with reason).
5. **Operating & CI discipline:**
   - **THIS IS THE ONLY SWIFT SESSION IN `v6.8.8.13`.** Every Swift change planned for `.13` is batched here so Ty hits macOS permission prompts at most once for the entire build.
   - **Parallelize code + Sonnet tests:** As soon as Gate 0 lands, spawn Sonnet sub-agents for Gate 0 tests while you code Gate A (and likewise across A1–A5).
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, Linux Swift syntax/Foundation simulations (`bargein-sim.mjs`, `voice-input-sim.mjs`, and the new Vault allowlist sim), and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 1 so `locai-sandbox` compiles all Swift bundles and runs the quick lane once. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

## Gate 0: Archive Trim + Urgent Security Cleanup (`grok.com` Script & Zero-Egress Audit)

### 0.1 Archive v6.8.8.12 Build Contracts (House Rule 16)
- After pushing `archive/build-contracts-to-v6.8.8.12` from `4a4e4ff5`, trim `docs/build-contract/v6.8.8.11/` and superseded v6.8.8.12 session files (`SESSION_1.md`–`SESSION_3.md`, `GATE_S1.md`–`GATE_S3.md`) on the `.13` branch per House Rule 16, keeping `v6.8.8.12/CLOSEOUT.md` and `SESSION_Z.md`, and rewrite any broken links in `AGENTS.md`, `BUILD_STATE.md`, `RESUME.md`, and `docs/LocAI_CODEMAP.md` to point at `archive/build-contracts-to-v6.8.8.12`. Verify `node scripts/check-no-artifacts.mjs` passes.

### 0.2 Remove Leftover External `grok.com` Script & Verify Zero Third-Party Scripts
- **Cause:** A security audit of `.12` discovered every LocAI page still loads a leftover external `<script>` from `grok.com` (artifact of the original Grok app builder) running inside the same DOM origin as Ty's saved provider keys.
- **Fix:**
  1. Grep the entire repo (`index.html`, `src/`, `public/`, `vite.config.ts`, `scripts/`) for `grok.com` or any external `<script src="http...">` / third-party CDN script injection.
  2. Remove the leftover `grok.com` script completely and verify nothing in LocAI depends on it.
  3. Add a permanent regression test (e.g., `tests/storage-integrity/v68813-no-external-scripts.ts`) asserting that `index.html`, Vite output, and served pages contain **zero** external `<script>` URLs (non-relative / non-loopback) and zero `grok.com` script tags.

### 0.3 Zero-Egress Boundary Check
- Audit Zero-egress enforcement across the main outbound request boundaries (`src/utils/tai/cloudPrefs.ts`, `src/utils/inferenceBroker.ts`, `src/utils/api.ts`, `src/utils/anthropic.ts`, `src/utils/geminiInteractionsEngine.ts`, `scripts/locai-gemini-live-broker.mjs`, `scripts/locai-tai-services.mjs`) to verify that when Zero-egress is ON (or cloud prefs are unreadable/fail-closed), **no** cloud provider call, voice preview fetch, model discovery fetch, or external page fetch can leave the Mac. Fix any real bypass found and add a focused regression test proving Zero-egress blocks it.

## Gate A: Single Batched Swift Session (All 5 `.13` Native Changes)

### A1. Signed Keychain Vault & Host-Allowlisted HTTPS Proxy (`LocAI Vault.app`)
Create a new, minimal, **zero-TCC-permission** signed macOS bundle **`LocAI Vault.app`** (`scripts/tai-native/Vault/`, bundle ID `local.locai.vault`, built and signed by `scripts/tai-native/build.mjs` using `"LocAI Local Code Signing"` — matching `LocAI Browser.app`'s zero-permission isolation so rebuilding Senses/Voice never disturbs Keychain ACLs and Vault changes never trigger Accessibility/Automation prompts):

1. **Pure-Foundation Rules Twin (Rule 22 — Linux-testable):**
   - Create `scripts/tai-native/vault-rules.mjs` and its Swift twin `scripts/tai-native/Vault/VaultRules.swift` (Foundation only, compiled & tested on Linux via a new `scripts/tai-native/vault-sim.mjs`!).
   - Define the **strict per-provider HTTPS host allowlist** for all 8 providers:
     - `xai`: `api.x.ai`
     - `openai`: `api.openai.com`
     - `gemini`: `generativelanguage.googleapis.com`
     - `anthropic`: `api.anthropic.com`
     - `kimi`: `api.moonshot.ai`, `api.moonshot.cn`
     - `deepseek`: `api.deepseek.com`
     - `zai`: `api.z.ai`, `open.bigmodel.cn`
     - `alibaba`: strictly validated `{workspace}.{region}.maas.aliyuncs.com` matching `ALIBABA_REGIONS` + `WORKSPACE_RE` (`^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$`)
   - Enforce: `https` scheme only, default port 443 only, no userinfo in URL, no IP literals, no cross-host redirects (`URLSessionTaskDelegate` refuses redirects to any host outside the provider's allowlist), and caller-supplied auth headers (`Authorization`, `x-api-key`, `x-goog-api-key`) are **stripped and replaced** strictly from Keychain.
   - Define the Keychain service namespace (`LocAI.ProviderVault.<provider>`) and redaction helper (`last4` only, never raw key in any response/error/log).
2. **`Vault/VaultModule.swift` + `Vault/main.swift` + `Vault/Info.plist`:**
   - Uses `Shared/BrokerCore.swift` (same framed stdin/stdout JSON-RPC broker + per-spawn auth token over private pipe — **zero TCP port, zero Unix socket** so arbitrary local processes cannot connect to a running Vault).
   - **Operations:**
     - `vault.status {}` → returns `{ signingMode, providers: { [id]: { configured: Bool, last4: String? } } }` (**never** returns raw keys).
     - `vault.set { provider, key }` → stores UTF-8 key in macOS Keychain with `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` (over private stdin pipe only, never argv/env/logs).
     - `vault.delete { provider }` → removes key from Keychain.
     - `vault.proxy { provider, method, url, headers, bodyBase64?, stream? }` → validates `url` against `VaultRules`, injects the provider's Keychain credential (`Authorization: Bearer …` / `x-api-key` / `x-goog-api-key` per provider spec), refuses cross-host redirects, executes via `URLSession`, and returns/streams `{ status, headers, bodyBase64 }` (or chunked stream events for SSE) back over the private broker pipe. **Raw keys never leave `LocAI Vault.app`.**
   - `Info.plist`: `LSUIElement = true`, **zero** privacy usage descriptions.
3. **Launcher & Test Harness Wiring (`scripts/tai-native/build.mjs`, `scripts/tai-native/native-operations.mjs`, `scripts/tai-native/vault-client.mjs`):**
   - Register `vault` in `APPS` in `scripts/tai-native/build.mjs` and in `native-operations.mjs` + `fixture-vault.mjs` (Linux stand-in mirroring `VaultRules` so Sessions 3–5 can wire `TIA Home` against Vault cleanly on both macOS and Linux).
   - **Do NOT migrate Chrome keys out of `localStorage` yet in Session 1** — Session 3 (`TIA Home`) performs the live migration once `TIA Home` is running. Session 1 proves `LocAI Vault.app` compiles, signs, passes `vault-sim.mjs` on Linux & CI Mac, and enforces every host/redirect/no-raw-key invariant.

### A2. `DesktopBridgeModule.swift` — Skip LocAI's Own Chrome Tab & Fix Stale Copy
- **Skip LocAI localhost tab:** In `DesktopBridgeModule.swift` (`tabScript` / `browserTab`), when Chrome's front window active tab is LocAI's own page (`http://localhost:...` or `http://127.0.0.1:...` — matching `desktopIsOwnTab` in `DesktopBridgeRules.swift` / `desktop-bridge.mjs` per Rule 22), walk Chrome's remaining non-incognito windows (front to back) to return the next real non-LocAI web tab; if every open Chrome tab is LocAI (or no other real tab exists), return `{ browser: "Google Chrome", bundleId: "com.google.Chrome", reason: "locai-tab" }` cleanly instead of reading LocAI itself.
- **Stale UI copy:** Update `"Abilities › This Mac"` in `AUTOMATION_PENDING` error copy (`DesktopBridgeModule.swift:100`) to `"Abilities › Permissions & Sources"`.
- Mirror the localhost-tab check in `scripts/tai-native/desktop-bridge.mjs` and `Senses/DesktopBridgeRules.swift` and test parity.

### A3. `MediaModule.swift` — First-Grant Automation Timeout Budget (Music, TV, Spotify)
- **Cause:** `DesktopBridgeModule.swift` already uses a 30 s first-grant budget (`desktopReadBudget`) persisted per build so macOS's first-time Automation permission dialog doesn't time out in 5–8 s. `MediaModule.swift` still uses a hard 8 s / 10 s timeout even on the very first call after a rebuild, causing false timeouts while Ty clicks Allow.
- **Fix:** Mirror `DesktopBridgeModule`'s per-build `confirmed` pattern in `MediaModule.swift` + `scripts/tai-native/media-limits.mjs` (Rule 22 parity):
  - Persist confirmed media bundle IDs (`com.apple.Music`, `com.apple.TV`, `com.spotify.client`) per `LocAI Senses` build in `Application Support/LocAI Senses/media-automation.json` (`0600`).
  - Use a **30 s** Apple Event / **32 s** script deadline on the first unconfirmed call to each app per build (and return an explicit `AUTOMATION_PENDING` message pointing to System Settings › Privacy & Security › Automation if it times out on first grant), then drop back to the normal `8 s / 10 s` budget once the app has answered.

### A4. `BargeIn.swift` — Stop Long-Reply Paid Cloud Acoustic Feedback (`asrPeakMilli === 0` / Recent-Speech Overlap)
- **Cause (from Ty's `.11` Claude Opus 5.5 smoke):** On Ty's external Blue USB mic + built-in speaker setup, long multi-sentence Paid Cloud replies leaked acoustic echo back into SpeechAnalyzer; `recognitionLed.command` bypassed the energy gate at `asrPeakMilli === 0` and fired a false barge-in on garbled fragments of TIA's own reply.
- **Fix (Foundation-only in `scripts/tai-native/Voice/BargeIn.swift`):**
  1. During active playback, **block `recognitionLed`** whenever `turnAsrPeak == 0` (i.e. `asrPeakMilli === 0`, zero measured live microphone energy on the turn).
  2. Track a timestamped rolling tail of TIA's recently spoken words (her last **3 seconds** of speech, using the engine's `now()` clock). Block `recognitionLed` when the recognized text substantially overlaps words TIA spoke in the last 3 seconds (even if fragmented/garbled across a sentence boundary), while preserving genuine voiced/unmatched barge-ins (`stop`, `wait`, real user speech with `turnAsrPeak > 0`).
  3. Add deterministic regression scenarios in `scripts/tai-native/bargein-sim.mjs` / `tests/support/voice-bargein/` proving: (a) `recognitionLed` at `asrPeakMilli === 0` during playback is blocked; (b) recent 3-second playback overlap is blocked; (c) genuine voiced barge-in and explicit Stop with live energy still interrupt immediately.

### A5. `VoiceModule.swift` & `InputChoice.swift` — D56 "One Pair of Ears" + Raw 16 kHz PCM Remote Audio Seam
Prepare `LocAI Voice.app` for `.13` `TIA Home` + `.14` `pocket/` so Continuity iPhone mic on Mac is **never** broken and `.14` needs zero Swift edits:

1. **D56 Remote-Ears Hold (`InputChoice.swift` + `VoiceModule.swift` + `native-operations.mjs`):**
   - Add pure-Foundation state rules in `InputChoice.swift` (tested in `voice-input-sim.mjs`):
     - `remoteEarsHeld: Bool` state (toggled via broker ops `voice.holdForRemote { reason }` and `voice.releaseFromRemote {}`).
     - While `remoteEarsHeld == true`: LocAI Voice pauses local mic capture **without** changing the Mac's system input or forgetting the owner's selected `requestedUID` (e.g., Continuity iPhone mic); any `AVAudioEngineConfigurationChange` or Continuity mic disappearance while held is treated as `"remote-resting"` (never `"input-lost"` or `"device-lost"`, zero fallback to another mic).
     - Explicit `voice.releaseFromRemote` restores local listening immediately (`0 s`); add a safety dead-stream watchdog default of **`12,000 ms`** (`REMOTE_EARS_TIMEOUT_MS = 12_000`, NOT 5 s!) so transient cellular stalls never yank the floor mid-sentence while a crashed phone still auto-releases cleanly.
2. **Remote PCM Audio Injection Seam (`VoiceModule.swift`):**
   - Add broker operations `voice.remoteAudioStart { sampleRate: 16000, channels: 1 }`, `voice.remoteAudioChunk { seq, pcmBase64 }`, and `voice.remoteAudioEnd {}` (guarded to active `remoteEarsHeld` sessions only, capped chunk size ≤64 KB, never written to disk).
   - Convert incoming `16 kHz mono Int16 PCM` buffers directly into the recognizer's `AVAudioPCMBuffer` feed path (same `SpeechAnalyzer` / `VoiceTurnEngine` / vocabulary / turn-ending rules!) and emit `{ kind: "remoteAudioAck", seq }` so the phone knows Home is actively receiving sound.
   - Guard any macOS-26/27-only Speech API calls cleanly so `swiftc` compiles with zero errors on `locai-sandbox`.
   - Add unit tests in `voice-input-sim.mjs` and `scripts/tai-native/native-operations.test.mjs` proving D56 hold/resting/release/12 s timeout and chunk validation.

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - All new & touched tests via `node scripts/run-bundled-test.mjs <file>` plus `node scripts/tai-native/bargein-sim.mjs`, `node scripts/tai-native/voice-input-sim.mjs`, and `node scripts/tai-native/vault-sim.mjs`.
3. Write `docs/build-contract/v6.8.8.13/GATE_S1.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` with a **prominent Swift rebuild notice at the top** (`LocAI Vault.app` added; `LocAI Senses.app` and `LocAI Voice.app` rebuilt — macOS may prompt once for Automation/Microphone; confirm `"LocAI Local Code Signing"` identity is active) and a concise **≤10-minute Mac smoke** verifying:
   - Zero `grok.com` requests in Chrome DevTools Network tab.
   - `LocAI Vault.app`, `LocAI Senses.app`, and `LocAI Voice.app` all build and sign cleanly on Ty's Mac.
   - Desktop Bridge skips LocAI's own localhost Chrome tab.
   - One long Paid Cloud spoken reply (Claude Sonnet 5.6 / Opus 5.6) no longer self-interrupts on `asrPeakMilli === 0` feedback.
4. Make **one single CI-triggering push** (no `[skip ci]` anywhere in the final commit title/body). Wait for `sandbox-ci` on `locai-sandbox` to compile all Swift bundles and go green; fix any red check if needed and record the green run link in `GATE_S1.md` / `RESUME.md` (`[skip ci]`).

Target time (goal, not requirement) from start to final code push: 45 minutes - 1 hour
