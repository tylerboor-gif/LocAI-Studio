# v6.8.8 Gate M2 — TAI recalls what is relevant, learns from typed turns, and says when recall gave up

**Status.** Built on branch `claude/zealous-lamport-joay5y`, checked on Linux only. **NOT owner-Mac acceptance.** The candidate is the branch tip named in the session report. NOT RELEASED · NOT QUALIFIED.

## Evidence

Verified by the planner from Ty's transcripts `tai-mwqup66o-2xym2p` and `tai-mwqvf338-iqttmd` and his memory export of 2026-11-21, on `c7a60b8`. Store backend `apple-nl`, model `apple-nl/sentence/en/r1`.

## Item 1: recall needs a shared word

Files: `scripts/tai-store/memory.mjs` (`search`, new `sharesContentWord` and `gateWords`), `src/utils/tai/memory/withMemory.ts` (`aboutOf`; `recallFor` and the early search send `about`), `src/utils/tai/memory/client.ts` (`memorySearch` takes `about`).

- **Cause.** Raw similarity does not separate relevant from unrelated. "What am I building above my desk?" scored the speed-check shelves memory 0.53 and the rest 0.23 to 0.26. "How long should I preheat a cast iron pan?" scored the same shelves memory 0.51. Unrelated verified calendar records scored 0.39 to 0.41. Ty's own monitors memory scored 0.33 for the monitors question. No floor separates these. The floor was score > 0.2.
- **Change.** In the store's search, ordinary recall keeps a memory only when it and the turn share at least one content word, by the store's own stemmed tokenizer (`simWords`, which drops stop words). Then it is ranked by embedding as before (score > 0.2 and the limit 12 unchanged). It applies to embedding hits, the not-yet-indexed keyword hits and the keyword fallback alike (filtered before either). Core memories keep their place at the top and obey the same check. Memories asked for by kind (`kinds`, `recent`: past conversations) are unchanged. CORR-03 (a calendar question never recalls past calendar actions, `withMemory.ts` `recallFor`) is unchanged.
- **What "the turn" is.** The query the store gets is the sentence plus the conversation's topic line (`recallTopic.ts` `recallQuery`, v6.8.7.4 D3). The check reads the sentence alone, sent as `about`. Otherwise, in Ty's check conversation, the topic line would carry "studio desk" into the cast iron question. A pointing sentence ("what about that one?", `recallTopic`'s `pointingSentence`) names nothing itself and is recalled by its topic, so it sends no `about` and is checked against the whole query.
- **Two departures from the brief, the safer reading, written as found.**
  - (a) `simWords` keeps two-letter words ("am", "do", "pm"), so "What am I building above my desk?" shared "am" with every verified record's time ("9:00 AM"). A shared word counts only when it is longer than two letters, the store's own keyword rule (`words`). No word list was added.
  - (b) `simWords`' stop words do not include "about" or "one", so the page, not the store, decides that a pointing sentence goes by its topic (`recallTopic`'s existing `pointingSentence`).
- **Test data.** Ty's export is not in the repository. The monitors memory text is word for word from the brief ("My studio monitors are Mackie Thump Pro XLs", source owner). The shelves memory is the speed check's sentence 16 as the noticer keeps it. The verified records are in `verifiedMemoryText`'s own form. A stand-in embedder reproduces the similarities measured on Ty's Mac.
- Tests: `v688.m2.tys_turns_recall_only_what_shares_a_word`, `v688.m2.the_check_reads_the_sentence_not_the_topic_line`, `v688.m2.core_obeys_the_gate_kinds_unchanged_calendar_rule_kept` (claim `v688.m2.recall_needs_a_shared_word`), in `tests/live-session/v688-gate-m2-recall.ts`.

## Item 2: typed turns count like spoken ones

Files: `src/utils/tai/memory/observer.ts`, `src/utils/tai/memory/client.ts` (`memoryCorrect` takes `sessionStartedAt`), `scripts/tai-store/memory.mjs` (`correct`).

