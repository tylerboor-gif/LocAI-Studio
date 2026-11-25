# v6.8.8.2 Gate B: the private cloud in the deep seat

**Status.** Built on Linux, as designed below. Unblocked by Ty's `pcc-1` on `c2f7a714` (8 of 8; GATE_A.md). Nothing is proven on Ty's Mac: his next voice conversation in Qwen + Apple Intelligence is the first deep turn on the private cloud. NOT RELEASED · NOT QUALIFIED.

Sandbox CI: read after the push.

## Design (from code; the map of today's deep path)

**Keep the hybrid; change who sits in its deep seat.** `createHybridBrain` (`brains/hybridBrain.ts`) takes one `qwen: TaiResponder` and hands every non-Apple answer to it: the typed decision's `qwen`, the follow-up thread (`followsQwen`, `staysWithThread`), web answers (`answerFromDocs` re-enters with `hostRead`, routed by the research rule), calendar host reads, the head start. So the deep seat is that one slot. It is built only in `host.ts` `hybridBrain()`.

1. **A deep-seat responder** (`brains/deepSeat.ts`, new) goes in that slot. Per turn it picks PCC or Qwen and says why on the route (`deepBrain: 'pcc' | 'qwen'`, `deepWhy`). The hybrid's own logic is unchanged; its `'qwen'` reads "deep".
2. **PCC gets what Qwen gets.** The PCC responder is `createQwenResponder` with a transport option: base path `/launcher/tai/pcc/` instead of `/launcher/tai/local/`, and a PCC identity (runtime `fm-serve`). The same persona, capability list, handover note, memory recall, history (`qwenHistory`), turn note (date line), web passages (`hostData`), host reads. No launch, stop or prime: `fm serve` is the launcher's. No image (images stay with Qwen).
3. **A launcher route** `POST /tai/pcc/generate` (`locai-pcc-service.mjs`) takes Qwen's request body (`requestId`, `messages`, `maxTokens`, `temperature`, `topP`) and streams Qwen's packet format (`started`, `text`, `metrics`, `completed`, `error`, `cancelled`) from the existing `chat()` client (purpose `turn`), so receipts and the usage log count every deep call.
4. **Prompt budget from Gate A**, not 24,000: 32,000 characters (every size to 64K was accepted; first text 2.9 s at 32K). The route trims the oldest history messages to fit.
5. **Private sources (B1).** `SOURCE_CLOUD_PERMISSIONS` becomes per lane: the Apple Cloud lane may read every source (Ty's ruling quoted in the code); MacGPT none. The deep seat's PCC gets the same history as Qwen.
6. **Fallbacks to Qwen (B2)**, each named on the route: the setting is Qwen; an image turn (a look); Ty's "Qwen first" or asking for Qwen by name; Apple's quota "approaching" or "limit reached" (with one plain line the first time in a day); `fm serve` not ready or the private cloud not available; a PCC error, timeout or abort before any text.
7. **No speculative PCC (B3).** A head start carries `context.hold`; the deep seat starts nothing on PCC until that hold resolves (the decision named it). The cloud lane's automatic "think harder" uses the same client (B5).
8. **Qwen on demand (B4).** With PCC in the seat, session start prepares PCC only; Qwen is prepared on its first use (image, fallback, choice) and stopped after 10 minutes unused. Keep Ready does not hold Qwen resident then. Probe line: Qwen's cold load time.
9. **Setting:** inside the `qwen-apple` card, "Deep brain: Private cloud (default) · Qwen" (`locai:tai:deep-brain:v1`). No new session mode.
10. **Labs (B6):** Turns, Health and Routing read `deepBrain`; the Turns filter gains "Private cloud".

## What was built

- **`brains/deepSeat.ts`** (new): `chooseDeep` (pure) and `createDeepSeat`, wired in `host.ts` `hybridBrain()` in the deep seat's place. Every deep turn's route says `deepBrain` (`pcc` or `qwen`) and `deepWhy`: `private-cloud`, `setting`, `cloud-off`, `image`, `qwen-first`, `asked-qwen`, `quota-approaching`, `quota-reached`, `serve-down`, `pcc-error` (with `deepError`).
- **The PCC transport** (`qwenResponder.ts` `transport: 'pcc'`, passed through `qwenConductor.ts`): Qwen's own responder against `/launcher/tai/pcc/status` and `/launcher/tai/pcc/generate`. The identity checked is fm serve's (`PCC_IDENTITY`). There is no launch, stop or warm-up, and no image. The persona's brain line names the private cloud (`PCC_DEEP_MANIFEST`).
- **`POST /tai/pcc/generate`** (`locai-pcc-service.mjs`): Qwen's request in, Qwen's packets out (`started` with fm serve's identity, `text`, `metrics`, `completed`, or `error` / `cancelled`). It trims the oldest turns to `PCC_PROMPT_BUDGET_CHARS` = 32,000 (`fitMessages`). It refuses with 503 when fm serve is not ready or the private cloud is unavailable. Each call is a `turn` in the receipts and usage log.
- **House rule 1:** with Apple Cloud off in TIA's cloud settings, or zero egress on, nothing goes to the private cloud (`cloud-off`). Qwen answers.
- **B1 private sources:** `SOURCE_CLOUD_PERMISSIONS` is per lane. The Apple Cloud lane has every source, with Ty's ruling quoted in `cloudLane.ts`; MacGPT has none. The deep seat's PCC gets the same history as Qwen.
- **B2:** the quota line is said once a day ("Apple's private cloud is getting low, so I'm answering from this Mac for now.") and marked as LocAI's own text (C2). A PCC failure before any text goes to Qwen. After text, it ends as any failed reply does; it is never answered twice.
- **B3:** a head start's `hold` is awaited before anything is sent to the private cloud. A dropped head start never reaches it.
- **B4:** at session start only the private cloud is made ready. Qwen is prepared on its first use and stopped after 10 minutes unused. TIA's readiness check no longer launches Qwen in Qwen + Apple while the private cloud holds the seat ("Loaded only when needed"). If fm serve cannot be reached at the start, Qwen is prepared so the session still answers. New probe step `pcc1-qwen-cold` times Qwen's cold load (pass `COLD_LOAD_UNDER_8S` or `COLD_LOAD_OVER_8S`; the second asks question 2 below).
- **B5:** while the private cloud holds the deep seat, the hybrid's *automatic* escalation through the "TAI Cloud" Shortcut stands aside: the deep seat already is the private cloud, streamed. Ty's explicit "think harder" still runs the Shortcut lane (question 3).
- **Setting:** Qwen + Apple card › "Deep brain": Private cloud (default) · Qwen, with a plain help line (`locai:tai:deep-brain:v1`). No new session mode.
- **B6 labs:** Turns says "Private cloud" (or "Apple then private cloud") and its filter has "Private cloud". Routing has a "Private cloud (deep seat)" row once there are such turns (`telemetry.mjs` `routing.deepPcc`). Health already shows "Private cloud today".

## Protected tests rewritten on Ty's ruling

Recorded in `docs/TEST_DISPOSITION.md` (v6.8.8.2 Gate B): `v6864-mail-containment.ts`, `v6865-privacy-follows-data.ts` and `v6873-conversation.ts` now guard MacGPT and allow the Apple Cloud lane. `v6865-keep-ready.ts` keeps its Qwen case and adds the on-demand case. Nothing was deleted.

## Tests

- `tests/live-session/v6882-gate-b.ts` (7 proofs): each fallback reason; the deep seat answering and falling back; never answered twice; fm serve down at the start; the quota line once a day; nothing sent before the decision, and a dropped head start never sent; Qwen stopped after idle; the PCC transport carrying web passages, a Mail turn and memory to the launcher's route; MacGPT given none.
- `scripts/locai-pcc-service.test.mjs` (26): `fitMessages`; `generate` speaking Qwen's stream, and refusing when fm serve is not ready.
- `scripts/probe/pcc-1.test.mjs` (11): the cold-load verdict; the stage's seven steps.

## Ty's check for Gate B (about 10 minutes)

1. Pull. `npm install` is not needed. Quit LocAI and start it with `npm run dev` in Terminal (the private cloud runs in its "LocAI private cloud" window).
2. In Qwen + Apple Intelligence, ask something that needs thought, a current-events question, and one about his calendar. Turns should say "Private cloud" for each, and its first words should come sooner than Qwen's did (about 11 s median before).
3. Ask about a picture (a look): Turns says Qwen, reason image.
4. Run `pcc-1` again for Qwen's cold load (`pcc1-qwen-cold`). It spends about 10 private-cloud calls, as before.

## Questions for Ty, with the builder's default

1. Deep prompts are trimmed to 32,000 characters (first text under 3 s on Gate A's numbers). Default: keep.
2. If Qwen's cold load is over 8 s, keep Qwen loaded while a conversation is live? Default: wait for `pcc1-qwen-cold`.
3. Ty's explicit "think harder" still uses the "TAI Cloud" Shortcut (not streamed). Moving it to fm serve too is a small change. Default: keep the Shortcut for now.
