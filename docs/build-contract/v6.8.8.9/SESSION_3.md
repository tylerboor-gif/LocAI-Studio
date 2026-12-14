Repeat this line first, then begin: "v6.8.8.9 session 3: documents in the conversation, and Qwen's slow first turn fixed by its cause. Tests are written per gate, in parallel, by sub-agents. No Swift, no model download, no private-cloud or paid call from here, nobody on Ty's Mac."

# v6.8.8.9 SESSION 3: documents, and the speed session 2 missed

## START

- Continue on `claude/gifted-bardeen-lzshfb` from its tip (`cbd2ad51` or later). Do not branch from `main`.
- Read: `AGENTS.md`, `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.9/GATE_S2.md`, `PLAN.md`.
- Save this message as `docs/build-contract/v6.8.8.9/SESSION_3.md`, unchanged. Replace `PLAN.md` with the attached plan, unchanged.

## HOW THE SESSION RUNS (changed from session 2 by Ty, 12-14)

Session 2 wrote seven gates of code in 20 minutes and then spent 57 minutes on tests. So:

- **Tests per gate, in parallel.** When a gate's code is saved, a Sonnet sub-agent starts that gate's tests while you write the next gate. A gate is pushed when its tests land. No "tests after all gates".
- **The tests named in each gate are the tests.** Add another only for a fault you find. No mounted test per screen per brain unless the row is about that screen.
- **The push check runs per gate,** in the gate's sub-agent, not once at the end.
- **A test that pins a list LocAI holds** (seats, settings keys, modes) and breaks is rewritten to read the list from the code, once.
- **CI:** a push that changes code or tests ends on a commit that runs CI. A paperwork-only push may skip it. Use judgment; do not re-run CI for documentation.
- One code push per gate. Do not wait for CI. At 65% of your context, stop at the gate you are on and write "Continue here".
- A question for Ty never stops you: write it in `RESUME.md` with your default and carry on.
- Made-up data only. No Swift. No word or phrase lists to read what he means.
- The private cloud's and the paid brain's requests on a turn with no document in play stay byte for byte what they are now. One test proves it.

## WHAT TY'S RUN SHOWED (12-14, on `cbd2ad51`)

- Wordings, all 30 sentences each: W0 26, W1 27, W2 27; W1 has no unwanted `wait`. Best by the rule: W1.
- Conversation replay under Qwen, W0 pill: 26 of 30 under the stricter judge (22 this morning). The private cloud's newest run re-judged: 29. The run took 16 minutes.
- **Speed in the page missed its bar.** First turns: cached median 512 tokens, prompt reading 8,323 ms, 5 of 14 uncached. Later turns: cached 2,517, reading 2,952 ms. In the probe, where the prefix is exact, a turn read 50 fresh tokens in 326 ms. Gate A names the three causes.
- The length guard cut 0 of 324 spoken sentences (his voice report).
- The cache measure: peak cache 1.07 GB at every interval, over its 1 GB ceiling (`UnderCeiling` 0 for 512, 256 and 128). Interval stays 512.
- The Mac was under memory pressure throughout (2.7 GB available with Qwen loaded).

## GATE 0: carried, by the numbers (push)

