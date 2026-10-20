# v6.8.5.2 engineering handoff (Cloud-Opus)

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