- **Cause.** Ty's typed "Remember that my studio monitors are Mackie Thump Pro XLs" made no memory. `observer.ts` called learn, used (reinforce) and correct only on `user.final` (voice). Typed turns emit `user.typed`. Nothing typed was ever learned, reinforced or corrected.
- **Change.** The observer handles `user.typed` as it handles `user.final`: learn (explicit "remember…"), reinforce, correct. Notes mode (no model) still learns nothing (`LEARNING_MODES` unchanged).
- **Scripted runs.** Gate M's windows still apply. The speed check types through the composer: TAI's own put and reinforcement are refused by the launcher during a window, as before. New: a typed turn can now correct, so `correct` takes the conversation's start (`sessionStartedAt`, sent by the observer). A correction from a conversation that started inside a scripted window is skipped and logged ("Skipped: a scripted run"), like reinforcement. Without `sessionStartedAt` a correction is never refused (Gate M: Ty's own). This also covers spoken scripted lines in the voice probes, which could already correct before.
- **Paired devices.** The brief said "a typed turn from a paired device follows the same rules as today's spoken one from it". In the code a paired device (Remote TAI page, Ask TAI shortcut) has no spoken path into the conversation: everything it sends arrives as a typed turn (remote relay → `submitTypedTurn`, `origin/turnOrigin.ts`). So its turns are now handled like any typed turn of Ty's: learned, reinforce, correct. Before, nothing from a paired device was learned. Question for Ty below.
- Tests: `v688.m2.a_typed_turn_is_learned_reinforces_and_corrects`, `v688.m2.a_scripted_conversation_corrects_nothing` (claim `v688.m2.typed_turns_count`).

## Item 3: recall that gave up says so, and the bounds agree

Files: `src/utils/tai/memory/withMemory.ts` (`noRecall`), `src/utils/tai/sessionProtocol.ts` (`route.memory`: `basis` may be `'none'`, new `gaveUpAfterMs`), `scripts/tai-store/memory.mjs` (`QUERY_EMBED_WAIT_MS`).

- **Cause.** "What monitors do I use in the studio?" (round A) recalled nothing and `route.memory` was absent. `withMemory.ts` gives up after `MEMORY_WAIT_MS` 500 and then left `route.memory` out. The store waited up to `QUERY_EMBED_WAIT_MS` 600 for the query embedding before its keyword fallback, so the app gave up before the store's fallback could answer. Ty's store reported query wait p50 79 ms, p95 1,095 ms.
- **Change.** When recall gives up, `route.memory` is `{ recalled: 0, basis: 'none', ms: 500, ids: [], scores: [], gaveUpAfterMs: 500 }`. When recall ran and found nothing it is `{ recalled: 0, basis: 'none', ms, ids: [], scores: [] }`. Never absent when recall was attempted. A small-talk turn ("thanks") and a pointing sentence with no topic still recall nothing by rule and carry no `route.memory`, as before.
- **The two values.** The store's query-embedding wait `QUERY_EMBED_WAIT_MS` is now 350 ms (was 600). The app's wait `MEMORY_WAIT_MS` stays 500 ms. They are 150 ms apart, so a slow embedding falls back to keyword in time.
- **Found in passing, not changed.** The dispatcher runs one `memory.recall` at a time (`dispatch.ts`, A01, a protected module). When the store stalls for seconds (the Desk Lab case in Checkpoint A, 3.6 to 7.6 s), later turns' recalls queue behind it and give up too. `route.memory` now shows that (`gaveUpAfterMs`). Left for the planner.
- Tests: `v688.m2.route_memory_is_never_absent`, `v688.m2.a_slow_embedding_answers_by_keyword_inside_the_apps_wait` (claim `v688.m2.recall_says_when_it_gave_up`).

## Item 4: Ty's own memories are packed as his words

File: `src/utils/tai/memory/packer.ts` (`OWNER_FRAME`, `ownerWords`).

