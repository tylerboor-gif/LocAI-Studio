# v6.8.8.13 Gate Z.0 + Gate Z Closeout — Away-Turns Stage Neuron, Remove Duplicate Source Ability, Fix GPT Live First-Pick Availability & Release Closeout

## START & GUARDRAILS (verify before touching any file)
1. Confirm you are on branch `claude/stoic-wright-a45yj5` at tip `073b8edd` (Session 5 CI run `51711081401` green on `ccd0e12f`; Ty completed all Session 1–5 owner-Mac smokes cleanly).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, `docs/build-contract/v6.8.8.12/CLOSEOUT.md` (exact Gate Z closeout pattern), and `docs/build-contract/v6.8.8.13/GATE_S5.md`.
   - **CRITICAL:** Never read `src/utils/hub.ts` or `src/components/HubWorkspace.tsx` whole — use targeted `grep` / line-range reads only.
   - **ZERO SWIFT CHANGES** in this session (do NOT touch any `.swift` file or `scripts/tai-native/build.mjs`). Native app versions stay unchanged.
3. Save this kickoff verbatim as `docs/build-contract/v6.8.8.13/SESSION_Z.md` (`[skip ci]`). Your closeout report is `docs/build-contract/v6.8.8.13/CLOSEOUT.md`.
4. **Execution & CI discipline:**
   - **Parallelize code + Sonnet tests** across Gate Z.0.1–Z.0.3.
   - **No 500-file container test sweeps:** Locally run `npx tsc -b`, `npm run check:design` (zero new entries in `scripts/design-rules-allowlist.json`), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and the new + directly touched tests (including `tests/exact-models/v6884-integration-gaps.ts`) via `node scripts/run-bundled-test.mjs <file>`.
   - **One single CI run:** Push Gate Z.0 with `[skip ci]`. Omit `[skip ci]` ONLY on the final Gate Z closeout push (version bumped to `6.8.8.13`, all docs/reports complete, zero uncovered files). Wait for `sandbox-ci` green, record the run link if needed (`[skip ci]`), and open the Pull Request into `main` — **do NOT merge and do NOT dispatch `milestone-full-grid.yml`** (Ty handles both).

---

## Gate Z.0: Three Surgical Pre-Close Fixes & Final Owner Rulings

