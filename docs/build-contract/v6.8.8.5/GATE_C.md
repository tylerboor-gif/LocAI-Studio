# Gate C: TIA runs the intake

## Findings and what was built

Built `b062d48a`. CI: run 47168451415 on `b062d48a`: green (sandbox-ci VALID, 14 probes pass, quick lane 249 of 249). Nothing verified on Ty's Mac. The map below was written before any change and is kept as it was.

### C1. Her fact gathering (Ty, 12-02, gemini-4-neon: "$3" and "$15" gave no price, four facts "no page loaded")

Causes found:

- Google's model docs now redirect from ai.google.dev to client-rendered pages on aistudio.google.com. LocAI Browser's reader does not wait for a page to render, so it read 0 characters and the page was dropped.
- A page reached by that redirect was not on the provider's site (its address is Google's other host), so every price read from it was refused as "not the provider's own site".
- A model answers a price as "$3.00 / 1M tokens". The "1M" is a number too, and the number check failed when the unit stood in the table's header and not in the passage.
- A price answered as two amounts ("$3 / $15") broke the one-price rule.
- Every reason was swallowed: a dropped fact read only "unknown after looking".
- The ranker kept only passages holding half the question's words, and a feature page's code samples filled the pool, so the one line that answers never reached her.

Fixes:

- A thin page is asked for its text form (`Accept: text/markdown`) and read as the reader would (`textForm.markdownToReaderText`: tables one sentence per row with heading and tab; badge labels; capability cards one line).
- A page reached by redirect from the provider's site is the provider's page (`requestedUrl`). A price is checked by its amount, not its unit. With several amounts, the row or clause naming this price decides. An amount must stand on the passage as a price. The provider's known price page is read first; its own sites are searched first.
- Every fact she could not find says why. A group that loaded no page is read once more. Her card says what she is searching for and which pages she is reading.
- Each fact is ranked by its question and by its name as pages write it (`packetFieldWords`); every page read puts its best passage in front.

Outcome on the recorded gemini-4-neon pages (from 12-03; the test reads them from `tests/**/fixtures/gemini-4-neon`):

- modalities in: Text, Image, Video, Audio, PDF; out: Text
- context 1048576; max output 65536
- reasoning levels low, medium, high, xhigh; default high
- temperature: the server ignores in-range custom values
- function calling: yes; structured output: yes
- prices $3.00 input, $15.00 output, cached $0.15, offered for Ty to confirm (never written as known)
- unknown, each with its why: thinking, tools.hosted, transport.restrictions, pricing.tools, lifecycle.aliases, lifecycle.deprecation

### C2. She notices new models and starts their intake

She says once per model when a provider lists a new chat model (speak-up kind `new-model`, under "Important"). A Hub start naming a detected model is its intake: built by `integrationJob` and started as "Integrate N with the Hub" starts it (`taiIntake.ts`).

### C3. Astra's three (T6, T7, T8)

- T6: an unsettled turn never acts on the Hub; one start per turn.
- T7: the job and the question Ty names win (a spoken job number lands on that job; an answer goes to the question he names, not the oldest).
- T8: her status covers every open Hub job, Ty's too, and a held job says what the Hub says.

### Tests

New: `v6885-s3-gate-c1-neon-pages` (the recorded pages), `v6885-s3-gate-c23`, and text-form cases in `scripts/tai-native/browser-web.test.mjs`. Each fails on `46997b6c` (before Gate C). Rule-19 rewrites (`tests/hub-execution/v6875-gate8.ts`, `v688-gate0b.ts`, and others) are listed in [TEST_DISPOSITION](../../TEST_DISPOSITION.md).

### Residual risks

- A Batch or Flex tab row could be picked for a price. Ty confirms every price.
- The recorded pages are from 12-03; Google can change them.
- Chrome-only facts are not exercised.

---

## Map (written before any change)

Read-only map of the code as it stands on this branch. No code was changed. Every claim has file:line. Where I did not find something I say "not found". Causes in C1(b) are ranked by the evidence in code; none is proven from a receipt (there is no log of why a field was dropped on the card, see C1(a) item 8).

### C1. Fact gathering ("Ask TIA to gather the facts")

**(a) The path, button to result**

