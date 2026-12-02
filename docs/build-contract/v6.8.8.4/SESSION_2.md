# v6.8.8.4 "Turn": session 2 kickoff (Ty, 2026-11-30)

Saved as given. This message wins over PLAN.md where they differ. Ty attached two conversation exports as Markdown (`tai-mx3e7enw-zzwy9z`, the TV conversation; `tai-mx2fiy3p-v259d1`, 11-29) and the check-up CSV; they stay off git (house rules 1 and 8). The probe run's export (`tai-mx3dqwk9-9yq3cd`) and the JSON voice logs were not among the attachments, so that session's fixtures are built from the fields this message quotes.

---

Kickoff

Continue LocAI v6.8.8.4 "Turn" on claude/tender-brahmagupta-9an06v (tip ca59b344; sandbox CI green on 6e245872).

Read docs/HOUSE_RULES.md, RESUME.md, docs/build-contract/v6.8.8.4/PLAN.md, GATE_A.md, GATE_B.md and BUILD_STATE.md. Rewrite RESUME and BUILD_STATE first if they are stale. This message wins over PLAN.md where they differ. Save it as docs/build-contract/v6.8.8.4/SESSION_2.md and push.

Order: Gate A5 (the Checkpoint 1 corrective, below) → push → Gate C exactly as PLAN.md has it → push → stop for Checkpoint 2.

Same rules as session 1: you write code; Sonnet subagents read and map code, run the touched tests, write and register tests, write the paperwork and read CI; push every gate; typecheck and touched tests only before a push; never merge; never dispatch the grid; no bolted-on fixes; no word lists or phrase triggers; do not integrate Gemini 4 Neon by hand. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

## Checkpoint 1 results (Ty's Mac, ca59b344, 11-30)

| Check | Result |
|---|---|
| turn-1 | Fail, SENTENCES_SPLIT: 6 of 6 found, 1 split, 7 replies, hostLineOnFragment 0, closesWhileVoiced 0, median first sound 3,238 ms |
| Before (a0f19c28) | 5 of 6 found, 1 split, 8 replies, 3 fragment replies, 1 host line on a fragment, 2 closes while voiced |
| practice-1 | Pass, PRACTICE_PASSES: 4 of 4, 15 single-candidate picks |
| TV conversation | One 236-character sentence with pauses, heard whole, answered once; the preference was kept in Memory, nothing from the TV |
| Smart Turn trial | 13 closes scored; he kept talking after 6; the model would have held 2 of those; 1 wrong delay; 47 ms median |
| Ty | "This convo went waaaay better in terms of allowing me to finish." |

The model's sha256, from turn:setup on his Mac: 2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f.

Ty raised his microphone gain a couple of notches for this run (the planner had remarked that his level read quiet). His level now reads 17 to 20 thousandths against a threshold of 8 to 10; it was 4.5 against 6.

## Gate A5: what Checkpoint 1 found

Session tai-mx3dqwk9-9yq3cd (the probe run) and tai-mx3e7enw-zzwy9z (the TV conversation). Ty attaches both exports. Build each item's fixture from the session's own voice-log events, and show it failing before the fix.

**Her own voice came back as his turn, twice, and was answered.**
- During her 18-second reply apple-r4, two turns were correctly suppressed (apple-u6, apple-u7, playback-turn). Then 1.4 s after her last segment ended, a result arrived whose audio began inside her playback (audioStartMs 73020; voice-log seq 240 to 259). It became apple-u8, 45 characters of her own words, and got two replies (apple-r5 interrupted, apple-r6 heard).
- apple-u11 was one character long and carried unsure: "held-during-playback". It was still routed and answered with a third copy of the same web lookup (apple-r7).
- Fix as one rule, from fields: a result whose audio begins inside her playback is hers whenever it arrives; and a turn the voice layer marked unsure is never answered. Gate B already keeps such turns out of memory; the reply path must use the same mark.
- It must hold at his raised gain and at the old one. New turn-1 metric: echoTurnsAnswered.

