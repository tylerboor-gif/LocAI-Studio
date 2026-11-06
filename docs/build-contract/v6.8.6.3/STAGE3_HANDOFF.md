**Wrap-up at owner request:** UI checkpoint pushed for inspection; exact-SHA UI CI, remaining manual full-page review, and owner acceptance are outstanding. Gallery work skipped. [Completed checks and resume items](corrective/UI_ACCEPTANCE_REISSUE.md#wrap-up-checkpoint--owner-requested-push-now).

# UI acceptance must precede functional resmoke

`1d980da` was rejected by the owner for blocked Test Lab scrolling and underdelivered UI. Start with the current [UI corrective resmoke](corrective/UI_ACCEPTANCE_REISSUE.md), then continue remaining functional items only after UI acceptance. The earlier instructions and PASS evidence below are historical. Version 6.8.6.3. Gate H is complete; final independent qualification is pending.

# Stage 3 corrective candidate supersedes the instructions below

Current Gate H branch: `chore/v6.8.6.3-gate-h-closure`. Read [corrective resmoke and resume](corrective/RESMOKE_AND_RESUME.md), [checkpoint evidence](corrective/README.md) and [issue disposition](corrective/ISSUE_DISPOSITION.md). Native Swift **has changed** in the corrective; rebuild it before the targeted smoke. Existing Stage 3 owner PASS observations are preserved. **Gate H engineering closure complete; NOT RELEASED / NOT FULLY QUALIFIED.** The earlier handoff below is retained as historical context.

# v6.8.6.3 — Stage 3 owner final smoke (checkpoints F0, F, G, U)

**Historical Stage 3 checkpoint.** It records the owner-smoke instructions and results as they stood before Gate H. The current status is engineering closed with known exceptions; see [final Gate H handoff](HANDOFF.md). The temporary panel has been removed. Version remains 6.8.6.3.

- What changed, why, root causes and every test run: [PROGRESS.md](PROGRESS.md), sections "Stage 2 owner live acceptance" and "Stage 3 …".
- Claims: [CLAIM_MATRIX.md](CLAIM_MATRIX.md) (`v6863.f0_action_authority`, `v6863.f_ask_tai`, `v6863.g_triggers`, `v6863.u_corrections`).
- Shortcut recipe: [ASK_TAI_SHORTCUT.md](ASK_TAI_SHORTCUT.md).
- Nothing in Stage 3 ran on your Mac, iPhone, Watch, Metal/MLX or a macOS runner. Every PASS here is a Linux run of the production code, with stand-ins where named.

## Your Stage 2 results (recorded, Nov 4)

- **PASS:** D.1–D.4 and D.6–D.9.
- **D.5 functional fail:** root-caused and fixed in F0. There was no conversational path to the calendar preview, so TAI's "OK" was only text.
- **D.10:** your persistent private Serve stays. Do **not** take it down. Funnel stays prohibited.

## Before you start (Mac)

1. Pull the branch and restart LocAI the usual way (launcher + Vite), so the new launcher routes and the trigger runner start. Your Serve keeps pointing at `127.0.0.1:8891`; nothing to change.
2. Run `npm run tai:native-build` (no Swift changed in Stage 3; this confirms the native build is current). If it fails, paste the last 30 lines.

## Owner smoke runbook (numbered; each section stands alone)

### 1. Remote calendar request (F0, replaces D.5)

1. **iPhone, cellular, Remote TAI page:** type *"Add a five-minute test event on November 6, 2026 at 2 PM called LocAI remote test"*.
   - **Pass:** "Waiting for your approval" appears on the phone with **Title** *LocAI remote test*, **Starts** Fri, Nov 6, 2026, 2:00 PM, **Ends** 2:05 PM.
   - Nothing is on your calendar yet.
2. **Approve on the phone.**
   - **Pass:** TAI replies "Added “LocAI remote test” … ", either "I checked: it's on your calendar" or "I haven't confirmed it yet".
   - It appears **once** in Calendar.
   - TAI Activity shows it from your device: on the phone *from <device>*; on the Mac, open the entry: *Why … from <device>* and *Approval … owner on <device>*, then Verified.
3. **Same request again → Decline.** **Pass:** "Okay, I didn't add …" and nothing new in Calendar.
4. **Same request again within a day → Approve.** **Pass:** "I didn't add it again: you already have …" (the duplicate guard).
   - Optionally say *"add it again"*: it asks for approval again.
5. **Ambiguous:** *"Add an event tomorrow at 2"*. **Pass:** "I didn't add anything: I need what to call it and whether the time is AM or PM." No approval appears.
6. **On the Mac (typed or spoken):** *"Add Dentist on Friday at 3 PM for 30 minutes"*.
   - **Pass:** an *"Add this event to your calendar?"* card shows the exact fields. *Add this event* creates it once.
   - Clean up: delete the test events with Undo in TAI Activity (or Calendar).
7. **Honesty:** ask *"Move my dentist appointment to Monday"*. **Pass:** TAI says it can't move, change or delete events from a conversation, and nothing changes.

### 2. Ask TAI shortcut, Siri, Action button, Watch (F)

1. Build **Ask TAI** and **Ask TAI – test** per [ASK_TAI_SHORTCUT.md](ASK_TAI_SHORTCUT.md). The shortcut gets its own credential, paired from the Remote TAI page with a Mac code.
2. **Run the test shortcut.** **Pass:** "TAI here. Your Ask TAI shortcut reached your Mac." The Mac's Remote access shows *Last test ping …*.
3. **Run Ask TAI:** "What's on my calendar today?" **Pass:** a short spoken or shown answer.
4. **Ask TAI:** "Add LocAI shortcut test to my calendar on November 6, 2026 at 4 PM".
   - **Pass:** "Waiting for your approval in TAI: Add a calendar event…". Nothing is created until you open the Remote TAI page on the iPhone and approve.
   - Then delete it.
5. **"Hey Siri, Ask TAI"** (unlocked, then locked); the **Action button**; the **Watch** (with the iPhone nearby, then without it if you can); a **widget**.
   - For each: works, or what it said.
   - The Watch is the most uncertain path: the Watch itself doesn't run Tailscale.
6. **On the Mac, remove the "Ask TAI shortcut" device.** **Pass:** the shortcut now gets "This device was removed …".
   - Pair it again if you want to keep it.

### 3. Triggers, quiet hours, missed run, pending approval (G)

All of these are in **Test Lab → What TAI can do → Triggers**.

1. **New trigger:** *At a time*, 2 minutes from now, today; *Tell me something*: "Stretch your legs"; deliver to a Mac notification and to TAI.
   - Press **Allow** on Mac notifications if asked.
   - **Pass:** at that minute a Mac notification "TAI · …" appears (only if macOS allows it, and the panel says whether it does). *Recent runs* shows *Done*.
   - Next time you talk to TAI with "Hey TAI", he says the line plus "Want the rest?".
2. **Quiet hours:** edit it to run in 2 minutes with quiet hours covering now. **Pass:** *Held (quiet hours)*, and nothing is said or notified.
3. **Missed run:**
   - Set a trigger for 2 minutes ahead, then **quit LocAI** until 15 minutes past it, then start LocAI.
   - **Pass:** one *Missed* record ("LocAI wasn't running at …; not run late"). Nothing runs late.
4. **Pending approval:** new trigger *From my shortcut* (or *Run now*), *Use one of TAI's capabilities* → *Delete an event TAI added* (or *Add a calendar event*).
   - **Pass:** the run says *Waiting for your approval*. **TAI Activity → Waiting for your approval** lists it with its fields, and nothing has happened.
   - Decline it.
5. **Calendar-relative (optional):** 30 minutes before events whose title contains a word in your next event.
   - **Pass:** it fires once for that event, and again never.
   - It needs your standing calendar read on.

### 4. Morning brief (G)

1. Triggers → **Morning brief** → Edit. Set the time to 2 minutes from now and today's weekday.
   - Optionally include weather with your coordinates. That also needs "Allow this trigger to use things that leave this Mac", because the coordinates go to Open-Meteo.
   - Save, then **Turn on**.
2. **Pass:** a Mac notification (if allowed). The Remote TAI page on the phone shows **From TAI** with the brief.
3. The next "Good morning, TAI" gets one line plus "Want the rest?". "Yes" reads it all.
4. **Copy what the run summary says** about who wrote it (Apple Intelligence on this Mac, or LocAI's own wording).
5. Check that its calendar items match your calendar exactly.

### 5. TAI1 live speech, fallback and truthful receipts (U.1, carries R.3, A4.2, A4.3, A.2)

1. **Restart LocAI. Start Qwen + Apple Intelligence with TAI1.**
   - TAI Voice shows TAI1 as *Speaking in this session*.
   - Diagnostics → Reliability & speed says "this session speaks in TAI1".
2. **Ask for a short robot story, then two more replies.** For each reply in Diagnostics, the chip says one of:
   - *Heard: Qwen voice*;
   - *Heard: Apple fallback (Daniel (Enhanced)) · reason at … ms*;
   - *Text only*;
   - **never "none" when you heard audio**.
   - If you hear Daniel and the chip says *with no fallback reported (unattributed switch)* or *unknown voice*, that is a defect. Copy the receipts.
3. **Fallback on (1,500 ms), your setting:** no reply switches from Qwen to Daniel after Qwen was heard, and no `busy` appears.
4. **R.3:** restart LocAI, start immediately, and ask something. **Pass:** the reply ends, TAI returns to resting, and a second turn is answered.
5. **A4.2 / A4.3:** speeds 0.75×, 1.0× and 1.5× on one Qwen reply each. Note the longest gap shown.
6. **A.2:** TAI1 is still selected after the restart.
7. **Natural reads:** ask one calendar question and one Projects question the usual way. **Pass:** the real data is read and the answer is right.
8. **Copy voice receipts** and paste them.
   - **A4.1 strict stays FAILED** unless these receipts show five consecutive first sentences in Qwen from a cold start.

### 6. Stop reply / End session and the microphone label (U.3)

1. **While TAI is answering**, the composer's control reads **Stop reply**. Press it.
   - **Pass:** the reply stops, but the session stays on.
   - If an approval card was open, it closes and nothing was approved.
2. **Between replies**, the same control reads **End session**. Press it. **Pass:** the session ends.
3. In a typed session (microphone off), the status says **Mic off · Waiting**, never "Mic off · Listening".

### 7. Photon-ring remote indicator and transcript origin (U.4, U.5)

1. **Send a message from the phone and watch the Mac's TAI.** **Pass:**
   - A small signal-bar glyph sits **on the photon ring just right of 12 o'clock**, not over the microphone dot and not floating beside TAI.
   - It pulses gently while TAI answers.
   - It holds steady while an approval waits on the phone.
   - It disappears when the exchange ends.
   - With **Reduce motion** on, it doesn't pulse.
2. **Check the transcript.** **Pass:**
   - The Mac transcript shows **You · from <your device>** for phone turns and **You** for Mac turns.
   - An exported conversation shows "You (from <device>)", with no device ids.

### 8. TAI Activity, Voice and Diagnostics UI (U.5, U.6, U.7)

1. **TAI Activity:**
   - **Pass:** *Conversations* (library, reader, export, retention) sits beside the actions.
   - **Pass:** *Waiting for your approval* (trigger actions) and the action ledger are separate.
   - The companion's left rail only links to it.
   - Count the entries now, compared with the 25 you saw. New actions appear at the top.
2. **TAI Voice:** **Pass:** bounded cards in a grid (about 1,200 px), with no ultrawide rows.
3. **TAI Diagnostics → Reliability & speed:**
   - **Pass:** cards span the width.
   - **Pass:** each reply shows what was asked for, what was heard and why. *Details* opens the raw timings.
   - No horizontal scrolling is needed for the important facts.
4. **Decision Lab:**
   - **Pass:** no "moved to Test Lab" notice.
   - The tab is **Apple probe**, with *TAI's senses: Native capabilities* opening Test Lab.

### 9. Dark, light and responsive parity

1. **Repeat 8 in light and dark, at about 1440, 800 and 390 px wide.**
2. **Dark-theme Ambient Listening:** on a local card, the Ambient Listening card sits beneath Apple Cloud / Escalate automatically, matching light mode (Stage 1 carry-over).
3. **Stage 2 C.1–C.3 (header pills, moved items) if not done yet.**

Then paste back everything you copied, plus anything you noticed.

## Owner-only verification obligations (cannot be done here)

- Mac/MLX/Metal: TAI1 live speech, first-audio timing, GPU contention, fallback behaviour, A4.1 strict.
- Swift: `npm run tai:native-build` (no Swift changed in Stage 3).
- iPhone, cellular and Serve: the D.5 replacement (section 1); the remote glyph's live behaviour.
- Shortcuts, Siri, Action button, Watch and widgets: section 2. All unverified; the Watch path is the most uncertain.
- macOS notification permission for LocAI's window, and real delivery: sections 3–4.
- Apple Intelligence writing the brief; Open-Meteo (if you turn weather on).
- Visual parity: light/dark, widths, Reduce Motion (sections 7–9).

## Final issue / blocker register (unmet or unverified acceptance)

| ID | Item | State |
|---|---|---|
| A4.1 strict | Five Qwen first sentences from a cold start | **FAILED** (kept). The owner-authorized Apple fallback is the operational criterion (D-25) |
| U.1-MAC | The robot-story cause (stale reply state across sessions) | Fixed in code. **Mac confirmation PENDING** (section 5) |
| F-WATCH | Ask TAI from the Watch | **UNKNOWN**. May be impossible away from the iPhone (no Tailscale on the Watch) |
| G-NOTIFY | Mac notifications | Depend on macOS permission for the LocAI window. **UNVERIFIED** |
| G-SEND | Send-class trigger | No send-class capability exists in this build. The rule (always pending) is tested through delete and Ask-create |
| BG-PRESENCE | Background presence merged into triggers | Partially done: the switch stays; triggers note that LocAI must be open. A full merge is a later owner decision |
| M | macOS preflight workflow dispatch | **BLOCKED**: not on `main` (your decision; not merged) |
| TEST-S2-01 | `v684-tai-stage` failed since Stage 2 Gate D | Fixed (product and R-21). Recorded |
| #56 | Inherited ESLint errors | Unchanged (no new errors) |
| 390 px sidebar | Pre-existing | Not in scope |

GitHub issues cross-referenced, with no new issues opened:

- #76 (remote access): Stage 2 and the D.5 fix.
- #79 (proactivity, triggers): Gate G v1.
- #65 (receipts and provenance): U.1, U.5 and trigger origin.
- #68 (diagnostics layout): U.6.
- #77 and #78 (App Intents, Hands) stay out of scope (v6.8.6.4 and v6.8.7).

## Historical Gate H instructions (superseded Nov 6, 2026)

1. Read this file's results as you paste them back, [PROGRESS.md](PROGRESS.md) (D-30–D-36, Stage 3 ledgers) and the claim matrix.
2. If a section failed, fix only what it shows (a bounded corrective, at most twice per the plan's §10). Re-run only that section's claim file(s) plus true change-impact files, and STOP again if the owner must re-check.
3. Gate H was completed under the later owner directive; see [final handoff](HANDOFF.md):
   1. Remove the temporary smoke panel and its seams. The list is in STAGE1_SMOKE_HANDOFF.md "Temporary code", together with the `v6863-smoke-panel.ts` test and its claim.
   2. Rewrite (not append) HANDOFF.md, RESUME.md and BUILD_STATE.md.
   3. Write the changelog and the owner decision register: remote transport, standing consents, the `configure` class, trigger rules, D-25–D-36.
   4. Run typecheck (`tsc -b`), build and focused tests only.
   5. Record the frozen SHA, tree hash and source fingerprint.
   6. Write the qualifier runbook (§12).
   7. STOP.
4. Still not authorized: merge to `main`, tag, release, version bump, the native workflow on `main`, Funnel, a broad approval-policy review, v6.8.6.4 / v6.8.7 work.
