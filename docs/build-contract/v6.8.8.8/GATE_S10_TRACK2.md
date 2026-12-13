# v6.8.8.8 session 10, Track 2: Gates P and S

This is Track 2's own report, for Track 1 to merge into GATE_S10.md. It was built and checked on Linux, so nothing here counts as owner-Mac acceptance. The container made no private-cloud, Cloud Pro or paid call. Line numbers are as of the Gate P commit (`9c7c4a68`).

**Rule 18, said plainly:** this agent had no Agent tool, so it could not start Sonnet agents. It wrote no test file and ran no test as proof. Each test it needs is specified below under "Tests for Track 1's Sonnet agents", for Track 1 to dispatch. It ran `npx tsc -b`, `node scripts/preflight.mjs` (PREFLIGHT_METADATA_PASS) and `node scripts/check-design-rules.mjs` (PASS).

To see what its change breaks, it ran seven existing test files: `v6888-s9a-gate-d.ts`, `v6888-s9-gate-p.ts`, `v6888-s9-gate-y.ts`, `v6888-s8-gate-v.ts`, `v6888-s9-gate-p-ui.tsx`, `v6887-s2-depth-chart-ui.tsx` and `v6887-s3-paid-card.tsx`. The failures are listed under rule 19.

To see P2 work, it also ran a throwaway copy of the `v6888-s9a-gate-d.ts` rig in its scratchpad. The copy is not in the repo, and its results are not proof. It covered six cases:
- an asked turn, then the turn after it;
- the hand-off;
- the shortcut not on this Mac;
- "Ask Cloud Pro." with no question;
- an asked turn under the standing choice;
- the command read never being asked.

## Rows

| Item | State | Where |
|---|---|---|
| P1 the composer | DONE | `src/components/TaiDeepChoice.tsx`: `AskCloudProPill` is gone. `DeepChoicePills` (`:20`) renders nothing without an offer. Both composers share its one mount (`TaiAppHost.tsx:730` `composerControls`; not edited), so the pill is gone from both. Cloud Pro stays in the Deep brain selector (`TaiModelSettings.tsx:117` `DeepBrainSetting`, `deepSeat.ts:81` `DEEP_BRAIN_OPTIONS`, unchanged). Retired (rule 19): `deepChoice.ts` `cloudProArmed`, which only the pill read. `armCloudPro` stays: P2 uses it for "Ask Cloud Pro." with nothing after it. |
| P2 "Ask Cloud Pro …" said or typed | DONE (code; proof at the seam is test spec 1) | **The rule:** `src/utils/tai/brains/deepChoice.ts:82` `ASKABLE_BRAINS` is LocAI's brain table for one-turn asks (Cloud Pro in this build, its name from `deepBrainNames.ts` `DEEP_BRAIN_LABEL`). `:92` `askedBrainOf`: the sentence's first word is "ask" or "use" (the same two words as `ASKED_QWEN` and `router.ts:379`), and a run of the next words (at most 4) matches a table name by `nameFold` (`scripts/tai-native/music-library.mjs`). So "Cloud Pro", "cloud pro", "CloudPro", "cloud-pro" and "the Cloud Pro" all match. Not a match: "Cloud Pros", "Please ask Cloud Pro …", "Ask Cloud". **Where it is taken:** `brains/hybridBrain.ts:432`, after the errand pill and before the command read, the routing decision and every model. It becomes that turn's `deepPick: 'cloud-pro'`, so the on-device reader gets no new tool and is never asked. `:327` the early yes or no (`earlyGateWhen`) is not begun for such a sentence. **The turn:** `:445` sends Cloud Pro his words after its name. `deepSeat.ts:417` `askCloudProPicked` now asks through `:404` `cloudProFirst`, the same path as 9A's standing choice: the bridge line goes in as a turn fact, and the words are held until they are known not to be `LOCAI_TOOLS_NEEDED`. A plain answer costs 1 Cloud Pro call and 0 private-cloud calls; the route is `deepBrain: 'cloud-pro'`, `deepWhy: 'chosen-cloud-pro'`, `cloudProTurn {by: 'picked', pccAsked: false, tool: false}`. **The hand-off token:** it is dropped, the route gets `cloudProTurn {by: 'picked', pccAsked, tool: true, handOff: true}`, and `:502` `chart(…, proHandedOff = true)` takes the same turn with its tools. With the private cloud in the seat, that is 1 Cloud Pro call and 1 private-cloud call; the stage reads `PCC_HANDOFF_THINKING` and `deepWhy` is `'needs-tool'`. Cloud Pro is not asked again that turn, even if the private cloud then fails (`:355` `whenPccCannot(…, proHandedOff)`). **The next turn:** it goes back to the standing Deep brain, because the pick lasts one turn. Nothing else is stored, and `lastDeep` is not set by an asked turn, so no "answering again" line is said. **Without the shortcut:** `cloudProCannotLine('not-set-up')` carries `CLOUD_PRO_RECIPE`, and then the chart answers (unchanged from s9). **"Ask Cloud Pro." with nothing after it:** `hybridBrain.ts:433` marks his next message (`armCloudPro`). She says `askWhatLine` ("What would you like to ask Cloud Pro?") with no model and no call. **The address words, decided: taken off.** "Ask Cloud Pro," is an instruction to LocAI, not part of the question. If Cloud Pro were handed it, it could read it as a request to reach another service and send the hand-off token, and the private cloud would get the same words on a hand-off. His message is kept whole in the conversation, and later turns see it as he said it. The words after the name are kept as they are ("to explain the tides" stays "to explain the tides"). |
| P3 standing choice unchanged | DONE (by reading) | Deep brain → Cloud Pro (`saveDeepBrain('cloud-pro')`; `loadDeepBrain` reads the seat as `pcc`) goes through `deepSeat.ts:570`, as in 9A. That branch only moved its Cloud Pro call into `cloudProFirst`, with the same bridge line, the same held words, the same `isHandOff` and the same flush. The new `proHandedOff` argument defaults to `false` everywhere on that path, including its `whenPccCannot` calls, so the standing choice's behaviour is unchanged. The rig's existing D2 proofs still pass (`v6888-s9a-gate-d.ts` was run: exit 0). Ty's check at PAUSE 1 step 5 is below. |
| S1 what the paid brain may see: off by default | DONE: audited; every default is already off, so nothing changed | See "S1 audit" below. No code was changed: no default is `true`, so there is nothing to flip, and a change would only be a patch (rule 21). Test spec 3 holds it. |