1. The button is `data-tia-packet-ask` in `src/components/NewModelsSpace.tsx:86`. It calls `requestPacketRun` (`NewModelsSpace.tsx:81`), which only leaves a request: `src/utils/tai/analyst/runs.ts:25-28`. It throws "TIA is not ready in this window yet" when no runner is registered (`runs.ts:26`).
2. TIA's host registers the runner: `src/components/TaiAppHost.tsx:220`, which calls `preparePacketFor(target, { requestedBy: 'owner-intent' })` (`src/utils/tai/analyst/live.ts:102`).
3. `preparePacketFor` sets the run to "running / Starting" (`live.ts:106`), makes the packet record (`live.ts:109`), takes the provider's own sites (`live.ts:110`, `modelDiscovery.ts:523-528`) and calls `lookInto` (`live.ts:111`, `lookInto.ts:20`), which is `preparePacket` (`packet.ts:109`).
4. Web pages switch off: `packet.ts:111` returns `webOff` and nothing is read.
5. Pages are chosen per group, not per field. `PACKET_LOOKUPS` (`packet.ts:52-58`) has five searches. The query is `"<display name or id> <words>"` (`packet.ts:122`):
   - limits: "context window max output tokens modalities" -> modalities.input, modalities.output, limits.context, limits.maxOutput
   - reasoning: "reasoning effort thinking temperature" -> 4 fields
   - tools: "function calling structured outputs tools API" -> 4 fields
   - pricing: "API pricing per million tokens" -> the 4 price fields
   - lifecycle: "model aliases snapshot deprecation" -> 2 fields
   A group is skipped when none of its fields still need a look (`packet.ts:114`). A fact Ty entered or confirmed is not looked up again (`packet.ts:113`).
6. Search and load (`live.ts:77-88`): `web.search` through the one dispatcher (`live.ts:79`) to the launcher (`src/utils/tai/nativeClient.ts:259`, `scripts/tai-native/browser-web.mjs:64-86`). Engines in order: DuckDuckGo, Brave, Bing, Google (`browser-web.mjs:24`); up to 8 results (`browser-web.mjs:25`). Results on the provider's own sites are put first (`live.ts:83`), then the top three are read with `web.fetch` (`live.ts:84`, `browser-web.mjs:109-135`): three hidden readers at once, one 20-second budget, 60,000 characters each (`browser-web.mjs:25`). A page with 0 characters is dropped (`live.ts:85`). So: one search and at most three pages per group, shared by every field in the group. Provider pages are preferred by ordering only; if none is in the top 8 results none is read.
7. Page text: LocAI Browser's hidden reader (`scripts/tai-native/Browser/BrowserReader.swift`). It reads when `document.readyState` is "complete", or after "interactive" has held 1.5 s (`BrowserReader.swift:108-123`); it does not wait for a client-side app to render. `extract.js:8` drops elements that are `hidden`, `aria-hidden="true"`, or landmarks (navigation, banner, contentinfo, complementary). Tables become one sentence per row (`extract.js:51-75`, `src/utils/tai/browser/webTables.ts:27`).
8. Ranking per field (`packet.ts:130`, `live.ts:89-94`): `rankWebPassages` (`src/utils/tai/browser/webLookup.ts:134`) splits pages into 800-character passages, ranks by words (plus embeddings when the launcher answers within 1.5 s, `webLookup.ts:119-125`), asked `"<name> <field question>"` (questions: `src/utils/researchFindings.ts:80-99`). It is asked for 12 but stops adding passages past 2,800 characters in all (`webLookup.ts:57,135,150-153`), so about 3 or 4 passages per field. If any passage is from the provider's sites only those are offered (`packet.ts:131-132`).
9. Extraction by a model (`packet.ts:142`, `fieldQuestion` `packet.ts:72-75`): Apple's on-device model, one typed question per field, temperature 0, 30 s limit (`live.ts:30-37`). Prompt = `PACKET_INSTRUCTIONS` (`packet.ts:62`) + passages as `[W1]`.. + "The model: ..." + "The fact: ...". Answer: `value` (string, or yes/no enum for the two yes-no fields) and `source` (a label or `not_found`) (`packet.ts:63-70`). No regex pulls a value from a page; regexes only check the answer.
10. Checks, in order, each ending in "unknown after looking" (`drop()` at `packet.ts:134-138`, writes `unknownFact`, `packet.ts:104-107`):
    - no passages: `packet.ts:140`
    - the ask failed or timed out: `packet.ts:143`
    - `not_found` or an empty/"unknown" value: `packet.ts:145`
    - value does not fit its field type, `fitsPacketField` (`packet.ts:146`, `modelDiscovery.ts:496-508`). A price must hold exactly one money amount with a sign (`modelDiscovery.ts:493,502`).
    - cited label offered, and every number in the value is in the cited passage: `verify.ts:28-37`, `webTables.ts:84-87`
    - the number sits in a line naming this model, or the page names it: `packet.ts:88-95,150`
    - a price must be on a provider site, else drop `not-provider-page`: `packet.ts:155`
    - a price that passes is stored only as a candidate, "waiting for you to confirm": `packet.ts:156-161`
