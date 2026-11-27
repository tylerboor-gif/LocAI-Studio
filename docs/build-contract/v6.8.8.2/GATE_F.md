# v6.8.8.2 Gate F: Ty's 11-26 pass (web follow-ups, her closing words, looks, brain names)

**Status.** Built on Linux, not yet released. NOT RELEASED · NOT QUALIFIED. Nothing here is proven on Ty's Mac: the Swift values (barge-in, warmed retry) and the measured costs are Mac-only. Gate S's route field `guardrail` and its hybridBrain line landed in the same commits. Tests: `tests/live-session/v6882-gate-f.ts` (ids below), plus the touched suites.

## F1. Web follow-ups and offers

**F1.1 A follow-up needs the same topic.**
- Cause: `webLookup.ts:322` `followUp` ran before any decision, so a new subject got the old pages.
- Fix: router v7 asks one boolean, `continues_topic` (`intents.ts:50` CONTINUES_TOPIC_FIELD), only on turns with an exchange (`router.ts` `decisionRequest`, imported at line 12). Right after a web answer the exchange is given too. `hybridBrain.ts:746` calls `webFollowUp` only when `continuesTopic` is true.
- Cost: one boolean, about 220 characters of description, only on turns with an exchange. `c1-decide` has a new part `continues-topic` (metric `continuesTopicCostMs`). At about 0.6 ms per character that is roughly 130 ms on those turns. That is an estimate, for Ty to measure.
- Tests: `v6882.f1.continues_topic_is_asked_only_with_an_exchange`, `…the_decision_record_carries_continues_topic_only_with_an_exchange`, `…the_routing_set_carries_the_same_exchange_field_the_router_asks` (routing-accuracy.json `exchangeField` equals the field), `…pages_are_reused_only_when_the_decision_calls_for_them`.

**F1.2 An accepted offer searches the offered subject.**
- `hybridBrain.ts:205-212` `settle()` records `pendingOffer` structurally (her reply ends asking, and the turn had an unmet web call). `yesShaped` (line 280) turns his yes into `offered` (line 722); `webLookup.ts:442-446` `freshLookup` searches `decision.offered.subject`, never his "yes".
- A non-request reply now uses `handUpQuestion` (`webLookup.ts:82`) whoever asked for the lookup.
- Tests: `…a_reply_that_asks_after_an_unanswered_lookup_is_an_offer_and_his_yes_looks_up_its_subject`, `…his_no_or_a_new_subject_is_no_yes_and_the_offer_lapses_after_one_turn`, `…the_lookup_query_is_the_offered_subject_or_his_earlier_request_never_his_yes`.

**F1.3 The F4 exception covers an accepted offer from either seat (Ty's Q6).** `hybridBrain.ts:774` `decidedNotFresh` no longer blocks the lookup when `yesShaped` (line 885; 735 for Apple's seat). Test: `…the_deep_seats_hand_up_on_his_yes_is_looked_up_even_when_the_decision_said_not_fresh`.

**F1.4 "I don't know" about things he owns, and the check-up.**
- Cause: `router/conversation.ts:244` ABOUT_TY_TURN_LINE ("answer only from what he told you … say you don't know") fired because `about_ty` also covers things he owns or uses.
- Fix: personal facts stay to his own words, general knowledge to hers. `QWEN_CURRENT_FACTS_LINE` (line 54) is narrowed to facts that change.
- Check-up: web-faithfulness (w03, w04) is now sent as a deep web turn: the deep seat's system, plus a web note (WEB_INSTRUCTION, passages, owner label). `qwenResponder.ts:153` `deepSeatCheckupTurn` `web`; `evals.mjs` passes `LOCAI_EVALS_PCC_WEB_NOTE_FILE`; read in `Core.swift:38`, used in `Skills.swift`. The carries-conversation thread (t02) is sent as real messages for the private cloud. i01 and i04 already used the deep seat's system (B10).
- Test: the wording is covered by the touched persona and eval suites; the Swift side is Mac-only.

**F1.5 Her line said twice.**
- Cause: "Okay." is a LocAI-rule small-talk turn answered by Apple's light lane. Its catch-up ends with her previous line, and the reply gate judged only hand-up words.
- Fix: `conversation.ts:153` REPEAT, `:155` `sameLine`, `:161` `previousLine`; a reply equal to her previous line is held (`mayRepeat`, line 157 and 199) and caught as `repeat`; the deep seat answers. `hybridBrain.ts` `settle` marks `repeatedOwnLine`.
- Tests: `…her_light_lane_repeating_her_last_line_is_caught_and_the_deep_seat_answers`, `…a_reply_word_for_word_her_previous_line_is_a_repeat_and_never_emitted`.

## F2. Her closing words heard back

