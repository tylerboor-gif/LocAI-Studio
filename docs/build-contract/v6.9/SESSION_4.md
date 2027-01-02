# v6.9 ("First Light") Session 4 — Gate 0 Apple Cloud Safety Lock, Desktop First Light Rev 8 (`Flutter` Default + Live Rotating Azelma), Mobile First Light v2 (`TAKES.both` + Clip Uploader) & Option A Front Door + `Cmd+K`

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/loving-wright-aojtfz` at tip `e79015b9` (Session 3 CI run `52130753629` green on `e9065b9c`; `package.json` stays `6.8.8.14` until Gate Z).
2. **ZERO SWIFT CHANGES in Session 4:** Do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
3. **Attached design reference:** Ty attached his approved **`TIA · First Light — Rev 8`** HTML file to this session (containing the full WebGL2 shaders, `Flutter` + `Organ` scores, all three Salamander Grand Piano V3 dynamic layers `4, 8, 12`, and the embedded Azelma `voiceClip`). Read it directly for Gate A and extract its piano + voice audio into `public/audio/first-light/`. *(If for any reason the attachment is absent, fall back to `origin/design/tia-phone-first-light:docs/ios-companion/first-light/audio/` for piano layers `4 & 8` + `voice.mp3` and note it in `GATE_S4.md`.)*
4. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.9/PLAN.md`, `docs/build-contract/v6.9/GATE_S3.md`, `scripts/check-no-artifacts.mjs`, `scripts/zero-egress.mjs`, `src/utils/tai/cloudPrefs.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/link/mindSide.ts`, `src/components/TaiCapabilitiesView.tsx`, `src/utils/tai/capabilities/controls.ts`, `src/utils/tai/warmWalk.ts`, `src/utils/tai/triggers/sayAloud.ts`, `src/components/TaiAppHost.tsx`, `src/App.tsx`, `src/components/WelcomeLauncher.tsx`, `src/components/StudioTopBar.tsx`, `src/components/StudioRail.tsx`, `src/pages/TestLab.tsx`, `src/components/TestLabShell.tsx`, `src/pocket/main.tsx`, `src/pocket/tiaBody.ts`, `src/pocket/sound.ts`, `src/pocket/settings.tsx`, `src/pocket/sw.ts`, `scripts/remote/pocket-assets.mjs`, and `origin/design/tia-phone-first-light:docs/ios-companion/first-light/{README.md,takes.js,tia.js,sound.js,takes.css}` via `git show`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
   - **CRITICAL:** Keep **`Gallery` in the top bar untouched** in Session 4 (moving Gallery is earmarked for Session 5 or post-`v6.9`).
   - **CRITICAL:** Do NOT replace `src/pocket/tiaBody.ts` with the older prototype `tia.js` — merge only the `film()` hook, black hole pass, and visual hooks onto `main`'s live `tiaBody.ts`.
5. Save this kickoff verbatim as `docs/build-contract/v6.9/SESSION_4.md` (`[skip ci]`). Your report is `docs/build-contract/v6.9/GATE_S4.md` (one row per item, DONE with file:line or NOT DONE with reason).
6. **Operating & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate 0 → Gate A → Gate B → Gate C.
   - **No 500-file Linux container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `node --test scripts/remote/*.test.mjs`, and ONLY the new + directly touched tests via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gates 0, A, B with `[skip ci]`. Omit `[skip ci]` ONLY on the final Session 4 push after Gate C and local verification pass. Wait for `sandbox-ci` green; record the green run URL (`[skip ci]`).
   - **Context guard:** At ~65% context, stop cleanly at a gate boundary, push with `[skip ci]`, and write `"Continue here"` in `RESUME.md`. Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

---

## Gate 0: Safety Fix — Keep Apple Cloud Switch Monotonically Tightened Against Remote Phone Picks

