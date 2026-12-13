# v6.8.8.8 session 9, Track 2: Gate P (Cloud Pro when he asks for it)

Track 2's own report, for Track 1 to merge into GATE_S9.md. Built and checked on Linux. Nothing here is owner-Mac acceptance. No private-cloud or paid call was made from the container.

## Rows

| Item | State | Where |
|---|---|---|
| P1: one turn, "Ask Cloud Pro" | DONE | The pill is `src/components/TaiDeepChoice.tsx` `AskCloudProPill` (:16). It is rendered by `DeepChoicePills` at :43 and :45, beside the composer, where the Ask Qwen pills are. Pressing it reads the shortcut list fresh, then marks his next message (`src/utils/tai/brains/deepChoice.ts` `armCloudPro` :67, `cloudProArmed` :72, `DeepPick` gains `cloud-pro` :41). The hybrid takes that mark once with the real `takeDeepPick`, and its route reason says "Ty pressed Ask Cloud Pro" (`hybridBrain.ts` :419, one line). The deep seat hands that one turn to Cloud Pro (`deepSeat.ts` respond :465, `askCloudProPicked` :390). The next turn goes back to the chart. Her voice reads the whole reply, because the reply is the turn's whole text. While Cloud Pro works, the stage shows "Thinking it over with Cloud Pro" (`CLOUD_PRO_THINKING` :181, set through `hands/events.ts` `beginWork`/`endWork` in `thinkWithCloudPro` :376). If Cloud Pro cannot answer, she says why in one line (`cloudProCannotLine` :185) and the turn goes on through the chart. |
| P2: the standing choice | DONE | `deepSeat.ts`: `CLOUD_PRO_OPTION_LINE` (:76) and `DEEP_BRAIN_OPTIONS` (:77) put Private cloud, Cloud Pro and Qwen in that order. `DeepBrainChoice` and `loadDeepBrainChoice` (:104) hold his choice. `loadDeepBrain` still reads the seat as `pcc`, so the cloud consent, deep brain first and the command read are unchanged and `host.ts` is untouched. The selector is `TaiModelSettings.tsx` `DeepBrainSetting` (:117), three columns, with its line at :131. Under the choice (`chart` :535 to :585): a Mac command the on-device read takes is done as now, because the hybrid runs it before any deep brain is asked. A tool turn goes to the private cloud, and the route records `deepWhy: 'needs-tool'` and `cloudProTurn` (`sessionProtocol.ts` :393). A turn with no tool goes to Cloud Pro (`deepWhy: 'cloud-pro-chosen'`). When the private cloud cannot answer, Cloud Pro answers whatever the fallback pills say (:343, :438). At Cloud Pro's limit the private cloud answers, and the line is said once (`proNoteSaid`, keyed by why). |
| P3: the count on the chip | DONE | `src/components/TiaQuotaChip.tsx` :37 and :45 show ` · <Apple's mark> Cloud Pro 3 of about 50` beside the private cloud's count. It shows while Cloud Pro is his choice, or once the launcher's account has a Cloud Pro call or limit in its last 24 hours (`cloudPro.ts` `cloudProOnChip` :116, `cloudProChipWords` :121). The chip's title adds Cloud Pro's account line. |
| P4: proof at the seam | DONE | `tests/live-session/v6888-s9-gate-p.ts` (6 proofs) runs the real hybrid, deep seat, both responder transports, `cloudProGenerate` and the reducer. The stand-ins obey the real gates: the launcher's own `accountOf` builds the account, and the shortcut run refuses whatever `runRefusal` and `SHORTCUT_LIMITS` refuse. It proves: a picked turn goes to the shortcut, and the next turn goes to the private cloud's body. A tool turn under the choice stays with the private cloud. A turn with no tool goes to Cloud Pro. A command the read tried and could not do goes to the private cloud. The limit falls back once. A missing shortcut gives the recipe. `tests/mounted-ui/v6888-s9-gate-p-ui.tsx` (3 proofs) covers the pill, the selector and the chip: its count rises by one after an answer logged through the real `logCall`. |
| CLOUD_PRO_RECIPE when "TAI Cloud Pro" is missing | DONE | The pill (`TaiDeepChoice.tsx` :16) and the option (`TaiModelSettings.tsx` :132) say how to add it (`cloudPro.ts` `CLOUD_PRO_RECIPE` :19). Nothing else changes: nothing is marked and nothing is saved. A picked turn with the shortcut missing says the recipe, and the private cloud answers (`cloudProCannotLine('not-set-up')`). |

## How a turn "needs a tool" (no phrase list)

Nothing reads his words. Two signals decide it.

1. **LocAI's own record for the turn.**
   - `context.tried`: the on-device read named a Mac command and LocAI could not do it.
   - `context.hostRead` or `context.hostData`: LocAI already made a look-up for this turn.

   Either one means the turn goes to the private cloud, and Cloud Pro is not asked.