11. Two different words on the card (`NewModelsSpace.tsx:63-70`): "unknown after looking · pages read: ..." when the fact has `pagesRead`, and "unknown after looking · no page loaded" when `pagesRead` is empty (`NewModelsSpace.tsx:69`). `pagesRead` is empty only when the group's search returned no readable page (`packet.ts:122-124,106`).
12. The card does not show why a field was dropped. The reason is in `fact.source` (`packet.ts:106`) and the drop code is in the run's in-memory result (`packet.ts:137`, `PacketRun.result`, `runs.ts:4`); `PacketFactLine` renders neither (`NewModelsSpace.tsx:63-70`). I found no log of it. This is why the cause on 12-02 cannot be read off the screen.

**(b) Most likely causes, with lines**

Four facts with "no page loaded" (input kinds, output kinds, context window, longest reply):
- These are exactly the four fields of the first group, `limits` (`packet.ts:53`). So one search or one fetch came back empty, not four field lookups. The other four groups loaded pages. It is not a field-id mismatch (see (c)).
- Where one empty result comes from, all swallowed with no reason kept: `live.ts:80-81` (search did not run, was refused, `ok` false, or no results; the dispatcher status and the engine attempts are thrown away), `live.ts:85` (every fetched page failed or had 0 characters), `packet.ts:122` (`.catch(() => [])` hides any thrown error). The first search of a run is the cold one; `nativeClient.ts:239-240` says LocAI Browser quits after a minute unused. I did not find a retry on an empty first group. Cold start or a single blocked engine are candidates; I cannot tell which from code.

Price facts "unknown after looking" with three pages read, although the pages say "$3" and "$15":
1. Most likely (display, not extraction): a price that is found is stored as a candidate (`packet.ts:156-161`), and the card shows it only when `unconfirmedPrices` keeps it (`NewModelsSpace.tsx:76,67`; `modelDiscovery.ts:465,538-540` `candidateKept`: fits the field AND page is on `providerSites(provider, model)` at render time). A candidate that fails either check falls through to the "unknown after looking · pages read" line (`NewModelsSpace.tsx:69`), the same words as "not found". `providerSites` for Gemini is built only from `generativelanguage.googleapis.com` and `ai.google.dev` (`providerConsole.ts:24`, `pricingProvenance.ts:57`) -> `googleapis.com`, `google.dev`, plus the list endpoint when recorded (`modelDiscovery.ts:523-528`). A price on any other Google host (`cloud.google.com`, `deepmind.google`, `blog.google`) is dropped as `not-provider-page` (`packet.ts:155`). `siteOf` keeps the last two labels only (`modelDiscovery.ts:515-521`).
2. A pricing table with two amounts in the model's answer ("$3 / $15", or two tiers) is dropped by the one-price rule `moneyAmounts` `signs === 1` (`modelDiscovery.ts:493,502`) at `packet.ts:146` ("not-its-type"). The question asks for one price but a row has input and output side by side (`researchFindings.ts:93-94`).
3. The pricing group's passages are few: about 3 passages of 800 characters (`webLookup.ts:57,150-153`), from pages truncated at 60,000 characters (`browser-web.mjs:25`). A price table ranked below them is never offered, giving `not_found` (`packet.ts:145`).
4. Client-rendered or tabbed pricing pages: the reader does not wait for hydration (`BrowserReader.swift:108-123`) and skips `hidden` / `aria-hidden` elements (`extract.js:8`), which is how tab panels and collapsed sections are marked. The page then loads (three pages "read") but holds no price text.
5. Ruled out by reading the code: a regex wanting "$3.00". `numbersIn` strips the sign and trailing zeros ("$3", "$3.00" and "3.0" compare equal, `webTables.ts:51-58,72-81`). "per million" wording does not break the number check (words are not numbers); "$3 / 1M tokens" would add the number 1000000 (a "1M" is read as a million, `webTables.ts:63`) and fail `number-not-in-passage` (`verify.ts:35`) only if the passage does not write it the same way.
6. `aboutThisModel` (`packet.ts:88-95`) can drop a price as `wrong-row` when every line holding the numbers names another model id (`packet.ts:83-84,92`), e.g. a tier table whose rows are headed by sibling ids.
7. The Apple model returns `not_found`, times out at 30 s (`live.ts:30`), or errors (`packet.ts:143`, 18 asks run one after another). Not distinguishable on the card (a12).

