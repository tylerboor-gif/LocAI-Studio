# v6.8.8.3 corrective: resume after Ty's G2 check (2026-11-28)

This message wins over `CORRECTIVE.md` where they differ; `CORRECTIVE.md` wins over `PLAN.md`.

## Kickoff

You are continuing the **LocAI v6.8.8.3 "Home" corrective**.
- Repo: `tylerboor-gif/LocAI-Studio`.
- Continue on `claude/adoring-mccarthy-efele7`, **tip `b34c2d7c`**.

**Where it stands:**
- G1 and G2 are built and pushed, and the sandbox CI on `b34c2d7c` is **green** (run 46171912908).
- G3, G4, G5, the rest of F and Z are not started.

**This message wins over `docs/build-contract/v6.8.8.3/CORRECTIVE.md` where they differ, and CORRECTIVE.md wins over PLAN.md.** Save this message as `docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md` and push it first, with `[skip ci]`.

### Read first
1. `docs/HOUSE_RULES.md` and `AGENTS.md`
2. `docs/build-contract/v6.8.8.3/CORRECTIVE.md`: the full corrective, its rules, "Do not touch", G3–Z, and Ty's verification list
3. `docs/build-contract/v6.8.8.3/GATE_G.md`: what G1 and G2 did; accurate
4. `docs/reference/tia-design/README.md` and its two mockups
5. This message

- **`RESUME.md` and the root `BUILD_STATE.md` are stale:** they still describe Fable's state before the corrective. **Rewrite both first** (item 0 below).
- Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.

### Who does what (house rules 17 and 18, binding)
- **You (Opus) write all code** and review every diff.
- **Sonnet subagents:** run tests and the quick lane, write tests and paperwork, and read CI.
- **You read back failures only.**
- Push at the end of every batch.
- Never merge.
- Never claim owner-Mac results from Linux.

**New, binding: give Ty probe commands as**

```bash
npm run probe -- --stage <stage> --sha $(git rev-parse HEAD)
```

**never with a SHA you typed.** The last report gave him `b34c2d7c0ec5a2839ba2c50ac37a3b82e3b05922`. Its first 8 characters are right and the rest is invented (the real tip is `b34c2d7cd5a682cd355d71f2c5a126b8bf417ec0`), so both receipts came back INVALID.

### Ty's receipts on `b34c2d7c` (on #101): INVALID only by that wrong SHA. Use them.
- **`practice-0`: `RUNS_UNATTENDED`.**
  - 3 of 3 runs completed, 20 steps, 2.1 s.
  - Focus never stolen; the commit step never pressed; 0 site posts.
  - **Build the rest of Gate F.**
- **`route-1`: the same numbers as his earlier run on `b6b23d59`.**

  | Variant | Right of 61 | Answered unknown | Median |
  |---|---|---|---|
  | a | 43 | 16 | 1,497 ms |
  | b | 44 | 14 | 1,358 ms |
  | c | 45 | 16 | 1,396 ms |
  | **d** | **47** | **10** | **about 1,255 ms** |
  | e | 46 | 12 | about 1,200 ms |

  - The 14 cases missed in every variant: r18, r32, r33, r36, r37, r44, r45, r48, r49, r50, r51, r57, r60, r61.
  - **G4 takes variant d** (details under G4).

