# v6.8.8.9 session 3: gate report

Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift changed. Kickoff [SESSION_3](SESSION_3.md); plan [PLAN](PLAN.md) (it reached the session after its first message; saved unchanged in the Gate A commit `e648650e`). No model download, no private-cloud or paid call from the container. CI was not read by the builder for these pushes.

## Gate 0

| Item | Status | Where |
|---|---|---|
| 0.1 W1 is the local seat's live wording | DONE | `src/utils/tai/router/intents.ts` `LIVE_TOOL_WORDING.local` 'W1'; the switch keeps "(trial)" |
| 0.2 A silent Conversation replay, on by default | DONE | `telemetry/replayGate.ts` `replayStarted({silent})`, `replaySilent`; `appleSpeechAdapter.ts` `silentSentence` (no speech, no ack line; the reply ends text-only, route silent 'replay-silent'); `telemetry/replay.ts` `runConversationReplay({silent})` (default true), the run line says "· silent ·" or "· spoken ·", the row metric `silent`; `components/insights/ConversationReplay.tsx` the "Silent" toggle; `scripts/probe/probes/replay-lib.mjs` `sounded` counts it |
| 0.3 What her sampling costs | DONE | `replay-readers-lib.mjs` `runQwenSampling` (W1 at 0.6, 0.3, 0 and 0.6 again; top-p from her profile above 0): per run right of 30, the miss mask, failures, and how many sentences the two 0.6 runs judged differently; step `replay-qwen-sampling` (part of `replay-qwen`; alone with `--only-list sampling-30`). No setting changes |
| 0.4 The heard-text stand-in; the held vision tests | DONE | `apple-interruption-boundary.ts`: the stand-in's heard text is the start of what it spoke. `tai-vision-evidence.tsx` and `tai-vision-turn-evidence.tsx` start qwen-apple with Deep brain Qwen against `tests/support/launcherSpeechStandIn.ts`, whose commands are checked against `operationsOf('voice')` |

Code `50ff7385`; tests `f12a9b94` (`v6889-s3-gate-0.ts` 5 of 5; `replay-qwen-sampling.test.mjs` 5 of 5).

## Gate A: her slow turns in the page

Ty's export of 12-14 21:58Z named three causes. Reading the code found a fourth.

**The extra cause.** A conversation's end stopped Qwen's worker (`qwenResponder.ts` close called `/tai/local/stop`). Every conversation loaded her again (12 to 15 s) and read her start from nothing. That is why turn 1's warm read was "pending" 16 s in.

| Item | Status | Where |
|---|---|---|
| A1 Her start is read once and kept | DONE | While Qwen is the Deep brain with her tools on, a conversation's end leaves the worker loaded (`keepWorker`; `brains/localSeat.ts` `keepLocalWorker`, `claimLocalWorker`, `releaseKeptLocalWorker`; `host.ts` `watchKeptWorker` stops it the moment the Deep brain leaves Qwen or the switch goes off). The warm read of the stable start (system message and tools) is sent with `pin: true`; `scripts/locai-qwen-worker.py` `PinnedOrder` (on mlx-vlm 0.7.8's `APCManager._exact_cache`), `pin_start`, `pinned_state` keep that snapshot as the last one dropped, for the worker's life; health `prefixCacheMemory.pinnedStart`. The 1 GB ceiling is not raised. A new conversation's warm read is "remembered" at once |
| A2 The tools' rule moves into the stable start | DONE | `qwenResponder.ts` (`withRule`, `blocks`); receipt `promptLayers.ruleChars`. See below |
| A3 An answer after any tool keeps the tools | DONE | `turn/deepTools.ts` `runDeepTool({keepTools})` for the local seat: the answer after any tool is asked with the same tools; a call there is recorded (route `afterToolCalls`) and not run |
| A4 First and later turns apart in the read-back | DONE | `scripts/probe/probes/replay.mjs` `warmReadMetrics`: `<prefix>Warm<State>` for none, pending, read, remembered, yielded, refused, failed; `<prefix>Differs<Kind>`; `<prefix>ToolsDiffer`; `<prefix>NothingCached` |

**What the turn's blocks hold after A2.** For the local seat with her tools, the tools' rule (W1: 1,686 characters) ends the system message. The turn's message now holds, in this order: a note on a cut-short last reply (if any), LocAI's turn note (the clock line, the spoken-style line, any turn facts), her handover note, recalled memory, any host data, then "Ty asks:" and his words.

