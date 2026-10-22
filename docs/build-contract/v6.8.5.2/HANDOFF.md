# Gate F — version-bumped candidate and independent qualification

Owner authorization: `docs/build-contract/v6.8.5.2/OWNER_COMPOSER_VOID_VISUAL_RECOVERY_2026_10_22.md`, as supplemented by the historical-test retirement and existing-runner selection authorization. The owner accepted Gate E with documented visual exceptions and authorized Gate F preparation followed by impact-scoped uncached qualification across all 17 permanent suites. This section records the resulting 6.8.5.2 candidate; the sections below are preserved Gate A–E history.

- Source branch: `fix/v6.8.5.2-gate-f-qualification`, based on delivery `ec13ce12d7c06d41850c7f082cf1aae0d87a2a9f`; frozen product/test source `80d6da717fc70f8084eb1d24a10b16806e078bc2`.
- Previous qualified development baseline: `369e2685ccb26a1496aad0306d8410f8ff8d94cd`; `main` remains unchanged.
- Candidate version: 6.8.5.2. The lockfile changes only its two LocAI root version fields; dependency versions and resolution are unchanged.
- Required claim authority: the 17 IDs in `docs/build-contract/V6_8_5_2_QUALIFICATION_CLAIM_DELTA.md`. Existing per-suite declarations and executable claim assertions are reconciled by `tests/bench-integrity/plan-intent.ts`.
- Release manifest: all 17 permanent suites block. New regression paths cover the TAI voice/local vision, settings, retention, interruption, model-card, and Full/Mini composer contracts. The owner-authorized [Gate F file inventory](../../qualification/v6.8.5.2/gate-f/TEST_SELECTION_INVENTORY.json) covers all 310 current executable tests: 308 current-impact selections and two historical handoff checks classified `HISTORICAL CLOSED / NOT EXECUTED FOR 6.8.5.2`. Their exact source bytes and per-file PASS receipts at qualified v6.8.5.1 SHA `369e2685ccb26a1496aad0306d8410f8ff8d94cd` are recorded as historical evidence only; they are not fresh passes for v6.8.5.2 or a qualification of v6.8.4.2.
- Owner acceptance: current Full/Mini composer accepted with remaining visual exceptions. The recessed appearance, localized hex deformation/edge lighting, final proportions, and software-fallback Retry pointer collision remain open.
- Owner-native limits: the v6.8.5 ambient lifecycle, Logic Pro coexistence and Always on checks remain owner-accepted deferred verification, not passed and not failed. No new owner-Mac, GPU or provider-live result is inferred.
- Preflight, frozen source SHA/tree, full-grid per-suite results, checksummed raw archive, and GitHub #69 status are recorded in the Gate F closeout appended below.

Qualification method: reuse the preserved v6.8.5.1 campaign's bounded shell orchestration, with disjoint permanent-suite ownership, three concurrent suite runners, a unique report directory and stdout/stderr/exit/timing metadata per suite. Every suite is invoked using `node scripts/run-suites.mjs --release 6.8.5.2 --suite <suite> --full --no-cache --report --report-dir <isolated path>`. For `bench-integrity`, pass the explicitly inventoried list of every direct executable file except the two archived handoff checks as positional filename filters. All other suites receive every file in their directory. No runner change or serialized `npm test` run is used. The broad triggers `package.json`, `package-lock.json`, and `src/utils/bench/suites.ts` make the remaining files current-impact-required under `scripts/test-impact.mjs`.

---

# v6.8.5.2 — COMPOSER VISUAL RECOVERY / OWNER REVIEW HOLD

**ENGINEERING CANDIDATE / OWNER VISUAL ACCEPTANCE PENDING / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.** October 22, 2026.

