# LocAI v6.8.5 — owner checks, loop by loop

Plain-language steps for Ty. Each loop ends with two files to upload to the build session. You never need to edit code. If anything looks wrong, stop and upload what you have; a failed check is useful information, not a problem you have to solve.

**Build branch:** `claude/gallant-volta-kh743c`

---

## Mac loop A — TAI's own native apps (after M1)

What was built: TAI now has two small Mac apps of his own, **LocAI Voice** (listening and speaking) and **LocAI Senses** (future senses; in this loop it only answers "I'm here"). LocAI starts them in the background. The point of this loop is to check that macOS gives the microphone permission to **LocAI Voice** instead of Terminal, that the permission is remembered after a rebuild, and that LocAI restarts an app that crashes. There is also a new "TAI native" panel in Test Lab that shows main-thread stalls.

### One-time setup: create the signing certificate (about two minutes)

Skip this if you already did it. It lets macOS remember TAI's permissions across rebuilds.

1. Press Command-Space, type **Keychain Access**, press Return.
2. Menu bar: **Keychain Access → Certificate Assistant → Create a Certificate…**
3. **Name:** `LocAI Local Code Signing`. **Identity Type:** Self-Signed Root. **Certificate Type:** Code Signing. Click **Create**, then **Continue** and **Done**.
4. Check it exists. In Terminal, paste:

   ```
   security find-identity -p codesigning | grep "LocAI Local Code Signing"
   ```

   You should see one line containing `LocAI Local Code Signing`.

### Steps

1. **Get the code.** In GitHub Desktop: click **Fetch origin**, then **Current Branch** → choose `claude/gallant-volta-kh743c`, then **Pull origin**.
2. **Restart LocAI.** In the Terminal window where LocAI is running, press Control-C. Then start it again the way you normally do (usually `npm run dev`).
3. **Run the native check.** In GitHub Desktop: **Repository → Open in Terminal**. Paste:

   ```
   npm run tai:native-check
   ```

   The first run compiles the two apps and takes a minute or two. If macOS asks whether **codesign** may use the key "LocAI Local Code Signing", type your Mac password and click **Always Allow**. The last lines say **PASS** or **FAIL**.
4. **Give LocAI Voice the microphone.** In LocAI, open **Test Lab**, choose **Local Qwen + Apple voice** in the selector and start a session. macOS should ask whether **"LocAI Voice"** may use the microphone (and possibly speech recognition). Click **Allow**. Say a short sentence and check TAI writes down what you said and answers out loud.
   - If the prompt names **Terminal** instead of LocAI Voice, write that down; it means this check failed.
5. **Look in System Settings.** Open **System Settings → Privacy & Security → Microphone**. **LocAI Voice** should be listed and switched on.
6. **Check the permission survives a rebuild.** Back in the Terminal from step 3, paste:

   ```
   npm run tai:native-check -- --rebuild
   ```

   Then start a Test Lab voice session again. Pass means macOS does **not** ask about the microphone again, and the check says `LocAI Voice microphone permission: granted`.
7. **Run the loop's checks in LocAI.** In Test Lab, open the right-hand panel, find **TAI native**, open **Acceptance**, keep **Mac loop A** selected and click **Run this loop's checks**. Answer the Yes/No questions (one asks you to look in System Settings, one asks whether you heard a test sentence, one asks whether interrupting stopped speech at once). Then click **Export report**; it saves a file named like `locai-native-acceptance-2026-10-18.json` to your Downloads folder.
8. **Hand back the results.** Upload two files to the build session:
   - `.locai/native/report.json` from the LocAI folder. To open that folder in Finder, paste in the Terminal from step 3:

     ```
     open .locai/native
     ```

   - the `locai-native-acceptance-….json` file from Downloads.

If the build fails in step 3, only steps 1, 3 and 8 repeat after the next fix.

### What "pass" looks like

- The native check ends with **PASS**, and both apps report as built and signed with `LocAI Local Code Signing`.
- macOS's microphone prompt and System Settings name **LocAI Voice**, not Terminal.
- After `--rebuild`, no new microphone prompt appears.
- TAI hears and speaks through LocAI Voice in Test Lab.
- The report shows LocAI Senses answering and coming back after being stopped on purpose.
- The **Speed · main-thread stalls** panel shows entries (the Acceptance stall check makes one on purpose).

### If voice stops working and you need it back today

LocAI keeps the old speech helper behind a switch until this loop passes. In the Terminal from step 3, paste:

```
echo "LOCAI_TAI_VOICE_PATH=legacy" >> .env
```

then restart LocAI (step 2). Tell the session you did this. To go back to LocAI Voice later, remove that line from the `.env` file (the session can give you the exact command).

---

### Loop A result — PASS (October 17, 2026)

5/5 acceptance checks passed; native check and forced rebuild passed; LocAI Voice holds the microphone permission. Natural barge-in during real conversation is tracked separately and will be checked in loop B.

---

## Mac loop B — Apple Intelligence (after M3–M5)

