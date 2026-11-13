# LocAI v6.8.7.3 — Pick It Up

**TAI holds a conversation again · learns without being told · lifts objects off the desk**

**Builder:** Cloude (Claude Code, **Fable 5.2**) · **Owner:** Ty · **Planner:** Claude (claude.ai, 2026-11-13)
**Base:** `main` after Ty merges v6.8.7.2. Pin that SHA in `RESUME.md` at Gate 0 and branch from it.
**Precedence:** `docs/HOUSE_RULES.md`, then this plan, then older documents. `docs/TESTING.md` and `docs/DESIGN_RULES.md` apply.
**Revision 2 (2026-11-13):** PCC may be used without asking, after Qwen, with the quota shown (D1); two-camera Desk Lab (D7); the archive branch already exists and the cleanup includes obsolete tests and test speed (D10); late reminders already exist (D4); written for Fable 5.2.

## Why this build exists

Three things, in the order Ty will feel them:

1. **TAI stopped being conversational.** Since v6.8.7, Apple's on-device model answers almost every turn and nothing judges whether a question needs more thought. A plain music-theory question got a clarifying question, then a non-sequitur. This build restores real routing: Apple for quick things, Qwen when it needs thinking, and Apple's private cloud (PCC) when Qwen isn't enough or Ty says "think harder".
2. **TAI learns almost nothing.** He only keeps what Ty says with "remember that…". This build lets him pick things up from conversation without asking permission each time, forget what turns out not to matter, and recall past conversations.
3. **Desk Lab II.** Ty holds an object up, expands it, and a copy floats on the stage for him and TAI to examine while the real thing goes back on the desk. This is the proof of concept for a projected workspace.

Plus owed debts (Gate 0), spoken reminders, and sources shown as pills instead of read aloud.

The decisions below are made. Implement them; do not re-open them. If the code contradicts one, take the safer reading and write the question in `RESUME.md` under "Questions for Ty".

## How to work

Same as v6.8.7.2, which went well:
- Push at every gate. Don't stop for Mac-only work; stop only at an OWNER CHECKPOINT, and at Checkpoint A keep building.
- `sandbox-ci` tests every push on the `locai-sandbox` Mac (real Swift and SDK, no Apple Intelligence, no camera). Poll for its run (every 2 minutes, up to 60) and read it yourself. **Ty shuts the sandbox Mac down during Desk Lab sessions** (his Mac has 16 GB), so a run may wait in the queue; carry on and read it when it lands.
- Read Ty's receipts from issue #101 yourself. He relays nothing; "receipts are in" means go and read.
- Ty runs one probe stage per checkpoint (`pickup-a`, `pickup-b`), never `ci`.
- Probe first (house rule 15). A failing step's detail goes in the receipt. If a detail fails to reach the receipt twice, stop iterating that way and ask Ty for one pasted terminal output instead.
- Run the full quick lane before each push.
- **Protect Ty's usage:** checkpoint zips exclude the archive (D10).

## Notes for this builder (Fable 5.2)

- Fable draws on Ty's plan faster than other models and has its own weekly allowance. Spend it on the parts that need judgement: D1 (routing), D2 (memory) and D7 (the replicator). **Delegate mechanical work to subagents on Sonnet or Opus:** the repository cleanup and test sweep (D10), block conversions, running and summarising test lanes, gate reports and the closeout. Review what they return; you own the result.
- Read narrowly. Open the files a decision names, not whole folders. Don't re-read what you've already read this session.
- Keep `RESUME.md` true at every gate, so a fresh session on any model can continue without you. If the session is moved off Fable (allowance reached, or a safety check on security-flavoured work such as the browser's key handling), finish the current gate on the model you're given, say in the gate report which model built what, and carry on. Nothing in this plan requires Fable specifically.
- Don't use fast mode.

## Decisions already made

### D1. Conversation routing: Apple, then Qwen, and PCC only on request

**What's wrong (from Ty's transcript `tai-mwf8qtxp-ppa32g`, 2026-11-13):** `localBrain.ts` (v6.8.7 decision 4) makes Apple answer every ordinary turn on macOS 27 and skips the typed router. Every reply's route says "Apple Intelligence is the default local brain on this Mac; Qwen takes images, oversized requests and fallbacks." Apple had no way to hand a question up. The follow-up turn reached Apple with a 47-token "catch-up" and no real history. Each reply was labelled with Qwen's model although Apple answered.

