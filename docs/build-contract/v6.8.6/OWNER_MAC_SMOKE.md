# v6.8.6 — owner-Mac checklist (what the smoke panel could not judge)

The temporary smoke panel's results are owner-Mac evidence: [round 1](smoke/round-1-3936eec.json), [round 2](smoke/round-2-ff91508.json), [round 3](smoke/round-3-2b11237.json) and the [round-3 crash excerpt](smoke/round-3-senses-crash.txt). The panel was removed in Gate H.

This checklist covers only what is left. Before starting, get the latest branch and rebuild:
`git pull origin claude/inspiring-goodall-ph6z3n`, then `npm run tai:native-build`, then `npm run tai:native-check`.

## A. VERIFY: round-3 fixes, not yet seen on a Mac

These failed in round 3. Their fixes are checked on Linux only.

1. **iPhone microphone conversation.**
   - Select your iPhone in the **Mic** pill, start Qwen + Apple Intelligence and say a sentence.
   - Pass: your words appear in the feed and TAI answers.
   - If LocAI cannot hear the phone, the conversation shows: "The microphone is connected but LocAI received no audio from it…" That message is not a pass, but it is the honest outcome; tell the builder.
2. **iPhone Mirroring look.**
   - Open the iPhone Mirroring app, then say "look at my phone screen" (choose the screen if TAI asks).
   - Pass: TAI describes the phone's screen and LocAI Senses keeps running.
   - If it fails, look for `~/Library/Logs/DiagnosticReports/LocAISenses-*.ips`. A new one there means the fix did not hold.

## B. The plan's remaining items

1. **Think harder, out loud.** Have a real spoken conversation and say "think harder about …". Does the bridge line (for example "Let me think on that one."), the blue deliberating look and the spoken answer feel right?
2. **MacGPT.** Select **MacGPT** in the settings siderail, have a short conversation, then switch back to your usual option.
3. **Auto-escalation off.** In Apple Cloud settings turn **Escalate automatically** off. Ask a deep question without saying "think harder": it should stay local (no deliberating look, no cloud receipt).
4. **A new shortcut.** Add a new shortcut to the **TAI** folder in Shortcuts. In Test Lab's **Shortcuts** panel, press **Refresh**: it appears as *Discovered · not approved*. Set it to **Ask first**, then say "run my <name> shortcut": TAI asks, you say yes, it runs.
5. **A recipe.** Ask TAI for a shortcut recipe ("give me a recipe for a shortcut that …"). A **Draft recipe** card appears with **Open in Shortcuts**.
6. **Phone: camera or screen?** With both the iPhone camera (Continuity/Desk View) and iPhone Mirroring available, say "look at my phone". TAI asks which.
7. **Reduced motion.** Turn on System Settings → Accessibility → Display → Reduce motion. The deliberating look still reads clearly without spinning.
8. **Optional:** the longer echo protocol in [ECHO_AB_PROTOCOL.md](ECHO_AB_PROTOCOL.md).

Report each item as Pass, Fail (with what you saw) or Skipped. Nothing here is required for Sonnet's deterministic qualification; the qualifier records these as OWNER-MAC PENDING until you report them.
