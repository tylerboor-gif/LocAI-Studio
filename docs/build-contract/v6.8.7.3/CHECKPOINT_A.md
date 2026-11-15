# v6.8.7.3 — Owner Checkpoint A: what the receipts said, and what changed

Ty ran `pickup-a` on `9ea94cd6` (2026-11-13), did the hands-on list and attached two conversation records
(`tai-mwfirntu`, `tai-mwfjdn51`). Everything below is verified on Linux only unless it says otherwise.

## The receipt (`pickup-a`, 12 pass · 4 fail)

| Step | Result | What it means | What was done |
|---|---|---|---|
| `pickup-routing-cost` | PASS, `PARALLEL_OVER_150MS` | Deciding alongside Apple's answer cost a light turn +739 ms (434 → 1,173 ms); the decision alone took 1,134 ms, so the 600 ms hold always ran out. | **Pre-screen is now the default** (the plan's rule). Light turns go straight to Apple; only flagged turns are decided first. |
| `pickup-pcc-quota` | PASS, `QUOTA_READS` | The private-cloud quota reads without the entitlement (state: plenty; no reset time given). | Nothing. |
| `pickup-pcc-escalation` | PASS | One real escalation through TAI Cloud answered in 1.7 s. | Nothing. |
| `pickup-bargein` | PASS, measured | Voice to silence: 995 ms (conversational), 1,763 ms (immediate) when Ty spoke on request. | See "Talking over TAI". |
| `insights-evals` | FAIL `QWEN_RUN_HTTP_409` | Apple's three samples ran and were all judged in 12 s (it was 214 s). The Qwen leg started while the Apple run was still winding down. | The probe waits out a busy runner. Probe fault, not a product fault. |
| `pickup-routing-flagged` | FAIL `LIGHT_THREW` | The probe closed the brain between its parts and didn't prepare it again. | Probe fixed; it now uses the pre-screen arrangement. |
| `pickup-say-automation` | FAIL `HEARD_BUT_NO_RUN_RECORDED` | Enter was pressed 12 s after the question, before the sentence was due. | The probe now says "that was before it was due" and asks once more. |
| `insights-apple-bridge` | FAIL `WAIT_TAI_SPEAKING` | Still fails only on Ty's Mac, now from its temp folder (so it was never the real stores). | Ty: retire it once talking over TAI works. Left in place until Checkpoint B shows that. |
| memory, store import, web count, hardware sample, builds | PASS | | |

`sandbox-ci` on `9ea94cd6` ended with no log (the runner went away mid-run). The last complete run (`758dd3e9`) failed
only on the two inherited mounted tests (fixed here) and `evals-package-build` (inherited: no Swift Testing macros on
the sandbox Mac). Ty's Mac built all three native apps at `9ea94cd6`, so the new Swift from Gates 1–5 compiles.

## Hands-on findings

**Step 2, "Think hard about it" went to Qwen.** The phrase list had "think harder" but not "think hard". Added the
plain forms ("think hard", "think really hard", "think carefully", "think deeply", "give it more thought"…); "don't
think too hard" names no lane. `src/utils/tai/brains/cloudIntents.ts`.

**Step 5, no date for "what did we talk about last time?"** Two causes, both in the code:
1. A one-question conversation never left a summary (the rule asked for two owner turns). Ty's test sessions were one
   question each. Now one owner turn and a reply are enough.
2. Past conversations were found by similar wording only, and "last time" names no topic. Now the two newest
   conversations always come along, newest first, and TAI is told "last time" means the first one.

The date is also guaranteed: if a reply answers from a past conversation and names no date, LocAI adds "That
conversation was on ⟨day⟩." `scripts/tai-store/noticer.mjs`, `memory.mjs` (`recent`), `memory/withMemory.ts`,
`memory/packer.ts`. Note: a summary is written about 20 seconds after a conversation ends, by Apple's model.

**Step 9, talking over TAI, both settings.** Ty's records show why: while he spoke to TAI, 57 of 64 buffers measured
0–5 thousandths, and 62 of 64 were not above twice the room's own level, although every word was recognised. The
energy check can go no lower than 6 thousandths and also asks for three times the room level, so it almost never
passed ("too low energy"), and one word was refused whatever its level ("too few words"). Lowering the defaults would
not have fixed it: his voice is under twice the room level at the detector.

The energy check is unchanged. When it refuses, the recognised words can now carry the interruption, if they are not
TAI's own:
- **A command:** the words open with a correction ("wait", "no, …", "hold on") or name TAI. One word is enough for
  "stop", "wait", "pause", "quiet", "enough", "cancel" and TAI's name (Ty's answers to questions 4 and 5).
- **Ordinary speech:** four or more words, fewer than half of which TAI has just said. Under "conversational" this
  still only makes TAI pause at the sentence end; under "immediate" it stops him.
- Only for words first heard while TAI was speaking, never a late revision of the question he is answering.

`scripts/tai-native/Voice/BargeIn.swift` (`recognitionLed`), its twin `interruption-words.mjs`, 11 new matrix rows,
three new Swift scenarios. **Not compiled here** (no Swift on Linux): the sandbox Mac or Ty's Mac compiles it, and the
Swift scenarios run there. Risk stated: on speakers without headphones, a badly mis-heard echo of TAI could stop him;
exact echoes and mostly-echo phrases are refused.

**Apple's voice starts each session instead of Pocket.** The record shows "Apple (fallback: slow-first-audio)" but not
why Pocket was late. No fix was issued without that (house rule 15). Each conversation's record now carries a "Reply
voice" section: every fallback with its reason, how long it waited, and where the time went. Memory was tight during
the run (2.4 GB available, pressure not normal), which is the likeliest cause; the next record will say.

**Step 6 not run** (most of LocAI still lives in browser storage). Expected: this build moved only TAI's conversations
and TAI's settings. Clearing site data today would still lose the rest; the inventory is in `GATES_1_2.md`.

**Charts.** Health › Over time and Routing › Who answered now name every colour and marker (a shared `Legend` block).

## Ty's answers to the questions

| Q | Answer | Done |
|---|---|---|
| 1 | Transcripts attached | Used above. |
| 3 | Qwen picks up a lot | Pre-screen default; light turns no longer wait on a decision. Explaining questions go to Qwen by design. |
| 4, 5 | One word "stop" or "wait" should stop him | Done, both settings. |
| 6 | Retire `apple-bridge` once barge-in works | Waiting for Checkpoint B. |
| 7 | A Say with no window: later build | Noted. |
| 8 | "Remind me" should get late delivery | Done. |
| 9, 14, 15 | Accepted | |
| 10 | Zip leaves out older folders only | Done; the current build's folder travels. |
| 11 | Bring the claims register up to date | 30 claims declared. 5 "removed" claims from the Ollama removal remain (see RESUME, question). |
| 12 | Count as check-up evidence, but distinguishable | They are stored and shown as "LocAI's own checker (Apple's model chose what to keep)", never as Apple's Evaluations. The other skills run under Apple's Evaluations on Ty's Mac now (built, three samples judged in 12 s). |
| 13 | Not enough to decide | Explained in RESUME; left as built (probe-marked records only). |

## The archive branch

`archive/evidence-pre-v6873` exists on GitHub at the base commit `25e25e69`. It is never merged: merging it would put
the removed evidence back. It only has to keep existing. Nothing else is needed from it to finish this build.
