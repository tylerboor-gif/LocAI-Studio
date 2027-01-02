# v6.9.1 session 1: a 6-minute check on your Mac and iPhone

> Everything here is free ($0) with your local model or Apple's private cloud as her deep brain. **If something is not right,** tell Claude the step and what you saw or heard.

v6.9.0 is merged. v6.9.1 is four sessions; this is the first ([PLAN](docs/build-contract/v6.9.1/PLAN.md)). What changed: she has one short list of tools whichever brain answers, one card of what she can do, and nothing guesses at your words before she reads them.

## The check

### 1. Pull, restart, reload (1 minute)

1. Pull `claude/sweet-babbage-bfjtf3` in GitHub Desktop, then **stop LocAI's launcher and start it again.**
2. Close LocAI's tab in Chrome and open a new one. On the iPhone tap "App updated".

**Zero Swift changed: no Mac app needs a rebuild.** `npm run tai:native-check` should say all five are up to date.

### 2. Done at a word, with no model (1 minute)

| Say | Expect |
|---|---|
| "Set a 30 second timer for tea" | "Timer set" at once |
| "How much time is left on my timer?", then "Cancel my timer" | Both at once |
| Play a song in Music yourself, then say "Pause." Then "Resume." | It pauses and goes on, at once |
| "Good morning, TIA" | Your morning brief, if one is waiting |

### 3. Straight to her, with no wait before (2 minutes)

| Say | Expect |
|---|---|
| "Why does a kettle whistle?" | An answer, no search |
| "Stop talking about that" | She answers. Your music does not stop |
| "Open Safari and search for the Raleigh farmers market hours" | One Safari search |
| "What did we talk about yesterday?" | She looks in her memory and says the date |
| "TIA, remind me every 30 minutes to stretch" | She can't set repeating ones yet, and offers one. **No card** |
| "What is 15% of 84.50?" | 12.675 (or 12.68) |

### 4. The first turn on your iPhone (1 minute)

1. With your **local model** as her deep brain, restart LocAI's launcher, then at once open TIA on the iPhone and say "Book parking on the practice site for a trip leaving *(a date)* and coming back *(a date)*".
2. Expect her browser to open and her voice to come without the 32-second wait of January 2. Say "no" when she asks.
3. Then, in TIA, **Export conversation** and send Claude the file: it shows whether a warm read ran beside that turn.

### 5. A switch is a switch (1 minute)

Turn **Add a calendar event** off in Abilities, and ask her to add one. She says it is switched off. Turn it on again.

## Changed for you without asking

**Abilities › Automations & Retention › Advanced › Mac commands** now starts with every pill off. That read took 2 to 5 seconds before nearly every turn. A pill you light stays lit. With no brain that has her tools (Apple's cloud limited and your local model without them), it still runs on its own.

## Status and links

- This session: [GATE_S1](docs/build-contract/v6.9.1/GATE_S1.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- CI: green, [53268582050](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/53268582050) on `f656fd1a`.
- No pull request is open. Not merged, and the milestone grid has not run: both are yours, after session 4.
- Next: session 2 (which brain answers and what it costs, a wall for Apple's background allowance, stars for what was wrong, repeating timers), on its own kickoff.
- Still open from v6.9: your 10-minute Safari check, then the desktop app wrapper.

## Questions for Ty

None.
