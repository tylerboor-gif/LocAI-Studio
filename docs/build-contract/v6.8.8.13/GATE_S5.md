# v6.8.8.13 session 5: report

Kickoff: [SESSION_5](SESSION_5.md). Plan: [PLAN](PLAN.md). Branch `claude/stoic-wright-a45yj5`, from session 4's tip `0fd415b8`. `package.json` stays 6.8.8.12. **No Swift changed; no Mac app is rebuilt.** No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance, and nothing is released.

**CI:** run [51703629585](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51703629585) on `ae899992` was red on 5 test files, all fixed. Four met a fault of this session: an import that let the Hub's files reach your Shortcuts code, a measurement that needed a browser function a test page lacks, a test text missing from the instruction registry, and a test pinned to the old markup. The fifth, for Today, broke by itself in the first hours after midnight, whatever the code; it keeps its own clock now. The fix's run [51711081401](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51711081401) on `ccd0e12f`: **green**. Together they cover every change here.

**Commits:** the kickoff `f351b595`; Gates 0, B1 and C `a115898d`; Gates A and B2 `4e81fb05`; the review's fixes `1b05ed99`, `da540813` and `8aa1d2b1` (all with the skip marker); the CI push `ae899992` and its fix `ccd0e12f`.

## Your ruling (Gate 0, 24 December)

A paired phone may choose a paid brain while the Mac is on a free one. It is for the phone's own messages only, under the phone's daily limit.

| Item | State | Where |
|---|---|---|
| Start gate; the kickoff saved | DONE | `f351b595` |
| 0 A phone's own paid brain | DONE | `src/utils/tai/link/mindSide.ts:140`, `scripts/remote/tia-link.mjs:314`, `scripts/remote/remote-tai.mjs:100`, `src/utils/tai/brains/paidChoice.ts:95` |
| 0 The daily limit, held for each call in flight | DONE | `scripts/remote/remote-tai.mjs:305`, `scripts/remote/link-rules.mjs:90` |
| 0 System & Remote says which brain a phone uses | DONE | `src/components/TaiRemoteAccessPanel.tsx:108` |
| A Capability and switches, off by default | DONE | `src/utils/tai/capabilities/declared.ts:256`, `src/utils/tai/sourcePolicy.ts:35` |
| A The tool and its reads | DONE | `src/utils/tai/turn/tools.ts:229`, `src/utils/tai/senses/locaiCode.ts:31`, `src/utils/tai/turn/deepTools.ts:528` |
| A Offered to brains and cloud voices | DONE | `src/utils/tai/host.ts:248`, `src/utils/tai/brains/realtimeTools.ts:78` |
| A The launcher's rules for these reads | DONE | `scripts/repo-reads.mjs:28`, `scripts/dev-local.mjs:746` |
| B1 GPT-6.3 Astra | DONE | `src/data/exactModelContracts.ts:345`, `src/utils/openai.ts:120`, `src/utils/hubModelContract.ts:161` |
| B2 The launcher makes the session | DONE; never spoken to OpenAI | `scripts/locai-openai-live-broker.mjs:19`, `scripts/openai-live-wire.mjs:60`, `scripts/locai-local-services.mjs:179` |
| B2 The voice, its card and its cost | DONE; never spoken to OpenAI | `src/utils/tai/openaiLiveAdapter.ts:97`, `src/utils/tai/modelConfig.ts:170`, `src/utils/servicePricing.ts:56` |
| B2 Zero-egress | DONE | `src/utils/egressDoor.ts:57`, `src/utils/tai/host.ts:194` |
| C1 System & Remote in two independent columns | DONE | `src/components/TaiAppHost.tsx:989`, `src/styles/98-v68811-tia-pages.css:142` |
| C2 Apple Intelligence under "More brains" | DONE | `src/components/tai/TaiConversation.tsx:570` |
| C3 No "Companion" title | DONE | `src/components/StudioRail.tsx:151` |
| C4 Mini-TIA in a header row's empty part | DONE | `src/components/tai/useTaiDock.ts:45`, `src/components/tai/useTaiDock.ts:220` |
| C5 Finished models fold away | DONE | `src/components/NewModelsSpace.tsx:331`, `src/components/NewModelsSpace.tsx:400` |

## What it does now

**A phone's brain.** A phone may pick a paid brain for its own messages, also when the Mac is on a free one. The Mac's choice is never changed by a phone's paid pick, also when the Mac is itself on a paid brain. Each of the phone's paid calls is held against its daily limit, at $0.25 while it is in flight. The pick is kept in the launcher's memory for this run only. A free pick, removing the phone or turning access off ends it. The older `/remote` page and the Ask shortcut use the Mac's brain. Web search and the fast price are on for a phone only while they are on at the Mac. A slow answer keeps its $0.25 held until it ends, and then its real cost is counted.

**She reads LocAI's own code.** `locai_code` searches, outlines and reads lines. It is off until you turn on "Read LocAI's source code" (Abilities › Permissions & Sources › Mac & files). A paid brain or a cloud voice needs "Cloud may see" on as well. She gets up to 4 reads a turn, each at most 160 lines and 6,000 characters, 16,000 in all. A paid brain that may not see LocAI's source answers without it. An answer made from the source keeps its mark in this conversation and in the next one, so a paid brain that may not see the source is not sent it. Her memory keeps only that she answered from the source, never what the code said: code goes stale, and she can read it again.

**GPT-6.3 Astra** is listed everywhere models are. It has no Pro mode, no Ultrafast and no temperature. Fast costs 2 times as much. Above 272,000 input tokens the long-context price applies. It is not in the grandfather list, and `tests/exact-models/v6884-integration-gaps.ts` passes unchanged. The Hub's audio input for it is "unknown" (there is no proven route), and Batch is left unknown.

