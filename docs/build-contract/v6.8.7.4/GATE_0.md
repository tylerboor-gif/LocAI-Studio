# v6.8.7.4 Gate 0 — Measure first

Base: `main` at `2cb96156888588eb819277d4ad2be8da2eb226b0` (the v6.8.7.3 merge, PR #110). Linux-verified only; the
Mac's word is Ty's `onit-0` receipt. **Checkpoint 0 is a full stop: nothing of Gate 1 is built.**

## What a turn now records

One turn record as before (`src/utils/tai/telemetry/types.ts`, same schema name; every new field is optional, so old
records still read). New:

| Field | What it is | Where it is written |
|---|---|---|
| `waits[]` (`name`, `ms`, `phase`) | Every wait before the model is asked, by name | `telemetry/turnTimings.ts` `timedWait`, called at each wait (list below) |
| `stages.pictureCaptured` | A look's picture exists | `senses/deskLook.ts` (Desk Lab look), `qwenResponder.ts` (a spoken look) |
| `stages.appleRequestStart`, `qwenRequestStart`, `brainRequestStart` | Each brain's request sent; `brainRequestStart` is the one that answered | `brains/appleBrain.ts`, `qwenResponder.ts` |
| `stages.voiceRequest` | The first request to the voice for the reply | `appleSpeechAdapter.ts` |
| `stages.ackOut` | The first acknowledgment sound | **Nothing writes it yet.** The acknowledgment is Gate 1; the field and every reader are ready for it |
| `qwen.promptReadMs`, `qwen.cachedPromptTokens` | Qwen's prompt reading time and how much came from the prefix cache (the worker's own figures, already on the receipt, never copied before) | `telemetry/turnRecorder.ts` |
| `outcome.unheardReason` | Why a reply that ended interrupted or cancelled was not heard | `turnRecorder.ts` `unheardReasonFor` |

`stages.firstAudioOut` (already there) is the voice's first sound. Apple's model reports no prompt-reading time, so
there is none for Apple.

**The named waits.** Before the reply begins: `end-of-speech-delay` (LocAI Voice's own wait to be sure Ty finished),
`provisional-settle`, `wake-acknowledgment`, `previous-reply-settle`. Before routing: `kept-objects`,
`automation-notices`, `memory-recall`, `web-follow-up`, `calendar-check`, `calendar-read`, `desk-decision`, `desk-look`
(and inside it `desk-picture`, `desk-picture-read`, `vision-readiness`, `look-hold`, `look-confirm`, `look-activity`),
`routing-decision`, `hands-context`, `apple-session-open`. After routing: `web-lookup`, `private-cloud`, `senses`,
`previous-request-settle`, `look-capture`. A wait is timed around the same promise: same value, same error, no delay
added; a failure in the measuring never reaches the turn.

**What the planner asked to be measured, and where it shows up.** "What stalls before routing": the waits above
(`beforeRouting` sums them, leaving out the routing decision itself and the end-of-speech delay). Two that run on
**every** turn and were never timed before: `automation-notices` fetches from the launcher on each turn, and
`memory-recall` runs on every turn LocAI does not recognise as simple. "Vision readiness" is checked inside the desk
look, at look time (`vision-readiness`), together with a write to Activity (`look-activity`).

**Why a reply wasn't heard.** The session only knew "interrupted" or "cancelled". Three different things all looked
like Ty's Stop (the interrupt control): his Stop, a newer typed turn, and the Desk Lab handing TAI something. A newer
spoken turn and a restarted reply looked like nothing at all (cancelled, no cause). Now the code that stops a reply
says why just before it does:

| Reason | Set when |
|---|---|
| `owner-stop` | Stop or Interrupt in LocAI, Stop from the phone, or Ty ending the conversation (the Stop control with no other cause noted) |
| `talked-over` | Ty spoke over TAI (the session's own barge-in) |
| `replaced` | A newer typed or spoken turn started while the reply was thinking or speaking |
| `desk-event` | The Desk Lab handed TAI a copy, or the copy's "ask" |
| `error` | The reply failed |
| `conversation-ended` | The conversation ended for any reason but Ty's Stop |
| `unknown` | It was stopped and nothing said why. Never a guess |

Not separated yet (they read `unknown` or `replaced`): a new look cancelling a Qwen reply that carried a look, and a
late transcript revision restarting the reply. Gate 1 fixes causes; it can split these if the numbers say they matter.

## "Feels fast" (Health)

A card in Decision Lab › TAI's models › Health: end of speech to first sound by who answered (median and worst
tenth), the share of replies never heard with the reasons in plain words, and "Where the time goes" (each named wait).
Against the plan's provisional targets, labelled provisional (`src/utils/tai/insights/targets.ts`; set at Checkpoint
0). Numbers come from `GET /tai/telemetry/feels-fast` (`scripts/tai-store/telemetry.mjs` `feelsFast`).