The three that worked (thinking levels, default level, temperature) are all in the `reasoning` group (`packet.ts:54`), whose pages were read and whose fields are `text` kind (`modelDiscovery.ts:483`), which need no price/one-amount/provider-page check.

**(c) Card fields vs analyst fields**

The card has no separate list: it takes the groups from `FIELD_GROUPS` (`src/utils/modelIntake.ts:210-219`) and labels from `FIELD_LABEL` (`modelIntake.ts:203-209`); both are typed on `PacketField` = `PACKET_FIELDS` (`modelDiscovery.ts:370-374`), the same constant `PACKET_LOOKUPS` and `PACKET_FIELD_QUESTION` (`researchFindings.ts:80`) use. `wireFields.ts` (`src/utils/wireFields.ts:20-`) names which of these a transport sends; it adds no field. 18 = 4+2+3+1+3+2+1+2. Nothing is missing and nothing differs in id.

| Card group (`FIELD_GROUPS`) | Card label | Analyst field | Search group (`packet.ts`) | Kind (`modelDiscovery.ts:483`) |
|---|---|---|---|---|
| Price | Input price | pricing.input | pricing | price |
| Price | Output price | pricing.output | pricing | price |
| Price | Cached input price | pricing.cachedInput | pricing | price |
| Price | Tool prices | pricing.tools | pricing | price |
| Size | Context window | limits.context | limits | count |
| Size | Longest reply | limits.maxOutput | limits | count |
| Thinking | Thinking | thinking | reasoning | text |
| Thinking | Thinking levels | reasoning.effortLevels | reasoning | text |
| Thinking | Default thinking level | reasoning.defaultEffort | reasoning | text |
| Sampling | Temperature | temperature | reasoning | text |
| Tools | Function calling | tools.functionCalling | tools | yes-no |
| Tools | Structured output | tools.structuredOutput | tools | yes-no |
| Tools | Built-in tools | tools.hosted | tools | names |
| Input and output | Input kinds | modalities.input | limits | text |
| Input and output | Output kinds | modalities.output | limits | text |
| Calling it | How it can be called | transport.restrictions | tools | names |
| Lifecycle | Other names | lifecycle.aliases | lifecycle | text |
| Lifecycle | Retirement date | lifecycle.deprecation | lifecycle | text |

Note: the four fields that loaded no page (Input kinds, Output kinds, Context window, Longest reply) are two different card groups (Input and output, Size) but one search group (`limits`). That fits a single empty search, not an id mismatch.

**(d) Working state**

