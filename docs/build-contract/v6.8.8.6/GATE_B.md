# Gate B (session 2): timing, notifications, making a reminder

Kickoff: [SESSION_2](SESSION_2.md), section "Gate B" (items B1 to B6). Branch `claude/exciting-lovelace-bouhrn`. Commit `daa7bbd1`, pushed with `[skip ci]`.

**Nothing in this gate has run on the CI Mac yet.** The session's last push runs it. Everything below was run in the container only. The two Swift changes (`NotifyModule.swift`, `RemindersModule.swift`) were not compiled: no Swift on Linux.

Cost for Ty: $0; 0 private-cloud calls.

Tests for the gate:
- `tests/live-session/v6886-s2-gate-b-timing.ts` (B1 and B2; ids `v6886.s2b.b1_…` and `b2_…`).
- `tests/live-session/v6886-s2-gate-b-bridge.ts` (B5; ids `v6886.s2b.b5_…`).
- `tests/live-session/v6886-s2-gate-b-reminders.ts` (B3).
- `tests/mounted-ui/v6886-s2-minutes-remind.tsx` (B4, 4 proves).
- `scripts/tai-native/reminders-create.test.mjs` (B2 and B3 on the fixture twin and the consent rules).
- `scripts/tai-store/recall-week.test.mjs` and `scripts/probe/recall-0.test.mjs` (B6).

Rewritten tests are in `docs/TEST_DISPOSITION.md`, section "v6.8.8.6 session 2, Gate B".

## B1: the ten-minute mark

**Wrong.** She offered only the next event, and only when a beat happened to land near it.

**Changed.**
- `src/utils/tai/standing/dueClock.ts` is new. `src/utils/tai/standing/beat.ts` schedules from each calendar read and each reminders read that answered. A failed read schedules nothing and cancels nothing.
- Every timed event and every timed reminder still ahead today is scheduled, at most 12. This is more than "the next event's": it is a superset of it.
- Each one gets a page timer at the ten-minute mark and a native backup one minute later. When the page handles the mark, it withdraws the backup.
- It is offered once, by event id plus start (for a reminder: title plus due). A moved event moves its mark. A deleted one cancels it. A timer that would fire early is clamped to the mark.

**Known limit.** A native backup scheduled by an earlier page load, for an event deleted before the next load, is not cancelled. The page only knows the marks it scheduled itself. That backup would show its line at the old time. See question 2.

**Proof.** In `v6886-s2-gate-b-timing.ts`: `b1_marks_are_timed_items_ahead_whose_mark_has_not_passed_earliest_first`, `b1_at_most_twelve_marks_and_ids_are_per_event_and_per_reminder`, `b1_a_new_mark_gets_a_page_timer_at_the_mark_and_a_native_backup_a_minute_later`, `b1_firing_at_the_mark_cancels_the_native_backup_and_offers_once`, `b1_due_now_is_offered_once_per_event_id_and_start`, `b1_a_moved_mark_replaces_the_old_one_under_the_same_id`, `b1_a_mark_gone_from_a_read_that_answered_is_cancelled_natively`, `b1_the_beat_schedules_calendar_marks_only_from_a_read_that_answered`, `b1_reminders_are_scheduled_only_when_the_reminders_read_answered`, `b1_a_timed_reminder_inside_ten_minutes_is_offered_like_an_event`, `b1_stop_clears_the_page_timers_but_leaves_the_native_backups`, `b1_a_failing_native_call_never_breaks_the_page_timer`.

## B2: a real notification

**Result first.** `notify-0` passed on Ty's Mac: receipt on issue #101, stage `notify-0` at `0f9c92b5`, `NOTIFY_POSTED_AND_SHOWN`, permission not-determined then granted. Ty's kickoff line was blank, so the result came from the receipt.

