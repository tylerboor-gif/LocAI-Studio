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
