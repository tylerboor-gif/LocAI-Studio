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

What is new:

- **Talking over TAI, corrected.** LocAI Voice now listens for you across TAI's whole answer, not one sentence at a time, and no longer learns your voice as background noise. Loop B's barge-in failure stays on record until this loop shows the correction works on your Mac.
- **TAI's senses** (through LocAI Senses): reading text in an image you drop in, one capture of your screen when you click, sentence meaning and language, your calendar (reading, and creating an event only after you confirm a preview), and Spotlight in folders you choose. Each one is off until you turn it on, and Decision Lab → **Native capabilities** shows all of them. TAI cannot use the camera; you can test it once with the **Camera smoke** button.
- **Memory kept by LocAI, not the browser.** TAI's memory now lives in LocAI on this Mac, so clearing Chrome's data no longer erases it.
- **Apple as a Governor candidate** in Decision Lab: it can audition like the other candidates (free, on this Mac).
- **Ambient listening and Always on.** You can arm TAI to listen for "Hey TAI" while you work. While it is armed TAI shows a calm teal halo. Anything not addressed to TAI is dropped inside LocAI Voice and never stored. It turns itself off after 30 minutes (or the time you choose), when you leave Test Lab, at the end of the day and when LocAI closes. **Always on** keeps TAI's brain warm and lets it remind you before calendar events.

Allow about 60 minutes. Before you start: Apple Intelligence must be on (**System Settings → Apple Intelligence & Siri**). Have Logic Pro and a pair of headphones nearby.

### Steps

1. **Get the code.** In GitHub Desktop: **Fetch origin**, make sure **Current Branch** is `claude/gallant-volta-kh743c`, then **Pull origin**.
2. **Restart LocAI.** In the Terminal window where LocAI runs, press Control-C, then start it again the way you normally do.
3. **Run the native check.** In GitHub Desktop: **Repository → Open in Terminal**. Paste:

   ```
   npm run tai:native-check
   ```

   Both LocAI Voice and LocAI Senses have new code, so both rebuild (a few minutes). If macOS asks about **codesign**, enter your password and click **Always Allow**. Pass: the last lines say **PASS**.
4. **Talk over TAI, in all three local options.** In **Test Lab**, for each of **Qwen + Apple Intelligence**, **Apple Intelligence · on-device** and **Qwen + Apple voice (control)**: start a session, ask "Give me ten tips for recording vocals at home", and while TAI is speaking start talking normally. Pass: TAI stops, and the note under its reply says **interrupted when you spoke**. Do it once with **speakers** and once with **headphones** if you can. Also note whether TAI ever reacted to its own voice from the speakers, and whether you saw a turn repeated or a reply cancelled before it played.
5. **Compare with the old speech helper, once.** This is the comparison loop B did not get to. Stop LocAI (Control-C), then paste

   ```
   LOCAI_TAI_VOICE_PATH=legacy npm run dev
   ```

   In Test Lab choose **Qwen + Apple voice (control)** and repeat step 4 once (same question, same speakers or headphones). Write down whether it stopped. Then stop LocAI (Control-C) and start it the normal way again. (The build session expects the old helper to still fail, because it keeps the old listening code unchanged. Your result is what counts.)