- The New models card has a progress line while the run is "running": "TIA is looking up the facts: <step> (n of N facts)" (`NewModelsSpace.tsx:89`). It is fed by `onProgress` (`packet.ts:121`, `live.ts:117`), called once per search group, not per page or per field, and it shows only on a card that is selectable, unlabelled and under stage 4 (`NewModelsSpace.tsx:158`). It is a text line, not TIA's visual state.
- TIA's own surfaces: Mini TIA's status line is `TaiDoingLine` (`src/components/TaiJobs.tsx:93-97`, `doingNow` `TaiJobs.tsx:83-91`), built from her job board (`taiJobs`, `src/utils/tai/jobs/queue.ts`); a browser step shows as the glass pill from `currentExecution` (`TaiAppHost.tsx:211-213`, `TaiDelivery.tsx:139-144`), fed by `publishExecution` (`src/utils/tai/hands/events.ts:61`). The companion's "processing" posture comes from Hands state only (`TaiCompanion.tsx:541-543`); a thinking/looking posture comes from the turn floor (`sessionPresentation.ts:21-25`, `DOING_COPY`).
- The gathering path sets none of these. `analyst/` has no `taiJobs` use and no `publishExecution` (grep: not found). Its `liveWeb.read` calls the dispatcher directly (`live.ts:79,84`), not the web lookup that publishes "Searching for ..." / "Reading 3 pages" (`webLookup.ts:239,256`). It does write one Activity entry per page after the page is read (`live.ts:86`), which is not a live signal.
- Where "page being read" could be published: in `liveWeb.read` (`live.ts:77-88`): the query is known before the search (`live.ts:78`) and the ordered URLs before the fetch (`live.ts:84`); `publishExecution({ taskId, state: 'working', environment: 'browser', caption, step })` (as `webLookup.ts:239`) would show on Mini TIA's pill. For a line in Today / Mini TIA's status line, a `taiJobs` job with `progress(line)` (`queue.ts:79,194`) is the existing way. `onProgress` (`packet.ts:121`) is the place for per-field text. Not decided here.

### C2. Noticing new models, and how a Hub job starts

**(a) How TIA notices today**

- Discovery lives in `src/utils/modelDiscovery.ts`: lists are recorded with `recordRawCatalog` (`modelDiscovery.ts:249`); `pendingDiscoveries` are new ids in alerting classes not yet supported (`modelDiscovery.ts:314`); `freshDiscoveries` are those first seen after the owner last looked (`modelDiscovery.ts:327`). `NewModelsIndicator` (`src/components/NewModelsIndicator.tsx:20-`) is the top-bar pill for `freshDiscoveries`, and opening it sets the watermark (`NewModelsIndicator.tsx:25`). The lists are read at launch and every four hours (`tests/model-discovery/v6875-gate10-model-check.tsx` header; `App.tsx:1779` area).
- TIA does not notice them by herself. `src/utils/tai/` imports `modelDiscovery` only in `analyst/` (the packet), and `standing/` (heartbeat, board, speak-up) has no model-discovery reference (grep of `standing/`: not found). `SpeakUpKind` has no "new model" kind (`standing/speakUp.ts:14`). The heartbeat hook runs only the clean-up look (`analyst/live.ts:61-70`).
- She can start a facts run when Ty names a detected model: `prepare.model-packet` (`capabilities/declared.ts:205`, `bindings.ts:29`), `packetFromAsk` (`analyst/live.ts:149-157`), and by a typed-text rule in `browser/webLookup.ts:370-376` (`detectedModelIn`, `live.ts:141`). She does not say that a new model exists.

**(b) TIA's start vs the card's start**

TIA: `taiHubSense.run` (`src/utils/tai/controls/turn.ts:48-`) -> `startFromWords(text)` (`taiHub.ts:301`) -> capability `hub.escalate` op `start` (`taiHub.ts:267-284`) -> `commands.start({ ask: text, roles: crew.roles, settings: taiJobSettings(...), startedBy: 'tai' })` (`taiHub.ts:277`).

Card: "Integrate N with the Hub" (`NewModelsSpace.tsx:245,278`) -> `integrationJob` (`modelIntake.ts:459-`) -> `App.tsx:4432` `requestBriefJob` (`hubBrief.ts:284`) -> `HubWorkspace.tsx:396-397` opens the one box prefilled (nothing starts or is spent) -> Ty presses Start -> `startFromBrief` (`HubWorkspace.tsx:364-371`) -> `commands.start(...)`.

