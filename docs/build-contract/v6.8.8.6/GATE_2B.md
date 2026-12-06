# Session 2B: Gates H2, A2 and B2b

Kickoff: [SESSION_2B](SESSION_2B.md). Branch `claude/exciting-lovelace-bouhrn`. Three code pushes, each with `[skip ci]`: Gate H2 `ac56e455`, Gate A2 `d8b9031d`, Gate B2b `9a671e49`.

**Nothing in this session has run on the CI Mac yet.** The session's last push runs it. Everything below was run in the container only. No Swift changed this session.

Cost for Ty: $0; 0 private-cloud calls.

Rewritten tests are in `docs/TEST_DISPOSITION.md`, sections "v6.8.8.6 session 2B, Gate H2", "Gate A2" and "Gate B2b".

## Gate H2

### 1. Check-up failed to render

**Wrong.** Check-up showed "Cannot read properties of undefined (reading 'after')" at `proofLine` in `SleepHistory`.

**Cause.** The record that broke it is the practice step's playbook change, written at `scripts/tai-store/sleep.mjs:422`. Its `replay` comes from `scripts/tai-store/sleepPractice.mjs` `replay()` and has the shape `{keep, fixed, heldOutPassed, heldOut, costBefore, costAfter, why}`. `proofLine` read `replay.sources.after` and `replay.set.after` on any change with a replay. Only a routing lesson's replay has those (`sleepLearn.mjs` `replayLesson`).

