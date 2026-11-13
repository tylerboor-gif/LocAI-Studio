# v6.8.7.3 Gate 3 — Say, and source pills

Decisions D4 and D5 of the Pick It Up plan. Built on Linux; nothing here claims anything about sound on Ty's Mac.

## What Ty can now do

**Build "Say 'stand up' at 3 pm" in one pass and hear it.**
- What TAI can do › Automations › New automation shows **When**, **If** and **Do** together. Ty can fill them in any order; there are no steps and no Continue button.
- Under **Do**, **Say** comes first and has one text field: "TAI says these words aloud, in his voice, at that time."
- **Save** stays off until the automation is complete. One plain line under the form says what's still missing, for example "To save, add at least one day and the words TAI should say." When everything is filled in it says "Ready to save."
- If Ty leaves the name blank, the automation is named after its words ("Say “Stand up”"). Like every automation, a new one starts **paused** until Ty turns it on.
- At the set time TAI says the words aloud in his current voice. This works with no conversation open, as long as LocAI and its window are running. While he's speaking, a small bar at the top of every page shows what he's saying, with a **Stop** button.
- **Stop works on it.** The bar's Stop, Ctrl+Alt+., Stop reply, Stop session, and Stop from the phone all cut it. If another Say was already queued when Ty pressed Stop, it doesn't start afterwards.
- **Quiet time:** with "Not during my quiet time" on, a Say due in that window isn't spoken. TAI tells Ty at the start of his next conversation instead: "It was your quiet time at 11:00 PM, so I didn't say this aloud. You asked me to say: “…”".
- **LocAI closed:** if LocAI (or its window) wasn't running at the time, the Say isn't spoken late. TAI tells Ty at the start of his next conversation: "At 3:00 PM I was due to say this aloud, but LocAI wasn't running then…". Other kinds of automation keep the old rule (recorded as Missed and skipped).
- If TAI's voice wasn't ready, or LocAI Voice couldn't start, the run is recorded as "Not said aloud" with the reason, and TAI tells Ty at his next conversation. He never claims he said it.
- **TAI Activity** has a new "Said by your automations" list. It shows each Say: said aloud, stopped by Ty, held for quiet time, or not said and why. The automation's own Recent runs show the same.
- The automations panel is now built from the shared blocks: switches instead of checkboxes, styled menus, glass cards, the shared buttons, and an in-page confirm for Delete. The design allowlist shrank by 10.

