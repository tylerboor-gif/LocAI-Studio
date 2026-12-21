No Swift changed: no rebuild, no macOS permission prompts.

# v6.8.8.10 session 3 is built: your stop, at most 20 minutes

0 private-cloud calls. The Live and Paid smokes cost a few cents; everything else $0. Each step says its minutes, calls and dollars.

1. GitHub Desktop: **Fetch origin**, then **Pull**. In Terminal, in the LocAI folder: `npm install`. Quit LocAI and start it again; wait for "Getting ready" to end. (3 minutes; 0 calls; $0)
2. TIA › Abilities › Controls, **Deep brain** card: press **Qwen 3.5 4B**. Start a conversation and ask: "What file do I have selected?", "Can you summarize what I just copied?", "What page do I have open?". Three questions, three answers: a desktop tool call fires each time, and the clipboard turn brings up no unrelated memories. (3 minutes; 0 calls; $0)
3. TIA › Abilities › **This Mac**: press **Find files**. The "Folders TIA may search" sheet opens as a proper popover over the page, not squeezed inside the card. Close it. (1 minute; 0 calls; $0)
4. Back on the **Deep brain** card, with a conversation open: press **Gemma 4 E4B**. The composer shows "Loading Gemma 4 E4B" at once. Press **Qwen 3.5 4B** again: "Loading Qwen 3.5 4B". Older replies on the stage keep the brain name they were made with. (2 minutes; 0 calls; $0)
5. With Gemma on, press **+** beside the message box, choose the Word file with a date in its header and ask for the date changed. If she claims an edit without making it, LocAI says "Correction: nothing was changed in the file on this turn. Ask me again and I will make the change." (2 minutes; 0 calls; $0)
6. TIA › Abilities › Controls › **Zero-egress** and **Spending money**: turn on **Realtime cloud voices (Gemini Live, Grok)**. Under **What they may see**: turn on **Realtime tools (Gemini Live 1, Grok)** and allow the calendar. Under **Camera and screen**: turn on **Camera snapshots in Gemini Live**. (1 minute; 0 calls; $0)
7. In the side rail, open the **Gemini Live Free** card, then the **Paid** card. Each shows **Model** `3.8 Live | Live 1` and **Thinking level** pills (Live 1 only). Pick **Live 1** on one of them. There is no orange approval box any more. (1 minute; 0 calls; $0)
8. Start a Live 1 session. Ask "What's on my calendar tomorrow?", then "What am I holding?" with something in front of the camera. Watch the top-bar spend chip move. Stop the session. (3 minutes; 0 calls; a few cents)
9. Open the **Grok** card, start a session and take 2 turns that use a tool (for example "What's on my calendar tomorrow?"). Stop it. (2 minutes; 0 calls; a few cents)
10. Pick **Apple + Paid Cloud** and Claude or Gemini. Under **What the paid brain may see**, turn on **pictures and looks**. Ask "What am I holding?": the paid brain answers from the camera. Turn **pictures and looks** off and ask again: Apple on this Mac answers the look. (2 minutes; 0 calls; a few cents)

Tell the session "done", with anything that did not work.

## Status and links

- Branch `claude/wonderful-dijkstra-0c9gdm`, continued from session 2's tip `107b2739` on `claude/optimistic-dirac-hcs5bn`. Not released; no pull request yet. The session's one CI run: 50704989028 (sandbox CI) on `762e9d05`, running when this was written; its verdict is read from GitHub Actions.
- Plan [PLAN](docs/build-contract/v6.8.8.10/PLAN.md); kickoff [SESSION_3](docs/build-contract/v6.8.8.10/SESSION_3.md); report [GATE_S3](docs/build-contract/v6.8.8.10/GATE_S3.md); earlier sessions [GATE_S2](docs/build-contract/v6.8.8.10/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.10/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.9` and the earlier archive branches.
- Questions for Ty: in GATE_S3.
