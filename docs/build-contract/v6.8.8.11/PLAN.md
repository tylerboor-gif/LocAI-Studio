# v6.8.8.11 Build Plan — "Fast Lane, Living Stage, Eyes Everywhere & Sharp Memory"

**Base:** `main` at `8a6c6a45d` (v6.8.8.10 merged).
**Builder:** Fresh Opus 5.6 session per session; parallel Sonnet sub-agents for tests, audits, and paperwork; clean 65% context stop (`"Continue here"`).
**Golden Rule:** Zero bolted-on patches. Every change is a first-class architectural upgrade that elevates LocAI and TIA as a whole.
**Explicitly deferred to its own build:** Hub UI/debt, Inbox, and New Model Integration smoke (Opus 5.6 / GPT-6.3 Astra).
**Explicitly parked for v6.9 ("First Light") and beyond:** Cockpit-free Welcome layout + First Light animation, real-site airport parking acceptance, local LoRA training, `mlx-vlm` bump / Gemma QAT weights, in-place PDF canvas editing, Gemma local audio (`hear-me`), USB mic ducking, desktop pixel-clicking, Gemini Live Duplex 1 (WebRTC Live Interactions), appification, Desk Lab projected 3D, Home Assistant rack bridge.
**On the roadmap after v6.9 (Ty, 2026-12-22):** GPT Realtime (a realtime voice card beside Grok and Gemini Live) and Lyria (Google's music generation).

---

## Goals (What v6.8.8.11 Proves)

1. **Faster CI & zero builder friction (Session 1):** Cut self-hosted `locai-sandbox` wall time substantially by removing legacy v6.8.7.2 diagnostic steps, caching the pinned Python fixture venv on the runner, gating Swift-only tests on Swift changes, enabling esbuild compile caching in the quick lane, fixing the top slow outlier tests, and cleaning up contradictory pre-push rules in `docs/TESTING.md`. Archive `v6.8.8.10` cleanly per House Rule 16.
   - **Ty's ruling (2026-12-22):** esbuild compile caching is left out of v6.8.8.11. Measured first, it would save 1 to 3 seconds a push and take about 2 GB of a CI Mac with 2 to 3 GB free ([GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.11/docs/build-contract/v6.8.8.11/GATE_S1.md)).
2. **Living Stage background-work visuals, cached voice previews & smooth Desktop Bridge grant (Session 2 — Visuals First):**
   - Replace the clipped bare `<TaiDoingLine/>` on the stage with lit nodes on TIA's neural network and dedicated visual states (added to the Visual-State Previewer) for **Handover Note**, **Check-up**, and **Sleep / Dreaming** (interactive mock-up locked by Ty before coding — Rule 11).
   - Add one-click **▶ Preview** buttons for Grok Realtime and Gemini Live voices with permanent on-Mac audio caching (`.locai/tai/voices/previews/`) so each voice only costs ~$0.001 once and plays instantly for $0 forever after.
   - Fix `DesktopBridgeModule.swift`'s first-time macOS Automation dialog timeout (Swift batched once in Session 2 so no later session triggers macOS permission resets).
   - **Ty's rulings (2026-12-22, locked; the full text is [SESSION_2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.11/docs/build-contract/v6.8.8.11/SESSION_2.md)):**
     - Three background-work states join the stage and the Visual-State Previewer (12 to 15): **Handover note**, **Check-up running** and one unified **Dreaming** state with the automatic three-phase Octopus REM cycle (camouflage, chromatophore surge, quiet consolidation). Live foreground states always outrank them.
     - Three saved Dreaming sliders in the Visuals drawer, each 100% by default: **Shapeshift depth**, **Chromatophore richness**, **Camouflage fade**.
     - While Sleep runs, Big TIA's node and Mini TIA's live status both read **Dreaming**, never "processing". No bare background text in the stage's corner.
     - Cloud voice previews live in **TIA › Voice**, with a sample text he can change; each (provider, voice, text) clip is kept on this Mac and paid for once. Not on the stage, not in the settings siderail.
3. **Model-callable `look_camera` (Live 1 is the bar) + Unified Multi-Brain Context (Session 3):**
   - Add `look_camera` (and `look_screen` where appropriate) directly into `TURN_TOOLS` for all vision-capable deep-seat brains (Qwen 3.5 4B, Gemma 4 E4B, Apple PCC, Paid Cloud Claude/Gemini) over the existing `lookDirect` + trust-ladder consent path, replacing rigid `lookFor` / `lookRequest` phrase matching so natural turns (*"fit check"*, *"does this match?"*) work everywhere and Sleep Teacher can learn camera calls from favorited Live 1 examples.
   - Fix Qwen's `pinnedStart` prefix-cache miss (`toolsSame: false`) when transitioning out of a document-in-play session.
   - Stop squeezing Paid Cloud (Claude/Gemini) and Apple PCC (~32K) down to Qwen/Gemma's ~7.4K-char / 16K-token ceiling (`QWEN_HISTORY_BUDGET_CHARS`): implement one canonical lossless transcript + declarative per-brain window projection (`16K` local, `32K` PCC/Cloud Pro, `48K–80K` Paid Cloud) with clean big-brain → small-brain handoff.
   - Audit every setting for hidden `deep-first` traps (ensuring nothing else can silently force deep-first brains back into Apple's legacy split 3B router).
4. **Tip-and-Label Memory & Recall Redesign (Session 4):**
   - Fix `memory.mjs` / `withMemory.ts` bottlenecks (excluded `episode` summaries, exact-word `turnGate()` blocking conceptual recall, `handoverNote` truncation) with write-time organization for zero-lag read-time recall:
     1. **Always-on "Table of Contents" Briefing Card** (~150–250 tokens) inside the cached slow system layer (0 ms live prefill tax).
     2. **Labeled & linked atomic notes** in `memory.sqlite` (3–5 normalized topic labels + 1-hop `related_ids` links; native Node 24 SQLite **FTS5** BM25 + label-first hybrid ranking in <20 ms — verified `FTS5 OK` on `v24.14.0`).
     3. **On-demand `recall_past` tool** across local, PCC, paid, and realtime brains to pull full episode recaps or archived chunks only when needed.
5. **TIA Supporting Spaces UI / Information Architecture Overhaul & Gate Z Close (Session 5):**
   - Interactive HTML mock-ups locked by Ty before coding (Rule 11).
   - **Bounded Master–Detail layout** across all non-stage TIA workspaces (`max-width: 1080px` or ~420px list + right inspector; actions beside row text; no full-width stretched banners).
   - **One Home Per Setting:** Siderail owns "Right Now" (strip duplicate brain pickers & read-only slider mirrors from `TaiControls.tsx`); collapse **Abilities** from 10 sub-tabs to **4 rooms** (`Overview (Controls)`, `Permissions & Sources`, `Hands & Guardrails`, `Automations & Retention`); rename left-nav `SETTINGS › This Mac` to `System & Remote`.
   - **Memory (5 tabs → 3 views):** `What TIA Knows` (Master–Detail + `#label` chips + right-pane Briefing/ToC card), `Past Conversations` (episodes + quiet Noticed/Retired filter pill), and `Manage & Export` (JSON export, Prune test-era, Forget picked up; delete retired Browser copy tombstone; move probe ageing & embedding backend to Check-up Lab).
   - **Check-up (6 tabs → 3 views) + Background Resilience:** `Scoreboard` (merged Overview + Skills, unified Replay-style result card, quiet `Spoken` toggle, fix `"himself"` on Apple on this Mac), `System & Spend (Health)`, and `Lab / Workbench`. Lift `useCheckRun` / Conversation Replay runner state to the app shell (`TaiAppHost`) so navigating away never kills an active replay.
   - **Gate Z Closeout:** Version `6.8.8.11`, `CLOSEOUT.md`, `Releases.tsx`, `BUILD_STATE.md`, `LocAI_CODEMAP.md`, `RESUME.md`, one clean PR to `main`.

---

## Session Schedule

| Session | Focus | Swift? | Mock-up First? | Owner-Mac Spend |
|---|---|---|---|---|
| **Session 1** | **CI & Testing Speed-Up Audit + `.10` Archive Branch** | No | No | $0, 0 PCC |
| **Session 2** | **Visuals First:** Living Stage Background-Work Nodes & Visual States + Cached Voice Previews (Grok & Gemini) + Desktop Bridge Automation Timeout Fix | Yes (1 file: `DesktopBridgeModule.swift`) | Yes (Stage visual states) | ~$0.01 (first-play preview cache), 0 PCC |
| **Session 3** | **Eyes & Context:** Model-Callable `look_camera` / `look_screen` + Post-Doc Cache Fix + Unified Multi-Brain Context + `deep-first` Trap Audit | No | No | ~$0.02 smoke, 0–2 PCC |
| **Session 4** | **Memory Brain:** Tip-and-Label `memory.sqlite` (FTS5 + Labels + Links) + Always-On ToC Briefing Card + `recall_past` Tool | No | No | $0, 0 PCC |
| **Session 5** | **TIA Supporting Spaces UI Overhaul** (Abilities 4 rooms, Memory 3 views, Check-up 3 views + Background Replay) **+ Gate Z Closeout (`6.8.8.11`)** | No | Yes (Abilities, Memory, Check-up) | $0, 0 PCC |