**Changed.**
- `scripts/tai-native/Senses/NotifyModule.swift`: new `show` {id, body, at?} (title "TIA", ids `locai-tia-…`, the same id replaces, `at` makes a calendar trigger) and `cancel` {id}. Manifest version 2, `probeOnly` false, permission in the manifest. `post` (the probe) is unchanged. The fixture twin (`scripts/tai-native/fixture-senses.mjs`) mirrors it.
- `src/utils/tai/standing/live.ts`: notifications go native first. The browser's Notification is used only when LocAI Senses can't be reached. `notificationText`'s rule holds: never Mail text. The speak-up setting (Off means none) and quiet hours decide; a held one is counted as `notificationsHeld`.
- Readiness shows a Notifications row (granted, not asked, or off, with how to allow). It never changes the overall answer.

**Clicking a notification does not open Today in this build.** Clicking brings LocAI Senses forward, which has no window. Opening Today needs a route from Senses to the page. See question 1.

**Decision to note.** Notify is not behind the consent ledger (`capabilityFor` has no notify case), as for the probe's `post`. It carries only TIA's own lines, gated by the speak-up setting. See question 3.

**Proof.** `b2_native_show_and_cancel_send_notify_ops_with_a_clean_id_and_a_bounded_body`, `b2_a_line_that_could_not_be_spoken_is_a_native_notification_not_a_browser_one`, `b2_the_browser_notification_is_only_the_fallback_when_native_fails`, `b2_notifications_are_allowed_unless_speak_up_is_off_or_it_is_quiet_hours`, `b2_speak_up_off_shows_nothing_and_counts_it_held`, `b2_a_mail_line_is_a_count_in_the_native_notification`, `b2_readiness_notifications_item_by_permission`, `b2_notifications_never_change_the_overall_answer`, `b2_the_new_counters_are_in_the_probe_list`; `notify_show_and_cancel_through_the_launcher` in `v6886-s2-gate-b-reminders.ts`; the B2 cases in `reminders-create.test.mjs` (manifest version 2, show now and later, replace, cancel, refusals, denied).

## B3: she can make a reminder

**Changed.**
- `src/utils/tai/capabilities/declared.ts`: `sense.reminders.create`, effect create. It asks every time, through the review card in TIA's approvals (the calendar review's block, `TaiRetrievalApprovals.tsx`).
- `scripts/tai-native/consent.mjs`: consent `reminders-create`, a per-use grant bound to title, listId, due and allDay (`reminderBinding`). A changed card is refused.
- A5's launcher claim covers it, through the dispatcher.
- `scripts/tai-native/Senses/RemindersModule.swift`: `create` (a timed reminder gets one alarm at its due time) and `createdStatus` (reads back only reminders it made, by id).
- Read back: verified, not found, or not yet.
- `src/utils/tai/senses/reminderCreate.ts`: the draft asks for a missing title or an AM/PM-ambiguous time. A named list is resolved by name ("on my Travel list"); an unknown list is said so and nothing is made.
- The fixture broker now serves `senses.reminders`.

**Proof.** In `v6886-s2-gate-b-reminders.ts`: `draft_is_exact_or_asks`, `preview_validates_and_describes`, `declared_capabilities_and_card_text`, `approved_review_grants_creates_and_reads_back_by_id`, `declined_review_writes_nothing_and_says_so`, `no_answer_is_not_a_decline_and_writes_nothing`, `review_changed_card_is_a_decline`, `a_grant_for_one_card_cannot_make_another_reminder`, `unknown_list_says_so_and_makes_nothing`, `same_reminder_twice_is_a_duplicate`, `nothing_is_claimed_when_reminders_is_not_ready`, `a_failed_save_says_failed_and_not_made`, `created_false_is_unconfirmed_not_made`, `a_throwing_executor_is_failed_never_made`, `read_back_not_found_is_said_and_never_verified`, `read_back_that_finds_nothing_is_never_verified`, `slow_read_back_says_not_yet_never_verified`, `reminder_create_takes_the_launcher_claim_once`, `end_to_end_through_the_host_rule`, `reminder_phrases_recognised_changes_not`. Also the B3 cases in `reminders-create.test.mjs` (create, read back by id, all-day, behave switches, denied, `reminderBinding`, a grant allowed once).

