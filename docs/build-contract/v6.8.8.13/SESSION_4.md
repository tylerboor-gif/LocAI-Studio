# v6.8.8.13 Session 4 — `TIA Link` Protocol & WebSocket Server (`:8891` + Local `:8890`), Security Controls, Live Composer Contract & Desktop Tab Cutover

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/stoic-wright-a45yj5` at tip `de93e114` (Session 3 CI run `51663689270` green; Ty's real-Mac `node scripts/tai-native/vault-proof.mjs` PASSED with `LocAI Local Code Signing`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.13/PLAN.md`, `docs/build-contract/v6.8.8.13/GATE_S3.md`, `scripts/remote/remote-tai.mjs`, `scripts/tai-home/home.mjs`, `scripts/tai-home/service.mjs`, and `src/utils/tai/home/homeMind.ts`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
3. **ZERO SWIFT CHANGES in Session 4:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched and nothing rebuilds on Ty's Mac.
4. Save this kickoff verbatim as `docs/build-contract/v6.8.8.13/SESSION_4.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.13/GATE_S4.md` (one row per item, DONE with file:line or NOT DONE with reason).
5. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 4. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Keep `package.json` at `6.8.8.12`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Paid TIA Claude Prompt Caching Check

### 0.1 Multi-Turn Claude Prompt Caching in `paidBrain.ts`
- Inspect `src/utils/tai/brains/paidBrain.ts:192` and `src/utils/anthropic.ts`: verify whether multi-turn Claude TIA conversations (Apple + Paid Cloud) automatically send Claude prompt caching (`cache_control: { type: 'ephemeral' }`) following Session 2's cache-by-default work.
- If `paidBrain.ts` does NOT get automatic prompt caching on multi-turn Claude TIA conversations, wire it cleanly (honoring the existing Hub › Global Ledger › Optimization opt-out switch, never breaking single-shot `paidAsk` / `paidRead`) so multi-turn spoken Claude sessions get the ~90% cache-read discount too.
- Add a focused wire test proving Turn 2 of a Claude Sonnet 5.6 TIA Paid Cloud session sends `cache_control` by default.

---

## Gate A: `TIA Link` Contract Schema, WebSocket Server (`:8891` & `:8890`) & Hardened Security Controls

Build the one live channel (`TIA Link`) that both the Mac Chrome window (Gate C) and `v6.8.8.14`'s `$0` Home Screen Pocket PWA (`pocket/`) will speak, with **every security finding from the 2026-12-24 audit enforced server-side**.

### A1. Canonical Protocol Schema & Shared Types (`contracts/tia-link/schema.json` + `src/utils/tai/link/protocol.ts`)
- Define the versioned `TIA Link` v1 contract in `contracts/tia-link/schema.json` (plus matching TypeScript types & runtime validators in `src/utils/tai/link/protocol.ts` and `scripts/remote/tia-link-protocol.mjs` — House Rule 22 parity so future Swift codegen in `ios/` shares one truth):
  - **Envelopes:**
    - Home → Client: `{ v: 1, seq, epoch, type, at, body }` (`seq` monotonically increases per `epoch`; `epoch` rotates on Home restart).
    - Client → Home: `{ v: 1, id, type, at, tz, body }` (`id` client-generated UUID/ULID; Home deduplicates by `id` with a 7-day persistent idempotency table so reconnects never double-run a turn, approval, or paid call).
  - **Handshake:** `hello { protocol: { min, max }, app, device, tz, lastSeq, epoch }` → `challenge { nonce }` → `proof { signature }` → `welcome { protocol, home: { version, epoch }, features[], resume: 'delta' | 'snapshot' }` → `snapshot` (or delta replay from `lastSeq`). Version mismatch answers `upgrade { who, losing[] }`.
  - **Events (Home → Client):** `visual`, `turn.user`, `response.{started,delta,thought,route,completed,cancelled,sentence}`, `floor`, `approval.{asked,settled}`, `today`, `errand`, `memory`, `sleep`, `brains`, `controls`, `notice`, `needs`, `needs.cleared`, `composer`, `review`, `make.{progress,done}`, `voice.{go,busy,ack}`, `chrome.status`, `pong`.
  - **Intents (Client → Home):** `say`, `heard`, `stop` (scoped to `responseId` — stops ONLY that reply, never an unrelated Mac reply), `floor.take`, `look`, `approve`, `decline`, `approval.challenge`, `brain.pick`, `control.set`, `memory.{edit,remove}`, `sleep.undo`, `errand.close`, `voice.{token,tool,start,sound,end,keepalive}`, `handover`, `make`, `ask`, `file.{find,open}`, `verdict`, `ping`.
