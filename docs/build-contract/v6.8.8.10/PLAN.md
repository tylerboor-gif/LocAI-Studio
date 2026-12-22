# v6.8.8.10 plan (locked 2026-12-20)

Marks: [T] Ty's words or ruling. [P] checked in code, receipts or exports. [G] Gemini's architectural review checked against code.

Starts from `main` after v6.8.8.9 (PR #128) is merged. Saved unchanged as `docs/build-contract/v6.8.8.10/PLAN.md`.

## The build in one line

[T 12-19, 12-20] Close v6.8.8.9's remaining local friction so TIA feels like an intelligent everyday assistant rather than an Alexa device, connect her to desktop context, live/paid vision, and LocAI Browser computer use, and finish the pre-v6.9 stage and Gallery prep.

## What the build must prove

1. **Everyday local assistant feel (0 PCC calls, $0):** Qwen and Gemma both complete a spoken session without `commandRead` hijacking plain questions or Notes typing as Reminders, without silent empty replies, with `"Who am I?"` recalling Ty's real core memories under `deep-first`, with varied non-robotic pre-response acks, with thinking visible in the transcript (never spoken), and with Gemma completing a Word header edit cleanly.
2. **Earned autonomy & desktop context:** Desktop Hands keeps all hard safety walls (`SENSITIVE_FIELD`, `neverTouch`, Luhn cards, `pay`) while exposing a visible verified-press streak beside immediately toggleable `"Ask first"` / `"On her own"` controls for `send` and `delete`. The read-only Desktop Bridge resolves Finder selection, active browser tab URL, and on-demand clipboard (`"this"`).
3. **Live/Realtime parity & eyes everywhere:** Both Gemini Live cards (Free and Paid) offer a model selector (`gemini-3.8-live` and `gemini-live-1`) with legacy per-session egress walls moved to standing Controls; Gemini Live 1 and Grok Voice 3.0 run off-by-default tools with accurate top-bar spend chips; Gemini Live 1 answers `"What am I holding?"` via on-demand camera snapshots; and Paid Cloud sees confirmed captures behind an opt-in `"What the paid brain may see"` switch.
4. **Web errands & LocAI Browser computer use:** ParkRDU Checkpoint 2 and `keepSignedIn` are proven live; Provider Computer Use runs strictly inside LocAI Browser (off by default, over `step-runner.mjs` + `commit-rules.mjs`, callable by Paid Cloud and Realtime brains, with `TaiTermsCard` exact-terms verification intact).
5. **Pre-v6.9 front-door prep:** Stage readout drawer, Gallery Timeline + Randomize (preserving Welcome's metadata-shootout cards), and a mocked-up document-edit visual state + visual-state previewer are live and accepted.

## What the homework found (12-19 / 12-20) [P][G]

- **`commandRead.ts` hijacks plain turns and burns ~5 s on docs:** `commandOutcome()` fires `add_event`/`add_reminder` whenever a draft reads even 1 of 3 fields with no time/day (`g1` bread-baking failed on both replays; `"Write/Type milk and eggs in notes."` turned into Reminders on Gemma). Attached-document turns also waited 4.9–5.2 s in `commandRead` only to return `in_app`.
- **`aboutHimRecall()` is dead code under `deep-first`:** `withMemory.ts` only fires `aboutHimRecall()` when Apple's old `split`-mode `about_ty` flag is set. Under `deep-first`, `"Who am I and what do you remember about me?"` returned `recalled: 0` (`no content words`) on both Qwen and Gemma.
- **Self-inflicted local cache race & silent tool turns:** Launcher `pinAtReady()` and browser `prepare()`'s `prime()` race (`409 prime-busy`), `validate_prime()` refuses histories ending on a tool result, `qwenResponder.ts` `samplingFields()` omits explicit `topK: null` on live turns, and `deepTools.ts` drops to a silent `empty-reply` when a bad `on_this_mac` call falls through with `keepTools: true` (Gemma `"Pause."`).
- **Gemma document edit `BAD_CHANGE` & image math:** Gemma called `document` (`op: "edit"`) twice and `locai-doc-worker.py` `clean_changes()` rejected the payload while `deepTools.ts` swallowed the exact error string. `DOCUMENT_TOOL`'s `changes` item schema has zero `required` fields. `locai-qwen-worker.py` `image_tokens()` still uses Qwen3-VL's 32×32 formula for Gemma.
- **Check-up Export & PreviewPane lattice bugs:** `ReplayResults` (with Export CSV) only mounts inside `ReplayTrialCard` on Workbench, not on Skills, and the transient completion banner does not clearly name the brain. `PreviewPane.tsx` resizes `.app-shell` via CSS `--preview-w` / `data-preview` without dispatching `SURFACE_LAYOUT_EVENT` (`src/surface/useSurfaceVoid.ts`), leaving the void lattice stuck behind the composer when closed.
- **Grok Realtime truncated transcripts & Gemini Live billing:** `xaiRealtimeAdapter.ts` locks the first interim `input_audio_transcription.completed` event as `user.final`, chopping user turns (and Sleep Teacher examples) to 3–5 words. `gemini-live-wire.mjs` is pinned to `gemini-3.8-live`, and `geminiLiveProtocol.ts` `geminiLiveUsageEstimate()` returns `null` whenever Google reports cached, image/video, tool, or thinking tokens.
- **Already built (removed from old draft):** `terms-reader.mjs` >6,000-char chunking (`pageParts`, E6), Pocket length guard/quotes, capture startup lag, Music-closed playback, web/Notes typing, weather routing, night's command-read score, Seat Hold (`Z3`), and `keepSignedIn` plumbing (live proof only remains).

## Explicitly out of scope (cut or moved) [T 12-20]

- **Moved to v6.9 ("First Light"):** Cockpit-free Welcome layout (paired with the First Light startup animation).
- **Own builds before v6.9 (unchanged order):** Hub UI and debts, then Inbox.
- **Parked post-v6.9:** Local LoRA weight training (let upgraded Sleep Teacher run first), `mlx-vlm` upgrade / Gemma QAT weights (hold off for now), in-place PDF canvas editing (keep `.9`'s Word-copy → PDF route), Gemma local audio (`hear-me`), audio ducking on USB mics, desktop `(x, y)` pixel-clicking outside `LocAI Browser`, and Gemini Live Duplex 1 (requires WebRTC Live Interactions transport).

## How this build runs (standing rules)

1. Push at the end of every gate; nobody waits on CI. Paperwork and merge commits carry `[skip ci]`.
2. One stop for Ty per session, at its end, 20 minutes or less, with minutes, PCC calls, dollars, exact clicks, and tested probe commands (`scripts/probe/probe-list.json`).
3. Every measured change is re-read against committed fixtures before Ty runs anything.
4. Everything new is off by default until Ty's Mac proves it, except bug fixes in Gate 0.
5. Any Swift change is announced at the top of `RESUME.md` (macOS permission re-prompt notice).
6. Voice echo, barge-in, and turn-ending tunables do not move without a named cause from Ty's records.
7. Every screen Ty looks at gets a locked mock-up first (Rule 11).
8. Fresh Opus builder per session with Sonnet sub-agents for tests, paperwork, and reading CI; stop cleanly at 65% context with "Continue here".
9. The whole manifest runs before asking Ty for the milestone grid.

## Sessions

### Session 1: `.9` debt closeout, assistant feel & earned autonomy (0 private-cloud calls, $0)

- **Gate 0 (`.9` smoke fixes):**
  - `commandRead.ts`: tighten `add_event`/`add_reminder` so partial drafts with no day/time/real intent do not hijack plain questions (`g1`) or Notes typing; bypass `commandRead` completely when a document is attached/in-play.
  - `withMemory.ts`: wire `aboutHimRecall()` under `deep-first` so open `"Who am I?"` questions recall core/known memories without needing the skipped `split`-mode `about_ty` flag.
  - Local cache & turns: deduplicate launcher `pinAtReady()` vs. browser `prime()` (`prime-busy`); allow `validate_prime()` to prime histories ending on a tool result; send explicit `topK: null` from `qwenResponder.ts` `samplingFields()`; guard `deepTools.ts` so a failed `on_this_mac` fallback never ends as a silent `empty-reply`.
  - Gemma documents & image math: surface exact `locai-doc-worker.py` `BAD_CHANGE` reasons in route/logs; tighten `DOCUMENT_TOOL` `changes` item schema (`required` + clear keys) and normalize harmless aliases (`new_text` → `text`); decouple `image_tokens()` from Qwen-only assumptions.
  - UI & Realtime papercuts: add per-brain **Export CSV** buttons + brain-labeled run cards directly on **Check-up › Skills** (and tag the brain on completion banners); dispatch `SURFACE_LAYOUT_EVENT` on `PreviewPane` open/close/resize so the void lattice re-centers around the composer and prevent lookup cards from overlapping the transcript; fix `xaiRealtimeAdapter.ts` holding/merging interim user transcription events until `response.created` / `speech_stopped`.
- **Gate A (killing the "Alexa" feel):**
  - Immediate pre-response acks (`floor/acknowledgment.ts`, `ackVoice.ts`): expand the pool of natural, concise ack phrases, add non-repeating rotation/cooldown, and avoid stacking an ack + duplicate `look_up` spoken lead-in.
  - One-word media controls (`Pause`, `Skip`, `Stop`, `Resume`): pass media-only `lastDid` context into `commandRead` only when the last done command was media playback, verified against both command fixtures with 0 added false starts.
  - Thinking in transcript (never spoken): emit bounded `{ type: "thought", text }` frames from `locai-qwen-worker.py` (for `<|channel>thought` and `<think>`) and from Paid Cloud brains when exposed; render in `TaiConversation.tsx` by retrofitting the existing thinking-bubble UI from Interact/Projects/Roundtable, strictly excluded from Pocket TTS, `heardText`, rolling summaries, and history.
  - Favorited replies as cached style exemplars: inject up to 2–3 starred replies into the cached slow system layer with token-budget measurement and zero APC cache churn.
- **Gate B (earned autonomy — Swift `HandsRules.swift` touched, announced in `RESUME.md`):**
  - Keep `SENSITIVE_FIELD`, `neverTouch`, Luhn cards, and `pay` (`not-offered`) permanently locked.
  - Add per-category consent policies (`'card'` default, `'free'` toggleable) for `send` and `delete` in `hands-acts.mjs` and `HandsRules.swift` (Rule 22 parity).
  - Show a visible earned-streak counter from the Activity Ledger (verified clean presses, 0 undone) right beside immediately toggleable `"Ask first"` / `"On her own"` controls in `HandsAbilities.tsx`, wired into the `hands` master in `controls.ts`.

### Session 2: Desktop bridge & memory upkeep (0–2 private-cloud calls, $0)

- **Gate A (Desktop Bridge — Swift `LocAI Senses`, announced in `RESUME.md`):** Opt-in, read-only, off by default in Abilities › Controls: Finder selection (paths/names only), active Chrome/Safari tab URL + title (skips `neverTouch` and private/incognito windows), on-demand clipboard (`NSPasteboard`, never polled, filtered by `handsTypingRefusal` against cards/OTPs/secrets), and one `desktop_context` tool on the seat's list so `"this"` resolves cleanly across all brains.
- **Gate B (Memory & probe upkeep):** Fix wrong check-up judges (`w03`, `t02`), compile/verify the Swift `LocAIEvals` check-up result fix on Ty's Mac, prune lingering test-era memories cleanly, and update `scripts/tai-native/build.mjs` so skipped app builds retain their last compile-check flags.

### Session 3: Realtime tools, Gemini Live 1 selector, live vision & Paid Cloud vision (0 PCC calls, cents live/paid)

- **Gate A (Gemini Live model selector & legacy egress cleanup):** Add a **Model selector** (`gemini-3.8-live` | `gemini-live-1`) to **both** the **Gemini Live · Free** and **Gemini Live · Paid** siderail cards (matching `Apple + Paid Cloud`'s selector style); enable `thinking_level` (`minimal`/`low`/`medium`/`high`) on `gemini-live-1`; fix `geminiLiveUsageEstimate()` in `geminiLiveProtocol.ts` to price cached, image/video, tool, and thinking tokens accurately; move legacy per-session egress approval walls from the Gemini Live & Grok Realtime siderails into standing switches under **Abilities › Controls**.
- **Gate B (Realtime tools):** Off-by-default tool calling (`look_up`, `read_calendar`, `remember`, `desktop_context`, `on_this_mac`, and Session 4's `web_errand`) for `gemini-live-1` (using `NON_BLOCKING` async tool calls) and `grok-voice-3.0`, with per-session spend metered on the top-bar chip and ledger.
- **Gate C (Live Vision & Paid Cloud Image Opt-In):** Wire on-demand JPEG camera snapshots via `lookDirect` into `gemini-live-1` (`"What am I holding?"`); wire Paid Cloud image opt-in (`paidMaySee('look')` in `paidSight.ts` / `paidBrain.ts` / `deepSeat.ts` / `qwenResponder.ts`) so Claude and Gemini can analyze confirmed captures through the existing SHA-256 capture slot.

### Session 4: Web errands closeout & LocAI Browser computer use (0–4 PCC calls, optional paid smoke)

- **Gate A (v6.8.8.6 web-errand carries):** Fix the browser `"commit"` label, fix terms-card source placement, generalize `errand.ts` beyond trip-parking, and prove ParkRDU Checkpoint 2 + `keepSignedIn` live on Ty's Mac.
- **Gate B (Provider Computer Use inside LocAI Browser — off by default):** Wire Anthropic (`browser_toolset_20260801`, structured accessibility refs + batch actions) and Gemini Computer Use strictly inside `LocAI Browser` over `step-runner.mjs` + `commit-rules.mjs` (never desktop pixel-clicking). Callable by Paid Cloud and by Realtime brains via async `web_errand`. Logins/CAPTCHAs pause for Ty's handoff; every commit/pay action stops unconditionally on `TaiTermsCard`.

### Session 5: Pre-v6.9 stage/Gallery prep, visual states & Gate Z close (0 PCC calls, $0)

- **Mock-ups locked by Ty first (Rule 11):**
  - **Stage Readout Drawer:** Move the floating telemetry HUD (`QUALITY / FRAME RATE / ENERGY / FOCUS / BLOOM`) into a collapsible readout drawer.
  - **Gallery Timeline & Randomize:** Add `Timeline` and `Randomize` views to Gallery preserving Welcome's random media cards and metadata shootouts.
  - **Document-edit visual state & Visual-State Previewer:** Add a dedicated visual state for active document edits and restore/surface a visual-state preview screen (checking `TaiAppearancePanel.tsx` / Visualization & advanced graphics).
- **Gate Z close:** Version `6.8.8.10` in all five places, release notes, `CLOSEOUT.md`, `RESUME.md`, full manifest run, and milestone grid handoff.