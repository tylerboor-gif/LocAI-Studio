# v6.8.8.1 "Scan" - close

**NOT RELEASED · NOT QUALIFIED.** The close is not written yet. Ty's owner check is first, below. Nothing here is accepted on Ty's Mac.

## Ty's owner check

**Time: about 40 minutes in all. Spend: none.** Everything runs on this Mac. The first scan after the model setup may take up to a minute, because the model compiles once.

Before anything:
- GitHub Desktop › `claude/magical-cerf-war41e` › Pull origin. This is the branch tip, the candidate. Never check out a commit.
- Quit LocAI and start it again.
- SHARP's model is already set up from Gate A. Only if Scan says it is not installed: run `node scripts/sharp-setup.mjs` in the LocAI-Studio folder (the `npm run sharp:setup` name comes at the close). It copies from `~/sharp-test` and ends with the licence line.

Two things hold for every step. Nothing personal is posted anywhere. Every file you export stays on your Mac unless you choose to send it.

### 1. Pull and restart (2 minutes)

Done above. If the native build report shows a failure, stop and tell the builder. The report is `.locai/native/report.json` in the LocAI-Studio folder. It is in a hidden folder: in Finder press ⌘ Shift . to show it.

### 2. Scan by chip (about 12 minutes)

Conditions: Hub › Test Lab › Desk Lab. Use the custom droid you used in Gate A (about 1 foot tall). The Iron Man is too tall for the overhead camera. Tall things scan best lying down or held up.

First, with the measuring switch off:
1. Press Start. Mark the corners if it asks. Set the droid down and take your hand away. Select it by pointing at it.
2. Point at **Scan** on its tag and hold until the ring fills. (A click also works.)
3. Watch. The orb and the copy sweep magenta. The bar under the copy says "Scanning · about 15 seconds". It says "the first scan takes up to a minute" if the model has not compiled yet.
4. When it is done, the 3D copy appears with three tickers: left and right under it, up and down beside it, and a wheel for turning it in place.
5. Slide **yaw** and **pitch** with a pointing finger. They stop at the bright ±45° range. Faint marks beyond are only for later.
6. Grab the copy and twist your wrist. Yaw follows.
7. Turn it with two hands. The wheel (roll) follows.
8. Click a ticker and use the arrow keys. Drag one with the mouse. Both should work.
9. Put the copy on the shelf, then bring it back. The three values hold.
10. Read the bar under the copy. It shows the Gaussians, the frames a second and "hands N a second". With this scan it shows about 161,000 Gaussians. **Write down the frames a second and the hands rate.**

Then, the measuring switch:
11. Press Stop. Turn on **Measure held objects** (right-hand column). It can only be changed while the Desk Lab is stopped. Press Start.
12. Set the droid down and scan it again (or bring a copy that has a 3D copy back). The copy is now drawn from 700,000 made-up Gaussians, the size limit's worst case. The bar says "3D copy (measuring)".
13. **Write down the frames a second and the hands rate again.** Then press Stop and turn the switch off.

Then Keep:
14. Press Start, scan the droid again, and press **Keep** (name it if it asks).
15. Quit LocAI and restart it. Put the kept object on the stage. It still has its 3D copy.

Files to export: none needed. The two rates and what you saw are enough.

Pass if: the sweep and the bar line appear, the three tickers work, the values hold after the shelf, the two rates are written down, and the kept object has its 3D copy after restart.

### 3. Scan by voice (about 8 minutes)

Conditions: a new voice conversation in Hub › Test Lab, Qwen + Apple Intelligence, with the Desk Lab on and its desk look allowed. The mic as you usually have it.
1. Select the droid. Say "TIA, scan this". She says "Scanning it now. It takes about 15 seconds." A scan starts and the copy gets its 3D copy.
2. Take the selection away, with no copy on the stage. Say "TIA, scan this". One line back: "Point at what you want me to scan, then ask me again." Nothing starts.
3. Select the droid again and say it again. While it scans, press Escape. It is cancelled. The bar says "Scan cancelled. The copy stays a photo."
4. End the conversation. Open Hub › Test Lab › TIA Activity. Find one "Scanned <name>" row, and one "Scan didn’t finish" row for the cancelled one.

Files to export: the conversation, Hub › Test Lab › TIA Activity › Conversations › Export conversation › JSON.

### 4. Leftovers, typed (about 6 minutes)

Conditions: typed, so the mic does not matter. Hub › Test Lab, a new conversation. Qwen + Apple Intelligence.
1. Ask a lookup question (for example a game time). "Looking that up" is heard once, and it is not in the text.
2. Type "Give me a second." Her reply is unchanged: nothing is rewritten. A "promised, nothing started" record appears only if she promised something. It is on that turn's route record (`promiseNotStarted`), visible in the exported conversation.
3. Type "Can you look up GPT-6.2 Astra's facts?" with Qwen answering. The model-facts run starts.

Files to export: the conversation (JSON, as in step 3).

### 5. Echo, run a again (about 5 minutes)

Conditions:
- System Settings › Sound › Input: Blue Yeti. Mic pill: Blue Yeti, chosen by name. Echo cancellation: on. Set these before you press start.
- Your usual speakers. TIA's Pocket voice.
- A new voice conversation, Qwen + Apple Intelligence.

Say two turns. After each reply stay silent for 5 seconds. While the conversation is live, export the calibration report: Hub › Test Lab › TIA Voice › "Mac acceptance · voice closure" › Export calibration report. Then end the conversation and export it as JSON.

Pass if: her replies never come back as your turn, and her last word is not clipped.

### 6. The Qwen check-up (time as the screen shows)

Hub › Decision Lab › TIA's models › Overview › "Run a check-up". Run it after the last step above, so it covers the last prompt change.

### What to send back

- Per step, 2 to 6: pass or fail, and one line if it failed.
- Step 2's numbers: the frames a second and the hands rate with the real scan (about 161,000 Gaussians), and the same two with the measuring switch on (700,000).
- The names of the exported files only: the conversation JSONs and the calibration report. Not their contents, unless you choose to send them.

## The rest of this report

Written at the close.
