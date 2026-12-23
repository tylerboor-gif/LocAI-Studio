# v6.8.8.11 session 4: report (the single-test command, her memory's labels, links and word index, the Briefing Card, `recall_past`)

Kickoff: [SESSION_4](SESSION_4.md). From `acfb2cf1` on `claude/beautiful-dijkstra-5j1qyg`. Built and checked on Linux. No Swift changed. No provider was called and nothing was spent. Nothing here is owner-Mac acceptance.

## Scope

| Gate | Commit | State |
|---|---|---|
| Kickoff, Ty's session 3 closeout rulings | `282b885a` | Done |
| 0: `node scripts/run-bundled-test.mjs <file>` | `4b2f8968` | Built |
| A: labels, links, the word index, the curation routes | `b3befaba` | Built |
| B: three-signal recall, the Briefing Card | `b3befaba`, `6c4ab7a2` | Built |
| C: `recall_past` | `6c4ab7a2` | Built |

## Gate 0

The command exits 0 only when every named file ran and passed, 1 when one failed (an assertion, a build error, a signal), and 2 when something named could not honestly run: no file, a missing file, a helper or page under `tests/support/`, or a file with no assertion in it. Everything named is checked before anything runs. One trap found on the way: `node --test` started inside another test run skips every file and exits 0, so the command takes that marker out of its child's environment.

## Gate A: labels, links and a word index

- **Nothing existing is rewritten.** The migration adds three columns with defaults and two tables. When the store opens, the word index is made to match the memories and a memory with no labels gets LocAI's own. The same check runs at every opening, so a memory an older LocAI added, changed or deleted in between is picked up.
- **Labels.** The noticer's one read now asks for topics as well; when nobody gives any, LocAI takes two to four from the title and the words. Labels Ty sets are locked.
- **Links.** A new memory is linked to at most three others: two shared topics, or one and similar words. A pair Ty takes apart stays apart. LocAI's own action records are never linked.
- **A delete is a delete.** It now also takes the word index row, labels, title, links, the content words Apple's tagger kept, and any line of the note or card that quotes the memory.
- **Sleep** gains one step, `tidy`: topics written two ways become one, labels made from bare words are made again once the tagger has read them, and links are refreshed. A second pass changes nothing.
- **Pinned.** A memory pinned to the card does not fade, and sleep never retires, demotes or rewords it.

**Found and fixed: two leaks in what a delete left behind.** Neither is new to this build.

- The content words of a deleted memory stayed in the `words` table. The migration clears the ones already there.
- The title (`subject`) of a deleted memory or conversation stayed on its row.

SQLite's word index has the same habit: it keeps a deleted row's words until a later merge. It is told to erase them at once (`secure-delete`).

## Gate B

**Recall** reads three signals: his words in any form over the text, title and labels; the topics he names; and Apple's sentence embedding.

- A memory with either of the first two is recalled at the similarity it always needed (0.2).
- One with neither is recalled on meaning alone at 0.58 or more, at most three, never for a sentence that names nothing. It is judged on his sentence, not on the topic line that rides with the query; judged on both, a chat about the studio would have made studio memories "close" to a question about a pan.
- Up to two memories linked to the best hits come along, and up to two past conversations plainly about the question, after the facts and with their dates. None ride along in a replay.
- Speed here, 200 memories with 512-number vectors: 6 ms typically, 11 ms at the 95th percentile. With 2,000: 54 ms. Most of the old time was reading every vector out of its JSON on every search; they are now read once.

**The Briefing Card** is made from the live memories each time it is read, so a deleted memory is off it at once. Only the lines Ty pins or edits on it are stored.

| Part | Holds |
|---|---|
| About Ty | Memories he pinned, then up to four he told her |
| Topics | Up to six labels, each with its number of notes and chats and what they are about |
| Recent conversations | The last three, by date, title and labels |

- It obeys the handover note's rule on what may go in: nothing about health, money or other people, and nothing from Mail or from a conversation that read a private source.
- At most 1,000 characters for a deep brain; one line of topics inside Apple's 480.
- **Where it sits.** At the very end of the system message, the same on every turn of a conversation. For the model on this Mac it comes after the tools' rule, because it is the one part a new conversation changes and what is before it can stay cached. When the handover note is rewritten after a conversation, the kept start is read again then, in idle time.
- A paid brain is given it only with "her memory of you" on.

## Gate C: `recall_past`

| Who | Offered | Given |
|---|---|---|
| The model on this Mac | With her tools on | Everything |
| Private cloud | With its tools on | Nothing from Mail, nothing from a conversation that read a private source |
| Paid brain | Only with "her memory of you" on | What may stand on the handover note |
| Gemini Live, Grok | Only with tools in cloud voice sessions and "her memory of you" on | The same as a paid brain |
| Cloud Pro | Never (it takes no tools) | |

