# v6.8.5.3 Gate E corrective — conversational vision functional regression

**ENGINEERING CORRECTIVE / OWNER-MAC ACCEPTANCE PENDING / NOT QUALIFIED / NOT RELEASED.** Bounded pass. Gates S/A/P/B/C/D1/D2/E evidence and source are preserved. This is not an architecture change and not a full grid. **STOP for owner acceptance before Gate F.**

## Owner-Mac reproduction (before)
1. "What am I holding?" → TAI: "Which camera should I look at? first: eMeet C960; second: iPhone Camera."
2. Apple Speech heard the reply as "60".
3. `qwenResponder.ts` asked `lookChoiceAnswer()`. It returned null, so the responder called `clearLookChoice()` and fell through to ordinary Qwen generation. The pending task was discarded; Qwen improvised ("camera feed or the phone screen?").
4. The original question was never answered.

Also, `lookDirect.ts` kept the choice in a module global with no session, request, workspace or origin binding.

## What changed

### Pending choice: one bound record (`senses/lookDirect.ts`)
The choice holds these together:
- the original question and source;
- the target candidates;
- the look **operation id** — stop, session end, mode/epoch change, Discard and any newer look replace it;
- the **session id**, passed by the adapters as `TaiResponderContext.sessionId`;
- the **workspace** (`look.lookSurface()`);
- the requesting origin;
- a 60 s expiry.

`resolveLookChoice(text, sessionId)` classifies each owner turn while a choice is pending:

| Owner turn | Outcome |
|---|---|
| Pick: "first", "the second one", "number two", "2", "the eMeet", "e meet", "C960", "iPhone", or "yes" when one option was offered | **Exactly one** look for the **original question**, through the unchanged `directLook` path (per-use native grant, SHA-256 binding, single-use arm, local-only Qwen, retention preference). |
| Unclear: "60", "camera feed", "hmm" | Host sentence, never the model: *I heard “60.” Did you mean the eMeet C960 or the iPhone Camera? You can also say “first”, “second”, or “cancel”.* The choice and question stay pending. After 3 unclear answers TAI says so and stops; nothing is captured. |
| Cancel ("never mind", "cancel", "no", "stop" …) | "Okay, I won't look. Nothing was captured." |
| New unrelated request (a new look request, more than 8 words, or a question/command of 3+ words) | The choice ends. The turn is answered normally, with no image. A later "first" can never capture. |
| Lapsed (expired, stopped/discarded, workspace changed) | If the turn is a pick or cancel, TAI says the question lapsed and nothing was captured. Otherwise it is ordinary. |
| Another session | Ignored and cleared. |

Routing uses `lookChoiceOwnsTurn(text, sessionId)` in `hybridBrain` and `qwenConductor`, so the answer reaches the host path in Qwen + Apple too. A new intent is released to normal routing there.

The follow-up turn's **own** origin still authorizes the look. An `ambient-wake` answer gets the existing 8-second confirmation, which fails closed.

### Target parsing hardened (`parseLookTarget`)
- **Label matches:** exact, distinctive label tokens only, plus adjacent-token joins ("e meet" → emeet, "c 960" → c960).
- **Words that never select:**
  - generic words: camera, cam, webcam, screen, display, feed, video, phone, monitor, built-in, studio, pro, …;
  - words shared between labels;
  - partial tokens ("60", "960").
- **Rejected answers:**
  - an ordinal and a label that disagree;
  - an out-of-range ordinal;
  - two labels in one answer.

### Preferred visual source
- Stored as `locai.tai.lookPreferredCamera` / `locai.tai.lookPreferredDisplay` in localStorage, following the existing `lookRetain` preference pattern.
- Set only by the owner in **TAI Tuning › Diagnostics → Preferred camera / display**. "Ask each time" is the default, and Clear restores it.
- A valid, connected preference is used directly, with no app-level prompt.
- A missing preference is never substituted, not even by a built-in camera. TAI asks:
  - several cameras: "Your preferred camera, eMeet C960, isn't available right now, so I didn't switch to another one. Which camera…";
  - one camera: "…Should I use the iPhone Camera? Say yes or cancel."
- Listing devices captures nothing and grants nothing. The preference is not a permission: macOS access and the per-look grant still apply.
- **Behaviour narrowed from Gate B:** with no preference, the "exactly one built-in camera" default now uses only the native device type (`kind`, from AVFoundation `deviceType`). It no longer matches the label text "FaceTime". Array order never decides.

### Revalidation before capture
Every look lists the connected devices again. A chosen or preferred target that has gone is never captured. TAI says so and asks again, keeping the original question.

### Conversation continuity evidence
- Every Qwen receipt now carries `history: { messages, userTurns, assistantTurns, turnIds }`. These describe the prior turns the request actually carried after client bounds, as counts and turn ids only, never text.
- Host routes record structured reasons, for example "Look target choice: unclear answer (1/3); original question kept…", "…lapsed (expired)…" and "…ended by a new request…".
- The independent multi-turn test shows that every prior owner and TAI turn reaches Qwen, in order. It covers Apple voice (spoken, typed, spoken) and text-only. **No general continuity defect was found in the history path.** The owner-Mac paraphrasing followed from the discarded look task falling through to the model.

