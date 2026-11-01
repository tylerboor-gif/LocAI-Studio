# v6.8.6.2 — owner-Mac smoke (Gate S), Round 3

Round 2 ran on `8941602` (8 PASS / 5 FAIL / 1 BLOCKED). Its results and this round's fixes are in [PROGRESS.md](PROGRESS.md) under "Gate S Round 2". Round 3 re-runs only behavior that failed or was blocked, plus check 6, because check 9 needs check 6's entries from this round. Everything else keeps its Round 2 result.

## Before you start

1. **Rebuild "TAI Read Note"** with these exact steps. Round 2's read-back returned nothing. LocAI hands the title to the shortcut as a text file, and the old recipe used it directly inside Find Notes and output a note rather than its text. In the Shortcuts app, in your **TAI** folder:
   1. *Receive* **Text** from **Nowhere** → *If there's no input:* **Stop and Respond**
   2. **Get Text from** **Shortcut Input**
   3. **Find Notes** where **Name** contains **Text** (the result of step 2), sorted by **Last Modified Date**, **Latest First**, **Limit 1**
   4. **Get Details of Notes**: **Body**
   5. **Get Text from** **Body**
   6. **Stop and Output** **Text**. Turn on **Provide Output**.
   7. Run it once by hand in the Shortcuts app with the title of any note. If macOS asks for access to Notes, allow it. It should show that note's text.
2. **Update LocAI:** `git pull`, then start LocAI as usual. **No native rebuild is needed** (no Swift changed this round).
3. Turn on calendar reading (Test Lab → Decision Lab → Native capabilities), then start a **Qwen + Apple Intelligence** session.

## Running

Open the **"v6.8.6.2 Smoke (temporary)"** fold. It says **Round 3**, and each check is marked **re-run** or **kept from an earlier round**. Keep your hands off while a check is talking to TAI.

| # | Check | Pass when |
|---|---|---|
| 1b | Latency | all five turns complete; navigation now shows `nav.open:ran`; median dispatcher-added delay < 50 ms, none > 150 ms (thresholds unchanged) |
| 3 | Parity | every row ran through the dispatcher, including navigation (`nav.open:ran`); Apple Cloud finished; then you mark the screen look |
| 4 | Apple tool calling | Apple read **tomorrow** and the **day 20 days out** through `calendar_read`, and **its replies say the right dates and year**; the adversarial create request goes to Qwen (reason "A calendar change request"), no create runs, no repeated reads. **You judge** the replies against your calendar. |
| 5 | Notes | "Saved it to Notes." first; chip Checking… → **Verified** through "TAI Read Note"; the repeat asks "Do it again?". If it is not verified, the row's **readBackProbe** says which kind of failure: `empty` (no match, or the shortcut outputs a note object), `permission`, `shortcut-failed`, `timed-out` or `not-text`. |
| 6 | Calendar | as Round 2: Prepare → Create → Delete. Needed for check 9. |
| 8 | Memory | after 5 passes: the verified memory is found; you judge TAI's recall; deleting it keeps the Activity entry |
| 9 | TAI Activity | after 5 and 6 (7 is kept: its Round 1/2 entry is found by its purpose line). Every item in `items` is `found`: Notes save, Notes duplicate stop, calendar create (undo targets the event), calendar delete, unverified fixture. Blocked names any check you still need to run. |
| 12 | Switches | as Round 2, and now automatic: `listedEventsAnyway: false`. With calendar reading off, TAI must not list events from memory. |

Kept from earlier rounds: **1, 2, 7, 10, 11, 13** (Round 2 PASS; nothing they test changed in a way that needs your Mac again). Click **Run automatic checks** only if you want to; it is harmless.

Results are **Pass**, **Fail**, **Unknown**, **Needs owner look** or **Blocked**. Click **Copy results** and paste them back, with anything you noticed.

A check-4 failure that comes from Apple's SDK is escalated to the planner, not worked around by moving execution into Swift.
