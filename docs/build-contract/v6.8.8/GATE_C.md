# v6.8.8 Gate C: TAI's settings rail, six fixes

**Status.** Built on the branch `claude/zealous-lamport-joay5y`, builder session. The commit is the branch tip, named in the session report. Checked on Linux only. This is not owner-Mac acceptance, and it is not released. The owner check at the end is still to be run.

**Scope.** How controls look and where they sit in TAI's settings rail. Every stored setting keeps its key, its values and its meaning. Not touched: Desk Lab, Senses, probes, `src/utils/hub.ts`, `HubWorkspace.tsx`, how TAI takes a turn. The plan amendment `LocAI_v6_8_8_PLAN_AMENDMENT_1_LOCKED_2026-11-20.md` was committed unchanged in this folder.

## Items 1 to 6

### 1. Apple Cloud card
- **Cause.** The shared `Segmented` (`.ui-segmented`, `flex-wrap` in `78-ui-blocks.css`) wrapped U1's three long labels onto two lines in the rail's width of about 270 px, in a style nothing around it used.
- **Fix.** A new `CapabilityCard` (`src/components/CapabilityCard.tsx`): the card surface and type sizes `CapabilitySwitch` draws, generalised with an optional control, body and note. `CapabilitySwitch.tsx` itself is unchanged: `tests/mounted-ui/tai-companion.tsx` pins it as a module with no imports, so the card copies its surface rather than sharing code with it. `Segmented` (`src/components/ui/index.tsx`) gets a `fill` prop (`.ui-segmented.is-fill`): equal parts on one line, never wrapping, in the look of the rail's LocAI Source control. `AppleCloudSettings` draws "☁ Use Apple Cloud" as a `CapabilityCard` with a filled `Segmented` and one help line for the chosen option. Labels: Off · When I ask · Automatic. Option ids and stored settings are unchanged: Off = `appleCloud` false (`autoEscalate` kept); When I ask = `appleCloud` true, `autoEscalate` false; Automatic = both true. No third control style was added.
- **Files.** `CapabilityCard.tsx` (new), `ui/index.tsx`, `78-ui-blocks.css`, `TaiCloudLanes.tsx`, `src/styles/91-v688-gate-c.css` (new, imported in `src/index.css`).
- **Test.** `v688.gatec.apple_cloud_is_a_card_with_three_short_choices`, and the layout proof at 270 px.

### 2. Conversation style is open
- **Cause.** It was a `<details>` fold (`data-tai-behavior-fold`) in `tai/TaiConversation.tsx`.
- **Fix.** Now a `<section>` with an h4 "Conversation style". The data attribute was kept so existing hooks still find it. Same control (`TaiPersonalityPanel` compact), same saved value.
- **Files.** `tai/TaiConversation.tsx`.
- **Test.** `v688.gatec.rail_style_open_minutes_gone_cards_in_order` (real Test Lab rail).

### 3. Wake phrases and time
- **Cause.** A `<details>` fold under the Ambient listening card held a plain input, the Hey Ty switch drawn as a raw checkbox over a `gp-switch` track, and a plain number input.
- **Fix.** While ambient listening is off, a second `CapabilityCard` "✎ Wake phrases and time" sits directly under the Ambient listening card (same surface, same width). It holds the shared `Toggle` "Also answer to “Hey Ty”" (aria-label still "Also wake on Hey Ty") and the two inputs as the shared `Field` (phrases full width; minutes small). `onArm` and `armedPhrases` are unchanged; the Hey Ty choice is remembered in the same key.
- **Files.** `TaiAlwaysOnPanel.tsx`.
- **Test.** `v688.gatec.wake_phrases_open_card_toggle_and_fields`.

### 4. Listening & minutes moves to Discover capabilities
- **Cause.** `TaiAppHost` handed `TaiMinutesSettings` to the rail as `minutesPanel`, and `TaiConversation` showed it in a fold (`data-tai-minutes-fold`).
- **Fix.** The `minutesPanel` prop and the fold are removed. `TaiAppHost` passes `TaiMinutesSettings` to `TaiCapabilitiesWorkspace` as `minutes`, and `TaiCapabilitiesView` shows it, open, titled "Listening & minutes", inside the existing capability row "Take minutes" (`scribe.start`, under "LocAI itself").
- **What was found.** Discover capabilities already listed minutes as a capability row ("Take minutes", `scribe.start`; also "Save minutes to a Project" and "Save to Apple Notes" rows). So the settings sit with the Take minutes row and are shown once. If that row were ever missing, they show once at the end instead. Taking minutes by voice is unchanged (it never went through this panel). Listening & minutes is shown on Discover capabilities only, not under Automations or Shelf.
- **Files.** `TaiAppHost.tsx`, `TaiCapabilitiesWorkspace.tsx`, `TaiCapabilitiesView.tsx`, `tai/TaiConversation.tsx`.
- **Test.** `v688.gatec.listening_and_minutes_with_take_minutes_once`.