- Add recorded-session replay fixtures under `contracts/tia-link/fixtures/` tested on both server and client.

### A2. WebSocket Listener on `:8891` (`/link/v1`) + Local Desktop Endpoint on `:8890` (`/tai/link/v1`)
- Implement RFC 6455 WebSocket upgrade handling (using existing deps or a small, clean zero-dep RFC 6455 module in `scripts/remote/ws-frame.mjs` — check `package.json` first; do NOT add bloat) on:
  1. **Remote listener (`127.0.0.1:8891`, `GET /link/v1` upgrade inside `scripts/remote/remote-tai.mjs`):** Exists ONLY while Remote Access is ON. Keep existing `/remote` and `/remote/api/*` HTTP endpoints working untouched until `v6.8.8.14` replaces `remote-page.mjs`.
  2. **Local desktop listener (`127.0.0.1:8890`, `GET /tai/link/v1` upgrade inside `scripts/dev-local.mjs`):** Strictly behind `ingressDecision` / `guardRequest` (loopback Host/Origin only). Available whenever LocAI runs — even when Remote Access is OFF and even when Zero-egress is ON.
- **Connection Watchdog & Resume:**
  - App-level `ping` / `pong` (`15 s` interval / `5 s` pong timeout) on both sides; ring buffer of recent numbered events (`seq`) so reconnects resume via `lastSeq` deltas or fall back cleanly to `snapshot` when `epoch` changed or ring wrapped.
  - Wire `voice.start`, `voice.sound`, `voice.keepalive`, and `voice.end` straight into Session 1's D56 One Pair of Ears broker ops (`voice.holdForRemote`, `voice.releaseFromRemote`, `voice.remoteAudioStart/Chunk/End`) on `LocAI Voice.app`, returning `voice.go` / `voice.busy { owner, input }` and `voice.ack { seq }` for incoming PCM chunks, with instant return on `voice.end` and **`12,000 ms`** dead-stream timeout (never 5 s).