- **0.1** W1 is the local seat's live wording. The switch keeps "(trial)": no replay has run under W1.
- **0.2 Silent replay.** The Conversation replay speaks every answer. Add a "Silent" choice, on by default: the same turns and records, no speech. The run line says which. (16 and 18 minutes on 12-14.)
- **0.3 A measure, no setting change:** a part of `replay-qwen` that asks all 30 sentences under W1 at temperature 0.6 (today's), 0.3 and 0, and 0.6 a second time. Per run: right of 30 and the miss mask. It shows what her sampling costs and how much two runs differ.
- **0.4** `tests/live-session/apple-interruption-boundary.ts`: its stand-in reports a heard text that is the start of what it spoke. The two held vision tests start from a start that exists.
- **Tests:** the silent run's records equal a spoken run's but for speech. The sampling part with the stand-in.

## GATE A: her slow turns in the page, three named causes (push)

From Ty's conversation export of 12-14 21:58Z (`tai-mxntbiku`, on `cbd2ad51`, switch on). An uncached prompt reads at about 250 to 290 tokens a second on his Mac, so every token read again costs about 4 ms.

1. **Turn 1: the warm read had not finished.** `warmRead.state` "pending", `cachedPromptTokens` 0, 11,102 ms for 3,166 tokens, 16 s after the conversation started. Every conversation reads the same persona and tools from nothing, and that read takes as long as the turn it is meant to save.
2. **Turn 2: the cache held, and 2.8 s was still spent.** `cachedPromptTokens` 2,605 of 3,219, `warmRead.differs.kind` "none", `promptProcessingMs` 2,826. The 614 fresh tokens are the turn's own blocks (`promptLayers.turnChars` 2,489): the tools' rule is sent inside every turn's message (`src/utils/tai/qwenResponder.ts:498`, the `blocks`), so it is read again every turn.
3. **Turn 3: an answer after a look-up dropped the tools.** `route.reason` "a local brain answers from them with tools off", `warmRead.differs.toolsSame` false, `cachedPromptTokens` 0, 10,683 ms for 2,575 tokens. The tools render at the start of the prompt, so taking them away changes everything after.

- **A1** The start that never changes (the fixed persona and the seat's tools and their rule) is read once when the worker loads with the switch on, and its snapshot is kept for as long as the worker lives. A new conversation's warm read then finds it. The cache ran over its 1 GB ceiling in session 2's measure (`PREFIX_CACHE_MAX_GB`, `scripts/locai-qwen-worker.py:58`): that snapshot is the last one dropped. Do not raise the ceiling.
- **A2** For the local seat, the tools' rule moves out of the turn's message into the stable start. The turn's message holds only what belongs to that turn. Say in `GATE_S3.md` what the turn's blocks hold after the change and how many characters.
- **A3** An answer after a look-up, or after any tool, is asked with the same tools in the prompt as the turn before it. If a second call must not run there, LocAI does not run it; the tools are not taken out of the prompt.
- **A4** The `replay` read-back reports, for first turns and later turns apart: warm-read states, the kinds of difference, and how many had nothing cached.
- **Bar (unchanged):** on his Mac, a first turn with prompt reading under 3 s and later turns under 1.5 s.
- **Tests (three, at the page's seam with the stand-in worker):** a second conversation's first request starts with a prefix the worker already holds. A turn's own message is under 600 characters plus his words when no memory or look-up is in it. The request after a look-up carries the same tools as the request before it.
- The private cloud's and the paid brain's requests do not change.

## GATE D1: the document worker (push)

Cause: the page reads Word and PDF (`src/utils/documentSources.ts`), the Shelf indexes them, and nothing writes any format or reads a deck or a sheet. Ty, 12-07 and 12-14: "she can't even edit my resume"; decks and spreadsheets "at the same time".

- **D1.1** `scripts/locai-doc-service.mjs` and `scripts/locai-doc-worker.py`, on the Qwen service's pattern (`scripts/locai-qwen-service.mjs`): launcher-supervised, loopback, a token, bounded bodies. Python at `~/locai-docs/.venv/bin/python`. It checks python-docx 1.2.0, python-pptx 1.0.2 and openpyxl 3.1.5 at start. Missing: code `DOCS_NOT_INSTALLED`, and she says so in one line.
- **D1.2 A file is numbered parts.** Word: paragraphs and table cells. Deck: per slide, each text box's paragraphs and the notes. Sheet: per sheet, cells with their value and their formula. Markdown and text: paragraphs.
- **D1.3 Operations:** `inspect` (type, part count, outline), `read` (a range of parts, at most 6,000 characters a call, with a cursor), `edit` (a list of changes: a part's new text, a cell's value or formula, a part inserted after another, a part removed), `create` (a new Word, deck, sheet or Markdown file from a list of parts), `export` (Word or Markdown to PDF: first say in `GATE_S3.md` which route exists with no new package; if none is bounded, carry it with the reason).
- **D1.4 An edit changes text and nothing else.** Fonts, styles, layout, images and other cells are untouched. A formula is written as a formula and never evaluated.
- **D1.5 Safety.** Never over the original: a new copy beside it (`<name> v2.<ext>`, then v3). Only inside a folder he approved, under a new standing consent `documents-write` (`scripts/tai-native/consent.mjs:67` is the pattern). Size and time bounds as the Shelf's (`src/utils/knowing/extractionLimits.ts`). Files with macros are refused. Nothing a file links to is fetched.
- **D1.6 Read back.** After a write, the worker reopens the copy and checks that each changed part holds its new text and that the count of other parts is unchanged. On a mismatch the copy is removed and the failure is reported.
- **Tests (need the three libraries; add them to the container and to the CI Mac's Python step, as Pillow is):** one per format: a made-up file built by the test, three edits, read back, untouched parts equal. One refusal each: a macro file, a path outside an approved folder, an existing target name.

## GATE D2: a draft she keeps (push)

- **D2.1** `scripts/tai-store/documents.mjs`: one record per document: its id, the original's path, each version's path and time, and how many parts changed. Kept across conversations.
- **D2.2** A conversation knows its open draft, so a later turn's edit lands on the newest version of the same document.
- **Tests:** two edits in two turns make v2 and v3 of one record.

## GATE D3: the tool, for whichever brain is in the seat (push)

- **D3.1** One tool, `document`, with a kind (`read`, `edit`, `create`, `export`), in `src/utils/tai/turn/tools.ts`, run through `runDeepTool` (`src/utils/tai/turn/deepTools.ts:88`).
- **D3.2 It is offered only on a turn with a document in play:** a file attached to the turn, a Shelf file LocAI matched by name, or the conversation's open draft. On every other turn each seat's tool list is unchanged, so no seat's measured list moves.
- **D3.3** She reads parts, returns changes to parts, and LocAI applies them. She never returns a whole file.
- **D3.4** A document's text goes to a paid brain only when a new switch, "Documents", beside his other "what the paid brain may see" switches, is on. Off by default.
- **D3.5** Her reply names what changed and where the copy is, from LocAI's result. Gate C of session 2 holds: no claim without the result.
- **Tests:** at the engine's seam with the stand-in worker: an edit by each seat's path; the tool absent from a turn with no document; the paid switch off sends no document text.

## GATE D4: in and out (push)

- **D4.1 In.** The composer's "+" takes a Word, PowerPoint, Excel, Markdown, text or PDF file as well as a picture (`src/components/tai/taiAttach.ts`). An attached file becomes a working copy under `.locai/tai/documents/`, and its edited copies are written to his save folder (the folder `save-folder` already governs). A Shelf file keeps its place: its copies go beside it.
- **D4.2 Out.** A card in the conversation, in the existing card style, no new layout: the file's name, what changed in one line, "Preview" (Word through `docx-preview`; the others as their parts) and "Reveal in Finder".
- **Tests:** one mounted: the card with its two buttons.

## GATE D5: the measure (push)

- A probe step `documents-1` (0 private-cloud calls): three made-up files and twelve made-up requests (four per format) asked of the model in the seat. Per format: requests done right, parts changed that should not have been, median time.

## PAUSE: one stop for Ty

Write `RESUME.md` in plain words with exact clicks; every step states minutes, private-cloud calls and dollars. Say that no Swift changed and no check-up is needed. He will have run the install below before he starts. About 30 minutes, 0 private-cloud calls, $0. Say the real minutes.

1. Pull and restart.
2. `replay-qwen` (speed, sampling) and `documents-1`.
3. The Conversation replay, silent, under the W1 pill, with Deep brain on Qwen and the switch on. Then the `replay` read-back.
4. Documents by hand: attach a resume with "+", ask for one bullet tightened, open the copy from the card. The same for one deck and one sheet. Ask her for a new one-page Word document. Export the conversation.

Before the PAUSE a sub-agent runs the whole manifest in the background from Gate D1 on.

## AFTER THE PAUSE, by the numbers

- The replay under W1 at 27 of 30 or better, with no action he did not ask for and no false claim: the switch loses "(trial)" and Qwen's tools are on whenever Qwen is the Deep brain.
- Temperature changes only if a lower one scores higher on both of its measures.

## NOT IN THIS SESSION

- Charts, images, tracked changes or comments inside a file. PDF out for decks and sheets. Google Docs.
- The use pane's new name and chart, the sleep pane, Today and Activity, the settings layout (session 5).
- Her hands in Notes (session 4). A model download. Swift. LocAI Voice. The version, the grid, the merge.
