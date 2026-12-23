# v6.8.8.11 session 3: report (session 2's smoke fixes, Grok Voice 3.0, her eyes as tools, one context per brain, the deep-first audit)

Kickoff: [SESSION_3](SESSION_3.md). From `4e736c90` on `claude/beautiful-dijkstra-5j1qyg`. Built and checked on Linux. No Swift changed. No provider was called and nothing was spent. Nothing here is owner-Mac acceptance.

## Scope

| Gate | Commit | State |
|---|---|---|
| Kickoff, Ty's session 2 closeout rulings | `399fc6bd` | Done |
| 0: the two looks, the first private-cloud turn, Grok Voice 3.0, the bread question | `7b4245cb` | Built |
| A: `look_camera`, `look_screen`; her kept start after a document | `35efffe8` | Built |
| B: one transcript, one projection per brain | `1db6b971` | Built |
| C: the deep-first audit | `a6d0ec06` | Built |

## Gate 0

- **Handover note and Check-up running** now read at a glance. The note: the Projects lobe burns amber and breathes, streams run home to its neuron, the core and rings take the colour, the rest of her steps back. The check-up: an emerald band passes down the whole network every 3.2 s with a wake and check packets, beside the cluster sweep. Both were judged on before-and-after renders in Chromium, on the stage, on Mini and with reduced motion (the band holds still across her middle). Dreaming's code is untouched.
- **Found while drawing them, fixed:** when a page was busy as she appeared, her first frame's time could be earlier than her clock and her size ran away. With motion on she recovered within a second; under Calm or reduced motion she could stay a dot. It predates this session.
- **The first private-cloud turn** waits for its Terminal window (at most 20 s, and his Stop ends the wait) and is asked once more there. Cloud Pro answers only when the window cannot open. Two calls refused together share one reopening; before, the second read as "tried once and could not".
- **Grok Realtime** is on `grok-voice-3.0`, with xAI's 28 voices by name and tone, in the picker and in the previews. Checked against xAI's pages on 2026-12-22: same endpoint path, session parameters, events and price. The 28 names are from the kickoff: xAI's pages name the list but do not print it in a form that could be read here.
- **g1** ("I want to bake bread this weekend. What flour should I buy?") was already refused by v6.8.8.10 session 1's fix, made after the replays Ty saw. Two neighbours still got through and are closed: a day and time in the sentence beside the question, and a question asked first.

## Gate A

- **The tools.** `look_camera` and `look_screen` are offered to every deep brain while "Camera and screen" is on; to the paid brain only with "pictures and looks" on as well. The picture goes to the brain it was taken for and no other. A replay never opens a camera. When LocAI took no picture, its own line is the reply and she is not asked to answer blind.
- **The private cloud's tool bound** rises from 19 tools and 12,288 characters to 24 and 16,384. With a document, the Desktop Bridge and the Governor's advice on, the short list was already at 11,815 characters; the two look tools take it to 12,722, which would have been refused whole. A replay's full list with a document was already over.
- **Cloud Pro's hand-off line** now names the camera and screen, so "fit check" under Cloud Pro reaches a brain that can look.
- **Sleep Teacher** kept every realtime or starred reply as answered with no tool. It now keeps the tool the reply used, when the student has that tool.
- **The 30.6 s read.** Cause: a file attached in one conversation was let go only by the first turn of the next, after that conversation's start had been read and pinned with the document tool. It now ends with its conversation. Also fixed: the pinned start could stay the old one after a turn without the document, and an answer about a picture made the next turn read its whole start again.

## Gate B

One table (`src/utils/tai/context/budget.ts`) says what each deep brain is sent:

| Brain | Window | Earlier conversation | Request | Older turns become the summary from |
|---|---|---|---|---|
| On this Mac | 16K (its profile) | 7,371 characters | 64 messages, 230 KB | 6,000 characters |
| Private cloud, Cloud Pro | 32,000 | 24,000 | 80, 256 KB | 20,400 |
| Paid | 64,000 | 60,000 | 160, 384 KB | 51,000 |

The summary is still made from 6,000 characters for every brain, so it is ready when he goes back to a local model. The kickoff placed the choice in `hybridBrain.ts`, which knows only the brain in the seat. A turn that falls to another brain would have carried the first one's view, so both views go with the turn and the responder that answers takes its own.

## Gate C: the audit

The rule, now in one place (`host.ts deepFirstReadyOf`): deep brain first applies when the brain a turn comes to, or the one it hands a turn on to, can use her tools now.