### Z.0.1 Move `"While LocAI was closed"` (`TaiAwayTurns.tsx`) Onto the Neural Web as a Lit Stage Neuron/Node
- **Ty's request:** Instead of rendering `<TaiAwayTurns />` inline in the transcript stack (`TaiAppHost.tsx:957`), surface turns/notices from when LocAI was closed as a **clickable lit neuron/node on TIA's neural web** (matching `ideas`, `changes`, and `thought` in `src/components/tai/deliveryBus.ts`, `taiScene.ts`, and `src/components/TaiDelivery.tsx`).
- **Exact behavior:**
  - Add `'away'` to `NodeKind` in `src/components/tai/deliveryBus.ts` (and its distinct fallback placement in `NODE_AT` and neural-web color/pathway in `taiScene.ts`, using design-system tokens so it reads clearly in both themes and doesn't collide with `ideas`, `changes`, or `thought` via `spreadLabels`).
  - Light the `'away'` neuron whenever `desktopLink().away.length > 0 || desktopLink().awayNotices.length > 0` with a crisp pill label (e.g., `"1 while LocAI was closed"` / `"N while LocAI was closed"`).
  - Clicking the neuron opens a clean anchored popover (matching `Thought` / `ideas` / `changes` popovers) displaying the missed turns (`AWAY_SHOWN`, timestamp, `"earlier in Activity › Conversations"` note, and notices) plus two clear actions:
    - **`Close`**: closes the popover ONLY — keeps the neuron lit so Ty can reopen it anytime.
    - **`Got it`**: calls `dismissAway()`, closing the popover AND extinguishing the `'away'` neuron.
  - Remove inline `<TaiAwayTurns />` from `afterTurns` in `src/components/TaiAppHost.tsx` so the Companion stage stays uncluttered.
  - Add a mounted-UI test (`tests/mounted-ui/v68813-z0-away-neuron.tsx`) proving: (a) away turns light the `'away'` neuron and do NOT render inline under the transcript; (b) clicking opens the popover; (c) Close keeps the neuron lit; (d) `Got it` calls `dismissAway()` and clears the neuron.

### Z.0.2 Remove the Older Duplicate `"Read LocAI's own source"` Ability (Web & Browser)
- **Ty's ruling (2026-12-25):** Remove the older `"Read LocAI's own source"` ability under `Abilities › Permissions & Sources › Web & browser` now that Session 5's `locai_code` (`Read LocAI's source code` under `Mac & files`) replaces it cleanly without a per-turn approval card — and frees headroom in Apple PCC's 26/26 tool budget.
- **Fix:** Cleanly remove the older duplicate capability declaration, its legacy approval-card source-read handler (keeping `locai_code` / `locai.code.read` untouched and primary), and update any affected tests under Rule 19 (log every touched test in `docs/TEST_DISPOSITION.md`). Verify `Abilities › Permissions & Sources` shows only ONE source-code row (`Read LocAI's source code` under `Mac & files`).

### Z.0.3 Fix `GPT Live` Showing `"Unavailable."` on Initial Selection (`image_acf857.png`)
- **Observed on Ty's Mac (2026-12-25):** With OpenAI connected in `LocAI Vault.app`, **Cloud voice sessions** ON, and Zero-egress OFF, clicking the **GPT Live** card in TIA's siderail showed **`Unavailable.`** (both under `1 min | 2 min | 5 min` and next to the composer mic button), and stayed `Unavailable.` after picking a voice. Switching to **Apple + Paid Cloud** and switching back to **GPT Live** immediately unlocked it and worked cleanly.
- **Fix:** Trace why `openai-live` evaluated to `Unavailable.` on first pick (inspect `TaiAppHost.tsx`, `TaiConversation.tsx`, `openaiLiveAdapter.ts`, `vaultClient.ts`, and `transports` / broker availability memoization — e.g., missing subscription to `subscribeVault`, stale `openaiLive` broker availability before `loadVault()` settles, or broker readiness probe not firing when `openai-live` is first selected).
- Fix at the root cause so selecting **GPT Live** immediately reflects real OpenAI Vault/browser key + broker readiness without ever requiring switching away and back. Add a focused regression test proving `GPT Live` transitions cleanly from Vault-loading / first-pick to available without a card bounce.

### Z.0.4 Record Ty's Session 5 Continuity Ruling
- Record in `CLOSEOUT.md` and `BUILD_STATE.md`: a paired phone's paid brain keeps reading the ongoing Mac conversation thread (one TIA with continuity across both bodies), while private sources (Mail, Calendar, Shelf, `locai_code`, etc.) remain gated behind `Cloud may see`.

---

## Gate Z: `v6.8.8.13` Release Closeout & Pull Request

1. **Version bump to `6.8.8.13` in all 5 standard places** (`package.json`, `package-lock.json` twice, `src/types.ts` `APP_VERSION`, `src/utils/bench/suites.ts` `DEVELOPMENT_RELEASE` + release manifest — verify with `node scripts/preflight.mjs --runs-ci`). Do **NOT** touch native Swift app versions.
2. **Update release paperwork:**
   - Add the **`v6.8.8.13`** entry to `src/pages/Releases.tsx` (matching `v6.8.8.12`'s concise, factual style).
   - Write **`docs/build-contract/v6.8.8.13/CLOSEOUT.md`** summarizing Sessions 1–5 + Gate Z.0, every green CI run (`51625025894`, `51643979216`, `51663689270`, `51676463817`, `51711081401`, and this Gate Z run), and **only Ty's real owner-Mac verified proofs**:
     - `npm run tai:native-check` PASS across all 5 Mac apps signed with `LocAI Local Code Signing` (`Voice`, `Senses`, `Browser`, `Shape`, new `LocAI Vault.app`).
     - `node scripts/tai-native/vault-proof.mjs` PASS (dummy key saved, modified Vault rebuilt, new build read key after Always Allow, dummy key removed).
     - Live Keychain migration: 9 keys moved cleanly into `LocAI Vault.app` (free Gemini Live key intentionally remains in Chrome due to 1-key-per-provider slot); live provider calls (Claude, Grok, Gemini 4 Neon) and xAI balance succeeded post-migration.
     - Headless `TIA Home` on Mac: booted in `440 ms` / `149 MB` RAM / `awake: true` and answered a turn live with `0` Chrome tabs open.
     - `BargeIn` self-echo fix: `0` self-interruptions across `173 s` of spoken Claude Sonnet 5.6 playback (`8` silent-mic echoes refused; `"Stop."` stopped playback in `4 ms`).
     - `GPT-Live-1.2` live on real OpenAI: `1.14 s` WebRTC connect via `LocAI Vault`, `Marin` voice, `94.2 s` session, live `look_camera` fit check via `GPT-6 Luna` tool delegation (`1,426 ms`, `104,634` bytes, frame discarded), metered at `$0.08` (`$0.0799` including `$0.00075` Luna helper tokens).
     - `locai_code` live read of LocAI's own codebase, `GPT-6.3 Astra` wired with zero integration gaps, `Compare` retired cleanly, and Session 2/4/5 smokes passed.
     - Honest "Not done / carried cleanly" section: `.14` Free Home Screen Pocket PWA (`pocket/`) + 5 real-iPhone spikes; `v6.9` First Light (Rev 8 + mobile intro, `runDebate` headless runner, desktop wrapper decision, `BargeIn.swift` `interruptionRecognitionWindowMs` widening `1.5 s → 3.5 s`, `DesktopBridge` multi-window check); Post-`v6.9` Hub harness overhaul.
   - Update `BUILD_STATE.md`, `AGENTS.md`, `docs/LocAI_CODEMAP.md`, `docs/TEST_DISPOSITION.md`, and `RESUME.md` (concise **≤5-minute final Mac check** covering Gate Z.0's 3 fixes — away-turns neuron/popover, single `Read LocAI's source code` row in Abilities, and `GPT Live` ready on first click — followed by milestone full grid & PR merge instructions).
3. **Local pre-push verification:** `npx tsc -b`, `npm run check:design`, `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, `tests/exact-models/v6884-integration-gaps.ts`, plus all new/touched Gate Z.0 tests.
4. **One single CI-triggering push** on `claude/stoic-wright-a45yj5`. Wait for `sandbox-ci` on `locai-sandbox` to turn green (fix if anything is red).
5. **Open the Pull Request** from `claude/stoic-wright-a45yj5` → `main` titled **`v6.8.8.13: TIA Home, LocAI Vault, TIA Link, locai_code, GPT-6.3 Astra, GPT Live 1.2 & Compare retirement`** with a clear summary and green CI link. **Stop there — do NOT merge and do NOT dispatch `milestone-full-grid.yml`.**