### 0.1 Root Cause & Exact Behavior (`scripts/zero-egress.mjs`, `src/utils/tai/cloudPrefs.ts`, `src/utils/tai/brains/deepSeat.ts`, `src/utils/tai/link/mindSide.ts`, `src/components/TaiCapabilitiesView.tsx`, `src/utils/tai/capabilities/controls.ts`)
- **Fault:** Turning Apple Cloud OFF with its own switch on the Mac can currently be undone if the iPhone picks **Private cloud** or **Cloud Pro**, because `pickBrain` calls `saveDeepBrain`, which always saves `appleCloud: !local` (`true`).
- **Trap to avoid:** Do **NOT** simply refuse a phone's cloud pick whenever `appleCloud === false` — picking a local brain (`Qwen`, `Gemma`) also sets `appleCloud: false`, which would prevent the phone from ever switching back to Private Cloud when the switch was never turned off!
- **Required fix:**
  1. **Record switch-off separately:** Add a boolean field (e.g., `appleCloudOffBySwitch`) to `CloudPrefs` (`cloudPrefs.ts`, `CLOUD_PREF_DEFAULTS: { ..., appleCloudOffBySwitch: false }`).
     - Both places that flip the Apple Cloud switch OFF must set `appleCloudOffBySwitch: true`: `flip()` in `src/components/TaiCapabilitiesView.tsx` (when `k === 'cloud-pref' && !on`) and `cloudPref('appleCloud', ...)` in `src/utils/tai/capabilities/controls.ts` (when `!on`), AND `"Keep everything on this Mac"` in `CloudSettingsBanner` (`TaiCapabilitiesView.tsx:269`) must set `appleCloudOffBySwitch: true`.
  2. **Clear when re-enabled at Mac:** Turning the Apple Cloud switch ON, clicking `"Use the defaults"` (`TaiCapabilitiesView.tsx:270`), or picking a cloud brain (`pcc` / `cloud-pro`) **at the Mac** (`saveDeepBrain` when invoked locally) sets `appleCloudOffBySwitch: false`.
  3. **Refuse remote loosening in `mindSide.ts` `pickBrain`:** When `b.remote === true` AND the requested brain is `PCC_ID` (`pcc`) or `CLOUD_PRO_ID` (`cloud-pro`) AND Apple Cloud is turned off by the switch, refuse with code `'mac-only-loosen'` and reason `"Apple cloud is off. Turn it on at your Mac."` — leaving `appleCloud` untouched (`false`).
  4. **Zero-egress validator safety (`scripts/zero-egress.mjs`):** Update `CLOUD_PREF_FIELDS` / `readCloudRecord` so a **missing** `appleCloudOffBySwitch` field reads cleanly as `false` (never as damaged settings!), while a non-boolean value still fails closed as damaged.
  5. **Pre-fix saved settings backwards-compatibility:** If a cloud brain (`pcc` or `cloud-pro`) is already stored while `appleCloud === false`, that combination could only come from the switch — treat it as turned off by the switch until cleared at the Mac.

---

## Gate A: Desktop First Light Rev 8 (`Flutter` Default + `Organ` Toggle) & Live Rotating Azelma via `warmWalk`

### A1. Shared Lazy Audio Assets (`public/audio/first-light/`)
- Extract the Salamander Grand Piano V3 MP3 samples and embedded Azelma `voice.mp3` from the attached Rev 8 HTML file (verifying exact filenames/keys shared by Desktop and Mobile) into **`public/audio/first-light/`**.
- Add **`public/audio/first-light/CREDITS.txt`** (and include the attribution in `AboutLocai.tsx` / First Light settings):
  > `Salamander Grand Piano V3 (Yamaha C5) by Alexander Holm, licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).`
- Keep all First Light audio strictly lazy-loaded on demand (never inlined into the main JS bundle). Verify `node scripts/check-no-artifacts.mjs` passes with 0 violations.