**Changed.**
- `src/utils/tai/sleep/proof.ts` is new. Each kind of change gets its own true proof line:
  - a lesson: its replay;
  - a playbook change: the practice replay;
  - a routing pin: `evidence.rates` (the old code read `evidence.light.n`, so a pin's evidence was never shown);
  - a working habit: its dream test;
  - a memory demote: its turns;
  - retire, rewrite, note-rewrite and any unknown kind: the stored reason.
- `src/components/SleepHistory.tsx` renders each pass and each change as its own component inside a guard. One bad or unknown record shows "This pass/change could not be shown..." and the page stays up. The test agent found that a guard catches only what renders beneath it; fixed before the push.
- `src/components/TaiDelivery.tsx`: `changePitch` guards the lesson replay too.

**Test.** `tests/live-session/v6886-s2b-sleep-proof.ts` (one record of every kind the launcher writes, plus malformed ones), `tests/mounted-ui/v6886-s2b-sleep-history.tsx`, `tests/live-session/v6886-s2b-delivery-pitch.ts`. Rewrite: `v6883-gate-e` (`passLine_and_proofLine...`) now uses a pin's real evidence shape.

**Not done.** `changePitch` still assumes a lesson has `fields` (the writers always set it).

### 2. Mini TIA's nodes are solid in Mini only

**Changed.** `src/styles/78-ui-blocks.css`: Mini's nodes are solid; the stage's stay hollow. The drawn neuron in her small orb was faint (opacity 0.55 to 1 by depth, 0.7 size, `taiScene.ts`). It is now full opacity and 0.85 size to match.

**Test.** `v6886-s2b-nodes-colour.ts` proves the stylesheet. **Not proven by a test:** the scene draws in WebGL. Ty looks.

### 3. The changes node is bright pink

**Changed.** `#ff4fa3` replaces `#7fe3ff` (her resting cyan) as the changes colour on both orbs: `taiScene.ts` `OPEN_COLOR`, the CSS, the `deliveryBus` and `TaiDelivery` comments, `docs/reference/tia-design/mini-nodes.dc.html` and its README. Ideas stay warm.

**Is pink one of her colours?** It is not a state or brain colour, but two are near. The Generate cluster is `#ff66b8` (`taiModel.ts`; it lights when she routes to image or video work). Scribing's soft rose is `#f094d1` (`horizonBus.ts` `SCRIBING_TINT`). The brain colours (Apple `#d97757`, Qwen `#7c5cff`, hybrid `#0e9384`) and the provider tints (xAI `#6b7280`, Gemini `#3b82f6`) are not close. One provider tint is near: Kimi's `#e11d48` in the work log, a crimson pink.

**Test.** `v6886-s2b-nodes-colour.ts`: `OPEN_COLOR.changes` is `#ff4fa3`, and no `#7fe3ff` is left in `src` as a live colour.

**Question for Ty.** Keep `#ff4fa3` next to Generate's pink? Default: keep.

### 4. The rail

**Changed.** "Conversations and history · Activity" now sits below Wake phrases and above Shortcuts (the last block of the settings rail). The Diagnostics pill sits below the TIA Native status: a slot in the usage rail in `TaiAppHost`, with `TaiConversation` portaling the pill into it. The stacked view keeps the pill beside the history link. Everything else keeps session 1's order.

**Test.** `tests/mounted-ui/v6886-gate-r-rail-order.tsx` rewritten for all eight cards. `v6883-corrective-g2b.tsx` updated. New: `v6886-s2b-rail-diagnostics.tsx`.

## Gate A2

### 5. Only something owed is an open loop

**Wrong.** Today listed "Ty is in a long-term commitment." as his to do.

**Cause.** `standing/live.ts` read every memory with category `commitment` as a loop (`board.ts` `updateLoops`). A fact filed under that category became his to do.

**Changed.**
- The noticer (`scripts/tai-store/noticer.mjs` `NOTICE_SCHEMA`) now answers a typed boolean `owed`. No phrase list.
- It is stored in a new memory column `owed` (a migration in `scripts/tai-store/memory.mjs`: 1, 0 or NULL; NULL means never judged). Only `owed === true` makes a loop.
- Loops already made from facts (owed false, or never judged by an older build) are closed as "Not something to do" (outcome `not-owed`, by TIA). They are kept and shown only inside Today's "All closed this week" pill. They are not a Still open row and not a Since last time line.

**Test.** `tests/live-session/v6886-s2b-a2-loops-and-host.ts`, `tests/mounted-ui/v6886-s2b-today-owed.tsx`, `scripts/tai-store/noticer-owed.test.mjs`. Rewrites: `v6874-gate6` (`open_loops_and_suggestions`), `v6874-today`.

**Question for Ty.** A real to-do noticed before this build was never judged, so it closes too. Default: as built (say it again and she judges it).

**Not done.** `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` still treats every commitment as in progress, owed or not.

### 6. "Quit Google Chrome?" while LocAI runs in Chrome

**Changed.** The page names the browser it runs in (`standing/client.ts` `pageHostApps`: the browser's own brand list, else its user agent). A Chromium browser that does not name itself, such as Arc, protects the whole Chromium family. It sends this with the Mac reading (`GET /tai/standing/mac?host=...`). `scripts/tai-standing/macSense.mjs` marks that app `host` and protected ("LocAI runs in it" in what a brain is told). `suggest()` never offers it.

**Test.** `scripts/tai-standing/host-app-owed.test.mjs`, and the host cases in `v6886-s2b-a2-loops-and-host.ts`.

### 7. One item once on Today

**Wrong.** The same loop showed in Still open and again as a suggestion: "Still on your list: Ty is in a long-term commitment.. Done with it?" (the loop's own full stop plus the template's).

**Changed.** `suggest()` no longer offers it. The "Done with it?" sits on the loop's own row (after three days) beside its Done button (`TaiToday.tsx`). No doubled punctuation.

**Test.** `v6886-s2b-today-owed.tsx` (once, no ".." on the page).

## Gate B2b

### 8. "Remind me to stretch in one minute"

**Wrong.** It gave no usable reminder.

**Cause.** `draftReminder` (`src/utils/tai/senses/reminderCreate.ts`) read only a day and a clock time. "in one minute", "in 20 minutes" and "in an hour" stayed in the title with no due time.

**Changed.** `lengthFromNow` reads a length of time from now: digits, number words, "twenty five" and "twenty-five", "half an hour", "an hour and a half", "2 hours 30 minutes". Due is now plus the length, to the nearest minute (Reminders keeps minutes; "in one minute" said at 3:22:40 is due 3:24). The card shows a "Worked out" line, for example "in 20 minutes, from 3:22 PM: 3:42 PM". "In 3 days" is still an all-day reminder, as before. `approvalSummary.ts` carries the line.

**Test.** `tests/live-session/v6886-s2b-b2b-reminder-length.ts`.

### 9. Where the review card appears

**Before.** By voice on the stage, or typed on the stage: under the stage's composer, where he talks. By voice in Mini, or typed in Mini's composer: the card was only on the stage, which is hidden while TIA is docked, so he could not see it. This is most likely why "remind me ... in one minute" made nothing: no one approved within five minutes.

**Changed.** While a review waits and TIA is docked away from the Companion page, Mini's stack opens beside her and shows the card (`TaiCompanion.tsx`). Approve and Decline work there. Another provider's approval does not open Mini.

**Test.** `tests/mounted-ui/v6886-s2b-mini-approvals.tsx`.

**Not done.** Not tested: the Companion page selected while minimized (the stage shows it; Mini does not duplicate it).

## Not proven

- Everything on the CI Mac: the session's last push runs it.
- The WebGL look of Mini's neuron and the pink node: Ty looks (RESUME step 5).
- The real notification and Reminders behaviour of a reminder made by "in 20 minutes": Ty's steps 3 and 4 in RESUME.

## How it was checked

- `npx tsc -b`: clean.
- `node scripts/preflight.mjs`: `PREFLIGHT_METADATA_PASS` on each gate's commit.
- The gate tests, by path, in the container: pass.
- No Swift changed this session. The CI Mac runs at the session's last push.

## The CI Mac's first run failed, and the fix

- Run 47586355563 on `fd5b8f26` failed on one test: `tests/mounted-ui/tai-companion.tsx`, `v681.tai.contained_no_authority` (plan.35.18). TIA's own components may not import navigation, senders, brokers, ledgers, the Hub or the Governor. Gate B2b's item 9 had made `src/components/tai/TaiCompanion.tsx` import the approvals store (`utils/toolApproval`). Everything else in the run passed.
- Fix: the containment list was not widened. `TaiAppHost.tsx`, which already owns TIA's approvals, reads whether a review card waits and passes `approvalWaiting` in the conversation props; `TaiCompanion` only reads that. Mini still opens beside her with the card. `tai-companion.tsx` (16 proves), `v6886-s2b-mini-approvals.tsx`, `v6866-mini-navigation.tsx` and the other import-scan tests pass in the container; the CI Mac runs again on this push.
