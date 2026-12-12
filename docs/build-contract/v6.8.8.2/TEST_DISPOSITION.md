# v6.8.8.2: its rule-19 lines (moved from docs/TEST_DISPOSITION.md)

Moved word for word and in order in v6.8.8.8 session 7B from [docs/TEST_DISPOSITION.md](../../TEST_DISPOSITION.md) (house rule 11; the page's 512 KB limit). The table's rules and the current builds' lines stay there.

## v6.8.8.2 Gate B: protected privacy tests rewritten on Ty's own ruling (11-24)

Ty, PLAN.md "Decisions already made": "PCC may read all of Ty's private sources (Mail, Calendar, Contacts, Reminders, Notes, Spotlight results, desk and screen descriptions) … This applies to the Apple Cloud lane only, never MacGPT and never any Hub or Roundtable provider." Each test below kept its guard and now applies it to MacGPT; each also checks that Apple's private cloud may carry the source. Nothing was deleted.

| Test | Was | Now |
|---|---|---|
| `tests/live-session/v6864-mail-containment.ts` | A Mail-derived turn never reached either cloud lane. | **Rewritten:** never MacGPT (with the one-line notice); Apple's private cloud may carry it, with no notice. |
| `tests/live-session/v6865-privacy-follows-data.ts` | The Mail sentinel never left the Mac, through either lane, including after a summary. | **Rewritten:** never MacGPT (summary withheld too); the Apple Cloud lane carries it. |
| `tests/live-session/v6873-conversation.ts` | Automatic escalation withheld the Mail turn. | **Rewritten:** the Apple Cloud lane carries it; MacGPT is covered in `v6882-gate-b.ts`. |
| `tests/live-session/v6865-keep-ready.ts` | Qwen launched in Qwen + Apple. | **Kept** for Qwen in the deep seat; a new case: with the private cloud in the seat, Qwen is not launched (B4). |
| `tests/live-session/v6863-r2-corrections.tsx` | Check readiness launched Qwen in Qwen + Apple. | **Kept** for Qwen in the deep seat (its stand-in says so); the private-cloud case is in `v6865-keep-ready.ts`. |

## v6.8.8.2 after Gate B: tests rewritten on Ty's own rulings (11-25)

Ty's 11-25 note: B9 "Retire the 'TAI Cloud' Shortcut from the turn path, and retire the three-way Apple Cloud switch … One control: 'Deep brain: Private cloud · Qwen'"; B10 her persona says she is his assistant across his Mac, accounts and day; F4 "let the typed decision's fresh-information call decide"; E2 her action line moves into Mini TIA's bubble. Each test kept its guard where the promise still stands; nothing was deleted.

| Test | Was | Now |
|---|---|---|
| `tests/live-session/v6863-r2-corrections.tsx` | The Qwen + Apple card showed the three-way Apple Cloud choice above Ambient listening. | **Rewritten (B9):** the card shows Deep brain and Ambient listening, and no second Apple Cloud control. Its privacy and readiness cases are unchanged. |
| `tests/live-session/v6862-persona-truth.ts` | The identity sentence "the conversational voice of LocAI". | **Rewritten (B10):** "his assistant across his Mac, accounts and day"; every other persona guard unchanged. |
| `tests/live-session/v688-p1b-turns.ts` | A hand-up on a turn the decision called not fresh was looked up. | **Rewritten (F4):** no lookup; the hand-up word is never shown and the deep seat is asked again; a fresh turn's hand-up is still looked up. 6C (K1): rewritten: the live fresh wording is `trained`, the measured text alone; `asked` stays a defined wording pinned to its text and sentence; `ROUTER_VERSION` 10. |
| `tests/mounted-ui/v688-u1.tsx`, `tests/mounted-ui/v688-gate-c.tsx`, `tests/mounted-ui/v688-gate-c-rail-layout.ts` | The three-way Apple Cloud card; the doing line under the Mini orb. | **Rewritten (B9, E2):** the section points to Deep brain (and the saved choice migrates); the action line is the bubble's. |
| `tests/live-session/tai-qwen-vision.ts` | The look route said only Qwen can see. | **Rewritten (B6):** pictures go to the deep seat (the private cloud when it takes them, else Apple on device; Qwen when chosen). |
| `tests/live-session/v688-u4-web.ts` | The deep seat's hand-up was looked up whatever the decision said. | **Rewritten (F4):** looked up when the decision made no fresh call; not offered and not looked up when it said not fresh; Apple's own hand-up unchanged. |
| `tests/mounted-ui/v6874-allowed.tsx` | "Apple's private cloud" was a switch in What TIA may do without asking. | **Rewritten (B9):** the row points to Deep brain and follows it; the desk row is unchanged. |
| `tests/live-session/v687-local-brain.ts`, `tests/live-session/v688-gate-a-turns.ts` | The look reason "only Qwen can see"; the Swift identity-case line. | **Rewritten (B6, B10):** the deep seat looks; the private cloud's identity cases use the deep seat's system text. |

## v6.8.8.2 after the 31d8c065 check: tests rewritten on Ty's own rulings (11-25, late)

Ty's note: R4 "Speak the camera list naturally ('the eMeet webcam, your iPhone, or Desk View?'). Do not read out 'first: …; second: …' and device model numbers", and "While a 'which camera?' question is pending, his reply goes to the look reader … even with noise around it." Each test keeps its guard (one capture of the chosen camera, nothing captured on an unclear answer, fail-closed lapses); only the wording and the routing of a pending choice changed. Nothing was deleted.

| Test | Was | Now |
|---|---|---|
| `tests/live-session/v6853-look-choice-recovery.ts` | The ask read "Which camera should I look at? first: eMeet C960; second: iPhone Camera."; an unrelated request ended the choice in routing. | **Rewritten (R4):** "Which camera: the eMeet camera or your iPhone?"; the clarification ends "Or say cancel."; an unrelated request goes to the look reader, which ends the choice (a new look request still ends it in routing). |
| `tests/live-session/v6853-direct-look.ts` | "Which screen should I look at? first: Studio Display; second: Built-in Retina Display". | **Rewritten (R4):** "Which screen: the Studio Display or the Built-in Retina Display?". |
| `tests/live-session/v686-iphone-senses.ts` | "Your iPhone's camera or its screen? first: …; second: …". | **Rewritten (R4):** "Your iPhone's camera, Desk View, or its screen in iPhone Mirroring?". |

## v6.8.8.2 Gate E UI notes (U1–U5): tests rewritten on Ty's own rulings (11-25, late)

Ty's U4 ruling: "The bubble opens that extension, not the ideas. Ideas stay on the pill and its popover." (the bubble opens Mini TIA's composer conversation; the popover holds only the open items), and U5: the hybrid card names its deep seat ("Apple + Private Cloud" while Deep brain is the private cloud, "Qwen + Apple" only with Qwen). Each test keeps its other guards; nothing was deleted. New cases are in `tests/mounted-ui/v6882-ui-notes.tsx`.