**Left on purpose.** The capability list given to the full-persona brains (`src/utils/tai/capabilities/capabilityList.ts`, `PHRASE`) has no line for `sense.reminders.read` or `sense.reminders.create`. If Ty asks her "can you make reminders?", her brain may not know. "Remind me to ..." itself is handled by LocAI's rule before any brain runs. Adding a line changes every brain's fixed prompt layer, so it is carried to session 3. See question 4.

## B4: "Make a reminder" on minutes

**Changed.** `src/components/TaiMinutes.tsx`: each action item has "Make a reminder". It opens B3's review card and never writes by itself. A "when" that isn't an exact date goes on the card as "Said in the meeting" with no due date.

**A difference to know.** A bare "November 3" in minutes rolls to next year, while a spoken draft refuses a passed date.

**Proof.** `tests/mounted-ui/v6886-s2-minutes-remind.tsx`: `mounting_alone_writes_nothing_and_each_action_item_has_a_remind_button`, `clicking_opens_the_exact_review_and_writes_nothing_until_approve`, `approving_writes_exactly_the_card_once`, `declining_writes_nothing_and_says_so`. Also `minutes_action_item_unresolved_when_has_no_due_and_says_so` in `v6886-s2-gate-b-reminders.ts`.

## B5: her bridge, then LocAI's reminder, then her answer

**Changed.** `src/utils/tai/triggers/nextConversation.ts`:
- Her brain writes one short acknowledgement and bridge. The `context.leadIn` line asks for it and for a marker, and carries no reminder text.
- LocAI then shows "Reminder: <exact text>" (a host span: `leadChars` plus `leadAt`).
- Then she answers.
- No marker within 280 characters (`LEAD_MAX_CHARS`), or a cloud lane (which gets no `leadIn`): the reminder leads as before. Markers are never shown.
- Apple's light and full prompts and Qwen's turn note carry `leadIn`.

**Where history can carry the reminder to a model, and whether it goes through `modelTurn`** (made by the test agent):

| Path | Through `modelTurn`? |
|---|---|
| `appleBrain` deliveredText and catch-up | yes (`appleBrain.ts:148-153`, used `:169`) |
| `qwenResponder` history | yes (`modelHistory`, `qwenResponder.ts:97`) |
| `cloudPrompt` | yes (`cloudPrompt.ts:76`) |
| `sourcePolicy` `cloudSafeHistory` | no, but it only withholds turns (`sourcePolicy.ts:58`); what it keeps goes to `buildCloudPrompt`, which uses `modelHistory` |
| `memory/thread.ts` carried turns | yes (`thread.ts:63`, `:76-77`) |
| `memory/observer.ts` | yes for what the noticer sees (`:32`, `:127` via `deliveredText`); `:90` reads `generatedText` raw only to count used memories |
| handover note | yes, indirectly (built from memories and observer episodes; carried turns via `thread.ts`, `withHandoverNote.ts:134`) |
| `hybridBrain` `summaryLine` | **yes, now (it was no).** Apple's compaction summary was given the reminder as her words. Fixed in this gate (`hybridBrain.ts`, about line 134) |
| `hybridBrain` `turnText` | no, size only (`:129`; counts characters for the compaction threshold, gives no text to a model) |
| `nextConversation`'s own history filter | yes (`:89`) |
| `pccServe` | not applicable (reads no turns) |

The private-cloud transport goes through `cloudPrompt` (yes).

