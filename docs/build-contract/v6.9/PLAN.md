# v6.9 ("First Light") Master Build Plan — The Golden Build

**Locked:** 2026-12-26  
**Base:** `main` at `992bd7eb` (`v6.8.8.14` "TIA in Your Pocket" merged & full milestone grid green; 5/5 real iPhone 16 Pro Max checks + live Apple Web Push verified).  
**Builder Discipline:** Fresh Opus 5.6 session per session; parallel Sonnet sub-agents for tests, audits, and paperwork; stop cleanly at ~65% context (`"Continue here"` in `RESUME.md`).  
**Swift Discipline:** Single batched Swift pass in **Session 1 Gate A** — zero Swift changes in Sessions 2, 3, or 4 (and Session 5 touches Swift only if native `WKWebView` is selected for the desktop wrapper).

---

## Locked Owner Rulings (Dec 26, 2026)

1. **First Light Welcome Navigation (Option A):** First Light lands directly on the cockpit-free TIA stage (Gravitational Calving Void Composer, left/right sidebars hidden) with the **quiet translucent top space-switcher bar** visible (~45% opacity → 100% on hover) alongside `Cmd+K` and voice navigation. Navigating to any other space or expanding TIA glides full studio chrome back in cleanly.
2. **Hub `Revise` on iPhone — Mac-Only:** Lock all remote Hub `revise` actions Mac-only in `v6.9` (alongside `code` accept and all `reject`). Keep non-code `Accept`, document file reading, and sealed `Try it here` interactive previews live on iPhone. Re-enable mobile `Revise` post-`v6.9` once the Hub harness is redesigned and reliably working.
3. **Azelma Welcome Lines:** Both desktop First Light Rev 8 and Mobile First Light v2 warm Kyutai Pocket TTS (Azelma) + local weights during the opening sequence so TIA speaks a **rotating pool of welcome lines** live at arrival (backed by pre-cached Azelma WAV fallback so the downbeat never stutters).
4. **Mobile First Light v2 Source:** Wire Clod's approved design from branch `design/tia-phone-first-light` (`docs/ios-companion/first-light/` — `TAKES.both`, Slow Mac hold, No Signal fallback, tap-to-skip, Reduce Motion, Salamander Grand Piano V3 CC BY 3.0) directly into `src/pocket/`.
5. **Already Built (Not in v6.9):** `locai_code` already shipped in `v6.8.8.13`.

---

## Session Map (5 Sessions)

| Session | Focus | Swift? |
|---|---|---|
| **Session 1** | Archive `.14` + Single Batched Swift Pass + Unified `Today`/`Needs` Truth + Hub `Revise` Mac-Only Lock + Opt-In iPhone Shelf Pictures & Standing Spotlight Search | **Yes (only Swift in S1–S4)** |
| **Session 2** | Mobile Generate i2i/Video UX & Full Redo + Mobile Gallery Upload (`gallery.add`) + Headless `runDebate` (Unlocks iPhone Roundtable) + 1-Click "Distill to Build Plan" | No |
| **Session 3** | Cross-LocAI Header & Sub-View Pill-Nav Alignment Sweep + `ActionsRunner.tsx` Size-Matched Historical CI ETA Progress Bars | No |
| **Session 4** | Desktop First Light Rev 8 + Mobile First Light v2 + Live Pocket (Azelma) & Local-Weight Warmup + Option A Cockpit-Free Welcome Front Door | No |
| **Session 5 + Gate Z** | Real-Site Errand Acceptance (`TaiTermsCard`) + Desktop App Wrapper Decision (`WKWebView` vs. Tauri v2 vs. Electron) + `v6.9` Closeout & Milestone Full Grid | Only if native `WKWebView` is chosen |

---

## Session-by-Session Breakdown

