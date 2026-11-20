# LocAI v6.8.8 build plan: Amendment 1, LOCKED by Ty, 2026-11-20

**Ty locked this amendment on 2026-11-20.** It amends `LocAI_v6_8_8_BUILD_PLAN_LOCKED_2026-11-19.md`; where the two disagree, this wins. Ty still decides when each kickoff goes to a builder. Guidance, not contract: every builder kickoff still gets its own gate spec, with causes named from the code first.

Branch `claude/zealous-lamport-joay5y`, tip `bbcd6612b470ea3d3f635e0df292de3cce434788` (unchanged since 2026-11-19 21:58 ET). Version strings stay 6.8.7.5 until Ty names the build.

Each section says how sure it is: **Verified** means read in the code or a receipt today; **Proposed** is the planner's design, accepted by Ty at lock as the direction and detailed in each gate spec; **Open** is not yet investigated.

---

## 1. Why the plan is being amended

1. **Checkpoint D1 failed twice, for a design reason.** Guided capture was built on top of select, lift and enlarge. The cut-out of a held object works; the steps in front of it are where it breaks.
2. **Two blocks would have changed the same code.** D2's desk-routing item and Block U's routing-wait item both change which turns wait for a routing decision (`src/utils/tai/brains/hybridBrain.ts`, lines 319 to 358). Verified.
3. **Dynamic Profiles is one line in the locked plan** ("An Auto mode / Dynamic Profiles trial"). Ty wants it built out. It needs a block of its own, written against Apple's documentation.
4. **Block T (TIA) is under-specified.** The rename reaches what she hears as well as what the screens show.
5. **U1's Apple Cloud control failed Ty's look**, and Ty added three interface rules for TAI's settings rail.

---

## 2. Decisions Ty made on 2026-11-20 (recorded)

- **Capture happens in the hand, before the copy exists.** The copy is made from the captured views.
- **A reliable way to discard or deselect is required.** Swipe works about 15% of the time for him and is the only lever today.
- **Point to select works well for him.** Handling a lifted copy (moving, sizing, turning) is the clunky part.
- **Apple Cloud becomes a card like the Ambient listening card**, with a three-way switch styled like the "LocAI Source: Off / Auto / Armed" control.
- **Conversation style sits open in TAI's settings rail**, with no caret fold. Ty dislikes caret folds and checkboxes.
- **Conversation styles and Dynamic Profiles must not conflict.**
- **Activity history:** ended Hub jobs leave TAI › Today › What TAI is working on at once (built in U1, look passed). They stay in TAI › Activity › Actions › Activity history. Nothing is deleted anywhere.
- **A job of TAI's own that Ty cancels leaves Today at once.**
- **Sandbox browser:** Ty installs Google Chrome on the sandbox VM. The layout test already looks in `/Applications/Google Chrome.app` (`tests/support/desk-capture-layout/run.mjs`), so no code change is needed. Verified.
- **U1 looks 1, 2, 3 and 5 passed.** Look 4 (Apple Cloud) failed.
- **2a is yes.** With the Hub switch off, ordinary turns do not wait for the Hub decision, and the exact "The Hub is switched off" line is no longer guaranteed.
- **Dynamic Profiles may cost time, never continuity.** Losing Apple's cache on a switch is acceptable (the on-device model is free; it costs time only). A profile switch must never drop her memory or the conversation. Measured by probe first.
- **Family style is off until Ty turns it on.** It is an emergency lever, never chosen automatically.
- **Standing rule: look to Apple's ecosystem first.** Ty owns the Mac, iPhone, Watch, AirPods and Apple TV. For any new sense or ability, the planner checks what Apple already provides free and on-device on those devices before proposing anything else. The iPhone (already integrated as a camera and for Desk View) is a candidate helper for the Desk Lab. A TIA companion app is a later goal. Apple's Object Capture is to be explained to Ty after this build, not built in it.

---

## 3. Block D, amended

### 3.1 What Checkpoint D1 showed on `bbcd6612` (receipt on issue #101, stage `desk-3`)

| Measure | Result |
|---|---|
| Captures | 2, both started by the button, none by picking up |
| How they ended | Both idle after 30 s on "Raise it" |
| Views counted by the capture | 0 tried, 0 kept |
| Views LocAI Senses tried in his hand | 42 (`desk-side` rows) |
| Turntable | Not run |

