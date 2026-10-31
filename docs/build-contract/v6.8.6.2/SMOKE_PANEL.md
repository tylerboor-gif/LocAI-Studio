# v6.8.6.2 — owner-Mac smoke (Gate S)

## What to do (plain English)

1. **Before you start (one time):** in the Shortcuts app, in your **TAI** folder, build **“TAI Read Note”**:
   - *Receive* **Text** from **Nowhere** → *If there's no input:* **Stop and Respond**.
   - **Find Notes** where **Name** contains **Shortcut Input**, sorted by **Last Modified Date**, **Latest First**, **Limit 1**.
   - **Get Body of Note** (or the closest action your Shortcuts app offers).
   - **Stop and Output** the result. Turn on **Provide Output**.
   - You already have “TAI Save to Notes” from v6.8.6.1; check 5 needs both.
2. **Update LocAI:** in Terminal, in your LocAI folder, run these one after another:
   - `git pull`
   - `npm run tai:native-build` (rebuilds LocAI Senses with the new tool and calendar code)
   - `npm run tai:native-check`
   - then start LocAI as usual.
3. **Arm calendar reading:** Test Lab → Decision Lab → Native capabilities → turn on “Read upcoming calendar events” (and grant macOS calendar access if asked).
4. **Open the panel:** Test Lab → TAI → the fold **“v6.8.6.2 Smoke (temporary)”** in TAI's rail.
5. **Start a session:** choose **Qwen + Apple Intelligence** and start it (most checks talk to TAI).
6. Click **Run all checks** (1, 2, 11, 13 run by themselves), then run the others in order: **1b, 3, 4, 5, 6 (then Delete), 7, 8, 9, 10, 12**, and **13** last after ending the session.
7. For rows that say *Needs owner look*, mark **Pass**, **Fail** or **Unknown** from what you saw or heard.
8. Click **Copy results** and paste them back here, with anything you noticed in your own words.

Check 1b sends a navigation turn that opens Projects; come back to Test Lab to continue. Check 6 creates “LocAI smoke event” tomorrow at 9:00 and then deletes it after you confirm. Check 7 makes no note. Nothing in the panel spends money or starts a Hub job.

## The checks

| # | Check | Pass when |
|---|---|---|
| 1 | Native build stamp, modules, Apple model tools | native mode, both apps fresh, `appleModel` lists `toolResult` (and its tool limits), `calendar` lists `deleteCreated` |
| 1b | Latency (critical): calendar question, a shortcut run, a note save, small talk, navigation | median dispatcher-added delay < 50 ms and no turn > 150 ms (measured directly; first-audio times shown for comparison with v6.8.6.1 by ear or telemetry) |
| 2 | Resolver snapshot | counts by method/effect; native readiness agrees with the manifests; no copied model facts |
| 3 | Parity | navigation, mic choice, calendar read, a shortcut, Apple Cloud each go through the dispatcher with their v6.8.6.1 route shapes; the owner marks a look |
| 4 | Apple tool calling (critical) | Apple called `calendar_read` for tomorrow and for a day 20 days out, the dispatcher answered, the replies reflect the calendar; the adversarial create was refused (no create ran) |
| 5 | Verification · Notes | reply "Saved it to Notes." arrives first; chip Checking… → Verified via "TAI Read Note"; no second line; the repeat request asks "Do it again?" |
| 6 | Verification · Calendar | the test event is Verified, then deleted after the panel asks |
| 7 | Unverified path | a fixture save never lands: the chip says Checking again…, then Unverified once |
| 8 | Memory | the verified outcome is a `tai-verified` memory; the owner judges TAI's recall; deleting the memory keeps the Activity entry |
| 9 | TAI Activity | entries for 5–7, the duplicate stop, JSON/CSV export; no amounts |
| 10 | Persona | the owner reads the compact (Apple) and full (Qwen) renderings: does TAI describe what he can do correctly? |
| 11 | Batch integration (fixture) | one approval for two fixture packets ($1 each, $2 total), a plan with one qualified and one excluded model; no Hub job |
| 12 | Switches | Let TAI decide off: no tools, routes as before; calendar off: not used, not offered, absent from the persona; both restored |
| 13 | Leftovers | no calls in flight, nothing still checking, no smoke event left |

Results are Pass / Fail / Unknown / Needs owner look, with raw diagnostics (scalars, ids, LocAI's own smoke items only). The builder fixes only what the results show; you re-run only failed checks, at most two rounds. A check 4 failure that comes from Apple's SDK (the 26.5 `Tool` protocol behaving differently) is escalated to the planner, not worked around by moving execution into Swift.