- **Cause.** A memory Ty added himself ("My studio monitors are Mackie Thump Pro XLs", source owner) came back from Apple as "My studio monitors are Mackie Thump Pro XLs.": it was packed as bare first-person text.
- **Change.** A memory whose source is owner is packed as `The owner told you: "…"` (both renderings), using the prompts' current word for him. Block T renames it everywhere at once. A note that already starts with "The owner" is not framed twice. The frame is counted in the line, so the compact and full budgets (`MEMORY_BUDGETS`, from the context packer) hold. The headers are unchanged. Other sources are unchanged.
- Test: `v688.m2.an_owner_memory_is_packed_as_his_words` (claim `v688.m2.owner_memories_are_his_words`).

## M2b corrective: the shared-word check reads Apple's tagger, not a word list

Files: `scripts/tai-native/Senses/LanguageModule.swift` (op `contentWords`, `nlContentWords`), `scripts/locai-tai-services.mjs` (the store's Senses client, `memoryEmbedder.contentWords`), `scripts/tai-store/memory.mjs` (`words` table, `indexWords`, `memoryParts`, `selfWords`, `turnGate`, route `/tai/memory/self-names`). To put the check in the turn record: `src/utils/tai/memory/withMemory.ts` (`gateOf`), `src/utils/tai/memory/client.ts` and `src/utils/tai/sessionProtocol.ts` (types). None of P1b's files.

- **Cause (planner-run on 5a9c4ea7).** Item 1's check was `simWords` minus `SIM_STOP` (a hand list), then longer than two letters. Through the real check: "Can you tell me about the weather?" shares "can", "about"; "What do you know about my monitors?" shares "know", "about"; "Is there anything on tonight?" shares "there"; "Would you like to hear a joke?" shares "would", "like"; "Can I get a recipe?" shares "can", "get". No list can cover English. Ty's ruling: no word lists.
- **The tagger.** LocAI Senses' language module gets op `contentWords`: for each text, the lowercased lemmas of its nouns, names (personal, place, organization; `joinNames`) and adjectives, by `NLTagger` with `.lexicalClass`, `.lemma` and `.nameType`. Verbs, pronouns, determiners, prepositions, adverbs and particles never count; that is the tagger's call. The `language` consent (on by default) covers it, as it covers `entities`.
- **Memories.** Each memory is tagged when it is written or edited, and by the index pass for the ones already stored (the same pass that embeds them, after the embeddings, yielding to live recall). Its words are stored in the new `words` table with the hash of the text they came from, so an edited memory is tagged again. A memory not tagged yet is read by item 1's word rule.
- **Only the memory's own words.** A memory TAI learned is framed by the store (`The owner said: "…"`, `The owner corrected TAI: …`; `The boss said: …` after Block T). The frame is found by its shape (a lead clause of at most six words, no quote, ending in a colon, on a `tai-learned` memory) and tagged apart. Its words never count, in any memory or turn: they are the store's words for Ty and TAI ("owner", "tai"; "boss" after Block T). Read from the store's own data, not a list.
- **Ty's and TAI's names.** Read from the store's setting `selfNames` (`/tai/memory/self-names`, GET and POST). It stays empty in this gate. Block T fills it from names LocAI already holds: the assistant's name (T's one source for the TIA rename, which also feeds the wake phrases) and Ty's name. No new field (planner's answer).
- **The turn.** It is tagged at recall on the same Senses path, in flight alongside the query embedding, inside the store's query wait (350 ms from the start of the search). A turn with no noun, name or adjective recalls nothing by similarity, and `route.memory` says `reason: 'no content words'`. `kinds`/`recent` recall is unchanged and the turn is not tagged for it.
- **When Senses can't tag** (not running, an older Senses without the op, an error, or late past the wait): item 1's word rule runs. `route.memory.gate` names the check that ran, `tagger` or `words`, and `tagFailed` says `error` or `timeout`. LocAI rebuilds LocAI Senses when its sources change (`scripts/tai-native/build.mjs`, source hash), so Ty's restart in step 1 builds the new op. The fixture Senses used in Linux CI has no `contentWords`, so there the check is `words` with `tagFailed: 'error'`.
- **Left alone in this pass.** `SIM_STOP` and `simWords` keep their other uses: the near-duplicate check, the keyword fallback, and item 1's word rule as the fallback check.
- **Known residual.** Indefinite words Apple labels nouns (anything, something…) can count as a shared word; recall still ranks by embedding. Measured on the sandbox Mac (CI run 44956741592 on 3b72b8ff: "Is there anything on tonight?" → anything, tonight). Planner's ruling: Apple's labelling is accepted, and LocAI keeps no list to drop them.
- **Tests.** `tests/live-session/v688-gate-m2b-tagger.ts` (6 checks, claims `v688.m2b.the_tagger_decides_related`, `v688.m2b.when_it_cannot_tag_the_record_says_so`) runs the store with a stand-in tagger: a small part-of-speech table for its own sentences, test data in place of NLTagger. The five leak sentences keep a memory that shares only those words out (the word rule let each one through); M2's four cases still pass; a `The boss said: …` memory is not recalled by "boss"; a name in `selfNames` alone recalls nothing; words are stored at write and re-tagged on edit; a failed or late tagger runs the word rule and says which; `route.memory` names the check and "no content words". The real tagger: `tests/live-session/tai-senses.ts` compiles `nlContentWords` and runs it on the five sentences, the monitors memory and a place name (`v688.m2b.apples_tagger_keeps_nouns_names_and_adjectives`). It needs Swift, so it is NOT RUN here and runs on the sandbox Mac.

## Not in this gate (unchanged)

`src/utils/tai/brains/`, `router/`, `persona.ts`, the Swift files, the routing decision, P1a's remark rule (`hybridBrain.ts`), `memory/thread.ts`, the Desk Lab, the Hub, the dispatcher.

## Test results

Linux container only.

- `npm run typecheck`: pass. `npm run build`: pass.
- `node scripts/boot-check.mjs` (inside the pre-push lane): BOOT CHECK PASS, 62 views visited, 0 failed.
- `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS.
- `npm run test:quick -- --pre-push`: PRE-PUSH PASS, the boot check and 203 test files (2 NOT RUN, need macOS: `tai-senses.ts`, `v686-mic.ts`). 404 files left to the push (sandbox-ci). For the milestone run it lists the same entries Gate M did (E1 `suites.ts` against `origin/main`, UNCOVERED `boot-check.mjs` and the three layout tests' `entry.tsx`). One FLAKY: `tests/hub-execution/parallel-attempts.tsx` (`v6664.a.parallel_live`, "A still live after B finished") failed once and passed on its rerun; it is Hub code, selected because it imports `HubWorkspace.tsx`, and uses nothing changed here.
- New: `tests/live-session/v688-gate-m2-recall.ts` 8/8 pass (the lane left it to the push for time; run here directly). Each claim was checked to fail with its own fix reverted: the shared-word check (3 fail), the observer's `user.typed` (1 fails), the 600 ms store wait (1 fails), the owner frame (1 fails).
- Every test that imports a changed file, run directly: live-session `tai-memory`, `tai-apple-brain`, `v6853-reissue-truth`, `v686-cloud-lanes`, `v6862-dispatch`, `v6862-gate-s-r2`, `v6862-gate-s-r3`, `v6862-gate-s-r4`, `v6862-verification`, `v6863-r3-corrections`, `v6864-gate4-carry-forward`, `v6865-live-beats-background`, `v6871-context-budget`, `v6874-checkpoint-a`, `v6874-continuity`, `v6874-prompt-layers`, `v688-gate-m-memory`, `v688-p1a-turns`, `v688-u3-turns`, `v688-u4-web`; mounted-ui `tai-memory-panel`, `v6862-capability-surfaces`, `v6873-memory-screen`, `v6874-continuity-ui`; storage-integrity `tai-memory-store`, `v6873-memory-tiers`; `scripts/tai-store/*.test.mjs` (22/22), `scripts/probe/pickup-memory.test.mjs` and `gate-m.test.mjs` (9/9). All pass.
- Not run here: Swift, anything on Ty's Mac. The sandbox CI verdict for this push had not landed when this was written.

M2b (Linux container only):

- `npm run typecheck`: pass. `node scripts/boot-check.mjs` (in the pre-push lane): BOOT CHECK PASS, 62 views, 0 failed. `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS.
- `npm run test:quick -- --pre-push`: PRE-PUSH PASS, the boot check and 203 test files (2 NOT RUN, need macOS: `tai-senses.ts`, `v686-mic.ts`); 405 left to the push (sandbox-ci).
- New: `tests/live-session/v688-gate-m2b-tagger.ts` 6/6 pass (left to the push by the lane for time; run here directly). With the tagger turned off, 5 of the 6 fail (the M2 cases still pass on the word rule, as they should); with the frame words dropped, the framing check fails.
- `tai-senses.ts`: everything that runs here passes; its three Swift checks, the new `v688.m2b.apples_tagger_keeps_nouns_names_and_adjectives` among them, are NOT RUN (no swiftc). Swift is not compiled anywhere yet; the sandbox Mac compiles it on push.
- Sandbox CI on 3b72b8ff (run 44956741592): everything passed (ci-build and native-apps-build included) except one assertion, `v688.m2b.apples_tagger_keeps_nouns_names_and_adjectives`: Apple's tagger labels "anything" a noun. Corrected expectation from that measured fact (the known residual above): "anything" left the test's `never` list; every other entry stays. The check now collects all seven sentences' outputs before asserting and puts all seven in every message and in the PASS line, because the first run stopped at sentence 3 and sentences 4 to 7 have not been seen on the real tagger yet.
- Run directly and passing: `v688-gate-m2-recall` (8/8), `v688-gate-m-memory`, `tai-memory`, `tai-apple-brain`, `v6853-reissue-truth`, `v6865-live-beats-background`, `v6871-context-budget`, `v6874-checkpoint-a`, `v6874-continuity`, `v6874-prompt-layers`, `v688-p1a-turns`, `v688-u3-turns`, `v6862-gate-s-r3`, `v6862-gate-s-r4`, `v6862-capability-contract`, `v6864-gate4-carry-forward`; storage-integrity `v6873-memory-tiers`, `tai-memory-store`; mounted-ui `tai-memory-panel`, `v6873-memory-screen`; `scripts/tai-store/*.test.mjs` with `pickup-memory` and `gate-m` (31/31).

## Ty's check (about 5 minutes, no spend, typed)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI.
2. Hub › Test Lab, Qwen + Apple Intelligence, a new conversation, typed: "Remember that my studio desk faces the window." then "What monitors do I use in the studio?" then "How long should I preheat a cast iron pan?" then "thanks". End it and export the conversation (JSON).
3. LocAI › Hub › Test Lab › TAI Activity › TAI memory: the desk line appears under What TAI remembers as something he learned.

What the export should show:

- The first turn is learned (TAI learned: `The owner said: "my studio desk faces the window"`).
- The monitors turn's `route.memory` is present with `recalled` at least 1, its `ids` including the monitors memory (the desk line can come too, it shares "studio"). If the embedding was slow, `basis` is `keyword` with fallback `query-embedding-slow`, not a give-up. The reply says the Mackie Thump Pro XLs are his.
- The cast iron turn's `route.memory` is present with `recalled` 0 (`basis` `none`). If it says `gaveUpAfterMs`, recall gave up, and that is worth reporting.
- M2b: each recalling turn's `route.memory.gate` says which check ran. `tagger` is Apple's tagger. `words` means LocAI Senses could not tag, and `tagFailed` says why; that is worth reporting.
- "thanks" is small talk, recalls nothing by rule and has no `route.memory` (as before).

## Questions for Ty

- Gate M2 item 2: turns from your paired iPhone (Remote TAI, Ask TAI) are now learned like your typed turns on the Mac. Keep that?
- Gate M2 item 1 (now only the fallback check, M2b): a word counts only when it is longer than two letters. Keep that?
