# v6.8.8 Block U, part 4 (U4): current facts reach the web - report

**Gate.** Gate U4: current facts reach the web. Builder: Fable. Branch `claude/zealous-lamport-joay5y`. Base commit `dc5be44f55b803c2d482160bd6067b871d50d604`.
**Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance.

## Evidence

Ty's Mac, session `tai-mwpp0xbt`, on `dc5be44f`. Numbers and codes only.
- "Has Apple released a new MacBook this month?" after a Qwen answer: route "follow-up", no decision, no web. Qwen said no and added an unrelated memory.
- "What's the capital of Australia?": Apple replied with the sentinel. Qwen answered correctly 5.8 s after the reply began.
- `light-facts`: the fact was right 0 of 5 under the old header and 0 of 5 under the new. The current question was handed up 5 of 5 under both. The header was not the cause.
- The violin answer ended ", right?".

## Causes and what changed

### Item 1: a current fact never reached the web
- Cause confirmed in code: `hybridBrain.ts` ran `context.freshLookup` only when the typed decision set `needsFreshInformation`. The follow-up rule, the remark rule and the light pre-screen skip the decision. Neither model could ask for a lookup.
- Fix: a second typed hand-up, `CURRENT_FACTS_SENTINEL` = `NEEDS_WEB` (`router/conversation.ts`).
- Apple: `createReplyGate` in `appleAnswer` now also catches it (`currentFacts: true`). Nothing is shown or spoken. `lookUpForHandUp('apple')` calls the existing `context.freshLookup({ needsFreshInformation: true })` under the existing 'web-lookup' wait, and that answer is the turn's answer. If it returns null (web pages off, nothing to look up, or no lookup on this turn), Qwen answers as a hand-up always did, and is not offered the hand-up again.
- Qwen: `QWEN_CURRENT_FACTS_LINE` rides the turn note (`qwenTurnNote({ currentFacts })`, through the new context flag `currentFactsExit`). It never goes in the fixed or slow layer. It goes only on a turn LocAI could still look up: a lookup exists, no host read, no picture, not a calendar turn, and the lookup has not already run empty this turn.
- His reply passes a gate with `only: 'hand-ups'`. It holds the first characters only while they could still become the hand-up word (at most 13 characters), releases the moment they cannot, and judges nothing else. So no non-answer rule was added to Qwen's plain turns. Where the private-cloud gate already held his reply, that gate also catches the hand-up.
- When Qwen hands up and the lookup returns null, Qwen is asked once more without the line and that answer stands.
- No word list. No extra model call on the path that works. No change to which turns await the decision.
- Route record: `nonAnswer: { by, kind: 'current-facts' }`, and a new `handUp: { by: 'apple' | 'qwen', why: 'current-facts', web: 'answered' | 'none' | 'not-offered' }` (`sessionProtocol.ts`).

### Item 2: Apple handed up a plain fact
Cause unproven. The probe part measures it.
- Suspect: `APPLE_EXIT_LINE`, widened in U2 with "or current or online facts". Apple's model may read it as "hand up any fact".
- Old line, kept as `APPLE_EXIT_LINE_BEFORE_U4`: "If a good answer needs more than a sentence or two of reasoning, or current or online facts, reply with exactly PASS_TO_QWEN and nothing else. If the owner's message is a complete question, answer it; do not ask what they mean."
- New line, `APPLE_EXIT_LINE`: "If a good answer needs more than a sentence or two of reasoning, reply with only PASS_TO_QWEN; if it needs current or online facts, with only NEEDS_WEB. If the owner's message is a complete question, answer it; do not ask what they mean."
- The plain hand-up is for reasoning only. The typed one is for current facts. The line is 237 characters against 227.
- It does not also say "answer a plain fact yourself". The proof `v6874.g1.light_turn_tool_less_session_caught_up_and_warm` (`tests/live-session/v687-working-mode.ts`) requires a light turn's prompt to be shorter than a full one, and its margin was 13 characters. A first, longer wording (338 characters) failed it and was shortened. The test was not changed.
- The proof is probe part `light-facts`: three questions, five times each, under the old line and the new one, 30 asks, each in its own Apple session (see `docs/PROBE_KIT.md`).
- `APPLE_EXIT_LINE_BEFORE_U4` is sent by nothing in the app. It exists so the probe can ask under it.

### Item 3: ", right?" on an unrelated answer
- Cause confirmed: `memory/packer.ts` `CONFIRM_NOTE` gave a phrase to paste ('like "…, right?"'). Qwen pasted it onto an unrelated answer.
- The note is now: "(you picked this up from conversation and have not checked it. Only when your answer rests on this note, check it with the owner once, briefly, in your own words. When your answer is about anything else, leave this note out and ask nothing about it.)"
- No phrase to copy. It applies only when the answer rests on that note. Which memory gets the note (`withMemory.ts` `confirmId`) is unchanged.