### A2. Desktop First Light Rev 8 Integration (`src/components/FirstLightOverlay.tsx`, `src/utils/firstLightScore.ts`, `src/utils/firstLightLines.ts`)
- Port Rev 8's WebGL2 5-pass HDR renderer (cosmos, 6 primal worlds + scan crystallization, 2 moons, twin collision, 60-step Schwarzschild `bhTrace`, hex passage, home dissolve, ribbons, point sprites, smear feedback, 6-level bloom + streak, composite) and `Score` engine into clean TypeScript modules.
- **Locked soundtrack & production cleanup:**
  - **`Flutter` (solo piano)** is the **default** soundtrack (`'flutter'`); **`Organ` (organ & piano)** is the toggleable alternative (`'organ'`, persisted in `localStorage`).
  - Strip Rev 8's prototype-only custom MIDI/audio drop-in (`#scorePanel` upload), fake voice drop-in (`#voicePanel`), and fake mock-up `#composer` — when First Light reaches `T_IGNITE` / `T_END` (or `Skip`), transition smoothly straight onto the **real** live `TIA › Companion` stage!
- **Audio unlock & playback controls:**
  - Keep Rev 8's clean black entry gate: **"Enter LocAI"**, **"Enter without sound"**, and the compact **`Flutter` | `Organ`** soundtrack selector.
  - During playback, provide quiet hover/bottom controls: `Pause` (`Space`), `Skip` (`Esc` / `S`), `Sound on/off`, and `Flutter / Organ` switch.
- **Locked play cadence & motion rules:**
  - **Once per calendar day:** Play automatically on the first fresh open of the calendar day (keyed by `localDateKey(new Date())` in `localStorage`). A same-tab reload (`sessionStorage` `locai-navigation-v1`) returns straight to where Ty was without replaying.
  - **1-click Replay anytime:** Expose **"Replay First Light"** in `Cmd+K` (Gate C) and inside TIA Companion's visuals/controls (and `About LocAI`) so Ty can replay it on demand regardless of today's date or Calm mode.
  - **Reduce Motion & Calm mode:** On automatic open, if `prefers-reduced-motion: reduce` OR TIA's `calm` motion setting is ON, skip straight to the clean TIA landing without playing the 48 s film (manual Replay still plays when explicitly clicked).

### A3. Reuse Existing `warmWalk` + Live Rotating Azelma Welcome Lines (`src/components/TaiAppHost.tsx`, `src/utils/firstLightLines.ts`, `src/utils/tai/triggers/sayAloud.ts`)
- **Single warmup path (zero duplicate warmers):** Expose a lightweight trigger so the instant Ty enters First Light (at `t = 0`), `TaiAppHost.tsx` immediately starts its existing `runWarmWalk(...)` (LocAI Voice + chosen Pocket voice → LocAI Senses → seated local model) instead of waiting `KEEP_READY_START_DELAY_MS` (3 s).
- **Rotating Boss-style welcome pool (`src/utils/firstLightLines.ts`):**
  - Export a clean rotating pool of 7 welcome lines (remembering the last index in `localStorage` so the same line never plays twice in a row):
    1. `"Welcome back, boss. What are we working on today?"`
    2. `"Good to see you, boss. Everything's warmed up and ready."`
    3. `"Systems online, boss. Where are we starting today?"`
    4. `"All quiet on the home front, boss. What's first on the board?"`
    5. `"I'm here, boss. Point the way."`
    6. `"Ready when you are, boss. What are we building today?"`
    7. `"Good to have you back, boss. What's on the docket?"`
- **Live speech with truthful fallback at `T_VOICE` (sound-on runs only):**
  - Check whether TIA's chosen Pocket voice (e.g., `pocket:azelma`) is warm and ready (`lastVoiceReadiness` / `checkVoiceReadiness`).
  - If ready: duck the Web Audio score and speak the next rotated welcome line **live** via `sayAloud(..., { warmFirst: false })`, displaying that exact line as the caption. **Never let Apple system speech stand in:** if Pocket is not warm/ready, unavailable, or fails, play the pre-baked Azelma `/audio/first-light/voice.mp3` cleanly through Web Audio and show its exact caption (`"Welcome back, boss. What are we working on today?"`) — House Rule 4 truth!

---

## Gate B: Mobile First Light v2 (`src/pocket/`) + Custom Azelma Clip Uploader