### A3. Non-Negotiable Security Invariants (Server-Enforced on `:8891`)
1. **Zero-Egress = Mac-Local Killswitch (Ty's 2026-12-24 ruling):**
   - Check `scripts/zero-egress.mjs` on every remote HTTP request, every `/link/v1` WebSocket upgrade, AND every incoming remote message.
   - The moment Zero-egress is switched ON (or cloud prefs are unreadable/fail-closed), **close all active `:8891` WebSocket connections immediately** (`code: 4003`, `reason: 'zero-egress'`) and refuse all new remote connections until Zero-egress is turned off at the Mac.
   - Remote clients can **NEVER** turn Zero-egress off (they MAY turn it on / hit kill switch).
2. **Strict Upgrade `Origin` Guard & Two-Factor P-256 Device Auth:**
   - On every `/link/v1` WebSocket upgrade on `:8891`: refuse missing/mismatched `Origin` (must match `Host`), refuse `Tailscale-Funnel-Request`, and require `Tailscale-User-Login === state.ownerLogin`.
   - Extend pairing (`POST /remote/api/pair` / `/link/v1/pair`) to accept a client-generated **ECDSA P-256 public key** (SPKI/JWK — works identically for `.14` Free PWA WebCrypto non-extractable IndexedDB keys AND future native Secure Enclave keys) alongside a 3-word confirmation fingerprint derived from `(code, homePubKey, devicePubKey)` shown on both screens (mismatched words abort pairing cleanly).
   - Every `/link/v1` connection must verify `proof.signature` over the server's random `challenge.nonce` with the paired device's P-256 public key (never trusting `Tailscale-User-Login` alone!).
3. **Monotonic Tightening Rule (Remote Settings):**
   - Classify every setting controllable via `control.set`: a remote client may **tighten** guardrails (turn Zero-egress ON, turn an ability OFF, flip *On her own* → *Ask first*, revoke a device, hit kill switch), and is **strictly refused** (`code: 'mac-only-loosen'`) when attempting to loosen any trust boundary, turn Zero-egress OFF, or enable `Hands`, `Sending`, `Deleting`, `Browser computer use`, or `Cloud may see` sources.
4. **Optional Mac-Enforced Daily Phone Spend Ceiling:**
   - Keep **Mac TIA track-only / unlimited** (Session 3 Gate 0.2).
   - Add a separate, launcher-enforced **daily spend limit strictly for phone-originated paid calls** (`remoteDailySpendCapUsd`, default `$5.00/day`, configurable on Mac in `System & Remote`, `0` = unlimited), tracked in `.locai/tai/remote/state.json` and checked before admitting any remote `make`, `ask`, or paid `say` turn.
5. **Canonical Approval Text Rebuild & Safe Consent Tiers:**
   - On `approval.challenge { requestId }`, Home re-validates live terms and issues a single-use `2-minute` challenge nonce.
   - On `approve { requestId, digest, signature, challenge }`, Home **rebuilds the canonical `shown` approval text itself** from the authoritative stored fields (never trusting prose from a model or client), recomputes SHA-256 over canonical JSON `{ requestId, capabilityId, arguments, terms, page, control, shown, challenge }`, verifies the signature, and enforces one-claim / first-answer-wins across all devices.
   - Keep high-consequence remote approvals (`send`, `delete`, `spend`) **Mac-only** unless signed by a registered `consentKey` (defaults off for PWA devices until proven in `.14`).
6. **File Tickets & Hardened Sealed Hub Preview Routes (Prep for `.14`):**
   - `GET /link/v1/file/<ticket>` on `:8891`: single-device, **2-minute TTL**, re-checks Shelf/folder consent at read time, never accepts raw paths, enforces `Tailscale-User-Login` + `Cache-Control: no-store`, supports byte ranges, logs one Activity row.
   - `GET /link/v1/run/<ticket>` on `:8891`: serves a finished Hub interactive-web artifact under strict isolation headers (`Content-Security-Policy: sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Frame-Options` omitted only for the sandboxed preview frame, `Cache-Control: no-store`), ready for `.14`'s separate-origin Safari test.

---

## Gate B: Live Composer Contract (`D37`/`D64`), Unified `Needs` & Chrome Bridge Heartbeat (`D67`)

### B1. Live Composer Contract Exporter (`src/utils/tai/link/composerContract.ts`)
- Build a pure exporter that generates the exact **Composer Contract** JSON (with a SHA-256 `contract` hash) directly from LocAI's live authoritative registries (`exactModelContracts.ts`, `geminiArgonContract.ts`, `modelCapabilities.ts`, `pricingRegistry.ts`, `fastMode.ts`, `modelConfig.ts`, `paidChoice.ts`, `roundtable.ts`, and Generate model metadata):
  - Covers `generate`, `interact`, `roundtable` (presets + requirements + room settings + per-seat models/levels/tools), and `brains` (every TIA brain card + its real settings, including `Claude Opus 5.6`, `Claude Sonnet 5.6`, `Grok 4.7`, `Gemini 4` lineup, `GPT-6.2 Sol/Astra`, local Qwen/Gemma).
  - Never hardcodes model lists — adding a model to LocAI's contracts automatically updates the exported contract hash and payload.
  - Published via `TIA Link` (`composer` event on connect and on contract hash change) and `GET /tai/link/composer` (loopback).

### B2. Unified `Needs`, Hub `ReviewCard` & Chrome Tab-Awake Heartbeat (`D67`)
- Wire `.12`'s `needsTy.ts` and `hubReviewCard.ts` into `TIA Link` so `needs` / `needs.cleared` and `review` events broadcast cleanly across all connected clients (and settling an approval anywhere clears `needs` everywhere).
- Add an explicit **desktop Chrome tab-awake heartbeat** (`chrome.status { awake, capabilities: ['generate', 'interact', 'roundtable', 'gallery', 'hub-review'] }`, with a `navigator.locks` Web Lock held by the open LocAI tab and a 3-second ack timeout for tab-proxied requests) so in `.14`, if Chrome is closed or frozen, the phone immediately gets `"LocAI tab isn't awake on your Mac"` instead of spinning.

---

## Gate C: Desktop Chrome Tab Cutover to `TIA Link` + `System & Remote` Controls

### C1. Shared TypeScript `TIA Link` Client (`src/utils/tai/link/client.ts`)
- Build a clean, reusable TypeScript `TIA Link` client (WebSocket + `15 s`/`5 s` ping/pong watchdog + `lastSeq` resume + idempotent intent queue + reconnect on `visibilitychange`) used by the desktop Chrome tab now and reusable directly in `.14`'s `pocket/`.

### C2. Desktop Chrome Tab Wired Through `TIA Link` (Seamless Handoff With `TIA Home`)
- Connect `TaiAppHost.tsx` / `windowHold.ts` to the local `/tai/link/v1` WebSocket on `:8890`:
  - Syncs live state (`needs`, `today`, `approvals`, `brains`, `controls`, `composer` contract, `chrome.status`, and any turns/events that happened inside `TIA Home` while Chrome was closed) directly over `TIA Link` — replacing the legacy `remoteRelay.ts` long-poll loops when `TIA Link` is active (keep legacy `/remote` fallback only for unmigrated Ask TAI HTTP shortcuts).
  - Closing Chrome hands off cleanly to `TIA Home` with zero lost state and zero duplicate heartbeats; reopening Chrome reattaches via `lastSeq` / `snapshot` and pulls any missed turns/notices immediately.
  - Zero regressions on desktop voice (`LocAI Voice`), neural stage, Thought popover, Desktop Bridge, or Check-up.
- In `System & Remote` (`TaiRemoteAccessPanel.tsx`), display the new `TIA Link` status (local link connected, remote link ready/blocked by Zero-egress, 3-word pairing fingerprint, paired P-256 devices, and the Mac-only daily phone spend cap setting).

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
   - Required test coverage:
     - `scripts/remote/tia-link.test.mjs`: WebSocket handshake (`hello`→`challenge`→`proof` with real Node `crypto` P-256 keys), `Origin` rejection on upgrade, Funnel rejection, Zero-egress immediate disconnect & refusal, monotonic tightening refusal on loosen, daily phone spend cap enforcement, canonical approval digest rebuild & one-claim, `lastSeq` delta resume + 7-day `id` idempotency, D56 `voice.*` 12 s timeout & instant `voice.end`, file ticket 2-min TTL + no-path check, and sealed preview CSP headers.
     - `tests/live-session/v68813-s4-composer-contract.ts`: proves `composerContract.ts` dynamically exports Opus 5.6 / Sonnet 5.6 / Grok 4.7 / Gemini 4 / Roundtable presets / Brain settings with deterministic SHA-256 hash and zero stale hardcoded lists.
     - `tests/live-session/v68813-s4-desktop-link.ts`: proves desktop Chrome client connects over local `/tai/link/v1`, handles `TIA Home` handoff/reattach via `lastSeq`, syncs `needs`/`approvals`, and triggers `chrome.status` awake/offline cleanly.
     - `tests/provider-wire/v68813-s4-paid-tia-cache.ts`: proves multi-turn Claude TIA Paid Cloud sends `cache_control` by default.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>` and `node --test scripts/remote/tia-link.test.mjs`.
3. Write `docs/build-contract/v6.8.8.13/GATE_S4.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` noting **zero Swift changed / no Mac app rebuild** plus a concise **≤8-minute Mac smoke** (verify local `TIA Link` connected in `System & Remote`, verify Zero-egress immediately blocks `:8891` remote link while keeping local desktop link alive, close Chrome → send a turn to `TIA Home` → reopen Chrome and see it synced seamlessly, and check a 2-turn Claude Sonnet 5.6 TIA Paid Cloud chat for prompt caching).
4. Make **one single CI-triggering push** on `claude/stoic-wright-a45yj5`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`).

Target total time from start to final push: 1hr - 1.5 hrs (goal, not a requirement)