Differences:
1. Brief: TIA sends only the spoken words as `ask` (`taiHub.ts:277`; "The words are the brief, exactly as said", `taiHub.ts:300`). The card sends the full request: `ask` naming the model, `acceptance` lines from the model's gaps, and one file `wire-in-<model>.md` holding the integration brief (`modelIntake.ts:466-476`): facts with sources, "Every parameter, by group" (`modelIntake.ts:430`), registries to touch, tests to add, squad, what is missing. TIA sends no `acceptance`, no `files` and no `open`.
2. Repository: the box passes `repository: { rootId: 'self' }` when "LocAI's code" is on (`HubWorkspace.tsx:370`); TIA passes no `repository`, so hers is an ordinary job, not a repository job on LocAI's code (the readiness check in `hubCommands.ts:142` runs only when `repo` is set).
3. `integrates` (the models the job wires in, `hubCommands.ts:57,160`): the card sets it (`modelIntake.ts:473`, `HubWorkspace.tsx:369-370`); TIA does not.
4. Settings and crew: box uses `boxDefaultSettings()` with the owner's picked crew (`HubWorkspace.tsx:370`); TIA uses `crew.roles` with `taiJobSettings` = job ceiling from her per-job limit, hard spend posture, `ownerAway: true` (`taiHub.ts:262-264`).
5. Marking: TIA's job gets `job.tai` so it shows on Today and in her status (`hubCommands.ts:148`); the card's does not.
6. Approval to spend: the card's job opens in the box and does nothing until Start (`HubWorkspace.tsx:398-399`). TIA's start is immediate on a spoken turn (planning is the first paid turn, `taiHub.ts:271-272`), gated by the Hub switch, per-day and per-job limits (`taiHub.ts:269-275`) and `ambient`/`local` checks (`turn.ts:43-46`), then Go is pressed by her only inside the rule (`taiHub.ts:321-334`).
7. Entry: TIA's path is a routing-decision field (`work_size` / `hub_request`), no phrase list (`turn.ts:3-5`); the card's is a button.
8. Not found: any code in TIA's path that calls `integrationJob` or `integrationBrief`.

### C3. Astra's three findings (source: `docs/build-contract/v6.8.8.5/PLAN.md:166-168`, `SESSION_3.md:139-143`; the strings "T6/T7/T8" appear nowhere else in the planning text, and I found no separate Astra report in `docs/` or `src/`)

**T6: a spoken fragment can start a paid job before the turn settles; a re-read turn can start a second**
- Where the start is acted on: `hybridBrain.ts:578-579` calls `hub.run(...)` for a `work_size: job` or any `hub_request`; `turn.ts:57-58` calls `startFromWords`, which dispatches `hub.escalate` (`taiHub.ts:301-306`).
- The settling guard added in v6.8.8.4 A3 covers only "what's waiting" and "save": `hybridBrain.ts:670-671` (`context.turnSettled === false`, with the comment at `:664-669`). The Hub branch at `:578-579` never reads `turnSettled` (grep of `turnSettled` in `src/`: only `responder.ts:55`, `hybridBrain.ts:667-671`, `appleSpeechAdapter.ts:51,761-762,834`). `turn.ts` checks only `local` and `ambient` (`turn.ts:43-46`).
- `turnSettled` comes from `t.settledByVoice !== false` (`appleSpeechAdapter.ts:762`); `settledBy` values are at `sessionProtocol.ts:220`.
- Dedup: a revised sentence restarts the reply for the same turn after `REVISION_SETTLE_MS` 700 ms (`appleSpeechAdapter.ts:261-264,481-484`); acknowledgments are once per turn (`appleSpeechAdapter.ts:831`), but nothing guards a started job. `hub.escalate` has no `duplicateKey` (`declared.ts:229-232`; the guard needs one, `dispatch.ts:387`), and `startInFlight` (`taiHub.ts:240,276-278`) is only a timestamp for the "starting" wording (`taiHub.ts:132-135`), not a lock. Not found: any check by turn id, or by `job.tai.startedAt` plus text, before `commands.start`.
- `floor/` (`turnFloor.ts`, `finishRule.ts`, `earlyStart.ts`): early work is read-only (`earlyStart.ts:8`) and `finishRule.ts` only shortens the close silence (`finishRule.ts:35`), so nothing there prevents a Hub start.