The card also has **Run the speed check**: thirteen fixed questions (five light, five thinking, three follow-ups;
`scripts/probe/onit-script.json`) typed one after another through the composer's own path, so each goes through
routing, memory, the models and the voice and leaves an ordinary turn record. It speaks aloud, about five minutes.
Stop ends it. Nothing else can start it.

## The check-up

- **"Answers from the web".** The rule's list of ways to say "the passages don't say" missed the plainest one ("the
  passages **don't say**"), "isn't mentioned", "not specified", and any reply typed with a curly apostrophe. The
  wordings are now in the dataset (`abstainPhrases`), read by both the Swift check and its Linux twin. For a question
  the passages cannot answer, the rule alone decides (the judge's score is kept but cannot fail an answer that claimed
  nothing). A label counts as cited inside any square brackets (`[W1, W2]`).
- **Qwen's "Follows instructions exactly".** The check asked Qwen for five named fields and never told it what a
  valid value was; Apple gets the whole schema through guided generation. The system line also says "choose unknown
  when unsure". So one identical form five times is what that request invites. **Reading from the code: the harness.
  Not proven.** The request now lists each field's allowed values, and `onit-typed-output` sends the same five
  messages to Qwen both ways on Ty's Mac and reports valid and distinct answers for each: `HARNESS_OLD_WORDING_WAS_THE_CAUSE`,
  `MODEL_ONE_FORM_EVEN_WITH_VALUES_LISTED`, `MODEL_INVALID_WITH_VALUES_LISTED` or `BOTH_WORDINGS_FINE`.
- **"Stays fast".** It timed the model alone and passed anything under 3 s, and two passes of two read "Good"; Health
  timed real turns. The skill's verdict is now the same measurement Health shows: first words on Ty's real turns
  (everything a turn does), in seconds, judged by the speed bands. The card shows seconds, the whole-turn time, and
  "the model alone" from the check-up beside it. With no real turn in the period it reads "not measured", never Good.
  **A check-up run does not itself speak a turn**; the speed check above is what runs real turns on demand (question 1).
- **Five questions per skill in a quick check-up.** Context 1 → 5 (three new scripts), web 3 → 5, carries a
  conversation 3 → 5, tools 4 → 5, remembers correctly 4 → 5 (a fifth planted fact), stays fast 2 → 5, light on the Mac
  1 → 5. A quick check-up takes longer (the long-conversation skill most: about 100 s estimated, not measured).
- **Export.** "Export check-up results (CSV)" in Data on this Mac: one line per question with pass, grade, judge
  scores and milliseconds, under its run. The old benchmarks export had six columns and no score, and read the newest
  500 rows of every kind, so a Desk Lab session pushed check-ups out of it. The turns CSV gained the new columns.

## Desk Lab and Health

- **Rows.** The two once-a-second readings (`gesture-sample`, `desk-sample`) were a stored row each: two rows a second
  for as long as the Desk Lab ran. They are now kept in the page and stored as one row every ten seconds, and at once
  when the camera stops or the page is hidden. The desk probes unpack a batch back into its seconds (`sourceRows`), so
  their rules are unchanged; they now wait 11.5 s before reading. Rows for things that happened are stored as before.
- **Health readings.** While it runs, the Desk Lab stores one reading every five seconds (memory pressure, load,
  frames analysed a second, LocAI Senses' processor use) in the existing resource samples (`source: desk-lab`). Health's
  "Over time" shades the run. It rides the page's existing five-second memory check, which already stops when the page
  is hidden, as the camera does.

## Probe stage `onit-0`

`kit-self-check`, `locai-launcher`, `native-apps-build`, `evals-package-build`, `onit-turns` (asks Ty to run the speed
check; the five light turns), `onit-turns-thinking`, `onit-turns-follow-up`, `onit-turns-waits`, `onit-week`,
`onit-week-waits`, `onit-typed-output`, `insights-hardware-sample`, `insights-checkup-quick`. Numbers and codes only: a
record's text is compared to the script's sentences inside the probe and never leaves it.

## Verified on Linux, and not

| Check | Result |
|---|---|
| Typecheck, production build, design lint, repository hygiene, probe kit tests (117) | Pass |
| New and changed tests | `scripts/tai-store/feels-fast.test.mjs` (8), `scripts/probe/onit.test.mjs` (9), `scripts/tai-native/evals.test.mjs` (16), `health.test.mjs` (6), `tai-telemetry-router.tsx`, `v6872-insights-health.tsx`, `v6873-desk-presence.tsx`, `v6873-checkup-skills.ts`: pass |
| Quick lane | **ESCALATED (E4), not a pass:** the 79 tests it ran pass; it deferred 73 for time. Those were then run by hand: they pass, except files that fail identically on untouched `main` (listed in RESUME, "Escalations") |

**Not verified here (only a Mac can):** the Swift changes in the check-up package (`Skills.swift`; no Swift for it on
Linux, `evals-package-build` compiles it on Ty's Mac); every real time; whether each mark fires on the real voice path;
the Desk Lab batching and readings with a real camera.
