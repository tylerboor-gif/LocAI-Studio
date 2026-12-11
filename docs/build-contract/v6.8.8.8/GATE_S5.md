# v6.8.8.8, session 5: her commands proven at the request, and the on-device read given a fair test

Base: `0a94d4ad` (session 4's tip; its code tip `6409381f` green). Branch `claude/keen-faraday-rs7esi`. Kickoff [SESSION_5](SESSION_5.md) (version 2 of 12-11 17:10). Built and checked on Linux; nothing here is owner-Mac acceptance. `package.json` stays 6.8.8.7; no pull request is open. The on-device command read stays off in the app.

## Commits and CI

| Gate | Commit | CI |
|---|---|---|
| H | (this push) | recorded by the next push |

Before each push (rule 20): `npx tsc -b`; `node scripts/preflight.mjs`; the new and edited tests. The quick lane was never run in the container.

## Gate H: what LocAI did reaches the deep brain, proven at the request

### H1: the cause, found before the fix

A turn whose record is a Mac command the deep brain ran (`route.host` `{kind: 'status', whole: true}`, `route.macCommand.steps`, `answeredBy` none) was followed from the session's history to the body each engine is sent.

- The session's turns hold it whole (`sessionController.ts` `getConversation` returns `session.turns`; the reducer merges the route, `sessionProtocol.ts` `response.route`).
- The responder chain built in `host.ts` wraps every brain in `withTriggerNotices` (`triggers/nextConversation.ts`), outside the hybrid brain, the deep seat and both deep brains' responders.
- **Lost there.** For every turn with no notice due, that wrapper handed the inner responder `hostText.modelHistory(context.history)`, plus its own `presentedTexts` prefix strip. `modelHistory` renders a history for a model: it leaves out every assistant turn whose text is wholly LocAI's line. A Mac command the deep brain ran is exactly such a turn (`mac/commands.ts` `say`), so it never reached `turn/deepHistory.ts`, the one place that writes it as her earlier call with its result. With every one of his turns a command, the request carried his sentences only. That matches the receipts: `messages` equal to `userTurns`, `assistantTurns` 0, `historyChars` the sum of his sentences.
- The same path serves the private cloud (`qwenResponder.ts` transport `pcc`) and the paid model (transport `paid`, then `brains/paidBrain.ts` `paidGenerate`), so both lost it. Session 4's proof rendered the history with `qwenHistory` directly, and the `mac-history` probe does the same, so neither passed through the wrapper. That is why both were green while the app sent nothing of hers.

### Items

A missing row reads as not built.

| Item | Status |
|---|---|
| H1 | done; the cause is above. |
| H2 | built as written, at the cause. `withTriggerNotices` hands the inner responder the history whole, minus only its own notices, which it knows by its own record (`NOTICE_REASON`, the `route.reason` it writes). `presentedTexts` is gone. A reminder said before her answer keeps its mark (`leadChars`), and every reader cuts it through `modelTurn`, so it is cut once. Rendering a history for a model is each reader's own work: `deepHistory.ts`, Apple's catch-up and the exchange readers through `appleBrain.deliveredText`, the cloud prompt, the carried thread. The readers that now newly see a LocAI-only reply read it as empty text, and empty lines are already skipped (`router/conversation.ts` `earlierLinesFor`, `intents.ts` `boundedExchange`). Claude and the private cloud get each earlier deed as session 4's X1 wrote it (her call and its result, then the line he heard); Gemini gets the plain line; her own spoken answers go as before. |
| H3 | built as written. `tests/live-session/v6888-s5-gate-h.ts` drives a made-up conversation through the app's real turn path, `withTriggerNotices` → `createHybridBrain` (deep brain first) → `createDeepSeat` → `createQwenResponder` (transports `pcc` and `paid`) → `paidGenerate`'s engine seam / the private cloud's fetch seam. The turns are: a 30-second timer set, the time left, a cancel, a named play, a pause, then a new request. `runMacCommands` is the real one, behind a stub dispatch. The session is built by `reduceTaiSession` itself from the events a reply emits; nothing is merged by hand. The proofs assert on the body each engine was handed on the sixth turn. **Claude:** his five sentences, each followed by her `tool_use` of the full list's own tool, a `tool_result` of LocAI's line, and that line; then his sixth (5 and 5). **Gemini:** each deed as the plain line in a model turn, with no function-call part. **The private cloud's short list:** five `on_this_mac` calls with LocAI's lines as results, ending with his sixth. **H4:** the receipt kept on the turn counts 5 of his turns, 5 calls, 5 results and 10 of hers. **Self-test:** with the old wrapper put back, the Claude body has no `tool_use` and no assistant turn, and the shared check throws on it. Put back in the source by hand once, 5 of the 6 proofs failed; the file was restored byte for byte. |
| H4 | built as written. The receipt's `history` (`qwenResponder.ts`; type in `sessionProtocol.ts`) gains `calls` (her earlier tool calls the request carried) and `results` (their result messages), beside `userTurns` and `assistantTurns`, counted from the messages sent after every bound. |
| H5 | built as written. `docs/HOUSE_RULES.md`, under rule 22: a claim about what a model is sent is proven on the request body at the engine's seam, never on the function that renders a part of it. This fault is named under it. |
| H6 | built as written. `turn/tools.ts`: `open_app` says it opens an app and nothing more, and that a page or a search, in a browser he names or his own, is `open_in_browser` alone. `open_in_browser` says naming the browser to open it and look something up in it is one call, never `open_app` as well, and that a search's words are only what he wants found, never the engine's name or his word for searching. `on_this_mac`'s `open_app` and `browser` lines say the same. `TURN_TOOLS_RULE` gains one sentence: opening a browser to search or visit a page in it is one call, `open_in_browser`. No sentence from the samples, the replay or his conversations is in any of it (tested). |
| H7 | built as written. `on_this_mac` gains an optional `what_is` (artist, album, song, playlist or unsure). `mac/macCommand.ts` `commandToolCall` keeps it when writing a named play as `on_this_mac` (it dropped it before). |
| H8 | built, with a difference. **The median:** `pccRead` (`scripts/probe/probes/replay-readers-lib.mjs`) stopped the clock when the launcher's headers came back, and `/tai/pcc/chat` streams its answer, so its headers come at once. The clock now stops when the whole answer has been read. This corrects every private-cloud list's median in that step, not only `mac-history`'s. **The sentences, kickoff difference:** `mh4` was already a search in a named browser said as one sentence ("Open Firefox and search for …"), and `mh7` was already an app that is not a browser ("Open Calendar."). So, to test what H6 fixes, `mh4` is now a search in a named browser with the engine said as his verb ("In Safari, google the opening hours of the corner bakery."), judged on its browser and its words: they must hold "bakery" and hold neither "google" nor "safari". `mh7` is now an app with a two-word name ("Open System Settings."). A browser that is also opened as an app counts as an unwanted command. Still 8 calls. |

**Found by H3 and fixed at its cause, in this gate.** On a paid turn LocAI says "<model> is answering." first (its own status lead, `deepSeat.ts`), then the Mac command's line makes the turn wholly LocAI's. `hostText.ts` `hostPart` took the whole text as the deed, so the next request gave the paid model LocAI's status line as her own line. The deed is now the text after that lead. The proof `v6888.s5.h2.no_assistant_or_model_turn_handed_to_an_engine_on_turn_6_carries_the_paid_models_is_answering_line` holds it.

### Tests (rule 19 and new)

- Rewritten, pinned to the old behaviour: `tests/live-session/v6886-s2-gate-b-bridge.ts` (two proofs that pinned the wrapper's stripping; they now assert the history arrives whole and the reader cuts the lead once), `v6888-s4-gate-x.ts` (a named play under `on_this_mac` now keeps what it is), `v6888-s2-short-list.ts` (`on_this_mac`'s properties gain `what_is`), `scripts/probe/replay-pcc-history.test.mjs` (`mh4`, `mh7`).
- New: `tests/live-session/v6888-s5-gate-h.ts` (H3, H4, the lead), `tests/live-session/v6888-s5-gate-h-parts.ts` (H2: the wrapper's history; H7; H6: the lists' bound and no sample sentence in any tool text), and in `replay-pcc-history.test.mjs` the H8 timing and `mh4`/`mh7` judging proofs.
