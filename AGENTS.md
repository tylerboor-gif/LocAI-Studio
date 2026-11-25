# LocAI build authority

Read `docs/HOUSE_RULES.md` first; it wins. The last closed build is v6.8.8.1
"Scan" (closed as a candidate on `claude/magical-cerf-war41e`; one PR to `main`
for Ty to merge): see `docs/build-contract/v6.8.8.1/` (`CLOSEOUT.md`, `PLAN.md`
and `GATE_D.md`, the last gate report). The next build is v6.8.8.2 (the sleep
framework and overall quality); its plan, when Ty gives it, is the kickoff, and
CLOSEOUT's carried list is its starting point. Until that plan says otherwise,
v6.8.8.1's testing rule (PLAN.md, "Testing rule") is binding: fix first, run
only touched tests between fixes, never run the full selection in the
container. v6.8.8's build folder and v6.8.8.1's superseded gate reports are on
the archive branch `archive/build-contracts-to-v6.8.8.1`; older build folders
are on `archive/build-contracts-to-v6.8.8`; same paths. Also read `docs/TESTING.md`,
`docs/DESIGN_RULES.md`, and `docs/PROBE_KIT.md` before changes. Never read
`src/utils/hub.ts` whole; open the functions your gate names.

Keep `BUILD_STATE.md` truthful and `RESUME.md` short. Work on a development
branch, push bounded verified slices, and preserve owner checkpoints. Never
dispatch the milestone grid, merge, or claim owner-Mac acceptance from Linux.
