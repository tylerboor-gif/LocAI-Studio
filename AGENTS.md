# LocAI build authority

Read `docs/HOUSE_RULES.md` first; it wins. The last closed build is v6.8.8.3
"Home" (closed as a candidate on `claude/adoring-mccarthy-efele7`; one PR to `main`
for Ty to merge): see `docs/build-contract/v6.8.8.3/` (`CLOSEOUT.md`, `PLAN.md`,
`CORRECTIVE.md`, `RESUME_AFTER_G2.md`, `GATE_F.md` and `GATE_G.md`). The next build
is v6.8.8.4; its plan, when Ty gives it, is the kickoff, and CLOSEOUT's carried
list is its starting point. The testing rule (fix first, run only touched tests
between fixes, never run the full selection in the container) and the Sonnet/Opus
split (house rules 17 and 18) are binding; rule 19: a build that deletes or
replaces code retires the tests pinned to it in the same gate. v6.8.8.2's folder
and v6.8.8.3's superseded gate reports are on the archive branch
`archive/build-contracts-to-v6.8.8.3`; v6.8.8.1's folder and v6.8.8.2's superseded
gate reports are on `archive/build-contracts-to-v6.8.8.2`; v6.8.8's build folder and
v6.8.8.1's superseded gate reports are on `archive/build-contracts-to-v6.8.8.1`;
older build folders are on `archive/build-contracts-to-v6.8.8`; same paths. Also read `docs/TESTING.md`,
`docs/DESIGN_RULES.md`, and `docs/PROBE_KIT.md` before changes. Never read
`src/utils/hub.ts` whole; open the functions your gate names.

Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Work on a development
branch, push bounded verified slices, and preserve owner checkpoints. Never
dispatch the milestone grid, merge, or claim owner-Mac acceptance from Linux.
