LocAI Senses rebuilds this time: `HandsRules.swift` and `HandsExecutor.swift` changed. macOS may ask again for Accessibility for LocAI Senses: allow it.

Runs on the one code push (`f5675f64`): 50661750964 (LocAI sandbox CI) and 50661750931 (screen-geometry diagnostic): both running, not yet read.

# v6.8.8.10 session 1 is built: your stop, at most 20 minutes

0 private-cloud calls; $0 apart from a few cents of the realtime voice's provider in step 6. Each step says its minutes, calls and dollars.

1. GitHub Desktop: **Fetch origin**, then **Pull**. In Terminal, in the LocAI folder: `npm install`. Quit LocAI and start it again; wait for "Getting ready" to end. (3 minutes; 0 calls; $0)
2. TIA › Abilities › Controls: on the **Deep brain** card press **Qwen 3.5 4B**. Start a spoken conversation (the microphone in the composer) and say: "Who am I and what do you remember about me?" Then "Play Dance Gavin Dance." Then "Pause." Then "Resume." Then "Type milk and eggs in Notes." (5 minutes; 0 calls; $0)
3. Press **Gemma 4 E4B**. Say "Type milk and eggs in Notes." and "Pause." Then press **+** beside the message box, choose a Word file with a date in its header, and ask for the date changed. **Preview** opens; close it and the stage's lattice goes back around the composer. (5 minutes; 0 calls; $0)
4. TIA › Check-up › **Skills**: press **Export CSV** under each brain's replay; the brain is named above each one. (2 minutes; 0 calls; $0)
5. TIA › Abilities › This Mac › **Pressing in your apps**: read the trust line; see the **Sending** and **Deleting** rows (Ask first / On her own); turn **Her hands in your apps** off, then on, and see the rows remembered. (2 minutes; 0 calls; $0)
6. Start a **Grok Realtime** voice for 2 turns: the saved sentences are full sentences, not 3-word cuts. (3 minutes; 0 private-cloud calls; a few cents)

Also look for a quiet **Thought** pill under a reply when the model thinks; it is never spoken.

Optional, the tested form of the last-did line (Apple's on-device model only; 0 private-cloud calls; $0; a few minutes):

```
npm run probe -- --stage replay-1 --only replay-commands-line --sha $(git rev-parse HEAD)
```

Tell the session "done", with anything that did not work.

## Status and links

- Branch `claude/optimistic-dirac-hcs5bn`, from `main` at `1a9398ed`. Not released; no pull request yet.
- Plan [PLAN](docs/build-contract/v6.8.8.10/PLAN.md); kickoff [SESSION_1](docs/build-contract/v6.8.8.10/SESSION_1.md); report [GATE_S1](docs/build-contract/v6.8.8.10/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.9` and the earlier archive branches.
- Questions for Ty: in GATE_S1.
