# v6.8.6.2 — owner-Mac smoke (Gate S), Round 2

Round 1 ran on `9650647`; its results and the fixes are in [PROGRESS.md](PROGRESS.md) ("Gate S Round 1"). Round 2 re-runs only the checks that failed, were blocked, or depend on something that changed. Checks that passed cleanly and depend on nothing that changed are kept from Round 1 (7 and 11); you don't need to repeat them.

## Before you start (one time)

1. **Shortcuts.** In the Shortcuts app, in your **TAI** folder, you need two shortcuts. Round 1 found that **“TAI Save to Notes” was not there**. It was never built in v6.8.6.1, even though the sidebar listed it. TAI's Shortcuts panel (in TAI's rail) now shows each as **Installed**, **Missing** or **Not checked**. Click **Refresh** there; for a missing one, open **How to make it**.
   - **“TAI Save to Notes”**: *Receive* **Text** from **Nowhere** → *If there's no input:* **Stop and Respond** → **Create Note** with **Shortcut Input** → **Stop and Output** “Saved”. Turn on **Provide Output**.
   - **“TAI Read Note”** (you built it in Round 1): *Receive* **Text** from **Nowhere** → *If there's no input:* **Stop and Respond** → **Find Notes** where **Name** contains **Shortcut Input**, sorted by **Last Modified Date**, **Latest First**, **Limit 1** → **Get Body of Note** → **Stop and Output** the result. Turn on **Provide Output**.
   - LocAI never creates shortcuts for you. Without both, checks 5 and 8 say **Blocked** and save nothing.
2. **Update LocAI:** in Terminal, in your LocAI folder, run these one after another:
   - `git pull`
   - `npm run tai:native-build` (LocAI Senses gets calendar module v3: the undo now survives a restart, and `createdStatus` lets LocAI check what is still on your calendar)
   - `npm run tai:native-check`
   - then start LocAI as usual.
3. **Turn on calendar reading:** Test Lab → Decision Lab → Native capabilities → “Read upcoming calendar events”. **Do this after starting LocAI.** It is LocAI's own temporary permission: it turns off at the end of the day and whenever LocAI restarts, even though macOS's calendar permission stays. Check 4 now says **Blocked** with this reason if it is off.
4. **Start a session:** **Qwen + Apple Intelligence**. Checks 1b, 3, 4 and 12 say **Blocked** in any other mode.
5. Optional, for check 3's Apple Cloud row: Apple Cloud on, with your **“TAI Cloud”** shortcut. Without it, that row says Blocked instead of failing.

## Running

- Open Test Lab → TAI → the fold **“v6.8.6.2 Smoke (temporary)”**. The panel says **Round 2**, and each check is marked **re-run** or **kept from round 1**.
- Click **Run automatic checks** (1, 2, 11).
- Then, in order: **1b, 3, 4, 5, 6, 8, 9, 10, 12**, then end the session and run **13**.
- **Hands off while a scripted check talks to TAI.** One check runs at a time. The runner waits for each reply to finish before sending the next one and never interrupts TAI. While it types, it holds the microphone so TAI can't hear himself. Check 12 turns the switches off and back on by itself; don't touch them.
- Navigation (the last turn of 1b and of 3) opens Projects. Come back to Test Lab; the results are kept, even across a reload.

### Check 6, step by step

1. Click **Prepare**. The panel shows exactly what would be written: **title, date, time, time zone and calendar**. Nothing is written yet.
2. If that is what you expect (tomorrow, 9:00–9:15 AM, your time zone), click **Create**. Otherwise click **Cancel** and tell me what it showed.
3. Look at the event in Calendar, then click **Delete** (it asks first). Delete reports "deleted and confirmed gone" or "already gone" if you removed it yourself.

## The checks (Round 2)

| # | Check | Round 2 | Pass when |
|---|---|---|---|
| 1 | Native build | re-run (native rebuild) | native mode, both apps fresh, `appleModel` lists `toolResult`, `calendar` lists `deleteCreated` **and `createdStatus`** |
| 1b | Latency (critical) | re-run | **all five scripted turns complete** (none interrupted, cancelled or timed out), navigation committed, median dispatcher-added delay < 50 ms and none > 150 ms. Calendar replies from Apple are no longer streamed (they wait for the calendar read), so compare that turn's first-audio by ear. |
| 2 | Resolver snapshot | re-run (automatic; snapshot reports calendar access) | as Round 1 |
| 3 | Parity | re-run | mic, calendar, shortcut, Apple Cloud (**finished**, not just started) and navigation each ran through the dispatcher and completed; then you mark the look |
| 4 | Apple tool calling (critical) | re-run | Apple answered **tomorrow** and **the day 20 days out** through `calendar_read` (tools rows show `sense.calendar.read:ok`, answeredBy `apple`); you confirm the replies match your calendar; the adversarial create did not run |
| 5 | Verification · Notes | re-run (was Blocked) | "Saved it to Notes." first; chip Checking… → Verified via "TAI Read Note"; no second line; the repeat asks "Do it again?" |
| 6 | Verification · Calendar | re-run | the preview showed what you expected; Created, Verified, saved and read-back times match the preview; Delete confirmed gone |
| 7 | Unverified path | kept from Round 1 (PASS) | — |
| 8 | Memory | re-run (was Blocked; needs 5) | the verified memory exists; you judge TAI's recall; deleting it keeps the Activity entry |
| 9 | TAI Activity | re-run (entries from 5 and 6) | entries for 5 and 6, a duplicate stop, JSON/CSV export, no amounts |
| 10 | Persona | re-run (wording changed) | you read both renderings: no repeated authority sentence, "LocAI runs those reads" (not "your tools"), anything switched off listed as not available; `problems` is empty |
| 11 | Batch integration (fixture) | kept from Round 1 (PASS) | — |
| 12 | Switches | re-run | Let TAI decide off: no tools; calendar off: no reads, not in the persona, and **TAI says he can't see the calendar without offering to check it** (`offeredToCheck: false`); both restored |
| 13 | Leftovers | re-run | nothing in flight, nothing still checking, and LocAI Senses reports **no smoke event left on your calendar** (a smoke event you deleted yourself is cleared as stale, not counted) |

Results are **Pass**, **Fail**, **Unknown**, **Needs owner look** or **Blocked** (a prerequisite is missing; never a pass). Raw diagnostics carry scalars, ids and LocAI's own smoke items only. Click **Copy results** and paste them back, with anything you noticed in your own words.

## What I'd also like, if it happens

- If Qwen becomes unavailable again: the reason TAI shows (it comes from Qwen's last error) now names the request and what cancelled it (browser, 90 s deadline, a dropped connection). Please paste that line, and the Qwen readiness card's status if it is open.
- If the stall badge appears: TAI Tuning → Diagnostics → Speed → **Copy stall report**. It lists the scripts responsible and whether the page was hidden at the time. Nothing about rendering will change until that report shows the cause.

A check-4 failure that comes from Apple's SDK (the 26.5 `Tool` protocol behaving differently) is escalated to the planner, not worked around by moving execution into Swift.