**GPT Live** (`gpt-live-1.2`) is a paid cloud voice.

- OpenAI's Live service has no short-lived key for a page. So the page makes a WebRTC offer, the launcher posts it with your key (through LocAI Vault when Vault holds it), and only the answer comes back.
- The Live model calls no tools itself. A second OpenAI model (GPT-6 Luna) works them, and its tokens are added to the session's cost.
- $0.05 a minute by the second, 15 seconds at least. No live video is shared, so the $0.07 rate never applies. The $0.02 standby rate is counted if OpenAI pauses a session.
- "How soon she speaks" is Low, Medium or High. 23 voices, Marin by default. Sessions of 1, 2 or 5 minutes.
- Zero-egress refuses a start and ends a running session. The page's own door now also shuts WebRTC.

**Five page fixes.** System & Remote's short cards flow in their own column. Apple Intelligence waits under "More brains". The stage has no "Companion" title. Mini-TIA may sit in the empty part of a page's header row. New models folds what is wired in under "Wired in recently (N)".

Mini-TIA was measured in a real browser on 6 pages at 1440 and 1920 wide against the old build: she never covers more than before, and three spots she used to cover are clear. Seen and not changed: on Activity at 1440 with the launcher down she still rests on the edge of the approvals card, exactly as before this session.

## What the review found

Reviewers attacked the finished code, then the fixes, then the fixes of the fixes. **31 faults were confirmed by running the code, then 25 more in the fixes themselves.** All are fixed but one, which is a rule and not a fault (below). The ones that mattered most:

- **System & Remote said your messages at the Mac do not reach the phone's brain.** They can: a phone's message goes with the conversation before it. The sentence is true now. See question 2.
- **A paid brain could be sent LocAI's source with the switch off,** through the older ability's card.
- **Typing while GPT Live was connecting** ended in an error with no Stop button, and the microphone then opened anyway.
- **A "Yes" said right after her question was thrown away,** and a session OpenAI had made could leave no row in your ledger.
- **A phone's slow paid answer was not counted against its daily limit.**
- **Mini-TIA stayed on a page's title** when the title changed under her.
- **My first fix made a paid brain refuse any question that mentions LocAI.** It answers now, without the source.

The rule: what she says from memory follows "her memory of you", as it does for your calendar and notes. So if she once explained her code and later repeats it from memory, a paid brain that may see her memory of you can be told it.

## Where the kickoff and the facts differed

- **The tool limits are 26 tools and 16,384 characters, not 24.** The longest private-cloud list is now 26 tools and about 16,171 characters. **The next tool needs room made first.**
- **`/repo/index-summary` had no names for one file,** so `?path=` was added to it.
- **TIA could run one tool call a turn.** A search alone says where, not what. A bounded chain was built for `locai_code` alone.
- **Two holes in the launcher's reads, both older than this session, are closed.** A link inside the repository could lead a read outside it, and `scripts/*.env` files could be read.
- **There is already an ability "Read LocAI's own source"** (Web & browser), beside the new one. See the question below.
- **GPT Live has no short-lived client secret,** and its WebSocket wants the key itself, which no page may hold. LocAI uses WebRTC only.
- **OpenAI's documentation pages could not be opened from the build container.** The wire was built from the types in OpenAI's own SDK (npm `openai` 7.82.1) and the kickoff's facts.
- **The "Companion" title is drawn in `StudioRail.tsx`,** not `TestLabShell.tsx`.
- **Mini-TIA's header strips are measured by what they show.** The kickoff named their direct children, but those are full-width rows too and would have built the same wall.
- **GPT-6.3 Astra now leads its line,** so in Squad GPT-6.2 Astra counts as older.

## Not done and not claimed

- Owner-Mac acceptance, a version bump, CLOSEOUT, a pull request, the milestone grid and the merge.
- **GPT Live has never spoken to OpenAI.** It was checked in a real Chromium against a stand-in OpenAI: the voice arrives, Stop silences it, a photo is scaled to fit one message. The first real session is yours, and it is the thing most likely to need a fix.
- A real call to GPT-6.3 Astra. Its facts and prices come from the kickoff.
- A phone's paid pick on a real iPhone, and `locai_code` asked of a real model.
- A phone's pick of a *free* brain still changes the Mac's brain, as in session 4, unless it is the one the Mac is on. Gate 0 changed only paid picks.
- Seen and left, older than this session: right after a phone's paid answer, the Mac's next reply is stored with the paid model's name in one field of its record. Every screen names who answered from another field, which is right.

## Questions for you

1. **Two abilities read LocAI's code.** "Read LocAI's source code" (new, Mac & files) and "Read LocAI's own source" (older, Web & browser). Should the older one be removed, or the two merged?
2. **May a phone's paid brain read what you said at the Mac in the same conversation?** It does now, as any brain you switch to does; your private sources stay out unless you let cloud brains see them. If you want it strict, the phone's brain would see only the phone's own messages and lose the thread. I would keep it as it is.

## Tests

New: 8 test files. Rewritten or extended: the older ones the change touches. Each is in [TEST_DISPOSITION](../../TEST_DISPOSITION.md).

Run here: the new and directly touched tests, plus several hundred related files found by search during the gates and the review. By the kickoff, no 500-file sweep was made; the push list is 634 files and the CI Mac is the lane. Files that cannot run on Linux say "Swift toolchain missing". Also run: `npx tsc -b`, `npm run check:design` (no new allowlist entry), `node scripts/check-no-artifacts.mjs`, `node scripts/boot-check.mjs` (56 views, 0 failed) and preflight.