**Cause (Verified in code; confidence medium, because one receipt covers two Desk Lab sessions).** A view only counts for a capture when the object number on the view equals the object number of the enlarged copy (`replicaStage.ts` `addView` and `viewMissed`: `c.number !== objectNumber` returns without counting). The view's number comes from desk memory's "removed" event (`deskWatch.ts`, `pickups`), and the copy's number comes from pointing. In Ty's run the two did not match, so 42 views were recorded and none reached the capture. The same mismatch explains why picking the object up did not start a capture (`objectPickedUp` compares the same two numbers). So the Desk Lab can hold two identities for one physical thing.

**Corrections to the planner's earlier reading:** the sandbox VM was off (the memory banner came from Chrome's own tabs), and the dongle was outlined correctly in the second session.

### 3.2 D1R: capture from the hand (Fable). Proposed

Replaces "guided capture after a lift". The planner writes the gate spec after reading `DeskMemory.swift`, `DeskVision.swift`, `HandPoseModule.swift` and `ObjectLiftModule.swift` in full. Design intent:

1. **One identity.** A capture creates the object. Nothing has to be selected, lifted or enlarged first, so there are no two numbers to disagree.
2. **Start.** Ty holds a thing up to the camera and starts a capture with one control on the preview, or by asking her. From then until it ends nothing needs a click, a key or a scroll (the D1 correction's rule stands).
3. **Views.** The existing cut-out and its four gates (sharp, big enough, mostly not hand, different enough) are kept; sizing stays in palm lengths, which needs no at-rest picture. Today the Senses tracker is only created by a "removed" event with an at-rest area (`HandPoseModule.swift` line 356); the spec must say what replaces that.
4. **The copy.** Made from the kept views when the capture ends: the first kept view is the front. It then behaves as a copy does today (shelf, keep, turntable on the preview).
5. **Discard, always available.** A discard control on the preview for the copy on stage and for a capture in progress, plus Escape. The swipe stays as a gesture and is measured, not relied on.
6. **Still true.** Pictures, crops, masks and views never leave the Mac or enter git, a log or a receipt.
7. **Probe.** `desk-3` rewritten for the new flow. The spec states where each prompt and control sits relative to what Ty is looking at and holding, and the probe asks for nothing the Desk Lab cannot reliably do. Ty closes spare Chrome tabs first; gesture sensitivity stays on Normal so receipts compare.

**Checkpoint D1R** (about 10 minutes, no spend): three objects captured from the hand and turned.

### 3.3 Is the copy 3D?

No. It is a turntable of real photographs, with no depth. Facts for later:

- **The desk corners are clicked by hand** (`src/utils/tai/senses/deskGeometry.ts`); there is no AR toolkit in the Desk Lab, and Apple's ARKit does not run on a Mac. Verified in code for the first half.
- **Real-world measurements need a scale.** Desk coordinates run 0 to 1, so width and height in centimetres need one known length (for example the mat's width, entered once). Proposed as a small later item, not part of D1R.
- **A true 3D model stays out of scope** (Ty's ruling in the locked plan). Apple's Object Capture can build one on a Mac from a set of photos; the captured views could feed a trial in a later build. Open: not investigated.

### 3.4 D2: desk debt (Opus), re-ranked. Proposed

Each item gets its cause named by the planner before the kickoff. Order:

1. **Handling a lifted copy:** moving it, sizing it and turning it by hand are clunky (Ty, 2026-11-20). Includes the motor fine-tuning item from the locked plan.
2. **The swipe gesture** is recognised about 15% of the time.
3. **Selecting by pointing.** The locked plan says 1 time in 3; Ty says it works well. The planner re-reads the receipts before this stays on the list.
4. **"Where do I start?" and name suggestions:** unproven on his Mac.
5. **An object across the edge is never outlined.**
6. **Mini TAI's fallback spot ignores the controls, and his jump to a "safe spot" reads as flicker.**
7. **Hand-over with no conversation needs Qwen loaded.**
8. **The memory banner says "Shutting the sandbox Mac down helps"** when the sandbox is off (`src/components/DeskLab.tsx` line 61). An untrue line (house rule 4): say only what is known.

**Moved out of D2:** desk routing ("What is this?" and "Where do I start?" get no desk decision with the Desk Lab live) goes to U2 (section 5). D2 ends with the `desk-2` stage re-run without its two routing parts (`desk2-what-is-this`, `desk2-where-to-start`), which run at U2's checkpoint.

---

## 4. Gate C: TAI's settings rail (Opus, small). Proposed

Interface only. No change to stored settings.

1. **Apple Cloud card.** A card in the style of the Ambient listening card below it, holding a three-way switch in the style of "LocAI Source: Off / Auto / Armed". Labels short enough for one line in the rail: Off, When I ask, Automatic. One help line per choice. Cause of the failed look (Verified): the shared `Segmented` control wraps (`.ui-segmented`, `flex-wrap`) in a rail about 270 px wide.
2. **Conversation style open in the rail.** Today it is a caret fold (`src/components/tai/TaiConversation.tsx` line 415).
3. **Wake phrases and time is open, and matches the Ambient listening card** (Ty, 2026-11-20). Today it is a caret fold under that card (`TaiAlwaysOnPanel.tsx` line 39) holding a plain text box, the "Also answer to Hey Ty" switch and a plain minutes box. It becomes part of the same card family: the same card surface, the same round toggle, and fields in the card's style.
3a. **Listening & minutes moves out of the rail to TAI › What TAI can do** (Ty, 2026-11-20), listed there as a capability with its settings (Take minutes, Minutes project, Keep raw transcripts for). The spec names which sub-area it joins (Discover capabilities, Automations or Shelf) after the planner reads `TaiCapabilitiesWorkspace.tsx`; the default is Discover capabilities. Same stored settings.
3b. **The six other sections in that rail stay as they are** (Ty, 2026-11-20: he is fine with their presentation): Tools; Session usage & diagnostics; Local response metrics; Retrieval evidence; Rate source; Pricing source. (Voice engines is not in the rail: the fold exists in the code but the rail is never given that panel; it lives as a card in TAI Tuning › Voice. Verified after Ty's correction.)
4. **Raw checkboxes that are settings become the shared round toggle:** "Also answer to Hey Ty" (`TaiAlwaysOnPanel.tsx`), "Echo cancellation" (`TaiMicPill.tsx`), the "use the default" box on a model setting (`TaiModelSettings.tsx`), "Polish minutes" and "Also send new minutes to Apple Notes" (`TaiMinutes.tsx`), "Resume the last conversation state" (`tai/TaiConversation.tsx`).
4a. **Three checkboxes are approvals, not settings, and are left alone here** (house rule 2 binds an approval to the exact action shown): the paid-session consent and the Google Live consent (`tai/TaiConversation.tsx`), and the non-commercial statement for the weather lookup (`TaiRetrievalApprovals.tsx`). Ty decides their look separately.
5. **A cancelled job of TAI's own leaves Today at once.**
6. **Not in this gate, named so nothing hides:** the folds in TAI Tuning (`TaiTuningWorkspace.tsx`, 2), the graphics and appearance folds in `tai/TaiCompanion.tsx` (7), `TaiReliabilityCard.tsx` (2), `TaiMinutes.tsx` sections (2), `TaiSessionUsage.tsx`, `TaiTranscriptHistory.tsx`, `TaiShortcutsPanel.tsx`, `tai/TaiBehaviorEditor.tsx`. They wait for the spaces consolidation unless Ty says otherwise.

**Owner check** (about 3 minutes, free): the five things above, each with its full path.

---

## 5. U2: how she takes and answers a turn (Fable). Proposed

The kickoff written on 2026-11-19 survived in the previous chat; the planner re-checks each named cause against the tip before Ty pastes it. Its six items stand (split question; the routing wait with default 2a; first reply after a quiet spell; claimed abilities and "Confirmed."; short spoken Hub updates; the remaining untrue "waiting on you" line). Added:

7. **Desk routing, moved from D2.** Cause as registered (`src/utils/bench/suites.ts`, `KNOWN_FAILING`): since `c058a6f1` the desk decision is asked only for turns the pre-screen flags, and "What is this?" and "Where do I start?" are not flagged. It is designed together with item 2, because both decide which turns wait for a decision. No phrase list.

**2a is decided: yes** (Ty, 2026-11-20). With the Hub switch off, ordinary turns stop waiting about 2 seconds for the Hub decision, and the exact line "The Hub is switched off in What TAI can do." is no longer guaranteed.

---

## 6. Block P: Apple Dynamic Profiles (new block). Proposed

### 6.1 What Apple's framework offers (from Apple's documentation, sources in section 10)

- **Three layers.** Dynamic instructions are re-evaluated before every model request and supply the instructions and tools needed at that moment. A profile ties those to session settings such as the model and the reasoning level. A dynamic profile moves between several profiles and keeps exactly one active, enforced when the code is compiled.
- **What a profile can set:** the model (including Private Cloud Compute), temperature, reasoning level, tool-calling mode, and its own instructions and tools.
- **Switching is the app's decision.** The active profile follows the app's own state. A tool call can change that state, so the model can hand the turn to another profile ("baton-pass"); or a tool can consult a short-lived second session and return its answer ("phone-a-friend").
- **Hooks.** A profile can run code when it becomes active or inactive, after the prompt is added, after a response, when the model calls a tool (throwing there refuses the call), and when a tool returns.
- **History.** Each profile can send its own trimmed view of the conversation without changing the stored transcript, so a small on-device model gets a short history and a server model gets the full one. Private details can be removed before a less private model sees them.
- **Speed.** Adding to the end of the instructions keeps the model's cache; changing instructions, tools or history usually throws the cache away and slows the first words. Apple's advice is to measure.

### 6.2 What LocAI does today. Verified

- **One profile, one line.** `scripts/tai-native/Senses/AppleWorkingProfiles.swift` declares a dynamic profile with a single profile holding one instruction string. No per-profile tools, model, hooks or history.
- **Tool turns bypass it.** `appleMakeSession` (`AppleModelModule.swift` line 44) uses the profile session only when the turn has no tools.
- **"Auto" is a keyword list.** `workingProfileFor` (`src/utils/tai/workingMode.ts`) picks planning from words such as "trip" and "parking". That breaks Ty's rule against trigger-phrase lists and niche examples.
- **The two copies of the mode text have drifted.** Apple's copy (Swift) still carries two sentences the v6.8.7.4 audit removed from LocAI's own copy (the "general web research is unavailable" sentence and the "permissions are unchanged" sentence).
- **Earlier decisions still in force (planner handoff 2026-11-17):** Qwen stays out of Dynamic Profiles. Carry the mode line where it does not throw away Apple's cache.

### 6.3 Three things that never merge

| Thing | Who sets it | Changes by itself? |
|---|---|---|
| **Persona:** who she is (`persona.ts`) | Fixed | Never |
| **Conversation style:** how she talks (Casual, Professional, Family, Custom) | Ty | Never. Family stays on until Ty changes it |
| **Profile:** what she is doing right now (which instructions, tools and model) | LocAI, from the turn | Yes |

The style is applied inside every profile, unchanged. A profile never alters the style, and a style never grants a tool.

### 6.4 Steps

- **P0. Probe first (Opus, short; house rule 15).** A probe stage on Ty's Mac that compiles and runs each piece on his SDK and reports numbers only: dynamic instructions with tools; `.model`, `.temperature`, `.reasoningLevel`; the tool-call hook; the per-profile history view; and first-word time with and without a profile switch. It also answers one unknown: whether LocAI Senses may use Apple's Private Cloud Compute model directly. On 2026-11-16 the `fm` route to it worked only from Terminal, so this may be refused. The planner reads the receipt before P1 is briefed.
- **P1. Build on what P0 proves (Fable).** Design intent:
  1. Profiles for what she is doing, replacing the single line. The set is decided in the spec; the six working states are the starting point, not the answer.
  2. The active profile is set from the turn's existing typed routing decision and LocAI's own state (Desk Lab live, a job running, minutes being taken). The keyword list in `workingProfileFor` is removed.
  3. Each profile carries only the tools that state needs. Every tool still runs through the one governed dispatcher (`capabilities/dispatch.ts`); the tool-call hook is a second guard, never a second way to act.
  4. Tool turns use profiles too.
  5. One source for the mode text, so Swift and TypeScript cannot drift.
  6. A "Deeper" profile on Apple's private cloud only if P0 shows it works from LocAI; otherwise the shortcut stays the route.
  7. The working-mode control in TAI's settings shows which profile is active and lets Ty pin one.
- **Checkpoint P** (about 10 minutes, no spend): a short scripted conversation that moves through three states; the receipt shows the profile per turn and first-word times.

---

## 7. Block T: TIA, in detail. Proposed

The locked plan's scope stands (one persona record; places keep TAI; what she says, hears, sees or does reads TIA; "Hey TIA" probed first; voices door 1). Added from the code:

1. **What she hears, by name.** These match the spoken name in Ty's words and must read from the persona record: the wake matcher and its spellings table (`scripts/tai-native/Voice/Ambient.swift`, `wakePhrases`, `taiSpellings` = tai, tie, thai, tye, tay); `shortcutIntents.ts` (`LEAD`); `navIntent.ts`; `standing/macTurn.ts`; `senses/look.ts`; and the acceptance wording in `acceptance.ts`. The planner sweeps for the rest before the kickoff. Verified for those named.
2. **The wake test needs a change first.** The matcher only accepts the exact configured words plus the TAI spellings. A ten-try "Hey TIA" test gives a hit rate but cannot say how the recogniser spelled the misses, because receipts carry codes, not words. Proposed: the wake probe counts misses by the first letters of the heard word on screen only (never in the receipt), so Ty and the planner can choose TIA's spellings.
3. **Size.** 2,030 lines in 352 files under `src` mention TAI (counted on the tip). Spaces slated for consolidation are skipped, each named in the spec.
4. **Order.** After Block P, because P rewrites the instructions Apple receives and T renames the identity inside them.
5. **Planner work before the kickoff:** the licence of each of the twelve added voices; the sweep in item 1; the identity sentence in `persona.ts` line 22.
6. **Ty's groundwork, when he chooses:** the voice shortlist from the 21 presets on his Mac.

---

## 8. Carried, unchanged

- Block A (TIA as analyst, and packets) and the Sonnet close stand as locked.
- Block H stays held. Everything in the night handoff's section 3 still goes to the later Hub build.
- U1's open question on Activity history is closed by section 2.

---

## 9. Suggested order of remaining work

| # | Work | Builder | Waits on |
|---|---|---|---|
| 1 | Gate C: TAI's settings rail | Opus (high) | Nothing |
| 2 | D1R: capture from the hand, and discard | Fable | The planner's Senses read and gate spec |
| 3 | D2: desk debt, re-ranked | Opus (high) | Checkpoint D1R; causes named by the planner |
| 4 | U2: turns, routing and desk routing | Fable | D1R settled; Ty's answer on 2a |
| 5 | P0: Dynamic Profiles probe | Opus (high) | Nothing; can run beside 2 or 3 |
| 6 | P1: Dynamic Profiles | Fable | P0's receipt; U2 pushed (both touch how a turn reaches Apple) |
| 7 | T: TIA | Fable for the persona record and hearing; Opus for the sweep | P1; the wake test; voice licences |
| 8 | A: analyst and packets | Fable | T |
| 9 | Close | Sonnet | All checkpoints read |

**File overlap for parallel sessions.** Gate C touches TAI's settings components only. D1R and D2 touch Desk Lab, Senses and probe files. U2 touches `hybridBrain.ts`, the router, `taiHub.ts` and prompts. P0 adds a probe and a Swift check. So 1 can run beside 2, and 5 beside 2 or 3. U2, P1 and T must run one after another: all three change what Apple's model is told.

**Ty's own steps, in order:** install Chrome on the VM; the D1R checkpoint; the Gate C look; the P0 probe; the "Hey TIA" wake test; the voice shortlist.

---

## 10. Sources

- Apple, "Composing dynamic sessions with instructions and profiles": https://developer.apple.com/documentation/foundationmodels/composing-dynamic-sessions-with-instructions-and-profiles
- Apple, `LanguageModelSession` reference: https://developer.apple.com/documentation/foundationmodels/languagemodelsession
- Apple, WWDC26 session 242 (dynamic context and agentic workflows): https://developer.apple.com/videos/play/wwdc2026/242/
- Probe receipt, stage `desk-3` on `bbcd6612`: issue #101, tylerboor-gif/LocAI-Studio
- Code read on the tip `bbcd6612`: the files named in each section