6. **Try TAI's senses.** Open **Decision Lab**, choose **Native capabilities**. On each card click **Run smoke** (Vision text, NaturalLanguage, Spotlight). For **Calendar read**: click **Ask macOS for calendar access** the first time (macOS asks you; allow it for **LocAI Senses**), then **Turn on for today**, then **Run smoke**. Your next events are shown on screen only. For **Calendar create**, **Run smoke** shows a "LocAI smoke test" preview. Nothing is written unless you confirm, and confirming is optional. Then click **Run micro-bench** on each card that has one. Write down anything that says **Failed** or looks wrong.
7. **(Withdrawn Oct 18 on your instruction: never clear Chrome's data. The step below is kept only as the record of what loop C asked.)** **Check that memory survives clearing Chrome's data.** In Test Lab, open the right-hand **TAI native** panel → **TAI memory**. In **Add a memory** type `The studio cat is called Pixel` and click **Add**. Now clear LocAI's site data in Chrome: click the small icon at the left of the address bar → **Site settings** → **Delete data** (Chrome's wording can vary slightly). Reload the page, open **TAI memory** again: pass if "The studio cat is called Pixel" is still there. Then ask TAI in a session "What is the studio cat called?" (it should say Pixel), and finally click **Delete** on that memory.
8. **Run an Apple audition in Decision Lab.** In **Decision Lab**, choose **Apple Intelligence (on-device)** as the candidate, tick a few **Seed cases**, click **Preview selected cases**, then **Approve evidence and run** (free, on this Mac). Pass: the run completes and shows Apple's answers. Apple is not promoted; leave the promotion card as it is.
9. **Arm ambient listening.** In **Test Lab**, choose **Qwen + Apple Intelligence** (do not start a session). In the right-hand rail find **Ambient · always on** and click **Arm ambient listening**. Pass: TAI shows its calm teal halo and the label **Ambient · listening for "Hey TAI"**. Then:
   - Say "Hey TAI, what time is it?" TAI should answer.
   - Say something to the room that does not start with "Hey TAI" (for example "I need to finish this mix"). TAI should do nothing.
   - Play some music out loud for about 30 seconds, including a moment where you say "Hey TAI" over it. TAI should not react.
   - Leave Test Lab (open any other page), then come back. The panel should say **Ambient listening ended: Test Lab was hidden.**
