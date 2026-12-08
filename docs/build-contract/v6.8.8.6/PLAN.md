# v6.8.8.6 "Errand": the plan (locked by Ty, 2026-12-05)

Supersedes the 12-04 draft plan, the 12-04 rulings file and the 12-05 "plan for lock". Rulings: groundwork PART66 to PART72. Code facts: PART65, PART67 to PART70 (read at `main` `fbb8d939`). Session 1's kickoff: `claude/LocAI_v6_8_8_6_SESSION_1_KICKOFF_2026-12-05.md`. The build after this one: `claude/LocAI_v6_8_8_7_PLAN_STAGED_2026-12-05.md`.

## The objective [T]

"Come away with TIA and her functions being optimized and poised to complete an actual parking spot booking." At the close Ty says "book parking for my Chicago trip" and she finds the dates, drives her own browser to ParkRDU's review page for the Central lot, shows the exact lot, dates, total and terms, and stops. Ty presses Pay himself in her window; she reads the confirmation and later matches the email.

## How every session runs [T]

- A fresh Opus builder per session; Sonnet agents map code, write and run tests, write the paperwork and read CI.
- **Every gate ends in a push.** Gate pushes carry `[skip ci]`; the session's last push does not, so the CI Mac runs once, at the end of the session.
- Inside a gate: typecheck and only the tests of the code that gate touched.
- **A probe is listed only with the changed code it measures, or because it gathers a number the next session or gate needs.** Each says its minutes and its private-cloud calls.
- Mock-ups first for what Ty looks at, except where he has given the layout himself (the rail). Locked sources go into `docs/reference/`.
- No one on Ty's Mac but the CI VM. Made-up data only. No phrase lists, no baked replies. No builder merges; Ty dispatches the grid and merges.

## Session 1: what Ty sees first

- **Gate 0: a CI lane that can be trusted.** Re-run what failed on the branch's last run; a record change runs every test naming that model; no count pins; no real model ids as "unknown" fixtures; name the hang; free the CI Mac's disk; report the slow tests the lane keeps picking.
- **Gate R: her settings rail in Ty's order,** built straight from his words, no mock-up: working mode; conversation style; brain cards; the selected model's parameters; the "macOS recognizes and speaks…" text; Brains; one Tools section; then the rest. True voice subtext, no strays, no caret folds. He comments on the live rail before it is extended to a paid card.
- **Gate V: she shows what she is doing.** One working state on the stage and Mini TIA for everything long she does. Ideas and changes on separate nodes: the second placed at random, never beside the first, its own glow (`#7fe3ff`), label and count; finished jobs ride with changes. Mini TIA shows the same two neurons with no label until hover or click (mock-up `https://claude.ai/artifact/Tk39ft9dgx4cG6fVv8as2h`, choice A; B is two fixed rim points). Two probes built for later: `notify-0`, and `turn-1` with the Smart Turn trial.
- **Ty, at the end (about 12 min, about 6 private-cloud calls):** `turn-1` with the trial on at normal gain; `notify-0`; a look at the rail and both orbs.

## Session 2: truth and timing

- **Gate A: Today and her records tell the truth.** Real outcomes (T12); closed stays closed (T13); a failed or stale read never replaces the list, an owner close wins (T18); mail "at least N" per account (T15); one launcher claim per consequential action across windows and restarts (T19); an unfinished action reported as uncertain on both brains; one proposal per subject, the cap counts snoozed ones, "what changed since I last looked", why each item is there, "TIA" everywhere.
- **Gate B: she reaches him at the right time.** The next deadline scheduled when the event is read (T14); native notifications if `notify-0` passed, else carried with the reason; Reminders writes from a reviewed preview; a minutes action item becomes a reviewed reminder; the reminder bridge, with host-presented text marked for every history path.
- **Ty, at the end (about 6 min, 0 calls):** `memory-1`, `sleep-1` and a new dry read `recall-0` as session 4's "before"; one reminder made, one notification seen.

## Session 3: conversation

- **Gate C.** An empty reply is never silent and records why; the "link is on screen" line goes. A follow-up to an interrupted reply carries its sources; "continue where you stopped" works. The lookup bridge speaks as the search starts. "Ready" is true (T5); "ask Qwen" before the quota wait (T20). Time to first sound: name and remove the avoidable waits (the close delay, the settle wait, colliding on-device calls). Voice from session 1's numbers: Smart Turn is wired only if it would have held at least half the closes where he kept talking with at most 1 wrong delay in 10; the five page-side echo rules retire after two clean runs; echo cancellation's default decided from the same runs. No other recogniser is tried.
- **Ty, at the end (about 8 min, about 6 calls):** `turn-1` again; one spoken conversation with an interruption and a follow-up.

## Session 4: memory and sleep she can trust

- **Gate D: learning evidence.** One shared "used this memory" measure (T3); credit keyed by session and turn (T17); a correction lands on the memory he named (T11); unavailable is not wrong (T16); an interrupted call is not a rejection (T9); a habit needs two conversations' usable comparisons (T10); recall quality from `recall-0`; find and fix what cost two memory skills between 11-28 and 11-29.
- **Gate E: the heavier overnight step.** Two candidates per problem, all runs compared, supported edits only, a lesson library later nights look up; the Hub's job lessons feed her simulated runs; built so another brain's answer can be evidence later. Never the persona. Check-ups judge; everything shown and undoable.
- **Ty, at the end (about 20 min, about 41 calls):** `memory-1`, `sleep-1`, a full check-up; then `route-1` and `practice-1` as session 5's baselines.

## Session 5: the errand, on the practice site

- **Gate F: one task she can carry.** An errand record that survives a restart and shows under "Still open"; "actually Saturday" revises the same errand. She finds the trip herself across Calendar, Mail and the Shelf (no word "shelf" needed); Spotlight gains date, type and tag filters; Apple Vision's table reading. The typed decision gains "act for me"; `route-1` holds its baseline.
- **Gate G: the step loop joins the app.** One runner: observe, pick, host checks, act, wait for the page, check. The exact-terms card. One id per booking; a timeout is "uncertain" until confirmed; never a second press.
- **Ty, at the end (about 20 min, 0 calls):** `route-1`, `practice-1`; **Checkpoint 1** by voice on the practice site; then `site-0`, a read-only look at ParkRDU's steps, signed out, with him watching.

## Session 6: the errand, on ParkRDU

- **Gate H: real pages.** Ask-first cards for commit-tier steps that are not payment; the native browser re-checks the tier; "keep me signed in" per site, opt-in, Ty signs in once himself; the confirmation read from the page and later matched to the email; a per-site playbook learned from the run he watches.
- **Gate Z: the close. Checkpoint 2:** ParkRDU Central to the review card, Ty watching; he pays or stops. His list names only what this build changed. The planner updates the map.

## Not in this build
Everything in `claude/LocAI_v6_8_8_7_PLAN_STAGED_2026-12-05.md`; the items earmarked before v6.9 there; TIA pressing Pay herself (v6.9's acceptance).

## Owed by the planner
- Before session 2: read Gate 0, R and V in code against their reports; fold Ty's comments on the rail and the nodes into session 2's kickoff.
- Before session 6: ParkRDU's flow from `site-0` and its terms page.