**The order, always:**
1. **Apple** answers quick things: greetings, commands, quick facts, definitions, sums, short writing help (the existing fast set, as adapted and pinned).
2. **Qwen** answers anything that needs explaining or reasoning, and the specialist topics (`music-studio`, `technical`, `advice`, `planning`) by default. Owner pins still win.
3. **PCC** (Apple's Private Cloud Compute, through Ty's "TAI Cloud" shortcut) is the third step. **Ty has given standing permission: TAI may use it without asking**, because it's free, Apple-private, and his iCloud+ plan raises the quota. It is **never the first option**. TAI goes to PCC when:
   - Ty says "think harder" or uses an existing cloud intent (`cloudIntents.ts`): straight to PCC;
   - the routing decision says the question is `deep` or needs a frontier model: Qwen is skipped;
   - Qwen's answer is caught as a non-answer.

   Rules for the automatic path:
   - **One setting** records the permission: "Let TAI use Apple's private cloud when he needs to", a `Toggle`, on by default (Ty's decision, 2026-11-13). Off returns to ask-only. This is the owner's say-so that house rule 1 requires.
   - **Mail-contained and other restricted content never goes**, exactly as the existing containment rules already say. If a turn can't go, Qwen's answer stands and TAI says he kept it on the Mac.
   - **Say what happened.** The reply's route receipt names PCC and why. The stage shows "Thinking harder (Apple's private cloud)" while it runs. TAI doesn't announce it aloud every time.
   - At most one automatic escalation per question.

**The quota is wired in.** A developer reports that `PrivateCloudComputeLanguageModel.quotaUsage` and its reset date can be read without the entitlement that calling the model needs. **Probe first:** add a LocAI Senses read for it and have `pickup-a` report whether it works on Ty's Mac.
- If it reads: show "Apple's private cloud: about N% left, resets ⟨day⟩" in Decision Lab › Health and on the Routing tab; check it before an automatic escalation; when little is left (under 15%), stop escalating automatically and keep the rest for "think harder", saying so on the receipt; when it's spent, say so plainly instead of running the shortcut and failing.
- If it doesn't read: count LocAI's own escalations per day, show that count labelled as LocAI's count, and treat a quota error from the shortcut as "spent until tomorrow".

**How the decision is made without slowing quick turns:**
- Bring the typed routing decision back on macOS 27 (`router/router.ts`, Apple's typed decision: intent, `fast_lane_ok`, `reasoning_depth`, `needs_fresh_information`). Run it **alongside** Apple's answer. Apple's first words are held until the decision arrives or 600 ms pass, whichever is first. If the decision says Qwen or PCC, cancel Apple's answer unspoken and use the existing first-reply bridge while the other starts.
- **Measure before settling.** If two Apple calls at once cost a light turn more than 150 ms on Ty's Mac (the probe reports it), switch to: decide first only for turns a deterministic pre-screen flags (a question word such as why / how / explain / what about, more than 12 words, a specialist keyword, or a follow-up to a turn Qwen answered), and send clearly light turns straight to Apple. Record which arrangement shipped.
- **Apple's exit.** Apple's instructions let him reply with one exact sentinel when a question is beyond a sentence or two; LocAI catches it, never shows or speaks it, and routes to Qwen. Also catch a non-answer before it is spoken: a clarifying question in reply to a complete question, or "not sure what you mean" / "I can't help with that" wording. A caught non-answer from Apple goes to Qwen; one from Qwen goes to PCC.
- **Clarifying questions** are for requests that truly lack something (no object, no time, no name). Never two in a row.

**History.** A follow-up carries the conversation on every route. Each turn's context manifest shows the earlier turns it supplied (or states that the model's own retained session covers them). If the Apple session is rebuilt mid-conversation, the catch-up carries the last question and answer in full, not a 47-token gist. This also closes carried exception 4 ("Apple model retained-history accounting: unknown"): measure it and say which it is.

**Honest labels.** A reply's model field and receipt name the model that actually answered. The Routing tab states the rule in force in plain words.

**Proof.** Replay Ty's three turns ("Voice test", "What about a minor chord progression makes us the listener feel sad", "Like a minor key in a song.") through the production path with fixture brains: the second routes to Qwen; the third carries the second; a scripted Qwen non-answer escalates to a fixture PCC once; with the setting off it doesn't. Add the skill **"Carries a conversation"** to the check-up (D5 of v6.8.7.2): six multi-turn cases, this one first, scored on whether each follow-up answer addresses the thread.

