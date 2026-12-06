# Gate T (session 3): Today, from the locked mock-up

Kickoff: [SESSION_3](SESSION_3.md), section "Gate T". Branch `claude/exciting-lovelace-bouhrn`. Commit `ffc583fb`, pushed with `[skip ci]`.

**Nothing in this gate has run on the CI Mac yet.** Everything below was run in the container only. The session's last push runs it. Cost for Ty: $0; 0 private-cloud calls.

The mock-up is saved as `docs/reference/tia-design/today.dc.html` (listed in `docs/reference/tia-design/README.md`). Its data is made up; the layout and the rules are what is locked.

## What was built

Today (`src/components/TaiToday.tsx`) is built on the facts Gate A made true (`GATE_A.md`); its rules are pure and live in `src/utils/tai/standing/today.ts`.

- **Header row.** "Today", the date, "last checked <time>", and that she keeps an eye on things only while LocAI is open. Two buttons: "Check now" (one beat, as the timer would: `checkNow` in `standing/live.ts` calls `beatNow`; before the standing layer has started it runs the start-up beat) and "Make today's brief" (the page's one main button).
- **Four readouts.** Next up (the next timed event or reminder and when she will tell him: the ten-minute mark, from the beat's new `ahead` list), Needs you (a count, split by kind), TIA is doing (running and waiting on him), Since you last looked (the time he last opened Today and how many changes; a failed job and a Mail count are named).
- **The brief** opens under the readouts: one tile per section with its status words as before, and "Read it to me" through the existing speak-up Say path (a small change, so it is built; the button is absent when the page has no Say).
- **Needs you** is one list and replaces "Still open", "Suggestions" and "TIA's proposals". Rows have a kind tag (Yours, Suggestion, Idea), the title, one line of where it came from, one main action, one quiet action and "Why" on demand. Filter pills with counts: All, Yours, Suggestions, Ideas. An item appears once (rules below).
  - Yours: Done, and "Remind me" (session 2's reminder review card with the item as the title).
  - Suggestion: its accept action and "Not now".
  - Idea: Open in Work Queue, Make a draft job, File as a ticket, Dismiss, and the evidence links. The first that applies is the main action; the others sit under "More".
- **TIA is working on.** Her loops and the live jobs, each with its state tag, when it started and its controls. `JobRow` is now one exported component, able to show steps; no errand row is built (there is no errand record until session 5).
- **Your day.** One time line: the "you last looked" mark, what closed and how (outcome badge), mail as a count ("At least N" when partial), what she said and why, "Now", then what is ahead.
- **Closed this week.** Counts by outcome; the list on demand.
- Narrow widths: the two columns stack (`src/styles/78-ui-blocks.css`).

### One item appears once
- A loop about a job on the board is that job's row in "TIA is working on", not a loop row.
- A Hub job waiting on Ty is a job row ("Waiting on you").
- A job of hers that a restart interrupted is one Yours row; its "Run it again" suggestion rides on that row, so the loop and its rerun suggestion are never two rows.
- A "Done with it?" suggestion an older page kept is on its loop's row.

## Changes outside the page
- `src/utils/tai/standing/beat.ts`: `BeatSummary.ahead` (timed items still ahead, earliest first, at most `DUE_MARKS_MAX`, each with `tellAt`) and `aheadRead`.
- `src/utils/tai/standing/live.ts`: `checkNow` / `canCheckNow`.
- `src/utils/tai/jobs/client.ts`: `dismissJob` takes the page's own queue.
- `src/components/TaiAppHost.tsx`: Today's props. `src/components/TaiJobs.tsx`: `JobRow`.

## Tests
See `docs/TEST_DISPOSITION.md`, section "v6.8.8.6 session 3, Gate T".

| File | Proves | Result |
|---|---|---|
| `tests/live-session/v6886-s3-today-rules.ts` | `today.ts` rules from fixture data (order and one-item-once, Next up, Mail count, Your day, Closed this week, outcome words), the beat's `ahead`, `checkNow` before the layer starts | Written in this gate; run by the CI Mac |
| `tests/mounted-ui/v6886-s3-today.tsx` | Each part of the page from fixtures, one item never twice, every action Today had at `fd5b8f26` still reachable | Written in this gate; run by the CI Mac |
| `tests/mounted-ui/v6874-today.tsx`, `v6886-s2-today.tsx`, `v6886-s2b-today-owed.tsx`, `v688-gate-a-proposals.tsx`, `v6874-jobs-board.tsx`, `v6875-gate8.tsx`, `v688-u1.tsx`, `v688-gate-c.tsx` | Rewritten (rule 19): same promises, new selectors | Written in this gate; run by the CI Mac |

## Not tested here
- The look at narrow widths (CSS only; no layout engine in the container).
- "Read it to me" speaks through the Say path; the sound is for the Mac.

## Questions for Ty
None were recorded in the gate's commit.
