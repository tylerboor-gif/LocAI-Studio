LocAI v6.8.8.7 "Everyday", session 4 kickoff, version 1 of 12-08 13:30: the paid brain as Ty designed it, a true measurement of "deep brain first", her hands on the Mac, the countdown, and her day. Repeat this line as the first line of your first reply.

Fresh Opus builder with Sonnet sub-agents. Branch claude/inspiring-einstein-cg57ph, tip c5290f21 (PR #126; CI green on c67feb83, run 48105015111). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.7/PLAN.md, SESSION_3.md, https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S3.md, docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.7/SESSION_4.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

How the session runs
- Five gates in this order: P, M, H, C, D. One code push per gate, no skip marker, after `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests, and the Accounts and Abilities composition tests (a run failed on one in session 3). A Sonnet agent watches each run to green and fixes by cause if red. Push the next gate only after the last run has finished.
- No gate and no item may be left out, thinned or carried. Session 3 left a gate out on the planner's own wording; that permission is withdrawn. If you cannot finish, do not close the session: stop at the item you are on, push what is whole, and write in RESUME exactly where the next builder continues. "Not built" with a reason is honest; "closed" with a hole is not.
- Rule 19: code you remove takes its tests with it, in the same push.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or to Apple's cloud from the container or CI.
- Scope honesty: closing message and https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S4.md carry one row per numbered item below: built as written / built differently (how, why) / not built (why).
- Ty is not a programmer. Everything addressed to him is in plain words: no file names, function names, codes or abbreviations unless he must type them. Each question: one plain sentence, the default taken, what he would notice, a one-line example. Ask only what you cannot decide from this document.
- Your closing message repeats Ty's steps in full, one list, each command in its own code block, with minutes, private-cloud calls and dollars per step. He edits no file and types no SHA.

Standing limits
- No bolted-on patches (house rule 21): each item below names the one place a thing lives; do not add a second. No word or phrase lists to read what Ty means. No baked replies. Nothing personal leaves the Mac without his say-so. Made-up data only. Nobody but the CI VM is on Ty's Mac.
- Design: toggles and pills; no checkboxes, native dropdowns, carets or long lists; no orphaned text; no internal ids on screen; cards in a row are the same height and their text wraps the same way.
- `LIVE_DEEP_TOOLS` and `LIVE_TURN_ARRANGEMENT` keep today's values. Gate M adds Ty's own trial switch; it changes no default.

What Ty's use of session 3 showed (tip c5290f21; replay-1 receipt and export of 12-08 17:20 UTC; conversation tai-mxez84ep-gg3lgk; his screenshots)
- The Terminal window opened again and the private cloud answered. The chip read "117 of about 140 · 158 refused · Gemini 4 Hydrogen: $0.01".
- The "Deep brain first, with tools" replay did not run deep brain first: `deepFirst: 0`, `deepToolsRan: 1`, 19 of 28 right. `host.ts:126` `deepFirstReady` is false whenever the private cloud's answered count is within conversation's reserve of the limit (55%: used must be under 63 of about 140); at 97 used every turn fell back to `split`. The reserve was meant to hold checks back, not to change how she answers.
- Under `split` the same faults as before: "Who are you?" → "I'm Apple."; "I need you to remember that my sister's name is Marigold.", "Remember that my brother's name is Oswin." and "Book parking for my Chicago trip on the practice site, Central lot." → "I'm waiting." (read as a hold); "What do you have in working memory?" opened the What's waiting popover; "Can you get me a parking spot…" was searched on the web; "What is 17 times 23, plus 9?" → "391".
- The paid brain answered (Gemini 4 Hydrogen, about $0.006 a turn). Each paid turn made two paid calls (the query writer, 1.1 to 1.7 s, then the answer, 3.1 to 3.6 s) after the on-device decision (1.4 to 3.1 s): first sound about 8.8 s after his words. The private cloud pays the same double call from its allowance. The transcript's own spend block read "local-zero, $0" for a conversation that cost money.
- Four faults in the interface, Ty's words: two "Run it anyway" buttons, "neither in spots that really make sense"; the paid brain's settings sit under "Apple + Private Cloud", "which is not true"; Claude's default is Fable 5.2, not Sonnet 5.5; "the new toggles and options in the abilities tab landed kind of sloppily".

GATE P: the paid brain as Ty designed it (with session 3's L3)
- P1. "Apple + Paid Cloud" is its own card in TIA's brain list (`src/utils/tai/modelConfig.ts` `MODEL_CARDS`, :88), directly under "Apple + Private Cloud". Selecting it is the choice: the paid model answers deep turns. Its settings (provider, model, thinking or effort, output, tools) show under the list only while it is selected, as each other brain shows its parameters. The "Paid deep brain" block and its "Answers deep turns" toggle under Brains are removed (`TaiPaidDeepCard.tsx` moves; do not keep two places). "Apple + Private Cloud" shows nothing about paid models. The choice is for this run of LocAI only: after a restart the card she had before is selected.
- P2. While that card is selected, the whole side rail's accents and the chip on TIA's tab take the provider's tint (Gemini cobalt, Claude clay), not only the block under the card; another card selected, they return.
- P3. The chip on TIA's tab uses the shared top bar's own provider glyphs (the row of provider spend chips other tabs show): the private cloud's count with Apple's mark, the paid model's spend with its provider's mark. One glyph set; find it and reuse it.
- P4. Models: the latest line-up as pills (Gemini 4: Argon, Carbon, Hydrogen, Neon; Claude: Sonnet 5.5, Opus 5.5, Haiku 5.5, Fable 5.2). Hydrogen is pre-selected for Gemini and Sonnet 5.5 for Claude. Older models are not listed in this build.
- P5. What it may see lives in one place: one card, "What the paid brain may see", in Abilities › Brains and the Hub: one sentence, then one row per source (its name and a toggle; all off), and at the top one control that turns all on or all off. The toggle and paragraph session 3 put inside every source card are removed; a source's own card carries only a small tag, "Paid brain: off" or "on", that leads to that card. Every card in Abilities keeps the row's height.
- P6. Zero-egress and the paid brain agree, both ways: turning any source on turns Zero-egress off, and LocAI says so in one line where he did it; turning Zero-egress on turns every source off and they stay off when Zero-egress is turned off again. While Zero-egress is on, "Apple + Paid Cloud" cannot be selected and says why.
- P7 (L3.1). The chosen model's own tools, from its record (`brains/paidBrain.ts:30` `hostedTools`), as toggles under the card, all off; on, they are passed to the engine and a tool's cost shows in the turn's receipt. Computer-use tools are not offered.
- P8 (L3.2). The paid brain takes her turn tools (`src/utils/tai/turn/tools.ts`) as the engine's client tools, run by `turn/deepTools.ts` as the private cloud's are, under the same setting.
- P9. Money told truly: a conversation in which a paid model answered carries its spend in the transcript's own spend block and in the use page; no line says "$0" or "local" for it.
- P10. One call for a turn's search. The query writer is asked only when the routing decision marked the turn as needing fresh facts or the exchange before it holds her offer to look or a search just made; never for every deep turn. With the turn tools on, `look_up` replaces it. Report, for a made-up ten-turn conversation, the calls before and after, for the private cloud and for the paid brain.

GATE M: measure it truly, and let him try it
- M1. "Run it anyway" sits on the row of the check it overrides, beside that check's own (blocked) button, with the cost line under that row. One per check; nothing floating between rows.
- M2. `deepFirstReady` no longer reads the reserve: "deep brain first" applies whenever the deep brain can answer (the private cloud up and not limited, or a paid model selected). The reserve holds back checks only.
- M3. A replay run under an arrangement holds it for the whole run, whoever sits in the deep seat (the private cloud, or the paid model when "Apple + Paid Cloud" is selected), and the line above the button says which brain that is and what the run will cost (calls, or dollars from the model's record).
- M4. The two settings are kept per deep brain (the private cloud; a paid model), so one can go live on its own number.
- M5. Ty's trial switch. In TIA › Check-up, one toggle: "Deep brain first, with tools: try it", off, for this run of LocAI only, with one line saying what it changes. On, his own conversations run that way. It is his choice on his Mac; it changes no default, and the chip or the side rail shows that the trial is on.

GATE H: her hands on the Mac
Each is one ability declared in `src/utils/tai/capabilities/declared.ts` with its card in Abilities (the pills "Asks first" and "On her own" as the others have), run through the governed dispatcher, recorded in Activity, and offered to the deep brain as a turn tool. The launcher's bound on tools (8, `scripts/locai-pcc-service.mjs`) rises to fit them; say what `fm serve` accepted in your tests' stand-in and what Ty's run must confirm.
- H1. Open an app: by its name, through LocAI Senses (a new module on the pattern of `Senses/ShortcutsModule.swift`). She opens; she does not quit, hide or close.
- H2. Play, pause, next and previous in Music, TV and Spotify, through each app's own scripting, on the pattern of `Senses/MailModule.swift`'s script runner (move that runner to Shared as one runner; do not write a second). macOS asks Ty once per app; `Senses/Info.plist:18` names Mail only and is rewritten to say what she does in each. Nothing else in those apps.
- H3. A shortcut by what he asked for: his approved shortcuts (`ownerShortcuts.ts`) reach the deep brain as a tool with their names and his "Run freely" or "Ask first" choice, so "turn the Yurt lights on" runs the shortcut he named for it. No new approval path.
- H4. Which calendars she reads. `Senses/CalendarModule.swift:116` reads every calendar in the Mac's Calendar app. A new read lists them (name and account); the "Read your calendar" card shows them as pills as the Reminders card shows lists; all on until he turns one off; a calendar turned off is never read, by her or for the brief.

GATE C: the countdown
- C1. "Set a timer for ten minutes" (a turn tool, `set_timer`, with an optional label; also "cancel the timer", "how long is left"). Timers are held by the launcher (they survive a reload), up to five.
- C2. One visual for anything counting down, on her stage and on Mini TIA: the horizon's outer rim drains over the timer's length, and a pill on the stage (as the "5 ideas" pill sits) reads the label and the time left, with a way to cancel. With more than one, the rim follows the soonest and each has its pill. `standing/dueClock.ts`'s ten-minute mark for an event or a reminder shows the same pill, so "due in 8 minutes" and a timer look alike.
- C3. At zero: a short sound, her spoken line through `standing/speakUp.ts` as something Ty set (it waits for him or her to finish, as a Say does), and the native notification as the backup when the page is closed, as the due clock does. Quiet hours do not silence a timer he set; say so in the setting's line.
- C4. Today lists running timers.

GATE D: her day
- D1. The brief at LocAI's start. Where the new-model line is offered now (`standing/live.ts`, about :211), once per start and only when something was missed, she says a brief of at most about 20 seconds: reminders and Says that came due while LocAI was closed, what is next on today's calendar, how many things are waiting, and any new model (the separate new-model line folds into it). Gathered by the host as `triggers/brief.ts` gathers the morning brief; written on device; nothing in it enters a conversation's transcript.
- D2. Quiet hours are one setting he can see (it exists in `standing/speakUp.ts` and `TaiAllowed.tsx`: make it plain where it is, and show a default of 10 pm to 8 am if he has set none). During quiet hours the brief is not spoken: Mini TIA shows it in her dialog (`src/components/tai/TaiMiniConversation.tsx`).
- D3. "Hey TIA". A toggle in TIA › Voice: "Listen for 'Hey TIA' while LocAI is open". On (after his one yes, kept as a standing consent), ambient listening (`src/utils/tai/ambient/ambient.ts`) is armed at start and stays armed while LocAI is open, instead of 30 minutes at a time; the microphone's state on screen stays true; everything not addressed to her is dropped in LocAI Voice as today. Off, today's behaviour.

Ty's steps to write in RESUME (plain words; about 20 minutes in the first sitting, about $0.30; the last step later)
1. Get the new code and restart (3 min). The Mac will ask once for permission the first time she touches Music, TV or Spotify.
2. Look (3 min): select "Apple + Paid Cloud"; the side rail and chip change colour; Claude shows Sonnet 5.5; the tools sit under the card; Abilities has one "What the paid brain may see" card; "Run it anyway" sits beside its button.
3. The replay on the paid brain (9 min; about $0.30; no private-cloud calls): with "Apple + Paid Cloud" selected, TIA › Check-up › Conversation replay › "Deep brain first, with tools". Export.
4. Try her (5 min): turn on "Deep brain first, with tools: try it" and say: "Who are you?", "Set a timer for one minute.", "Open Music and play something.", "Remember that my favourite tea is oolong.", and one of your Home shortcuts by what it does. Export the conversation.
5. Quit and start LocAI again; listen for the brief.
6. Later, when the chip reads under 60: the same replay with "Apple + Private Cloud" selected (8 min; about 28 calls). Export. Then the stage (1 min; no calls):
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.
