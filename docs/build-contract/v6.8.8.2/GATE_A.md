# v6.8.8.2 Gate A: measure Apple's private cloud (fm serve)

**Status.** Built and pushed on branch `claude/gifted-mayer-yywhg7`. A1b (PCC through Terminal) added after Ty's first `pcc-1`. Checked on Linux only. Nothing about how TIA answers changed: this gate only measures. Ty's `pcc-1` on `c2f7a714` passes the stop rule; Gate B goes ahead. NOT RELEASED · NOT QUALIFIED.

Sandbox CI on `c94ca5e7` (run 45524744309): 7 pass, 1 fail, 1 not run. The failure was `tests/live-session/v6873-checkup-skills.ts` (a Gate C rule; see GATE_C.md, C4). Sandbox CI on the A1b push `c2f7a714` (run 45662328196): **success**.

## Ty's `pcc-1` on `c2f7a714` (11-25): the stop rule does not hold

VALID, 8 pass, 0 fail, 0 not run (issue 101). Gate B goes ahead.

| Step | Result |
|---|---|
| `pcc1-serve` | `SERVE_RUNNING`: port 8896, 0 restarts, up 4 min, route 2 (the Terminal window), private cloud available, Apple's quota below the limit |
| `pcc1-speed` | `FAST_ENOUGH`: real-size prompt (6,072 characters, about 1,518 tokens) first text **1,119 ms median** (worst 1,134), total 1,255 ms, 3 of 3; count to 40: first text 663 ms, total 1,583 ms |
| `pcc1-size` | `ALL_SIZES_ACCEPTED`: **64,000 characters accepted**. First text 1,099 ms at 8K, 1,692 ms at 16K, 2,861 ms at 32K, 5,450 ms at 64K |
| `pcc1-tools` | `TOOLS_HONOURED`: one tool call returned, finish reason `tool_calls` |
| `pcc1-system` | on device through fm serve: first text 1,486 ms median, total 1,803 ms, 3 of 3 |
| `pcc1-quota` | `QUOTA_UNCHANGED` after 10 calls (below the limit before and after) |

- Stop rule: real-size first text 1,119 ms (limit 4,000), largest accepted 64,000 characters (limit 16,000), `fm serve` kept running with 0 restarts. None holds.
- For Gate B's prompt budget: every size was accepted, but first text grows with size (about 85 ms per 1,000 characters). 32K characters keeps first text under 3 s.
- The private cloud answered faster than the on-device model through the same server on the same prompt (1,119 ms against 1,486 ms first text).

## Ty's results on `c94ca5e7` (11-25)

Neither receipt posted to GitHub ("Remote outcome is uncertain" both times), so they are kept here.

**`pcc-1`: VALID, 6 pass, 2 fail.**
- `fm serve` ran under the launcher: port 8896, 0 restarts.
- Every `pcc` call returned HTTP 503: "Model 'pcc' is unavailable: Private Cloud Compute is not available in this context. Please use the Terminal app."
- `pcc1-system` (on device, through the same server): 1,518-token prompt, first text 1,721 ms median, total 2,563 ms, 3 of 3 answered.
- Apple's quota unchanged.
- `pcc1-tools` reported `TOOLS_REJECTED` for that 503. That was wrong: nothing about tools was measured. It is now NOT RUN `PCC_UNAVAILABLE` (below).

**The cause, confirmed in Ty's Terminal:**
- `fm respond --model pcc …` works.
- `env -i PATH="$PATH" HOME="$HOME" fm respond --model pcc …` also works, so the environment is not the cause.
- `fm respond --model pcc … </dev/null >/tmp/pcc.txt 2>&1` fails with the same "not available in this context". So `fm` serves `pcc` only when attached to a terminal.
- Ty always starts LocAI with `npm run dev` in Terminal.
- The launcher spawned `fm serve` with `stdio: ['ignore','pipe','pipe']` (`locai-pcc-service.mjs`), so nothing was attached.

## A1b: PCC through Terminal (Ty, 11-25)

Ty's rulings: no entitlement and no developer account, so no native entitlement path. Running `fm` from Terminal for the private cloud is his own Apple account on his own Mac. A real Terminal session or a real Terminal window only: no fake environment variables, no made-up pseudo-terminals.

**What was built** (`scripts/locai-pcc-service.mjs`). Each start tries these in order and keeps the first that works:
1. **LocAI's own Terminal session.** The launcher is the `npm run dev` process, so it opens its own controlling terminal (`/dev/tty`) and gives it to `fm serve` as its input. The output still goes to LocAI's log. If LocAI has no controlling terminal (not started from Terminal), this is skipped.
2. **A Terminal window of its own.** If the check below still gets the "not available in this context" 503: `fm serve` is stopped, and AppleScript (`tell application "Terminal" to do script`) starts it in a new Terminal window titled "LocAI private cloud", minimised. The window's shell writes its PID, then becomes `fm serve` (`exec`, same PID). LocAI talks to it on the same port, watches the PID, and stops it and closes the window when LocAI quits. macOS may ask once whether LocAI may control Terminal.
   - If Ty closes that window, the private cloud is off. LocAI does not reopen it. Native capabilities says so, and its Restart button turns it back on.
   - If `fm serve` stops but the window is still open, LocAI closes the window and starts a new one (the usual restart backoff).
   - A window left from a run that did not end cleanly is closed at the next start (only if its PID is still `fm`).
3. **Neither worked:** `fm serve` runs as before (the on-device model only). The "TAI Cloud" shortcut stays the private cloud's lane. Native capabilities says why.

