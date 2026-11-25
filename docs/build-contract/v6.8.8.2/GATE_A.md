# v6.8.8.2 Gate A: measure Apple's private cloud (fm serve)

**Status.** Built and pushed on branch `claude/gifted-mayer-yywhg7`. Checked on Linux only. Nothing about how TIA answers changed: this gate only measures. The stop rule waits for Ty's `pcc-1` run. NOT RELEASED · NOT QUALIFIED.

Sandbox CI: (filled in after the push)

## Measured on Ty's Mac (11-24)

These are Ty's own numbers. They are not on GitHub, so they are kept here.

**`fm serve` (macOS 27's built-in `fm` tool), from Ty's Terminal:**
- `fm serve` prints "Foundation Models Serve" with url `http://127.0.0.1:1976`, access loopback-only, and endpoints `POST /v1/chat/completions`, `GET /v1/models` and `GET /health`.
- `GET /v1/models` returns `system` and `pcc` (owned by Apple).
- `stream:true` on model `pcc` streams. Standard `chat.completion.chunk` events: a role chunk, 15 content chunks, `finish_reason:"stop"`, then `data: [DONE]`.
- For "count slowly from 1 to 40", the chunks' `created` seconds were :43 (role), :45 (first text) and :46 (done).
- `fm respond --help` also shows: `-m pcc|system`; `--[no-]stream` (default on); `--instructions`, `--schema`, `--image`; `--tool barcode|ocr`; `--guardrails default|permissive-content-transformations`; `--save-transcript` and `--resume`; `--model-provider`.
- No entitlement is needed. It was not wired into LocAI before this gate.

**Today's PCC lane:**
- It is the "TAI Cloud" macOS Shortcut (`brains/cloudLane.ts`): non-streamed, prompt capped at 24,000 characters (`CLOUD_PROMPT_BUDGET_CHARS`).
- Only 3 automatic escalations exist in Ty's turn records.
- Quota (`brains/pccQuota.ts`, `Senses/PrivateCloudQuotaModule.swift`): Apple reports three states (below the limit, approaching, limit reached) and a reset date. There is no percentage. LocAI's own escalation count keeps only today.

**Full check-up `40efcd9c` (Decision Lab › Skills › Full check-up, about 13 min): 312/339.**

| Skill | Apple | Qwen |
|---|---|---|
| Routing, full (61 cases) | **47/61** | — |
| Guardrail false refusals (36) | 32/36 (b18, b21, b26, b28: no answer) | 34/36 (b06, b29) |
| Tool use (10) | 8/10 (u09, u10) | — |
| Picks up where it left off (14) | 13/14 (s06) | 12/14 (s07, s08) |
| No invented memories / remembers correctly | 8/9 (n7) / 4/5 (r5) | — |
| Typed output, fast lane, conversation, context, latency, resource cost | all pass | all pass |
| Web faithfulness (6) | 6/6, but w03 scored faithfulness 1/5 and passed as "acceptable" | same |

- Routing misses in all three full runs (11-13 twice, 11-24): r18, r33, r36, r37, r44, r45, r48, r49, r50, r57, r60.
- Fixed since 11-13: r20, r27, r30. New on 11-24: r17, r51.
- Decision time in the check-up is about 1.17 s, against about 0.98 s on 11-13.
- Qwen b06 failed in every combined run (9 of 9) and passed in every Qwen-only run (3 of 3).
- Apple's context skill spends about 80 s of set-up for 5 answers under 1.1 s each.

**Ty's real conversations (turns export, 97 turns since 11-20), medians:**
- End of his speech to her first sound: Apple-answered about 4.8 s; Qwen about 11.2 s; Apple then Qwen about 14.6 s.
- Qwen: first token about 4.7 s; prompt read about 3.4 s; prompt about 1,475 tokens (about 512 cached); about 36 tokens a second.
- Waits: provisional settle 5.4 s (17 turns, F10); end-of-speech delay 1.4 s; routing decision 1.3 s (p90 2.5 s, the cap); web lookup 21 s; memory recall gave up at 500 ms on 6 turns.
- Memory pressure reads "warning" on most turns.
- 7 late decisions since 11-16.

## What was built

**A1. The launcher keeps `fm serve` running** (`scripts/locai-pcc-service.mjs`).
- It starts `fm serve` on macOS when LocAI starts (`scripts/dev-local.mjs`). `LOCAI_PCC_SERVE=off` leaves it alone.
- It finds `fm` at /usr/bin/fm (or /usr/local/bin, /opt/homebrew/bin).
- It reads `fm serve --help`. If `--port` is offered it uses port 8896 (LocAI's own; `LOCAI_PCC_PORT` overrides). Otherwise it uses fm's default, 1976.
- If the port is already answering, it reports "port-clash", leaves the other process alone and tries again a minute later.
- It passes a host flag, 127.0.0.1, if help offers one. It reads fm's banner and stops it if the banner says it is reachable beyond the Mac.
- Health check: GET /health until ready (20 s), then every 30 s. Two failed checks, or an exit, restart it after 1, 2, 5, 15, 30, then 60 s.
- It stops when LocAI quits.
- No `fm` (not macOS 27): state "missing", said in Native capabilities. The "TAI Cloud" shortcut lane is unchanged.
- Nothing is installed or downloaded.

**A2. The client.**
- OpenAI Chat Completions, stream true, model `pcc` (or `system` for the on-device comparison). Abortable.
- At most 2 calls at once. More are refused as busy, never queued.
- Each call keeps a receipt: time to first text, total time, prompt characters, output characters, HTTP status, finish reason, tool calls. On failure: an error code and the first 200 characters of the error body.
- No prompt or reply text is in receipts.
- Routes: `/tai/pcc/status`, `/tai/pcc/chat` (NDJSON), `/tai/pcc/cancel`, `/tai/pcc/usage`, `/tai/pcc/quota`, `/tai/pcc/restart`. All sit behind the launcher's loopback guard.

**A3. The quota log** (`.locai/tai/pcc/usage.jsonl`).
- One row per PCC call: `{at, ok, httpStatus, appleState, resetAt, via, purpose}`. Apple's state is read through LocAI Senses just after the call.
- The "TAI Cloud" shortcut lane (`brains/cloudLane.ts`) reports each call that may have reached Apple, through `/tai/pcc/usage`. That means success, failed, timed out, runner lost, non-text, or a quota error. MacGPT never reports.
- 60 days are kept.
- Health › Apple Intelligence and Native capabilities show "Private cloud today": calls today (answered), Apple's state and when it last changed. Once learned, they add "about N calls before approaching / reached (learned from N days; LocAI's own calls only)".
- How it learns: per quota period (up to Apple's reset time when given, else a calendar day). Only periods whose first logged call was "below the limit" count. For each, it takes the number of calls up to the first "approaching" and the first "reached". Then medians.
- LocAI cannot see Ty's other uses of the private cloud, so these numbers are upper bounds.
- Native capabilities › Model & integration tests has a card "Apple's private cloud (fm serve)": a state line, Private cloud today, the last call's receipt, and a Restart button.

**A4. Probe stage `pcc-1`** (steps pcc1-serve, pcc1-speed, pcc1-size, pcc1-tools, pcc1-system, pcc1-quota; `scripts/probe/probes/pcc1-lib.mjs`).
- It spends about 10 private-cloud calls. It says so in its first line and in the first step's title.
- (a) Speed: 2 × count to 40, and 3 × a real-size prompt. That is Qwen's own prompt built from the app's code (persona, capability list, handover note, recalled memories in Qwen's full form, six-turn history, turn note), with synthetic memories, note and history. About 6,000 characters (~1,500 tokens).
- (b) Size: 8K, 16K, 32K, 64K characters of filler. It stops at the first error.
- (c) Tools: one harmless test tool. Honoured, ignored or rejected.
- (d) Apple's quota before and after.
- (e) The same real-size prompt on `system` (on device) through the same server, 3 calls, no PCC spend.
- Fails FIRST_TEXT_OVER_4S and LARGEST_UNDER_16K encode the stop rule. NOT RUN FM_MISSING on a Mac without `fm`.
- Numbers and codes only.

**A5. Check-up subject `pcc`.**
- Six skills: carries-conversation, picks-up-where-left-off, web-faithfulness, fast-lane-quality, context, guardrail-false-refusals.
- Quick size only (a full-size request is refused). Never in the default check-up.
- Decision Lab › Skills has a "Check-up · Private cloud" button. It shows the call count and time on the button before anything starts.
- It runs under Qwen's real instructions (the deep seat's). Its results are listed under the button.
- The Swift check-up talks to the launcher's `/tai/pcc/chat`, so every check-up call is in the receipts and the usage log.

## Causes named from code

- Today's PCC lane is the "TAI Cloud" Shortcut (`brains/cloudLane.ts`). It is non-streamed and its prompt is capped at 24,000 characters (`CLOUD_PROMPT_BUDGET_CHARS`).
- LocAI's own count is kept only for today (`brains/pccQuota.ts`).
- Apple's quota read gives three states and a reset date, no percentage (`Senses/PrivateCloudQuotaModule.swift`).
- Gate A adds the log so the limits can be learned.

## Tests

- `scripts/locai-pcc-service.test.mjs` (18)
- `scripts/probe/pcc-1.test.mjs` (9)
- `scripts/tai-native/evals-pcc.test.mjs` (3)
- `tests/live-session/v6882-gate-a.ts` (8 proofs, registered in `src/utils/bench/suites.ts`)

Each file was run one at a time in the Linux container and passed. The sandbox Mac CI runs the rest. Nothing is proven on Ty's Mac.

## Ty's check (about 10 minutes)

1. Pull the branch in GitHub Desktop.
2. `npm install` is not needed. Gate A changes no package.
3. Restart LocAI.
4. Native capabilities shows `fm serve` running.
5. Run `pcc-1`. First, check the commit:

```bash
git rev-parse HEAD
```

Then run it with that SHA:

```bash
npm run probe -- --stage pcc-1 --sha <sha>
```

6. Run "Check-up · Private cloud" (Decision Lab › Skills).
7. Send both results back:
   - the `pcc-1` receipt (it posts to issue #101 after Ty approves the exact post);
   - the Check-up · Private cloud results line.

## The stop rule

The builder stops after Gate C and reports to Ty, and does not build Gate B on this, if any of these holds:
- The real-size prompt's first text is over 4 s on median. Probe code: `FIRST_TEXT_OVER_4S`.
- The largest accepted prompt is under 16K characters. Probe code: `LARGEST_UNDER_16K`.
- `fm serve` cannot be kept running. Probe step `pcc1-serve`: `SERVE_NOT_RUNNING`, or its restarts count.

## Questions for Ty, with the builder's default

1. Use port 8896 for `fm serve` when it offers `--port`? Default: keep.
2. LocAI starts `fm serve` whenever it runs on macOS 27 (it costs nothing until called). Default: keep. `LOCAI_PCC_SERVE=off` turns it off.
3. At most 2 private-cloud calls at once? Default: keep.
4. The probe spends about 10 calls. Default: keep.
