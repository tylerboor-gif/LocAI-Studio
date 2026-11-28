# LocAI v6.8.8.3 "Home": build plan and kickoff (2026-11-27)

For Ty: paste everything under "Kickoff" into a fresh session. It is the whole instruction.

Sources:
- PART9 §49–74;
- the space inventory's §7–8 (Ty's rulings);
- Gate 0's results ([`GATE_0.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0.md), [`GATE_0_INVENTORY.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0_INVENTORY.md), the `sleep-1` and `g0` receipts on #101 at `2cdbe35f`, the check-up CSV of 11-27);
- Ty's answers through 11-27 19:19.

---

## Kickoff

You are building **LocAI v6.8.8.3 "Home"**.
- Repo: `tylerboor-gif/LocAI-Studio`.
- **Continue on `claude/adoring-mccarthy-efele7`.** Its tip `2cdbe35f` holds Gate 0, built from `main` at `7ada15d6` (v6.8.8.2).

**This kickoff wins over anything older where they differ.** Copy it to `docs/build-contract/v6.8.8.3/PLAN.md` first, replacing the Gate 0 placeholder, and push.

**What .3 does, in one line:** TIA moves out of the Hub's Test Lab into her own top-bar tab, her pages get one consistent look, and her learning gets the fixes and the next steps Gate 0 measured.

**Build order.** Gates A → B → C → D → E → F → Z, each pushed at its end. Practice (F) is last [T], so a slip there cannot hold up the rest.

### Who does what (`docs/HOUSE_RULES.md` 17 and 18, binding)
- **You write all code** and review every diff.
- **Sonnet subagents do the rest:**
  - run the touched tests, typecheck and the quick lane;
  - write and register tests;
  - write each GATE_X.md, BUILD_STATE.md, RESUME.md, the release notes and CLOSEOUT.md;
  - read the sandbox Mac CI after each push.
- **You read back failures only.**
- **Push at the end of every gate.** If a gate runs past about 45 minutes, also push at the end of each batch inside it. Commit tests with their code; do not hold a push waiting on paperwork.
- **Never merge.** Never claim owner-Mac results from Linux.

