# Gate 1: barge-in tests and the `pickup-a` probes

This page covers two things from the v6.8.7.3 plan: what the automatic tests now prove about talking over TAI (D9), and what only your Mac can confirm about routing, Apple's private cloud and barge-in. For each probe step, it also says what you'll be asked to do.

## 1. Talking over TAI: what the tests prove (no Mac needed)

TAI has two settings for being talked over, in TAI Voice:

- **Conversational** (the default). If TAI can't tell that you're talking to him, he finishes his sentence, waits, and then carries on. Saying his name, saying a correction word ("wait", "no", "actually", "hold on", "stop", and a few others), or pressing Stop interrupts him straight away.
- **Immediate.** Any two or more words over TAI stop him.

A new test file, `tests/live-session/v6873-bargein-matrix.ts`, goes through the app's real voice code, the launcher and a stand-in for LocAI Voice. It checks every row below under both settings:

| What happens | Conversational | Immediate |
|---|---|---|
| You talk over a reply ("TAI, wait a moment") | TAI stops, then answers what you said | Same |
| A short backchannel ("mm-hm") | TAI pauses after his sentence, then carries on. Nothing is lost or repeated, and your "mm-hm" doesn't count as something you said to him | TAI stops |
| A redirect ("no, actually tell me about the weather instead") | TAI stops and answers the new question in the same conversation | Same |
| What TAI says you heard | Exactly the words LocAI Voice reported it had started before the cut, word for word. Nothing after the cut counts as heard, and the next answer knows only the heard part | Same |

The same file also records two rules that already exist. They are tested so that any change to them shows up:

- **One-word sounds don't interrupt under either setting.** LocAI Voice has a two-word rule that keeps stray noises from cutting TAI off. "Mm-hm" counts as two words ("mm" and "hm"), but if the recognizer writes it as "mhm", that is one word, so it won't stop TAI even under Immediate. See question 1 below.
- **Under Conversational, a redirect with no name and no correction word counts as an aside.** For example, "tell me about the weather instead": TAI pauses, carries on, and doesn't answer it. Starting with "no", "wait", "actually" or "TAI" makes it a real redirect. See question 2 below.

**One small fix came out of writing the test.** In the Linux test stand-in for LocAI Voice, "mm-hm" counted as one word and turned into a user turn. The real LocAI Voice treats it as two words and never turns a one-word sound into a turn. The stand-in now counts words the way LocAI Voice does. The real app's behaviour is unchanged.

### The old `apple-bridge` check (`v683.b.apple_end_to_end`)

That check runs the **legacy speech helper**, the v6.8.3 helper. It is used only when `LOCAI_TAI_VOICE_PATH=legacy` is set, or when tests run without LocAI Voice. It exercises a round trip, talking over TAI, a redirect in the same session, and "heard" taken from what the synthesizer reported. The new matrix covers all of those through LocAI Voice, the path your Mac really uses, under both settings. That matches the plan's condition for retiring the check. Nothing was retired yet: that is your decision at the checkpoint. Two other checks live in the same file, the speech route guard and the helper build cache. They protect other things and aren't part of this decision.

## 2. What only your Mac can confirm: the `pickup-a` probe steps

Run the stage as usual: pull, restart LocAI, then `npm run probe -- --stage pickup-a --sha $(git rev-parse HEAD)`. These five steps are new. Each one reports numbers and a short code, plus a one-line reason if it fails. Your words and TAI's answers never go on the receipt.

1. **`pickup-routing-cost`: does deciding who answers slow down quick replies?** TAI answers a quick fixed greeting 5 times with Apple's model on its own, and 5 times with the routing decision running at the same time. The step reports how long each takes to start answering, the difference, and whether that difference is over 150 ms. The plan says: if it's over 150 ms, the build switches to deciding only for questions that look like they need more thought. **You do nothing.** It takes about a minute.
2. **`pickup-routing-flagged`: does routing work on your Mac, with the app's own code?** This step runs four checks:
   - It asks your minor-key question and checks that Qwen answers it.
   - It asks the follow-up and reports how much of the conversation the follow-up carried.
   - It asks two quick questions and reports how much Apple's own session remembered.
   - It checks that a non-answer from Apple is caught before anything is shown or spoken, and that Qwen answers instead. Apple can't be made to give a non-answer on demand, so for this one check the step swaps in a fixed "I'm not sure what you mean." for Apple's real reply. The receipt says so.

   **You do nothing.** Qwen has to be able to start. It takes one to three minutes.
3. **`pickup-pcc-quota`: can LocAI read how much of Apple's private cloud quota is left?** This reads the quota without calling the model. Apple gives only three states (plenty, getting low, used up) and a reset date. It doesn't give a percentage, so the receipt shows the state as 0, 1 or 2 and the number of hours until the reset. **You do nothing.**
4. **`pickup-pcc-escalation`: one real trip to Apple's private cloud.** This runs your "TAI Cloud" shortcut once with "Reply with the single word ready." It reports the time taken, the size of the reply and whether it worked. **You'll be asked first** because it uses a little of your quota: type `y` to run it or `s` to skip.
5. **`pickup-bargein`: how fast does TAI go quiet when you talk over him?** Close any TAI voice session in LocAI first. **You'll be asked to confirm, then there are two rounds**, one for each setting. In each round, press Enter. When TAI starts reading a fixed paragraph aloud, say "TAI, wait" in your normal voice. For each setting, the step reports the time from when you start speaking to when TAI goes silent, split into "noticed you" and "stopped speaking". It uses a new timing that LocAI Voice now reports, so LocAI Voice gets rebuilt once when you restart.

`--no-ask` skips steps 4 and 5, which then show NOT RUN (never PASS).

## 3. Questions for you

1. **"Mhm" under Immediate.** LocAI Voice ignores single words over TAI, to avoid false stops. So "mhm", "yeah" or "okay" won't stop him even under Immediate; only two-word sounds like "mm-hm" or "uh huh" will. Is that what you want, or should Immediate also stop on a single word?
2. **Redirects under Conversational.** Under Conversational, a redirect only stops TAI if it starts with his name or a correction word. "Tell me about X instead" on its own is treated as an aside. Is that acceptable, or should a clear new request stop him too?
3. **Retiring `apple-bridge`.** The new matrix covers what that check guarded, on the voice path you actually use. Shall we retire `v683.b.apple_end_to_end`?