**T7: a spoken job number can land on the wrong job; an answer goes to the oldest open question**
- Job number: `pick` (`turn.ts:35-44`). `decision.hubJob` is the model's field; `listed[decision.hubJob - 1]` (`turn.ts:37`). `listed` is the numbered fact line: `hubFactLine` (`taiHub.ts:408-418`): TIA's jobs, newest started first (`taiHub.ts:86`), ended ones dropped after 6 hours (`taiHub.ts:410`), first four (`HUB_FACT_JOBS`, `taiHub.ts:404`). The number is a list position taken from a snapshot, not a job id; a number outside the list is ignored and falls to "the only asking job" (`turn.ts:39-40`) or "the only listed job" (`turn.ts:41`), whichever is true, so a wrong or spoken-differently number lands on a job.
- Answer: `carryAnswer` takes `openAsks(job)[0]` (`taiHub.ts:358-363`); `openAsks` lists the Lead's brief questions first, then crew questions (`taiHub.ts:91-98`). No matching of the answer to the question it answers (`factFor`/`answerFromFact`, `taiHub.ts:377-395`, only reuse earlier same-question answers for a repeated question).

**T8: her status covers only jobs she started, four at most, six hours back; a held job always reads "waiting for the owner"**
- Only hers: `taiHubJobs` keeps jobs with `j.tai` (`taiHub.ts:86`); the board mirrors only those (`bridge.ts:106-117`).
- Four: `HUB_FACT_JOBS = 4` and `.slice(0, HUB_FACT_JOBS)` (`taiHub.ts:404,410`).
- Six hours: `Date.now() - j.updatedAt < 6 * 3600_000` for ended jobs (`taiHub.ts:410`).
- Held: `PHASE_WORDS.held = 'held, waiting for the owner'` (`taiHub.ts:405`); every `held` view returns `state: 'waiting-on-you'` (`taiHub.ts:148,164,166,167,172`) including the "Not running: the Hub shows it as ..." branch for any other Hub phase (`taiHub.ts:170-172`), which says only the Hub's word. `JOB_STATE_WORD['waiting-on-you']` = "Waiting on you" (`TaiJobs.tsx:12`).

### Existing tests for these paths

- `tests/live-session/v688-gate-a-analyst.ts`: the packet and clean-up runner with fake reads and a fake local model (field checks, provider-page rule, drop codes).
- `tests/mounted-ui/v688-gate-a-proposals.tsx`: Today's proposals and the New models card's "Ask TIA to gather the facts" mounted, fake web and model.
- `tests/live-session/v688-gate-a-web-tables.ts`: page tables as row sentences, the page reader script, and the web passage ranker's limits.
- `tests/live-session/v6881-gate-b.ts`: B7, Qwen's model-facts run (the `prepare.model-packet` path), plus lines and late decisions.
- `tests/mounted-ui/v6872-new-models.tsx`: the New models sub-space, its path per model, read from registries.
- `tests/model-discovery/v67-discovery-truth.tsx`, `discovery-qualification.tsx`, `supported-catalog-reconciliation.ts`, `lifecycle-registry.tsx`, `qualification-drafts.tsx`: discovery records, pending/fresh, lifecycle.
- `tests/model-discovery/v6875-gate10-model-check.tsx`: model lists read at launch and every four hours; the pill's quiet state.
- `tests/hub-execution/v6875-gate8.ts`: TIA at the Hub's controls through the real commands, switch, limits and Go rule.
- `tests/live-session/v6875-gate8-router.ts`: size decides; the real router, hybrid brain and `controls/turn.ts`.
- `tests/live-session/v688-u2-turns.ts`: how she takes and answers a turn (hybrid brain, Hub view, bridge).
- `tests/hub-execution/v688-gate0.ts`, `v688-gate0b.ts`, `v688-u1.ts`: her start in flight, restart handling, a rejected job ending on her side.
- `tests/hub-execution/v6885-gate-b-models.ts`, `v6885-gate-b-wire-fields.ts`: one job for several models; each wire parameter is an intake fact (`modelIntake`, `wireFields`).
- `tests/support/repositoryJobRig.ts`: shared rig for repository-job tests (matched by the grep, not a test itself).
- Not found: a test of `pick` / `carryAnswer` with several open jobs or questions, a test that a spoken fragment or a revised turn starts one job, a test of the 4-job / 6-hour status window, and a test with recorded pages for gemini-4-neon. I grepped `tests/` for `startFromWords`, `taiHubSense` and `hubFactLine` only; matches are the three Hub/turn files above, whose contents I did not read in full.
