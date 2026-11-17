# v6.8.7.4 Gate 3 — Continuity

**Linux-verified only.** No new database: the note is one row of a new kind in the existing memory store.

## What was built

| Part | What it does | Where |
|---|---|---|
| The handover note | Three parts: About Ty, In progress, Lately (the last conversations, one dated line each, from the saved summaries). At most 1,400 characters for Qwen and 480 for Apple. Written by Apple's on-device model in idle time after a conversation ends (after the summary is saved, with nothing live); a plain template when the model fails or uses a fact it was not given. It records when it was written and by what. | `memory/handoverNote.ts`, `memory/observer.ts`, `scripts/tai-store/memory.mjs` (kind `handover`) |
| What never feeds it | The explicit-only categories and words, Mail, verified action records, and summaries of conversations that read a private source (each new summary is tagged). | `scripts/tai-store/explicit-screen.mjs`, `noticer.mjs` |
| Loading | Once per conversation at the first turn (at most 800 ms, timed as `handover-note`), then the same text every turn, in the prompt's slow layer. One sentence travels with it: he may use one fact naturally and never recites it. It is not returned by recall, not written back to memory, and cannot reach a cloud request. | `memory/withHandoverNote.ts`, `host.ts` |
| In TAI Memory | The note with when it was written and by what; edit, pin, "Rewrite now". Pinned lines survive rewrites word for word; editing a line pins it. | `components/TaiHandoverNote.tsx` |
| Threads | A conversation Ty starts within four hours of the last one's end carries its saved summary and last two turns as earlier context, with their private-source restrictions. The screen says "Continuing from 2:14 pm" with "Start fresh". Remote, trigger-started and MacGPT conversations never continue. | `memory/thread.ts`, `components/TaiThreadLine.tsx`, `transcriptStore.ts` |
| Recall follows the topic | Memory is searched with the conversation's topic line and the last sentence. A short pointing sentence with no topic recalls nothing. The early search (Gate 1) builds the same query. | `memory/recallTopic.ts`, `memory/withMemory.ts` |
| Check-up skill | "Picks up where you left off": ten quick questions. Five ask about the first conversation (through the carried thread or the note alone); five hold an old unrelated item and pass only if he does not bring it up. The text the models see is produced by the real note and thread code, and a test fails if the two drift. | `scripts/tai-native/evals/` (`picks-up-where-left-off`), `insights/verdicts.ts` |
| Probes | `onit-a-handover-note`, `onit-a-thread`, `onit-a-recall-topic`. The speed check ends its conversation and starts a second one itself, so Ty does nothing extra. | `scripts/probe/probes/`, `telemetry/speedScript.ts` |

## Where it differs from the plan's words

- The thread carries the last conversation's **saved** summary: the in-conversation rolling summary is not saved anywhere.
- Conversations saved before this build are never carried: whether they read a private source is unknown.
- The note is written as a background task behind one function (`scheduleHandoverNote`); it becomes a job at Gate 4.
- "In progress" uses what memory already holds about projects; open loops arrive at Gate 6 (the seam is `openLoops`).
- Unrestricted carried turns can reach Apple's private cloud like any other history. Restricted ones stay on the Mac.

## Only a Mac can prove

The quality of the note Apple writes and how often it falls back to the template; that it is written within the
probe's five-minute wait; that the first conversation's transcript is saved in time for the second to continue it; the
first-turn load time; the Swift for the new skill compiles; real scores on the new skill.

## Verified on Linux (Gates 1–3 together, final run)

| Check | Result |
|---|---|
| Typecheck, production build, preflight, repository hygiene, design lint | Pass |
| Probe kit tests | 117 of 117 |
| Script tests | 583 of 592; the 9 failures are in the five inherited Linux-only files |
| Quick lane | **ESCALATED (E1, E4, also E2/E3 and 18 uncovered `onit-a-*` probe files), not a pass.** It ran 102 protected tests and deferred the rest (about 868 s selected against 240 s) |
| Hand run of the deferred and changed tests | 123 files: 112 pass; 5 need Swift; the others are inherited (`tai-native-rail`, `tai-vision-evidence`, `tai-persona-registry`, `v686-macos27-readiness`, `v6873-desk-routing` two cases) |
| `onit-a` dry run on Linux, nothing posted | Receipt valid: 1 pass, 0 fail, 24 not run (no Mac, LocAI not running) |

Found and fixed by this run: the thread line lived in a folder that must not reach the launcher (moved); the picture
trial's fixture stopped the native fixture from starting in a copied folder (now loaded on first use); one test file was
not registered; one test pinned the old keyword rules.
