# v6.8.7.4 — On It

**CLOSED WITH OWNER-ACCEPTED EXCEPTIONS · READY FOR TY TO MERGE · NOT RELEASED · NOT QUALIFIED.** Version 6.8.7.4.
Base: `main` at `2cb96156` (the v6.8.7.3 merge, PR #110). Branch `claude/locai-v6-8-7-4-gate-0-546rz2`. **The candidate is the tip
of this branch** (named in the session report; nothing is pushed after it). Last product code: `a59f943d` (the last
corrective, J1); the close added documents and the version number only. Linux-verified, with Ty's probe receipts on issue #101
as the Mac evidence. Nothing here is owner-Mac acceptance.

Reports: [CLOSEOUT](docs/build-contract/v6.8.7.4/CLOSEOUT.md) (the whole account: what shipped, targets met and missed, accepted
exceptions, carried, the probes' cost) · [GATE_7](docs/build-contract/v6.8.7.4/GATE_7.md) (Ty's hands-on list) ·
[build plan](docs/build-contract/v6.8.7.4/LocAI_v6_8_7_4_ON_IT_BUILD_PLAN_2026-11-15.md) ·
[INSTRUCTION_AUDIT](docs/build-contract/v6.8.7.4/INSTRUCTION_AUDIT.md) · gate and corrective reports in the same folder
([GATE_0](docs/build-contract/v6.8.7.4/GATE_0.md) to [GATE_6](docs/build-contract/v6.8.7.4/GATE_6.md),
[CORRECTIONS_FINAL](docs/build-contract/v6.8.7.4/CORRECTIONS_FINAL.md)) ·
[RESUME as it stood before the close](docs/build-contract/v6.8.7.4/RESUME_AT_CLOSE.md) (the earlier test runs and escalations).

## Next steps

1. **Ty:** GitHub Desktop, this branch, **Pull origin**; try the ten steps in [GATE_7](docs/build-contract/v6.8.7.4/GATE_7.md);
   merge the pull request.
2. **Order of merges:** this branch first, then `claude/grid-modernization`, then start the grid on `main`. **Grid:
   modernization on its own branch; Ty merges v6.8.7.4 first, then that branch, then starts the grid on main.**
   Merging the grid branch after this one conflicts in one file, `tests/live-session/v686-macos27-readiness.ts`: **take this
   branch's version** (the grid branch's file word for word plus the count of three flagged blocks, G9).
3. **Planner:** set the Hub build's plan with the carried list in [CLOSEOUT](docs/build-contract/v6.8.7.4/CLOSEOUT.md#carried).

## Questions for Ty

1. **Two targets missed that are not on your accepted list:** the light turn's first sound, 3.02 s against 3.0 s (three turns,
   memory warning, not re-run); and the week's worst-tenth wait before routing, 1.15 s against 0.5 s (0.07–0.36 s on the
   scripted turns; the week still reaches back before the build's first run). *Recommended: accept both and carry them.*
2. **Where the instruction audit's code items go.** The close proposes the Hub build (duplicates D9–D18 and D20, contradictions
   C7, C9, C10, Qwen's spoken-style sentence, the one-shots that send the full persona, the unread Chat/Projects/Hub senders).
   *Recommended: accept.*
3. **Apple's model on pictures** is still yours to decide: Decision Lab › TAI's models › Workbench › Try Apple on a picture ›
   "The last desk look's picture" compares it with Qwen. Until you decide, looks stay on Qwen.

## Where things stand

- **Owner-accepted exceptions:** Qwen reading 1.8 s against 1.5 s (77% reused); replies never heard 14.4% for the week, about
  4% since reasons were recorded; knowing Ty has finished under 1 s unmet (the early close stays off); the heartbeat's
  notification check and Mail step not run; the Mac's mute setting not read.
- **Carried:** to the Hub build ("size decides" for jobs; merging the launcher's long-lived streams; per-model reading and writing
  speed in the check-up; Antigravity's remote-lane exclusion), to the build after the Hub (Auto working mode and Apple's Dynamic
  Profiles; the remaining TAI debt; the Desk Lab debt including grid question 4; the shortcut designer), and after the Hub
  build (a review of LocAI's spaces, starting with where "TAI's note to himself" sits and "What TAI can do" against "What TAI
  may do without asking"). Full wording in [CLOSEOUT](docs/build-contract/v6.8.7.4/CLOSEOUT.md#carried).
- **Inherited and carried from v6.8.7.3:** see its [RESUME at close](docs/build-contract/v6.8.7.3/RESUME_AT_CLOSE.md#carried-to-v6874)
  and its owner-accepted exceptions 1–12. Grid modernization is not this build's work.

## Continue here (for a fresh session)

1. Read `docs/HOUSE_RULES.md`, this file, [CLOSEOUT](docs/build-contract/v6.8.7.4/CLOSEOUT.md) and the plan.
2. Never merge, dispatch the milestone grid, rebase or force-push. Leave workflows, the grid, the quick lane and test
   disposition alone: the grid is on its own branch.
3. `npm ci` fails in the cloud container on one package's download; `npm ci --ignore-scripts` works. The quick lane and the
   preflight need history: `git fetch --unshallow origin` (the preflight reads `9b9152cf`).
4. Swift on Linux: Apple's open-source Swift 6.0.3 (allowed by Ty); the install was refused by the permission check in the J1
   session, so `tai-voice-bargein` (G5) has not run on Linux. The grid or the sandbox Mac runs it.
5. Ty is not a coder: plain English, verdict first; he pulls in GitHub Desktop and pastes commands.

## Escalations for the one milestone run

- **At the close (2026-11-17, Linux):** `npm run typecheck`, `npm run build` (the version check and the design lint run in it)
  and `npm run check:design`: pass. No other test was run: no file changed in the close is code.
- **On the candidate's code** (`a59f943d`): typecheck and build pass; `node scripts/preflight.mjs` `PREFLIGHT_METADATA_PASS`
  (495 tests); probe kit tests 321 of 321; script tests 643 pass, 9 fail (the five inherited Linux-only files: `brand-check`,
  `check-auth-invariant`, `grok-pwa-plugin`, `with-app-env`, `write-atomic`); 17 of 17 of the hand-run files that reach the
  changed code; quick lane ESCALATED, not FAIL (every test it ran passed; E1–E4 and UNCOVERED as listed in
  [RESUME at close](docs/build-contract/v6.8.7.4/RESUME_AT_CLOSE.md#escalations-for-the-one-milestone-run)).
- **Not run:** `tai-voice-bargein.ts` (G5; needs Swift).
- **Inherited, failing the same way on untouched `main`:** `v6873-desk-routing.ts` (two cases; grid question 4), `tai-vision-evidence.tsx`,
  `tai-native-rail.tsx` (does not build; fixed on the grid branch), and the files that need Swift.