## S1 audit: "What the paid brain may see" (`brains/paidSight.ts`, card `components/TaiPaidSight.tsx` `TaiPaidSightCard`, in Abilities › Brains and the Hub, `TaiCapabilitiesView.tsx:192`)

**How his choice is stored and read.**
- `paidSight.ts:23` `loadPaidSight` reads one preference, `locai:tai:paid-sight:v1` (prefsStore: on his Mac it is the launcher's store). It keeps only the entries whose value is exactly `true` and whose name is a source in `PAID_SEEABLE`.
- A missing entry is off. An entry holding anything else is off. An unreadable store is off for every source.
- Turning a source off deletes its entry (`setPaidMaySee`, `:39-41`). So the stored row only ever holds `true` values: each one is a switch he turned on and saved.
- No default is stored anywhere. Nothing seeds the key: it is not in the launcher, not in a migration, not in a probe. The only writers are the card's two controls (`setPaidMaySee`, `setAllPaidSight`) and Zero-egress (`setZeroEgress`, which clears the row).

| Switch (card row) | Source | Default on a new install |
|---|---|---|
| Every source (the card's one control) | all twelve | off (on only when all twelve are on) |
| Your calendar | `calendar` | off |
| Your Mail | `mail` | off |
| Your reminders | `reminders` | off |
| Your contacts | `contacts` | off |
| Your notes | `notes` | off |
| Your files (Spotlight results) | `spotlight` | off |
| Your Shelf documents | `shelf` | off |
| What Hands is doing | `hands` | off |
| Your desk and screen descriptions | `desk` | off |
| Pictures and looks | `look` | off |
| Your errands | `errand` | off |
| Her memory of you | `memory` | off |

Each source's own card shows only a tag ("Paid brain: off"/"on", `PaidSightTag`) that reads the same row.

**Ty's 9A switches** (`hands`, `memory`, `reminders`, `spotlight`, `shelf` on in his export's `settings.atStart.paidMaySee`):
- All five are his own saved toggles, not defaults. The export (`turn/sessionSettings.ts:31`) lists what `loadPaidSight` returns, and that holds only entries stored as `true`. A default never appears there.
- Each of the five was written by `setPaidMaySee(source, true)` (its row's toggle) or by `setAllPaidSight(true)` ("Every source"), followed by turning the other seven off.
- They stay as he saved them: nothing in this build rewrites the row. The other seven are off because they have no entry.

**Result:** no default is `true`, so nothing was changed for a new install. Every switch he saved is preserved, because the stored row is read as it is.

## PAUSE 1, step 5 (P3): the check Ty does (for Track 1's RESUME)

Step 5: the standing Cloud Pro check. It costs 1 private-cloud call and 2 Cloud Pro calls, takes about 3 minutes and costs $0.
- Go to Companion, on Apple + Private Cloud, then the side rail's "Brains" section. Under "Deep brain" (Private cloud · Cloud Pro · Qwen), choose "Cloud Pro". Its line shows under the selector. If "TAI Cloud Pro" isn't in Shortcuts, it says how to add it and changes nothing.
- Ask one plain question, for example "Why do onions make you cry?". Cloud Pro answers alone: the chip on TIA's tab shows "Cloud Pro" one higher, and the private cloud stays where it was.
- Ask "What's the weather today?". The stage reads "Apple's private cloud is handling this", then the private cloud answers. No "LOCAI_TOOLS_NEEDED" is spoken or shown, and both counts go up by one.
- Put "Deep brain" back on "Private cloud".

For step 3's Cloud Pro line (P1, P2): "Ask Cloud Pro, why is the sky orange at sunset?" gets Cloud Pro's answer, 1 Cloud Pro call and 0 private-cloud calls. The chip's Cloud Pro count goes up by one, and there is no "Ask Cloud Pro" pill beside the message box (big or Mini). The turn after it goes to the private cloud again.

## Files changed

- `src/components/TaiDeepChoice.tsx` (P1)
- `src/utils/tai/brains/deepChoice.ts` (P1 `cloudProArmed` retired; P2 `ASKABLE_BRAINS`, `askedBrainOf`, `askWhatLine`)
- `src/utils/tai/brains/hybridBrain.ts` (P2: the pick taken from his words; the early yes or no not begun for it)
- `src/utils/tai/brains/deepSeat.ts` (P2: `cloudProFirst`, the asked turn's hand-off, `chart(…, proHandedOff)`, `whenPccCannot(…, proHandedOff)`)
- `docs/build-contract/v6.8.8.8/GATE_S10_TRACK2.md` (this report)

No file outside Track 2's walls was touched. Comments that still name the pill:
- `responder.ts:125` (`deepPick` "he pressed Ask Cloud Pro") and `sessionProtocol.ts:389-390`. These are comments only, outside Track 2's walls, and were left alone.
- `docs/LocAI_CODEMAP.md:84` (`AskCloudProPill`) and `:94`. Gate Z's CODEMAP pass should add `deepChoice.ts` `askedBrainOf` / `ASKABLE_BRAINS`.

## Commits

- `9c7c4a68` Gate P (P1 to P3).
- Gate S: no code commit; nothing needed changing (S1 row).
- This report's commit follows.

## Tests for Track 1's Sonnet agents

Each is a new file. Use made-up data only, with no date (a fixed made-up clock). Register each in `src/utils/bench/suites.ts` with the comment given. Run with `node scripts/run-suites.mjs --suite <suite> <name> --no-cache`.

1. **`tests/live-session/v6888-s10-gate-p.ts`**
   - suites.ts comment: `// v6.8.8.8 s10 Track 2 Gate P at the engines' seams: "Ask Cloud Pro, …" said or typed is one Cloud Pro call and no private-cloud call (the address taken off, the bridge line in its body), the hand-off token sends that turn on to the private cloud with its tools, the next turn is the standing Deep brain's, the missing shortcut says how to add it, "Ask Cloud Pro." alone marks the next message; askedBrainOf by the one name rule`.
   - Disposition: Keep, Change-impact.
   - **Rig:** copy `tests/live-session/v6888-s9a-gate-d.ts` lines 16–137 exactly (`app()`, `converse()`, `fresh()`, Cloud Pro's `generate` capture `proBodies`, the shortcut `run` with the real `runRefusal` and `runs`, the private cloud's `/generate` capture `bodies` and `workAtPcc`, the account rows). Add one change: `app({ commandFirst })` with a `commandFirst` that records each call (to prove the command read is never asked).
   - (a) `fresh('pcc')`. Turns: `'Ask Cloud Pro, why is the sky orange at sunset?'`, then `Q_PLAIN`.
     - Turn 1: `proCalls === 1`, `runs === 1`, `pccCalls === 0`, `bodies === 0`, `reply === PRO_ANSWER`, `turn.generatedText === PRO_ANSWER`. The route has `deepBrain 'cloud-pro'`, `deepWhy 'chosen-cloud-pro'`, `cloudProTurn` deepEqual `{by:'picked', pccAsked:false, tool:false}`, and `reason` matching `/by name/`. `JSON.stringify(proBodies[0])` includes `CLOUD_PRO_BRIDGE_LINE` and `'why is the sky orange at sunset?'`, and does NOT include `'Ask Cloud Pro'` (the address is taken off at the seam). `runs[0].text` ends with `'why is the sky orange at sunset?'`. The `commandFirst` stand-in was called 0 times.
     - Turn 2: `runs === 0`, `pccCalls === 1`, `route.deepBrain 'pcc'`, `route.cloudProTurn === undefined`, `reply === PCC_ANSWER`.
   - (b) The same with `'use cloud pro: what is a fjord?'`, `'Ask CloudPro what is a fjord?'` and `'Ask the Cloud Pro, what is a fjord?'`: each makes 1 Cloud Pro call and 0 private-cloud calls, and Cloud Pro's body ends its owner text with `what is a fjord?`.
   - (c) `fresh('pcc'); proText = CLOUD_PRO_HANDOFF_TOKEN; script = ['tool', 'text']`. Turns: `'Ask Cloud Pro, what is twelve times seven?'`, then `Q_PLAIN`.
     - Turn 1: `proCalls 1`, `pccCalls 2`. `bodies[0]` tools include `calculate`, and `bodies[0]` does not contain `'Ask Cloud Pro'`. No `said` delta includes the token, nor does `reply` or `turn.generatedText`. `reply === PCC_ANSWER`, `route.deepBrain 'pcc'`, `route.deepWhy 'needs-tool'`, `route.cloudProTurn` deepEqual `{by:'picked', pccAsked:true, tool:true, handOff:true}`. `workAtPcc[0]` deepEqual `{id: PCC_HANDOFF_WORK_ID, caption: PCC_HANDOFF_THINKING}`, and `currentWork()` is null after. Exactly 1 shortcut run (Cloud Pro is not asked again).
     - Turn 2: `runs 0`, `pccCalls 1`.
   - (d) `fresh('pcc'); listed = ['TAI Cloud']`, turn `'Ask Cloud Pro, why is the sky orange at sunset?'`: `runs 0`, `pccCalls 1`. `reply` starts with `cloudProCannotLine('not-set-up')`, includes `CLOUD_PRO_RECIPE` and ends with `PCC_ANSWER`. `route.cloudProTurn.fellBack === 'not-set-up'`.
   - (e) `fresh('pcc')`. Turns: `'Ask Cloud Pro.'`, then `'Why is the sea blue?'`, then `Q_PLAIN`.
     - Turn 1: `reply === askWhatLine('Cloud Pro')`, 0 runs, 0 bodies.
     - Turn 2: 1 Cloud Pro call and 0 private-cloud calls; Cloud Pro's body holds `'Why is the sea blue?'`.
     - Turn 3: the private cloud's (1 private-cloud call, 0 runs).
   - (f) `fresh('cloud-pro')` (the standing choice), turn `'Ask Cloud Pro, why is the sky orange at sunset?'`: 1 Cloud Pro call, 0 private-cloud calls, `cloudProTurn.by === 'picked'`.
   - (g) `askedBrainOf` (pure):
     - Gives `{pick:'cloud-pro', name:'Cloud Pro', question:'why is the sky orange at sunset?'}` for `'Ask Cloud Pro, why is the sky orange at sunset?'`.
     - Gives question `'hi'` for `'Ask CloudPro: hi'`, `'why?'` for `'Ask cloud-pro — why?'`, `''` for `'Ask Cloud Pro.'`, and `'why'` for `'ask the Cloud Pro why'`.
     - Gives null for `'Ask Cloud Pros why'`, `'Please ask Cloud Pro why'`, `'Ask Qwen why'`, `'Ask Cloud'`, `'Ask Cloud Professional why'` and `''`.
     - `ASKABLE_BRAINS.map(b => b.name)` deepEqual `[DEEP_BRAIN_LABEL['cloud-pro']]`.
   - (h) The early yes or no: in a hybrid built with no `commandFirst`, Apple ready, the read on and deep-first (copy `v6888-s9-gate-y.ts`'s Y6 rig), `beginEarly('Ask Cloud Pro, why is the sky orange')` asks the on-device model nothing (`earlyBegun(EARLY_COMMAND_GATE)` false). The same rig with `'Open made up studio'` does begin it.
2. **`tests/mounted-ui/v6888-s10-gate-p-ui.tsx`**
   - suites.ts comment: `// v6.8.8.8 s10 Track 2 P1 mounted: no Ask Cloud Pro pill beside the composer (DeepChoicePills renders nothing without an offer), the offer's pills unchanged, Cloud Pro still in the Deep brain selector`.
   - Disposition: Keep, Change-impact.
   - `<DeepChoicePills />` with no offer: the host is empty (`textContent === ''`), with no `[data-tai-ask-cloud-pro]` and no `[data-tai-deep-choice]`.
   - After `offerDeepChoice({text:'Why is my mix muddy?', retry:true, until:null}, NOW)`: the pills read `['Try again','Ask Qwen']`, and none reads "Ask Cloud Pro".
   - `<TaiBrainSettings />` (mode qwen-apple): `[data-tai-deep-brain]` tabs read `Private cloud · Cloud Pro · Qwen`.
3. **`tests/live-session/v6888-s10-gate-s.ts`**
   - suites.ts comment: `// v6.8.8.8 s10 Track 2 S1: what the paid brain may see is off by default on a new install, and every switch he saved is read as he saved it`.
   - Disposition: Keep, Change-impact (protected: privacy).
   - (a) New install: `localStorage.clear()`, `detachMacPrefsForTests()`. `loadPaidSight()` deepEqual `{}`, and `paidMaySee(s) === false` for every `PAID_SEEABLE` source. Mounted `<TaiPaidSightCard />` shows `0 of 12 on`, every `[data-tai-paid-sight] [role=switch]` `aria-checked="false"`, and `[data-tai-paid-sight-all]` off.
   - (b) His saved row: `attachMacPrefs({'locai:tai:paid-sight:v1': JSON.stringify({hands:true, memory:true, reminders:true, spotlight:true, shelf:true})}, () => {})`. `loadPaidSight()` deepEqual exactly those five `true`. `paidMaySee('calendar') === false`. The card shows `5 of 12 on` with those five rows `data-on="on"`. `settingsAtStart().paidMaySee` deepEqual the same five.
   - (c) Unreadable or odd values: a stored `{mail:'yes', notes:1, made_up:true}` reads `{}`, and a stored `'not json'` reads `{}`.
   - (d) Off deletes: `setPaidMaySee('memory', false)` leaves the stored JSON without a `memory` key, and the other four are unchanged.

## Rule 19: tests to rewrite (their pins changed with the code)

| File | Why | TEST_DISPOSITION |
|---|---|---|
| `tests/live-session/v6888-s9-gate-p.ts` | It does not build: it imports `cloudProArmed`, which was retired. Proof `v6888.s9.p1.after_ask_cloud_pro_…` (line 137) arms with `armCloudPro(true)` and asserts `cloudProArmed()`. Rewrite it so the armed turn comes from "Ask Cloud Pro." said alone, or drop the `cloudProArmed` asserts. Its `reason` match `/Ask Cloud Pro/` no longer holds: the armed turn's reason is now "Ty asked for Cloud Pro before this message …". The armed turn's Cloud Pro body now carries `CLOUD_PRO_BRIDGE_LINE`; its `r.text.includes(Q1)` still holds. The other proofs are unchanged. | Rewrite, unchanged tier |
| `tests/mounted-ui/v6888-s9-gate-p-ui.tsx` | It does not build (it imports `cloudProArmed`). Proof `v6888.s9.p1.ask_cloud_pro_marks_his_next_message_…` (line 64) mounts the retired pill: retire that proof (spec 2 replaces it). The P2 selector and P3 chip proofs stay. | Rewrite (one proof retired), unchanged tier |
| `tests/mounted-ui/v6887-s2-depth-chart-ui.tsx` | Line 87 asserts that with no offer the host reads `'Ask Cloud Pro'`. It now reads `''` (nothing rendered). It fails with "no offer: none of its pills, only Ask Cloud Pro". | Rewrite, unchanged tier |

Run and passing after the change: `v6888-s9a-gate-d.ts`, `v6888-s9-gate-y.ts`, `v6888-s8-gate-v.ts`, `v6887-s3-paid-card.tsx`. The push check (`node scripts/preflight.mjs --runs-ci`, `PUSH_TEST_FILES`) lists every test that reads `hybridBrain.ts`, `deepSeat.ts`, `deepChoice.ts` or `TaiDeepChoice.tsx`. Track 2 did not run that list.

## What is not proven

- Nothing was run on a Mac. P2 is proven only at the seam by spec 1, once it is written and passes.
- **Said aloud,** "Ask Cloud Pro, …" depends on the recognizer writing "Cloud Pro" (or "cloud pro" / "CloudPro"). A mishearing such as "Claude Pro" is not matched: it goes on as an ordinary turn, and the whole sentence goes to the standing Deep brain. Step 3 of PAUSE 1 shows this.
- **The rule needs his sentence to begin with "Ask"/"Use".** It is the same two words as `ASKED_QWEN`. "Hey TIA, ask Cloud Pro …" and "Can you ask Cloud Pro …" are not taken unless the wake words are stripped before the turn. If Ty wants those, the safer reading is to widen the address to her own name only, which is a question for Ty.