### B1. Add `film()` & Black Hole Pass Cleanly to `src/pocket/tiaBody.ts`
- **Do NOT replace `src/pocket/tiaBody.ts` with the older design-branch `tia.js`!**
- Extend `src/pocket/tiaBody.ts` (preserving `ALTITUDE`, `LOOKS`, flat 2D fallback, `reduced()`, `hidden()`, and `webglcontextlost`/`restored`) with:
  - `film(frame | null)` override hook (taking full control of `x, y, r, yaw, pitch, look, level, hot, life, mix, floor, net, wide, size, core, rim, body, eye, dust, hole, clock, tilt, roll, pull, node, edge, color, extra` while First Light runs, then returning control cleanly on the exact live `Now` planet coordinates with zero cut).
  - `spark(i, v, rgb)`, `wave(i, rgb)`, `clear()`, and `size()`.
  - `rimA`, `body`, `apt` uniforms in `SKY_FS`, plus the lazy half-resolution WebGL2 black hole shader pass (`HOLE_FS` + `COPY_FS`) allocated only while `hole > 0.004` (gracefully omitted on 2D flat fallback).

### B2. Port `TAKES.both` + Real `TIA Link` Handshake + Tap-for-Sound & Corner `Skip` (`src/pocket/firstLight.ts`, `src/pocket/firstLightSound.ts`, `src/pocket/main.tsx`, `src/pocket/pocket.css`)
- Port Clod's approved `TAKES.both` (11.8 s continuous sequence: black hole → 240 points → Listening → Looking → Thinking → `DRAFT` → 4 signal bars → Dreaming → Checking → Speaking → continuous glide onto `Now`) plus **Slow Mac** and **No Signal** (`setAlone` / `lose` / `HUSHED`) from `origin/design/tia-phone-first-light:docs/ios-companion/first-light/{takes.js,sound.js,takes.css}`.
- **Wire real `TIA Link` status (no fake `ANSWERS` timers):**
  - Hold at `1.2 s` (`"Looking for home"` → `"Still looking for home"`) until `view.line.state === 'ready'` (real first `welcome`/`snapshot`).
  - After `6 s` of waiting (or immediately if `door` reports `'zero-egress'`, `'off'`, or `'identity'`), transition smoothly into the grey **No Signal** ending (`"No signal, boss. I'm slower on my own, but I've got your day."` — text only, no stand-in voice).
- **Locked play cadence, audio unlock & corner `Skip` (iOS Safari PWA hardened):**
  - Plays automatically **once per calendar day** on the first fresh open of the day (keyed by local date in `localStorage`), plus manual **"Replay First Light"** in `This iPhone`.
  - **iOS Safari audio unlock rule:** On auto-open, start visually right away with a subtle **`Tap for sound`** pill. The **first tap anywhere on the stage** must call `AudioContext.resume()` and set `navigator.audioSession.type = 'playback'` **synchronously inside the pointer/click handler** (never after an `await` or `setTimeout`, and never hardcode `sampleRate` on `new AudioContext()`!), starting/syncing the Salamander piano + Azelma audio cleanly to current film time `T`.
  - Provide a crisp corner **`Skip`** button (`e.stopPropagation()` so it skips immediately instead of unlocking sound) that glides straight into the live `Now` screen (or No Signal landing when offline).
  - On manual **Replay First Light**, unlock `AudioContext` synchronously inside the Replay button click so sound plays from frame 0!
  - Respect BOTH `prefers-reduced-motion: reduce` AND `prefs.calm` on automatic open (skip straight to `Now`; manual Replay still plays).