Branch `fix/v6.8.5.2-e1-owner-corrections`; final product/test source `80d6da717fc70f8084eb1d24a10b16806e078bc2`, tree `24b71f3d1958d86877e736073cfafaeaa6c67977`. Replaces the earlier unaccepted presentation with one inline footer (no empty disclosure/status row), 840px Full target, 22px cell-relative pinch, illuminated black aperture, composer-only handoff through the existing Horizon mask, and real Mini scene hover/click/drag/keyboard input. Existing scene, routing, draft, native Senses, session and financial authority remain. Six affected files passed uncached at aperture checkpoint `ac94759`; the two input files passed again at final source. Final forced typecheck/build (including current-version verification) pass. Full/Mini Lit light/dark at 3440×1440, responsive/reduced motion and real live-scene receipts are preserved.

[Source RCA, screenshots, receipts, limits, Mac startup and complete Luna Gate F inventory](evidence/composer-visual-recovery/README.md). Fingerprint `1b318414bbb2dcc69863865d8b71947ac3e07c70ef18a4ea10bee7107c239dfe` (1,248 non-documentation entries). Previous “Gate E complete” sections below are retained history; the owner had not accepted their appearance. Original qualification and external evidence remain unchanged. Exact reference PNG bytes are unavailable; no original-image hash/parity claim. Software fallback Retry pointer interception remains documented; no unrelated correction is included.

**STOP for owner visual acceptance.** Luna's Gate F starts only after acceptance: mechanical version/lockfile/constants bump, accurate release records, claim/manifest reconciliation, new source freeze and separately authorized bounded independent qualification. Source/package remain consistently **6.8.5.1** at this Gate E hold. Main remains `369e2685ccb26a1496aad0306d8410f8ff8d94cd`. No full grid, paid provider calls, native-Mac data access, baseline promotion or tag.

---

# v6.8.5.2 — GATE E COMPLETE / OWNER VISUAL ACCEPTANCE PENDING

ENGINEERING CANDIDATE / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.

Branch `fix/v6.8.5.2-e1-owner-corrections`; frozen product/test source `95ba22fd9e90abeb8f153c816d1394e52393c76b`, tree `f5b9f724f54e5c28763ad4bec98c22fe5586779e`. E1/E2/E3 are complete under the owner's latest authorization: equal one-row controls in Full/Mini, no phantom slot, 740px roomy-desktop composer bounded by the central stage, fixed inline feedback, visible neutral Lit aperture and intact shared draft/routing/session authority. Four directly affected files PASS uncached; version, forced typecheck and build PASS. Browser evidence includes owner-size 3440×1440 measurements, responsive windows, Full/Mini Lit light/dark ON/OFF and close-ups, reduced motion, menu/Escape/focus, a live Horizon stability check and truthful unsent destination navigation.

[Gate E report, screenshots, receipts, source provenance and remaining limitations](evidence/gate-e-complete/README.md). Non-documentation fingerprint `cf8c8e15d7ac2340eac3b5874f1c97c19451dea9735f528a713ef3f4b16d5c0a` (1,248 entries). Prior failed/partial evidence is preserved; no exact-pixel or Mac graphics/performance PASS is manufactured. The owner reports native rebuild/readiness GREEN; visual acceptance remains pending.

**STOP for owner review.** The [final Gate E authorization](OWNER_FINAL_GATE_E_AUTHORIZATION_2026_10_20.md) supersedes the older E1-only hold below. **Luna owns Gate F after owner acceptance:** final 6.8.5.2 version/lockfile/source constant, release notes, claim/manifest registration, new source freeze and independently authorized qualification. Application/package remain consistently 6.8.5.1 at this engineering hold. No full grid, paid call, native-Mac data access, main merge or tag. Main remains `369e2685ccb26a1496aad0306d8410f8ff8d94cd`; all Gates A–D, history and original qualification evidence remain.

---

# v6.8.5.2 E1 round 2 — OWNER VISUAL HOLD

ENGINEERING CHECKPOINT / E1 NOT OWNER ACCEPTED / NOT QUALIFIED / NOT RELEASED.

