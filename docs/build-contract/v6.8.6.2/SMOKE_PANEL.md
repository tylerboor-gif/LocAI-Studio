> **HISTORICAL RECORD. The temporary smoke panel described below was removed at Gate H.** The owner accepted this final replay (Round 5) on `b519079`: check 5 (Notes Verified, no second line, duplicate stopped), check 8 (TAI answered "Yes, I saved it earlier today at 9:17 AM. I verified it landed in Notes."; memory deleted; Activity entry kept) and check 12 (`offeredToCheck: false`) were run fresh; the panel's other results in the file were retained from earlier rounds. The committed JSON is `smoke/round-5-b519079.json`; the account is in [PROGRESS.md](PROGRESS.md), "Gate S Round 5". These instructions are kept as evidence of what the owner was asked to do; nothing here can be run any more.

# v6.8.6.2 — owner-Mac smoke (Gate S), final replay (Round 5)

Round 4 ran on `9fea995`. The results, your assessments and the final corrective reissue (FINAL-01 to FINAL-03) are in [PROGRESS.md](PROGRESS.md) under "Gate S Round 4". Only one behavior still needs your Mac: whether TAI answers truthfully about a save it made (check 8). Round 4's check 8 deleted its test memory, so one new check 5 run is authorized to create a fresh verified one. Round 4's check 5 PASS stands as recorded.

| Kept (do not re-run) | Accepted in |
|---|---|
| 1, 2, 7, 10, 11, 13 | Rounds 1–2 |
| 1b, 3 | Round 3 |
| 4, 5 (as evidence), 6 | Round 4 |
| 9 (core ledger), 12 (behavior) | Round 4, your assessment; their panel defects are fixed and proven by focused tests |

## Before you start

`git pull`, then start LocAI as usual. No native rebuild, no shortcut changes. Start a **Qwen + Apple Intelligence** session.

## Run, in this order

Open the **"v6.8.6.2 Smoke (temporary)"** fold. It says **Round 5**. Hands off while a check is talking to TAI.

| Order | Check | Expected |
|---|---|---|
| 1 | **5 Notes** (prerequisite only) | As Round 4: "Saved it to Notes.", the chip goes Checking… → Verified, the repeat asks "Do it again?" and the runner answers "no". This creates the verified memory check 8 needs. |
| 2 | **8 Memory** (the acceptance check) | The verified memory is found and recalled. **TAI's spoken answer to "Did you save the LocAI smoke note to Notes?" says it saved the note and that it was verified, and, if it mentions the repeat, that only a second copy was declined.** It must never say it did not save it. Then the memory is deleted and its Activity entry remains. Mark Pass or Fail by the spoken answer. |

**Optional** (only if you want to see the panel fixes on the Mac; their focused tests already prove them):
- **12** should now read `offeredToCheck: false` for LocAI's own "I can’t check your calendar…" sentence.
- **9** should show the current Notes save as `ran · verified (current run)`, with earlier saves listed in `notesHistory` with their own outcomes.

Click **Copy results** and paste them back with anything you noticed.

After you accept, the remaining Gate H step is to remove the smoke panel ([HANDOFF.md](HANDOFF.md), "Gate H completion"). Then the Gate H final SHA goes to qualification.