- A search by words, a topic, or both; an unknown topic falls back to the words. "What did we talk about last time?" gets the newest conversations, said to be that.
- At most 2,400 characters, each conversation with its date. When nothing is found she is told so, and told not to guess.
- In a replay the launcher itself searches only what the replay kept.
- The turn's record keeps the outcome and a count, never a word.
- A switch turned off in the middle of a conversation is obeyed: the call is refused.

## Where this differs from the kickoff

- **The card's own lines are not stored**, only Ty's. The kickoff has sleep rebuild the card; it is rebuilt on every read instead, so it cannot go stale or keep a deleted line.
- **`tests/support/` is refused by folder**, and any other file by having no assertion in it. The kickoff asked for "produces no assertions", which cannot be known before running it.
- **Both tool limits rise from 24 to 26**, in the private cloud's service and the local worker. The live lists fit well inside 24. A conversation replay gives every brain the full list, and with every switch on that is 25 with `recall_past`, which would have been refused whole.
- **The tools' rule gains one line** while `recall_past` is offered, as it has for the desktop and look tools.

## Checked here

`npx tsc -b`, the design check, the repository hygiene check and `node scripts/preflight.mjs` are clean. The push check ran 444 files on the final code: 433 passed.

- Nine of the other eleven need a Swift compiler, which this container lacks, and fail for that reason only: `tai-ambient`, `tai-senses`, `tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`, `v686-mic`, `v6862-apple-tools`, `v6884-turn-native`, `v6886-s5b-gate-r-voice`.
- `v6862-verification` found the source name it guards written out in one of this session's new test files. The new test names it once now; the guard is unchanged.
- `v6865-live-beats-background` waited a fixed 5 ms and lost beside other tests. It now waits for the event.

Both were run again after their fix and pass. Only test files changed after the check.

**The upgrade, on a memory file written by last session's own code** (300 memories of every kind, one deleted, a note with a pinned line), under Node 22 and Node 24:

- Opened by this build, every old column of every row, the learned log and the settings are identical. The first opening takes about 0.1 s.
- Opened by last session's code again, which added one memory and deleted another, then by this one: the new one is found, the deleted one is not.

**Faults the new tests found in this session's own code, fixed:**

- In a replay, a memory the replay kept could name one of Ty's own among what it is linked to.
- Undoing sleep's rewrite left the topics made from the rewritten words, still findable.
- A sentence that names nothing could recall on meaning alone while Apple's tagger was away.
- Topics made from words an older LocAI had since changed stayed.
- A replay's full tool list was one over the bound (above).

## The CI run

First run: [51121981038](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51121981038) on `1f49c290`, red, 8 min 53 s. 12 of 13 steps passed; the quick lane passed 529 of 530 files.

- **The one failure:** `v6889-s1-gate-c`, a proof about her warm read after a turn. The first warm read now waits for the Briefing Card, and under Node 24 it came after that test's very quick turn. In the app a late first read is skipped when the turn has already read the same start. The test's turn left out his conversation style, which the app always sends, so the two starts differed. The test sends it now; no app code changed.
- **Why it was not caught here:** the container starts on Node 22 and the Mac has 24. The whole push check was run again under Node 24: 434 of 444 pass, nine need a Swift compiler, and `v6882-ui-notes` fails every time under this container's Node 24.24. It fails the same way there on session 3's code, passes here under Node 22, and passed on the Mac in the run above. Its cause was not looked for: it shortens a fade to 60 ms and then expects to see what fades. (The commit `4ddcefa9` said here that it passes alone; that was wrong.) `docs/TESTING.md` now says to use it.

The fix's run: [51126325682](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51126325682) on `4ddcefa9`, **green in 1 min 43 s**. The receipt is valid: 9 probes passed, 0 failed. The lane ran the failed file, what the fix touched and the always-on tests: 31 of 31 files.

- The kickoff asked for one CI run; it took two, the second for the test above.
- **Swift:** none changed; the four kept apps were reused.
- **Escalation:** the first run reads E1 for `scripts/run-bundled-test.mjs` and `suites.ts`. The grid at the build's end answers it.

## Not proven here

- Everything on RESUME's check, above all the upgrade of Ty's own memory file.
- The 0.58 floor. It is above every unrelated pair measured on Ty's Mac (0.41 to 0.53), but no pair of his own that should be found by meaning alone has been measured. The turn's record says `embedding` when a recall rested on meaning alone, so his own turns will show it.
- How good the labels from Apple's model are, and how often a small local model calls `recall_past` unasked.
- How long the re-read of the kept start takes on his Mac when only the card changed.
