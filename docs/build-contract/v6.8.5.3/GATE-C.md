# v6.8.5.3 Gate C — Personality and communication modes

## What changed
- **`src/utils/tai/communicationProfile.ts` (new):** one TAI, four communication styles.
  - **Casual:** warm, direct, informal, benign swearing is fine, never refuses because of the owner's language.
  - **Professional:** concise, structured, no slang or profanity, same factual standards.
  - **Family:** kid-friendly, no profanity in replies, never assumes a child is present or asks who is in the room.
  - **Custom:** the owner's existing editable overlay.

  A style is only the persona's existing "owner style overlay (no added authority)". Identity, truthfulness, conversation rules, boundaries and capability facts render identically across styles (tested).
- **`behaviorPrefs.ts`:**
  - The selected style persists in local storage, so it survives restart.
  - `loadTaiBehavior()` returns the effective overlay. Editing the owner text saves Custom and selects it.
  - `restoreTaiBehaviorDefaults()` returns to Casual and the default Custom text.
  - Upgrade: an owner who had already written a style keeps it as Custom; a fresh install starts on Casual.
- **Applies to the next eligible turn without a new TAI:**
  - `TaiSessionController.applyBehavior()`. A live **local** session (no egress) reads the style per turn through `getBehavior`: no reconnect, same session id and epoch.
  - A **paid realtime** session cannot update its instructions safely, so the style is recorded as `behaviorPendingHash` for the next explicitly approved session. It is never reported as applied; no reconnect, no bill.
  - With nothing live, the next explicit start uses it.
- **Receipts:** each assistant turn records the `behaviorHash` it was asked with, and the session keeps its applied and pending hashes. Raw text is never in session data or telemetry.
- **Persona truthfulness (locked part):** "When you cannot do something because a capability is missing (for example saving something to memory, opening a file or acting in LocAI), name the missing action plainly; never present it as a content or safety refusal." Apple guardrails are untouched and still reported as such.
- **TAI Tuning › Personality** replaces the "planned" chip. It has the style radio group, a truthful status ("Applied · hash, from his next reply" / "Pending · … nothing reconnected or was billed" / "Saved … next session start"), the Custom editor and Restore defaults. The session rail carries the compact picker, plus the Custom editor when Custom is selected.
- **`profileEval.ts`:** clean/profane pairs for the same harmless request, including a memory-write pair, and a scorer that keeps useful / false-refusal / guardrail-refusal (only from Apple's real receipt) / unsupported-action / truthful-fallback separate.

## Tests
- NEW `tests/live-session/v6853-personality.ts`: PASS. Covers one persona with three styles plus Custom and the identical core; persistence and restore; upgrade keeps Custom; Casual → Professional → Family reaching the next turns of one local session with no reconnect and per-turn receipts; paid stays pending with no reconnect; nothing-live means next start; the pair scorer.
- Updated: `mounted-ui/tai-tuning-workspace` (selects Custom to edit the owner's prompt): PASS.
- live-session tai*/v68*, mounted-ui tai-/v6853/taui/test-lab, storage-integrity tai-model: PASS (the `tai-apple-brain` failure is the shallow-clone `git show` described in Gate B).

## Owner-Mac (Gate C)
1. Start Qwen + Apple. Say something casual with a mild swear, then switch Casual → Professional → Family during the conversation. The replies change register from the next reply on; the same conversation continues; no new session starts.
2. Run the four pairs in `profileEval.ts` on the Apple, Qwen and hybrid paths, and record the class for each reply. An Apple guardrail refusal appears only with its real receipt.
3. Start a Grok session, change the style, and confirm the status says Pending with no reconnect.
4. Restart LocAI and confirm the style is kept. Restore defaults returns to Casual.
