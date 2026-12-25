# v6.8.8.13 Session 3 — Gate 0 Rulings & Smoke Fixes (`xai-mgmt` Vault Slot, Track-Only Paid TIA, Thought Node), `TIA Home` Headless Daemon & Provider Key Vault Migration

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/stoic-wright-a45yj5` at tip `53a3169a` (Session 2 CI run `51643979216` green; Ty completed combined S1+S2 owner-Mac smokes).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.13/PLAN.md`, `docs/build-contract/v6.8.8.13/GATE_S1.md`, and `docs/build-contract/v6.8.8.13/GATE_S2.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
3. Save this kickoff verbatim as `docs/build-contract/v6.8.8.13/SESSION_3.md` (`[skip ci]`). Your report is `docs/build-contract/v6.8.8.13/GATE_S3.md` (one row per item, DONE with file:line or NOT DONE with reason).
4. **Swift boundary (strict — overrides commit `c287278a` per Ty's 2026-12-24 afternoon ruling):**
   - Ty explicitly reversed `c287278a` and approved adding the isolated **`xai-mgmt`** slot (`management-api.x.ai`) to `scripts/tai-native/Vault/VaultRules.swift` (and its JS twin `vault-rules.mjs`).
   - `scripts/tai-native/Vault/VaultRules.swift` is the **ONLY** Swift file allowed to change in Session 3. Do **NOT** touch any file under `Voice/`, `Senses/`, `Browser/`, `Shape/`, `Shared/`, or `scripts/tai-native/build.mjs` so ONLY `LocAI Vault.app` (zero TCC permissions, ~4 s build) rebuilds and zero macOS permissions are disturbed.
5. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push intermediate gates with `[skip ci]`. Omit `[skip ci]` ONLY on the final code push at the end of Session 3. Paperwork commits carry `[skip ci]`.
   - **Context guard:** `TIA Home` + Vault migration is substantial — at ~65% context, stop cleanly at a gate boundary (e.g., after Gate A if Gate B would rush), push with `[skip ci]` (or run CI if completing a clean milestone), and write `"Continue here"` in `RESUME.md`. Keep `package.json` at `6.8.8.12`. Do NOT merge to `main` and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Owner Rulings & S1/S2 Smoke Fixes

### 0.1 Add Isolated `xai-mgmt` Slot to `LocAI Vault.app` (Overrides `c287278a`)
- Add provider slot **`xai-mgmt`** to both `scripts/tai-native/Vault/VaultRules.swift` and `scripts/tai-native/vault-rules.mjs` (Rule 22 parity):
  - `hosts: ['management-api.x.ai']`, `header: 'Authorization'`, `scheme: 'Bearer '`
  - Keep `xai` strictly at `['api.x.ai']` so inference and management keys can never cross hosts.
- Update `scripts/tai-native/vault-sim.mjs` and `scripts/tai-native/vault.test.mjs` proving `xai-mgmt` allows `https://management-api.x.ai/...`, refuses `api.x.ai`, and `xai` still refuses `management-api.x.ai`.