### 5. Shared Toggle in place of raw checkboxes
Same stored values, same data attributes.
- Also answer to Hey Ty (`TaiAlwaysOnPanel`).
- Echo cancellation · Test (`TaiMicPill`; a CSS override keeps the toggle's own look inside the mic popover list).
- The "use the default" box on a model setting (`TaiModelSettings`; the label is the control's `nullLabel`, e.g. "Apple default", shown beside the switch).
- Polish minutes with Apple Cloud, and Also send new minutes to Apple Notes automatically (`TaiMinutes`, as `SettingRow` + `Toggle`).
- Resume the last conversation state for this profile (`tai/TaiConversation`, `SettingRow` + `Toggle`, `data-google-live-resume` kept).
- `scripts/design-rules-allowlist.json` shrank: `TaiAlwaysOnPanel` 1, `TaiMicPill` 1, `TaiMinutes` 2, `TaiModelSettings` 1 removed; `tai/TaiConversation` 3 to 2.
- **Left alone, by name.** The paid-session consent (`data-tai-consent`), the Google Live consent (`data-google-live-consent`), the non-commercial statement in `TaiRetrievalApprovals`. The six rail sections (Tools; Session usage & diagnostics; Local response metrics; Retrieval evidence; Rate source; Pricing source). The folds in `TaiTuningWorkspace`, `tai/TaiCompanion`, `TaiReliabilityCard`, `TaiSessionUsage`, `TaiTranscriptHistory`, `TaiShortcutsPanel`, `tai/TaiBehaviorEditor`. The Minutes project box in `TaiMinutes` stays a plain input (its stylesheet rule styles it as a pill; converting it was not in this gate).
- **Test.** `v688.gatec.minutes_and_default_switches_are_the_shared_toggle`, `v688.gatec.no_raw_setting_checkboxes_left_approvals_stay`.

### 6. A job of TAI's own that Ty cancels leaves Today
- **Cause.** Today (`TaiJobs`) hid only ended Hub rows (`endedHubRow`), so a job of TAI's own that Ty cancelled stayed as "Cancelled".
- **Fix.** Today also hides a job of TAI's own whose cancel reason is Ty's: `never-mind` (the Cancel button, or "never mind") or `owner-stop` (Stop). A job cancelled for another reason (its turn ended; the heavy slot was busy) is not Ty's cancel and stays with its line. That is the safer reading of "a job of TAI's own that Ty cancels". Activity history (`history = true`) still lists every one. Ty's decision of 2026-11-20 reverses U1's "stays as Cancelled".
- **Files.** `TaiJobs.tsx`.
- **Test.** `v688.gatec.ty_cancelled_own_job_leaves_today_history_keeps_it`.

## Tests

New, registered in `V688_REGRESSIONS` (`src/utils/bench/suites.ts`), claims declared in the `mounted-ui` list of `src/utils/bench/planIntent.ts`:
- `tests/mounted-ui/v688-gate-c.tsx` (7 proofs):
  1. `v688.gatec.apple_cloud_is_a_card_with_three_short_choices`
  2. `v688.gatec.rail_style_open_minutes_gone_cards_in_order` (real Test Lab rail)
  3. `v688.gatec.wake_phrases_open_card_toggle_and_fields`
  4. `v688.gatec.listening_and_minutes_with_take_minutes_once`
  5. `v688.gatec.minutes_and_default_switches_are_the_shared_toggle`
  6. `v688.gatec.no_raw_setting_checkboxes_left_approvals_stay` (source-static)
  7. `v688.gatec.ty_cancelled_own_job_leaves_today_history_keeps_it`
- `tests/mounted-ui/v688-gate-c-rail-layout.ts` (1 proof: `v688.gatec.apple_cloud_pills_on_one_line_in_the_card_at_270px_light_and_dark`). Headless Chrome through `tests/support/rail-layout/run.mjs` and `entry.tsx`, same browser rules as the desk-capture-layout test. Without Chromium it reads NOT RUN, never a pass.

Claims declared: `v688.gatec.apple_cloud_card`, `apple_cloud_one_line`, `style_open`, `wake_card`, `minutes_in_discover`, `shared_toggles`, `cancelled_leaves_today`.

The desk-capture-layout test got no row in `docs/TEST_DISPOSITION.md` or `scripts/quick-lane-data.json`, so none were added.

Changed existing tests, each only where this gate changed what it describes, none weakened:
- `tests/mounted-ui/v688-u1.tsx`: Apple Cloud labels are Off, When I ask, Automatic. In the Today proof, a job of TAI's own cancelled with never-mind now leaves Today and is checked in history (Ty's decision 2026-11-20 reverses U1's "stays as Cancelled").
- `tests/live-session/v6863-r2-corrections.tsx`: labels; wake phrases are "under Ambient listening", not "one fold away"; Hey Ty is now a switch, so "Ambient listening is the last switch" is checked with the Hey Ty switch set aside, plus a new assertion that the Hey Ty switch comes after it.
- `tests/mounted-ui/tai-always-on-panel.tsx`: Hey Ty read and flipped as the Toggle button.
- `tests/mounted-ui/tai-rail-rehome.tsx`: Hey Ty read as the Toggle (its track and On/Off word), clicked; two helpers no longer used were removed.
- `tests/mounted-ui/v6861-scribe-ui.tsx`: polish and auto-notes read as Toggles.
- `tests/live-session/v686-mic.ts`: Echo cancellation read as the Toggle (disabled and off).
- `tests/mounted-ui/v684-r1-settings.tsx`: "Resume the last conversation state" read and clicked as the Toggle (`onClick`, `aria-checked`); the two consents are still driven as checkboxes.
- `tests/mounted-ui/v6863-test-lab-nav.tsx` needed no change (`data-tai-behavior-fold` kept).

## Test results

Builder's results (Linux): see the session report. Facts so far:
- Typecheck: pass.
- Design-rules check: pass.
- All touched tests pass, except `v686-mic`'s Swift simulation `v686.e.input_choice_sim`, which reports NOT RUN (no `swiftc` in the Linux container), exactly as on the untouched tip `bbcd6612`.
- Build: pass (inside the boot check, which builds the app; typecheck pass separately).
- Boot check (`node scripts/boot-check.mjs`): BOOT CHECK PASS, 62 views visited, 0 failed.
- Pre-push lane (`npm run test:quick -- --pre-push`): PRE-PUSH PASS, the boot check and 172 test files (2 NOT RUN, needs macOS: `tai-senses.ts`, `v686-mic.ts`). 327 test files left to the push (sandbox-ci, no budget). For the milestone run: E1 `src/utils/bench/suites.ts` (planned against `origin/main`, so it also sees earlier gates' suites.ts edits; this gate only added two regression paths), UNCOVERED `scripts/boot-check.mjs`, `tests/support/desk-capture-layout/entry.tsx`, `tests/support/rail-layout/entry.tsx` (test pages, run by their layout tests).
- The first pre-push run failed three files, all fixed before the push: `tai-companion.tsx` pins `CapabilitySwitch.tsx` as a module with no imports (the card shell moved to its own file, `CapabilityCard.tsx`); `v684-r1-settings.tsx` drove the Resume checkbox (now clicks the Toggle); `gallery-radial-preview.tsx` reads an old commit this shallow clone lacked (fetched; no code change).

## Not verified

Anything on the Mac. The look was checked by rendering the rail at 270 px in headless Chrome, light and dark (pictures kept out of git). The Discover capabilities look was checked by test only, not by eye.

## Owner check

Free, about 3 minutes.
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI.
2. Hub › Test Lab › TAI's settings rail on a local model card › Use Apple Cloud: a card like Ambient listening, with Off · When I ask · Automatic on one line, showing what you had set.
3. Same rail › Ambient listening: Wake phrases and time is open under it and matches the card; "Also answer to Hey Ty" is a round toggle.
4. Same rail › Conversation style: open, no caret. Listening & minutes is gone from the rail.
5. TAI › What TAI can do › Discover capabilities: Listening & minutes is there with its settings.
6. TAI › Today › What TAI is working on: cancel a job of TAI's own. It leaves at once. TAI › Activity › Actions › Activity history still shows it.

## Questions for Ty

- (a) The Ambient listening card's own switch is still the older `CapabilitySwitch` drawing, while "Also answer to Hey Ty" under it is the shared round Toggle, so the two switches look slightly different. Convert the Ambient listening switch too? It also appears in Calm motion, Show horizon and the Hub's switches, which share that drawing.
- (b) A job cancelled because its turn ended, or refused because another heavy job was running, still shows on Today as Cancelled. Should those leave too?