**A follow-up that repeats the last lookup.** apple-r5, r6 and r7 each re-ran the earlier turn's query (lookup.source: "earlier-turn", continuesTopic: true) and read the same pages again. On 11-29 "I am planning a short trip to the coast" was answered with the flowers lookup the same way. Name why a turn that adds no new question re-runs the previous lookup, and fix it at the cause. Report it in GATE_A5.md before changing anything larger than one function.

**Speed.** A short complete question now waits for the 2,200 ms partial delay and then the 1,400 ms silence settle before the decision starts (sentence 1: last words at seq 29, close at 33, settle at 35, first sound 6.6 s after the last word). The TV conversation took about 8 s from close to first sound.
- Add the breakdown to turn-1 per sentence: wait to close, wait to settle, decision, first sound.
- Then propose, with numbers, how the decision and the speculative answer can run during the settle wait so that settling costs nothing when no more words come. Nothing may be spoken, and no host action taken, before the turn settles. Do not shorten Ty's tunables.

**The probe's own scoring.**
- Sentence 5 was heard whole and answered once, but an acknowledgment and a cancelled reply (apple-r8) started on its first settle, so the probe called it split. Score what he heard: a sentence is split only when a reply to part of it sounded. Report replies that started and were cancelled before sound separately, and acknowledgments that sounded on a turn that then reopened.
- Count a record that covers two scripted sentences as both found and as sentencesMerged.
- longestResultGapMs (42,155) measures the silence between sentences. Measure gaps inside a turn only.
- Step 1 on the probe's screen still says "Hub › Test Lab" and "Qwen + Apple Intelligence". It is TIA › Companion and "Apple + Private Cloud". Tell him to wait for her to finish before the next sentence, and to start sentence 6 while she is still speaking (in this run he said it after she had finished, so the interruption was not tested).

**The Mini preview [T]:** "The glass transcript pill has been removed from mini-TIA (not fixed), please add back and apply original fix requested to stay with the composer." Restore the glass pill as it looked and behaved, and anchor it to the Mini composer so the two move together and never overlap. The planner's Gate B wording ("remove the orb-side placement code") caused the removal; the look was never meant to change.

**"Qwen" is still on screen [T]:** "actual transcript exports and streaming transcript on TIA companion big stage still says Qwen."
- src/utils/tai/router/router.ts:244: "Needs fresh information: Qwen answers through its approved tools."
- The Companion stage's streaming transcript label, and the transcript exports.
- Sweep every string Ty can see on a qwen-apple session whose deep seat is the private cloud. The internal mode id and the stored enum stay and the transcripts/UI labels/applicable surfaces should flip back to showing Qwen if the model is selected. Add a test that fails on the word in any reason, label or export line when the deep brain is not Qwen.

**The check-up export has no answers in it.** RESUME question 4 asked Ty for the memory rows' actual strings. "Export this run" gives the same file as the CSV: pass and fail only (columns runId … sampleId, pass, grade, ms, scores …). Add the expected and actual text to the run export (it stays on his Mac), then name why n1, n2, r4 and r5 failed.

**Pin the turn model.** turn:setup checks the sha256 above after download and refuses a mismatch.

**Dependencies.** npm audit on his Mac lists 12 advisories (adm-zip, katex, minimatch through eslint, zod). The lock is unchanged from main; the advisories are new. Run npm audit fix (no --force) and commit the lock on its own. For adm-zip 0.6.1 and katex 0.19, say in GATE_A5.md what breaks and whether to take them now; adm-zip opens archives LocAI did not make on the provider-sandbox path. The lock change will make the quick lane read ESCALATED; note it, do not run the grid.

**Not in A5:** wiring Smart Turn into the close. On this sample it would have caught 2 of 6 early closes. It stays a trial; add "re-run at normal gain with more closes" to the .5 carried list.

Push Gate A5. Then Gate C, as planned.

## Checkpoint 2 gains two steps

Put these at the top of GATE_C.md with the plan's Checkpoint 2 steps:

1. `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)`, with sentence 6 said over her (about 6 minutes, about 6 private-cloud calls).
2. A look at the Mini preview and at a transcript export for the word "Qwen".