### 0.2 Track-Only Mac TIA (Remove Hidden `$1` Budget Caps; Preserve All Approval Gates)
- **Ty's ruling (2026-12-24):** Mac TIA is **metered / track-only** for API spend — she must track every dollar honestly on the spend chip and Global Ledger, **never** silently enforce a dollar cap, throttle output caps, or strip tools (`browser_toolset_20260801`, `computer_use`, `code_interpreter`) on paid brains. Real-world spending/consequence **approval gates** (`commit-rules.mjs`, `TaiTermsCard`, `HandsRules`, `Paid brain` / `Browser computer use` switches) and user-adjustable spend limits in **Hub** and **Roundtable** remain 100% untouched.
- **Fix:**
  1. Audit every `ceilingUsd` / `BudgetRef` inside `src/utils/tai/` (specifically `paidBudget()` in `src/utils/tai/brains/paidBrain.ts:55`, `paidRead`, `computerUse.ts`, `teacher/lesson.ts`, etc.).
  2. Update `paidBudget()` (and any other Mac TIA paid budget ref) so Mac TIA uses a track-only / uncapped advisory budget (`ceilingUsd: null` or `Infinity` — whatever `inferenceBroker.ts` / `anthropic.ts` / `modelContract.ts` cleanly treats as metered-only with no dollar ceiling — plus `allowUnresolvedHostedTools: true` so Claude's `browser_toolset_20260801`, `computer_use`, and `code_interpreter` are NEVER stripped from TIA's calls and Session 2's effort-aware output cap is NEVER silently clamped back to `8,192`!).
  3. Keep `Hub` and `Roundtable` budget/hard-stop enforcement 100% unchanged and tested.
  4. Add a wire regression test (`tests/live-session/v68813-s3-tia-web-errand-tools.ts`) proving a TIA Claude `web_errand` call actually sends `browser_toolset_20260801` in the serialized request body and a TIA Paid Cloud turn with `Run code` enabled actually sends `code_interpreter` (never stripped by a hidden `$1` cap).

### 0.3 Thought Popover Close Keeps the `Thought` Neuron Alive (`image_3719d2.png` Smoke Catch)
- **Cause:** Clicking **Close** on the `Thought` popover (`src/components/TaiThought.tsx` / `TaiDelivery.tsx` / `TaiAppHost.tsx`) currently clears/dismisses the `Thought` neuron/pill on the neural net stage too.
- **Fix:** Clicking **Close** on the Thought popover closes **only the popover**, leaving the `Thought` neuron/pill on the stage clickable so Ty can re-open and re-read her latest reply's thought anytime until the next reply replaces it. Add a mounted-UI regression test.

### 0.4 Desktop Bridge Non-PII `reason` Diagnostics
- In `src/utils/tai/turn/deepTools.ts` / `src/utils/tai/senses/desktopBridge.ts`, record non-PII code fields (`reason?: string`, `behindLocAI?: boolean`, `browser?: string | null` — **never** URL or page title) on `route.desktopRead` so future transcript audits immediately show whether `browserTab` saw `locai-tab`, `private`, `no-browser`, or `behindLocAI: true`.

### 0.5 Record Zero-Egress + Phone Ruling
- Record Ty's ruling in `BUILD_STATE.md` and `docs/build-contract/v6.8.8.13/PLAN.md` (`[skip ci]`): **Zero-egress is a Mac-local desktop-only killswitch** (where `TIA Home` resides) and shuts out the paired phone too (Session 4 enforces this on `:8891`).

---

## Gate A: `TIA Home` Headless Daemon & Shared Mac Stores

Move TIA's mind and remaining browser-only TIA stores out of the Chrome tab into a launcher-supervised headless Node daemon so TIA runs even when Chrome is closed (leaving `TIA Link` WebSocket cutover for Session 4):

### A1. Move Remaining Browser-Only TIA Stores to Launcher (`scripts/tai-store/`)
- Today `browser-store.mjs` already holds TIA's transcripts, retained media, and preferences (`prefs.json`). Move the remaining browser-only TIA stores behind launcher-backed Mac stores under `.locai/tai/` (`0700` dir, `0600` files) with seamless one-time browser import (matching `macStore.ts`'s pattern):
  1. **Analyst store (`src/utils/tai/analyst/store.ts`):** Add a launcher backing (`/tai/store/analyst` in `browser-store.mjs` or `scripts/tai-store/analyst.mjs`) so `TIA Home` and Chrome read/write the same findings, dismissals, and judged cache.
  2. **Meeting minutes records (`src/utils/tai/scribe/minutesDelivery.ts`):** Add a launcher backing (`/tai/store/minutes` or `kv/` prefix `tai:minutes:`) so minutes records survive headless runs.
  3. **Shared settings / preferences:** Verify every TIA pref read by `host.ts` / `brains/*` / `capabilities/*` / `memory/*` / `standing/*` works cleanly outside a browser DOM (injecting a Node-compatible backing in `prefsStore.ts` backed directly by `browser-store.mjs` when running inside `TIA Home`, with zero `window` / `localStorage` crashes).

