# v6.8.7.4 Gate 1 — The floor

Built on the targets Ty and the planner set on 2026-11-16 from `onit-0` (in `RESUME.md`). **Linux-verified only.**
Every time in this page is a design figure; the real ones are Ty's `onit-a` receipt.

## What changed, by plan item

| Item | What it does now | Where |
|---|---|---|
| D1.1 Nothing slow before the first sound | A follow-up to a turn Qwen answered no longer waits for the routing decision: a question stays with Qwen, a short remark goes to Apple, by LocAI's own rule. A turn the pre-screen flags starts Qwen **alongside** the decision; nothing he writes is shown, spoken, recorded or acted on until the decision lands, and a head start the decision doesn't want is cancelled unheard. Fresh-information words still take the decision. | `brains/hybridBrain.ts`, `router/conversation.ts` `followUpKind`, `qwenResponder.ts` and `qwenConductor.ts` (`context.hold`), `localBrain.ts` `loadQwenHeadStart` |
| D1.1 Apple's own start | Light turns run on a second Apple session with no tool descriptions and a shorter prompt. Apple's token counting (three calls before every answer) now runs once, after the reply. Sessions are warmed after every open and after each reply. | `brains/appleBrain.ts`, `scripts/tai-native/Senses/AppleModelModule.swift` |
| D1.1 Desk look | The "can he see?" check runs when the Desk Lab starts and is kept. The picture is taken when Ty asks, alongside the decision. Every step has a 3–4 s limit and a truthful refusal. The Activity write no longer holds the look. Stop ends a look. | `senses/deskLook.ts`, `deskSense.ts`, `replicaStage.ts`, `withDesk.ts` |
| D1.2 Acknowledgment | One line from a fixed table at 1.2 s, by what the turn is really doing; never the same line twice running. A light turn gets none unless it passes 3.0 s, or Apple hands it up. Stop and talking over stop it. It never enters the reply text, history or the answer's first-sound time. | `floor/acknowledgment.ts`, `floor/ackVoice.ts`, `appleSpeechAdapter.ts` |
| D1.3 Knowing when Ty has finished | When the words so far are a complete request, LocAI closes the turn after 350 ms of silence, never longer than Ty's tuned delays. Different later words restart the reply and are counted as a cut-off. | `floor/finishRule.ts`, `appleSpeechAdapter.ts` |
| D1.4 Start early | On a partial unchanged for 300 ms the memory search and (for a turn that would wait on it) the routing decision begin. Thrown away if the final words differ. | `floor/earlyStart.ts`, `memory/withMemory.ts`, `brains/hybridBrain.ts` |
| D1.5 Apple fails, Qwen answers | Already true; now also counted (`onit-a-apple-refuses`) and the turn becomes "slow" so the acknowledgment may speak. | `brains/hybridBrain.ts` |
| D1.6 Keyword fallback | 3 of 12 → 12 of 12 on the check-up's quick set (57 of 60 on the full set). | `router/router.ts` `keywordIntent` |
| D1.7 Replies never heard | A newer typed turn or a Desk Lab event waits while a reply is speaking; one waits at most. Stop and talking over still stop everything. A reply replaced before any sound is dropped silently and counted on its own line, outside the headline share. | `sessionController.ts`, `typedTurn.ts`, `telemetry/*` |
| D1.8 Composer's line | Listening, Thinking, Looking at the desk, Checking your calendar, Looking that up, Asking Apple's private cloud, Speaking. Reads state; starts nothing. | `floor/turnFloor.ts`, `components/tai/sessionPresentation.ts`, `LabComposer.tsx` |
| D1.9 Conversations dropping at the start | **Measured, not fixed** (house rule 15: no receipt names the cause yet). Each conversation records whether it reached a first sound or ended first, with a code. A possible cause seen in the code, unproven: any error event from LocAI Voice, even "unknown-command", ends the conversation (`appleSpeechAdapter.ts`, `sessionController.ts`). | `floor/conversationStart.ts`, `onit-a-starts` |
| D1.10 Apple against Qwen on a picture | **Not built.** Apple's model cannot be handed a picture through any bridge call LocAI has; it needs new Swift. The probe step reports NOT RUN `APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE`. Question for Ty. | `onit-a-apple-picture` |

## New in the turn record

`stages.ackOut`, `ack {doing, line}`, `finish {rule, silenceMs}`, `outcome.cutOff`, unheard reasons
`replaced-before-sound` and `late-revision`, and on the route `path` (`light` / `slow`), `headStart`
(`adopted` / `dropped`), `earlyRoute`. Decision records of kind `conversation-start`. Wait `look-prepared` is new;
`look-activity` is no longer a wait.

## Readings taken where the plan and the code disagreed (also in RESUME, Questions for Ty)

- **A light turn's acknowledgment waits until 3.0 s**, not 1.2 s. Apple's floor is about 2.7 s, so at 1.2 s every
  light turn would get "Thinking about that." before a two-word answer.
- **Follow-ups skip the typed decision**, so a deep follow-up no longer goes to Apple's private cloud by itself
  (a non-answer from Qwen still can, and "think harder" still does).
- **The headline "never heard" share leaves out replies replaced before any sound.**
- **LocAI Voice's own finish floor (400 / 800 ms, Swift) was left alone.** LocAI closes the turn itself.

## Verified on Linux, and not

| Check | Result |
|---|---|
| Typecheck, design lint, probe kit tests | Pass |
| New tests | `v6874-floor-routing` (10), `v6874-floor` (12), `v6874-desk-look-floor` (10), `onit-a.test.mjs` (12), composer line, Apple light session: pass |
| Existing tests for the changed files | Pass, except: files that need Swift (NOT RUN), and `v6873-desk-routing` (2 cases), `v686-macos27-readiness`, `tai-vision-evidence`, which fail the same way before this gate |

**Only a Mac can prove:** every time above; that the Swift change compiles (`native-apps-build` in `onit-a`); that
starting Qwen alongside Apple's decision is a gain and not a loss; the real cut-off rate from closing early; the
acknowledgment in the Pocket voice; that two Apple sessions fit LocAI Senses' limit of four.
