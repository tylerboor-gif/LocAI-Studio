# v6.8.8 Block U, part 2 (U2): how TAI takes and answers a turn - report

**Gate.** U2: how TAI takes and answers a turn. Builder: Fable. Branch `claude/zealous-lamport-joay5y`. Base commit `ee327c9f`. First commit of the session `0ddcb8af` (docs only: the locked plan as Ty attached it; it differs from the old copy only in the voices section).
**Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Every timing marked "expected" is read from code, not measured.

## Causes

- **A. Confirmed.** `appleSpeechAdapter.ts` `onFinal`, late-revision branch (K1): once the reply had begun, `wordsBeyond(answeredText, text)` was sent as a new turn `<id>-l<n>` carrying only the new words. Nothing joined it.
- **B. Confirmed.** `router/conversation.ts` `followUpKind` returned `'remark'` for the fragment (a test asserts `followUpKind('GPT 6.2 that came out this week') === 'remark'`). `hybridBrain.ts` sent a remark to Apple on LocAI's rule, with no decision and no search.
- **C. Confirmed.** `hybridBrain.ts`, Gate 8 block: with the Hub's engine registered, every unrecognised turn awaited the decision, switch on or off.
- **D. Confirmed.** `hybridBrain.ts` asked the desk decision only when `preScreen(...).flagged`. Also found: with the Desk Lab live, `pointingAsk.ts` does not ask its clarifying question (it returns early when `desk.fact()` is non-null). So the clarifying question Ty got with the Desk Lab live and nothing indicated did not come from that rule. It can only have come from a model's own reply, or from a moment when TAI's "see the desk" switch was off (then `fact()` is null and the Desk-Lab-off rule applies). Not verifiable from Linux.
- **E. Confirmed, and wider than named.** `persona.ts` truthfulness quoted the word ('and "confirmed" only if LocAI verified it'). That line reaches Qwen only (full rendering). Apple's compact persona does not carry the truthfulness line, but it carried the same quoted word in a capability fact: `capabilities/personaFacts.ts` `lc.truth` ('Say "confirmed" only when LocAI verified it.'). Both are reworded. The transcript's "Confirmed." was Apple's reply, so `lc.truth` is the source for that one.
- **F. Confirmed.** Nothing in either persona said voice and conversation style are settings.
- **G. Confirmed.** `bridge.ts` announce lines and `taiHub.ts` `goIfAllowed` said the name, then `whereJob(name)`, which repeats the name.
- **H. Confirmed.** `taiHub.ts` `taiHubView`: the branch for phase draft/team with no `planFailure` said "needs setting up" for whatever reached it.

## What changed

