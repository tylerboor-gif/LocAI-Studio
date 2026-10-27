> **Historical (Gate S).** The temporary smoke panel was removed in Gate H. Its results are committed under `smoke/`, and what remains for the owner is in [OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md).

# v6.8.6 Smoke panel (temporary)

## Before you start (on the Mac)

1. Open Terminal and go to your LocAI Studio folder.
2. Get this branch:
   ```
   git fetch origin claude/inspiring-goodall-ph6z3n
   git checkout claude/inspiring-goodall-ph6z3n
   git pull origin claude/inspiring-goodall-ph6z3n
   ```
3. Build the native apps: `npm run tai:native-build`
4. Check them: `npm run tai:native-check`
   If either command shows errors, copy the whole Terminal output and paste it into the Claude Code session. Stop there.
5. Start LocAI the way you usually do.
6. Go to **Hub → Test Lab**. The panel is called **v6.8.6 Smoke (temporary)**. It is in the right-hand rail, below **Shortcuts**. Click **Pin** to keep the rail open.

## Running the checks

- Take off your headphones and stop any TAI session. Checks 9 and 10 use the microphone and speakers.
- If your iPhone is nearby and unlocked, checks 9 to 12 also cover the iPhone microphone, Desk View and iPhone Mirroring. If it isn't, those checks report **Unknown**, not Fail.
- Click **Run all checks**. Each check finishes as **Pass**, **Fail**, **Unknown** or **Needs owner look**.
- Some checks ask you to look and answer:
  - **Check 8:** watch TAI as it goes through listening, processing, deliberating, speaking and ambient. Answer the two Pass/Fail questions.
  - **Checks 11 and 12:** a small picture appears. Answer whether it shows your desk, and whether it shows your phone screen. The picture is not kept.
- If macOS asks for permission (microphone, camera, screen recording, or Shortcuts to share with ChatGPT), click **Allow**. Then press that check's **Run** pill again.
- **Check 3** uses a little of your daily Apple Intelligence allowance.
- **Check 4** sends one fixed sentence to OpenAI through Apple's ChatGPT integration. It sends nothing personal.

## Sending the results back

Click **Copy results** and paste the result into the Claude Code session.

If copying doesn't work, click **Save results**. That saves a `locai-v686-smoke-….json` file in your Downloads folder; attach it to the session instead.

The report contains:
- each check's result, reason, timing and diagnostics;
- your macOS build and SDK;
- the branch commit.

It contains no images, no microphone audio, no device serials and no text beyond the fixed test sentence. Microphone names appear only by type (built-in / USB / iPhone).

## What happens next

The builder fixes what fails. If a fix is needed, you rebuild the native apps (steps 3 and 4) and re-run **only** the failed checks, using each check's own **Run** pill. At most two rounds like this. If check 3 (Apple Cloud) fails, it goes back to the planner.

The panel is removed in Gate H, before qualification.

## The checks (from plan S3)

| # | Check | What counts as Pass |
|---|---|---|
| 1 | Native build and readiness | Both apps built from this branch; `shortcuts` module listed; macOS build, SDK and stamp fields present |
| 2 | Shortcuts folder | TAI folder found, with **TAI Cloud** and **TAI ChatGPT** |
| 3 | Apple Cloud from LocAI Senses (critical) | Exactly "PCC test complete." comes back; time and heartbeats recorded |
| 4 | MacGPT from LocAI Senses | Same text; if a macOS dialog is waiting, Unknown with that reason (it doesn't hang) |
| 5 | Failure handling | A nonexistent shortcut gives the typed "not found" failure |
| 6 | Cancel | A run cancelled after 2 s stops cleanly with no leftover process |
| 7 | Escalation path end to end | One "think harder" turn goes through the real router and Apple Cloud lane; receipt fields checked |
| 8 | Deliberating visual | Renderer readings captured; your two answers |
| 9 | Microphones | Inputs listed; 2 s level from each; macOS system input unchanged |
| 10 | Echo A/B | Counters for echo cancellation off and on, side by side |
| 11 | Desk View | One still; your answer |
| 12 | iPhone Mirroring | One capture; your answer; Desk View and Mirroring together reports any conflict |
| 13 | Apple model context size | What macOS reports (expected: nothing on 26.5.2) and the fallback in use |
| 14 | Retained state | No leftover temp files, processes or capture sessions |

## Builder evidence for this gate (Linux simulation and fixture)

- `tests/live-session/v686-smoke-panel.ts` runs all 14 checks against the fixture LocAI Senses and Voice twins. It proves that the panel wiring and the report scrub work. It does **not** prove any check passes on a Mac.
- `screens/` holds real-browser captures of every changed surface:
  - light and dark, at 1440, 800 and 390;
  - the Gate C states, Full and Mini TAI, plus reduced motion.
- The capture script is `screens/capture.cjs`, and `screens/index.json` lists every file and what it shows.
- The Shortcuts list and microphone list in those captures are scripted fixture answers. The visual states are drawn through the temporary visual override.
- At 390 px, the existing app sidebar takes most of the width. That layout predates v6.8.6 and is unchanged here.
