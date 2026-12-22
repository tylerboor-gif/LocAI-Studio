# v6.8.8.11 Session 2 — Living Stage Background-Work Nodes & Octopus-Dreaming State, Cached Cloud Voice Previews, and Desktop Bridge First-Grant Ergonomics

## START & GUARDRAILS
- **Start from:** Branch `claude/beautiful-dijkstra-5j1qyg` at tip `70cb20438` (Session 1 green CI run `50960486695` in 4 min 53 s). Verify `git rev-parse --short=8 HEAD` is `70cb2043` (or newer on this branch) and the tree is clean before editing.
- **Read first:** `docs/HOUSE_RULES.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.11/PLAN.md`, `docs/build-contract/v6.8.8.11/GATE_S1.md`, `RESUME.md`.
- **Save this kickoff** to `docs/build-contract/v6.8.8.11/SESSION_2.md` on your first `[skip ci]` commit (also record Ty's locked Session 2 visual & voice-preview rulings and the post-v6.9 roadmap additions — GPT Realtime & Lyria — in `PLAN.md`).
- **Operating discipline:**
  - Follow `docs/TESTING.md`'s single pre-push rule (House Rule 20): while coding run `npx tsc -b` and touched/new tests; before the final CI push run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, and `PUSH_TEST_FILES` via parallel Sonnet sub-agents.
  - Push intermediate gates with `[skip ci]` so this session triggers **one single CI run** on `locai-sandbox` at session close (zero skip markers in the final CI commit message).
  - **Swift changes ARE in scope here (Gate C + Gate 0 `build.mjs`), and ONLY here in v6.8.8.11** — batch all Swift edits cleanly so macOS permission prompts happen at most once this build. Note: Session 2's CI run will also be the first live verification of Session 1's kept Python env, kept unchanged Swift apps, and Swift-triggered execution of all 24 `REQUIRES_SWIFT_TESTS` (`RESUME.md`).
  - **Stop cleanly at ~65% context** with a `"Continue here"` handoff in `GATE_S2.md` if needed. Do **not** merge to `main` and do **not** dispatch `milestone-full-grid.yml`.

---

## Gate 0 — Session 1 Review Carry (`scripts/tai-native/build.mjs`)
- Per `GATE_S1.md` ("The review", last paragraph) and `RESUME.md`: in `scripts/tai-native/build.mjs`, remove the old app stamp **before** moving the newly built `.app` bundle into place, so a job killed between move and stamp write cannot leave a stale stamp matching an older build. Add or extend a unit test proving the stamp is removed before the swap.

---

## Gate A — Living Stage: Background-Work Neural Nodes & Unified Octopus-Dreaming Sleep State
Ty locked the interactive Living Stage & Octopus-Dreaming visual design (2026-12-22). Build cleanly on the existing neural core (`taiModel.ts`, `taiScene.ts`, `horizonBus.ts`, `TaiCompanion.tsx`, `TaiDelivery.tsx`, `visualPreview.ts`) with zero clipped corner text and strict adherence to Calm / `prefers-reduced-motion` rules:

1. **Extend visual states & previewer (`taiModel.ts`, `visualPreview.ts`, `TaiCompanion.tsx`):**
   - Add three background-work visual states to `TaiRuntimeVisual['state']` and `VisualPreviewId` (bringing `VISUAL_PREVIEW_STATES` from 12 to 15):
     - `'handover-note'` (**Handover note**) — subtle warm-amber pulse on the Projects/Memory cluster with gentle synaptic traces feeding the note node.
     - `'checkup-running'` (**Check-up running**) — rhythmic emerald diagnostic sweep across the clusters with steady pulse packets and a progress node.
     - `'dreaming'` (**Dreaming**) — **one unified Sleeping / Dreaming visual state** implementing the full automatic 3-phase **Octopus REM Cycle** (no separate sub-states needed):
       1. *Camouflage Blend:* core softens, settles toward the dark void background, and adopts muted ambient chroma with slow breathing drift.
       2. *Chromatophore Dream Surge:* organic, slow multi-hue bioluminescent waves (deep violet → indigo → cyan → magenta → warm coral/amber) ripple across the neural lattice while the mesh subtly shapeshifts/morphs along node normals and cluster lobes.
       3. *Quiet Consolidation:* chromatic waves recede back into calm deep-indigo/violet settlement before looping smoothly.
   - **Priority rule:** Live foreground states (`speaking`, `listening`, `transcribing`, `interrupted`, `error`, `scribing`, `document-edit`, active `handsAction`, active `vision` look) ALWAYS outrank background states (`dreaming`, `checkup-running`, `handover-note`). When a live turn starts, background visuals yield immediately.
2. **Dreaming sliders in TIA's Visuals drawer (`horizonBus.ts`, `TaiCompanion.tsx`, `taiScene.ts`):**
   - Add three percentage sliders (`0%`–`100%`) inside TIA's Visuals drawer (under a clean `Dreaming` section or inside the `Look` / `Visual state preview` controls, following `DESIGN_RULES.md`):
     - **Shapeshift depth** — default **`100%`** (`1.0`)
     - **Chromatophore richness** — default **`100%`** (`1.0`)
     - **Camouflage fade** — default **`100%`** (`1.0`)
   - Persist them cleanly in `TaiAppearance` (`horizonBus.ts` `HORIZON_DEFAULTS` / `sanitizeTaiAppearance`) so existing saved appearances default gracefully to `1.0` (`100%`) and clicking **Save appearance** keeps them across restarts.
   - Respect `Calm motion` and `prefers-reduced-motion`: flatten shapeshift amplitude and slow color-wave velocity while keeping the dreaming identity legible.
3. **Lit Neural Nodes for Background Work & Honest Status Wording (`TaiCompanion.tsx`, `TaiDelivery.tsx`, `TaiAppHost.tsx`, `TaiJobs.tsx`):**
   - Wire real live signals from the host (no fake timers, no new polling loops):
     - **Sleep / Dreaming:** active when the launcher's sleep pass is running (`sleep/client.ts` / existing sleep status signal or `taiJobs` / `currentWork`).
     - **Handover Note:** active when the `handover-note` job is running (`taiJobs`).
     - **Check-up Running:** active when `evals` or a conversation replay is running.
   - Surface active background work as **lit neural nodes** on Big TIA's neural network (same visual language as the existing Ideas and Changes nodes: colored glowing node + compact glass pill anchored to its projected node, never overlapping the composer or existing nodes; clicking opens a compact anchored glass popover showing job progress, elapsed time, and an action like `Cancel` / `Open in Check-up` / `Open Memory`).
   - **Locked wording requirement (Ty, 2026-12-22):**
     - On **Big TIA's main stage**, the indicator / lit neural node while Sleep runs MUST read **`Dreaming`** (never `"Processing"`).
     - On **Mini-TIA**, while Sleep runs and no live conversation state overrides it, her live status text MUST read **`Dreaming`** (never `"processing"`).
     - Retire bare clipped background `<TaiDoingLine/>` text on the main stage corner while keeping foreground in-turn status (and active Hands simulation Stop) intact.
   - Keep `TaiCompanion.tsx` strictly presentation-only (containment proof in `tests/mounted-ui/tai-companion.tsx` must stay 100% green: pass plain props/signals from `TaiAppHost.tsx`, never import stores or fetch directly inside `components/tai/`).

---

## Gate B — Cached Cloud Voice Previews Pane in `TIA › Voice`
Ty's ruling (2026-12-22): Put cloud voice previews inside **`TIA › Voice`** with a customizable sample text box (do NOT clutter the main stage or the right settings siderail), and cache generated preview clips permanently on disk so each `(provider, voice, text)` pair is only billed once.

1. **Launcher-side TTS Preview Service & Disk Cache (new small module, e.g. `scripts/tai-voice-preview.mjs`, mounted in `scripts/locai-tai-services.mjs` behind loopback `guardRequest`):**
   - Cache directory: `.locai/tai/voices/previews/` (gitignored under `.locai/`).
   - Cache key: SHA-256 of canonical `${provider}|${voiceId.toLowerCase()}|${normalizedText}` → stores `<hash>.mp3` (Grok) or `<hash>.wav` (Gemini) alongside a tiny `index.json` metadata map (`{ key, provider, voiceId, text, mime, bytes, createdAt, estimatedUsd, model }`, bounded to e.g. 200 clips / 50 MB LRU cleanup).
   - Routes:
     - `GET /tai/voices/previews` — returns cached preview entries (keys, providers, voices, byte count, total cached count) so the UI can immediately badge already-cached voices as `Cached · $0`.
     - `POST /tai/voices/preview` — body `{ provider: 'xai' | 'gemini', voiceId: string, text: string, tier?: 'free' | 'paid' }`:
       1. Enforce `Zero-egress` and input bounds (`text` trimmed, 1–240 chars; `voiceId` validated against the provider's allowlist).
       2. Check disk cache FIRST: on cache hit, return `{ ok: true, cached: true, estimatedUsd: 0, mime, audioBase64 }` immediately with **zero network call and $0 spend**.
       3. On cache miss, require the user's configured provider API key (read via the exact same credential/header seam LocAI's existing xAI / Gemini launcher routes use; refuse clearly with `NO_API_KEY` if missing — never hardcode or log keys):
          - **xAI Grok Realtime voices (`provider: 'xai'`):**
            - Verified endpoint (xAI Voice API, Dec 2026): `POST https://api.x.ai/v1/tts`
            - Headers: `Authorization: Bearer <XAI_API_KEY>`, `Content-Type: application/json`
            - Body: `{ text, voice_id: voiceId, language: 'en' }`
            - Response: raw `audio/mpeg` (MP3 bytes).
            - Cost estimate: `$15.00 / 1,000,000` chars (`text.length * 0.000015`, e.g. ~$0.0007 for a 45-char line). Record spend truthfully in LocAI's paid spend/ledger (`what: 'voice-preview'`) so there is never hidden spend (House Rule 1).
            - Also verify/read the exact Grok Realtime voice list from the existing xAI realtime module (grep `src/utils/tai/` for xAI voices) so the preview dropdown matches the realtime voice picker 1-for-1 (note: if `GET /v1/tts/voices` or existing xAI voice list has 5 or 28 voices, keep one single shared voice list).
          - **Google Gemini Live voices (`provider: 'gemini'`):**
            - Verified model (Google AI Studio / Cloud TTS, Dec 2026 — `gemini-3.1-flash-tts-preview` is retired!): **`gemini-3.8-flash-lite-tts`**
            - Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent` (authenticated with the user's Gemini key via `x-goog-api-key` header, matching LocAI's Gemini convention).
            - Body:
              ```json
              {
                "contents": [{ "parts": [{ "text": "<verbatim sample text>" }] }],
                "generationConfig": {
                  "responseModalities": ["AUDIO"],
                  "speechConfig": {
                    "voiceConfig": { "prebuiltVoiceConfig": { "voiceName": "<voiceId>" } }
                  }
                }
              }
              ```
            - Do **NOT** send `temperature`, `topP`, `topK`, `candidateCount`, or `systemInstruction` (Gemini 3.8 TTS rejects them).
            - Response: `candidates[0].content.parts[0].inlineData` (`data` base64 + `mimeType`). Gemini 3.8 unary `generateContent` returns complete `audio/wav` (24 kHz 16-bit mono RIFF WAV); if `mimeType` ever arrives as raw `audio/L16` PCM, prepend a standard 44-byte RIFF WAV header before saving so browser `<audio>` always plays cleanly.
            - Voices: read directly from `GEMINI_LIVE_VOICES` in `scripts/gemini-live-wire.mjs` (all 30 voices, one source of truth).
            - Cost estimate: `$0` on Free profile tier (note free terms honestly); on Paid tier estimate truthfully from `usageMetadata` (or ~$0.001 fallback estimate if omitted) and log to spend telemetry (`what: 'voice-preview'`).
       4. Write bytes atomically to `.locai/tai/voices/previews/`, update `index.json`, and return `{ ok: true, cached: false, estimatedUsd, model, mime, audioBase64 }`.
     - `DELETE /tai/voices/previews` — clears the preview cache on disk and returns `{ ok: true, removed }`.
   - Never make live network calls in automated tests — stub `fetch` cleanly in script and UI tests.
2. **UI Card inside `TIA › Voice` (new `CloudVoicePreviews.tsx` rendered inside the `TIA › Voice` view alongside `TaiVoiceEngines`):**
   - Built strictly from shared `src/components/ui/` primitives (`Surface`, `SurfaceHead`, `Field`, `Select`, `Segmented`, `Button`, `ButtonRow`, `Badge`) — passes `npm run check:design` with zero new allowlist entries.
   - Controls:
     - **Provider toggle** (`Segmented`): `Gemini Live` (30 voices) | `Grok Realtime` (Grok voices).
     - **Voice picker** (`Select`): searchable/clean list matching the exact realtime voice labels, showing a subtle cached indicator for voices already saved on disk for the current sample text.
     - **Customizable sample text** (`Field`, max 240 chars, saved to local prefs, default: `"Hey boss, ready whenever you are."`) with a quiet `Reset` button.
     - **▶ Preview / ■ Stop** button: plays immediately via HTMLAudioElement / Web Audio (stops any currently playing preview first; respects Zero-egress with a plain explanation if uncached while Zero-egress is on, while still allowing **already-cached** local clips to play offline even with Zero-egress on!).
     - **Honest cost & cache readout:** Shows `Cached on this Mac · $0` when cached, or `First play ~$0.001 (saved on this Mac for free replay)` before first fetch, plus a quiet `Clear cache (N clips)` button.
   - Also clean up one tiny stale fact if confirmed in code: `MODEL_CARDS` (`modelConfig.ts`) still displays `'grok-voice-think-fast-2.0 (pinned in the connection)'` on the Grok Realtime card — check what model ID xAI Realtime actually connects with in code and make sure the card's display string tells the truth.

---

## Gate C — Desktop Bridge First-Grant macOS Automation Timeout Fix (Swift + TS Parity)
- **Root cause (`CLOSEOUT.md`, `DesktopBridgeModule.swift`, `desktop-bridge.mjs`):** On the very first Desktop Bridge read for Finder, Google Chrome, or Safari, macOS pops up its system Automation permission dialog (`"LocAI Senses wants to control Finder/Chrome/Safari"`). Currently `DesktopBridgeModule.swift` hardcodes AppleScript `with timeout of 4 seconds` and `DESKTOP_SCRIPT_DEADLINE_MS = 5000` (page deadline `8000` ms), killing the script before Ty can read and click Allow.
- **Clean architectural fix:**
  1. **Dual-budget deadlines (House Rule 22 parity in `scripts/tai-native/desktop-bridge.mjs` AND `scripts/tai-native/Senses/DesktopBridgeRules.swift`):**
     - Keep steady-state live reads fast: `DESKTOP_SCRIPT_DEADLINE_MS = 5000` (`4` s AppleScript timeout), `DESKTOP_PAGE_DEADLINE_MS = 8000`.
     - Add first-grant / permission-prompt constants: `DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS = 30000` (`28` s AppleScript timeout), `DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS = 35000`.
  2. **Per-app Automation confirmation tracking in `DesktopBridgeModule.swift`:**
     - Maintain a lightweight in-memory + persisted-per-bundle-signature (or `UserDefaults` keyed by `LocAI Senses` code hash / app bundle IDs `com.apple.finder`, `com.google.Chrome`, `com.apple.Safari`) set of apps that have already answered an Automation AppleEvent successfully at least once since this build was signed.
     - On a `finderSelection` or `browserTab` call (or when `args["firstGrant"] == true`), if the target app is not yet confirmed authorized, automatically run with the `28 s` AppleScript timeout and `30 s` `runOsaScript` deadline. The moment the app returns a non-refused response, mark it confirmed so every subsequent live turn runs at the fast `5 s` deadline.
     - If macOS still returns `-1743` (`AUTOMATION_DENIED`), do NOT mark confirmed, and return the clear guidance pointing to `System Settings › Privacy & Security › Automation`.
  3. **Page & UI ergonomics (`src/utils/tai/senses/desktopBridge.ts`, Abilities › This Mac):**
     - When `desktopBridge.ts` calls a Desktop Bridge op for the first time (or via a dedicated `testDesktopBridge(kind)` helper), use `DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS` so the browser doesn't time out ahead of Swift while Ty clicks macOS's Allow button.
     - Add a quiet **`Test permission`** button right on the Desktop Bridge ability cards (when switched on) so Ty can trigger and approve Finder / Chrome / Safari Automation calmly in Settings instead of mid-conversation.
  4. **Parity & simulation tests:** Update the JS↔Swift rules parity test and `fixture-senses.mjs` to cover both the fast steady-state deadline and the `firstGrant` 30 s window + confirmation state transition.

---

## Verification & Close of Session 2
1. Run `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, and every test file in `PUSH_TEST_FILES` plus all new Session 2 tests (using parallel Sonnet sub-agents).
2. Write `docs/build-contract/v6.8.8.11/GATE_S2.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` (include a short, crisp **10-minute Mac smoke checklist** for Ty: test the 3 new Visual-State Previewer states + Dreaming sliders, preview 1 Gemini voice + 1 Grok voice twice to confirm instant `$0` cache hit, and click `Test permission` on Finder/Chrome Desktop Bridge).
3. Make **one single CI-triggering push** (no skip marker in the commit message). Wait for `sandbox-ci` on `locai-sandbox` to finish, confirm:
   - Python env + unchanged Swift apps were reused (Session 1's ~79 s win),
   - All 24 Swift tests ran automatically because `DesktopBridgeModule.swift` / `DesktopBridgeRules.swift` changed,
   - `LocAI Senses` compiled cleanly with 0 errors and all quick-lane tests passed.
4. Record the CI run ID, wall time, and receipt summary in `GATE_S2.md` and `RESUME.md`.
