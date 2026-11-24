# v6.8.8.1 "Scan" - close

**NOT RELEASED · NOT QUALIFIED.** The close is not written yet. Ty's owner check is first, below. Nothing here is accepted on Ty's Mac.

## Ty's owner check

**Time: about 30 minutes in all. Spend: none.** Everything runs on this Mac. The first scan after the model setup may take up to a minute, because the model compiles once.

Before anything:
1. GitHub Desktop › `claude/magical-cerf-war41e` › Pull origin. This is the branch tip, the candidate. Never check out a commit.
2. **Quit LocAI. In Terminal, in the LocAI-Studio folder, run `npm install`. Start LocAI again.**

   ```bash
   npm install
   ```

   The rule: whenever `package.json` or `package-lock.json` changed since your last pull, do this before you start LocAI. This push added no new package, but run it anyway. It is harmless.
3. SHARP's model is already set up. Only if Scan says it is not installed: run `node scripts/sharp-setup.mjs` in the LocAI-Studio folder (the `npm run sharp:setup` name comes at the close). It copies from `~/sharp-test` and ends with the licence line.

Two things hold for every step. Nothing personal is posted anywhere. Every file you export stays on your Mac unless you choose to send it.

If the native build report shows a failure, stop and tell the builder. The report is `.locai/native/report.json` in the LocAI-Studio folder. It is in a hidden folder: in Finder press ⌘ Shift . to show it.

### 1. Re-check of the eight fixes (about 12 minutes)

Conditions: Hub › Test Lab › Desk Lab, the measuring switch off. The custom droid (about 1 foot tall).
1. Press Start. Mark the corners if it asks. Set the droid down, take your hand away, select it. Look at its photo copy: note its size and outline.
2. Scan it (point at **Scan** and hold, or click). The 3D copy should land on its photo: the same size, the same outline. It should not be small. Tell me if it is off, and which way.
3. Turn it to +45 and -45 with yaw, then pitch. Look at the edges. There should be no white spray trailing back from them. If some is left, say how much (a little, some, a lot) and at which turn.
4. Turn it far (roll, or a big yaw). It should not be cut off at the edge of its box. If it is, say at which turn.
5. Read the bar under the copy. The Gaussians count should be lower than the 340,000 you guessed. About half of what lies inside the outline was a hidden layer behind the object, and that is now trimmed. **Write down the Gaussians, the frames a second and the hands rate.**
6. Camera column, under **Work area**: turn on **Pin the controls**. Grab the copy and move it. The tickers stay where they are on the screen. Enlarge or shrink it: they are placed again. Turn the switch off: the tickers follow the copy again.
7. Scan again and watch Mini TIA. During the scan her ring and her core take the rounded-box shape you see for "reading my screen". The sweep over the preview stays. When the scan ends, she goes back to her round shape.
8. Look at the preview. There is no "Capture what I’m holding" button. (The C key still starts a hand capture; see the question in GATE_D.)
9. Open the help ("How to select, lift and handle an object"). It says "Scans work best with the object lying down, face up, or held up." The **Measure held objects** help says it draws a made-up 700,000-Gaussian test shape instead of the scan.
10. Optional, not required, only if you want to try it: the package check. The 3D copy now loads on demand. If its package is missing or broken, only the 3D copy goes blank and the bar says "The 3D copy can’t be drawn: a package it needs isn’t installed. Quit LocAI, run npm install in the LocAI folder, and start it again. The photo copy stays." Do not delete `node_modules` to test this.

Then Keep:
11. Scan the droid once more and press **Keep** (name it if it asks). Quit LocAI and start it again. Put the kept object on the stage. It still has its 3D copy.

Files to export: none needed. The three numbers and what you saw are enough.

Pass if: the 3D copy lands on its photo, no white spray (or a little, which you describe), Pin the controls works both ways, Mini's ring morphs for a scan, the button is gone, the help lines are there, and the kept object has its 3D copy after restart.

### 2. Scan by voice (about 8 minutes)