**How many characters.** Measured by Gate A's test 1b: 299 characters for an 18-character sentence (281 before his words) on a turn with no memory, note or look-up. The clouds are unchanged: the private cloud, Cloud Pro and the paid brain keep the rule in the turn's message; one test (`tests/support/v6889-s3-bodies-cbd2ad51.json`) proves their bodies on a turn with no document equal `cbd2ad51`'s.

Bar (unchanged): on his Mac, a first turn's prompt reading under 3 s and later turns under 1.5 s. Not proven here.

Code `e648650e`; tests `bd5101d2`, `5f7e57a6` (`v6889-s3-gate-a.ts` 7 of 7; `v6889-s3-pinned-order.ts` 3 of 3; `replay-rejudge.test.mjs` 10 of 10; the fixture moved to `tests/support` because `tests/fixtures` is not a source folder).

## Gate D1: the document worker

| Item | Status | Where |
|---|---|---|
| D1.1 Worker and service | DONE | `scripts/locai-doc-worker.py` and `scripts/locai-doc-service.mjs` (mounted at `/tai/docs/` in `locai-tai-services.mjs`). Python at `~/locai-docs/.venv/bin/python` (`LOCAI_DOCS_PYTHON`); python-docx 1.2.0, python-pptx 1.0.2, openpyxl 3.1.5 checked at start; anything missing or another version: `DOCS_NOT_INSTALLED` and one line. The CI Mac's Python step installs the three beside Pillow (`sandbox-ci.yml`, `milestone-full-grid.yml`) |
| D1.2 A file is numbered parts | DONE | Word: paragraphs and table cells (a merged cell once). Deck: per slide each text box's paragraphs (groups opened), table cells, notes. Sheet: each non-empty cell (a formula as written). Markdown and text: blocks between blank lines (separators kept) |
| D1.3 Operations | DONE | `inspect`, `read` (at most 6,000 characters a call, cursor `next`), `edit` (text, insert after, remove; a cell's value or formula), `create` (Word, deck, sheet, Markdown), `export`. See the export route below |
| D1.4 An edit changes text and nothing else | DONE | The new text goes in the paragraph's first run (font kept) and the other runs are emptied. A sheet with charts or pictures is refused (`SHEET_HAS_DRAWINGS`: openpyxl would drop them). Formulas are written, never evaluated |
| D1.5 Safety | DONE | A copy `<name> v2.<ext>`, then v3 (the next free number), linked into place, never over a file (`TARGET_EXISTS`). Read only in documents-write folders or LocAI's working copies (`.locai/tai/documents/`); write only in documents-write folders (new standing consent `documents-write`, with scopes: `scripts/tai-native/consent.mjs`, `native-operations.mjs` `LAUNCHER_STEPS.documents`). Macros refused (.docm and the like, `vbaProject.bin`). 25 MB, unzipped 16 times, 10,000 entries, 60 s. Nothing a file links to is fetched; external links stay as they are |
| D1.6 Read back | DONE | The copy is reopened; every changed part must read as the edit meant and the count of the others must be as expected; otherwise the copy is removed and `READ_BACK_FAILED` |
| D1.5 in the app (Ty's folders) | DONE | Abilities › This Mac › "Your documents" (`capabilities/declared.ts` `files.documents`; `TaiCapabilitiesView.tsx`, `TaiCapabilityRow.tsx`): the standing consent `documents-write` and its folders, on the Spotlight folder sheet's pattern. Commit `d9f694ca` (the builder's `afd5d9fd`, before a rebase) |

**The export route (D1.3).** The route with no new package is macOS's own: `textutil` (Word to HTML) then `cupsfilter` (HTML to PDF; plain text if the HTML fails), each bounded to 60 s. Where either is missing (Linux) the answer is `EXPORT_UNAVAILABLE`. Both are in base macOS, but the route is **not proven on his Mac this session**: `documents-1` writes nothing. It is carried to his hand test (RESUME step 4). Decks and sheets do not export (not in this session).

Code `496b51cd`; tests `4a4b7427` (`scripts/locai-doc-service.test.mjs` 9 of 9: four formats, refusals, consent).

## Gate D2: a draft she keeps

| Item | Status | Where |
|---|---|---|
| D2.1 One record per document | DONE | `scripts/tai-store/documents.mjs`: `records.json` in `.locai/tai/documents/`; per document its id, the original's path and its versions (`path`, `at`, `partsChanged`) |
| D2.2 A conversation knows its open draft | DONE | the same module keeps each conversation's open draft; the service records reads, edits and creates; an edit lands on the newest version; `GET /tai/docs/draft?conversation=` |

Code `772e05bd`; tests `9629e3db` (`scripts/tai-store/documents.test.mjs` 1 of 1: two edits in two turns make v2 and v3 of one record).

## Gate D3: the tool, for whichever brain is in the seat

| Item | Status | Where |
|---|---|---|
| D3.1 One tool `document` (read, edit, create, export) | DONE | `src/utils/tai/turn/tools.ts` `DOCUMENT_TOOL`, run by `turn/deepTools.ts` `runDocument` (the path is the document in play's, never one the model names) |
| D3.2 Offered only with a document in play | DONE | `documents/inPlay.ts`, `documents/withDocuments.ts`: an attached file, then a Shelf file named in his words (the Shelf indexes Word, Markdown, text and PDF, so a deck or a sheet comes by "+" or as the open draft), then the open draft. `host.ts` adds the tool only on such a turn; for the paid brain only with "your documents" |
| D3.3 She returns changes to parts | DONE | the first 3,000 characters of parts are given as data; LocAI applies her changes; she never returns a file |
| D3.4 The paid switch | DONE | `sourcePolicy.ts` `PAID_SEEABLE`: "your documents", off by default, in Abilities' "What the paid brain may see". `qwenResponder.ts` the parts block or `DOCUMENT_WITHHELD_LINE`; route `paidSources` documents |
| D3.5 Her reply names the copy | DONE | from LocAI's result (the copy's name and folder, or why nothing changed); session 2's Gate C holds |

Code `21b55ef2`; tests `81bc19ea` (`tests/live-session/v6889-s3-gate-d3.ts`: the tool by each seat's path, absent without a document, nothing sent to a paid brain with the switch off, `shelfMatch`; rule 19 rewrites of the paid-source count and the tool-act list).

## Gate D4: in and out

| Item | Status | Where |
|---|---|---|
| D4.1 In | DONE | "+" and a drop take .docx .pptx .xlsx .md .markdown .txt .pdf (`components/tai/TaiImageDrop.tsx`) as a working copy for his next message (one line with Remove). A PDF is read in the page (`parsePdf`, the Shelf's bounds) and never changed. Copies go to his save folder when he approved it under "Your documents", otherwise to his first documents folder |
| D4.2 Out | DONE | `components/tai/TaiDocumentCard.tsx` (`TaiConversation.tsx`), in the draft recipe's card style: the name, LocAI's line, "Preview" (Word through `docx-preview`, the others as their parts), "Reveal in Finder" (`open -R`, macOS) |

Code `dd03336f`; tests `4ef90e88` (`tests/mounted-ui/v6889-s3-gate-d4-ui.tsx`: name and line, Preview and Hide preview through the launcher stand-in, Reveal posts the path, no card for a document that did not write).

## Gate D5: the measure

| Item | Status | Where |
|---|---|---|
| D5 Stage and step `documents-1` | DONE | `scripts/probe/probes/documents-1.mjs`; fixtures `scripts/probe/fixtures/documents/` (resume.docx, deck.pptx, budget.xlsx; made up). Twelve requests, four per format, asked of Qwen (local seat, live wording, document tool); judged from her call, nothing written. Per format `<format>Right`, `Asked`, `WrongParts`, `Failed`, `MedianMs`, and `missMask`. Needs his install and Qwen; 0 private-cloud calls |

Code `8d6039b3`; tests `dabeb2d1` (`scripts/probe/documents-1.test.mjs`; no test broke, no rule 19 rewrite).

## The two push-check faults

1. **The "Your documents" card had no switch.** Its folder sheet could not open, and the card read "Always on". Fixed in `2fa53b6d`; tests `3073b3bf`, `6e0e3425` (the mounted proof asserts the arm call and its folders).
2. **The consent read for folder-scoped writes.** `capabilities/resolve.ts` `accessOf` read the consent ledger only for a capability that needs a Mac app, so a folder-scoped write that needs none read as not armed. "Your documents" did, and the save folder's card had the same fault. Fixed in `54b50465` (both cards read On once he turns them on); tests `9cce349c` (the card reads On and names its folder count once armed with a folder).

## CI run 49416679568 (on 9cce349c)

Red on six files:

- `tests/mounted-ui/tai-companion.tsx` (`contained_no_authority`).
- `tests/live-session/tai-persona-registry.tsx` (`every_instruction_site_registered`).
- `tests/mounted-ui/v6887-s4-checkup-rows.tsx` (the run line's "· silent ·").
- Three that failed only on the CI Mac: `scripts/tai-store/documents.test.mjs` and `scripts/locai-doc-service.test.mjs` ("The document worker did not start in time."), and `scripts/probe/documents-1.test.mjs` (a Python traceback: "SyntaxError: f-string expression part cannot include a backslash").

Cause of the three: the CI Mac's venv Python is 3.9.6 (macOS's own; "Using .../locai-sandbox-python/bin/python 3.9.6 Pillow 11.3.0"), and `scripts/locai-doc-worker.py` had an f-string expression holding a backslash, which Python before 3.12 refuses. The worker never compiled, `documents-1.test` failed at its import, and the service waited out its 20 s start bound for a first line that never came. Nothing was slow. Ty's `~/locai-docs` venv (made with macOS's `python3`) would have hit the same.

Fixes:

- `780ec1c6` and `a2cec62d`: the card rendered by the host, the image drop's document attach a host prop, `documents-1`'s registry entry.
- `1d4a6a66`: `v6887-s4-checkup-rows.tsx` rewritten.
- `8f3932f4`: the worker runs on Python 3.9; a worker that exits before its first line fails the start at once with its own error; the worker reports `startMs` and its Python version. The start bound stays 20 s: the worker's first line under Python 3.9.25 reported `startMs` 22.

The six files pass in the container with Python 3.9.25 first on PATH.

## CI run 49424990570 (on 8f3932f4): green

The run on `1d4a6a66` (49424179209) was cancelled by it. Owner-Mac acceptance is pending Ty's run.

## Pushes

Code pushes by gate, from `git log --oneline cbd2ad51..9cce349c`:

| Gate | Code | Tests |
|---|---|---|
| 0 | `50ff7385` | `f12a9b94` |
| A | `e648650e` (also saves PLAN.md) | `bd5101d2`, `5f7e57a6` |
| D1 | `496b51cd` | `4a4b7427` |
| D2 | `772e05bd` | `9629e3db` |
| D3 | `21b55ef2` | `81bc19ea` |
| D4 | `dd03336f` | `4ef90e88` |
| D5 | `8d6039b3` | `dabeb2d1` |
| D1.5 in the app | `d9f694ca` | `3073b3bf`, `6e0e3425` |
| Push-check fixes | `2fa53b6d`, `54b50465` | `9cce349c` |
| CI run 49416679568 fixes | `780ec1c6`, `a2cec62d`, `1d4a6a66`, `8f3932f4` | `1d4a6a66` (checkup-rows) |

The code tip is `8f3932f4` (run 49424990570 green). The test agents' rebases carried the pushes up. CI was not read by the builder for any of them; the paperwork push after this one is `[skip ci]`.

## Push checks (rule 20)

Run per gate by Sonnet sub-agents (`npx tsc -b`, `node scripts/preflight.mjs`, the tests each gate wrote or changed).

- Gate 0: `v6889-s3-gate-0.ts` 5 of 5; `replay-qwen-sampling.test.mjs` 5 of 5; `apple-interruption-boundary.ts` passes; the two vision tests pass, un-held.
- Gate A: `v6889-s3-gate-a.ts` 7 of 7; `v6889-s3-pinned-order.ts` 3 of 3; `replay-rejudge.test.mjs` 10 of 10; the fixture test (the private cloud's and the paid brain's bodies on a turn with no document equal `cbd2ad51`'s).
- D1: `locai-doc-service.test.mjs` 9 of 9. D2: `documents.test.mjs` 1 of 1.
- D3, D4, D5 and the Abilities card: their agents' reports are not in this report's source; their test files are named above and the whole manifest below ran them.
- Two faults found, both above.

## The whole manifest

`node scripts/run-suites.mjs --release current --full --no-cache`, foreground. `--release current` resolves to 6.8.8.8 (the version reads 6.8.8.8 until the close session); that is expected.

**On `9cce349c` (the tip): 855 files, 829 passed, 26 failed.**

- (a) 22 need Swift or macOS, NOT RUN (no `swiftc` here; Spotlight): `tai-ambient`, `tai-senses`, `tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`, `v686-mic`, `v686-shortcuts`, `v6861-scribe-capture`, `v6861-tts-playback`, `v6862-apple-tools`, `v687-hands-rules`, `v6873-desk-memory`, `v6873-desk-rate-swift`, `v6873-object-cutout`, `v6881-shape-math`, `v6884-a6-native`, `v6884-turn-native`, `v6886-s5a-gate-k-voice`, `v6886-s5b-gate-r-voice`, `v6888-s8-gate-v-voice`, `v6888-s9a-b11-voice`, `v6888-s9a-name-fold-native` (`tai-senses` also fails on Spotlight: its smoke file sits in a hidden folder Spotlight does not index).
- (b) 4 others. Each failed again when run alone once.
  - `tests/mounted-ui/gallery-radial-preview.tsx`: known, not this session's. "`git show 94815e99…:src/pages/Gallery.tsx` failed": its pinned commit is not in this checkout (as in sessions 1 and 2). Alone: fails the same.
  - **`tests/mounted-ui/tai-companion.tsx`, new (D4).** `v681.tai.contained_no_authority`: "no navigation, sender, broker, ledger, Hub or Governor imports". `components/tai/TaiDocumentCard.tsx` imports `./TaiDocumentCard` (from `TaiConversation.tsx`), `../DocxOriginalView` and `../../utils/tai/documents/inPlay`, none on the test's list of allowed imports for `components/tai/`. Alone: fails the same. Needs the test's list to name them (rule 19) or the card to move.
  - **`tests/mounted-ui/v6887-s4-checkup-rows.tsx`, new (Gate 0.2).** `v6887.s4.m3.the_replay_row_names_the_brain_in_the_seat…`: "the private cloud: its calls". The test expects the line `Apple's private cloud · As she is · about N private-cloud calls`; the run line now carries `· silent ·` (`replayRunLine`, `silent` true by default). Alone: fails the same. Needs the expected line rewritten (rule 19).
  - **`tests/live-session/tai-persona-registry.tsx`, new (D5).** `v685.m2.every_instruction_site_registered`: "every file that sends model-facing text has a registry entry"; the missing file is `scripts/probe/probes/documents-1.mjs`. Alone: fails the same. Needs a registry entry for the step's request text, or the test's exempt list (rule 19).

Fixed in this push: `tai-companion.tsx` by `780ec1c6` and `a2cec62d` (the document card is `components/TaiDocumentCard.tsx`, rendered by the host; the image drop takes its document attach as a prop), `tai-persona-registry.tsx` by `780ec1c6` (`documents-1.mjs` registered), `v6887-s4-checkup-rows.tsx` rewritten in this push's commit to read the run line from `replayRunLine` (`v6889-s3-gate-d4-ui.tsx`'s import follows the moved card). The push check ran 36 listed files plus those and `v6835-tai-image-drop.tsx`: all passed but two Swift-only proofs in `v6886-s5b-gate-r-voice.ts` (NOT RUN, no swiftc); `npx tsc -b` and `preflight.mjs` pass.

**First run on `496b51cd`** (before the gates' tests): 850 files, 811 passed, 39 failed: 24 Swift/macOS; 4 known (`gallery-radial-preview`'s pinned commit; `apple-interruption-boundary` and the two vision tests, all since fixed by Gate 0's tests); 11 that read sources the gates changed, all since rewritten under rule 19 (run line "silent", W1, A2 and A3).


## Questions for Ty (none blocking)

1. The plan reached the session after its first message; it is saved unchanged.
2. Qwen now stays loaded between conversations while she is the Deep brain with her tools on (about 4 GB; his Mac had 2.7 GB available with her loaded). It is what makes her first turn fast. LocAI stops her the moment the Deep brain leaves her or her tools go off. Default: keep it.
3. A file attached with "+" gets its copies in his save folder when he approved it under "Your documents", otherwise in his first documents folder. Default: as built.
4. PDF out runs through macOS's own `textutil` and `cupsfilter`, unproven on his Mac. His step 4 is its first run.
5. The PAUSE takes about 35 minutes, not 30. Default: run it as written.