### Session 1 — Archive `.14`, Single Batched Swift Pass, Unified `Today`/`Needs` Truth, Hub `Revise` Lock & iPhone Files Expansion
- **Gate 0 — Archive `.14` (House Rule 16):**
  - Create and push `archive/build-contracts-to-v6.8.8.14` from merged `main` (`992bd7eb`) before trimming superseded `.14` session files (keep `PLAN.md`, `SESSION_3.md`, `CLOSEOUT.md`).
  - Save `docs/build-contract/v6.9/PLAN.md` and `SESSION_1.md`; update stale links in `AGENTS.md`, `BUILD_STATE.md`, `RESUME.md`, and `docs/LocAI_CODEMAP.md`.
- **Gate A — Single Batched Swift Pass (`VoiceModule.swift`, `TaiSpeechHelper.swift`, `DesktopBridgeModule.swift`):**
  - Widen `interruptionRecognitionWindowMs` from `1500` → `3500` in **both** `scripts/tai-native/Voice/VoiceModule.swift:63` AND `scripts/tai-speech/TaiSpeechHelper.swift:65` (preserving `R2-POLICY` parity; fixes Dec 24 `energy-expired` at `2,731 ms`). Add regression test proving `2,731 ms` passes and `> 3500 ms` expires.
  - Audit & polish `scripts/tai-native/Senses/DesktopBridgeModule.swift` multi-window Chrome active-tab resolution (cleanly skipping LocAI's loopback tab across multiple windows with structured `route.desktopRead` reasons) and sweep any leftover `"Abilities › This Mac"` Swift/fixture wording to `"Abilities › Permissions & Sources"`.
- **Gate B — Unified `Today` / `Needs you` Truth Across Desktop & Mobile:**
  - Reconcile the three conflicting Dec 26 counters (`TaiToday.tsx` reading `taiJobs` + loops + proposals, `TIA Link` / `needsTy.ts` reading Hub jobs, and Desktop Neural Web lighting proposals/away changes) onto one canonical bucket model:
    - `decisions` (TIA approvals, waiting/stopped Hub jobs from `needsTy.ts`, open errands awaiting input)
    - `yours` (open personal loops)
    - `suggestions` (proactive beat suggestions)
    - `ideas` (analyst proposals)
    - `away` (unseen `TIA Home` / Sleep changes)
  - Surface waiting/stopped Hub jobs on Desktop `TIA › Today` with **Open in Hub** and 1-click **Archive / Dismiss** so old stopped jobs clear across Mac and iPhone immediately.
  - Sync iPhone `Now` (`Today N`) strictly to `decisions` (matching Desktop `Today`'s `Decisions` count identically), with `Your list` and `Ideas` cleanly grouped inside iPhone `Today`.
  - Fix the stale `"TIA keeps an eye on things only while LocAI is open."` subtitle on `Today` when `TIA Home` (`Keep going when LocAI is closed`) is active.
- **Gate C — Hub `Revise` Mac-Only Lock & Opt-In iPhone Shelf Pictures / Standing Spotlight:**
  - Lock all remote Hub `revise` actions Mac-only in `src/utils/tai/controls/hostApp.ts` (`linkDesk.verdict`) and `src/pocket/review.tsx` (`"Revise or reject on your Mac."`), keeping non-code `Accept`, file previews, and sealed `Try it here` live.
  - Add two default-OFF, Mac-only opt-in toggles under `TIA › Abilities › Permissions & Sources` (monotonic tightening — phone can turn OFF, never ON; zero raw paths):
    1. **Shelf pictures on phone:** Include safe image formats (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.heic`) from consented Shelf folders with inline preview MIME types in `scripts/remote/link-tickets.mjs` and `src/pocket/reader.tsx`.
    2. **Standing Spotlight search in approved folders:** Scoped strictly via `-onlyin <consented-shelf-folder>` (never whole-disk), returning opaque `fileId`s and `matchedBy: 'name' | 'spotlight'`.

---

### Session 2 — Mobile Generate i2i/Video & Full Redo, Mobile Gallery Upload, Headless `runDebate` & 1-Click "Distill to Build Plan" (Zero Swift)
- **Gate A — Mobile Generate i2i / Full Generative Modes, Redo Hydration & `gallery.add`:**
  - Surface `worldsMake.ts`'s already-wired image-to-image, multi-image edit, text-to-video, and image-to-video controls unmistakably on `src/pocket/composer.ts` (clear mode badge/picker + accessible image attachment flow).
  - Upgrade `redoOf()` (`src/utils/tai/link/worldsGallery.ts`) and `landRedo()` (`src/pocket/composer.ts`) to support video clip Redo, preserve source input images, and keep `Change it` / `Make it move` accessible on Redo instead of hiding them behind `tweak: true`.
  - Add `gallery.add` over `TIA Link` (reusing the authenticated image upload lane) so Ty can upload photos straight from iPhone Photos into LocAI's Mac Gallery (`idb.ts`) with an attached prompt/note.
- **Gate B — Headless Roundtable Runner (`runDebate`) & Live iPhone Roundtable:**
  - Lift `runDebate` orchestration out of `src/components/RoundtableWorkspace.tsx` into a headless runner module so desktop tab switches never kill active debates.
  - Wire `TIA Link`'s multi-seat `ask` handler to the headless runner so **multi-seat iPhone Roundtable** (using `.14`'s existing `rim.ts` beads + Pre-Flight Roster Receipt) executes live end-to-end without Chrome parked on the Roundtable view.
- **Gate C — 1-Click "Distill to Build Plan":**
  - Add a 1-click **"Distill to Build Plan"** action on conversations that reads the full lossless SQLite transcript in one pass into a frozen `.md` build plan + `planClaims` appendix ready to drop straight into `Hub › Build from a plan`.

---

### Session 3 — Cross-LocAI Header & Sub-View Pill Alignment Sweep + Test Bench Historical CI ETA Bars (Zero Swift)
- **Gate A — Cross-LocAI Header & Sub-View Navigation Alignment Sweep:**
  - Standardize sub-view pill navigation across every LocAI space onto the canonical left-aligned header-row pattern, fixing Test Bench's right-aligned sticky pill strip colliding with `Workflow`/`Branch` labels and eliminating stray header drift across desktop widths (`1440px`–`3440px`, Light & Dark, zero new `design-rules-allowlist.json` entries).
- **Gate B — Test Bench › GitHub Actions Size-Matched Historical ETA Progress Bars:**
  - Upgrade `src/components/ActionsRunner.tsx` and `src/utils/actionsRuns.ts` to benchmark active CI run progress bars against average durations of historical runs for the same workflow and similar test-file count, displaying honest live ETA / remaining-time readouts alongside step counts.

---

### Session 4 — Desktop First Light Rev 8, Mobile First Light v2, Live Azelma Warmup & Option A Welcome Front Door (Zero Swift)
- **Gate A — Desktop First Light Rev 8 + Live Azelma/Pocket Warmup:**
  - Wire **First Light Rev 8** (70mm WebGL2 black hole `bhTrace`, 6 primal worlds, lazy-loaded Salamander Yamaha C5 piano samples under `public/audio/first-light/` with CC BY 3.0 credit so normal boot stays light).
  - Warm Kyutai Pocket TTS (Azelma) and local model weights during the opening sequence so TIA speaks a **rotating pool of welcome lines** live at the downbeat, falling back seamlessly to pre-cached Azelma WAVs if cold warmup is still finishing.
  - Respect `prefers-reduced-motion`, tap/click/Esc skip, and a replay trigger in settings/menu.
- **Gate B — Mobile First Light v2 (`src/pocket/`):**
  - Port Clod's approved `TAKES.both` intro from `origin/design/tia-phone-first-light:docs/ios-companion/first-light/` (`takes.js`, `tia.js` `film()` hook, `sound.js`, Salamander piano + Azelma voice) directly onto `src/pocket/tiaBody.ts` so TIA flows continuously from frame 0 onto the live `Now` planet with zero cut.
  - Replace the prototype's fake `ANSWERS` timers with `TIA Link`'s real first snapshot/handshake (`Slow Mac` hold at `1.2 s`, `No Signal` grey fallback after `6 s`), plus tap-to-skip and `prefers-reduced-motion`.
- **Gate C — Cockpit-Free Welcome Front Door (Option A):**
  - Land Desktop First Light onto the clean TIA stage (warped hex lattice, Event Horizon, Gravitational Calving Void Composer, left/right sidebars collapsed) with the **quiet translucent top space-switcher bar** (~45% → 100% on hover) + `Cmd+K` + voice navigation.
  - Navigating to any other space or clicking a subtle expand/Focus toggle glides the full LocAI Studio chrome smoothly back in with zero missing controls.

---

### Session 5 + Gate Z — Real-Site Errand Acceptance, Desktop Wrapper Decision & `v6.9` Golden Build Closeout
- **Gate A — Real-Site Errand Acceptance:** Final live proof of a real-site booking/comparison errand with `TaiTermsCard` stopping unconditionally before commit/payment.
- **Gate B — Desktop App Wrapper Decision:** Evaluate and execute Ty's call on the lightweight desktop shell (**native Swift `WKWebView`** vs. **Tauri v2** vs. **Electron**) now that `TIA Home` runs headless outside Chrome.
- **Gate Z — `v6.9` Golden Build Closeout:**
  - Bump version to `6.9.0` (all 5 standard places verified via `node scripts/preflight.mjs --runs-ci`).
  - Update `src/pages/Releases.tsx`, `docs/build-contract/v6.9/CLOSEOUT.md`, `BUILD_STATE.md`, `AGENTS.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md`.
  - One green `sandbox-ci` run → open PR to `main` → Ty dispatches `milestone-full-grid.yml` on `locai-sandbox` → merge Golden Build to `main`.

---

## Standing Operating & CI Rules
1. **Zero 500-file container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and ONLY new + directly touched tests.
2. **One CI run per session:** Push intermediate gates with `[skip ci]`; omit `[skip ci]` only on the final session push so `locai-sandbox` runs once per session. Paperwork commits carry `[skip ci]`.
3. **Never read monoliths whole:** Use targeted `grep` / line-range reads for `src/utils/hub.ts` and `src/components/HubWorkspace.tsx`.
4. **Never merge or dispatch `milestone-full-grid.yml` autonomously:** Ty runs the owner smoke, dispatches the full grid on `locai-sandbox`, and merges.

---

## Explicitly Parked Post-`v6.9` (Do Not Creep Into `v6.9`)
- **#0 Top Priority Post-`v6.9`:** Hub Execution Harness Overhaul ("Anything Machine" — replace Lead/scheduler/workers/reviews while keeping the proven safety chassis; fix non-Gemini reservation inflation & 16-tool-call cold starts; re-enable mobile Hub `Revise`; add Generate↔Hub asset bridge, local sandboxed dev-server + Vision playtester, multi-wave milestone loops, governed local sidecars [Demucs/AMT, FFmpeg, Blender], and Apple PCC tool consolidation [currently 26/26]).
- **Native iOS & Apple Watch App** ($99 Apple Developer Program → private TestFlight only: SwiftUI + Metal, Secure Enclave + Face ID consent keys, locked-screen voice, Vocal Shortcuts, Action Button/Camera Control/LiDAR, on-device Pocket TTS, AloneMind, Watch double-tap approvals, TailscaleKit).
- **Personal Assistant & Lab:** Email & Standalone Inbox (Apple Mail + Gmail), Music / Guitar TAB app, 3D Object Forge, overnight `mlx-lm-lora` DPO/ORPO tuning, `mlx-vlm` bump / Gemma QAT, Gemma local audio (`hear-me`), Moshi/PersonaPlex / `gemini-live-duplex-1`, USB mic ducking, AirPods nod/shake approvals, projected Desk Lab, Home Assistant / Matter rack bridge + speaker recognition.