**Proof.** In `v6886-s2-gate-b-bridge.ts`: `b5_streamed_bridge_then_exact_reminder_then_her_answer_in_that_order`, `b5_the_streamed_text_equals_the_final_reply_when_the_answer_follows_the_marker`, `b5_the_brain_is_given_leadIn_and_never_the_reminder_text`, `b5_the_lead_line_names_the_marker_and_carries_no_reminder_text`, `b5_no_marker_the_reminder_leads_as_before_and_nothing_is_lost`, `b5_a_marker_after_the_lead_limit_means_the_reminder_leads`, `b5_a_marker_first_leaves_no_bridge_and_no_leadAt`, `b5_a_second_marker_in_her_answer_is_stripped`, `b5_a_brain_that_does_not_stream_still_gets_its_bridge_placed`, `b5_apple_brain_sends_the_lead_in_on_a_light_and_a_full_turn`, `b5_qwen_sends_the_lead_in_in_the_turn_note`, `b5_light_prompt_and_qwen_turn_note_carry_leadIn_and_only_when_given`, `b5_apple_cloud_and_carried_history_keep_her_bridge_and_drop_the_reminder`, `b5_earlier_turns_reach_the_brain_without_locais_block_but_with_her_bridge`, `b5_modelTurn_reads_what_was_heard_the_same_way`, `b5_the_compaction_summary_is_made_from_her_words_not_locais_reminder` (the old fault), `b5_greeting_and_update_requests_still_give_the_whole_reply_to_locai`, `b5_the_route_host_fact_round_trips_through_hostFact`, `b5_withoutHost_cuts_only_locais_span_after_her_bridge`, `b5_no_leading_whitespace_after_the_block_streamed_or_returned`.

## B6: stage `recall-0`

A dry 7-day read of how recall went. Counts only; no model call. Under a minute.

**Changed.**
- `scripts/probe/probes/recall0.mjs`, probe list entry `recall0`, stage `recall-0`.
- Route `GET /tai/diagnostics/g0?part=recall`, from `recallWeek` in `scripts/tai-store/g0Diagnostics.mjs`.
- It reports: `recallAsked`, `recalledSome` and `recalledNone`, `gaveUp` (the turn's 500 ms `MEMORY_WAIT_MS`) and its median, `embeddingSlow` (the store's `QUERY_EMBED_WAIT_MS` keyword fallback), `helperUnloaded`, `wordGateEmpty` (`route.memory.reason` "no content words"), tagger timeouts and errors, basis counts, and recall time (median and 75th percentile).
- **`helperUnloaded` was not stored before this build.** The language helper not answering was only logged. `scripts/tai-store/memory.mjs` now records the fallback `embedder-unavailable`. Older turns read 0, so session 4's "before" counts it only from this build.

**Proof.** `recall-week.test.mjs`: `recallWeek` metrics, older records read `helperUnloaded` 0, the store's `embedder-unavailable` fallback, the route's answer (numbers and flags only). `recall-0.test.mjs`: not run off the Mac, fail when the route is not served, pass `MEASURED`, the stage is in the probe list. Also `b2_the_new_counters_are_in_the_probe_list`.

## Fixes after the tests' findings

- **Early-fire clamp:** a timer that fired a hair early is clamped to the mark.
- **In-flight show race:** a mark that fires or is removed while its native show is still in flight now has the late backup cancelled.
- **Moved mark whose new show fails:** the old banner is withdrawn, never kept.
- **Leading space:** no space after the reminder block, streamed or returned.
- **Read-back "not found":** it was unreachable; now it can be said. `calendarIntent.ts:65` has the same pattern. **Carried, not fixed.**

## Questions for Ty

Each has the default the build took. Nothing waited on them.
1. Clicking a notification does not open Today. Build the route from Senses to the page? Default: not in this session.
2. The stale native backup after a reload (B1 limit above). Default: as built.
3. Notify is outside the consent ledger; it carries only TIA's own lines, gated by the speak-up setting. Default: as built.
4. Add a reminders line (read and create) to the capability list her brains see, so she can answer "can you make reminders?", in session 3. Default: yes.

## Not proven

- The real macOS notification and Reminders behaviour: Ty's steps 3 and 4 in RESUME.
- `NotifyModule.swift` and `RemindersModule.swift` compile first on the CI Mac at the session's last push.
- The Swift-only subtests were not run (no `swiftc` here).

## How it was checked

- `npx tsc -b`: clean.
- `node scripts/preflight.mjs`: `PREFLIGHT_METADATA_PASS`.
- Every Gate B test, by path, in the container: pass.