Corrective branch `fix/v6.8.5.2-e1-owner-corrections`; product/test source `e8a28e8d176d1c3959788537c71b4aabb7525e02` (tree `d590257071b7216f2be2c23b1231d450a62f71ff`). Restored qualified experiment-pane width/typography, balanced lower composer, fixed control slots with anchored readiness/destination details, human-readable Voice states, single action ownership and a local 44px/22px void envelope. Three directly affected files PASS uncached; version, forced typecheck and production build PASS. Full/Mini light/dark Lit ON/OFF, voice states, model/readiness stability and reduced-motion captures are saved. Prior raw-pixel limitation and software-WebGL fallback captures remain disclosed. No financial/native/renderer lifecycle/dependency authority change.

[Round-two source/RCA, screenshots, receipts and limitations](evidence/owner-review-round2/README.md). Fingerprint `adf35f79a31681298df47ec903bfcaf3d6cf28cacc28552f38c9280b6ac2b711` (1,248 non-documentation entries). Main remains `369e2685ccb26a1496aad0306d8410f8ff8d94cd`; previous checkpoints and evidence are preserved. **STOP for E1 owner visual review. No E2/E3/F, version bump or Luna qualification yet.** Package/source remain consistently 6.8.5.1 pending Gate F; no full grid, paid call, merge or tag.

---

# v6.8.5.2 corrective continuation — E1 OWNER VISUAL REVIEW HOLD

**ENGINEERING CHECKPOINT / OWNER VISUAL ACCEPTANCE PENDING / NOT INDEPENDENTLY QUALIFIED / NOT RELEASED.**

Cloud-Sol resumed exact Opus checkpoint `41d5ad8379d17c76444c8b0107b07d4116a1f603` on isolated branch `fix/v6.8.5.2-e1-owner-corrections`. Pushed corrective source: `9eb449397b53b9f6c4f36bfcd6053d303bb8bbad` (tree `09e8dd63a2c72f67a68cf88348918182001cff30`). [Owner continuation](OWNER_CORRECTIVE_CONTINUATION_2026_10_20.md) §9 explicitly stops for visual acceptance before remaining E2/E3/F. [Corrective RCA, screenshots, measurements, receipts and limitations](evidence/owner-corrective-e1/README.md).

Lit now uses cached displaced honeycomb paths in the existing Canvas2D renderer; Living shader and Calm/GPU/reduced-motion protections remain. Composer Voice/Check Readiness reuse the host's state and authority. Wider/lower composer is decoupled from stage sizing, with bounded editor scrolling; Qwen facts are stacked. Four directly affected files passed uncached, with version/forced typecheck/build PASS. Non-documentation fingerprint `b680ac44b8c922474fe9340ef6d10f76f2d18c33c97571f10d2eb635bf0e3adf` (1,248 entries).

Requested light/dark full/Mini, control/rail, long-draft, reduced-motion and 1280/900 px views are recorded. 640 px fits after the existing Unpin action; both global rails pinned leave only a 28 px stage. An additional strict raw-pixel diagnostic remains unresolved and is explicitly not counted as PASS; its A/A control and an unretained compositing experiment are preserved. Do not confuse these limitations or fixture browser screenshots with owner acceptance or independent qualification.

**Resume:** obtain owner visual acceptance/redirection, then finish remaining E2/E3/F in this branch using the existing implementation. Source/package are still consistently 6.8.5.1 until the authorized Gate F version bump/registration/release-note closeout to 6.8.5.2. Main remains the qualified v6.8.5.1 `369e2685ccb26a1496aad0306d8410f8ff8d94cd`. No full grid, paid call, stable merge, history rewrite or tag. The Opus record below and all original evidence remain historical and unchanged.

---

# Preserved v6.8.5.2 engineering handoff (Cloud-Opus)

Status: **ENGINEERING IN PROGRESS / NOT QUALIFIED / NOT RELEASED.** Branch `claude/inspiring-shannon-zuwzac` (the
session's designated branch; the suggested `feat/v6.8.5.2-…` name was not used because this session may push only
here), created from the exact qualified baseline `369e2685ccb26a1496aad0306d8410f8ff8d94cd` (v6.8.5.1). `main` is untouched.

## Gate A — compatibility and controls matrix

`GATE_A_MATRIX.md`. No new architecture; Grok is pinned in the WebSocket URL (no missing-pin blocker).