**See sources as pills and never hear an address.**
- A reply that used the web shows its sources as small **pills** under the text, one per site, with the site's name on the pill. They appear as soon as LocAI knows the pages, before and while the reply streams.
- Opening a pill shows the page title, its address, when TAI read it, the passage(s) the answer used, and **Open**. One pill is open at a time. The keyboard works: each pill is a button that says whether it's open, Escape closes it and puts focus back on the pill, and a screen reader hears "Sources for this reply: 2 sites".
- The same pills show in a saved conversation (Conversations › View) and are listed in an exported Markdown transcript.
- Web answers no longer end with a "Sources: … https://…" line. TAI's instructions for web answers now say: don't write out addresses or list sites; say "I found that on three sites" if it helps, and name a site only if asked.
- **TAI never speaks a web address.** Before anything goes to LocAI Voice, LocAI removes these from what is *said* (the screen keeps what the model wrote):
  - full addresses (http, https, ftp);
  - www. addresses;
  - bare domains with a known ending (example.com, bbc.co.uk/news);
  - markdown links (the link words are kept);
  - the [W1] source markers.
  - A short lead-in that only pointed at the address goes too: "Details are at example.com." is said as "Details are."
  - Not touched: "e.g.", "3.5", "Dr. Smith", node.js and Next.js (".js" isn't a web ending), README.md, email addresses, and names with a capital ending like ASP.NET.
- "What you heard" stays right. LocAI keeps a map from the spoken words back to the written ones, so the transcript's heard part is the written text up to where TAI stopped.

## How it's checked

| What | Test |
|---|---|
| Say validated by the same store; new ones start paused; no standing approval | `tests/live-session/v6873-say-automation.ts` |
| Fires with no conversation open; words cleaned; nothing repeated later | same |
| With a conversation open the Say never takes LocAI Voice's stream; a conversation starting mid-Say takes it over | same |
| Quiet time: not spoken, kept for the next conversation, which it leads | same |
| Missed while closed: told at the next conversation; other actions unchanged | same |
| Stop interrupts LocAI Voice (stop-control); a Say queued before Stop never starts; a stopped Say is never delivered later | same |
| Voice not ready / LocAI Voice unavailable: "Not said", kept for next conversation | same |
| Builder: When/If/Do at once, any order, one missing line, Save off, Say field, saved through the normal route, paused | `tests/mounted-ui/v6873-automation-builder.tsx` |
| "Said by your automations" in TAI Activity; the Saying bar and its Stop | same |
| Address stripping (many shapes, no false positives) and heard-range mapping | `tests/live-session/v6873-speech-no-addresses.ts` |
| The real speech adapter sends no address and records heard text as written (full and part-heard) | same |
| Pills appear while streaming, expand with details, keyboard and focus, saved conversation | `tests/mounted-ui/v6873-source-pills.tsx` |
| Web answers carry sources on the route, no "Sources:" text (updated existing tests) | `tests/live-session/v6871-web-lookup.ts`, `tests/live-session/v6871-context-budget.ts` |
| The probe's own logic | `scripts/probe/pickup-say.test.mjs` |

The protected trigger tests passed unchanged: `v6863-triggers`, `v6863-corrective-authority`, `-scheduling`, `-delivery`, `v6864-gate4-corrections` and `v6863-remote-tai`.

## What only Ty's Mac can confirm

- That he **hears** the Say, in his chosen voice, with no conversation open. Probe `pickup-say-automation` (stage `pickup-a`) saves a probe-only automation for the next minute that says a fixed sentence. It asks Ty to press Enter when he hears it, reads the run's record, then deletes the automation. The receipt carries only codes, booleans and timings (pickup delay, how long the speech took).
- That LocAI Voice really stops on Stop with no conversation open.
- What the pills look like in light and dark mode on his screen.

## Deviations and questions for Ty

1. **"As long as LocAI is running" means LocAI *and its window*.** Every automation already runs from the LocAI window, and TAI's chosen voice is still stored in the browser until D3 moves preferences to the Mac. So a Say can't be spoken by the launcher alone yet. The always-open app shell speaks it, with or without a conversation. If the window is closed, the Say counts as missed and is told at the next conversation. Once D3 lands, the launcher could speak a Say with no window at all. Want that as a follow-up?
2. **"Late reminders already exist" isn't quite what the code did.** Before this gate, any scheduled run missed while LocAI was closed was recorded as Missed and dropped, with no next-conversation delivery, and quiet-hours runs were held silently. I kept that rule for every other kind of automation and added the next-conversation delivery for **Say only**, as D4 describes. Should the "Remind me" action get the same?
3. **A Say that was heard isn't repeated** at the next conversation, a Mac notification or the phone. Those deliveries are only for a Say that couldn't be said aloud. Is that what you want?
4. **Where a Say shows in TAI Activity.** A Say runs no capability, so it isn't a row in the Activity Ledger (which only records actions). It has its own "Said by your automations" list at the top of TAI Activity instead.
5. **Stopping cuts everything TAI is saying.** Stop interrupts LocAI Voice, so pressing Stop during a Say also ends any reply TAI is speaking. Stop means stop.
6. **Removing an address can leave odd wording.** "Go to example.com to sign up" is said as "Go to sign up". On screen the text is unchanged. The model is now told not to write addresses in web answers, so this should be rare.
7. **Gemini Live and Grok speak with their own voices,** so LocAI can't clean what they say. Address stripping covers TAI's local voices: Apple, Pocket and the Qwen path.

## Notes for the build

- The probe-list entry for `pickup-say-automation` is with the lead builder (this gate didn't edit `scripts/probe/probe-list.json`).
- `node scripts/preflight.mjs` already failed at the base commit: the v6.8.7.1 and v6.8.7.2 test claims were never declared in `planIntent.ts`. This gate's four new test files add four more claims of the same kind (`v6873.d4_say_automation`, `v6873.d4_automation_builder`, `v6873.d5_no_spoken_addresses`, `v6873.d5_source_pills`). They should be declared together with the older ones by whoever owns that registry.
- Quick lane on Linux: typecheck, build and the design check pass. The lane escalates on E1, because `suites.ts` lists the new test files, and on E4, because the selection is over budget, so a milestone run is needed. Of the 75 protected tests the lane ran, these failed, and each fails the same way at the base commit, unrelated to this gate:
  - `v6863-r3-corrections` (it looks for an old prompt sentence no longer in `src`);
  - `tai-companion` `test_lab_integration` and `tai-tuning-workspace` (both still expect the "TAI Diagnostics" view that v6.8.7.2 moved);
  - `tai-senses` (Spotlight doesn't index the hidden test folder on Linux);
  - the Swift simulations, which report NOT RUN.
- The legacy qualification script `scripts/qualification/v6863-ui-interactions.cjs` drives the old stepped builder ("Continue"). It's old paperwork outside the quick lane, but it will fail if it's ever run.
