# v6.8.5.3 Gate B — Conversational vision graduation

## What changed
- **`src/utils/tai/senses/lookDirect.ts` (new):** conversation is the control. A direct owner request ("look at my screen. What's wrong with this layout?", "look at me. What am I holding?", "screen analysis", or the answer to "Screen or camera?") runs ONE look end to end on that same turn, through the existing modules:
  - target resolution;
  - `ensureVisionReady`;
  - `captureLook` (per-use native consent grant plus a one-shot capture);
  - `showCapture`;
  - `confirmLook` (the page recomputes the preview's SHA-256 and the launcher binds the slot to it, automatically);
  - `takeArmedLook` (by operation id; single use);
  - one local Qwen inference with the owner's question.

  The "Show TAI this image" card is retired for direct owner turns.
- **Origin set by the transport, never inferred from text** (`TaiResponderContext.origin`):
  - `localTextAdapter` and `appleSpeechAdapter.sendText` set `typed`.
  - An Apple speech final sets `active-speech`, or `ambient-wake` if the capture was started in ambient mode.
  - `typed` and `active-speech` are sufficient on their own.
  - `ambient-wake`, or a missing origin, shows `TaiLookConsent` ("Heard '…'. Let TAI look at your screen once? Allow / Cancel"). It expires after 8 s and is treated as Cancel (fail-closed). Nothing is captured before Allow. The origin is recorded on the image receipt.
- **Source and target:**
  - Camera: exactly one camera, or exactly one built-in camera, is the safe default.
  - Screen: exactly one display is the default.
  - Otherwise TAI asks "Which screen should I look at? first: …; second: …" and captures nothing. The answer ("the second one", a label word, a number) captures only that target. "Never mind" cancels.
- **Quoted text never triggers:** words the owner quotes ("…", “…”, ‘…’, `…`) are stripped before intent matching. History, memory, retrieved pages and model text are never parsed for look intent; only the owner's own turn is.
- **Cross-workspace:** looks work from Mini TAI on any route. Each look is bound to the workspace it was asked on (`noteLookSurface`), and a route change before the capture cancels it. The Gate A "discard when leaving Test Lab" became this surface binding; a session end still discards.
- **Evidence:**
  - "View vision evidence" stays on the turn. Its Approval line now says which request (typed / spoken / ambient-confirmed) authorized the look and that the exact bytes were verified automatically.
  - Retention follows the owner's standing choice, "Save look images with the conversation" (off by default; TAI Tuning › Diagnostics). The existing quota, deletion and never-saved states are unchanged.
  - The manual pane (readiness check, explicit source, preview, grading) moved to TAI Tuning › Diagnostics ("Open manual Look diagnostics"). It no longer opens on the mainstage.
- No native broker change was needed: the launcher's grant/confirm contract was already API-bound to the operation, not to a UI click.

## Tests
- NEW `tests/live-session/v6853-direct-look.ts`: PASS. Covers:
  - typed and spoken: no card, exactly one capture, one analysis carrying the question, the next turn has no image;
  - ambient: Cancel, 8 s expiry and unknown origin all fail closed; Allow gives one look; an answered request can't be replayed;
  - quoted, history, memory and retrieved phrases never capture;
  - two displays → TAI asks; the answer captures only that display;
  - hash mismatch → no analysis;
  - a workspace change during capture → cancelled;
  - replay refusal;
  - transport origin tagging (text, speech, ambient);
  - local-only routing.
- Deliberately updated from the retired card flow: `live-session/tai-look-intents`, `live-session/v684-qwen-conversation` (the spoken look is now one turn, origin `active-speech`), `mounted-ui/tai-vision-evidence` (direct look, then the diagnostics pane for grading/discard/Stop/session-end), `mounted-ui/tai-vision-turn-evidence` (retention by preference; the approval line). All PASS.
- All live-session tai*/v68* (except below), mounted-ui tai-/v6853/taui/test-lab, storage-integrity tai*: PASS. `tsc -b` clean.
- `live-session/tai-apple-brain` fails only on `git show de3a459…` (historical object missing in this shallow clone); unrelated.

## Owner-Mac smoke (Gate B)
1. Start Local Qwen + Apple voice in Test Lab. Go to Projects and type "look at my screen. What's wrong with this layout?" to Mini TAI. Expect one macOS screen capture (a genuine OS prompt is fine), an answer, "View vision evidence" on the turn, and no approval card.
2. Say "TAI, look at me. What am I holding?" with the mic you started. Expect one camera still, the answer, and the camera indicator off afterwards.
3. Type "TAI, visual analysis", then "camera". Expect the question, then one look.
4. Arm ambient listening, then say "Hey TAI, look at my screen". Expect the Allow/Cancel card. Let it expire: nothing captured. Repeat and press Allow: one look.
5. With two displays connected, type "screen analysis". Expect "Which screen…?" Answer "the second one".
6. Type `my friend wrote "look at my screen"`. Expect a normal reply and no capture.
7. Deny camera permission in macOS. Expect a truthful refusal on the turn and no analysis.
