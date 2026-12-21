No Swift changed: no rebuild, no macOS permission prompts.

# v6.8.8.10 session 4 is built (Gates 0, A, B and C): your stop, at most 20 minutes

0 private-cloud calls. The Paid Cloud and Live steps cost a few cents; everything else $0. Each step says its minutes, calls and dollars.

1. GitHub Desktop: **Fetch origin**, then **Pull**. In Terminal, in the LocAI folder: `npm install`. Quit LocAI and start it again; wait for "Getting ready" to end. (3 minutes; 0 calls; $0)
2. TIA › Abilities › Controls. Under **Spending money** (and **Zero-egress**) you now see **Cloud voice sessions**, **Tools in cloud voice sessions** and **Browser computer use**; **What they may see** holds only your sources; **Camera and screen** has no Gemini switch. Turn on all three, and under What they may see turn on **pictures and looks**. (1 minute; 0 calls; $0)
3. Pick **Apple + Paid Cloud** (Claude or Gemini) and ask "What am I holding?" with something in front of the camera. The reply's details say the picture went to the paid brain (`pictureBy: paid`), not the private cloud. (2 minutes; 0 calls; a few cents)
4. Open the **Gemini Live** card with **Live 1** picked: its profile line says **tools on (N)**, not "tools off". Start a session, say two separate things, then ask "What am I holding?": the transcript shows two separate turns of yours, and she answers from the photo the first time. Stop. (3 minutes; 0 calls; a few cents)
5. ParkRDU: ask for parking at RDU for a trip. At the sign-in card, turn on **Keep me signed in**: her window reopens on the same page. Sign in yourself, press **I've signed in**, and stop at the payment step (pay nothing). Quit LocAI, start it again, start the errand once more: you are still signed in. (5 minutes; 0 calls; $0)
6. With Apple + Paid Cloud: "Use LocAI Browser to check the opening hours on https://www.ncmuseumofart.org". She works the page in her window and tells you the hours. Then ask her to do something final on a site (for example press a "Book" or "Sign in" button): she stops, brings her window forward and says it is yours to press. (3 minutes; 0 calls; a few cents)
7. Only if you have two minutes more (outside the 20): start Gemini Live 1 or Grok and ask the same opening-hours question by voice (web_errand). (2 minutes; 0 calls; a few cents)
8. TIA › Check-up › Skills, Deep brain on **Qwen 3.5 4B** (or Gemma): run a **Quick** check-up. Its plan has no "Apple's routing decision" step, and "Uses her tools" lists 36 cases, the last four dc1, dc2, doc1, doc2 (Finder selection, clipboard, a file edit, the next part). mh4 ("In Safari, google…") no longer misses when she searches Safari for the bakery's hours. (3 minutes; 0 calls; $0)

Tell the session "done", with anything that did not work.

## Status and links

- Branch `claude/great-pascal-xgebkz`, continued from session 3's tip `12a8c55e`. Not released; no pull request. Run 50724532559 on `c8594752`: all Swift, 4 of 4 native simulations, 9 of 9 model integration, three stale mounted tests (fixed). The session's last CI run: 50822923710 (sandbox CI) on `9cfd3234`, running when this was written; its verdict is read from GitHub Actions.
- Plan [PLAN](docs/build-contract/v6.8.8.10/PLAN.md); kickoff [SESSION_4](docs/build-contract/v6.8.8.10/SESSION_4.md); report [GATE_S4](docs/build-contract/v6.8.8.10/GATE_S4.md); earlier [GATE_S3](docs/build-contract/v6.8.8.10/GATE_S3.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Questions for Ty: in GATE_S4 (mh5, carried).