- **The check:** once `fm serve` answers `/health` on route 1 or 2, one tiny `pcc` call ("Reply with the single word OK.", at most 5 tokens, purpose `test`). It is one private-cloud call per start, two if route 1 is refused. It is logged like every call. A restart after a crash keeps the route already proven and does not check again; the Restart button starts over.
- Only fm's own refusal moves to the next route: HTTP 503 with "not available in this context" or "use the Terminal app" in fm's error. Any other failure keeps the route and is shown.
- Never on CI (`CI` or `GITHUB_ACTIONS` set) and never with `LOCAI_PCC_TERMINAL=off`: no Terminal window is opened there.
- Closing the Terminal that runs `npm run dev` sends SIGHUP. The launcher now quits cleanly on it (`dev-local.mjs`), so the window's `fm serve` stops with LocAI.
- **Native capabilities** › "Apple's private cloud (fm serve)" has a line: which route runs it, what the start-up check said, and each route tried. On route 2 it says: "Closing that window turns the private cloud off until you press Restart."
- **`pcc-1`** step `pcc1-serve` reports `pccRoute` (1 LocAI's Terminal, 2 its own window, 0 neither, -1 an older launcher) and `pccAvailable`. It fails `PCC_NOT_IN_TERMINAL` when neither route worked, with each route's code. `WINDOW_CLOSED` when Ty closed the window.

**Which way worked: route 2, the "LocAI private cloud" Terminal window.** Ty's `pcc-1` on `c2f7a714` (issue 101, posted 11-25): `pcc1-serve` `pccRoute` 2, `pccAvailable` 1. So giving `fm serve` LocAI's own Terminal as its input alone was refused. `fm` wants more of a terminal than its input (Ty's failing command redirected all three); the window gives it all three. `loopbackSaid` is false there, as expected (the banner prints in the window).

**Not certain from Linux:**
- Whether `fm` needs only its input on a terminal. Ty's failing command redirected all three. If it also needs its output on a terminal, route 1 is refused and route 2 runs (it has all three on the window's terminal). The receipt says which.
- `fm serve`'s input is shared with `npm run dev`'s Terminal. `fm serve` is a server and should not read it; if typed keys ever go missing in that Terminal, that is the cause.
- On route 2 LocAI cannot read `fm serve`'s banner (it prints in the window), so `loopbackSaid` is false there. It still passes the host flag 127.0.0.1 when `fm serve --help` offers one, and talks to it on 127.0.0.1 only.

**Also fixed in this push:**
- `pcc1-tools`: a 503 is NOT RUN `PCC_UNAVAILABLE`. `TOOLS_REJECTED` now means a 4xx. Any other failure is `TOOLS_CALL_FAILED`.
- `pcc1-size`: a 503 before any size was accepted is NOT RUN `PCC_UNAVAILABLE`, not `LARGEST_UNDER_16K`. The model was unavailable, so no limit was measured, and the stop rule must not trip on it.
- **GitHub posting** (`scripts/github/service.mjs`). Cause: every unexpected status on a write, and every network error or timeout, became the bare fault "uncertain". The fault now names what happened: "GitHub answered HTTP 502 Bad Gateway to POST /issues/101/comments, request <GitHub's request id>", or "network error on POST …: TypeError · ECONNRESET", or "no answer from GitHub within 10 s … (timed out)". The probe prints it ("Probe kit stopped: …"). It never includes the error body's or the error's free text, which could echo something sent (the existing redaction proof still holds). A later reconcile names the earlier attempt's detail. The two failed posts from 11-25 cannot be diagnosed after the fact; the next failure will say.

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

- `scripts/locai-pcc-service.test.mjs` (24; A1b added 6: fm's refusal read only from a 503 that says so; LocAI's Terminal as `fm serve`'s input with one check call; no terminal, no pretend one; refused on the tty, the "LocAI private cloud" window with its PID and closed on quit; the window closed by Ty, off and not reopened; both refused, the shortcut lane)
- `scripts/probe/pcc-1.test.mjs` (10; the route in `pcc1-serve`, a 503 NOT RUN in size and tools)
- `tests/provider-wire/github-service.ts` (one more proof: the real status, request id, network code or timeout, never free text)
- `scripts/tai-native/evals-pcc.test.mjs` (3)
- `tests/live-session/v6882-gate-a.ts` (8 proofs, registered in `src/utils/bench/suites.ts`)

Each file was run one at a time in the Linux container and passed. The sandbox Mac CI runs the rest. Nothing is proven on Ty's Mac.

## Ty's check (about 10 minutes)

1. Pull the branch in GitHub Desktop.
2. `npm install` is not needed. Gate A changes no package.
3. Quit LocAI, then start it again with `npm run dev` in Terminal. If macOS asks whether LocAI (or Terminal) may control Terminal, allow it: that is route 2's window.
4. Native capabilities shows `fm serve` running, and which route runs the private cloud. If a minimised "LocAI private cloud" window appeared in the Dock, leave it open.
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

5. A1b spends one private-cloud call at each start (two if LocAI's own Terminal is refused) to prove the route. Default: keep.
6. If Ty closes the "LocAI private cloud" window, LocAI leaves the private cloud off until Restart (or the next start). Default: keep.

1. Use port 8896 for `fm serve` when it offers `--port`? Default: keep.
2. LocAI starts `fm serve` whenever it runs on macOS 27 (it costs nothing until called). Default: keep. `LOCAI_PCC_SERVE=off` turns it off.
3. At most 2 private-cloud calls at once? Default: keep.
4. The probe spends about 10 calls. Default: keep.
