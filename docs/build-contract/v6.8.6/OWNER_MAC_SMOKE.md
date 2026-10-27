# v6.8.6 — owner-Mac checklist (what the smoke panel could not judge)

The temporary smoke panel's results are owner-Mac evidence: [round 1](smoke/round-1-3936eec.json), [round 2](smoke/round-2-ff91508.json), [round 3](smoke/round-3-2b11237.json) and the [round-3 crash excerpt](smoke/round-3-senses-crash.txt). The panel was removed in Gate H.

This checklist covers only what is left. Before starting, get the latest branch and rebuild:
`git pull origin claude/inspiring-goodall-ph6z3n`, then `npm run tai:native-build`, then `npm run tai:native-check`.

## A. VERIFY: the iPhone microphone (round 5)

1. **iPhone microphone, chosen in TAI** (round-5 fix; Linux-checked only).
   - **a.** Set your iPhone as the input in System Settings → Sound, pick the iPhone in TAI's **Mic** pill, and talk to TAI. This is the route already proven in round 4; it should simply work, with no need to switch TAI to System default.
   - **b.** Set System Settings → Sound back to your Yeti, keep the iPhone chosen in TAI, and talk to TAI. This is the explicit route the round-5 fix targets.
   - Pass: your words appear in the feed and TAI answers.
   - If LocAI still cannot hear the phone on **b**, it now says so plainly: either "…LocAI received no audio from it…" or "…runs at 48000 Hz but LocAI's input stayed at…". Report which.
2. **iPhone Mirroring look:** owner-verified on `25b203c` (round 3). Nothing left to do.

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
