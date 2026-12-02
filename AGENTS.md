# LocAI build authority

Read `docs/HOUSE_RULES.md` first; it wins. The last closed build is v6.8.8.4
"Turn" (closed as a candidate on `claude/tender-brahmagupta-9an06v`; one PR to `main`
for Ty to merge): see `docs/build-contract/v6.8.8.4/` (`CLOSEOUT.md` first, then
`PLAN.md`, `SESSION_2.md` to `SESSION_6.md`, `GATE_F.md`, `GATE_GH.md`, `BUILD_STATE.md`).
v6.8.8.3 "Home" is merged to `main`. The next build is v6.8.8.5; its plan, when Ty gives
it, is the kickoff, and CLOSEOUT's carried list is its starting point. The Hub's repository
job is not finished: a Hub job has not yet changed LocAI's code. The testing rule (fix
first, run only touched tests between fixes, never run the full selection in the
container), the Sonnet/Opus split (house rules 17 and 18), rule 19 (a build that deletes or
replaces code retires the tests pinned to it in the same gate) and rule 20 (before each
push: `npx tsc -b` and the quick lane's own computed list) are binding. Start from
`docs/LocAI_START_HERE.md` and `docs/LocAI_CODEMAP.md` (written from the code at the
v6.8.8.4 close). Archive branches, same paths: `archive/build-contracts-to-v6.8.8.4`
(v6.8.8.3's folder, v6.8.8.4's superseded gate reports, and the old history master doc; the
old architecture, state and contracts docs stay in `docs/` for now, see RESUME); `-to-v6.8.8.3` (v6.8.8.2's folder, v6.8.8.3's
superseded gate reports); `-to-v6.8.8.2` (v6.8.8.1's folder, v6.8.8.2's superseded gate
reports); `-to-v6.8.8.1` (v6.8.8's folder, v6.8.8.1's superseded gate reports); `-to-v6.8.8`
(older build folders). Also read `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and
`docs/PROBE_KIT.md` before changes. Never read `src/utils/hub.ts` whole; open the
functions your gate names.

Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Work on a development
branch, push bounded verified slices, and preserve owner checkpoints. Never
dispatch the milestone grid, merge, or claim owner-Mac acceptance from Linux.