### D2. Memory: he picks things up, and lets them go

Ty's direction: no approving every memory. Explicit requests are permanent. The craft is doing it implicitly and well.

**Same store, evolved** (`scripts/tai-store/memory.mjs`, one migration; no new database):
- A **tier** on every memory: `core` (Ty said "remember…": never fades, first in line for the budget), `known`, `noticed`.
- New fields: `reinforced_count`, `last_used_at`, `expires_at`, `superseded_by`, `category`.
- A new kind, `episode` (a past conversation's summary).

**Noticing.** After a session ends and the Mac is idle, Apple's on-device model reads the session and proposes what's worth keeping, as typed output: text, kind, category, the turn it came from.
- **From Ty's own words only.** Never TAI's words, never web pages, Mail, tool output or rehearsals (the existing containment rules).
- **Worth keeping:** stable facts about Ty, preferences, ongoing projects, decisions made, commitments and dates. Not small talk, not one-off questions.
- At most five per session. Each lands as `noticed`, with `expires_at` 30 days out.
- **Explicit-only categories:** health, money, other people's private details, and anything that came from Mail. A deterministic screen plus the model's own category must both clear a memory; **when in doubt, don't keep it.** Ty can still say "remember…" for any of these.

**Earning a place.** A `noticed` memory becomes `known` after two reinforcements, any mix of: Ty says it again (a new candidate closely matches it); TAI uses it in a reply and Ty's next turn isn't a correction. Each reinforcement resets the 30 days. Unreinforced, it expires and is deleted, text included.

**Letting go and fixing.**
- "That's wrong", "forget that", "no, it's …" right after TAI uses a memory corrects or deletes it on the spot.
- A new memory that contradicts an old one on the same subject supersedes it; the old one stays only in the "TAI learned" log.
- A near-duplicate reinforces instead of adding a row.

**Using it.** Ranking for the memory slice (still 8% of the window): `core` first, then similarity weighted by tier and recency. The first time TAI uses a `noticed` memory he confirms it in passing, once ("you're on the 16 GB Mac, right?"); after that he just uses it.

**Past conversations.** Each finished session's rolling summary (v6.8.7.1 already writes it) is saved as an `episode` with its date and a link to the transcript. "What did we decide about the projector last week?" is answered from episodes, with the date.

**Seeing it.** No approval prompts anywhere. The "TAI learned" log shows each memory's tier, why it was kept, and when it fades; it filters by tier; one button forgets everything merely noticed. Corrections and deletions work as today (a delete is a delete).

**Measured.** Two check-up skills: **"Remembers correctly"** and **"Doesn't invent memories"** (a scripted session with planted facts and distractors; score what was kept, what was wrongly kept, and what was recalled).

Not in this build: recognising who a named person is (Ty's wife, by name). People stay explicit-only for now.

### D3. Less browser storage, more Mac-side store

LocAI is heading towards being an app. This build moves two things from the browser to the launcher's store under `.locai/tai/`:
- **Transcripts** (today in browser IndexedDB, `transcriptStore.ts`), including retained look images, with the same retention settings.
- **TAI's preferences** kept under `locai:tai:*` in `localStorage` (local-brain preference, interruption policy, voice and behaviour preferences and their kin).

One-time import on first run: copy, verify counts, then read from the Mac side. The browser copy is left untouched for one build as a fallback and is no longer written. Clearing site data must not lose a conversation or a setting. Inventory what else lives in browser storage and list it in the gate report for a later build; don't move it now.

### D4. Automations: a "Say" action, and a builder that isn't gated

- **New action** in `TriggerAction` (`triggers/client.ts`): `{ kind: 'say', text }`. In the builder it sits under **Do** as "Say", with one text field.
- At the set time TAI **speaks it aloud** in his current voice, whether or not a session is open, as long as LocAI is running. It respects quiet hours, shows in TAI Activity, and Stop silences it. If LocAI wasn't running at the time, the existing behaviour applies unchanged: it's delivered at the start of the next conversation.
- **The builder (`TaiTriggersPanel.tsx`) shows every section at once** (When, If, Do) and lets Ty click any option in any order. No step gating. Save stays disabled until the automation is complete, with one plain line saying what's missing. Convert the panel to the shared blocks.

### D5. Sources as pills, never spoken URLs

- On the main stage's streaming transcript (and in the saved conversation), a reply that used the web shows its sources as **pill buttons** under the text: the site's name on the pill; expanded, the page title, address, when it was read, and the passage used, with "Open".
- **TAI never speaks a web address.** Strip addresses from speech deterministically. He may say "I found that on three sites" and names a site only if asked.
- Pills appear as the sources become known, while the reply streams. Add a `Pill` block to `src/components/ui/` if none fits; keyboard and screen-reader complete.

### D6. Desk Lab: make it smooth first

The stutter has a known cause. Every analysed frame is compressed to a JPEG in LocAI Senses (`HandPoseModule.swift`), base64'd into JSON, decoded into a new image on the page and drawn; the page then changes about a dozen pieces of React state per frame and records a `gesture-sample` event per frame.

1. **Separate the picture from the analysis.** The page shows the chosen camera with the browser's own live video. Senses sends only the hand joints. The skeleton is drawn on a canvas over the video, smoothed between analysis frames.
   - Probe first: confirm on Ty's Mac that the page and Senses can both use the desk webcam at once. If they can't, Senses keeps sending a preview feed (binary, not base64 JSON, at preview quality) and the Desk Lab still gets fixes 2–5.
2. **Draw outside React.** Refs and `requestAnimationFrame`; the number readouts refresh twice a second.
3. **No event per frame.** Record accepted gestures and one summary per second.
4. **Adaptive analysis rate:** 5 a second with no hand in view, 15 with one.
5. **Remove the gesture subtext and its flipping help.** Gestures pass; the guide is no longer needed. Keep one static line of help in a `Disclosure`.

Report before and after from the Desk Lab's own readouts (frames per second, delay, processor use). The five existing gestures and their tests keep passing.

### D7. The replicator: hold, lift, look, drop

TAI can already see and analyse; don't rebuild that. This adds a copy Ty can handle.

**Lift.** Ty holds an object in view and makes the existing **expand** gesture.
- LocAI Senses takes one full-resolution still at that moment (the analysis stream stays low-resolution).
- Vision separates foreground objects in the still (`VNGenerateForegroundInstanceMaskRequest`); LocAI picks the one touching a hand and trims the hand away using the hand joints. The result is a cut-out with transparency, held in memory only.
- If nothing is in hand, TAI says so ("I don't see anything in your hand") and expand does what it does today.
- First-version honesty: edges around fingers will be rough. Say so in the release notes.

**The moment (shown on the video preview).** A scan line sweeps the object where it is in the picture; the cut-out peels off with a soft glow and grows onto the stage; TAI's orb turns towards it. A quiet sound cue, off when LocAI is muted. Reduced motion gets a simple fade.

**The replica.** It floats on a layer over the stage, independent of the real object, which can go anywhere on the desk.

| Gesture | What it does |
|---|---|
| Expand (existing) | Lift, or enlarge the selected replica for Ty and TAI |
| Collapse (existing) | Shrink it back |
| Pinch and drag | Move it |
| Two-hand twist | Rotate it |
| Pinch and hold | Loupe: a magnified view from the full-resolution still |
| Flick to the edge | Dock it on the shelf (up to three, for side-by-side) |
| Open-palm push | Dismiss it |
| Flip (wrist turn) | Show the other side, if Ty lifted one (below) |

- **Flip:** after a lift, Ty can turn the object over and lift again; LocAI pairs the two as front and back.
- New gestures go into `deskGestures.ts` with the same deterministic style and tests as the existing five. No gesture triggers on a hand at rest.

**TAI looks when it's expanded.** Expanding is the consent moment: that one still goes down the existing look path (`senses/look.ts`), with a line on screen, "TAI is looking at this object." His analysis appears beside the replica. **Callouts:** text Vision reads on the object, and parts TAI names, are pinned to the replica as labels; pinching a label has TAI say more about it. While it's expanded Ty can ask by voice: "what is this?", "read the label".

**Two cameras, each doing one job.**
- **The desk webcam** (on top of the monitor, aimed down) is the Desk Lab's eye: always on during a session, it shows the preview and tracks hands. Gestures are always read from it.
- **The iPhone is the close-up camera**, optional, chosen with one `Select` ("Close-ups: Desk webcam · iPhone"). When it's chosen, the lift's still comes from the iPhone, which is sharper. Its picture appears **only when it's needed**: a small inset during a lift and while a replica is expanded, never as a second full-time feed.
- **No added lag on gestures:** the iPhone is never analysed continuously. It is held in warm standby during the session (connected, not streamed to the page, not analysed), because starting it cold at lift time would cost a second or more. At a lift, Senses takes one still from it and runs the hand and object separation on that still alone.
- The iPhone sees the object from a different angle than the webcam, so the cut-out and hand-trimming come entirely from the iPhone's own still, not from the webcam's hand joints.
- If the iPhone isn't in view of the object, isn't connected, or its still finds nothing in hand, fall back to the desk webcam's still and say so in one line.
- Probe first: time from gesture to still for each camera, the cost of warm standby (processor and heat), and whether standby disturbs the webcam's frame rate. If standby costs too much on Ty's Mac, start the iPhone on demand and show "Getting the close-up…" for that moment.

**Privacy copy.** The Desk Lab's promise changes and must say so plainly: frames stay on the Mac and aren't saved; a still reaches TAI only when Ty expands an object; nothing is kept unless he says to keep it (D8).

**When memory is tight** (pressure not normal), the Desk Lab shows one line: "The Mac is short on memory. Shutting the sandbox Mac down helps."

### D8. Keeping an object

Replicas vanish when the session ends unless Ty keeps them.

- **To keep:** "keep this object", "save this object", "keep ⟨name⟩" once TAI has named it, or just "save" / "keep" while a replica is expanded. A "Keep" button sits on the expanded replica too.
- **No clash with memory:** "remember…" always means a memory (D2). "Keep" and "save" always mean the object. The memory learner ignores keep/save phrases; the object path ignores "remember".
- **Where:** `.locai/tai/objects/` on the Mac (the cut-out, its other side if any, the name, TAI's notes, the date). Never in git, never sent anywhere.
- **Bringing one back:** "show me my capo" finds it by name or notes and puts it on the stage.
- **Clearing:** a "Kept objects" drawer in the Desk Lab lists them with a delete on each and "Clear all" (with a confirm built from the blocks). "Forget this object" by voice deletes the one on the stage. A delete removes the files.

### D9. Barge-in stays tested, under both settings

Barge-in is still finicky, and `interruptionPolicy.ts` has two settings, `conversational` and `immediate`.
- One deterministic test matrix covers both: Ty speaks over a reply (TAI stops under both); a short backchannel ("mm-hm") under `conversational` does not stop him, under `immediate` it does; a redirect mid-reply is followed; the "what you heard" ranges are right.
- `pickup-a` measures it on Ty's Mac under each setting: time from his voice to TAI's silence.
- See Gate 0 for `apple-bridge`: it may be retired only if this matrix covers what it guarded.

### D10. Get the evidence out of the working tree, and fix why it piled up

The repository is 8,010 files and 149 MB; 6,149 files and 123 MB of that is `docs/`, mostly old qualification evidence and old build contracts. The code is about 1,860 files and 26 MB. An archive branch should already exist on GitHub; somewhere along the way per-build document handling went wrong and evidence kept landing on `main`. **You do this, on your branch, so Ty never touches git.** A subagent can do the legwork.

1. **Find the existing archive branch** and compare it with what's on the base SHA. If it already holds everything you're about to remove, use it. If it's missing anything, add the missing files to it (or push `archive/evidence-pre-v6873` at the base SHA) before removing a thing. Every file must stay reachable on GitHub.
2. **Say how the bloat happened**, in three or four plain sentences in the gate report: which builds committed evidence, and which rule or script should have stopped it.
3. Find what code and tests actually read under `docs/` (grep for the paths).
4. Remove from the tree: `docs/qualification/`, `docs/archive/`, the root-level `docs/V6_*` files, and build-contract folders older than v6.8.6. Keep `docs/HOUSE_RULES.md`, `DESIGN_RULES.md`, `TESTING.md`, `PROBE_KIT.md`, `TEST_DISPOSITION.md`, the `LocAI_*` reference docs, and build contracts from v6.8.6 on.
5. **Tests that break because of the cleanup. The clean repository wins.**
   - A test or fixture that only checks old documents, old evidence, release paperwork or a frozen snapshot of them is obsolete (house rules 7 and 13). Delete it and list it.
   - A test of real behaviour that merely reads a file from the removed folders: move the few bytes it needs into `tests/fixtures/` and keep the test.
   - **Protected invariants are never deleted here** (security, money, privacy, approval binding, Pause and Stop, action truth). Rewrite them to stand without the removed files.
   - This plan is Ty's note for the deletions in the first bullet. List every deleted test with one line on what it checked.
6. **While you're in there, make testing faster.** Look at the quick lane and the full grid for: paperwork tests that survived, duplicate coverage of the same promise, fixtures rebuilt per file that could be shared, and files that could run in parallel but don't. Make the safe wins; list the rest as proposals for Ty. Never loosen what a behaviour test asserts. Report quick-lane and grid time before and after.
7. **Stop it happening again.** Add a hygiene check to the quick lane (a size and type check on the tree, not a paperwork test): it fails if anything under `docs/` is not a text document, if a build folder exceeds a small size limit, or if evidence-style files (images, archives, receipts, logs) are added to git. Evidence belongs in Actions artifacts or on the Mac (house rule 8).
8. Make the checkpoint zip script leave out anything archive-like that remains.
9. Report the before and after counts and sizes, and the archive branch's name.

Git history keeps everything; nothing is lost. This is preparation for the code map in v6.8.7.4, not the code map itself.

## Gates

### Gate 0 — Debts and housekeeping
- Pin the base SHA. Copy v6.8.7.2's owner-accepted exceptions unchanged.
- **`apple-bridge` (`v683.b.apple_end_to_end`), failing only on Ty's Mac.** Likely cause, visible in the code: that check builds its services on `selfRoot: process.cwd()`, the real checkout, while its sibling checks use a temp folder. On Ty's Mac that is his live `.locai` (real stores, real settings, LocAI Voice already running). Move it to a temp root like its siblings, and confirm it never writes to the real stores. If it still fails on Ty's Mac, ask him for one pasted run of that file; don't try the receipt a fourth time. It may be retired **only if** it turns out to guard just the legacy speech helper **and** D9's matrix covers barge-in, redirect and heard-ranges.
- **The check-up is slow on Apple's model:** three samples took 214 s on Apple and 20 s on Qwen (`insights-evals`, `684d6e9b`). That is almost certainly why the check-up probe failed while the Decision Lab works. Report the time split (package build, session start, generation, judging) and fix the largest cause; then give the probe a deadline that fits the measured time. Also explain why one of three Apple samples got no judge score.
- **Health shows misleading memory numbers.** The sample says 171 MB free on a 16 GB Mac under normal pressure, and Qwen at 61 MB. Show *available* memory (free plus what macOS can reclaim), not "free"; measure Qwen's model process, not its wrapper.
- **The web-answer path still reports estimated token counts** (`contextCountingExact: false`) although exact counting works. Wire it or explain why it can't be exact there.
- D10 (repository, obsolete tests, test speed, the hygiene check).
- **Checked by:** quick lane; sandbox-ci; the items above inside `pickup-a`.

### Gate 1 — Conversation
- D1 and D9.
- **Ty can:** ask the minor-key question and get a real answer, follow up and be understood, see TAI reach for Apple's private cloud by himself when Qwen falls short, and see how much quota is left. **Checked by:** the transcript replay; router tests; the barge-in matrix; the new skill.

### Gate 2 — Memory and the Mac-side store
- D2 and D3.
- **Ty can:** mention something twice across sessions and find TAI knows it; ask about last week's conversation; clear his browser data and lose nothing. **Checked by:** store tests (tiers, reinforcement, expiry, supersede, category screen); import tests; the two memory skills.

### Gate 3 — Say, and source pills
- D4 and D5.
- **Ty can:** build "Say 'stand up' at 3 pm" in one pass and hear it; see sources as pills and never hear an address. **Checked by:** trigger tests; mounted tests; speech-stripping tests.

### OWNER CHECKPOINT A (don't wait)
Tell Ty: pull, restart LocAI, run `npm run probe -- --stage pickup-a --sha $(git rev-parse HEAD)`, try the hands-on list, then type "receipts are in". Keep building Gates 4–6.

### Gate 4 — Desk Lab performance
- D6.
- **Ty can:** see smooth video with the skeleton keeping up. **Checked by:** tracker tests; before-and-after readouts in `pickup-b`.

### Gate 5 — The replicator
- D7.
- **Ty can:** hold something up, expand it, move it, look closer, hear TAI on it, and push it away. **Checked by:** gesture tests; a Swift test of the cut-out on fixture stills (runs on the sandbox Mac); mounted tests of the stage.

### Gate 6 — Keeping objects
- D8.
- **Ty can:** keep an object, bring it back next session, delete it. **Checked by:** store tests; phrase tests (keep/save versus remember).

### Gate 7 — Close
- Version 6.8.7.3, release notes, `BUILD_STATE.md` and `RESUME.md` true, reports in `docs/build-contract/v6.8.7.3/`, a hands-on list for Ty (10 plain steps).

### OWNER CHECKPOINT B
Ty shuts the sandbox Mac down, runs `pickup-b`, does the hands-on steps, then types "receipts are in". If clean, or every failure is sorted as inherited, environment or paperwork, name the candidate. Ty starts the sandbox Mac, dispatches `milestone-full-grid` on `locai-sandbox`, and decides the merge.

## Probes (numbers, codes and scrubbed detail only)

- **`pickup-a`:** native builds; `apple-bridge` in its temp root; check-up time split and a three-sample run inside the deadline; the hardware sample with available memory and Qwen's real footprint; exact counting on the web-answer path; routing: the cost of the parallel decision on a light turn, a flagged turn reaching Qwen, a non-answer caught before speech, history tokens on a follow-up; **PCC:** whether the quota reads without the entitlement (and what it says, as a percentage and a reset day), and one real escalation through the "TAI Cloud" shortcut with its time; barge-in time under `conversational` and `immediate` (Ty speaks when asked); a "Say" automation firing with no session open (Ty hears it and presses Enter); memory: a scripted session noticed, an explicit-only category refused, a reinforcement promoting, an expiry deleting; the import from the browser stores with matching counts.
- **`pickup-b`:** everything in `pickup-a`, plus: whether the page and Senses share the desk webcam; the iPhone as close-up camera (standby cost, time from gesture to still, the webcam's frame rate with standby on); Desk Lab frames per second, delay and processor use before and after; a lift on Ty's desk (still taken, object found in hand, cut-out size, time from gesture to replica); each new gesture recognised once (Ty performs them when asked); the look path fired only on expand; an object kept, recalled and deleted with its files gone.
- Every failing step reports its own code and detail. No step reports PASS for something it didn't run.

## Out of scope

The code map and work packs (v6.8.7.4). TAI as an analyst. The shortcut designer. Recognising named people implicitly. One recall across the Shelf and web pages. A projector, depth sensing, or taps on the desk surface. Real 3D capture. Calling PCC's model directly (it needs a managed entitlement Ty won't get); only its quota is read. Using PCC as the first option. Compare. Moving non-TAI browser storage. Changing any cloud model default.

## Contradiction check

- **v6.8.7 decision 4** ("no model call decides who answers" on macOS 27) is replaced by D1. Apple remains the default for quick turns.
- **House rule 1:** automatic PCC use rests on Ty's standing permission, recorded as a setting he can turn off; restricted content never goes. Noticing runs on-device from Ty's own words; objects and transcripts stay on the Mac; probe receipts carry counts and codes only.
- **House rule 3:** a "Say" automation stops on Stop; quiet hours hold.
- **House rule 4:** TAI doesn't claim a memory he merely noticed as certain the first time; labels name the model that answered.
- **House rule 5:** nothing downloads, replaces or unloads Ty's models or voices.
- **House rule 6:** the look path fires only on Ty's expand; lifting and keeping are separate from any write capability.
- **House rule 8 and D10:** evidence leaves the tree; an archive branch keeps it reachable.
- **House rule 9:** converted panels (`TaiTriggersPanel`, Desk Lab additions) use the shared blocks.
- **The v6.8.5 memory rule** ("only explicit statements") widens to implicit noticing with tiers, an explicit-only list and a 30-day fade. Explicit memories gain a permanent `core` tier.
- **The Desk Lab's earlier promise** ("nothing is saved or sent to a model") changes as D7 states, in the product's own words.
- **Earlier plans said** PCC is reached only on Ty's request. Ty changed that on 2026-11-13 (D1).
- **Not verified by the planner, measured instead:** whether PCC's quota can be read without the entitlement (one developer's report); whether a page and Senses can share a camera; what iPhone standby costs; how well the cut-out separates a hand from an object; the cost of the parallel routing decision; where the check-up's time goes.
