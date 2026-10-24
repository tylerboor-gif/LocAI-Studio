# v6.8.5.3 Gate E reissue — owner-Mac corrective (October 24, 2026)

**CANDIDATE / OWNER CORRECTIVE ACCEPTANCE PENDING / NOT QUALIFIED / NOT RELEASED.** Version unchanged (Gate F orders the 6.8.5.3 bump). Branch `claude/sharp-hopper-0ryj1s`, started from `ca6548be58828c97bfe254d17f3ec5c85927d1b3`. Gates S/A/P/B/C/D1/D2/E and the earlier conversational-vision corrective (`GATE-E-CORRECTIVE.md`) are preserved. No full grid, qualification, version bump, merge or tag. **STOP before Gate F for the owner-Mac corrective smoke (below).**

Owner direction applied mid-pass: Package D's camera visual is **bold** (universally recognizable), not subtle, and never covers the core. No stop at D for visual acceptance.

## Packages

| Package | Commit | What |
|---|---|---|
| A — screen geometry | `6f1ed971bda0aa60781a6722273e943d758c68d4` | Buffer sized from the selected filter's `contentRect × pointPixelScale` |
| B — speech turn integrity / Qwen lifecycle | `c683b927681a2bffcf85fa873a42eb2c56230830` | One utterance → one turn → one capture → one request |
| C — composer primary action, route truth, Destinations | `f459211ba20f8e73c302e8ae09e4af66bb3a5cce` | mic / ↑ / ↗ in one slot; real route outcomes; anchored popup |
| D/E + Mini ring bound | `9ec9daf86cd2e7af880aa4848ac14f4abf73f6ad` | Camera optic in the ring; ambient hot-mic ring; Mini square removed |
| F — Diagnostics grouping | `b8331659a5ceba5800ff49ea606a40212b14039a` | Three compact cards |
| 2.2–2.5 truth + this record | the commit that adds this file | busy/incomplete/late-capture wording, recalled-memory ids |

### A — native screen-image geometry
**Root cause.** This is established from the source and the owner's numbers.
- `ScreenSource` asked ScreenCaptureKit for a fixed `2 ×` buffer.
- On the owner's 3440×1440 display at 1× scale, that buffer was 6880×2880.
- Without `scalesToFit`, the 3440×1440 pixels were drawn unscaled into the buffer's top-left corner, and the other three quarters stayed black.
- Encoding still produced the 2048×857 JPEG the owner saw.

**Fix.**
- `screenCaptureSize` = `filter.contentRect × filter.pointPixelScale`, per display or window.
- Above 8192 px the buffer is reduced proportionally (`scalesToFit` + `preservesAspectRatio`).
- Privacy-safe geometry scalars travel with the capture:
  - content point size and scale;
  - requested and produced pixel size, and encoded size;
  - the non-black content box, in per mille.
- The launcher passes these scalars through an allowlist. The image receipt and *View vision evidence* show "Capture framing".

**Unchanged.** Grants, SHA-256 binding, the JPEG cap, local routing and retention.

**Not proven here.** There is no macOS toolchain on this host. The Swift is checked source-statically, and the sizing arithmetic is mirrored and tested across 1×, Retina, 6K, scaled modes and windows. Real ScreenCaptureKit framing is an owner-Mac check.

### B — speech turn integrity and Qwen lifecycle
**Reproduced before the fix.** I installed Swift 6.1.2 on this Linux host to run the Foundation-only turn engine. New simulator scenarios (S9) replay the owner's session `tai-tai-mvmf5gz7`:
1. One request with a mid-sentence pause closed on provisional words ("…and tell").
2. The recognizer kept re-reporting the same, still-unfinalized audio with more words.
3. The engine silently absorbed that continuation for 4 s.
4. After the window expired, the whole-sentence result opened a second turn.

This matches the owner's two turns, two captures, cancelled reply and refused request. The `BargeIn.swift` hypothesis also reproduced: a turn closed on a final had no association for later results on its own audio.

