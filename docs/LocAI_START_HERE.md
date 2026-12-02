# LocAI start here: v6.8.8.4 "Turn" is closed, v6.8.8.5 is next

**NOT RELEASED · NOT QUALIFIED.** v6.8.8.4 "Turn" is closed as a candidate on `claude/tender-brahmagupta-9an06v`: one pull request to `main`, for Ty to merge after his verification list. The milestone grid has not been run on it. v6.8.8.3 "Home" is merged to `main` (PR #118).

The one thing to know about the Hub: its repository job is not finished. The path below the page was proven (staging from the commit, the publishing grant, the push, the sandbox check on the CI Mac, the draft pull request: probe `build-1`), but a Hub job has not yet changed LocAI's code. The first real one stopped at the writer. "Integrate with the Hub" cannot finish until v6.8.8.5.

## Read, in this order

1. [HOUSE_RULES.md](HOUSE_RULES.md): the permanent rules (1 to 20). They win over any build plan.
2. [CLOSEOUT.md](build-contract/v6.8.8.4/CLOSEOUT.md): Ty's verification list, what each gate did, and the **Carried** list, which is v6.8.8.5's starting point.
3. [RESUME.md](../RESUME.md) (status and next steps) and [BUILD_STATE.md](../BUILD_STATE.md) (gate by gate).
4. [LocAI_CODEMAP.md](LocAI_CODEMAP.md): where everything is, written from the code at the v6.8.8.4 close.
5. [TESTING.md](TESTING.md) (the pre-push rule, the quick lane, "Closing a build"), [DESIGN_RULES.md](DESIGN_RULES.md), [PROBE_KIT.md](PROBE_KIT.md) (what Ty runs on his Mac), [TEST_DISPOSITION.md](TEST_DISPOSITION.md).

The v6.8.8.4 folder, `docs/build-contract/v6.8.8.4/`, keeps `PLAN.md`, `SESSION_2.md` to `SESSION_6.md`, `GATE_F.md`, `GATE_GH.md`, `BUILD_STATE.md` and `CLOSEOUT.md`. The next build's plan, when Ty gives it, is its kickoff.

## What moved to the archive branches

The earlier master documents (`LocAI_ARCHITECTURE.md`, `architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md`, `LocAI_CONTRACTS.md`, `LocAI_HISTORY.md`) stopped being maintained at v6.8.5.1 or earlier; the code map replaces them. Do not trust them. `LocAI_HISTORY.md` moved to the archive branch at the v6.8.8.4 close; the other three stay in `docs/` because `scripts/plan-evidence-retirement.py` reads them (a question for Ty in RESUME.md). Every build folder before the last one lives on an archive branch at the same path. A link into a removed file works as `https://github.com/tylerboor-gif/LocAI-Studio/blob/<branch>/<path>`.

| Branch | Holds |
|---|---|
| `archive/build-contracts-to-v6.8.8.4` | v6.8.8.3's folder; v6.8.8.4's superseded gate reports (GATE_0, A, A5, A6, B, C, D, E); the old `LocAI_HISTORY.md` |
| `archive/build-contracts-to-v6.8.8.3` | v6.8.8.2's folder; v6.8.8.3's superseded gate reports |
| `archive/build-contracts-to-v6.8.8.2` | v6.8.8.1's folder; v6.8.8.2's superseded gate reports |
| `archive/build-contracts-to-v6.8.8.1` | v6.8.8's folder; v6.8.8.1's superseded gate reports |
| `archive/build-contracts-to-v6.8.8` | build folders v6.8.6 to v6.8.7.5 and older |
| `archive/evidence-pre-v6873` | evidence, qualification output and build contracts before v6.8.6 |
| `archive/locai-pre-modernization-v6.8.6` | the original v6.8.6 tree |

## Working rules, short

- One development branch per build; push at the end of each gate (rule 17). Before each push: `npx tsc -b` and the quick lane's own computed list (rule 20).
- Sonnet subagents run tests, write test files and paperwork, and read CI; the builder writes code (rule 18).
- Never merge, never dispatch the milestone grid, never claim owner-Mac acceptance from Linux. Ty tests by pulling the dev branch in GitHub Desktop (rule 14).
- `src/utils/hub.ts` and `src/components/HubWorkspace.tsx` are huge: never read them whole; open the functions the gate names.