### A2. Headless `TIA Home` Process (`scripts/tai-home/` + `scripts/dev-local.mjs`)
- Create a clean headless host entry (`scripts/tai-home/home.mjs` + TypeScript bundle/loader for `src/utils/tai/host.ts` and its pure non-UI mind modules — reusing the exact decoupling proven in `.12` S1 where `host.ts` dropped 88 Hub files).
- **Capabilities inside `TIA Home` (no browser required):**
  - Boots cleanly as a child process supervised by `scripts/dev-local.mjs` (or on-demand via `/tai/home/*` loopback routes behind `guardRequest` + `X-LocAI-Client`).
  - **Single-mind lock:** Enforce an explicit ownership lock (`.locai/tai/home.lock` + launcher state) so two minds (Chrome tab + headless daemon) can **never** run conflicting heartbeats, triggers, or turns simultaneously. In Session 3, keep a clean, testable `homeMode` boundary: `TIA Home` boots, exposes `/tai/home/status`, `/tai/home/turn` (headless typed turn), `/tai/home/state`, and runs background heartbeat/timers/triggers when no Chrome tab holds the mind — while the Chrome desktop tab stays 100% functional until Session 4 cuts the tab onto `TIA Link`!
  - **Loopback URL resolution:** Provide a clean `launcherBaseUrl` adapter so every `/launcher/*` fetch inside `src/utils/tai/*` works both in Chrome (`/launcher/...`) and inside `TIA Home` (`http://127.0.0.1:8890/...`).
  - **macOS AC Stay-Awake Power Assertion (D50):** Create `scripts/tai-home/stayAwake.mjs` that holds a lightweight macOS idle-sleep assertion (`caffeinate -i -s` or `caffeinate -i` while on AC power, checked cleanly via `pmset -g batt` / `caffeinate -s` which automatically applies ONLY on AC power!) tied to `TIA Home`'s lifetime (`-w <pid>` so it auto-exits if Home crashes and NEVER prevents display sleep). Never spawns on Linux/tests unless mocked.
- **Prove it in tests (`scripts/tai-home/home.test.mjs`):** Boot real `TIA Home` headless in Node (zero jsdom/browser), verify boot time, single-mind lock, Zero-egress enforcement, a full typed turn over the stand-in brain, and clean shutdown releasing the lock and stay-awake child.

---

## Gate B: Provider Key Vault Migration & Launcher Proxy (`LocAI Vault.app`)

Wire `scripts/tai-native/vault-client.mjs` into the launcher and connect LocAI's provider calls so API keys can live strictly in macOS Keychain via `LocAI Vault.app` and **never** sit in Chrome `localStorage`/cookies or Node memory:

### B1. Launcher Vault Routes (`scripts/locai-vault-service.mjs`, mounted in `scripts/locai-local-services.mjs`)
- Mount strictly behind `guardRequest` (loopback + `X-LocAI-Client: locai-app`) and `scripts/zero-egress.mjs`:
  - `GET /vault/status` → `{ available, mode, signingMode, selfSigned, providers: { [id]: { configured, last4 } } }` (**NEVER** returns raw keys).
  - `POST /vault/set` → `{ provider, key }` → stores key in `LocAI Vault.app` (returns `{ provider, configured: true, last4 }` only).
  - `POST /vault/delete` → `{ provider }` → removes key from `LocAI Vault.app`.
  - `POST /vault/proxy` → `{ provider, method, url, headers, bodyBase64?, stream? }` → checks **Zero-egress first** (fail-closed!), validates against `vault-rules.mjs`, calls `vaultClient.proxy(...)` (supporting both whole responses and chunked SSE streaming), and streams the response back. **Raw keys never enter Node or Chrome.**
  - Include a safe `POST /vault/self-test` (or reuse `native-check` pattern) that stores and deletes a made-up sentinel key in a test-only slot or verifies Vault health without touching real keys.