- **Tail words.** Words that are her closing words, heard within `ECHO_TAIL_WORDS_MS = 600` after her sound ended, are dropped (`appleSpeechAdapter.ts:118`, rule in `judgeHerTurn`; `memory/echo.ts:87` `endsHerReply`). Later or other words are his.
- **Glued echo.** Cause: `keepLostBeginning` (`appleSpeechAdapter.ts`, the final's lost-words repair) ran before the echo judge and put the partial's front words back, and those were her tail ("Want me to search the web for?" in front of "Yes, please"). Now `notHers` takes her recent replies' words off the partial first, so her words are never put back; the judge still decides the turn.
- **Partials.** `dropEcho` emits `user.partial-withdrawn` (`appleSpeechAdapter.ts:1091`; reducer `sessionProtocol.ts:689`), so an echo's partial leaves the screen; a final stays.
- **Barge-in (Mac-only).** `Voice/BargeIn.swift`: `absoluteMinimum` 0.006 to 0.002 (line 51); `echoFloor` = measured echo level x `echoFloorMultiplier` 1.5 (lines 52, 360; rise 0.3, fall 0.02 per reference buffer). Threshold = max(noise floor x 3, echo floor, max(2 milli, min(20 milli, owner level x 0.5))) (line 365). With Ty's about 3.6 milli voice the owner-relative part is 1.8, so 2 milli. `levels()` reports `echoLevelMilli`, `echoFloorMilli`, `ownerRelativeMilli`, `minimumMilli` (line 765) in TIA Tuning's meter. `minimumThresholdMilli` default 6 to 2, min 1 (`BargeIn.swift:200`, `voice-tuning.mjs:16`). Values are proven only on Ty's Mac.
- Tests: `v6882.f2.endsHerReply_is_her_closing_words_exactly_and_short`, `…her_closing_words_just_after_her_sound_ended_are_dropped_and_later_or_other_words_are_his`, `…a_withdrawn_partial_leaves_the_screen_and_a_final_stays`.

## F3. Looks

- **"Thai phone".** A device is named by how it sounds or is spelt: `lookDirect.ts:176` `soundKey`, `:183` `spellingLikeness`, `:194` `namedBySound`.
- **Blank first frame.** Cause: `CameraSource.still` (`Senses/ImageSources.swift`, `frames: 1`) kept the first frame and nothing checked it. Now `blankCapture` (`lookDirect.ts:378`) checks it, with one warmed retry (`LOOK_WARM_RETRY_MS` 6000, line 375; `LOOK_WARM_FRAMES` 5, `services.mjs:66`; `warmFrames` 1 to 8, `ImageSources.swift:268`). Two blanks show nothing.
- **Conversation camera memory.** The camera he chose is kept per conversation and source (`rememberConversationPick`, line 223). `__resetDirectLookForTests` now clears it too.
- Tests: `v6882.f3.a_device_is_named_by_how_it_sounds_or_is_spelt`, `…an_empty_or_dark_frame_is_blank_and_a_normal_one_is_not`, `…the_camera_he_chose_is_kept_for_that_conversation_and_source_only`, `…a_blank_first_frame_is_taken_again_warmed_and_two_blanks_show_nothing`.

## F4. The deep brain named as what sat in it

- `brains/deepBrainNames.ts` is the one mapping. Stored enums are kept: `answeredBy 'qwen'` means the deep seat and `deepBrain` names who sat in it; mode `qwen-apple`'s name follows the Deep brain setting; source `qwen-local` and internal names are unchanged. Old records still say Qwen.
- Users of it: `routeChip` (`sessionProtocol.ts:869`), the reducer's reason rewrite (`reasonInBrainTerms`), the `TRANSPORT_LABEL` getter (`host.ts:77`), `hybridLabel` (line 26), `TaiCompanion.tsx` via `hybridModeName`, receipts `pcc-` / `fm-serve` (`deepReceiptRuntime`, line 36), the talk probe `ByPrivateCloud` (`probes/talk-lib.mjs`).
- Tests: `v6882.f4.the_chip_names_the_deep_brain_and_an_old_record_still_says_qwen`, `…reasons_receipts_and_the_hybrid_name_follow_the_brain`.

## F5. Mini's ideas pill behind the ring while the composer is open
- Cause: `76-tai-workspaces.css:89` `.tai-dock[data-tai-whisper-open="true"]{z-index:80}` lifts the dock, photon ring included, above the pill (49) when the composer opens.
- Fix: `78-ui-blocks.css:595` `body:has(.tai-dock[data-tai-whisper-open="true"]) .tai-open-pill { z-index: 81 }`.
- Test: none (CSS layer order); Ty checks it on the Mac.

## F6. The route record
`TaiTurnRoute` (`sessionProtocol.ts:339-353`) gains `continuesTopic`, `offer{seat,subject}`, `offerAccepted{seat,ran,by}`, `lookup{query,source,followUp}`, `deepDeclined{why}`, `repeatedOwnLine`. The whole route is stored on the turn record (`telemetry/turnRecorder.ts` keeps `route`). Covered by the F1 tests above.

## Questions for Ty (default if no answer)
1. continues_topic's cost after `c1-decide` on your Mac. Default: keep unless it is over about 150 ms on those turns.
2. Echo floor multiplier 1.5. Default: keep; revisit with your meter.
3. Warmed retry bound 6 s. Default: keep.
4. The hybrid is named "Apple Intelligence + private cloud" when Private cloud is the deep brain. Default: keep.

## Ty's checks (listed here, detailed in CLOSEOUT)
- A follow-up on a new subject after a web answer searches the new subject; "yes" to her offer searches what she offered.
- After "Okay." she does not repeat her last line; a question about something you own is answered from what she knows, not "I don't know".
- Her closing words are not heard as yours; barge-in still works at your voice level (TIA Tuning meter).
- "Thai phone" picks the right camera; a dark first frame is retaken.
- The chip and settings say Private cloud when it sat in the deep seat; with the composer open, the ideas pill stays in front of the ring.