### Item 1: a turn that continues the one before it
- `responder.ts`: new context field `continues?: { turnId, joined }`.
- `appleSpeechAdapter.ts`: the K1 new turn carries `continues` (`joined` is the whole recognised sentence). The turn's own text stays the new words, so the host rules before the brain (navigation, shortcuts, scribe, jobs and so on) never see the earlier words twice.
- It is set only while a model's plain answer to the earlier words was under way (`noteAnswerRoute`). If LocAI itself acted or said something for them (a Hub job started, an object named, a refusal), or the route shows a look, a calendar read, a file search, a web lookup or a tool call, the later words stay a turn of their own as before. Judging the joined sentence there could do the action twice.
- `hybridBrain.ts`: a continued turn is judged, routed and answered as the joined sentence. The route fact `joined: true` is recorded (`sessionProtocol.ts` `TaiTurnRoute.joined`).
- `browser/webLookup.ts`: the explicit-search, news and fresh-information checks read the joined sentence.
- `qwenResponder.ts` and `brains/appleBrain.ts`: answer the joined sentence, with one line (`conversation.ts` `CONTINUED_TURN_LINE`) saying the message is the whole of what was said and not to repeat what was already said.
- 1b and 1c, `conversation.ts` `staysWithThread`: after a turn Qwen (or the cloud) answered, a turn takes the light lane only when it is plainly a remark, read from state. It is not a continuation, the reply before it was heard to its end (not interrupted or cancelled), and that reply was not a question to Ty. `followUpKind`'s word list is unchanged.
- 1b, `APPLE_EXIT_LINE` (Apple's per-turn hand-up line) now reads: "If a good answer needs more than a sentence or two of reasoning, or current or online facts, reply with exactly PASS_TO_QWEN and nothing else. ..." It was: "...more than a sentence or two of explanation or reasoning, reply...". Apple's model is sent this line on every ordinary Apple turn. Its effect on how often Apple hands up is not measured; the talk probe's turn 2 reads it.
- A decision already taken for a turn (the desk's, the Hub's) is honoured by the light lane: needs-fresh or Qwen wins.
- **Limit.** After a follow-up goes to Qwen by LocAI's rule there is still no typed decision, so the decision triggers no web lookup. A lookup happens when `webLookup.ts`'s own rules match the joined sentence (explicit search, a news or release question) or the turn has one of `router.ts` `FRESH_WORDS`. Not changed in this gate.
- **Not built, measured instead.** A second way a question gets split (LocAI Voice closes the turn at the pause and the rest arrives as a new turn id, not as a late revision) is not joined. The probe reports `unheardReplaced` and `t1Pieces` so the planner can see which path Ty's pause takes.
- Only the Qwen + Apple brain records the route facts the join needs. The Qwen-only and Apple-only modes behave as before.

### Items 2 and 3: which turns wait (one rule, in the `hybridBrain.ts` header)
A turn LocAI's own rules have not recognised waits for the typed decision when the state gives the decision something only it can settle: (1) the Desk Lab is live and Ty lets TAI see it; (2) the Hub is in play: its switch is on, or a job TAI started is still alive (not accepted, rejected or stopped). Otherwise the flow is the one before Gate 8.
- `seam.ts` `HubFact.inPlay`; `taiHub.ts` `hubFactLine` sets it.
- While the decision is out, the brain most likely to answer starts unheard: Apple for a turn the pre-screen calls light, in both arrangements (before: only in "parallel"; the shipped default is "prescreen"); Qwen's head start for a flagged turn (not with the desk live). It is kept only if the decision says reply and names that brain.
- One decision per turn, used by the desk look, the Hub and who answers. The decision begun on the partial transcript is adopted only if it was asked with the same desk and Hub facts.
- 2a: with the switch off and no live job, a build request is an ordinary turn: no decision about the Hub, nothing started, and the line "The Hub is switched off in What TAI can do." is not said. With the switch off and a job alive the decision is still taken and the refusal line is still said. The guard itself (`taiHub.ts` `hubGuard`, the dispatcher) still refuses everything with that sentence.
- Desk: a speculative picture is taken alongside the decision only while something is indicated. With nothing indicated, every turn would photograph the whole desk.
- 3a (planner's addendum, Ty, 2026-11-20): a hand holding something counts as indicated. `deskSense.ts` `holding()` and `DeskFact.holding`; `deskWatch.ts` reads the capture's `following` (LocAI Senses' `held` status as the stage keeps it). A demonstrative then means that thing: a look at once, no decision, no question. The look uses the newest view the capture has kept (`deskLook.ts` `heldView`, wired in `DeskLab.tsx`). Before any view is kept TAI says "I don't have a view of what you're holding yet. Keep holding it up to the camera until a view is kept, then ask again." The decision's desk fact says "The owner is holding something up to the camera." instead of "not pointing at or holding".
- **Limit.** LocAI Senses reports `held` only while a capture from the hand is on (`HandPoseModule.swift` attaches it only when its capture tracker exists). With no capture on, nothing tells LocAI a hand holds something, and LocAI Senses was out of scope. So holding a thing up without a capture running still goes to the desk decision (addendum b), which can only offer a look at the whole desk. Making "held" known outside a capture is a LocAI Senses change for the planner to brief.
- 3c: the clarifying question with the Desk Lab off (`pointingAsk.ts`) is untouched.
- `DeskLab.tsx`: one dependency line for DeskLooks (`heldView`) and the `indicatedHow` line. No capture or gesture code changed. `deskWatch.ts`: one read-only line.

### Item 4: the persona
See "Qwen's fixed prompt changed" below.

### Item 5: short spoken Hub updates (`taiHub.ts` `spoken`, `bridge.ts`)
Said aloud now. The row on Today keeps the full line with the path.
- Plan waiting: "The plan for "<name>" is ready. It costs about $X. <why> It's waiting on you to press Go, in the Hub."
- Result: "The crew has a result for "<name>". It's waiting on you to accept it or send it back, in the Hub."
- Nothing put up: "The crew has gone through its tasks for "<name>", and nothing was put up for you to accept. It's waiting on you to look at, in the Hub."
- Planning stopped: "About "<name>": planning stopped, and nothing was built. The Hub says: <first sentence of the Hub's reason> It's waiting on you in the Hub."
- Unchanged (already one name, no path): the relayed question, "I answered from what you said earlier", "I've started the crew on it".

### Item 6: the view's last branches (`taiHub.ts` `taiHubView`)
These states reached "needs setting up". Each now says:
1. The job cannot be planned as it stands (no goal, no crew, or a crew member with no model): "Waiting on you: the job needs <a goal | a crew | a model for each crew member> before it can be planned." Said aloud.
2. A plan that was approved and the crew is not working (LocAI restarted mid-run, or a run ended between tasks): "Not running: it has a plan and the crew is not working (N of M tasks done)." Row only, never said aloud.
3. No plan and nobody planning. This is the moment just after Ty answers a Lead's question (GATE_0 item 7, "same shape, not fixed") and a job whose planning a restart cut off: "Not planned yet: it has no plan, and the Lead is not planning it right now." Row only, never said aloud.
- Last branch (any other phase the Hub reports): "Not running: the Hub shows it as "<the Hub's word>"." It no longer says "Waiting on you" or "held".

### Item 7: probe stage `talk-1`
`npm run probe -- --stage talk-1 --sha <tip>`: `kit-self-check`, `locai-launcher`, `talk`, `desk2-what-is-this`, `desk2-where-to-start` (the last two unchanged, moved from `desk-2` by D2).
- `talk` (`scripts/probe/probes/talk-lib.mjs`, `talk.mjs`; test `scripts/probe/talk-1.test.mjs`): one question with eight numbered one-line steps and one y. Ty says: "What is the difference between" [two-second pause] "a violin and a viola?"; "Has Apple released a new MacBook this month?"; "Nice, I like that."; two minutes of silence; "What is the capital of Australia?".
- Per turn t1 to t4 it reports Found, ByApple, ByQwen, ByAppleThenQwen, ByLocai, RuleLight, RuleFollowUp, Decided, Joined, Web, RoutingWaitMs, FirstSoundMs. Also `turns`, `scripted`, `t1Pieces`, `t1NewTurn`, `t1Restarted`, `t1OneTurn`, `t1SecondHalfAlone`, `t1SecondHalfOnLightLane`, `t2HandedUp`, `unheardReplaced`, `routingWaitWorstMs`, `t4QuietBeforeSec`, `rereadLastRun`.
- Pass: `PAUSED_QUESTION_JOINED`, `PAUSED_QUESTION_RESTARTED_WITH_THE_WHOLE_SENTENCE`, `PAUSED_QUESTION_HEARD_AS_ONE_TURN`, `PAUSED_QUESTION_ANSWERED_WHOLE`. Fail: `PAUSED_QUESTION_NOT_FOUND`, `SECOND_HALF_ANSWERED_AS_A_REMARK`, `SECOND_HALF_NOT_JOINED`, `CURRENT_QUESTION_ANSWERED_BY_THE_LIGHT_LANE`, `SOME_SENTENCES_NOT_FOUND`. Not run: `NO_SCRIPTED_TURNS_FOUND`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`.
- Items 5 and 6 are heard on the next Hub job Ty runs for his own reasons. He is not asked to run one.

## The wait, before and after

Measured before (Ty's Mac, from GATE_8 and GATE_0 item 9): the routing decision took 2.0 to 2.3 s per unrecognised turn (2,306 ms on 2026-11-19). First sound was about 3.5 s with the switch off and 7.4 to 8.7 s with it on. An earlier measurement: Apple's light first words came in 434 ms alone. The "After" column is expected from code, not measured.

| Case | Before | After (expected, not measured) |
|---|---|---|
| Hub off, no live job, Desk Lab off, light turn | waits 2.0-2.3 s | no decision: 0 ms routing wait |
| same, a turn the pre-screen flags | waits 2.0-2.3 s | still takes the decision (as before Gate 8), Qwen reading alongside |
| same, a follow-up after Qwen answered | waits 2.0-2.3 s | no decision (LocAI's follow-up rule): 0 ms |
| Hub on (or a live job), light turn | waits 2.0-2.3 s, Apple starts after it (default arrangement) | waits the same 2.0-2.3 s, Apple's answer already under way when it lands |
| Hub on, flagged turn | waits 2.0-2.3 s | the same |
| Desk Lab on, a demonstrative while pointing or holding | 0 ms | 0 ms |
| Desk Lab on, any other unrecognised light turn | 0 ms, and no look | waits one decision (about 2.0-2.3 s by the same measurement), Apple alongside |
| Desk Lab on, flagged turn | waits one decision | the same |
| Desk Lab off | as rows 1 to 5 | unchanged by item 3 |

With the Desk Lab on, a light turn that is not about the desk now costs about one decision more than before. With it off, nothing is added. Probe part `talk` reports the routing wait and first sound per turn (Desk Lab off); the two desk parts run with it on.

## Qwen's fixed prompt changed

Item 4. Qwen's fixed prompt changed, so the planner will ask Ty for a check-up run.
- `persona.ts` truthfulness. The sentence 'Say an action happened only if LocAI reports it ran, and "confirmed" only if LocAI verified it; if it could not confirm, say so.' is now two: "Say an action ran or was checked only if LocAI reports it; else say so. You never change your voice or style: the owner does in TAI’s settings."
- Why so short: Qwen's fixed prompt is held under 3,000 characters, and 3,400 with the owner's preferences (`tests/live-session/v6874-prompt-layers.ts`). It had 16 characters to spare. The first, longer wording broke that bound, so both rules were fitted into the room of the sentence they replace. The bound was not raised. The line does not spell out "say where they are if asked"; it names where (TAI’s settings).
- `personaFacts.ts` `lc.truth` (Apple): "Say something was checked only when LocAI checked it. Your voice and conversation style are the owner's settings in TAI's settings; never say you changed them."
- Both change the persona hash, so Qwen's warm prompt and Apple's sessions are re-read once.

## Tests that changed and why

No test was weakened.
- `tests/live-session/v6875-gate8-router.ts`, proof `v6875.gate8.switch_off_a_short_request_is_still_refused_from_the_decision`: it expected a short build request with the switch off to be refused with HUB_OFF from a decision. Ty's decision 2a reverses that: it is now an ordinary turn, nothing started, no decision about the Hub (and none at all in prescreen). `refusedWhileOff` goes 2 to 0. The switch-on half of the proof is kept. The brief named `v6875-gate8.ts` and `v6862-dispatch.ts` for this; they pin the guard and the dispatcher, which still refuse, and needed no change for 2a.
- `tests/hub-execution/v6875-gate8.ts`: three expected strings changed to the new spoken wording (item 5), nothing else. The third is inside the proof already in `KNOWN_FAILING` (planning limit, carried to the later Hub build), which still fails at the same earlier step, so that string is exercised by the new `v688-u2-turns.ts` instead.
- `tests/live-session/v6862-persona-truth.ts`: two expected sentences changed to the reworded truthfulness line and Apple's fact (item 4).
- `tests/live-session/v6874-floor-routing.ts`, proof `v6874.d1.follow_up_rule_skips_the_typed_decision`: the follow-up before the remark is asked without its question mark ("Why is that, exactly"), because this rig's Qwen echoes the turn and a reply that is a question now makes the next words Ty's answer (item 1b). Assertions added for that new rule.
- `tests/live-session/v6874-floor.ts`: the scripted responder can report a route; new proof `v688.u2.words_after_reply_began_say_which_turn_they_continue`. Existing proofs unchanged.
- `src/utils/bench/suites.ts` `KNOWN_FAILING`: `tests/live-session/v6873-desk-routing.ts` removed (it passes, unchanged).
- New: `tests/live-session/v688-u2-turns.ts` (8 proofs, registered in `V688_REGRESSIONS`) and `scripts/probe/talk-1.test.mjs` (6 tests).

## Test results

- Typecheck (`npm run typecheck`): clean. Build: passed (inside the boot check).
- Boot check (`node scripts/boot-check.mjs`, run by the pre-push lane): passed.
- Pre-push quick lane (`npm run test:quick -- --pre-push --base ee327c9f`; the clone has no `origin/main`): **PRE-PUSH PASS**: the boot check and 95 test files, 9 NOT RUN (needs macOS: no Swift toolchain in the container). 129 test files were left to the push (sandbox-ci runs them). It names E1 for the milestone run: `src/utils/bench/suites.ts` (the `KNOWN_FAILING` entry was removed, which is more than a registration). This is the pre-push verdict only.
- Every test that imports a changed file was also run directly (93 files: 84 live-session, 4 hub-execution, 5 mounted-ui). All passed except: the Swift simulations (NOT RUN, need macOS), and `tests/hub-execution/v6875-gate8.ts`, which fails at the same proof as before this gate (`planning_the_hub_refuses_is_said_in_the_hubs_own_words`, already in `KNOWN_FAILING`, carried to the later Hub build).
- That run found one real fault in this gate's first wording of item 4: Qwen's fixed prompt went over its bound (`v6874-prompt-layers.ts`: fixed 3,122 against 3,000). The wording was shortened; the bound was not changed; the test passes.
- `tests/live-session/v6873-desk-routing.ts`: passes, unchanged, and is out of `KNOWN_FAILING`.
- New: `tests/live-session/v688-u2-turns.ts` (8 proofs) and `scripts/probe/talk-1.test.mjs` (6 tests) pass. All probe-kit script tests: 381 pass.
- Not run here: the milestone grid, anything on Ty's Mac. The sandbox CI verdict for this push was not waited for.

## Not done

- The long first reply after a quiet spell (cold Qwen prompt): not in this gate. Turn t4 of the talk probe reports the numbers.
- "Held" outside a capture (see item 3a, limit).
- A question split into two turn ids by LocAI Voice's own close (see item 1, not built).
- A web lookup for a follow-up that stays with Qwen by rule (see item 1, limit).

## Questions for Ty

1. Apple's hand-up line changed wording (item 1b). If the talk probe shows Apple handing up ordinary short answers more often, say so and it is reverted to the old wording.
2. Addendum 3a works only while a capture from the hand is on. Should "a hand holds something" be reported by LocAI Senses all the time the Desk Lab runs (a LocAI Senses change, next desk gate)?

## Checkpoint U2

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI.
3. Terminal, LocAI-Studio folder: `npm run probe -- --stage talk-1 --sha <tip>`

About 10 minutes, no spend. Items 5 and 6 are heard on the next Hub job Ty runs for his own reasons; he is not asked to run one.
