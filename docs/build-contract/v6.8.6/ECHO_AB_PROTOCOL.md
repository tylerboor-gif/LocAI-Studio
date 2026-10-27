# v6.8.6 — Echo cancellation · Test: the longer before/after protocol (optional)

The Gate S smoke panel runs a **short automated A/B** (check 10): TAI speaks one fixed passage through the speakers while the selected microphone listens, once with echo cancellation off and once on, and records LocAI Voice's `bargeInStats` counters, whether the recognizer picked up TAI's own words, and the SoundGate/level readings. This page is for a **longer real-use comparison** if you want more than that before choosing a default. It is not a build blocker, and echo cancellation stays **off by default** until you decide.

## Setup (same both times)

- Same room, same speaker volume, same microphone (System default, or the one you chose in the composer's **Mic** pill). Note which one.
- No headphones. Headphones make the comparison meaningless.
- Mode: **Qwen + Apple Intelligence**. Interruption policy as you normally use it (note it).
- Before each run: TAI Tuning › Voice › note the counters shown, or use the smoke panel's **Copy results** to capture them.

## Run A — echo cancellation off

1. Composer **Mic** pill → make sure **Echo cancellation · Test** is unchecked. Start a session.
2. Talk with TAI for about **five minutes** in your normal way. Include at least:
   - three questions that make TAI give a long answer (so he talks for 15 s or more);
   - two times where you deliberately talk over him to interrupt;
   - one stretch where you stay quiet while he finishes a long answer.
3. Stop the session. Write down: how many times TAI interrupted **himself** (stopped or answered his own words); how many of your real interruptions worked; anything about other audio on the Mac.

## Run B — echo cancellation on

4. Composer **Mic** pill → check **Echo cancellation · Test**. (It applies the next time the mic starts.) Start a new session.
5. Repeat step 2 as closely as you can.
6. Stop and write down the same three things. Also note whether other audio (music, a DAW) got quieter while the mic was on. That is a known effect of Apple's voice processing.

## What to send back (optional)

Paste both sets of notes, plus the counters, into the Claude Code session or a GitHub issue. If the Mic pill said that echo cancellation can't be combined with your microphone on this Mac, include that reason exactly.

Labels: the smoke panel's A/B is **owner-Mac smoke**. This protocol is **owner real-use evidence**. Neither one is a native PASS for anything else.