2. **Otherwise, the private cloud itself, asked with its tools first.** It is asked exactly as on every deep-first turn, and its words are held back.
   - If it calls a tool (a look-up, remember, an errand's answer, a Mac command), its turn stands.
   - If it calls none, its words are dropped and Cloud Pro answers.
   - If Cloud Pro then cannot (its limit, a failure), the held words are the answer, so the fallback costs no second call.

   When the private cloud's tools are off, no tool can be called, and Cloud Pro answers alone.

I chose this because it is the mechanism the code already has under deep brain first: the brain decides whether it needs a tool, and LocAI runs what it calls. The cost is that, under the standing choice, each deep turn with no tool makes one private-cloud call and one Cloud Pro call. The "Ask Cloud Pro" pick makes one Cloud Pro call and no private-cloud call.

## Edits outside Track 2's own files (each the smallest it could be)

- `src/utils/tai/brains/hybridBrain.ts`: the deep pick's route reason gains the Ask Cloud Pro case (one ternary).
- `src/utils/tai/sessionProtocol.ts`: the type only. `deepWhy` gains four values, and the route gains `cloudProTurn`.
- `src/utils/tai/responder.ts`: the type only. `deepPick` gains `cloud-pro`.
- `src/utils/tai/qwenResponder.ts`: Cloud Pro's refusal keeps its code on the thrown error (only for the Cloud Pro transport). Without it, the deep seat could not tell a limit from any other failure.
- `src/utils/bench/suites.ts`: Track 2's two registration lines only.
- `host.ts` is not touched.

## Commits

- See the Track 2 commit(s) on `claude/keen-faraday-rs7esi` whose message starts "v6.8.8.8 s9 Track 2 Gate P" (`[skip ci]`). The SHA is in Track 2's hand-off to Track 1.

## TEST_DISPOSITION rows (for Track 1 to merge)

| File | Disposition | Tier | Note |
|---|---|---|---|
| `tests/live-session/v6888-s9-gate-p.ts` | Keep | Change-impact | New (s9 Track 2, Gate P): Cloud Pro at the engines' seams (pick, standing choice, tool turn, tried command, limit once, recipe). |
| `tests/mounted-ui/v6888-s9-gate-p-ui.tsx` | Keep | Change-impact | New (s9 Track 2, Gate P): the Ask Cloud Pro pill, the Deep brain selector's Cloud Pro, the chip's Cloud Pro count. |
| `tests/mounted-ui/v6883-corrective-g2b.tsx` | Rewrite | unchanged | Rule 19 (s9 P2): the Deep brain segment's save is read by `loadDeepBrainChoice` (the selector now holds Cloud Pro, whose seat reads `pcc`). |
| `tests/mounted-ui/v6887-s2-depth-chart-ui.tsx` | Rewrite | unchanged | Rule 19 (s9 P1): with no offer, `DeepChoicePills` shows only "Ask Cloud Pro" (was: nothing). |

## Tests run here (Linux)

- `npx tsc -b`: clean.
- `node scripts/preflight.mjs`: `PREFLIGHT_METADATA_PASS`.
- The 2 new files pass, and so do the 2 rewritten ones.
- 88 test files were run one at a time: every file that reads `deepSeat.ts`, `deepChoice.ts`, `cloudPro.ts`, `TaiModelSettings.tsx`, `TaiDeepChoice.tsx`, `TiaQuotaChip.tsx` or `qwenResponder.ts`, plus the hybrid's deep-pick and deep-first files. 84 pass. 4 do not, and none of the 4 is caused by Track 2's change:
  - `v686-iphone-senses.ts`: Swift NOT RUN (no `swiftc` in the container).
  - `v6888-s2-short-list.ts`, `v6888-s4-gate-x.ts` and `v6888-s9-gate-h.ts`: they fail on Track 1's uncommitted hands work (`read_window` in `turn/tools.ts`, and its own Gate H test, still being built). An earlier pass also showed `v6887-s4-command-read.ts` and `v6888-s1-calculate.ts` failing for the same cause; both passed on the second pass.

## RESUME step 5's wording for Ty (Cloud Pro)

5. **Cloud Pro (about 2 minutes; 1 Cloud Pro call, no private-cloud call; $0).**
   - Beside the message box, press "Ask Cloud Pro". It turns into "Cloud Pro · your next message".
   - Ask a question of your own. While it works, the stage reads "Thinking it over with Cloud Pro", and she reads its whole reply.
   - The line under her reply names Cloud Pro. Your next question goes back to the private cloud.
   - The chip on TIA's tab now shows Cloud Pro's count beside the private cloud's, with Apple's mark: "Cloud Pro N of about 50", one more than before.
   - If "TAI Cloud Pro" isn't in your Shortcuts, the pill says how to add it and nothing is sent.
   - Optional (TIA's brain settings, Deep brain: "Cloud Pro"): each deep question with no tool makes 1 private-cloud call and 1 Cloud Pro call. A question that needs a tool (a look-up, remembering, an errand, a Mac command) stays with the private cloud, and the turn's record says so. Set it back to "Private cloud" after.