### Two planner corrections
1. **Tail-words (G1 item 3):** you were right. The kickoff's wording contradicted the test and the code comment. Keep what you built: a range that began in her playback, or within 600 ms after it, is hers.
2. **`route-1` (e):** as you noted, it differs from (d) only by the lessons slice (the dataset's instructions are already 186 characters). So **sleep's lessons are worth +1 case at about 55 ms**, and they stay.

---

## 0. Paperwork first (Sonnet)
- Rewrite `RESUME.md` and the root `BUILD_STATE.md` to the true state:
  - the corrective, G1 and G2 done;
  - Ty's receipts above;
  - next: G2b, then G3, G4, G5, F and Z.
- Push.

## G2b. Ty's G2 check: his seven notes [T, 11-28 13:22]

Ty: "Much better on what he's done with the place, visually." Fix these, then continue.

1. **The Companion's settings rail is a little too narrow** [T: "very slight adjustment"; his first screenshot].
   - [P] On `main` and now, `--settings-rail-w` is 272 px (`01-base.css:14`). Only the `comfy` space widens it (300–340 px).
   - So the squeeze comes from the TIA space's inner padding or card margins, or from what the rail now holds.
   - Compare the same window on `main`'s Test Lab and on the Companion page. Then:
     - remove the extra inner padding;
     - and give TIA's space a slightly wider rail, as `comfy` does (default: `.app-shell[data-space="tia"] { --settings-rail-w: 304px }`, stepping down at the same breakpoints).
   - Check that the stage still fits without scrolling at his window sizes (the Gate B boot check).
2. **The brain model cards go back to how they looked before .3** [T]: "I do not like the new appearance… nor should more options be hidden under a caret… revert back to the way they previously visually appeared (color tints when selected and everything)".
   - Restore the card look from `main` (`7ada15d6`): `brainCard` and its CSS in `tai/TaiConversation.tsx` and the `taui-model*` styles, with the provider-colour tint on the selected card.
   - **Every card is shown.** Remove the "Other voices" fold (`TaiConversation.tsx:329`). Grok Realtime and Gemini Live are ordinary cards after the local brains.
   - This reverses the planner's .3 Gate C item 4 ("one compact chooser… under Other voices"). That was the planner's call, not Ty's.
3. **Qwen's "Apple voice / Text only" pills** [P: not legacy].
   - Qwen is the only card with two modes: `qwen-local` (talk to Qwen with Apple's speech in and out) and `qwen-text` (typing only). Every other card has one mode.
   - **Show the two pills only while the Qwen card is the selected one** [T default].
4. **The rail's order** [T, his exact order; it replaces .3 Gate C item 4]. Top to bottom:
   1. **TIA · intelligence & session:**
      - Working mode;
      - Conversation style;
      - TIA's local brain (the model cards, as in item 2);
      - the parameters for the selected brain: Apple's parameters for Apple; **Qwen's parameters only while Qwen is selected.**
      - **Each section's own explanatory text moves with it** and sits under the section it explains. Nothing is left orphaned at the end.
        - The "No cost…" and privacy lines (`TaiConversation.tsx` ~343) go under the model cards.
        - "Notes only" and the other model-free modes sit with the model cards.
        - The link to past conversations and history in Activity sits with the session.
        - **Delete** the builder-facing lines "These controls reuse the Studio settings rail…" (`TaiCompanion.tsx:907`) and "Retained session facts… Separate from the next selected transport."
   2. **TIA's local brain setting** (Automatic / Apple first / Qwen first) **and Deep brain**, only if neither already has a home on Abilities › Brains & Hub. If one does, the rail does not repeat it (one home each, as in .3 Gate C).
      - Deep brain is a `Select` today (`TaiModelSettings.tsx:101`), which is a caret menu. Wherever it stays, it becomes a `Segmented` (Private cloud · Qwen).
   3. **How TIA is set up.**
   4. **Tools**, then **Wake phrases.**
   5. **Shortcuts.**
   6. **Readiness.**
   7. **TIA session usage** isn't in Ty's list. Default: it goes last, after Readiness.
   - **No caret folds in the rail.** That covers "Session usage & diagnostics", "Voice engines", "Apple response metrics" and "Tools" (`TaiConversation.tsx:414–461`). Show the content, or move raw diagnostics behind a "Diagnostics" view.
   - Add a mounted test that fixes this order.
5. **Activity › Conversations** [T]:
   - widen the pane so it takes a larger share beside the activity list (default: about a third of the content width, at least 420 px);
   - **Open · Export · Delete as one row of pill buttons per conversation**, as in the reference. Today they are three stacked full-width buttons.
6. **"Working on" shows yesterday's web read as current work** [P, `TaiActivityLedger.tsx:146`, `:232`].
   - It shows the newest record whatever its state, with a time and no date. The planner's mockup modelled it the same way, so this is partly the planner's miss.
   - **Fix:** "Working on" shows only work that is running now: an action in progress, a running Hub job, a sleep or practice pass.
   - When nothing is running: "Nothing running", then a quiet "Last: <title> · <day, time>", with the day named when it isn't today.
7. **Abilities: uneven card sizes look messy** [T, screenshots].
   - **The toggle always sits on the title line.**
     - Cards are wide enough for that: use the reference's `minmax(300px, 1fr)`, or more if a title needs it.
     - The title wraps inside its own space; the status chip and toggle never drop below it.
     - Today "Look at your screen or camera", "Open a LocAI destination" and "Choose TIA's microphone" have it below.
   - **The minutes card's settings push the whole next row down.**
     - The card keeps only the ability.
     - Its settings (take minutes, minutes project, keep raw transcripts, polish with Apple Cloud, also send to Apple Notes, rolling summary, maximum scribing) open from a "Settings" pill on the card, in a popover.
     - Apply the same rule to any other card holding sub-settings, except chips such as the Reminders lists.
   - Cards align to the top of their row.
   - The black outline around the whole card grid in his screenshot shows only for keyboard focus (`:focus-visible`), never after a click.
   - Add a mounted check that no card's toggle sits below its title row at 1,440 px and 1,100 px.

**Also from GATE_G's carried list** (Ty's rule is no carets on TIA's pages):
- Every fold in the rail (item 4) goes, and so does every fold on the pages he uses daily (Companion, Activity, Memory, Abilities, Check-up).
- Whatever is left must be titled "Diagnostics", or be listed in GATE_G with the reason.
- The `tiaFolds` allowlist shrinks to match.

**Push G2b.** Screenshots go on the PR. Tell Ty what to look at, with the probe command form above if any probe is needed.

## G3, G4, G5, F, Z
As in `CORRECTIVE.md`, with these additions:
- **G4, variant d:**
  - Take `request` and `continuesTopic` out of the routing decision.
  - `continuesTopic` is set only on turns with a web answer in the last 10 minutes; `request` only on turns that will look something up. Use a small second typed call on those turns, or derive the value from the turn's record.
  - Prove that the hand-up or lookup query and the web follow-up still work. Keep sleep's lessons in the decision.
  - Then add the `unknown` → rules-intent fallback, recorded as `intentFrom: 'fallback'`.
  - **Do not ask Ty to re-run `route-1`** [T: its three receipts are enough]. The full check-up at the close measures the same 61 cases; the target there is at least 47/61, at a decision median of about 1.25 s.
  - Drop `route-1` from CLOSEOUT's probe list (CORRECTIVE.md Z item 2). The stage stays in the kit for later use.
- **No probe in this corrective uses the private cloud.** `route-1` is on-device only (`route1.mjs:6`), and `practice-0` uses no model. Any new probe or step that calls the private cloud must say so in Ty's steps, with its call count.
- **Ty's verification list in CLOSEOUT** adds the G2b items:
  - rail width and order;
  - brain cards restored with their tints, and no "Other voices" fold;
  - Qwen's pills only with Qwen selected;
  - Conversations wider, with one-row buttons;
  - "Working on" honest;
  - Abilities' toggles on the title line, and the minutes settings in a popover.

---

## If the session runs out of room
Start a fresh session with:
> Continue the LocAI v6.8.8.3 corrective on `claude/adoring-mccarthy-efele7`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.3/BUILD_STATE.md`, `CORRECTIVE.md`, `RESUME_AFTER_G2.md` and `GATE_G.md`. Resume from the last pushed batch. Same rules: you write code; Sonnet subagents test, write docs and read CI; push every batch; probe commands use `$(git rev-parse HEAD)`; never merge.
