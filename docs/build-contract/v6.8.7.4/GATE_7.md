# v6.8.7.4 Gate 7 — The close

Written 2026-11-17 on the candidate `a59f943d` (the last corrective, J1). **Documents and the version number only: no product
code changed in this gate.** The full account is [CLOSEOUT](CLOSEOUT.md).

## What changed at close

- **Version 6.8.7.4** in `package.json`, `package-lock.json` (twice) and `APP_VERSION` (`src/types.ts`; `npm run check:version` reads both).
- **Release notes:** the v6.8.7.4 entry in `src/pages/Releases.tsx`, one line per result with the figure and its target, and
  the full path to every button it names. It says plainly what was missed and what Ty accepted, and keeps "candidate, not released".
- **The instruction audit** is settled: every item is Fixed (with its gate) or Carried (it needs code); see
  [INSTRUCTION_AUDIT](INSTRUCTION_AUDIT.md#gate-7-resolution-2026-11-17-the-close). [GATE_2](GATE_2.md)'s "Still open" line now
  says C4 and C8 were closed at Checkpoint A.
- **[CLOSEOUT](CLOSEOUT.md), this page, `RESUME.md` and `BUILD_STATE.md`.**

## Ty's hands-on list (ten steps)

Pull this branch in GitHub Desktop (**Pull origin**), then quit and restart LocAI and start Qwen. Each step has its own path.

1. **A thinking question:** Decision Lab › TAI's models › Health › Feels fast › Thinking turns only, then read the thinking answer time against 5 seconds.
2. **TAI's note:** TAI Activity › TAI memory › "TAI's note to himself" › Rewrite now, and listen for TAI to say it is written (it took 6.7 seconds on your Mac).
3. **Picking up where you left off:** end a voice conversation, start another within four hours, and look for "Continuing from …" with Start fresh at the top of the conversation.
4. **Today:** Today › Make today's brief, and check that "Keeping an eye on things" says it works only while LocAI is open.
5. **Your Mac:** Decision Lab › TAI's models › Health › What's running › Read again, then ask TAI "Why is my Mac slow?".
6. **Quitting asks first:** with Notes open say "Quit Notes", answer "no", and Notes must stay open.
7. **Speaking up:** What TAI may do without asking › Speaking up › Important only, then What TAI can do › Automations › New automation › Say › Save automation (switch it on; new ones start paused) for two minutes ahead, and TAI should say it.
8. **A job you can stop:** while a job shows under Today › What TAI is working on, press Cancel (or say "never mind"), and nothing should come back by itself.
9. **The check-up:** Decision Lab › TAI's models › Skills › Check-up › Quick check-up, and look at "Picks up where you left off" and that no skill scored lower than before.
10. **Apple on a picture (your decision):** with a desk look taken, Decision Lab › TAI's models › Workbench › Try Apple on a picture › "The last desk look's picture" › Ask, compare Apple's answer and time with Qwen's on the same picture, and tell the planner which route the look should take.

Known and accepted, so do not expect them fixed: Qwen's prompt reading 1.8 s against 1.5 s; about one reply in seven never
heard over the week; TAI's early end-of-turn close is off; the Mac's mute setting is not read. See
[CLOSEOUT](CLOSEOUT.md#owner-accepted-exceptions).

## Checked on Linux for this gate

After the version bump: `npm run typecheck`, `npm run build` (which runs the version check and the design lint) and
`npm run check:design`. No other test was run: no file changed in this gate is code, except the version constant and the
release notes' data. The results are in the session report and `RESUME.md`.
