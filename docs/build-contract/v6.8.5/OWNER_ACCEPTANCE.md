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

Written when M3–M5 are built.

## Mac loop C — senses, memory, always-on (after M6–M9)

Written when M6–M9 are built.

## Final acceptance (after M10)

Written when M10 is built.