## Files
- `src/utils/tai/senses/lookDirect.ts`
- `src/utils/tai/senses/look.ts` (adds the `lookSurface` getter)
- `src/utils/tai/qwenResponder.ts`
- `src/utils/tai/brains/hybridBrain.ts`
- `src/utils/tai/qwenConductor.ts`
- `src/utils/tai/responder.ts` (`sessionId`)
- `src/utils/tai/appleSpeechAdapter.ts`, `src/utils/tai/localTextAdapter.ts` (pass `sessionId`)
- `src/utils/tai/sessionProtocol.ts` (receipt `history`)
- `src/components/TaiVisionEvidence.tsx` (Preferred sources control)
- Tests:
  - new: `tests/live-session/v6853-look-choice-recovery.ts`
  - extended: `tests/mounted-ui/tai-vision-evidence.tsx`

No renderer, financial authority, native/Swift, model or dependency change.

## Results (this environment, uncached)
- **New file `v6853-look-choice-recovery.ts`: 7/7 PASS.**
  - Parsing.
  - The owner reproduction, typed and active speech.
  - Preference set, missing, single-option and display.
  - Cleanup: cancel, new intent, stop, other session, expiry, navigation, disappearance, ambient confirmation.
  - A live controller with Apple speech fixture reproduction.
  - Qwen + Apple voice multi-turn continuity.
  - Local-only routing.
- **Affected live-session files PASS:** `v6853-direct-look`, `tai-look-intents`, `v684-qwen-conversation`, `tai-qwen-vision`, `tai-spotlight-conductor`, `v684-local-text`, `v684-qwen-runtime`, `v684-qwen-governor-tools`, `tai-senses`, `tai-memory`, `tai-voice-*`, `session-contract`, `apple-bridge`, `tai-acceptance-loop-b`, `v6853-personality`.
- **Mounted-UI PASS:** `tai-vision-evidence` (extended with the preference control and a no-grant check), `tai-vision-turn-evidence`, `tai-tuning-workspace`, `tai-composer`.
- **Pre-existing failure:** `tai-apple-brain.ts` `v685.m3.qwen_control_unchanged`, a source-static comparison of `host.ts` to the v6.8.4.3 line. It fails identically on unmodified `33b39f8`. `host.ts` is untouched here. The failure is not caused by this pass and is not repaired here.
- `tsc -b` and `npm run build` pass. ESLint on the touched files shows only the 2 pre-existing `set-state-in-effect` findings in `TaiVisionEvidence.tsx`. One pre-existing `no-unused-expressions` in `lookDirect.ts` is removed.

## Real-browser reproduction
`gate-e-corrective/browser-repro.cjs` runs headless Chromium against the real LocAI shell (Vite), using Test Lab and Local Qwen · text with typed turns and reduced motion. Launcher and native Senses are scripted at the network layer; the browser computes SHA-256 itself.

```
You  What am I holding?
TAI  Which camera should I look at? first: eMeet C960; second: iPhone Camera.
You  60
TAI  I heard “60.” Did you mean the eMeet C960 or the iPhone Camera? You can also say “first”, “second”, or “cancel”.
You  the eMeet
TAI  You are holding a red mug.   ◉ View vision evidence
You  Thanks. What colour was it?
TAI  Happy to help.
```

- After "60": 0 captures, 0 model calls.
- After "the eMeet": 1 grant, 1 look (`deviceId: emeet-uid`), 1 generate whose last user message is "What am I holding?", with an image bound by SHA-256.
- Next turn: no image, and 6 prior messages carried.
- Evidence files: `r1…r4-*.png` and `repro.json`.

**Limits:** no camera, MLX, Apple Speech recognizer or Mac is exercised. The spoken path is proven with the Apple speech fixture bridge only. Owner-Mac acceptance is required.

## Owner-Mac smoke
1. Start **Qwen + Apple voice**. With no preferred camera set, say "What am I holding?" with the eMeet C960 and iPhone connected. Expect: "Which camera…".
2. Mumble or say "sixty". Expect: "I heard … Did you mean the eMeet C960 or the iPhone Camera?". Nothing is captured.
3. Say "the eMeet" (or "first" or "C960"). Expect one capture from the eMeet, and an answer to *what you are holding*.
4. Ask an unrelated follow-up. Expect a normal answer, with no camera activity.
5. In TAI Tuning › Diagnostics, choose **Preferred camera → eMeet C960**. Then ask "What am I holding?". Expect a direct look with no camera question.
6. Unplug the eMeet and ask again. Expect "Your preferred camera, eMeet C960, isn't available…". TAI asks and does not switch.
7. Ask "What am I holding?", then say "never mind" (or wait 60 s, or press Stop), then "first". Expect no capture.
8. Optional, with ambient armed: answer the camera question from ambient. Expect the 8-second confirmation; Cancel captures nothing.
