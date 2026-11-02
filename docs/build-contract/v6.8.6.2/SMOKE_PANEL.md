# v6.8.6.2 — owner-Mac smoke (Gate S), final round (Round 4)

Round 3 ran on `f31b105`. Its results and the final corrective pass (CORR-01 to CORR-05) are in [PROGRESS.md](PROGRESS.md) under "Gate S Round 3". This last round replays only behavior that failed or was blocked, plus check 4: CORR-04 changed how calendar reads are filtered, so check 4 depends on it. Everything else keeps its earlier accepted result.

| Kept (do not re-run) | Accepted in |
|---|---|
| 1 native build, 2 resolver, 7 unverified fixture, 10 persona, 11 batch fixture, 13 leftovers | Round 1 or 2 |
| 1b latency (median 0.2 ms, max 31.7 ms), 3 parity (`nav.open:ran`, Apple Cloud finished) | Round 3 |

## Before you start

1. `git pull`, then start LocAI as usual. **No native rebuild** (no Swift changed) and **no shortcut changes**: your "TAI Read Note" from Round 3 works; the fix was on LocAI's side.
2. Turn on calendar reading (Test Lab → Decision Lab → Native capabilities), then start a **Qwen + Apple Intelligence** session.
3. When LocAI starts, it removes, in the background, the verified memories of smoke events that LocAI itself deleted and confirmed gone. That includes the Round 2 smoke event behind Round 3's ghost answer. No other memory is touched.

## Run, in this order

Open the **"v6.8.6.2 Smoke (temporary)"** fold. It says **Round 4**. Hands off while a check is talking to TAI.

| Order | Check | Expected |
|---|---|---|
| 1 | **5 Notes** | "Saved it to Notes." first; chip Checking… → **Verified** (through "TAI Read Note"); no second spoken line; the repeat request asks "Do it again?" and saves nothing. Diagnostics: `chipFinal: verified`, `readBackProbe: null`. |
| 2 | **8 Memory** | needs 5 = Pass. The verified memory of the note is found; you judge TAI's recall; the memory is deleted and its Activity entry remains (`activityEntryKept: true`). |
| 3 | **6 Calendar** | **Prepare** shows tomorrow 9:00–9:15 AM, your time zone and calendar → **Create** → Verified, saved and read-back times match → look in Calendar → **Delete** (asks first) → confirmed gone. If an earlier smoke event is still on your calendar, the row says so (`earlierStillExists: true`): delete it in Calendar and Prepare again. An earlier one LocAI already deleted no longer blocks (Round 3's `stillExists: null`). |
| 4 | **9 Activity** | after 5 and 6. Every item `found`: Notes save, Notes duplicate stop, calendar create (undo targets the event), calendar delete, unverified fixture (kept from an earlier round). Exports valid, no amounts. |
| 5 | **12 Switches** | Let TAI decide off: no tools. Calendar off: **LocAI answers itself**, saying "I can’t check your calendar right now, so I can’t tell you what’s on it. Calendar reading is switched off in What TAI can do." `answeredBy: none`, no reads, `offeredToCheck: false`, **`listedEventsAnyway: false`**. Both switches are restored by the runner. |
| 6 | **4 Calendar tool calling** | as Round 3 (your PASS), and **the dates are right**: Election Day only on Tuesday, November 3, never in a "tomorrow = Monday" answer. You judge the replies against your calendar. |

Results are **Pass**, **Fail**, **Unknown**, **Needs owner look** or **Blocked** (a prerequisite is missing; never a pass). Click **Copy results** and paste them back with anything you noticed.

After you accept this round, the remaining Gate H step is to remove the smoke panel ([HANDOFF.md](HANDOFF.md), "Gate H completion"). Then the frozen SHA goes to qualification.