What is new: TAI can now use **Apple Intelligence** (Apple's on-device model) through LocAI Senses. Three ways to talk to TAI on this Mac:

- **Qwen + Apple Intelligence** — Apple decides who should answer each turn. Short, simple questions it answers itself (fast); anything needing thought or fresh information goes to Qwen. Every decision is recorded, never spoken.
- **Apple Intelligence · on-device** — Apple's model answers everything.
- **Qwen + Apple voice (control)** — exactly how TAI worked before, for comparison.

Every turn is now recorded on this Mac (timings, who answered, whether you re-asked), and Test Lab has benchmarks so we can compare before and after a macOS upgrade. Allow about 30–40 minutes.

Before you start: Apple Intelligence must be on (**System Settings → Apple Intelligence & Siri**).

### Steps

1. **Get the code.** In GitHub Desktop: **Fetch origin**, make sure **Current Branch** is `claude/gallant-volta-kh743c`, then **Pull origin**.
2. **Restart LocAI.** In the Terminal window where LocAI runs, press Control-C, then start it again the way you normally do.
3. **Run the native check.** In GitHub Desktop: **Repository → Open in Terminal**. Paste:

   ```
   npm run tai:native-check
   ```

   LocAI Senses has new code, so it rebuilds (a minute or two). If macOS asks about **codesign**, enter your password and click **Always Allow**. Pass: the last lines say **PASS**, and `Apple model (Apple Intelligence): available`.
4. **Talk to Qwen + Apple Intelligence.** In **Test Lab**, choose **Qwen + Apple Intelligence** and start a session. At the top of the right-hand **TAI native** panel, the **Apple Intelligence** light should say **Ready**. Then say, one at a time:
   - "What is twelve times twelve?" — the note under TAI's reply should say **Apple answered** (with the time to the first word).
   - "Explain why a mix can sound muddy and how to fix it." — the note should say **Apple routed in … → Qwen**.
   While TAI thinks, the Apple light should change (Routing, Answering) and go back to Ready.
5. **Talk over TAI (the natural barge-in check).** Still in that session, ask: "Give me ten tips for recording vocals at home." While TAI is speaking, start talking normally. Pass: TAI stops speaking, and the note under its reply says **interrupted when you spoke**. Write down whether you used **speakers or headphones**. If you can, try it once with each.
6. **Try Apple Intelligence on its own.** Stop the session, choose **Apple Intelligence · on-device**, start again and ask "What does a compressor do?" Pass: TAI answers aloud.
7. **Check the control is unchanged.** Choose **Qwen + Apple voice (control)** and ask the same question. Pass: it behaves as it did before this build, and there is no "Apple routed" note.
8. **Run the benchmarks.** In the **TAI native** panel, open **Benchmarks**. Click **Run** on each of the seven suites, one at a time (each takes from under a minute to a few minutes; suite 3 needs Qwen, so keep LocAI's Qwen running). For suite 3, open **Blind A/B** and click which answer is better for each question. Then click **Export benchmark record**. This saves `locai-afm-bench-25F84-<date>.json` to Downloads: it is the macOS 26.5.2 baseline.
9. **Run the loop's checks.** Open **Acceptance** in the same panel. **Mac loop B** is already selected. Click **Run this loop's checks** and answer the Yes/No questions. Then click **Export report** (saves `locai-native-acceptance-<date>.json` to Downloads).
10. **Hand back the results.** Upload three files to the build session:
    - `.locai/native/report.json` (to open its folder, paste in the Terminal from step 3: `open .locai/native`)
    - `locai-native-acceptance-<date>.json` from Downloads
    - `locai-afm-bench-25F84-<date>.json` from Downloads

    Please also write one line for each of steps 4–7 (worked / didn't, plus anything odd), and speakers or headphones for step 5.

If the build fails in step 3, only steps 1, 3 and 10 repeat after the next fix.

### What "pass" looks like

- The native check says **PASS** and Apple's model is **available**.
- In Qwen + Apple Intelligence, simple questions say **Apple answered** and harder ones **→ Qwen**; the Apple light moves while TAI works.
- Apple Intelligence on its own answers aloud; the control behaves as before.
- Talking over TAI stops it, and the note says **interrupted when you spoke**.
- The **Intelligence · last 50 turns** section shows your turns from this session.
- All seven benchmarks have results and the export file exists.
- The loop B Acceptance checks pass (the barge-in and benchmark ones by your Yes).

### If talking over TAI does not stop it (step 5)

That is useful evidence, not a failure of this build by itself (it was first seen on v6.8.4.3). To compare with the old speech helper once: stop LocAI (Control-C), then paste

```
LOCAI_TAI_VOICE_PATH=legacy npm run dev
```

repeat step 5 with **Qwen + Apple voice (control)**, and note whether it behaves differently. Then stop LocAI and start it the normal way again.

### Loop B result — PARTIAL / NOT FULLY ACCEPTED (October 17, 2026)

Native check PASS (Apple Intelligence available). Apple Intelligence on its own, the hybrid routing and the control worked. All seven benchmarks ran and were exported: that file is the macOS 26.5.2 baseline. Acceptance: 3 PASS, 1 FAIL.

**Talking over TAI (natural barge-in) did not reliably stop it**, in every local mode. This stays recorded as a failure. (The acceptance check itself said FAIL because LocAI Voice was not running when it ran; that does not explain what you saw, and both records stand.) The comparison with the old speech helper was not done.

What the build session found, in plain words: TAI speaks a long answer one sentence at a time, but the part that listens for you only paid attention to one sentence at a time, and it also "learned" your own question as background noise, so your normal voice could count as too quiet. The same code is in the old helper, so the old helper is expected to behave the same (not yet checked on your Mac). LocAI Voice has been corrected; the old helper is left exactly as it was, so you can compare them in loop C. Your other notes (TAI hearing its own voice from the speakers, repeated turns, replies cancelled before they played) trace to the same listening code and are addressed by the same correction. The Event Horizon resting stutter is older than this build and is noted for later.

## Mac loop C — senses, memory, always-on (after M6–M9)

Written when M6–M9 are built.

## Final acceptance (after M10)

Written when M10 is built.
