Waiting: runs 50549466179 and 50551641992 were red. The first had one test that named tool calls by Python's hash, which differs on the Mac. Both were also red because the CI workflow looked for the receipt under its name from before session 9. Both are fixed, and the next run checks them. These steps are for after it is green (the session says when). No Swift changed since session 8: macOS should not ask again.

# v6.8.8.9 is built: your acceptance, about 55 minutes

This accepts the finished build; it is not a measure, and no step is asked twice. Each step says its minutes, private-cloud calls and dollars. In all: 0 private-cloud calls; a few cents to the realtime voice's provider in step 8.

**Close the CI VM.** (1 minute; 0 private-cloud calls; $0)

1. GitHub Desktop: **Fetch origin**, then **Pull**. In Terminal, in the LocAI folder: `npm install`. Quit LocAI and start it again; wait for "Getting ready" to end. Allow the LocAI apps if macOS asks. (5 minutes; 0 calls; $0)
2. TIA › Abilities, the **Controls** tab, with the window as wide as it goes: the four readouts sit in one row and the cards fill the width. Turn **Acts on her own** off, then on. Turn **Zero-egress** on, then off. (3 minutes; 0 calls; $0)
3. On the Controls tab's **Deep brain** card press **Qwen 3.5 4B**. Open Music, and a note in Notes. Start a spoken conversation (the microphone in the composer) and say: "Play something." Then "Pause." Then "Resume." Then "Type milk and eggs in Notes." (8 minutes; 0 calls; $0)
4. A Word file with a date in its header: press **+** beside the message box, choose the file, and ask for the date changed; on her card press **Preview** (it opens the slide-out). Then a PDF: ask for one line changed and say yes (a new PDF is made beside it). (6 minutes; 0 calls; $0)
5. On the **Deep brain** card press **Gemma 4 E4B**. If the card says Gemma "loaded without a kept start", note the words after it; no such line means her kept start is on. Say the same four things as in step 3, and ask for the header date once. (6 minutes; 0 calls; $0)
6. On the **Deep brain** card press **Qwen 3.5 4B** again. Then TIA › Check-up, the **Run a check** card: pick **Conversation replay**, then **Gemma**, and press **Start** with Qwen still in the seat (this proves Gemma loads on demand). About 7 minutes. Then the same with **Qwen**, about 7 minutes. On the **Skills** tab press **Export** under each brain's replay, and send both files to the planner. (16 minutes; 0 private-cloud calls; $0)
7. In Terminal: `npm run probe -- --stage turn-1 --only hear-me --model gemma4-e4b --sha $(git rev-parse HEAD)`. Read the twelve made-up sentences aloud as it shows them; nothing is kept. Answer **y** when it asks to post. (5 minutes; 0 calls; $0)
8. Start a realtime voice (**Grok Realtime**) for three turns and read the top bar's chip: an estimate marked "est.", a few cents. Then TIA › Check-up, the **Health** tab, Sleep: press **Run sleep now**; its row appears in the list and says who started it. (6 minutes; 0 private-cloud calls; a few cents)

**Open the VM again.** Tell the session "done", with anything that did not work and the words of any line in step 5.

## Status and links

- Branch `claude/gifted-bardeen-lzshfb`. Candidate: its tip (`git rev-parse HEAD` after you Pull). Pull request to `main`: open for your review, not merged. You dispatch the milestone grid on the candidate, with the VM open, after the planner has run the whole manifest; you merge.
- Close report [CLOSEOUT](docs/build-contract/v6.8.8.9/CLOSEOUT.md); gate report [GATE_S10](docs/build-contract/v6.8.8.9/GATE_S10.md); kickoff [SESSION_10](docs/build-contract/v6.8.8.9/SESSION_10.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.9` and the earlier archive branches.
- Questions for Ty: in CLOSEOUT.