**Fix in the native engine.** The last closed turn (provisional or final) is remembered.
- A result whose audio starts inside that turn's audio (or, without ranges, the same words plus more, within the window) **reopens it under its own turn id**. Identical words are absorbed.
- Every `final` carries:
  - `provisional`;
  - `revision`;
  - the effective timing: partial and final delays, applied tuning revision, and whether a newer calibration is still pending.
- A provisional turn is settled by:
  - its final;
  - the next turn;
  - the microphone stopping;
  - the 4 s late window.
- No calibration value, default or control changed.

**Fix in the browser.**
- The Apple speech adapter replies to a turn **once, when it is settled**, with a 6 s browser bound.
- Same-id revisions update the one user turn.
- A revision that arrives after the reply began restarts the reply only if nothing was heard and no look ran. A second capture would be a second grant, so it is never taken. The outcome is recorded as `voiceTiming.lateRevision`.
- `speakReply` waits for an interrupted reply to settle.
- The Qwen responder waits (bounded) for its own previous request, then retries the launcher's new `busy` code with the **same** request. The busy refusal comes before any image slot is taken. One request at a time is unchanged.

**Results.**
- Engine simulator, voice-turn engine: every scenario correct except the two pre-existing known limits, which are still reported.
- S9 owner case, with and without audio ranges: one turn and one reply with the full sentence.
- Genuine repeats remain two turns.
- New audio after a provisional close is a new turn.

### C — Universal Composer
**One primary slot.**

| Composer state | Action |
|---|---|
| Empty, startable voice session | Microphone |
| Empty, text-only transport | ▸ (never a mic) |
| Plain text | ↑ |
| Resolved slash destination | ↗ |
| Unfinished slash | No action; the parse message shows in the status line |
| Live | ■ Stop |
| Starting | Busy |

No row, footer or height was added.

**Start authority.**
- Start moved from the rail into the microphone. The microphone invokes the conversation's own `start`, so readiness, paid/Google consent and the canonical `onStart` → controller path are unchanged.
- When blocked, the microphone explains why and focuses the existing approval control. It never starts and never spends.
- The rail keeps its Start only when no composer is mounted.

**Root causes of unreliable slash navigation.**
1. `composerNavigate` swallowed `navigateAsked`'s outcome, so the composer always said "Destination opened".
2. The handoff reaction fired before navigation.
3. Plain destinations waited for the Projects/Roundtable names list, so a `/hub` Enter could only re-fill the suggestion.
4. "Already there" and space-only commits read as failures.

All four are fixed.

**Destinations popup.** It used a fixed 260 px height and therefore floated above the composer when its content was shorter. It is now measured and anchored like the Voice picker, and is contained in Full and Mini. It was not retired: retiring it is left to the owner.

### D — camera optic (bold)
The optic is drawn inside the photon ring's inner edge only, from about 0.745 Rh outward:
- a 60-tick lens focus scale, every 5th tick long;
- a fixed 12 o'clock focus index;
- six iris-blade **edges** (lines, never filled).

It moves with the real look:
- The scale is racked by the **real** focus error and registers on the real shutter.
- The iris closes briefly with the shutter.
- The sensor tally shows only during the native request.

The Mini dock ring carries the same optic. The light theme uses dark ink. Reduced motion gets it static.

### E — ambient microphone
- **Hot** means ambient armed **and** the session's capture active, and nothing else.
- Hot shows a restrained red photon ring with one red dot on the ring at 12 o'clock, in both the horizon and the Mini ring. It turns off within about 250 ms of capture stopping.
- Armed with the microphone off keeps the calm teal.
- Live listening keeps its own expression.
- The core stays calm: the scene receives rest colours while ambient is hot.
- Text says the same thing: "● Ambient microphone on…" or "◌ Ambient armed · microphone off", on the Mini and on the stage.

### Mini square (owner note)
**Root cause.** The scene's handoff overlay `.tai-flash` is a **square** `inset:0` div, screen-blended in the destination cluster's colour, beside the canvas in the same host. Only the `<canvas>` was masked. A composer or route handoff that lands as TAI becomes the Mini, or a compact handoff pulse, therefore painted a pink square around him.

**Fix.** The whole Mini host is masked to his ring, and the flash is round.