Conditions: a new voice conversation in Hub › Test Lab, Qwen + Apple Intelligence, with the Desk Lab on and its desk look allowed. The mic as you usually have it.
1. Select the droid. Say "TIA, scan this". She says "Scanning it now. It takes about 15 seconds." A scan starts and the copy gets its 3D copy. (Passed on 11-24. No need to repeat it, but it is harmless.)
2. Take the selection away, with no copy on the stage. Say "TIA, scan this". One line back: "Point at what you want me to scan, then ask me again." Nothing starts.
3. Select the droid again and say it again. While it scans, press Escape. It is cancelled. The bar says "Scan cancelled. The copy stays a photo."
4. End the conversation. Open Hub › Test Lab › TIA Activity. Find one "Scanned <name>" row, and one "Scan didn’t finish" row for the cancelled one.

Files to export: the conversation, Hub › Test Lab › TIA Activity › Conversations › Export conversation › JSON.

### 3. Leftovers, typed (about 6 minutes)

Conditions: typed, so the mic does not matter. Hub › Test Lab, a new conversation. Qwen + Apple Intelligence.
1. Ask a lookup question (for example a game time). "Looking that up" is heard once, and it is not in the text.
2. Type "Give me a second." Her reply is unchanged: nothing is rewritten. A "promised, nothing started" record appears only if she promised something. It is on that turn's route record (`promiseNotStarted`), visible in the exported conversation.
3. Type "Can you look up GPT-6.2 Astra's facts?" with Qwen answering. The model-facts run starts.

Files to export: the conversation (JSON, as in step 2).

### 4. Echo, run a again (about 5 minutes)

Conditions:
- System Settings › Sound › Input: Blue Yeti. Mic pill: Blue Yeti, chosen by name. Echo cancellation: on. Set these before you press start.
- Your usual speakers. TIA's Pocket voice.
- A new voice conversation, Qwen + Apple Intelligence.

Say two turns. After each reply stay silent for 5 seconds. While the conversation is live, export the calibration report: Hub › Test Lab › TIA Voice › "Mac acceptance · voice closure" › Export calibration report. Then end the conversation and export it as JSON.

Pass if: her replies never come back as your turn, and her last word is not clipped.

### 5. The Qwen check-up (time as the screen shows)

Hub › Decision Lab › TIA's models › Overview › "Run a check-up". Run it after the last step above, so it covers the last prompt change.

### What to send back

- Per step, 1 to 5: pass or fail, and one line if it failed.
- Step 1's numbers: the Gaussians, the frames a second and the hands rate with the real scan. The measuring switch numbers only if you re-measure; that is optional, since 84 to 100 frames a second at 700,000 is already recorded.
- Any spray left, and at which turn; any cut-off at which turn.
- The names of the exported files only: the conversation JSONs and the calibration report. Not their contents, unless you choose to send them.

### Ty's results so far (11-24, on 3f1c5a53)

Ty ran part of the first owner check on the old candidate. Nothing below is a pass for this build; it is what he saw.

- **Setup.** LocAI crashed at load with "Failed to resolve import `@sparkjsdev/spark`". The owner check never said to run `npm install` after Gate D added the package. `npm install` fixed it. The check now says it first.
- **Scan by chip (old step 2).** The scan, the sweep, the status line, the tickers, the shelf round trip and Keep all work.
  - Real scan: 171,808 Gaussians, 100 frames a second, hands 19 a second.
  - Measuring switch (700,000): 84 to 100 frames a second, hands 21 to 27 a second.
  - He first took the measuring blob for a failed scan. It was the switch.
- **Scan by voice, 3.1.** Passed first try. "Scan this" got "Scanning it now. It takes about 15 seconds." Route `desk-scan`.
- **Not run yet:** the rest of scan by voice (3.2 to 3.4), leftovers, echo, and the Qwen check-up. He runs them on the next push.
- **Eight fixes asked for.** Each is in [GATE_D](GATE_D.md#re-check-fixes-ty-1124). The new check starts by re-checking them.

## The rest of this report

Written at the close.