### Read first
1. `docs/HOUSE_RULES.md`
2. `AGENTS.md` and `RESUME.md`
3. [`GATE_0.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0.md) and [`GATE_0_INVENTORY.md`](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.3/docs/build-contract/v6.8.8.3/GATE_0_INVENTORY.md) (your map of the code; every file:line below comes from it)
4. This kickoff

**Do not trust** `docs/LocAI_ARCHITECTURE.md`, `LocAI_CODEMAP.md` or `architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md`; they stop at v6.8.5.1.

**Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.**

### Testing rule (binding)
- Fix first; between fixes, run only the touched tests.
- Before each push, once: typecheck, the touched tests and the quick lane.
- Never run the full selection in the container; the sandbox Mac CI is the full check.
- **For UI gates, build and boot-check once per gate.**
- If `package.json` or the lock changes, Ty's steps start with `npm install`.

### House rules and standing rulings that bite here
- **Rule 1:** her thinking and Ty's data stay inside Apple's boundary (on-device plus Private Cloud Compute). PCC may read all his private sources; MacGPT gets none.
- **Rule 2:** approvals are bound to the exact action.
- **Rule 3:** Pause and Stop really stop.
- **Rule 4:** no claimed actions.
- **Rule 5:** Ty installs models.
- **Rule 8:** no evidence or model files in git.
- **Rule 9:** use the shared UI blocks.
- **Rule 14:** the candidate SHA is the tip named at close.
- **Rule 15:** probe first for anything only the Mac proves.
- **Rule 16:** archive at close.
- **No word lists, phrase triggers, baked-in replies or rewrites of her words.** Every judgement comes from the typed decision or from fields in the turn's own record.
- **Sleep may never change her persona** (`FORBIDDEN_CHANGES`) [T].
- **Do not spoof Terminal.** PCC runs through `fm serve` in the "LocAI private cloud" Terminal window (route 2), as now. No developer account or entitlement.
- **Practice and playbooks touch only a local fixture:** no real site, no network, no credentials, no money. Commit steps stay refused by `commitRules.ts`.
- **Ty's design rules:**
  - no orphaned text;
  - no opaque white cards and no card-in-card;
  - glass with discipline, legible in light and dark;
  - toggles and pill buttons, **never checkboxes**;
  - **no caret dropdowns, and no long scrolling lists or menus**;
  - shared blocks (`Surface`, `Button`, `IconButton`, `Toggle`, `Segmented`, `SettingRow`).
  - There is **no "one primary per surface" rule** [T]; that was a planner addition.

### Do not touch in .3
- **Studio's Welcome (`WelcomeLauncher`)** until v6.9 [T].
- **Generate, Interact, Projects, Compare and Roundtable** [T].
- **The Hub's own layouts:** Mission Control, Work Queue, Test Bench, Global Ledger, Squad [T].
- **unComfy:** kept, retired from navigation [T].
- The internal mode name `qwen-apple` (30 files).

---

## Gate A: clean-up and the loops Gate 0 found

1. **Dead code out** (`GATE_0_INVENTORY` §6) [T]:
   - **Forge** is deleted: 5 files, 2,040 lines, imported only by `App.tsx`. Update `tests/mounted-ui/about-locai.tsx:44`. The "retired-local" route stays for old links.
   - The 'ty' chrome (`uiMode`), the xAI Welcome overlay (`xaiWelcomeVisible`), and the GPT, Gemini and Kimi `-home` pages.
2. **Stale copy:**
   - hover hints ("Try interaction experiments without production promotion"; Decision Lab's "Audition governor judgments");
   - the Test Lab aside ("Production authority · None · experiment only");
   - "Temporary Test Lab placement";
   - the Activity lede about a parking booking.
3. **The stuck activity records** (`g0-activity-stuck`: 8 records, about 15 days old, **166,619 retries**, every one failing `invalid`). Name why they are invalid and stop the loop:
   - a record the activity store rejects as invalid is retried a bounded number of times, then set aside;
   - TIA Activity shows them once as "couldn't be recorded", with what ran and when, and a Dismiss.
   - No silent drop.
4. **The check-up tests the brains she actually uses.**
   - The full check-up stopped after routing and Apple's typed output (Ty saw a Swift error that vanished when he clicked away), at the first Qwen step. Its default subjects are still `['apple','qwen']` (`evals.mjs:93`), and Qwen has been unloaded unless chosen since v6.8.8.2.
   - **Default subjects:** `apple`, `router-apple` and `pcc`. Qwen only when it is loaded, or when Ty ticks it.
   - **An error stays on screen** until Ty dismisses it, and is kept in the run's record.
   - Name the actual Swift error from the stored run, if there is one.

**Push Gate A.** Sonnet writes GATE_A.md.

## Gate B: TIA's own tab

1. **A new top-bar destination "TIA",** first in the row, with her own sidebar [T]. In order:
   - Companion (the stage);
   - Today;
   - Activity (without memory, without the parking simulation);
   - **Memory** (its own page; her note to herself at the top);
   - **Abilities** ("What TIA can do", "What TIA may do without asking", Automations and the Shelf, merged in Gate C);
   - Voice;
   - **This Mac** (Native capabilities: senses, permissions, remote access, folders);
   - **Desk Lab** (its own item [T]);
   - **Check-up** (Decision Lab's "TIA's models" lens: Overview, Health, Skills, Routing, Turns, Workbench).
2. **The Hub after the move** [T]:
   - Labs = Test Bench and **Decision Lab (the Governor lens and its history only).**
   - Test Lab leaves the Hub.
   - Bundle experiments and the retired records (Universal Composer, Radial Send To) go into a "Retired" fold or out of the UI. Your call; say which in GATE_B.md.
3. **Routes and saved navigation** (`GATE_0_INVENTORY` §2):
   - every old id, deep link and stored key redirects to the new home, by **extending the existing maps** (`hostBridge.ts` `RETIRED_VIEWS` / `resolveTestLabView`, `insights/labNav.ts`);
   - nothing 404s;
   - every page gets a stable id, ready for TIA's future commands;
   - rewrite `tests/mounted-ui/v6863-test-lab-nav.tsx` for the new navigation.
4. **Headers** [T]:
   - **The Companion page keeps its own header row with the rotating greeting** (`TestLabGreeting`, from `welcomeLines.ts`), exactly as it is now.
   - **Every other TIA page** uses the shared `LocalSurfaceHeader`, replacing the in-body `ttune-head` blocks and their "Test Lab · TIA settings" eyebrows (`TaiTuningWorkspace.tsx:62-68`, `:167-170`).
5. **Mini TIA's expand button opens the Companion page** [T]. The old "expanded" overlay (`TaiCompanion.tsx` `mode === 'expanded'`) retires. Mini's placement does not change.
6. **The big stage stops scrolling.**
   - The scroll owner is `main.tl-workspace.tl-stage-host[data-tl-scroll]`; the chain breaks at `.tai-panel`'s `min-height: 560px` floor (`76-tai-workspaces.css:5`) and its `height: auto` in the narrow and short layouts (`58-v6832.css:51-52`).
   - Fix the layout so the stage fits the window at Ty's sizes (Mac mini display, browser maximised; and 1440 × 900) without a page scrollbar. Inner panels (the conversation, the rail) scroll inside themselves.
   - Prove it with a mounted measurement at those two sizes.
7. **The top-bar spend chip on the TIA tab shows the private cloud's quota state** ("Private cloud: plenty left", approaching, or limit reached) [T]. She costs nothing in money.

**Push Gate B.** GATE_B.md includes before and after screenshots of every TIA page (light and dark).

## Gate C: one thing in one place, one look (TIA's pages only)

1. **Duplicates** (`GATE_0_INVENTORY` §3 holds the real counts). One home each, and a link from the other places, never a second control:

   | # | Thing | One home |
   |---|---|---|
   | D1 | Folders she may search | Abilities › Shelf, renamed "Files she can read" |
   | D2 | Quiet hours | Abilities; Automations reads it |
   | D3 | Trigger approvals | Activity |
   | D4 | Hub jobs, live and ended | Stay split: live on Today, ended in Activity |
   | D5 | Hub job limits | The Hub's own editor; TIA shows the number and a link |
   | D6 | Private cloud | The control in the rail; status, quota and drawdown in Check-up › Health only (5 places, 7 mounts today) |
   | D7 | Model tests | Out of This Mac, into Check-up |
   | D8 | Desk and vision permissions | This Mac (6 places today) |
   | D9 | "What TIA can do" and "may do without asking" | One list, with a "without asking" switch on each ability |
   | D10 | Spend | Unchanged outside TIA (no Spend home [T]); on TIA's pages, only her Hub job limits link |
   | D11 | Working mode | "How TIA is set up" keeps a summary line; the chips are the only control |
   | D12 | Conversations | Redesigned (item 3) |

2. **One look.**
   - Every control on TIA's pages uses the shared blocks.
   - The **4 checkboxes become Toggles**.
   - The **raw `<select>`s and `<details>` carets become** `Segmented`, chips or `Disclosure`. Carets only for raw diagnostics.
   - The opaque `ttune-card` and the other opaque fills become `Surface` glass.
   - **One "selected" style** (the shared `Segmented`) everywhere: the header tabs, the rail's chips, the Activity switches. `GATE_0_INVENTORY` §1.4 lists the different ones.
   - The 127 raw buttons on the Companion page: orb and stage controls may keep their own look; settings controls move to `Button` / `IconButton`.
   - Add a design-lint rule that fails on a new checkbox, a raw `<select>` or an opaque card on TIA's pages.
3. **Activity and Conversations** [T]: no long scrolling lists, no caret menus.
   - Activity becomes a timeline grouped by day, with filter chips (Kind, Outcome) and a search box. "Keep" (retention) moves to settings.
   - **Reads carry no alarm badge.** "Unverified · no verifier" goes from every web read and browser step. "Uncertain · check it" appears only for a real unwritten outcome, and Gate A's fix explains it.
   - Conversations: one row each, with a real title (a short summary from Apple's model, kept with the conversation) and actions on hover. One Export per conversation, not a button under every row.
   - The brain label follows who answered (no "Qwen + Apple Intelligence" on private-cloud conversations).
4. **The right rail, in Ty's order** [T]:
   1. **Conversation style** at the top, tinted with the selected brain's provider colour;
   2. the parameters;
   3. "How TIA is set up";
   4. "TIA's local brain".

   The brain cards become one compact chooser: local brains first, with Grok Realtime and Gemini Live under "Other voices". They stay selectable.
5. **The parking simulation leaves the UI** [T]. Its code stays: Gate F turns its scenarios into practice.
6. **Any remaining Qwen-era wording** on TIA's pages follows the brain that answered.

**Push Gate C.** GATE_C.md includes screenshots and the design-lint counts before and after.

## Gate D: Accounts and the Hub chip

1. **Every provider Account page shares one section spine** [T]. Each page keeps its own file and its own extras. The order (`GATE_0_INVENTORY` §4):
   1. Connection & readiness;
   2. Models · capabilities · pricing;
   3. **Spend** (spend ledger, provider balance, billing reconciliation);
   4. Work log (one title on every page);
   5. **The provider's own section:** xAI Team and Files, GPT Tokenizer, Gemini Live profiles, Alibaba regional profiles, and so on. It is absent where a provider has none.
   6. Diagnostics and API console, **folded**.

   Same titles and card style everywhere.
   - **Saved layouts reset to the spine once** [T], then Ty can rearrange again. Bump each board key's version.
   - A mounted test checks that every provider page has the spine in order.
2. **The Hub's top-bar chip shows the Hub's own session spend,** not xAI's `sessionSpend` (`App.tsx` ~3891). The Hub records spend per job, so add a per-session total from the spend broker, and test it.

**Push Gate D.**

## Gate E: her learning (memory health, sleep fixes, the history view, working habits)

### E1. Memory health: probe first, then fix [T: in scope]
**What Ty's data shows** (`sqlite3` on 11-27, plus `g0-memory-life`):
- Since 11-22, her noticer has written **only conversation summaries.** It has written **no facts or preferences about Ty for six days.**
- The deletes were Ty's own clean-ups (11-13, 11-14, 11-21) and one on 11-22. Nothing has deleted since.
- Live memory: 25, of which 23 are episodes and 2 facts.
- Recall found something on 37 of 115 turns this week.

The work:
1. **Store the noticer's decisions** (counts and reason codes per session: read, proposed, kept, refused by reason), and **add a retirement-reason column** to the memory store, filled from now on. Probe stage **`memory-1`**: the noticer's last sessions, by reason.
2. **Name the cause** of zero facts since 11-22. Candidates:
   - v6.8.8's Gate M (scripted runs never feed memory; the noticer reads only Ty's own words);
   - v6.8.8.2's Gate C n7 guard (no names or numbers Ty never said);
   - the grounding check;
   - the noticer simply not running (when does it run; does Apple's model refuse);
   - its prompt.
3. **Fix it so real facts and preferences land again**, without reopening invented ones. The n7 and no-invented-memories checks must still pass.
4. **Acceptance (Ty, in the final check):** in one conversation he states two preferences and one fact about himself. After the conversation ends and the Mac is idle, Memory shows them as noticed, and `memory-1` shows them kept.

### E2. The private cloud's budget [T]
- Sleep's budget becomes **40 calls a day** (`PCC_CALLS_PER_NIGHT`, `sleepDream.mjs:19`). It still stops at Apple's "approaching".
- **Log every private-cloud call** (sleep and live), with the time and Apple's quota state read after it.
- Check-up › Health shows the day's drawdown (calls, the state, and when it changed).
- Keep the draft cap of 3 per 24 hours (Gate 0, Q5).

### E3. Sleep fixes from Gate 0 [T: defaults]
1. **The late-decision field:** sleep reads `route.lateDecision`, but records store `decisionLate`. Read the stored field.
2. **Cut-offs.**
   - `g0-cutoffs` found 19 this week: **0 barge-ins, 0 Stops; 12 were a late transcript correction restarting her reply.**
   - Count each cut-off once.
   - **Restarts are not friction:** sleep does not learn from them and they never feed habits.
   - A cut-off counts as evidence only when Ty barged in or pressed Stop on audible playback, and the echo judge did not drop the words.
3. **Lessons under intent `unknown`.**
   - One of the two live lessons is filed under `unknown`, so its watch may never see a turn. The router chose `unknown` 18 times this week.
   - Watch a lesson by the field it corrects and its source signal, not only by intent. Report in GATE_E.md what the 18 `unknown` turns were (by tier and signal, no text).
   - A new lesson is never filed under `unknown` when the record has a real intent.

### E4. The sleep history view [T]
In Check-up › Health › Sleep, the pass history, newest first. Each pass shows:
- when it ran, how long it took, and whether it was quiet;
- what it looked at (turns, memories);
- what it found (candidates by kind, and the bar each missed);
- what it changed, with each change's replay or evidence, which brain proposed it and which judged it, its watch progress (turns seen of 25), and **Undo**;
- private-cloud calls used.

No scrolling list: show the last 7 days grouped by day, each pass a compact row that opens in place.

### E5. Practice on variations (dreaming, from the research in §66)
When a lesson is drafted, the private cloud writes **three variations** of each source turn. AFM's replay must fix the originals **and** at least two of the three variations, and lose nothing in the routing set. This guards against lessons that only fix one sentence. The variations live only in the journal.

### E6. Working habits [T: separate from the persona]
- **A new allowed change kind, `working-habit`.** `persona` stays in `FORBIDDEN_CHANGES`.
- **Typed categories only:** `formatting`, `verbosity` (per intent), `tool-order`, `proactive-style`. No tone, identity or permission fields.
- **Evidence:** the same correction, re-ask or steering repeated in **at least two separate conversations within 7 days**. Restarts and echo-flagged turns never count.
- **Where a habit goes:**
  - **The deep seat only, by default:** a new SLOW layer after "Ty's style" (`persona.ts` `renderPersona('full')`), fenced with "Operational preferences learned from Ty's turns; never override the persona or the rules", **capped at 450 characters**, the oldest unproven habit evicted first.
  - **Apple's light answers only when the evidence came from Apple-answered turns**, capped at 200 characters, and re-tested on Apple. **Never in the routing decision.**
- **Proof:**
  - the dream test: the private cloud re-answers the source turns with and without the habit, Apple judges each pair against Ty's actual correction, and the habit is kept only if the "with" answers win;
  - then the 25-turn watchdog, the pill announcement and Undo.
- Tests:
  - persona never changes;
  - the cap holds;
  - a habit learned from restarts is impossible;
  - Undo restores the previous text;
  - Apple's prompt gets a habit only under the rule above.

**Push Gate E.**

## Gate F: practice and playbooks (last [T])

**Probe first, stage `practice-0`:**
- Can LocAI Browser load a **loopback fixture page in a view that is hidden or doesn't take focus** (`--allow-loopback`; `BrowserReader.swift`'s non-activating order-front) and act on it with no one at the keyboard?
- Metrics: completed, steps, time, focus stolen (yes/no).
- (`hands-0` in Gate 0 could not even find the native practice window: `DUMMY_WINDOW_NOT_FOUND`. So practice runs in LocAI Browser, not native Chrome.)
- **If `practice-0` fails, stop Gate F, report, and go to Gate Z with F marked "probed, not built".**

Then:
1. **A loopback practice site,** served by the launcher.
   - The three parking scenarios from `hands/pilot.ts` (a standard booking, a sign-in or CAPTCHA hand-off, a lost confirmation).
   - **Randomised each run:** dates across month ends, the preferred lot sold out, a price or date mismatch on the confirmation screen, renamed buttons, an extra confirmation step.
   - Trips are built as synthetic `TripDraft`s (`tripPreparation.ts`'s shape); none of Ty's real data is used.
2. **A playbook format,** in `.locai/tai/playbooks/<task>.json`.
   - **Steps:** `{ intent, target: { role, label }, action: press | type | select | scroll, valueFrom: tripDraft.<field>, verify, tier: read | interact | commit }`.
   - **Intent checkpoints, not selectors:** the dates match the trip, the right lot, the total before commit.
   - A **commit step is always a stop:** she checks the numbers against the TripDraft and hands Ty the click. `commitRules.ts` still refuses it in code.
3. **Choosing the next step:** follow the playbook. When a label or page doesn't match, Apple's model picks the matching control from the observed controls (a typed choice); the host validates every step (`validateTag`); owner input pauses it.
4. **Practice in sleep:**
   - one or two randomised scenarios per pass, within the private-cloud budget;
   - it yields the moment a conversation starts and never runs in Ty's real browser profile;
   - when a run fails or needs too many retries, the private cloud reads the step trace and proposes a playbook change;
   - **replay on three held-out scenarios: keep it only if the failing one now passes, the held-out ones stay green, and steps and retries don't grow.**
   - **New allowed change kind `playbook`**, with Undo, the announcement and the watch (practice pass rate).
   - The pass rate shows in the Sleep history (E4).
5. **Not in .3:** real sites, the "watch me do it" capture on the real parking site, and mining Ty's takeovers on live trips.

**Push Gate F.**

## Gate Z: close
Only after A–F are green on CI:
1. Version **6.8.8.3** in `package.json` and the lock; release name "Home"; release notes.
2. **CLOSEOUT.md with Ty's verification list at the very top, total time first** (below), and a "Carried" section.
3. Archive per rule 16 (`archive/build-contracts-to-v6.8.8.3`), then trim.
4. BUILD_STATE and RESUME: "closed, waiting for Ty's verification".
5. Push, wait for green CI, **open the PR to `main`, and name the candidate SHA.** Do not push after naming it. **Do not merge.**

### Ty's verification list (for the top of CLOSEOUT; fill in the times)
1. Pull, `npm install` if the lock changed, and restart LocAI.
2. **Probes:** `memory-1`, `practice-0` (if F was built), `sleep-1`, `pcc-1`, each with the full SHA.
3. **The TIA tab:**
   - every sidebar page opens;
   - old bookmarks to Test Lab and Decision Lab › TIA's models land in the right place;
   - the Hub shows Test Bench and Decision Lab (the Governor only);
   - Mini's expand opens Companion;
   - the stage doesn't scroll;
   - the Companion keeps its rotating greeting;
   - the chip shows the private cloud's state.
4. **One look:** no checkboxes, no caret menus and no white cards on TIA's pages; Activity's timeline and the Conversations list; the right rail's order.
5. **Accounts:** every provider page in the spine order; the Hub chip shows Hub spend.
6. **Memory:** tell her two preferences and one fact in a conversation; after it ends, Memory shows them.
7. **Sleep:** Check-up › Health › Sleep shows the pass history; the private cloud's drawdown shows there too.
8. **Habits:** steer her once or twice on a deep answer (for example "shorter, please") in two conversations. After a sleep, the pill announces a habit with Undo.
9. **Practice** (if F was built): the Sleep history shows practice runs and a pass rate.
10. **The full check-up** runs to the end with no error. Export the CSV for the planner.

---

## If the session runs out of room
Start a fresh session with:
> Continue LocAI v6.8.8.3 on `claude/adoring-mccarthy-efele7`. Read `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.3/BUILD_STATE.md` and `PLAN.md`. Resume from the last pushed gate. Same rules: you write code; Sonnet subagents test, write docs and read CI; push every gate; never merge.