### F — Diagnostics
Three compact cards in the established `.ttune-card` style sit above the native diagnostics rail, at 340–560 px each, side by side at 3440 px and wrapping at 1440 px:
- **Session & Test Fixtures**: the fixture switch plus an on/off status line.
- **Vision Preferences**: save images, preferred camera and display.
- **Vision Diagnostics**: the manual Look entry.

Behaviour, labels, guards, permissions and retention are unchanged.

### Findings 2.3–2.5
- **2.3 Retention.** The contract is unchanged: four images per conversation, twenty in total, completed looks only. A look that never completed (`failed`/`cancelled`, such as the refused second request) now reads "not retained: this look did not complete… No storage limit was involved", instead of "the save did not complete". A worker still busy after the bounded wait says so, and the outcome is `failed`, never answered.
- **2.4 Memory.** I could not prove influence without the real model. The prompt stack is unchanged and the owner's memory is untouched. New provenance: `route.memory.ids` (store ids only) shows which memories were in a look's prompt. Owner-Mac check: run a typed screen look and record the answer and its recalled ids.
- **2.5 Manual diagnostics.** The pane's capture controls are disabled without a live local session, so the "ended/unavailable" message is truthful. The real gap: a capture returning after its look ended (session stopped, or a newer look) was discarded **silently** after the capture sound. It now says so.

## Focused results (this host)
- **New test files.** Each is one test file; one proof is one assertion group within it.

  | File | Proofs passed |
  |---|---|
  | `v6853-screen-geometry` | 4/4 |
  | `v6853-speech-turn-integrity` | 6/6 |
  | `v6853-reissue-truth` | 3/3 |
  | `v6853-composer-action` | 5/5 |
  | `v6853-horizon-reissue` | 4/4 |

- **Extended files.** `tai-voice-bargein` gained `v6853.eb.engine_one_utterance_is_one_turn`, using the real Swift engine. `tai-qwen-vision` checks geometry pass-through. Nine mounted-UI files had their start-button contract updated.
- **Affected sweep.** 26 live-session files and 40 mounted-UI files pass, except three failures that predate this reissue (identical on the unmodified tree):
  - `tai-apple-brain.ts` `v685.m3.qwen_control_unchanged`: a `host.ts` baseline comparison; `host.ts` is untouched.
  - `taui-stage.tsx` `v6831.g.readiness` and `v6831.g.consent_and_voice`: they select the Apple-voice fixture transport, which Gate E hid behind a diagnostics switch.
- **Build checks.** `tsc -b` and `npm run build` pass. ESLint counts on the touched files equal the baseline.

## Browser evidence (`gate-e-reissue/`, headless Chromium; not Mac GPU)
- `c1–c8`: composer in Full and Mini, light and dark, 1920×1080.
- `d0–d7`: camera stages.
- `e1–e6`: ambient states. The ambient state was injected through the horizon bus, because real arming needs LocAI Voice and a microphone.
- `f-diagnostics-*`: 3440×1440 and 1440×900.
- Scripts: `composer-shots.cjs`, `horizon-shots.cjs`, `diagnostics-shots.cjs`.

## Owner-Mac corrective smoke (only these)
1. **Typed screen look** with "Save look images" on, asking for three navigation buttons. Expect the full screen in the saved frame and *Capture framing* reading about 100 % × 100 %. Expect a contextual reply.
2. **One full-length spoken look**, including a natural pause. Expect one user turn, one capture and one completed reply, with no cancelled duplicate. The user turn's receipt shows `voiceTiming`.
3. **Brief calibration comparison** with your chosen partial and final delays. The turn receipt reports the effective values and `pending`.
4. **Composer actions.** Empty composer → microphone starts the selected local session. Typed text → ↑. `/projects` → ↗: you arrive, and an unsent draft stays unsent.
5. **Popups.** The Destinations and Voice popups sit on the composer in Full and Mini at your display width.
6. **One webcam look.** Expect the focus scale, index and iris in the ring, the shutter registering, and the core visible.
7. **Ambient listening on and off.** On shows the red ring and 12 o'clock dot with a calm core; off removes them promptly.
8. **TAI Tuning › Diagnostics.** Take a screenshot showing three compact cards.
