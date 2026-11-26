# LocAI v6.8.8.2: build plan and builder kickoff (2026-11-24)

For Ty: paste everything under "Kickoff" into a fresh Opus session. The plan is the kickoff. The builder commits it as `docs/build-contract/v6.8.8.2/PLAN.md` before any code. When a builder session runs out of room, start a fresh one with the short hand-off note at the end of this file.

Planner's defaults Ty can veto before pasting (each marked **[default]** below):
- Release name **"Sleep"**.
- The sleep window: overnight 01:00–06:00, plus any 30 quiet minutes with no conversation.
- Mac notifications stay out of this build.
- The facts run's browser on the big stage stays out of this build.

Sources:
- PART8 §31–33 and PART9 §34–44 (decisions, measurements, causes);
- `claude/LocAI_MAP.md`;
- v6.8.8.1 CLOSEOUT "Carried";
- Ty's full check-up `40efcd9c`, his turns export and his `fm serve` test (all 11-24).

---

## Kickoff

You are building **LocAI v6.8.8.2**. Repo `tylerboor-gif/LocAI-Studio`. Start a new dev branch from `main` at `90b04da1` (the v6.8.8.1 merge).

Opus writes all code. Sonnet subagents write documents, release notes and test files; they never run test lanes. You review every diff.

**Read first, in this order:**
1. `docs/HOUSE_RULES.md`
2. `AGENTS.md` and `RESUME.md`
3. This plan
4. v6.8.8.1's CLOSEOUT, on the archive branch: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.2/docs/build-contract/v6.8.8.1/CLOSEOUT.md

Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole. The repo's `docs/LocAI_ARCHITECTURE.md`, `LocAI_CODEMAP.md` and `architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md` stop at v6.8.5.1. Do not trust them for current structure; read the code.

**Testing rule (binding):**
- Fix first. Between fixes, run only the tests you touched.
- One push per batch. Before it, run once: typecheck, the touched tests and the quick lane.
- Build and boot-check only if UI or start-up changed.
- Never run the full selection in the container. The sandbox Mac CI ("LocAI sandbox CI") is the full check; read its result after each push.
- A cancelled CI run is not a reason to run everything locally.
- **When `package.json` or the lock changes, the owner check starts with `npm install`.**