## Gate B — conversational vision and local evidence

What changed (one look state, one session, one transcript store):

- **B1** `senses/look.ts` `lookRequest` now returns `ask` for "TAI, visual analysis" / "vision analysis" (no source),
  and recognizes "screen analysis", "camera analysis", "analyze my screen", "what's in my hand" beside the v6.8.5.1
  natural forms. `ask` makes TAI say **"Screen or camera?"** (host sentence, `answeredBy: none`) and enters a
  `clarifying` phase that selects and captures nothing and expires after a minute. The next owner turn answers it
  ("screen", "the camera", "never mind"); anything else is an ordinary turn. The Qwen responder owns this; the hybrid
  routes both turns to Qwen; Apple Intelligence alone answers truthfully that it cannot see. After selection the
  v6.8.5.1 sequence is unchanged (source → native consent → one capture → exact preview → owner confirm + hash → local
  Qwen → answer → cleanup).
- **B2** The permanent "Vision Evidence / Look Results" stage entry is gone. The pane opens only for a look in
  progress. Each look turn in the conversation (and in a retained transcript) carries **View vision evidence**, a
  read-only panel: source, capture and confirmation times, the owner's question and TAI's answer, model/runtime/config,
  SHA-256 approval, local generation and memory receipts, and the exact original image only if retained; otherwise
  "Original image not retained…" or the retention reason. The image receipt now records `sha256`, `capturedAt`,
  `confirmedAt` and `retainRequested` (no bytes).
- **B3** `lookMedia.ts`: one bounded media layer in the existing IndexedDB KV store. Opt-in per frame at confirmation
  ("Save image with conversation", off by default, with usage shown). Exact approved bytes as a `Blob` keyed by
  conversation + SHA-256; one transaction with the transcript index. Ceilings: 32 MiB per image, 128 MiB total, 20
  images, 4 per conversation; age follows the history days preference (0 = no age expiry); images leave with their
  conversation (deleted, pruned, or evicted by the session limit); oldest images only are evicted, with tombstones;
  history off and deleted conversations refuse; quota/storage failures report "not retained" and never touch the
  conversation. Explicit delete (one, all). Nothing exported, synced or copied to Gallery. The 6 MiB Qwen transport and
  the 32 MiB acceptance limits are unchanged.
- **B4** Camera iris: openings 0.82–0.92 instead of 0.40–0.85, smaller damped focus corrections (±0.035, and ±0.012
  slow refocus while examining), the iris closes briefly only at the real shutter (`SHUTTER_CLOSE`), gentler blade lip.
  Screen frame/sweep untouched.

Focused proofs (all PASS here): `tests/live-session/tai-look-intents.ts` (4), `tests/storage-integrity/tai-look-media.ts`
(4), `tests/mounted-ui/tai-vision-turn-evidence.tsx` (1), `tests/mounted-ui/tai-vision-evidence.tsx` (2; updated for the
removed stage entry and the wider iris). Affected suites re-run: live-session, storage-integrity, bench-integrity and
TAI mounted UI PASS (a shallow clone first failed three history-reading files; after `git fetch --unshallow` they PASS).

### Owner-Mac smoke for Gate B (about 10 minutes)

1. Start **Qwen + Apple Intelligence**. Say "TAI, visual analysis". TAI says "Screen or camera?" and nothing opens or
   captures. Say "camera". The Look pane opens on the camera. Take one still.
2. Turn on **Save image with conversation**, confirm. After the answer the pane says "Saved with this conversation".
   Close the pane. On TAI's answer in the conversation, click **View vision evidence**: the frame, question, answer,
   hash and receipts appear.
3. Say "TAI, what's wrong with my screen?" — the pane opens on window/display directly. Confirm **without** saving.
   Its evidence says "Original image not retained. You did not choose to save it."
4. Open Conversations → View the earlier conversation → View vision evidence: the saved frame loads. Delete it; the
   receipts stay. Retention & local storage shows the image usage and "Delete all saved images".
5. Watch the camera iris: it stays wide, makes small focus corrections, and closes only briefly at the shutter. The
   screen scan animation is unchanged.