10. **Record in Logic Pro while ambient listening is armed.** Arm ambient listening again (step 9), switch to Logic Pro and record about two minutes (voice or an instrument through your usual interface), then play it back. Pass: no dropouts, clicks or "disk too slow" / "sample rate" messages. Then come back to Test Lab (ambient listening will have turned itself off when Test Lab was hidden; that is expected).
11. **Turn on Always on (optional reminder check).** In **Ambient · always on**, switch on **Always on**. Make sure **Calendar read** is on (step 6). If you want to see a reminder, put a test event in Calendar about 15 minutes from now; a **TAI: "…" starts at …** note should appear in this panel about 10 minutes before it (click **Refresh** if Test Lab was open the whole time). Click **Got it** to dismiss it. Switch Always on off when you are done if you prefer.
12. **Run the loop's checks.** In the **TAI native** panel open **Acceptance**. **Mac loop C** is already selected. Click **Run this loop's checks**. For **Screen capture** and **Camera smoke**, click their buttons once (macOS will ask for permission the first time; the camera light comes on for a moment). Answer the Yes/No questions. Then click **Export report** (saves `locai-native-acceptance-<date>.json` to Downloads).
13. **Hand back the results.** Upload two files to the build session:
    - `.locai/native/report.json` (to open its folder, paste in the Terminal from step 3: `open .locai/native`)
    - `locai-native-acceptance-<date>.json` from Downloads

    Please also write one line for each of steps 4–11 (worked / didn't, plus anything odd). For step 4 give speakers or headphones and the result in each option, and for step 5 the old helper's result.

If the build fails in step 3, only steps 1, 3 and 13 repeat after the next fix.

### What "pass" looks like

- The native check says **PASS**.
- Talking over TAI stops it in all three local options, and the note says **interrupted when you spoke**. Loop B's barge-in failure is closed only by this.
- Each sense's smoke works, the camera stays unavailable to TAI except for your one smoke click, and nothing is written to your calendar unless you confirmed.
- (Withdrawn: memory surviving a Chrome data clear is not tested on your Mac.) "The studio cat is called Pixel" survives clearing Chrome's data.
- An Apple audition completed in Decision Lab.
- Ambient listening arms, shows its halo, answers "Hey TAI", ignores other talk and music, and turns off when you leave Test Lab.
- Logic Pro records without dropouts while ambient listening is armed.
- The loop C Acceptance checks pass (several by your Yes).

### If something in loop C fails

Stop and upload what you have. In particular, if talking over TAI still does not stop it (step 4), the build session needs the step 5 comparison and the exported report: LocAI Voice now counts, without any words or audio, how many interruptions it heard, how many were too quiet, and how many it rejected as TAI's own voice. If ambient listening misbehaves or Logic Pro shows dropouts, click **Disarm** (or leave Test Lab). Nothing else in LocAI depends on ambient listening.

### Loop C result — PARTIAL / NOT ACCEPTED (October 18, 2026)

Acceptance: **4 PASS / 6 FAIL / 3 NEEDS OWNER.** Passed: reading text in the bundled image, the camera smoke, sentence meaning and language, and reading your calendar. Failed: screen capture (0 lines), the calendar preview time, memory, ambient listening and Spotlight. The Logic Pro "No" is recorded as **not tested** (you skipped it on purpose), not as dropouts. Not tested: Always on and the Apple audition (you deferred it because Decision Lab showed Qwen's details while Apple was selected). The automatic barge-in check found LocAI Voice stopped. Your live results count instead: talking over TAI worked with headphones in Qwen + Apple Intelligence, and did not work in Apple Intelligence on its own or in the control. The old helper failed too, and in hybrid it repeated turns and cancelled replies. Ambient listening armed, but "Hey TAI" was never recognized.

What the build session found and changed, in plain words:

- **Memory:** a real bug, now fixed. TAI sent remembered facts to Qwen in a way Qwen's worker refuses, so any Qwen reply that used a memory failed. Your stored memories were never affected.
- **Calendar preview:** it really did add one hour too many. Fixed.
- **Spotlight:** the smoke file was in a hidden folder, and Spotlight never looks inside hidden folders. It is now in a visible folder called `locai-spotlight-smoke` in the LocAI folder, and the smoke waits a few seconds for Spotlight to catch up.
- **Screen capture:** Apple's text reader ignores text smaller than 1/32 of the picture's height, which is most text on a whole screen. That is now set much smaller. If a capture comes back nearly blank, LocAI says so and suggests restarting LocAI Senses.
- **Apple in Decision Lab:** Apple now shows its own readiness card instead of Qwen's.
- **"Hey TAI":** the build session cannot hear your voice, so LocAI Voice now records *why* each phrase did not wake TAI, as a category only (for example "began with your name 'Ty'"), never the words. Your name is still not a wake phrase. If the check says the recognizer writes TAI as "Ty", you can choose to add "Hey Ty" yourself.
- **Talking over TAI:** the code is the same in every option, so the difference comes from how each option answers or from the room. LocAI now counts, for each option separately, whether an interruption was too quiet, too short or taken for TAI's own voice. The counts stay readable after the session ends.

### Loop C re-check — only what needs your Mac (about 20 minutes)

Never clear Chrome's data. No calendar event is created unless you confirm one yourself.

1. **Get the code and rebuild.** GitHub Desktop: **Fetch origin**, **Pull origin** on `claude/gallant-volta-kh743c`. Restart LocAI (Control-C, then start it as usual). In Terminal paste `npm run tai:native-check`. Both apps rebuild. Pass: **PASS**.
2. **Talk over TAI in the two options that failed.** In Test Lab, with **headphones** (the same as when hybrid passed), do this once in **Apple Intelligence · on-device** and once in **Qwen + Apple voice (control)**: ask "Give me ten tips for recording vocals at home" and start talking normally while TAI speaks. Note whether TAI stopped each time. If you can, repeat both once with speakers.
3. **Say "Hey TAI" three times.** Choose **Qwen + Apple Intelligence**, click **Arm ambient listening**, then say "Hey TAI, what time is it?" three times, pausing between them. Click **Disarm**.
4. **Run the loop's checks.** In **TAI native → Acceptance** (Mac loop C is selected) click **Run this loop's checks**. Click **Capture my main display** once, with a window full of text open. Answer the questions. The barge-in and ambient checks now show what LocAI Voice counted, even after the sessions ended.
5. **Export and upload.** Click **Export report** and upload `locai-native-acceptance-<date>.json` with a line on step 2 (stopped or not, in each option, headphones or speakers). Then continue with **Final acceptance** below before uploading, if you have the time; it uses the same rebuild.

Optional, only if you want to, and still **not tested** until you do: the Apple audition in Decision Lab (Apple now shows its own card), Always on, and a Logic Pro recording while ambient listening is armed.

### Loop C re-check result — still PARTIAL (October 18, 2026)

Acceptance: **7 PASS / 3 FAIL / 3 NEEDS OWNER.** Now passing: reading the bundled image, sentence meaning, calendar read, the calendar preview, Spotlight, screen capture of large text, and the camera safeguards. Memory works: Apple recalled the test fact, and you saw Qwen recall one too. Still failing: talking over TAI (Apple Intelligence on its own and the control), and ambient listening (this export was taken before your "Hey Ty" experiment, which worked). Logic Pro and Always on remain **not tested**.

What was found and changed, in plain words:

- **Talking over TAI:** LocAI Voice only counts you as interrupting when your voice stays above a loudness line for a fifth of a second. Two things stopped that ever happening. Any short dip between syllables restarted the count. And the line was fixed at a level that a studio interface at normal gain may never reach. Now short dips don't restart it, and the line adapts to *your* measured speaking level (never below a safe minimum). The checks that stop TAI's own voice from interrupting it are unchanged. LocAI Voice now also reports how loud you were when it refused, as numbers only, so if this still fails your next export will say why.
- **"Hey TAI":** Apple's recognizer hears "TAI" as your name. There is now a switch, **Also answer to "Hey Ty"**, off until you turn it on; "Ty" on its own still never wakes TAI.
- **Screen text:** Apple's text reader looks at a very large screen at reduced detail, so small text disappears. LocAI now also reads the screen in overlapping sections at full detail, and still reads it whole, which is how your large-text test passed.
- **Calendar create:** LocAI sent the time with milliseconds, and LocAI Senses only accepted whole seconds. Fixed. No event was created.
- **Apple audition:** with all your providers connected, most seed cases list so many models that the evidence alone is larger than Apple's on-device limit. Decision Lab now tells you *before* running which cases Apple can take and why the others can't; it never shortens the evidence.

### Loop C re-check 2 — only what needs your Mac (about 20 minutes)

Never clear Chrome's data. No calendar event is created unless you separately choose to create one. Don't run the speed pass or the Final checks yet.

1. **Get the code and rebuild.** GitHub Desktop: **Fetch origin**, **Pull origin** on `claude/gallant-volta-kh743c`. Restart LocAI. Paste `npm run tai:native-check`. Both apps rebuild. Pass: **PASS**.
2. **Talk over TAI, with headphones,** once in **Apple Intelligence · on-device** and once in **Qwen + Apple voice (control)**: ask "Give me ten tips for recording vocals at home" and talk normally while TAI speaks. Before that, in each session, ask TAI one ordinary question first, so LocAI Voice can measure your speaking level.
3. **Wake TAI with "Hey Ty".** In Test Lab → **Ambient · always on**, switch on **Also answer to "Hey Ty"**, choose **Qwen + Apple Intelligence**, click **Arm ambient listening** and say "Hey Ty, what time is it?". Note whether TAI **answered out loud**. Click **Disarm**.
4. **Capture ordinary screen text.** Open a normal window with ordinary-size text (for example this document). In **TAI native → Acceptance**, click **Capture my main display** and compare the text shown.
5. **Apple audition (optional).** In **Decision Lab**, choose **Apple Intelligence (on-device)**, tick a few seed cases (image cases fit best), click **Preview selected cases**. The preview lists any case Apple can't take and why. Then **Approve evidence and run**.
6. **Run the loop's checks and export.** **Run this loop's checks**, answer the questions, **Export report**, and upload it with a line each for steps 2–4.

## Final acceptance (after M10)

Do this together with the loop C re-check above (same session, no extra rebuild). About 15 minutes more. TAI speaks aloud during the speed pass.

1. **Run the speed pass once.** Stop any live session. In **TAI native → Speed pass · whole turns**, leave all three options ticked and click **Run speed pass**. TAI starts each option, answers four short questions aloud, and stops (about a minute per option; keep LocAI's Qwen running). This first run becomes the macOS 26.5.2 baseline for each option.
2. **Run the Final checks.** In **Acceptance**, choose **Final** and click **Run this loop's checks**. **Speed pass** should pass. For **Handoff**, read `docs/build-contract/v6.8.5/HANDOFF.md` first (it lists every result as recorded, what was fixed, what was not tested and what is still open), then answer Yes or No.
3. **Export and upload** the Final report with the loop C one.

What "pass" means here: baselines are recorded and you have reviewed the handoff. It is **not** a release, and it does not turn any earlier failure into a pass.


### Loop C round 3 result — 8 PASS / 1 FAIL / 4 NEEDS OWNER (October 18, 2026)

Recorded as you reported it (full table in HANDOFF, "Mac loop C round 3"). Passing: reading the bundled image, sentence meaning, calendar read, calendar preview, the Apple audition, Spotlight, **screen capture of ordinary text (202 lines)**, and the camera safeguards. You also saw: Qwen recall a memory you typed in; a real calendar event created after you confirmed it; and TAI **answer aloud after "Hey Ty"**. Still failing: talking over TAI, in all three local options, with headphones. Not tested (your choice, not failures): Logic Pro, Always on, the speed pass and the Final checks.

What the build session found about talking over TAI, in plain words: LocAI Voice judged your loudness on a different copy of the microphone signal than the one Apple's recognizer hears, and the "room noise" baseline it compares you against could never settle during a normal back-and-forth. Together, that meant your normal voice never counted as loud enough, even though Apple heard every word. Both are fixed. Your Yeti's real levels now show live in **TAI Tuning**, and you can adjust the sensitivity there without rebuilding anything.

## Voice closure check — one focused session (about 15–20 minutes)

Never clear Chrome's data. Don't run the speed pass or the Final checks. Calendar, memory, senses and the Apple audition already passed: no need to repeat them.

**A. Get the code and check the apps (2 min).** GitHub Desktop: **Fetch origin**, **Pull origin** on `claude/gallant-volta-kh743c`. Restart LocAI. In Terminal paste `npm run tai:native-check`. LocAI Voice rebuilds. Pass: **PASS**. If the Voice build fails, copy the error into your report; nothing else is affected.

**B. Look at your microphone in TAI Tuning (3 min).** Blue Yeti Pro on direct USB, headphones on. In **Test Lab** start **Qwen + Apple Intelligence** from TAI Companion as usual and ask TAI one ordinary question. Then click the **TAI Tuning** pill next to TAI Companion (TAI keeps running; he moves to the corner). Under **Live readings**:
- **Input format** shows your Yeti's real layout (for example "48 kHz · 2 ch · float32 · non-interleaved").
- Talk normally: the green **Recognizer signal** bar should move with your voice. This is now the exact signal Apple's recognizer hears and the one the interruption gate measures.
- **Your level** should appear (the amber mark) after you've talked a little. **Threshold** (the solid line) should sit to the left of where your speaking voice peaks.
- The **Device channels** bars are for diagnosis only. Note whether one channel is much quieter than the other.

**C. Talk over TAI in each local option (5 min).** With headphones, in each of **Apple Intelligence · on-device**, **Qwen + Apple voice (control)** and **Qwen + Apple Intelligence**: ask "Give me ten tips for recording vocals at home" and talk normally while TAI speaks ("wait, hold on a second"). Pass: TAI **stops speaking** and the transcript says "interrupted when you spoke". In TAI Tuning, **Barge-ins** and **Reached TAI / Interrupted / Replies stopped** go up. You can switch to TAI Tuning while TAI is talking and watch the meter as you interrupt.
- If TAI doesn't stop: look at **Live readings** while you talk over him. If your voice stays left of the threshold, lower **Starting threshold** (before your level is measured) or **Relative microphone threshold** a step or two and click **Apply**. If the hold bar fills only part way, raise **Quiet-gap tolerance** or lower **Speech energy hold**. Try again; no restart needed.
- If TAI ever stops by himself while you're silent: click **Restore defaults** (or raise **Noise-floor multiplier**) and note it in the report.

**D. Live tuning without restarts (2 min).** During a session, move one slider (for example **Final-turn completion delay** to 1200 ms), click **Apply**. Check: the line under the buttons says LocAI Voice uses the new revision; the page did not reload; TAI did not restart, re-greet or lose the conversation; the microphone did not reconnect. Click **Revert**: the previous value returns.

**E. Navigation continuity (1 min).** Switch **TAI Companion → TAI Tuning → TAI Companion** a few times, also while TAI is talking. The same conversation, the same TAI visual and settings, and the same session should remain. (Leaving Test Lab entirely still stops the microphone, on purpose.)

**F. Save and restore (2 min, when you're done testing continuity).** With values you're happy with applied, click **Save calibration** (the badge turns to "Saved calibration"). Restart LocAI when convenient, open TAI Tuning: it should say **Saved calibration** with the same fingerprint, and LocAI Voice gets those values when the next voice session starts.

**G. Answer and export (2 min).** In TAI Tuning → **Mac acceptance · voice closure**, answer each line Yes / No / Not tested, then **Export calibration report**. Also run **TAI native → Acceptance → Run this loop's checks** and **Export report** as before (the barge-in check now carries the channel and level counts). Upload both files.

What this does **not** do: it is not a release or a qualification, and it doesn't change any earlier result. Logic Pro, Always on, the speed pass and the Final checks stay **not tested** until you choose to run them.