**House rules that bite this build:**
- 1 (nothing personal leaves the Mac without Ty's say-so; he said so for PCC, below);
- 2 (approvals bound to the exact action);
- 3 (Pause and Stop really stop);
- 4 (no claimed actions);
- 5 (never download or replace the owner's models);
- 6 (writing is a separate approved capability);
- 8 (no evidence in git);
- 9 (shared UI blocks);
- 10 and 12 (BUILD_STATE and RESUME true and short);
- 11 (one folder, `docs/build-contract/v6.8.8.2/`);
- 15 (probe first);
- 16 (archive at close).

**Order:**
1. **Gate A** (measure PCC; nothing about how she behaves changes). Push. Ty runs its probe.
2. **Gate C** (leftovers), built while Ty runs Gate A's probe.
3. **Gate B** (PCC in the deep seat), with Gate A's numbers.
4. **Gate D** (the sleep pass).
5. **Gate E** (delivery: the orb pill, the Mini TIA drawer, "save this").
6. One owner check.
7. The close.

Each gate writes `GATE_<X>.md` in the build folder: what was built, each cause named from code, the tests, and questions for Ty with your default.

Stop and tell Ty only for:
- Gate A's stop rule;
- a refused push;
- something that cannot be undone;
- a Mac-only failure you cannot name from the CI log.

Otherwise take the default and write it down.

---

## Decisions already made (do not reopen) [Ty, 11-24]

**TIA's brains:**
- "TIA stays local, private and free, but supported by the infrastructure, paid or free, of LocAI." Her thinking and Ty's personal data stay inside Apple's boundary (on-device plus PCC). She may *use* LocAI's tools (Hub jobs, web lookup, cloud models through the Hub). No big provider is ever her brain.
- **PCC (Apple Private Cloud Compute) becomes her deep brain by default** when this build lands. AFM (the on-device model) keeps the typed decision, routing and light answers. Qwen becomes on demand.
- **PCC may read all of Ty's private sources** (Mail, Calendar, Contacts, Reminders, Notes, Spotlight results, desk and screen descriptions). Ty: "I already store my digital life in Apple's iCloud infrastructure, so to me this is no different." This applies to the Apple Cloud lane **only**, never MacGPT and never any Hub or Roundtable provider.
- **Raw pixels still never leave the Mac.** An image turn uses Qwen or Apple on device.

**The sleep pass:**
- **Memory stays.** The sleep framework improves it by consolidating, never by cutting.
- **It applies its changes on its own** when its replay proves they help ("let her rip"), within the limits in Gate D. Every change is logged, shown and undoable.
- **It is not gated on memory pressure.** Spikes are frequent (the builders' VM). It survives interruption instead.

**Other rulings:**
- **No phrase-triggered rewrites or baked-in replies.** Never rewrite her words from a pattern match. Recording is fine. Learned routing changes are per-intent pins keyed by the typed decision, never word lists.
- **Delivery is in this build:**
  - proposals and overnight changes reach Ty at the orb;
  - Mini TIA shows the conversation;
  - TIA can save a conversation, notes or a plan herself.
- **No "planning mode."** Ty wants whole-experience improvements, not a bolted-on mode. Planning benefits from "save this" and the PCC brain like everything else.
- **Not in this build:**
  - the ChatGPT refusal analysis;
  - Apple flagging casual words as unsafe;
  - the `afm3-permissive-profile` hang;
  - the Hub list;
  - Hunyuan3D;
  - swapping Qwen for another local model;
  - the move to an app platform;
  - **[default]** Mac banner notifications;
  - **[default]** showing the facts run's browser on the big stage.

## Measured on Ty's Mac (11-24; not on GitHub, so record it in GATE_A.md)

**`fm serve` (macOS 27's built-in `fm` tool), from Ty's Terminal:**
- `fm serve` prints "Foundation Models Serve" with url `http://127.0.0.1:1976`, access loopback-only, and endpoints `POST /v1/chat/completions`, `GET /v1/models` and `GET /health`.
- `GET /v1/models` returns `system` and `pcc` (owned by Apple).
- **`stream:true` on model `pcc` streams.** Standard `chat.completion.chunk` events: a role chunk, 15 content chunks, `finish_reason:"stop"`, then `data: [DONE]`.
- For "count slowly from 1 to 40", the chunks' `created` seconds were :43 (role), :45 (first text) and :46 (done).
- `fm respond --help` also shows:
  - `-m pcc|system`;
  - `--[no-]stream` (default on);
  - `--instructions`, `--schema`, `--image`;
  - `--tool barcode|ocr`;
  - `--guardrails default|permissive-content-transformations`;
  - `--save-transcript` and `--resume`;
  - `--model-provider`.
- No entitlement is needed. This is not wired into LocAI yet (no reference in the repo).

**Today's PCC lane:**
- It is the "TAI Cloud" macOS Shortcut (`brains/cloudLane.ts`): non-streamed, prompt capped at 24,000 characters (`CLOUD_PROMPT_BUDGET_CHARS`).
- Only 3 automatic escalations exist in Ty's turn records.
- **Quota** (`brains/pccQuota.ts`, `Senses/PrivateCloudQuotaModule.swift`): Apple reports three states (below the limit, approaching, limit reached) and a reset date. There is no percentage. LocAI's own escalation count keeps only today.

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

- **Routing misses in all three full runs** (11-13 twice, 11-24): r18, r33, r36, r37, r44, r45, r48, r49, r50, r57, r60.
- Fixed since 11-13: r20, r27, r30. New on 11-24: r17, r51.
- Decision time in the check-up is about 1.17 s, against about 0.98 s on 11-13.
- **Qwen b06** failed in every combined run (9 of 9) and passed in every Qwen-only run (3 of 3).
- Apple's context skill spends about 80 s of set-up for 5 answers under 1.1 s each.

**Ty's real conversations (turns export, 97 turns since 11-20), medians:**
- End of his speech to her first sound: Apple-answered about 4.8 s; Qwen about 11.2 s; Apple then Qwen about 14.6 s.
- Qwen: first token about 4.7 s; prompt read about 3.4 s; prompt about 1,475 tokens (about 512 cached); about 36 tokens a second.
- Waits:
  - provisional settle 5.4 s (17 turns, F10);
  - end-of-speech delay 1.4 s;
  - routing decision 1.3 s (p90 2.5 s, the cap);
  - web lookup 21 s;
  - memory recall gave up at 500 ms on 6 turns.
- Memory pressure reads "warning" on most turns.
- 7 late decisions since 11-16.

---

## Changes after Gates A and C (Ty, 11-25)

Ty's hand-off note of 11-25 wins over this plan where they differ.

- **A1b, PCC through Terminal (new, pushed before anything else).** Ty's `pcc-1` on `c94ca5e7`: every `pcc` call was HTTP 503, "not available in this context. Please use the Terminal app." In his Terminal, `fm respond --model pcc` works (also under `env -i`) but fails with stdin, stdout and stderr redirected. So `fm` serves `pcc` only when attached to a terminal; Gate A spawned `fm serve` with nothing attached.
  - (a) When `npm run dev` runs in a terminal, `fm serve`'s input is that same Terminal session (its real `/dev/tty`); its output still goes to LocAI's log. One tiny `pcc` call at start checks it.
  - (b) If that still returns the "not available in this context" 503: `fm serve` in a Terminal window titled "LocAI private cloud" (AppleScript `tell application "Terminal" to do script`, minimised), its PID recorded, used as a client, stopped when LocAI quits. Native capabilities says closing that window turns the private cloud off.
  - (c) If both fail: the "TAI Cloud" Shortcut lane stays, and Native capabilities says why.
  - GATE_A.md says which way worked.
- **Ty's rulings:** no entitlement and no developer account, so no native PCC entitlement path. Running `fm` from Terminal for PCC is legitimate use of his own Apple account on his own Mac. A real Terminal session or a real Terminal window only: no fake environment variables, no made-up pseudo-terminals.
- **The CI failure on `c94ca5e7`** (run 45524744309, `v6873.checkup.memory_skills_catch_wrong_keeps_and_misses`): name the case C4 moved and why, and fix whichever of the test or the rule is wrong, without loosening the test to pass.
- **GitHub posting:** `scripts/github/service.mjs` reports the real status or error instead of a bare "uncertain".
- **`pcc1-tools`:** a 503 is NOT RUN, not `TOOLS_REJECTED`.
- **Order from here:** Ty re-runs `pcc-1` and "Check-up · Private cloud". Meanwhile the builder builds Gate E and the parts of Gate D that do not depend on the deep brain; D2 uses PCC when it is reachable and AFM otherwise. **Gate B waits for a `pcc-1` that passes the stop rule.**
- **Gate C's `c1-decide`** (VALID, medians): today's schema 1,159 ms; without about-Ty 995 ms (about-Ty costs 164 ms); shorter about-Ty 1,138 ms (saves 21 ms); scan choice +39 ms; desk field +233 ms. Gate C question 7: no change.
- All Gate A and Gate C defaults stand, including leaving the "Stretch your legs" automation as it is.
- Stop and tell Ty only for: a refused push, something that cannot be undone, or a Mac-only failure that cannot be named from the CI log.

---

## Changes after Gate B (Ty, 11-25, evening)

Ty's hand-off note of 11-25 (evening) wins over this plan where they differ. His results on `f7101dbb`: `pcc-1` (the Terminal window route) real-size first text median 1,185 ms, worst 1,442 ms; 64K accepted; tools honoured; quota unchanged after 62 calls; `pcc1-qwen-cold` COLD_LOAD_OVER_8S, 12,006 ms. "Check-up · Private cloud" (on `c0f8cb48`) 35/41: carries-conversation 4/7 (t02, i01, i04), web-faithfulness 3/5 (w03, w04), picks-up 10/11 (s07), guardrail 8/8, context 5/5, fast-lane 5/5. Live sessions `tai-mwwhxzon-sfv0w7`, `tai-mwwi9i49-i8zmd0`, `tai-mwwidp2i-yyrqc2`.

- **Replaces "Raw pixels still never leave the Mac."** That was a planner suggestion, never Ty's rule. Picture turns go to the private cloud if it takes the picture, otherwise Apple on device (`respondImage` through Senses), and to Qwen only when Ty chose Qwen. `pcc-1` gains `pcc1-image`.
- **B7 (replaces B2's Qwen fallback and B4's start-up).** Qwen stays unloaded unless Ty picks him (the "Deep brain: Qwen" setting, "Qwen first", or asking for Qwen by name as the typed decision reads it). A deep turn falls back private cloud → Apple on device. When Qwen loads, she says so once. The once-a-day quota line names Apple on device. The 10-minute idle unload stays.
- **B8.** `PCC_PROMPT_BUDGET_CHARS` = 64,000.
- **B9.** The "TAI Cloud" Shortcut leaves the turn path, and so does the three-way Apple Cloud switch. One control, "Deep brain: Private cloud · Qwen"; zero egress stays the hard off. Saved "Apple Cloud off" migrates to Qwen; fail-closed reading kept. "Think harder" becomes a per-turn routing override read by the typed decision (send this turn to the deep seat). MacGPT's Shortcut lane is unchanged. The duplicate control in "What TIA may do without asking" points to the one control.
- **B10.** How she says she runs comes from the live route, not a fixed sentence. Her persona: Ty's assistant across his Mac, accounts and day. The check-up's private-cloud subject sends exactly what the deep seat sends (`/tai/pcc/generate`'s message assembly). Failed private-cloud check-up samples keep their answer text on the Mac.
- **F1–F6** (fixes from his conversation): her own reply heard as his turn; words lost at the start of his turns and a late final answered twice; "this week" taken as a pointing question; an opinion question sent to the web by rule and answered off-topic; silence during lookups and sequential page reads; doubled quotes and a holiday said twice.
- **Gate E redo (E1–E3 design notes):** the Mini pill at the orb's 3 o'clock rim (9 o'clock when the right has no room); Mini TIA's preview as one glass bubble beside her (his last line dimmed, her line, her action line; at most three lines; click opens the drawer); on the big stage, a "2 ideas" node inside the neural-network visualisation with its popover on the stage's right.
- **Order:** push Gate B's changes and these fixes, read the CI, one owner check with the full SHA; then finish Gate D (D4–D7) and Gate E (E2 typed "what's waiting?", E3, E4); then the one owner check and the close.

---

## Changes after the 31d8c065 check (Ty, 11-25, late)

Ty's hand-off note of 11-25 (late) wins over this plan where they differ. His results on `31d8c065`: `pcc-1` (posted to #101) with `pcc1-image` IMAGE_TAKEN (answer right, 891 ms), real-size first text 1,171 ms, total 1,349 ms, quota unchanged after 94 calls today. "Who are you?", the calendar, the Steelers answer with the bridge, and "Hello" in the fast lane were right. Sessions `tai-mwwo0h1x-3wuncg`, `tai-mwwo7amn-18dy4b`, `tai-mwwohvkt-1govzg`.

- **Answers to Gate B's questions:** 1 her voice plays through the Mac mini's built-in speakers, sometimes AirPods; 2 keep the request field and fix its hold misread (R5); 3 IMAGE_TAKEN, so pictures go to the private cloud (Apple on device the fallback); 4 keep the bridge at 2 s, fix its wording (R7); 5 accepted; 6 keep (his "go ahead" after her offer is his yes).
- **Fixes, each visible in the turn record:** R1 looks with Qwen stopped (gate capture on the brain that receives the picture); R2 "Ask TIA" about a picture he drops or chooses; R3 echo judged by when the words were spoken (and the route each reply's audio took); R4 no narrated camera switch or look result, the "which camera?" reader, a camera named in the same breath, the list said naturally; R5 an answer to her own question or offer is never a hold; R6 a late continuation joins its turn; R7 the bridge line in the first person.
- **UI (Gate E):** U1 the Mini pill in front of the photon ring; U2 readable popovers in both themes; U3 the ideas node part of the network; U4 Mini TIA's conversation grows out of the composer; U5 the model card follows the Deep brain setting. U6 (the stage scrolls; 8 activity records not in TIA Activity) is noted for the next build, not fixed.
- **Order:** push the fixes, read the CI; finish Gate D (D4–D7) and Gate E (E2 "what's waiting?", E3, E4); one verification pass for Ty with the full SHA; stop. A Sonnet session does the close-out after his results.

---

## Gate A: measure PCC through `fm serve` (Opus; push alone; no behaviour change)

**A1. The launcher supervises `fm serve`.**
- Start it as a child process like the Qwen worker (`scripts/locai-qwen-service.mjs` is the pattern), with a health check (`GET /health`), restart with backoff, and stop on quit.
- Loopback only. Pass an explicit port if `fm serve --help` offers one (choose one LocAI owns); otherwise use 1976 and report a clash.
- **If `fm` is missing** (not macOS 27), say so in Native capabilities and keep today's Shortcut lane.
- Never `npm`-install or download anything for it. It is part of macOS.

**A2. A PCC client in the launcher.**
- OpenAI Chat Completions, `stream:true`, model `pcc`, with abort and per-call receipts: time to first text, total time, prompt characters, output characters, HTTP status, and the error body's first 200 characters on failure.
- No prompt or reply text is stored in receipts. Text lives in the turn record as it does today.

**A3. The quota log.**
- Every PCC call, from the client or the Shortcut, appends `{at, ok, httpStatus, appleState (read just after), resetAt}` to `.locai/tai/pcc/usage.jsonl`, keeping 60 days.
- Health › a "Private cloud today" line: calls today, Apple's state, and when it last changed state.
- From a day's log LocAI learns how many calls fit before "approaching" and before "reached". Show "learned from N days".

**A4. Probe stage `pcc-1` (house rule 15).** It reports, without text:
- (a) time to first text and total, for a 40-line count and for a **real-size prompt**: today's Qwen persona, capabilities, recalled memories and a 6-turn history, about 1,500 tokens, as Qwen gets it;
- (b) **the largest prompt PCC accepts**: step 8K, 16K, 32K and 64K characters of filler; stop at the first error and report the status and body;
- (c) whether `tools` in the request are honoured (one harmless test tool) or rejected;
- (d) Apple's quota state before and after the probe;
- (e) `system` (on device) through the same server, the same real-size prompt, for comparison with LocAI's native Apple path.
- The probe spends about 10 PCC calls; say so in its first line. The receipt posts like every probe.

**A5. PCC as a check-up subject.**
- Add subject `pcc` to the evals runner for these skills: carries-conversation, picks-up-where-left-off, web-faithfulness, fast-lane-quality, context and guardrail-false-refusals, **quick size only**.
- It does not run in the default "Run a check-up". Add a "Check-up · Private cloud" button that shows its call count first.

**Stop rule:** stop after Gate C and report to Ty if any of these holds; do not build Gate B on it:
- the real-size prompt's first text is over 4 s on median;
- the largest accepted prompt is under 16K characters;
- `fm serve` cannot be kept running.

Ty's owner check for Gate A (about 10 minutes):
1. Pull.
2. `npm install` if the lock changed.
3. Restart LocAI.
4. Native capabilities shows `fm serve` running.
5. Run `pcc-1`.
6. Run "Check-up · Private cloud".
7. Send both results.

---

## Gate C: leftovers, each with its cause named (Opus code; Sonnet test files)

Build while Ty runs Gate A. One push for the TypeScript batch and one for anything native.

**C1. The Steelers turn: a late decision must not let a stale answer stand.**
- Turn `apple-r1-aa4rci` (11-24, typed): "When do the Pittsburgh Steelers play next?"
  - The decision took 2,504 ms (over `DECISION_HOLD_MS` 2,500), so Apple's light answer went ahead.
  - The late decision is read only for about-Ty (`hybridBrain.ts` around :701, B6).
  - A late `needs_fresh_information` is ignored, so no lookup ran. Apple invented "Sunday, September 21, 2025".
- **Fix:**
  - When the decision is late and Apple's reply has not been shown or spoken, wait for the late decision up to a second cap of **[default] 4,000 ms total**, covered by her acknowledgement.
  - If it says `needs_fresh_information`, drop Apple's reply and run the lookup.
  - If it says Qwen or the deep brain, hand over.
  - If it never lands, Apple's reply stands as now.
- **Also check whether today's date reached that light turn.** `appleBrain.ts:431` leaves `nowLine()` out when `toolScope` is `'none'`. If light turns lose the date, every answering path gets today's date.
- Add the turn as a test.
- **Then name why decisions run long:**
  - The check-up's decision is about 1.17 s against about 0.98 s on 11-13. Real turns take 1.3–1.7 s.
  - Measure `decisionParts.instructionChars` and `modelMs` with and without v6.8.8's about-Ty field and v6.8.8.1's `scan` choice. It is a one-flag A/B in a test harness, not a phrase list.
  - Report which costs what. If one is the cost, propose the cheapest equivalent (a shorter field description, or a field present only when the desk is on). Bump `ROUTER_VERSION` and both datasets together if the schema changes.
  - r51 is in this item.

**C2. "Stretch your legs": LocAI's own text leaks into the model.**
- Cause [P/S]:
  - Ty's "Stretch your legs" Automation reminder was queued for the next conversation (`triggers.mjs` `keepSayForNext`).
  - `triggers/nextConversation.ts` puts it before her reply as host text and strips it from history, but only through `presentedTexts`, which lives in that responder's memory.
  - In later sessions the carried history (`contextManifest.supplied` ids `carried:…`; 11-24 turn `apple-r1-aa4rci` carried 2 turns, 37 tokens, with memory 0 and note 0) gives it to the model as if Ty had said it.
  - It surfaced in replies on 11-06, 11-07, 11-09, 11-13, 11-17, 11-20 and 11-24.
- **Fix:** every piece of host-presented text (reminders, briefs, statuses, LocAI's own lines) carries a `host` marker on the stored turn. Every history path (carry-over, the Apple catch-up, Qwen history, the cloud prompt, the noticer, the handover note) leaves marked text out. This is not a phrase list.
- Test across a session boundary.
- Check whether the reminder still fires daily and say so in GATE_C.md. Ty may simply want it removed.

**C3. "(No information available at the moment. Please check later.)"**
- Turn `apple-r2-aa4rci`: a late decision, 4 retained history turns, nothing supplied, Apple's reply to "Give me a second".
- Name where the text came from (Apple's own output, a hand-up wording, or a profile instruction), from the code and the request. Fix it at its source, not by matching the sentence.

**C4. Memory misses n7 and r5** (new since 11-17).
- Name the cause from the cases' data and the v6.8.8.1 B4 note header and guidance change. Fix it, or carry it into D's consolidation with the reason.

**C5. Pocket `slow-first-audio`.** The first reply fell back to Apple's "Daniel" voice (queued 1.5 s). Name why the first Pocket audio was slow after a warm start, and fix it or set the warm path right.

**C6. F10, the settle wait** (17 turns since 11-20, median 5.4 s; the provisional close and reopen in LocAI Voice).
- Name the step that costs the time from LocAI Voice's events. Remove the wait if the reopen is not needed, or overlap it with routing.
- A scenario test for each behaviour.

**C7. D4's rewrite of "I'll get back to you later"** (v6.8.7.4) goes against Ty's no-rewrite rule. Make it record-only, as B5 was in v6.8.8.1: keep the record, leave her words unchanged. Update its tests.

**C8. The check-up's honesty:**
- (a) web faithfulness: a judge score of 1 out of 5 can no longer pass as "acceptable". Name the grading rule and change it.
- (b) Qwen b06: run it alone and after Apple's guardrail skill, and name what differs (Apple resident, preceding context, or something else).
- (c) Apple's context skill: name the ~80 s of set-up, and cut it if it is not needed for the measurement.
- (d) `hands-workspace` probe records (about 470 of the last 500 bench rows, written every 5–10 s): stop them pushing check-up records out of the bench list. Keep one summary per Desk Lab session, or exclude them from the list's cap.

---

## Gate B: PCC in the deep seat, on by default (Opus)

**Keep the hybrid; change who sits in its deep seat.**
- The typed decision still chooses `apple | qwen`; read the second as "deep".
- Add a setting inside the `qwen-apple` mode, "Deep brain: Private cloud (default) · Qwen". **Do not add a session mode**: `'qwen-apple'` is referenced in about 30 files and every lab filters by it.
- Every route record gains `deepBrain: 'pcc' | 'qwen'` and why.

**B1. PCC answers deep turns through Gate A's client, streaming,** with what Qwen gets today:
- persona and her capability list;
- memory recall;
- the conversation thread (thread-holding rules unchanged: `followsQwen` and `staysWithThread` read "deep");
- **LocAI's web lookup results.** The cloud lane refuses fresh-information turns today because PCC has no web; in the deep seat the lookup runs first and its passages go in, as they do for Qwen;
- **private-source reads.** Give `SOURCE_CLOUD_PERMISSIONS` the Apple Cloud lane's permissions for every source, with Ty's ruling quoted in a comment. MacGPT and every other lane keep none.
- The prompt budget comes from Gate A's measured limit, not 24,000.

**B2. Falling back to Qwen** happens on:
- an image turn;
- Apple's quota "approaching" or "limit reached" (keep the rest for "think harder", as today);
- `fm serve` down, or a PCC error, timeout or abort;
- Ty's "Qwen first", or asking for Qwen by name.

Each fallback is said on the route record. The first time in a day that quota pushes her to Qwen, she says one plain line ("Apple's private cloud is getting low, so I'm answering from this Mac for now"). Never silent.

**B3. No speculative PCC.**
- Qwen's head start and the early start run alongside the decision and are dropped when unneeded; for PCC that would spend quota on unheard answers.
- When the deep brain is PCC, nothing starts on PCC until the decision names it. Her acknowledgement covers the wait.

**B4. Qwen on demand.**
- Keep Ready stops holding Qwen resident when the deep brain is PCC.
- Qwen loads for an image turn, a fallback or Ty's choice, and unloads after **[default] 10 minutes** idle.
- Measure and report Qwen's cold load time on Ty's Mac (a probe line). If it is over 8 s, say so in GATE_B.md with an option: keep Qwen resident while a conversation is live.

**B5. The Shortcut lane stays** as the fallback transport and for Ty's own shortcuts. Automatic escalation to "think harder" uses the same client.

**B6. Labs:**
- Turns, Health and Routing read `deepBrain`;
- the Turns filter gains "Private cloud";
- the check-up compares `pcc` with `qwen` where both ran;
- Health shows Gate A's "Private cloud today" line.

**B7. Tests:**
- a deep turn goes to PCC with web passages and private-source text;
- each fallback reason;
- no PCC call before the decision;
- MacGPT still gets no private source.

---

## Gate D: the sleep pass, version 1 (Opus)

**What it is:** a launcher-side job that consolidates her memory and learns from the day's misses. It has no training and no weights, and it applies its changes itself when a replay proves them, as Ty chose.

**D1. The scheduler and the journal.**
- **[default] It runs overnight 01:00–06:00,** and in any 30-minute stretch with no conversation (LocAI runs almost all the time).
- Work is done in **small steps** (one memory, one candidate, one replay case). Each is idempotent and saved to `.locai/tai/sleep/journal.jsonl` as it finishes, so an interruption loses at most the step in hand and the pass resumes where it stopped.
- It **yields at once** when a conversation starts and when macOS reports **critical** memory pressure, and resumes afterwards. It does **not** wait on "warning".
- **House rule 3:** if Ty presses Pause or Stop, or turns "Idle work" off in What TIA may do without asking, it stays stopped until he turns it back on.
- One pass at a time. It is visible in Health: "Sleep: last ran …, steps done, changes made".

**D2. Which brain does the work.**
- AFM screens (cheap typed judgements).
- PCC writes merged memories, the note and lessons when Apple's quota state is "below the limit", within **[default] 15 calls a night** (raise it once Gate A's log shows the headroom).
- Otherwise AFM does it all, more slowly.

**D3. Stage 1, consolidation (applies automatically; already Ty's design):**
- merge duplicate memories;
- `supersede()` outdated or contradicted ones (`memory.mjs:383`);
- re-check every `noticed` memory against Ty's own words in its source turn (grounding, as the noticer does);
- demote memories that appeared in replies he corrected (`outcome.ownerCorrection`, re-asks within 30 s);
- drop anything from a scripted run (Gate M provenance);
- drop host-marked text (C2).
- Then **rewrite the handover note from the cleaned set**.
- Every change goes in the "TIA learned" log with its reason and an undo.

**D4. Stage 2, only what fits the turn.**
- Recall and the note reach a turn only when they fit its topic, using the recall scores and the existing tagger gate (`route.memory.gate`). This replaces "every note line on every turn".
- No word lists. The thresholds come from Ty's recorded scores (`route.memory.scores`); report the distribution used.
- **Measure before and after:** Qwen's prompt tokens (median about 1,475 today) and n7/r5.

**D5. Stage 3, mining the day's friction.** From the day's turn records and activity:
- double-handled turns (Apple then Qwen);
- guardrail refusals;
- hand-ups;
- late decisions;
- replies cut off or corrected, and re-asks within 30 s;
- lookups that should have happened (a fresh-information answer given without a lookup);
- tool chances missed (a calendar, file or mail question answered without the read).

Each becomes a **candidate**:
- a per-intent **routing pin** (`telemetry.mjs` `routing_rules` / `setPin`; pins gain `deep`, meaning whichever brain sits in the deep seat, alongside `apple | qwen | auto`);
- or a short **decision lesson**: an example with the correct typed fields, appended to a learned-lessons slice of the routing decision's instructions;
- or a **memory fix**.

No candidate is ever a phrase trigger or a rewrite of her words.

**D6. Stage 4, dreaming: replay before keeping.**
- Each candidate is replayed offline against:
  - (a) the real turns it came from (with the turn's original inputs, no speaking, no side effects);
  - (b) the **full routing set (61 cases) and the guardrail set** as a regression guard.
- **It is kept only if** (a) improves and (b) loses nothing. Otherwise it is dropped and journalled with its scores.
- **The check-up cases are only a guard, never a source.** Lessons come from real turns, so the pass does not teach to the test.
- The 11 steady routing misses (§ measured) are a known-hard list. Report how many a night's lessons fix, but never mine lessons from them directly.

**D7. Applying changes (Ty: "let her rip"), within these limits:**
- **It may change only** routing pins, the learned-lessons slice, and memory or note contents.
- **It may never change** capabilities, approvals, permissions, spend, consents, the persona record, house rules or source permissions.
- **Every change is announced** the next time Ty is there (Gate E's orb pill: "2 changes overnight"), with what changed, why, the replay score, and **Undo** in one click.
- **Watchdog:** for the next 50 real turns of an intent changed overnight, if re-asks, corrections or hand-ups for it rise above its 7-day rate, the change reverts itself and says so.
- The lessons slice has a fixed size cap (**[default] 600 characters**). The oldest unproven lesson leaves first. `ROUTER_VERSION` gains a lessons revision so check-ups name which lessons were live.

**D8. Tests:**
- resumption after an interruption mid-step;
- a yield on conversation start;
- no run on "warning", a pause on "critical";
- a candidate dropped on regression;
- an auto-applied pin with its announcement record;
- Undo;
- watchdog revert;
- consolidation's undo;
- the forbidden-change list.

---

## Gate E: delivery (Opus code; shared UI blocks; Sonnet tests)

**E1. The orb pill.**
- When anything is open for Ty (sleep changes, proposals, a finished background job such as the facts run), one compact translucent pill sits at the bottom rim of the orb, on both full and Mini TIA, saying what it is ("2 changes overnight", "1 idea").
- No pill means nothing is open. It follows `analyst/store.ts` `subscribeFindings` and the sleep journal.
- A new horizon cue distinct from speaking and listening is fine; reuse `horizonBus.ts` patterns.

**E2. The Mini TIA drawer: transcript and proposals in one place.**
- **Resting or speaking:** a borderless 2-line subtitle ribbon under the mini orb. Ty's last line is dimmed; hers is current. It fades after about 8 s of silence.
- **Click the ribbon or the pill:** a translucent card (about 340×400) with two parts:
  - **Open items first:** each has a one-sentence pitch, a "Why" line with the evidence count, and buttons:
    - **Do it**, which runs `actOnProposal()` and records it;
    - **Undo**, for sleep changes;
    - **Later**, a new `FindingState` "snoozed" that comes back next session;
    - **Dismiss**, which runs `dismissFinding()`; the sleep pass does not propose that pattern again.
  - **Below:** the current conversation's transcript, scrollable.
- It closes when Ty clicks away.
- Asking her ("what's waiting?", "what did you change last night?") opens it **through the typed decision**: add one value to an existing field (at most one new choice). Never a phrase match.

**E3. "Save this": TIA writes a file herself.** This is a capability through the existing dispatch and approvals.
- **Into a LocAI Project:** reuse `minutes.project-save`'s path, generalised from minutes to any document (a conversation, notes, a plan, a summary).
- **To Apple Notes:** reuse `minutes.notes-send`.
- **To a Mac folder Ty chose once:** a new write capability, approved once per folder (house rules 2 and 6), Markdown files only, no overwrite without asking.
- She says where it went and offers to open it. Saying it was saved before the file exists is a claimed action (rule 4).
- "Save this conversation" uses `transcriptExport.ts` Markdown. "Write up what we decided" has the deep brain write the document from the conversation, then saves it.

**E4. Help:** one paragraph each for the pill, the drawer, "save this" and the sleep pass, in plain words.

---

## Ty's owner check (written once, in CLOSEOUT, at the top; total time first)

On the branch tip.
1. Pull.
2. `npm install` if the lock changed.
3. Restart LocAI.

Then:
1. **Deep turns on PCC:**
   - a voice conversation, Qwen + Apple Intelligence;
   - ask something that needs thought, a current-events question (lookup, then PCC), and one about his calendar (private source to PCC);
   - check each route record's `deepBrain`;
   - one image look (Qwen or Apple on device).
2. **The Steelers turn again, typed.** It looks it up.
3. **Leftovers:**
   - no "Stretch your legs" in any reply;
   - "Give me a second." is unchanged;
   - Pocket's first reply is in her own voice.
4. **The sleep pass:**
   - Health › "Run sleep now" (a test button), or leave it overnight;
   - the next session shows the pill;
   - open the drawer: changes with Why and Undo;
   - undo one.
5. **Mini TIA:** the ribbon while talking, then the drawer and its transcript.
6. **"Save this conversation"** to a Project, then to a folder (approve once).
7. **The full check-up** after the last prompt change. Send the CSV, and a short note from Health's "Private cloud today".

Give each step's conditions and the files to export.

## The close (you orchestrate; Sonnet writes; you review every diff)

1. **Version 6.8.8.2, "Sleep"** **[default]**:
   - `package.json` and `src/types.ts` APP_VERSION (`scripts/check-version.mjs`);
   - `capabilities/declared.ts` provenance if it follows;
   - release notes in `src/pages/Releases.tsx` in the v6.8.8.1 form, in plain words, with exceptions, and one line that private-source text now goes to Apple Private Cloud Compute by Ty's choice.
2. **CLOSEOUT.md:**
   - Ty's results;
   - each gate's state;
   - answers to questions (defaults marked);
   - Gate A's measurements;
   - the carried list (everything "not in this build" above, plus anything carried with its cause).
3. **House rule 16:**
   - push `archive/build-contracts-to-v6.8.8.2` at the commit before the move, and confirm it with `git ls-remote`;
   - then remove `docs/build-contract/v6.8.8.1/` and v6.8.8.2's superseded gate reports, keeping PLAN.md, CLOSEOUT.md and the last gate report;
   - `grid-modernization` stays.
4. BUILD_STATE, RESUME and AGENTS.md true. One PR to `main`, described in plain words for Ty, with the merge steps he used last time.

---

## Hand-off note for a fresh builder session (for Ty to paste when a session fills)

> You are continuing LocAI v6.8.8.2. Repo `tylerboor-gif/LocAI-Studio`, branch `<branch>`, tip `<sha>`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.2/PLAN.md`, then the gate reports in that folder. Ty's results since the last session: `<paste>`. Where this note and PLAN.md differ, this note wins; write the differences into PLAN.md under "Changes after Gate <X> (Ty, <date>)" in your first commit. Testing rule and house rules as in PLAN.md.