| Setting or state | Before | Now |
|---|---|---|
| `Hub jobs` on or off, all seats | Deep-first (v6.8.8.10 Z0.1) | Same; a turn that names the Hub is the Hub's |
| Desk Lab switch on, not running | Deep-first | Same |
| Desk Lab running, she may see the desk | The on-device decision | Same, on purpose: the desk's look needs it |
| Paid brain ready | Deep-first | Same |
| Paid card chosen, `Paid brain` off or Zero-egress | The next brain is judged | Same |
| **Paid card chosen, no key** | **Split, every turn** | The next brain is judged |
| Cloud Pro as his choice, private cloud well | Deep-first | Same |
| Local seat, tools on; worker ready or startable | Deep-first | Same |
| Local seat, tools off | Split | Same (no tools to go first with) |
| **"Qwen first" with the private cloud or a paid card in the seat** | **Deep-first, but she was given no tools** | Judged as the local seat, with her tools |
| "Apple first" | Deep-first anyway | Same; see the question below |
| **Private cloud at its limit or window closed, fallback ends at the local model with tools on** | **Split** | Deep-first; Cloud Pro may hand the turn to her |
| Same, fallback ends at asking him, or her tools off | Split | Same: no brain with tools is next |
| **Window reopened seconds ago** | **Split for up to 15 s more (a kept reading)** | Read again at once |
| **Apple Intelligence off, or failed once in the conversation** | **Split for the rest of it** | Deep-first (only the command read needs Apple) |
| **Document in play, "find the typo in this document"** | **Taken for a file search** | The document's turn |
| Desktop Bridge, Governor's advice, Shortcuts, Web pages on or off | Change her tools, never the path | Same |
| Calendar questions LocAI's rule reads itself, a file search, small talk and sums | LocAI's own rules | Same |

## Where this differs from the kickoff

- `[Rolling summary]` is also used when it is behind by more than four turns, if the whole conversation no longer fits the local window: before, the oldest turns were cut away with nothing standing for them.
- The model on this Mac now uses her tools however a turn comes to her, once his switch says so. v6.8.8.9 session 1 had pinned "never as the understudy"; that test is rewritten.

## Checked here

`npx tsc -b`, the design check, the repository hygiene check and `node scripts/preflight.mjs` are clean. New tests: `v68811-s3-gate-0`, `-gate-a-look`, `-gate-a-prefix`, `-gate-b` and `-deep-first-audit` (1,024 rows against an expectation written apart from the code, and the app's own readiness check). On the code before this session, 9 of the 10 prefix tests and 14 of the 16 look tests fail.

Of the 450 files in the push check, 437 tests pass and three are helpers with nothing to run. The other ten:

- Eight need a Swift compiler, which this container lacks: `tai-ambient`, `tai-senses`, `tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`, `v686-mic`, `v6862-apple-tools`, `v6886-s5b-gate-r-voice`. All fail the same way at `4e736c90`.
- `tests/support/rail-layout/entry.tsx` is the page a test opens, not a test.
- `v6873-replicator.tsx` timed out beside three others and passes alone.

**A false pass, caught.** `node scripts/run-bundled-test.mjs <file>` runs nothing and exits 0: the file has no command line. The builder and a test agent both took such runs for passes until a test that had to fail did not. Everything was run again with a runner proven to fail on a failing test; seven real failures came out (one a fault in the new pinning, fixed; the rest tests pinned to old rules). A task to give the repository one honest command is suggested to Ty.

## The CI run

[51096485471](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51096485471) on `d29b7bee`: **green in 6 min 35 s** (the quick lane took 5 min 7 s of it). The receipt is valid: 9 probes passed, 0 failed, 7 did not apply.

- **Quick lane:** 453 files, 452 passed, 0 failed, no escalation. One failed once and passed on its rerun; the receipt keeps the count, not the file's name.
- **Swift:** none changed. The four kept apps were reused (0.2 s) and the four native simulations did not run. The eight files that need a Swift compiler, which this session's code reaches by import, passed there.
- **Longer than the few minutes the kickoff hoped for:** 56 changed files reach nearly half of the tests, and the slowest one alone took 58 s.
- **Left to the grid:** eight milestone-tier files that touch this session's code. They were run in the container after the push and pass.

## Not proven here

- Everything on RESUME's check: a real look on each brain, Grok Voice 3.0 connecting, the private cloud's window opening inside the first turn, the two looks on Ty's screen.
- Whether xAI takes all 28 voice names. Its docs now show `api.grok.com` in their examples; LocAI still connects to `api.x.ai`, as the kickoff names.
- How often a small local model calls `look_camera` when he does not ask for a look. The description says never on her own; only his Mac can measure it.

## Ty's rulings at the close (2026-12-22)

Carried by session 4's kickoff ([SESSION_4](SESSION_4.md)).

1. **The Desk Lab's routing:** kept as built. The Desk Lab runs only when it is opened, and a pointing question such as "what is this?" does not name the desk.
2. **"Apple first" (the Local brain three-way switch):** remove it. The code goes in session 5, with the right siderail's locked overhaul.
3. **TIA's supporting spaces, the mockup:** locked for session 5: four-room Abilities; Memory as a master and detail view with editable labels, one-hop links and the Briefing Card; Check-up in three views with six-brain Health charts and the runner lifted to the app shell; Voice untouched; System & Remote; a four-block right siderail with MacGPT under More brains. Session 4 builds the memory routes that Memory view reads.