### B2. Client Integration & Safe Opt-In Key Migration (`src/utils/vaultClient.ts`, `src/utils/providerConnections.ts`, `src/utils/inferenceBroker.ts`, Accounts UI)
- Add `src/utils/vaultClient.ts` talking to `/launcher/vault/*`.
- **Transparent Vault routing:** When a provider is configured in `LocAI Vault.app` (all 8 providers + `xai-mgmt`):
  - `providerConnections.ts` recognizes the provider as connected (`credentialPresent: true`, `source: 'vault'`, showing `Keychain · ••••1234` in Accounts instead of an exposed raw key input).
  - Outbound calls in `inferenceBroker.ts` (and xAI management balance fetches when `xai-mgmt` is in Vault) route through `/launcher/vault/proxy` cleanly (preserving SSE streaming, abort signals, usage receipts, and honest Spend Ledger / Stop booking!).
  - When a provider is NOT yet in Vault (e.g., before Ty runs migration, or on Linux/CI/tests), existing browser-key paths keep working 100% seamlessly so nothing breaks.
- **Explicit, reversible migration UI in `Accounts › Connections` (and `System & Remote`):**
  - Show a clean **"Move keys to Mac Keychain (LocAI Vault)"** card when browser keys exist and `LocAI Vault.app` is ready with **`LocAI Local Code Signing`** (never auto-deletes browser keys if signing is `ad-hoc` or Vault is unavailable!).
  - Migration saves each present browser key (`xai`, `xai-mgmt`, `openai`, `gemini`, `anthropic`, `kimi`, `deepseek`, `zai`, `alibaba`) into `LocAI Vault.app`, verifies `configured === true` + `last4` match from `/vault/status`, and **only then** removes those keys from Chrome `localStorage` / `xai_api_key` cookie.
  - Entering a new key in Accounts when Vault is active saves straight into `LocAI Vault.app` (never writing to `localStorage`/cookie); **Log out** offers clearing browser keys and/or Vault keys honestly.
- **Tests:**
  - `scripts/locai-vault-service.test.mjs`: tests `/vault/status`, `/vault/set`, `/vault/delete`, `/vault/proxy` (both JSON and SSE streaming) against `fixture-vault.mjs`, proving Zero-egress blocks `/vault/proxy` and raw keys never appear in responses or logs.
  - `tests/storage-integrity/v68813-s3-vault-migration.ts`: tests migrating all browser keys + `xai-mgmt` into Vault, verifying browser copies clear ONLY after Vault confirms, refusing auto-clear on ad-hoc signing, and routing an `inferenceFetch` call through `/launcher/vault/proxy` with zero raw key in Chrome storage.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and record any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
3. Write `docs/build-contract/v6.8.8.13/GATE_S3.md`, update `BUILD_STATE.md` and `docs/LocAI_CODEMAP.md`, and write `RESUME.md` with:
   - **Prominent Swift note at top:** ONLY `LocAI Vault.app` rebuilds (~4 s, zero macOS privacy permissions; Voice/Senses/Browser/Shape are untouched).
   - **Mandatory 2-minute Keychain rebuild-persistence proof BEFORE migrating real keys:** Give Ty the exact one-line Terminal command to save a dummy key into `LocAI Vault.app`, force-rebuild `LocAI Vault.app`, and check whether macOS prompts for a Keychain password — so Ty knows with 100% certainty how his Mac handles Vault rebuilds before moving real keys!
   - **Concise ≤10-minute Mac smoke:** Verify (1) `LocAI Vault.app` rebuild & dummy-key persistence, (2) move keys into Keychain and confirm Chrome `localStorage`/cookie are empty while Claude/xAI/Gemini calls + xAI balance still work, (3) `TIA Home` daemon status & headless turn with Chrome tab closed, (4) Thought popover Close keeps the Thought neuron clickable, (5) Claude `web_errand` in TIA actually launches with `browser_toolset_20260801` (no `$1` tool strip).
4. Make **one single CI-triggering push** on `claude/stoic-wright-a45yj5`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`). 

Target for total time from start to final push: 45min - 1hr (goal, not a requirement). 

/autocompact 1m