| Test | Was | Now |
|---|---|---|
| `tests/mounted-ui/v6882-gate-e-delivery.tsx` (`v6882.e2.drawer_items_undo_later_dismiss_transcript`) | The drawer held the open items with this conversation's transcript below them. | **Rewritten (U4):** the bubble click opens the conversation, not the drawer; the popover holds the open items and no transcript or live view. Why, Later, Undo and click-away are unchanged. |
| `tests/mounted-ui/tai-model-cards.tsx` (`v6852.c1.cards_replace_the_dropdown_with_truthful_per_model_controls`) | The hybrid card read "Qwen + Apple" whatever Deep brain was. | **Rewritten (U5):** with Deep brain on the private cloud (the default) the card reads "Apple + Private Cloud" and not "Qwen + Apple". The card order and the rest are unchanged. |
| `tests/mounted-ui/tai-companion.tsx` (`v681.tai.contained_no_authority`) | The TAI module's import allowlist. | **Extended (U3, U4):** two TAI-internal modules are allowed, `./deliveryBus` (plain state, imports nothing) and `./TaiMiniConversation` (a view of React and sessionProtocol only); both are checked by new asserts in the same test. Every other guard (no transport, ledger, navigation, Hub or Governor import) is unchanged. |
| `tests/mounted-ui/tai-vision-evidence.tsx` (`v6851.c.one_camera_look_inspected_confirmed_answered_and_graded`) | The capture call's exact body; the read-only sources line said "Where TAI looks". | **Rewritten (R1):** the capture names the brain that looks (`for: 'qwen'` for the Qwen responder). The sources line reads "Where TIA looks" (the v6.8.8 rename; this assertion was not reached while the earlier one failed). |
| `tests/live-session/v6874-floor.ts` (`v6874.k1.words_after_reply_began_are_a_new_turn`, `v688.u2.words_after_reply_began_say_which_turn_they_continue`) | Words after her reply began were always a turn of their own. | **Rewritten (R6, Ty: "A late result that continues the open or just-answered turn within the settle window joins it before any answer"):** those cases now arrive after LocAI Voice's late-final window (`LATE_JOIN_MS`, clock skew in the test) and keep their promise; new `v6882.r6.a_continuation_inside_the_window_joins_its_turn` proves the join inside it. The "LocAI acted on the first words" case is unchanged. (The sandbox CI on `e68f70ab`, run 45720983347, failed on these two.) |

## v6.8.8.2 Gate D (D4–D7): tests updated (11-25, late)

PLAN D4: "Recall and the note reach a turn only when they fit its topic … This replaces 'every note line on every turn'." The promise kept: the conversation's note is the one stored note, never another.

| Test | Was | Now |
|---|---|---|
| `tests/live-session/v6874-continuity.ts` (`v6874.d3.thread_within_four_hours_continues_with_restrictions`) | Every turn got the whole note; the first turn record's `noteChars` equalled what was sent. | **Rewritten (D4):** later turns get lines of the same stored note (those that fit the turn; `noteFit` on the route); `noteChars` is the note the conversation started with. |
