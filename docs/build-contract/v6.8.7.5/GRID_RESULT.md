# v6.8.7.5 — Milestone grid result (2026-11-19)

**FAIL · 7 blocking failures · NOT RELEASED · NOT QUALIFIED.** Run
[44570297618](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/44570297618) ("LocAI milestone full grid (manual only, NOT
release)"), dispatched from `main`, on the exact commit **`5836ba7b40adfd86eb85e5364e75d10fc6997bee`** (the workflow's `SOURCE_SHA`; the
artifact is `locai-milestone-5836ba7b…-44570297618`), runner `locai-sandbox` (Node 24, Python 3.9.6 with Pillow 11.3.0, Apple Swift
6.4.2). Started 16:48 UTC, ended 17:15 UTC. **528 files executed, 520 passed, 8 failed**, 0 reused, 0 skipped, 0 unknown, 0 not run,
wall 1,326 s. `grid-diagnose` named it `GRID_BLOCKING_FAILURES`. Of the 8, `tests/live-session/v6873-desk-routing.ts` is on the
known-failing list (`KNOWN_FAILING`), which the verifier does not count as blocking, so **7 block**.

**Ty's decisions (2026-11-19):** the grid was run for analysis. **No corrective work in this build; it is merged with these failures
recorded.** The `v6875-gate8` planning-limit finding and `v6821-contained-profile` are **carried to the later Hub build**. The five
Shelf tests are test apparatus on macOS. Desk routing was already carried.

This page changes nothing in the product. Linux-verified results elsewhere in this folder stand as written; this is the first complete
run on a Mac, and it is **not** release qualification. The grid ran on `5836ba7b`; the commit that records this page differs from it
only in documents and one release-notes sentence.

**How the evidence was gathered.** The job log gives PASS or FAILED per file but not the assertion text; that is in per-file logs inside
the run's artifact, which the session that analysed the run could not download (its network policy blocks the artifact host). So each
failing file was re-run alone in the Linux container, the shelf files were re-run with Node reporting `darwin`, and `v6875-gate8` was
bisected and instrumented in throwaway copies of two commits. Anything not reproduced is said so.

## List 1 — a fault in product code

### `tests/hub-execution/v6875-gate8.ts` · one proof · blocking · carried to the later Hub build

Proof `v6875.gate8.planning_the_hub_refuses_is_said_in_the_hubs_own_words` fails with "timed out waiting for the Hub stopped planning at
its limit". **This is the analyst's reading, not a settled fact.**

- **It is deterministic and bisected.** It fails 3 of 3 here and passed at `d518d89e`; the first failing commit is **`1bc1a817`**
  (Gate 7 corrective 3).
- **The numbers are the same on both commits.** Logged in throwaway copies: for the test's Lead (`kimi-k3`, a $1 job) the low estimate is
  $0.109, the high estimate $0.419 and the planning limit $0.25. For a plain (non-repository) job the pre-send check compares the *low*
  estimate to the limit (`checkedUsd = repoPlan ? high : low` in `planJob`, `src/utils/hub.ts`), and $0.109 is under $0.25, so planning is
  sent on both.
- **What changed.** Before `1bc1a817`, the planning turn also carried a hard $0.25 planning wallet (`extraBudget: planBudgetRef`, mode
  hard), and the Hub refused the call through it. Corrective 3 removed it: `planBudgetRef` no longer exists and `planJob` sets
  `extraBudget` nowhere. Its report ([GATE_7](GATE_7.md), corrective 3) says "The per-call planning budget is removed" inside its
  repository-planning section, but the code removed it for all planning, including plain jobs and TAI-started jobs.
- **Why it reads as product.** It contradicts builder question (G8f), which stands as a default in force ("A Lead whose planning call is
  estimated higher is refused by the Hub, and TAI says the Hub's reason"), and item 57 in
  [HUB_KNOWN_ISSUES](HUB_KNOWN_ISSUES_2026-11-19.md). The job's own ceiling (the $1 per-job limit) still applies, so this is not a hole in
  the overall job limit; it is that a plain job's planning call is no longer held to a quarter of the ceiling.
- **If it is decided the plain-job planning wallet is meant to be gone,** this moves to the test list as a stale test and a stale default.

### `tests/live-session/v6873-desk-routing.ts` · two cases · not blocking · already carried

`v6873.desk_routing.nothing_indicated_no_look_and_one_decision` and
`v6873.desk_routing.decision_desk_takes_a_desk_look_and_answer_by_number_highlights`. It is a registered `KNOWN_FAILING` entry whose own
reason reads "Product, not the test; carried by Ty to the post-Hub Desk build" (grid modernization question 4). It fails the same way on
untouched `main` (`073dae0b`), so it pre-dates this build. No new corrective work.

## List 2 — a fault in the test apparatus

### The five Shelf files · blocking · test apparatus on macOS

`tests/storage-integrity/v6865-shelf.ts`, `v6866-shelf-local.ts`, `v6866-shelf-meaning.ts`, `v6866-shelf-scale.ts` and
`tests/mounted-ui/v6865-shelf-panel.tsx`. All five pass in the Linux container and failed in 60 to 250 ms on the sandbox Mac. This is the
first complete grid on a Mac, which is why they surface now.

- **Cause for four of them.** The Shelf's drive check (`classifyVolume` in `scripts/tai-store/shelf.mjs`, added in `c3cb331e`) refuses on
  `darwin` when LocAI Senses is absent: it fails closed by design. The tests neutralise the location rule (`locationPolicy: () => null`) but
  not the drive check. With Node reporting `darwin`, `v6865-shelf`, `v6866-shelf-meaning`, `v6866-shelf-scale` and the panel fail here with
  "LocAI couldn’t confirm that this folder is on a drive attached to this Mac, so it isn’t read. LocAI Senses is not available to check the
  drive."
- **Cause for `v6866-shelf-local` (read in the code, not reproduced).** It injects the drive check, so it passes under the spoof. Its line 46
  forces `platform:'linux'` and expects the test folder to read "local", but `statfs` still reports the host's real file system, which is
  APFS on a Mac and is not in the Linux list.

## Not placed

### `tests/hub-execution/v6821-contained-profile.ts` · blocking · carried to the later Hub build

Failed, and failed again on its rerun, on the sandbox. It passes in the Linux container (77.7 s, because it runs a full offline build).
On the sandbox it died at 16.9 s, so it stopped well before the build could finish. **The assertion text was not available, so the cause is
not named.** The test stages the whole repo and verifies an offline build, which is the same stage and copy code as the self-build items 13
and 15 in [HUB_KNOWN_ISSUES](HUB_KNOWN_ISSUES_2026-11-19.md): it could be a condition of the sandbox's folder (a test-apparatus matter) or
that carried copy fault. What settles it is the file's failure line in the artifact's `report/logs/`.

## Carried

- **To the later Hub build:** the `v6875-gate8` planning-limit finding (list 1) and `v6821-contained-profile` (above), with
  [the self-build design pass](HUB_KNOWN_ISSUES_2026-11-19.md#4-proposed-split).
- **Test apparatus, recorded:** the five Shelf tests cannot run on macOS as written (the drive check and an assumption of Linux's `statfs`
  in `v6866-shelf-local`). They are not changed here.
- **Already carried:** `v6873-desk-routing` (post-Hub Desk build).
- **Unchanged by this result:** Checkpoint 3 not passed and carried, and the owner checks not run
  ([CLOSEOUT](CLOSEOUT.md#checkpoint-3-did-not-pass-and-is-carried)). The status stays **NOT RELEASED · NOT QUALIFIED**: a failed grid is
  not a qualification, and a pass would not have been one either.
