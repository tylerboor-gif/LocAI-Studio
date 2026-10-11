# v6.6.6.4 Owner Smokes

The builder proved behavior deterministically for $0, with no browser and no paid provider call. The judgments below are yours. They're ordered cheapest-first; smoke 5 costs nothing.

## 0. Visual pass: Mission Control (both themes)

Open any job and check it in light mode, then dark mode.

- [ ] **Beside "Mission Control":** the job title, one state chip, and the compact Draft → Complete stages. Directly beneath: the scoreboard, unchanged, with every metric and lane.
- [ ] **No full-width bands** under the header.
- [ ] **Action cluster:** Team / Board / Crew / Ledger and the action buttons sit top-right on the backdrop, with no slab behind them. They stay put when you scroll, and no button wraps onto two lines.
- [ ] **Chips:**
  - Blocked, Plan edited, Plan corrections and Review required appear as chips.
  - Each opens a glass popover with its full content and buttons.
  - Text is legible over the backdrop.
- [ ] **Planning:** while the Lead plans, the state chip reads "Lead planning" and the Lead card shows "Planning".
- [ ] **Parallel run:** each running task lifts on the plan flow and the board. Other tasks desaturate. The chip reads "Live · N requests".
- [ ] **Reduced motion** (in your OS settings): nothing pulses, and state is still readable.

## 1. Tablature

Use the Tablature preset with GPT-Audio plus at least one other writer on the crew. Kimi isn't required; any text worker with May write on will do.

- [ ] **Before approval,** Plan corrections shows the split: "Listen: Write tablature.md" stays with GPT-Audio, and "Write tablature.md" moves to the text writer, with the reason.
- [ ] **During the run:**
  - `tablature.md` appears in the job files as soon as it's written.
  - Proof-listen reports corrections.
  - The correction task edits the **same** file.
- [ ] **Closing review ends honestly:** either Complete, or "Review required" with defects. It never shows Stopped.
- [ ] Musical accuracy is your judgment.

## 2. Self-Heal

- [ ] Bundle Work Queue tickets, then choose Repair with Hub. The Hub's **first frame** is already populated.
- [ ] While that handoff is still unsubmitted, press ＋ New job. The new job is clean, with no tickets and no repository.
- [ ] Run the repair. If the closing review fails, the job shows Review required, never Stopped. A bounded repair runs, and the Lead re-reviews.

## 3. Artifact Runtime II website preview ($ cheap)

- [ ] Choose the preset **"Tiny stateful website (Artifact Runtime II smoke)"**, then plan, approve and run.
- [ ] In the job's Outputs, press **▶ Open preview**. The site opens in the sandbox.
- [ ] Change the counter, note and theme. Close the preview, reopen it, and check that the state is restored.
- [ ] Produce a new revision, for example through a repair or a revision job. It **starts clean**.
- [ ] No deployment option appears anywhere.

## 4. Model controls

- [ ] On a Claude 5 role, set Effort to Max. The "Sends:" line updates. Temperature shows "Not accepted".
- [ ] On a model whose support is Unknown (for example Kimi K2.6 temperature), the control reads Unknown, not a slider.
- [ ] Run a task, then open the Task Inspector. Its Request line shows what was sent and anything that was not sent, with the reason.

## 5. Global Ledger ($0)

- [ ] **Leaderboard:** filter by task class.
  - Small samples read "provisional".
  - Choose "Must be able to: Write workspace files". GPT-Audio is shown as ineligible, whatever its record.
- [ ] **Published Pricing:**
  - Each provider shows its official page, as-of date and freshness.
  - DeepSeek, Z.ai and Alibaba read "unverified".
  - Press **Record re-check** on one of them after checking its page; its freshness updates and no rate changes.
- [ ] **Recorded price changes:** shows gpt-5.3-codex going from Unknown to $1.75 / $14 / $0.175 cached on 2026-09-22.

## 6. Self-Build canary

Run this only after the smokes above are stable. Use a bounded Self-Build canary with an owner-approved ceiling, or go straight to the Gemini modernization wager.

## Reissue re-checks (corrective pass)

Only the four corrected areas need a second look.

- [ ] **Scoreboard:** every crew member's spend lane is visible again, including during a parallel run. The totals on the left are unchanged.
- [ ] **Header:** reads Job title → Standalone → state chip, left-justified.
- [ ] **Crew cards:** no "Capabilities / controls" row. The model controls are still there.
- [ ] **Lead planning:** unmistakable in the header chip, on the Lead card **and** on the Lead's swimlane, in both themes. With reduced motion on, the state is static but still strong.
- [ ] **Parallel run:** each live plan-flow task is visibly larger and raised. Queued and blocked tasks look calm.
- [ ] **Global Ledger → Published Pricing:**
  - Cards don't overflow or collide at any window width.
  - Long notes show "more".
  - Image, video and audio services sit in a contained table.
  - No text sits directly on the backdrop, in light or dark mode.
- [ ] **Repair bookkeeping:** after a repair that only replies in prose, the job stays in Review required and no new revision appears.
