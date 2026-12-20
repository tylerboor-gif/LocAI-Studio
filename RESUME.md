**LocAI Senses rebuilds this time:** session 2 adds `DesktopBridgeModule.swift` (with `DesktopBridgeRules.swift` and `DesktopPasteboardAccess.swift`). macOS may ask again for Accessibility for LocAI Senses: allow it. When you first use each Desktop Bridge switch, macOS may ask once to let LocAI Senses control Finder, Google Chrome or Safari (Automation), and once for the clipboard: allow each. **LocAIEvals changes too:** `scripts/tai-native/evals/Sources/LocAIEvalsCore/Skills.swift` compiles on your Mac at your next check-up.

Run 50675734044 on `90dde74e` (sandbox CI): every Swift compile, all 4 native simulations and 538 of 539 quick-lane files passed; the one red file, `tai-persona-registry.tsx`, was a new test spelling her identity sentence in its own source, fixed in a `[skip ci]` commit and passing here (no new run).

# v6.8.8.10 session 2 is built: your stop, at most 20 minutes

0 private-cloud calls; $0. Each step says its minutes, calls and dollars.

1. GitHub Desktop: **Fetch origin**, then **Pull**. In Terminal, in the LocAI folder: `npm install`. Quit LocAI and start it again; wait for "Getting ready" to end. Allow Accessibility for LocAI Senses if macOS asks. (3 minutes; 0 calls; $0)
2. TIA › Abilities › Controls: on the **Deep brain** card press **Qwen 3.5 4B**. Start a spoken conversation and say: "Who am I and what do you remember about me?" She answers from your real memories even right after a few commands. Listen for a short line ("One moment.", "Let me think.") when she takes more than a second; the lines change from turn to turn. (3 minutes; 0 calls; $0)
3. Press **Gemma 4 E4B**. Press **+** beside the message box, choose the Word file with a date in its header, and ask for the date changed. Either the copy is made, or she says it did not work in different words each time; the turn's record then names the call's key names (`route.document.why`). (4 minutes; 0 calls; $0)
4. TIA › Abilities › **This Mac**: turn on **See your Finder selection**, **See your active browser tab address** and **Read your clipboard when you ask**. Select a file in Finder, open a page in Chrome, copy a harmless sentence. Ask TIA: "What file do I have selected?", "What page do I have open?", "Summarize what I just copied." Optionally copy `482913` and ask again: she says the clipboard was not read. (5 minutes; 0 calls; $0)
5. TIA › Check-up › **Skills**: run a **Quick check-up** on **Gemma** (0 private-cloud calls). Under **Latest results**, press **Export CSV** beside Gemma's row: the file is named `locai-tia-checkup-gemma4-e4b-…csv` and has a `localModel` column. Look for `w03`, `t02`, `i01` and `i04` passing. (4 minutes; 0 calls; $0)
6. TIA › **Memory**: press **Prune test-era memories**. It shows how many memories test runs left and why; press **Remove them** only if you want them gone (your own and imported memories are never among them). (1 minute; 0 calls; $0)

Tell the session "done", with anything that did not work.

## Status and links

- Branch `claude/optimistic-dirac-hcs5bn`. Not released; no pull request yet. Session 1's run 50661750964 was green on `f5675f64`.
- Plan [PLAN](docs/build-contract/v6.8.8.10/PLAN.md); kickoff [SESSION_2](docs/build-contract/v6.8.8.10/SESSION_2.md); report [GATE_S2](docs/build-contract/v6.8.8.10/GATE_S2.md); session 1 [GATE_S1](docs/build-contract/v6.8.8.10/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.9` and the earlier archive branches.
- Questions for Ty: in GATE_S2.
