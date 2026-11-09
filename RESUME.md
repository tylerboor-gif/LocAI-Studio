# v6.8.6.6 Ready to Act — resume pointer

**Building toward OWNER CHECKPOINT B** on `claude/ecstatic-noether-xbuqcm`. Based on `main` `43e88925` (v6.8.6.5). Not released, not qualified. Plan and reports: [build folder](docs/build-contract/v6.8.6.6/) ([gate reports](docs/build-contract/v6.8.6.6/GATE_REPORTS.md)). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md); test budget: [TESTING](docs/TESTING.md).

## Status

| Gate | State |
|---|---|
| Desk look (owner addition) | Done; camera picker moved to Native capabilities › Where TAI looks |
| 1 One voice, TAI yields · 2 Action records, identities | Done; **Checkpoint A passed** (Ty, 2026-11-09) |
| Budget | **Provisional** (below); Ty confirms at Checkpoint B |
| 3 Shelf: local check, meaning search | **Done**: macOS volume check (fail closed), bounded index (2,000 files: p50 ~4 ms), hybrid search (relevance 13/13 vs 9/13 words only, test embedder) |
| 5d Qwen voice retirement | **Done**: Qwen3-TTS code removed; saved Qwen choice → resolver default. **Ty runs `bash locai-voice-setup.sh cleanup` after the merge** |
| 6 Desk Lab | **Done**: Test Lab › Desk Lab (analyzed frames with joints, own camera picker, gestures, compare); `desk-lab-tracking` in `ready-b` |
| 4 Contacts, Shortcuts tool, Mail summaries | Not started (4d may slide) |
| 7 Close (version 6.8.6.6) | Not started |

## Voice limit and regression budget (provisional, applied in the `ready-b` probes)

- **First-audio limit (when Apple takes the first sentence): stays 1,500 ms, counted from when the job started.**
- **Regression budget** (`ready-b` fails above it): first audio in the selected voice under load **≤ 600 ms** per sentence (wait + synthesis + playback start); Qwen first text under background load **p95 ≤ 1,500 ms**; Qwen cancel under load **p95 ≤ 300 ms**; memory recall under load **p95 ≤ 400 ms**; Stop → next reply **≤ 1 s**.

Why: `ready-a` measured Pocket's first audio at 77–257 ms in every normal step (0 ms waiting for the worker, 66–90 ms synthesis), including while Qwen streamed and while the Shelf was read, and recall p95 at 198 ms under load. The limit only decides when Apple takes over, so lowering it would buy nothing audible in the healthy case and could only add the Apple fallbacks this build exists to remove; the real-conversation miss from v6.8.6.5 is still not reproduced, and receipts now name its phase when it happens. The budget is where tightness belongs: about 2× the worst measured first audio and recall, so a real regression fails `ready-b` while normal jitter doesn't. Qwen first-text and cancel had **no sample** in `ready-a`, so those two numbers are placeholders until `ready-b` measures them. Background yield latency is measured in the browser only (TAI Diagnostics), not by a probe.

**Not exercised in `ready-a`, carried into `ready-b`:** steps 6–7 Stop and new reply (NOT RUN, probe used fixed reply ids; fixed); Qwen first text and cancel under load (no sample; fixed); `knowing-ready` first reply (FAIL, facts cut by the 24-metric limit; fixed reporting, cause unknown); `mail-reader` (FAIL `BROKER_EXITED`, fixed in Senses). Steps 3 (72 ms overlap) and 4 (268 Shelf scans) were exercised.

## Questions for Ty

1. The budget and limit above: confirm or change at Checkpoint B.
2. **Meaning threshold:** `SHELF_MIN_SIMILARITY` 0.55 is provisional for Apple's vectors. `ready-b`'s `shelf-relevance` reports the right answers' similarity and the best no-answer similarity; if it fails `RELEVANCE_BELOW_BAR`, the threshold moves to between those two numbers (a one-line change).

## Quick lane, escalations for the milestone run

Carried from Checkpoint A: **E1** `suites.ts`; **E2/E3** as listed in the [gate reports](docs/build-contract/v6.8.6.6/GATE_REPORTS.md#quick-lane-at-checkpoint-a); **E4** budget; **deleted code** `layaWorker.ts`. Swift simulations report NOT RUN without `swiftc`. New since: none beyond these (updated per gate).