### B3. Mobile Rotating Azelma Clip Uploader (`src/pocket/welcomeClips.ts`, `src/pocket/settings.tsx`)
- Built-in default: `/remote/audio/first-light/voice.mp3` (`"Welcome back, boss. What are we working on today?"`).
- Add a clean **First Light** section inside **`This iPhone`** (`src/pocket/settings.tsx`):
  - **`Replay First Light`** button.
  - **`Welcome voice clips`** manager:
    - Upload `.mp3` / `.wav` / `.m4a` clips from iPhone Files / iCloud Drive (stored locally in IndexedDB `tia-pocket-welcome-clips` on the iPhone — never uploaded to any cloud), validated via `decodeAudioData` (max `2 MiB`, max `12 s` per clip), with optional caption text, ▶ Preview button, and Delete button.
    - Copyable 1-line Mac Terminal command (`~/locai-pocket/.venv/bin/pocket-tts generate --voice azelma --text "Ready when you are, boss." --output-path ~/Desktop/tia-welcome-2.wav`) so Ty can render extra Azelma clips on his Mac whenever he wants.
    - When extra clips exist, Mobile First Light rotates cleanly through `[built-in, ...uploaded]` (never repeating back-to-back, showing the clip's caption if set or hiding the caption cleanly if left blank).

### B4. Strict Allowlisted Asset Serving & Service Worker (`scripts/remote/pocket-assets.mjs`, `src/pocket/sw.ts`)
- Serve the Mobile First Light piano MP3s (`KEYS` from `sound.js`) and `voice.mp3` from `public/audio/first-light/` under explicit allowlisted routes `/remote/audio/first-light/<file>.mp3` in `POCKET_FILES` (`Content-Type: audio/mpeg`, ETag, zero arbitrary filesystem reads).
- Cache these audio files fail-soft in `src/pocket/sw.ts` (never failing SW install if offline/slow) so even offline **No Signal** opens can play the hushed piano cleanly.

---

## Gate C: Retire `WelcomeLauncher`, Option A Cockpit-Free Front Door & `Cmd+K` Quick-Jump Palette

### C1. Retire `WelcomeLauncher` as Startup Front Door (`src/App.tsx`, `src/components/WelcomeLauncher.tsx`)
- Replace `studioWelcome` splash landing with direct landing onto **`TIA › Companion`** (`page = 'tia-companion'`, `pagesUnlocked` ready immediately without gating on exiting `WelcomeLauncher`), with Desktop First Light overlaid cleanly when due.
- **Keep `Gallery` in the top bar untouched!** (`About LocAI` and `Gallery` remain directly reachable from the top bar.)
- Update any tests previously asserting the `WelcomeLauncher` startup screen under House Rule 19 and record every change in `docs/TEST_DISPOSITION.md`.

### C2. Option A — Cockpit-Free Welcome Front Door (`src/App.tsx`, `src/components/StudioTopBar.tsx`, `src/components/StudioRail.tsx`, `src/components/TestLabShell.tsx`, CSS)
- Add a clean **`frontDoorFocus`** state for `TIA › Companion`:
  - Defaults to `true` on fresh arrival onto `TIA › Companion` (and immediately after First Light finishes).
  - While `frontDoorFocus && page === 'tia-companion'`:
    - Collapse/hide the left TIA sidebar and right settings rail so TIA's Event Horizon, warped hex lattice, and Void Composer own the viewport cleanly.
    - Keep the **top space-switcher bar** visible in **quiet translucent mode** (~`0.45` opacity → `1.0` smoothly on `:hover` / `:focus-within`), plus a quiet, accessible **`Show sidebars`** (or **`Cockpit`**) toggle pill on the TIA stage (and **`Focus stage`** when sidebars are open to collapse back anytime).
  - Navigating to **any other space** (`Generate`, `Interact`, `Projects`, `Roundtable`, `Hub`, `Gallery`, `Accounts`, `About LocAI`) or any TIA sub-page (`Today`, `Activity`, `Memory`, `Abilities`, `Voice`, `System & Remote`, `Desk Lab`, `Check-up`) smoothly glides the full standard LocAI Studio chrome (full-opacity top bar + left sidebar + right rail) right back in.

### C3. Lightweight `Cmd+K` Quick-Jump Palette (`src/components/CommandPalette.tsx`, `src/App.tsx`)
- Build a crisp, keyboard-first quick-jump palette (`Cmd+K` on macOS / `Ctrl+K` elsewhere; `Escape` or backdrop click closes; `ArrowUp`/`ArrowDown`/`Enter` navigates; instant substring filter; strictly using shared `src/components/ui` glass/focus tokens with zero new `design-rules-allowlist.json` entries).
- Lists every space & TIA/Hub room (`TIA Companion`, `TIA Today`, `TIA Activity`, `TIA Memory`, `TIA Abilities`, `TIA Voice`, `TIA System & Remote`, `TIA Desk Lab`, `TIA Check-up`, `Generate`, `Interact`, `Projects`, `Roundtable`, `Hub · Mission Control`, `Hub · Work Queue`, `Hub · Test Bench`, `Hub · Decision Lab`, `Hub · Global Ledger`, `Hub · Squad`, `Gallery`, `Accounts`, `About LocAI`) PLUS two quick actions: **`Replay First Light`** and **`Toggle Focus stage`**.

---

## Verification, Paperwork & Single CI Push
1. Register all new tests in `src/utils/bench/suites.ts` and log every Rule 19 update in `docs/TEST_DISPOSITION.md`:
   - `tests/live-session/v69-s4-apple-cloud-lock.ts`: proves Gate 0 end-to-end (switch off at Mac → phone Private Cloud & Cloud Pro both refused `mac-only-loosen` and `appleCloud` stays false; Mac on Qwen with switch untouched → phone Private Cloud allowed; phone Qwen → Private Cloud allowed; switch off then Mac picks cloud brain → clears flag & phone allowed afterwards; missing field in `zero-egress.mjs` reads clean; pre-fix cloud brain with `appleCloud: false` treated as off-by-switch).
   - `tests/mounted-ui/v69-s4-desktop-first-light-and-front-door.tsx`: proves once-per-day cadence vs same-tab reload, `Flutter` default + `Organ` toggle, rotating welcome line pool & no Apple-voice stand-in fallback, `Calm` / `prefers-reduced-motion` auto-skip, Option A translucent top bar + collapsed sidebars gliding back on navigation/toggle, `Gallery` preserved in top bar, and `Cmd+K` filtering/navigation + `Replay First Light`.
   - `tests/mounted-ui/v69-s4-pocket-first-light.tsx`: proves `tiaBody.ts` `film()` hook + black hole support without breaking existing screens, `TAKES.both` real `TIA Link` handshake (`Slow Mac` hold resuming on `ready`, `No Signal` grey ending after `6 s`), first-tap synchronous audio unlock + corner `Skip`, custom Azelma clip uploader validation/rotation/delete in `This iPhone`, and `pocket-assets.mjs` allowlisted serving of `/remote/audio/first-light/*.mp3`.
2. Run locally:
   - `npx tsc -b`
   - `npm run check:design` (zero new allowlist entries)
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `node scripts/boot-check.mjs`
   - `node --test scripts/remote/*.test.mjs`
   - All new & directly touched tests via `node scripts/run-bundled-test.mjs <file>` (including `v68813-s5-phone-brain.ts`, `v68813-s4-desktop-link.ts`, `v68814-s1-pocket-link.ts`, `v68814-s2-pocket-worlds.ts`).
3. Write `docs/build-contract/v6.9/GATE_S4.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` noting **zero Swift changed** plus a **≤10-minute Mac + iPhone First Light check**:
   - Gate 0 check: turn Apple Cloud OFF at Mac → try picking Private Cloud on iPhone → confirm refused (`"Apple cloud is off. Turn it on at your Mac."`); turn back ON at Mac → phone pick succeeds.
   - Desktop First Light check: open a fresh tab → confirm **`Flutter`** is selected by default → click **"Enter LocAI"** → watch Rev 8 dissolve straight onto TIA's Option A cockpit-free front door with Azelma speaking a rotating welcome line live → verify translucent top bar brightens on hover, `Show sidebars` reveals full chrome, `Cmd+K` jumps cleanly across spaces, and **Replay First Light** replays with **Organ** toggleable.
   - iPhone First Light check: open TIA on iPhone → watch black hole + 240-node tour → tap screen once to turn sound ON (verify Salamander piano + Azelma) → test corner **`Skip`** on a Replay from `This iPhone` → check the **Welcome voice clips** uploader & Mac render command in `This iPhone` → briefly turn off Wi-Fi/Tailscale to see **Slow Mac** / **No Signal** fallback.
4. Make **one single CI-triggering push** on `claude/loving-wright-aojtfz`. Wait for `sandbox-ci` green; fix if red; record the green run link (`[skip ci]`). Do NOT merge and do NOT dispatch `milestone-full-grid.yml`.

Target total time from start to final push: 1 - 1.5hrs (goal, not a requirement)