## Gate C — TAI model cards and intelligence configuration

- **C1** The session dropdown is replaced by curated model cards in the settings rail (`TaiConversation` renders host-
  supplied card data; `components/tai` still imports no host modules): Apple Intelligence, Qwen3.5-4B (speech: Apple voice
  or text only), Qwen + Apple (a route), Grok Realtime, Gemini Live Free, Gemini Live Paid, plus Notes only and Rehearsal.
  Each card shows residency, egress, voice and model identity. During a live session the active card stays visible and
  marked **Active**; another choice is marked **Next session** ("stop this session to switch; nothing switches on its
  own"). No reconnect, upgrade or financial change happens on selection. Provider accents are scoped to the rail's cards
  and settings (`70-v6852-tai-models.css`), never TAI, the horizon, the backdrop, the orb or a composer.
- **C2** `modelConfig.ts` — one versioned record `locai.tai.modelConfig/1`, validated on read and write (refused, never
  clamped; a damaged section falls back to defaults and says so), Restore Defaults per section, a settings identity
  (`tcfg-…`, FNV-1a of the canonical values; an identity, not a security hash) recorded with each turn/session:
  - Apple: temperature 0–1, maximum response tokens 64–1,024 (per turn; nothing sent while "Apple default"), guardrails
    Default / Permissive content transformations chosen when a session starts. LocAI Senses now reports its guardrail
    modes, opens a conversation with the requested mode, echoes it, and refuses out-of-range options. Permissive asked of
    a build that does not echo it **fails closed** (no quiet Default). Compaction keeps the mode; typed decisions always
    use Default. `AppleModelModule.swift` passes `swiftc -parse` here (type-checking needs the owner's SDK: VERIFY on Mac).
  - Qwen: temperature 0–1.2, top-P 0.5–1.0, maximum output 64–768 (defaults 0.6 / 0.95 / 512, unchanged). The worker
    validates them itself and echoes the sampling it runs in `started`; the receipt records the echo plus the settings id.
    Thinking stays off; context, prefill, KV and image limits are not sliders. The Qwen + Apple-voice control's pinned
    pipeline test now allows exactly the sampling getter (recorded decision; defaults leave it byte-identical in effect).
  - Gemini Live (Free and Paid separately): start/end-of-speech sensitivity, silence duration, prefix padding — part of
    the setup the launcher broker locks into the single-use token; validated on both sides; an approval is bound to the
    settings it was given for. No thinking control; tools and image/video stay off.
  - Grok: no adjustable generation control is invented. Voice (existing); server VAD fixed; reasoning high/none and VAD
    tuning **not wired** (needs a separately approved paid check); tools stated as not wired.
- **C3** Generation settings are separate from TAI's one persona and from LocAI authority. `refusalKinds.ts` tells apart
  an Apple guardrail refusal, a model-written decline (labelled heuristic), a LocAI "not available here" and a LocAI
  authority refusal. Fixture differential (stand-in, not Apple's model): harmless profanity is a guardrail refusal under
  Default and answered under Permissive; Qwen answers it as an ordinary turn (no moderation layer exists). The real
  differential runs on the Mac with `npm run tai:guardrail-diff` (local, $0; Qwen only if already running).
- **C4** Each card lists its tools truthfully: app-directed and approved, supported upstream but not wired here, or
  unsupported. No decorative switches.

Focused proofs (PASS here): `tests/storage-integrity/tai-model-config.ts` (3), `tests/live-session/tai-model-config-wire.ts`
(5), `tests/mounted-ui/tai-model-cards.tsx` (4); nine existing mounted tests updated from the dropdown to the cards.
Regression: live-session, provider-wire (52), storage-integrity (15), bench-integrity and TAI mounted UI PASS
(`package-hygiene` and one roundtable mounted test failed only while suites ran in parallel and PASS alone).

### Owner-Mac smoke for Gate C (about 10 minutes)

1. `npm run tai:native-check -- --rebuild` (LocAI Senses must rebuild for the guardrail modes), then Check readiness on
   the Apple card: "Permissive content transformations" becomes selectable.
2. `npm run tai:guardrail-diff` and look at `.locai/native/guardrail-diff.json` (Default vs Permissive vs Qwen on the same
   harmless profanity prompts). Then talk to TAI in Apple Intelligence with each mode (a new session each time).
3. Qwen card: lower temperature, start Qwen, ask something twice; Local response metrics and the receipt show the
   sampling. Restore defaults.
4. Start a session, pick another card: it shows "Next session"; the active card stays; nothing reconnects.

## Gate D — local conversational interruption

Bounded sentence-boundary **yield**, local LocAI Voice only (Grok and Gemini Live keep their providers' turn-taking).
Not speaker identification and not lossless resumption: only the recognized words decide whether TAI is addressed, and
"resume" means the exact held sentence is spoken next.

- `Voice/BargeIn.swift` `VoiceTurnEngine.InterruptionPolicy`: `immediate` (v6.8.5; LocAI Voice's own default, so an
  older browser sees no change) or `conversational` (the owner default, sent by the browser at each capture start).
  Under conversational, qualified non-echo speech over TAI that is **not addressed** emits `interruptionCandidate` and
  `yield`: the current sentence finishes, the next one is **held** (`Speaker.held`). When that speech closes as a turn
  still unaddressed, TAI resumes at the held sentence (`yieldEnded resumed`) and the speech never becomes an owner turn.
  Addressed speech — "TAI" (recognizer spellings) in the first three words, a correction first word (wait, no, stop,
  actually, hold, hang, pause, listen, sorry…) or pair (hold on, never mind, excuse me…) — or Stop interrupts at once,
  also mid-yield (the owner's turn is served). A yield longer than **8 s** ends the reply (`bargeIn cause yield-expired`).
  Stop control, capture stop and session stop drop a held sentence; nothing resumes afterwards. Echo and music filtering
  are unchanged and run before any yield.
- The browser (`appleSpeechAdapter`) sends `interruptionPolicy`, records what LocAI Voice confirmed on the session
  (`interruptionPolicy`: conversational / immediate / unavailable — the legacy helper or an older Voice build), and turns
  yield events into per-reply receipts `interruptions[]`: candidate, soft-pause, resumed (held ms), new-turn, hard-stop
  (cause), reply-ended, stopped — all `attribution: unknown`, no words or audio. They are in the retained transcript and
  the transcript note ("paused 1.2 s for other speech, then resumed"). TAI Tuning → Voice calibration has **Talking over
  TAI: Conversational / Immediate cutoff** (applies to a running local session at once).
- The address words live in one place per side (`interruption-words.mjs` for the twin; the Swift sets) and the test
  compares them. The launcher accepts the verb (`VERBS.interruptionPolicy`); the legacy helper answers it without forwarding.

Proofs (PASS here; the Swift parts with a downloaded Linux Swift 6.2.1 toolchain): `tests/live-session/tai-voice-yield.ts`
(7): the real `VoiceTurnEngine` in the scripted simulator — D1 aside resumes (no reply lost, one sentence held), D2
Immediate keeps v6.8.5, D3 addressed, D4 ambiguous→addressed, D5 Stop, D6 long conversation expires, D7 speaker echo — and
every v6.8.5 scenario unchanged under the Immediate default; and the browser path through the LocAI Voice twin (receipts,
Stop during a hold never resumes, bound, Immediate, legacy `unavailable`). Live-session 37/37 PASS. `VoiceModule.swift` and
`BargeIn.swift` pass `swiftc -parse`; `BargeIn.swift` compiles and runs in the simulator.

### Owner-Mac discrimination test (about 10 minutes; headphones, then speakers)

`npm run tai:native-check -- --rebuild` first (LocAI Voice must rebuild). TAI Tuning → Talking over TAI = Conversational.
Ask Qwen + Apple Intelligence for a long answer (e.g. "give me ten tips for recording vocals"), then:
1. Have someone else (or you, without naming TAI) say a short aside — "can I have a snack?" — mid-answer. Expected: TAI
   finishes its sentence, waits, then continues with the next tip. Transcript note: "paused … then resumed".
2. Say "TAI, wait — skip to the last tip." Expected: TAI stops at once and answers the new request.
3. Say "stop". Expected: immediate stop (unchanged latency).
4. Let two people talk nearby for 10+ seconds. Expected: TAI holds, then stops that answer at about 8 s ("stopped when
   it went on too long"); their talk is not a turn.
5. Play music near the microphone: no yield (existing gate). Repeat 1 on speakers: TAI's own voice is not a yield.
6. Switch to Immediate cutoff and repeat 1: the aside stops TAI (v6.8.5 behaviour).
Record which steps matched, plus `bargeInStats` counters `yield.*` from Diagnostics. Not expected to work: telling two
people apart, or an aside that starts with a correction word ("no, …") — that counts as addressed.

## Gate E1 — Void Composer visual proof (STOP: owner visual review)

**Status: checkpoint for owner visual review. E2/E3 styling cycles and Gate F have not started and will not start before
the owner approves (or redirects) this proof.**

The universal composer is an opening in LocAI's surface. One composer, one field, one program:

- `src/surface/voidField.ts` holds ONE active opening as viewport rounded-rectangle geometry (last claimant wins: the
  composer the owner is using now). Envelope: band **96 CSS px**, push **18 CSS px** (clamped to 140/28 for tuning),
  emergence 420 ms ease-out (no bounce), symmetric ease-back on close.
- `src/surface/useSurfaceVoid.ts` measures the element only on real layout change: ResizeObserver (open, close, dock, a
  draft that grows the box), its entrance animation ending, window resize/scroll, and an explicit
  `locai:surface-layout` event from a host that moves it without resizing it (the dock placing the Mini). Batched per
  frame; an unchanged box (≤0.5 px) is not a change. **No keystroke or pointer move reaches the field.**
- `field.glsl.ts` `warpAndPulse`: within the band beyond the edge, the hex **sample coordinate** is pushed outward along
  the edge normal, so cells near the rim are drawn from farther out and the honeycomb bends down into the opening. Falloff
  is a squared smoothstep: full push at the edge, zero value and zero slope at the band edge (no seam). The direction
  field turns around a softer corner (≥ half the band) than the drawn 22 px corner, so the lattice is not sheared through
  90° in 22 px. Bent cells get a small rim light (`voidRim`). Fragments outside the box grown by the band pay one compare;
  no composer → the block is skipped. Same program, same context, same pass; no per-pixel JS.
- `SurfaceField.tsx` reports what the field can do: `live` only for the living tier on the WebGL renderer; Canvas2D, GPU
  busy and reduced motion report `static`, and the composer shows a carved static opening with
  `data-void-deform="static"` — it never claims deformation it lacks. The 12 ms p95 watchdog, GPU-tier demotion and model
  priority are unchanged; the void only forces a draw while it changes.
- **Pre-existing bug fixed (surfaced by this gate):** the field's tier starts at `calm` and App's `initTier()` runs after
  SurfaceField's first effect, so the first effect drew Canvas2D on the canvas and the living tier's
  `getContext('webgl2')` then returned null on that same element — the app has been running the **Canvas2D** field even
  on WebGL machines. The canvas now gets a fresh element per renderer kind (`key`), the minimal change; tier semantics
  are untouched. Owner: the honeycomb on your Mac should now be the WebGL field (Diagnostics → Surface shows the tier).
- Styling (`src/styles/71-v6852-void.css`): **pure black `#000` in both themes** (verified `rgb(0, 0, 0)` light and dark),
  never white, glass or provider-coloured. Depth from an inner lip shadow, a hairline neutral rim and a soft outer recess;
  neutral controls (white primary on black).
- **Mini (E3 mechanics, unstyled beyond the void):** with TAI docked (Minimize), the orb is a button: click, Enter/Space
  or **Ctrl+Shift+Space** opens the SAME composer beside the orb as a smaller void (`data-tai-whisper`, a dialog); Escape,
  the orb or the shortcut closes it and focus returns to the orb. **Never opened by hover** (the orb has only a click
  handler). Opening sends, spends and starts nothing. Only one composer is ever mounted; while the Mini holds it, the
  stage keeps the composer's height ("The composer is open beside the docked TAI.") so nothing on the stage moves.

### Evidence (genuine browser, `evidence/browser/e1/`)

Produced by `evidence/harness/void-e1-capture.mjs` against the real product (Vite dev server) in headless Chromium,
WebGL2 through ANGLE/SwiftShader (a CPU rasteriser), scripted launcher, 1440×900, no provider, no network beyond loopback.

| File | What it shows |
|---|---|
| `full-dark.png`, `full-light.png` (+ `-zoom`) | Full composer under TAI, live WebGL field, both themes |
| `deform-push0-*.png` vs `deform-push18-*.png` | Same layout, same geometry: push 0 vs the shipped 18 px — the only difference is the bent lattice |
| `mini-dark.png`, `mini-light.png` (+ `-zoom`) | TAI docked, Mini summoned beside the orb; stage keeps its space |
| `reduced-motion-*.png` (+ `-zoom`) | Reduced motion: no field, static carved opening, `data-void-deform="static"` |
| `measurements.json` | Rects, claims, render mode, typing geometry, focus/Escape, shader cost A/B |

Styling note: the Mini's text field has no inner focus box; the void's brighter rim is its focus cue (buttons keep
a visible focus ring).

Measured (both themes): canvas context `webgl2`, render mode `live`; void claim `{540,731,576×129,r22}` (the layout box:
size from offsetWidth/Height, centre from the painted box, so the entrance animation's 0.986 scale never shrinks it);
background `rgb(0,0,0)`; typing a 42-character sentence leaves the stage (Event Horizon) and the void rect **identical**;
the stage rect is identical before and after summoning the Mini; the Mini claim matches its rect `{103,703–729,440×124,r18}`
within 2 px (it converged 0–2.7 s after opening at SwiftShader's ~4–9 fps — a handful of frames; the position depends on
where the dock sits); focus lands in the Mini; Escape closes it and returns focus to the orb; reduced motion → tier
`calm (reduced-motion)`, `static`, still black. Shader cost, ms per full-screen 1440×900 pass, median of 3 alternated:
dark 108.1 with the void vs 100.6 released (×1.075), light 223.7 vs 228.8 (×0.978) — within this rasteriser's run-to-run
noise; the tier stayed `living`. These are **SwiftShader CPU** timings (the ratio is the evidence, not the milliseconds)
and not a GPU or Mac claim; the watchdog p95 cannot be read here (a CPU rasteriser never reaches 45 frames in its 2 s
window), so step 5 below is the owner-Mac performance check.

Proofs: `tests/mounted-ui/tai-void-composer.tsx` (4): geometry contract (bounds, easing, last claimant, jitter, no
keystroke updates); shader/renderer wiring in the one program and context, falloff zero-slope, static fallback, canvas
key; black-in-both-themes CSS; and the mounted Test Lab: full void → minimise → summon (click, shortcut; no hover/focus
opening) → one composer, focus, stage space kept, nothing sent → a re-placement reaches the field → Escape → focus back.

### Owner visual review (about 5 minutes) — please approve or redirect before E2/E3

1. Open Test Lab → TAI Companion in dark, then light. The composer is a black opening; the honeycomb around it bends
   into it (move the pointer near it to wake the field). Compare with `deform-push0` vs `deform-push18`.
2. Type a long sentence: TAI and the Event Horizon must not move or resize.
3. Minimise TAI; click the orb (or Ctrl+Shift+Space): the Mini opens beside it, focused. Escape closes it.
4. macOS Reduce Motion on: the composer is a static carved opening, no deformation.
5. Diagnostics → Surface: tier `living`, p95 under 12 ms with the composer open.
Tuning knobs if the look needs to change: band/push (`VOID_ENVELOPE`), rim light (`voidRim * 0.42` / `* 0.35`), the CSS lip.
