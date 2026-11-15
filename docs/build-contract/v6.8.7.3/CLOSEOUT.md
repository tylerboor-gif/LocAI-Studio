# v6.8.7.3 — Close-out (2026-11-15)

Ty has decided to close v6.8.7.3 as it stands. This page records what his second Desk Lab run (`desk-2` on `bb9a2bd6`)
showed, how Ty sorted it, and what is carried forward. Nothing here is new product work: this push changes documents
and the words of the release notes only.

**Status: CANDIDATE, AWAITING GRID.** The candidate is the branch tip of the push that adds this page (the SHA is in the
session report; naming it any earlier would be a guess, house rule 14). The milestone grid has not been run. Nothing
here claims acceptance on Ty's Mac beyond what is written below as owner-confirmed.

## Ty's `desk-2` receipt on `bb9a2bd6`

Issue #101, last comment. **4 pass, 3 fail, 3 not run.** Three of the four passes are the kit, the launcher and the
native builds; the only desk step that passed outright is `desk2-tai-preview` (TAI on the picture, out of the way of a
hand, turned toward the object, never over a control: arrived 1, moved aside 1, turned 1, Ty saw it).

| Step | Receipt | What Ty did and said | Recorded as |
|---|---|---|---|
| `desk2-what-is-this` | FAIL `LOOK_NOT_IN_ACTIVITY` (1 look, attached, flashed, 0 Activity rows, 27.5 s to arm) | Repeated it by hand on `bb9a2bd6`: the look worked. | **Owner-confirmed by hand.** The probe's result is put down to the probe answering before TAI's turn had finished. **Not proven.** |
| `desk2-look-switch` | NOT RUN `NO_LOOK_ATTEMPTED` | Turned the switch off by hand; no look was taken. | **Owner-confirmed by hand.** |
| `desk2-hand-to-tai` | FAIL `HAND_OVER_NOT_ATTACHED` (with a conversation 0, without 1) | Worked by hand, very slow. | **Owner-accepted.** |
| `desk2-sides` | FAIL `NO_SIDE_ADDED` (26 tried, 0 added; 23 found nothing in front, 3 too big) | "More sides" does not work yet. | **Owner-accepted debt.** |
| `desk2-where-to-start` | NOT RUN `NO_DESK_LOOK_RECORDED` (no look, no decision recorded) | — | **Owner-accepted debt.** Unproven on Ty's Mac. |
| `desk2-names` | NOT RUN `NO_SUGGESTION_ACCEPTED` (0 suggested, 0 accepted, `byOwner` 1) | — | **Owner-accepted debt.** Unproven on Ty's Mac. |

Also accepted by Ty: the three `desk-1` steps that never ran (`desk-objects`, `desk-pickup`, `desk-replay`; the earlier
reading is that he did them before the probe asked, never proven), and `pickup-b`, which was not re-run after the Desk Lab
rework.

## What this means, plainly

- The Desk Lab's looks work by hand but are **slow**. Transcript `tai-mwhzf59l-guamep`: about 85 s from the question to
  the first sound, of which Qwen's own answer was 6.5 s. Where the other ~78 s went is not known.
- **"More sides" does not work yet.** 26 tries on Ty's desk added none.
- "Where do I start?" and TAI's name suggestions have **never been seen working** on Ty's Mac.
- The hand flip (rolling a hand over) and the shelf by hand were built after his first `desk-2` run and have not been
  seen on a real hand.

## What was rewritten in this push

- **Release notes** (the v6.8.7.3 entry in `src/pages/Releases.tsx`): words only, no logic. Raising and framing are gone.
  The entry now describes the reworked Desk Lab (corners, desk memory, numbered objects, point or close a hand to select,
  the copy from the at-rest picture, open and closed hand, TAI on the picture, the look switch) and says plainly that looks
  are slow and "more sides" does not work yet.
- **The Gate 7 hands-on list** ([GATE_7](GATE_7.md)): steps 7–10 rewritten the same way.
- `RESUME.md` (and its copy at close, [RESUME_AT_CLOSE](RESUME_AT_CLOSE.md)) and `BUILD_STATE.md`.

Every earlier report in this folder is a record of its day and is left as written; where one describes raising or
framing, the [Desk Lab rework](LocAI_v6_8_7_3_DESK_LAB_REWORK_2026-11-14.md) replaced it.

## Next builds

- **v6.8.7.4: TAI optimization.** Its Gate 0 is diagnostics.
- The Hub and code-map build follows it.

The list carried into v6.8.7.4 is in `RESUME.md` ("Carried to v6.8.7.4").

## After the grid

Ty dispatches `milestone-full-grid` on `locai-sandbox` for the candidate SHA. When he says "grid is done", the builder
reads the run through the Actions API and reports each failure with its first assertion line and evidence for one of:
real code regression, test apparatus (the grid was reworked by this build's cleanup; whether D10 touched that test or its
fixtures), inherited (does it fail on `main` `25e25e69`?), or environment, with a recommendation. The builder fixes and
pushes nothing: a push ends the candidate. Ty and the planner decide.
