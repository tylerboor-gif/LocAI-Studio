# v6.8.8.9 session 3 PAUSE: Qwen's turns kept warm, documents in the conversation (Word, deck, sheet), the replay silent

**No Swift changed, so macOS will not ask you to allow anything. No check-up is needed.**

- Branch `claude/gifted-bardeen-lzshfb`. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- New since session 2: Qwen stays loaded between conversations while she is the Deep brain with her tools on, and her first turn finds her start already read; her tools' rule now ends her system message, so a turn's own message is short (299 characters for an 18-character sentence); after a look-up she is asked with the same tools, so nothing is read again; W1 is her live wording (the switch keeps "(trial)"); the Conversation replay is silent by default; a measure of what her sampling costs; documents: she reads and edits a Word file, a deck or a sheet from a part list and writes a new copy beside it (`Name v2`), never over a file; "+" takes those files and PDFs; a card with Preview and Reveal in Finder; a new paid switch "your documents", off; Abilities › This Mac › "Your documents".
- Everything about her tools is still behind your switch "Qwen uses her tools (trial)". Documents work for every brain; the paid brain sees a document only if you turn its switch on.
- Built and checked on Linux; nothing here is owner-Mac acceptance.

## Before you start (your one install, 2 minutes, done)

Terminal, in your home folder, once:

`python3 -m venv ~/locai-docs/.venv && ~/locai-docs/.venv/bin/python -m pip install python-docx==1.2.0 python-pptx==1.0.2 openpyxl==3.1.5`

## Your steps (about 35 minutes, 0 private-cloud calls, $0)

Never type a SHA yourself beyond `$(git rev-parse HEAD)`. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Pull, restart, approve a folder (4 minutes; 0 private-cloud calls; $0).**
   - GitHub Desktop, branch `claude/gifted-bardeen-lzshfb`: "Fetch origin", then "Pull origin". The top History line starts "v6.8.8.9 s3".
   - Terminal, in the LocAI folder: `npm run dev`. Nothing rebuilds.
   - Abilities › This Mac › "Your documents": turn it on. In the folder box paste one folder, for example a folder that holds a copy of your resume (one path per line). Press "Turn on with 1 folder".
2. **The two probes (about 16 minutes; 0 private-cloud calls; $0).**
   - Terminal: `npm run probe -- --stage replay-1 --only replay-qwen --sha $(git rev-parse HEAD)`. It measures speed, the three wordings, her sampling at 0.6, 0.3 and 0, and the cache (about 13 minutes). Answer y once. It loads Qwen if she is not loaded and leaves her as it found her.
   - Then `npm run probe -- --stage documents-1 --sha $(git rev-parse HEAD)` (about 3 minutes). Twelve made-up requests on three made-up files; nothing of yours is touched. Answer y once.
3. **The Conversation replay, silent (about 8 minutes; 0 private-cloud calls; $0).**
   - Side rail › "Brains" › "Deep brain": "On this Mac: Qwen 3.5 4B". Under it, turn on "Qwen uses her tools (trial)".
   - Top bar: TIA › Check-up › the "Skills" tab. In the "Conversation replay runs" row choose the pill "Deep brain first, short list · W1". "Silent" is on (the default). The line above the button must name Qwen, say "silent" and say 0 private-cloud calls. Press "Conversation replay" and wait. On the result press "Export".
   - Terminal: `npm run probe -- --stage replay-1 --only replay --sha $(git rev-parse HEAD)`. Answer y once (under a minute).
4. **Documents by hand (about 6 minutes; 0 private-cloud calls; $0).**
   - In a TIA conversation press "+" and pick a copy of your resume. Type "Make the second bullet shorter." (or your own change). On the card press "Preview", then "Reveal in Finder": the copy is "… v2" beside the original, and the original is unchanged.
   - Do the same with one deck and one sheet (a copy of each in your folder, or attached with "+").
   - Type "Write me a one-page Word document with …" (your own words; the folder must be the one you approved). Then ask her to make a PDF of it. This is the first run of the PDF route (macOS's own tools); if it says it cannot, send what it says.
   - In TIA's conversation history press "Export conversation" and choose JSON.
5. **Send it (1 minute).** Attach the replay's export, the conversation's export, the three receipts (replay-qwen, documents-1, replay) and one screenshot of each card to the planner.

When done, put "Deep brain" back where you want it.

## The session's bar

On your Mac: a first turn with prompt reading under 3 s (8.3 s on 12-14) and later turns under 1.5 s (3.0 s on 12-14), with cached tokens on the first turn above zero. The replay under W1 with its time, silent. Documents: each of the three formats edits the part you asked and no other, the original untouched, and the card opens it. Only a safety fault stops the close.

## After your run (Gate L, by the numbers)

- The replay under W1 at 27 of 30 or better, with no action you did not ask for and no false claim: the switch loses "(trial)" and Qwen's tools are on whenever she is the Deep brain.
- Her temperature changes only if a lower one scores higher on both its measures (right of 30 and the two-run difference).
- Documents: a format whose requests miss in `documents-1` or by hand is carried with the miss named; nothing is turned off by a miss alone.

## Questions for Ty (none blocking)

1. The plan reached the session after its first message, as before; it is saved unchanged.
2. Qwen now stays loaded between conversations while she is the Deep brain with her tools on (about 4 GB; your Mac had 2.7 GB available with her loaded). It is what makes her first turn fast. LocAI stops her the moment Deep brain leaves her or her tools go off. My default: keep it.
3. A file attached with "+" gets its copies in your save folder when you approved that folder under "Your documents", otherwise in your first documents folder. My default: as built.
4. PDF out uses macOS's own `textutil` and `cupsfilter`; it is not proven on your Mac. Step 4 is its first run.
5. The PAUSE takes about 35 minutes, not 30. My default: run it as written.

## Status and links

- Kickoff [SESSION_3](docs/build-contract/v6.8.8.9/SESSION_3.md); report [GATE_S3](docs/build-contract/v6.8.8.9/GATE_S3.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); session 2 [GATE_S2](docs/build-contract/v6.8.8.9/GATE_S2.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.8/docs/build-contract

## Continue here (for a builder after Ty's run)

- First fix the three tests the whole manifest found failing at `9cce349c` (GATE_S3, "The whole manifest"): `tai-companion.tsx` (allowed imports for the document card), `v6887-s4-checkup-rows.tsx` (the run line says "· silent ·"), `tai-persona-registry.tsx` (`documents-1.mjs`'s registry entry). They are the tests' own faults, rule 19; none stops his run.
- Read his replay export, the conversation export, the three receipts (numbers only) and the screenshots; fill them into GATE_S3 and BUILD_STATE; then Gate L by its rule. Read the CI run of the session's last code push (the builder has not read it).
- Read `docs/HOUSE_RULES.md`, this file, `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` whole. Rule 20 before each push; paperwork after a green tip with `[skip ci]`.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Never merge or dispatch the grid.