## What was compiled where

- TypeScript typecheck and build ran in the Linux container.
- No Swift changed.

## Tests that changed and why

No test was weakened.
- `tests/live-session/v688-u3-turns.ts`, proof `v688.u3.the_compact_memory_header_says_what_the_notes_are_for`: its last lines compared the probe's old-header and new-header prompts. The probe no longer has that comparison, so the proof now checks that the probe's prompts carry the compact header and the hand-up line. Every assertion about the headers themselves is unchanged.
- `scripts/probe/talk-1.test.mjs`: the `light-facts` test is rewritten for the new counts and codes. Same checks: verdicts, numbers only, no answer or memory text, sessions closed.
- New: `tests/live-session/v688-u4-web.ts`, 5 proofs, registered in `V688_REGRESSIONS`:
  - `v688.u4.apples_typed_hand_up_is_looked_up_and_that_answer_is_the_turns`
  - `v688.u4.a_follow_up_qwen_hands_up_is_looked_up_without_a_routing_decision`
  - `v688.u4.qwens_line_rides_the_turn_only_where_locai_could_look_it_up`
  - `v688.u4.the_hand_up_line_gives_each_kind_its_own_exit`
  - `v688.u4.the_confirm_note_gives_no_phrase_to_copy_and_applies_only_to_its_own_note`

## Test results

- Typecheck and build: clean (both run inside the boot check's build).
- Boot check (`node scripts/boot-check.mjs`, run by the pre-push lane): **BOOT CHECK PASS**.
- Pre-push quick lane (`npm run test:quick -- --pre-push --base dc5be44f`): **PRE-PUSH PASS**: the boot check and 93 test files, 7 NOT RUN (needs macOS: no Swift toolchain in the container). 51 test files were left to the push (sandbox-ci runs them). `suites.ts` is REGISTERED (one test added to a regression list). This is the pre-push verdict only.
- `node scripts/preflight.mjs`: reports two undeclared claims, `v688.p0.picture_exchange` (`tests/live-session/v688-p0-picture-exchange.ts`) and `v688.p0.workbench_and_today` (`tests/mounted-ui/v688-p0-workbench-today.tsx`). Both were already there on `dc5be44f`, before any U4 change, and neither file is part of this gate. Nothing of U4's is reported.
- The first run of `tests/live-session/v687-working-mode.ts` failed on the longer hand-up line (item 2, above). The line was shortened; the test was not changed and passes.
- Not run here: the milestone grid, anything on Ty's Mac. The sandbox CI verdict for this push was not waited for.
- Run directly, all passing: `v688-u4-web`, `v688-u3-turns`, `v688-u2-turns`, `v6873-conversation`, `v687-working-mode`, `tai-persona-registry`, `v6874-floor-routing`, `v6874-prompt-layers`, `v6873-memory-tiers`, `v6871-web-lookup`, `v6862-gate-s-r2`, `v6862-gate-s-r4`, `v6873-desk-routing`; and `scripts/probe/talk-1.test.mjs` with `scripts/probe/probe.test.mjs` (128 node tests).
- Not run here: anything on Ty's Mac. The milestone grid was not dispatched.

## Limits and things to know

- With web pages off, a current question Qwen hands up costs one short extra Qwen call: the hand-up, then the answer without the line.
- The typed hand-up word is caught anywhere in a reply, as the plain one is.
- Apple's line is one constant, so Apple may also use the typed hand-up on a turn with no lookup (a host read, or an answer from web pages itself). It is then treated as a plain hand-up and Qwen answers. This is recorded as web 'not-offered'.
- While a heavy job runs, a typed hand-up gets the "still working" line, like a plain one. No lookup.
- After a hand-up lookup the thread is recorded as answered by the brain the route chose, as the decision's lookup already did.
- Probe part `talk` (`talk-lib.mjs`, not touched in this gate; K2 owns it) sets `t2HandedUp` only for the plain sentinel. A typed hand-up shows as `t2Web` true instead.
- Qwen's line costs about 190 characters on each of his turns that LocAI could look up.
- `light-facts` takes 30 asks now. Its timeout is raised from 420 s to 600 s.

## Questions for Ty

1. Web pages off: keep the extra short Qwen call, or should LocAI check the switch first and not offer Qwen the hand-up (one launcher read per Qwen turn)?
2. If `light-facts` says `FACT_RIGHT_UNDER_BOTH_LINES`, or the plain fact is still handed up under the new line, the line was not the cause. The next step would be adding "answer a plain fact yourself", which needs room the light prompt does not have today.

## Checkpoint U4

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI.
3. Turn web pages on: Hub › Test Lab › What TAI can do › Discover capabilities › Reminders and Mail › Let TAI open, search and read web pages.
4. Terminal, LocAI-Studio folder: `npm run probe -- --stage talk-1 --sha <tip>`

No spend.
