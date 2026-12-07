# v6.8.8.6 session 6B: Gate C (session 6B): conversation, by design

Base: `b121e3b8` (Gate E's push). Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_6B](SESSION_6B.md). Code is `ad5c7d1f` (C1, C4), `85f55566` (C1 measurement, C2), `7d897cbb` (C5, C6) and `a6f6cb14` (C3, C7); tests are `4b7678cb` and `dab8e96e`; this report is in this commit. Built and checked on Linux; nothing here is owner-Mac acceptance. Every model-behaviour choice below is Ty's route-1 run's to confirm. (The session-3 [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.6/GATE_C.md) is a different gate.)

"route-1" is the probe Ty runs on his Mac that asks Apple's on-device model the same questions many times and counts right answers. "The query writer" turns what he said into a search query, and says which kind of ask it read. "pcc" is the private cloud. "The routing decision" is Apple's read of each turn; its `needs_fresh_information` field says the turn needs the web. "The deep seat" is the larger model that answers when the light seat cannot. "The noticer" reads finished turns for things worth keeping. "LocAI Voice" is the Mac app that listens and plays her voice. "LocAI Senses" is the Mac app that runs Apple's on-device model for turns.

## C1: one way into a search

**Asked.** A search starts from what he meant, not from lead words or a hand-up. A lookup that ends early still says how it ended.

**Found.** Every turn after a reply of hers that asked him something, or after a search, went to the query writer, and its word "search" alone started a lookup (tai-mxchz042: the ADHD disclosure searched, then searched again on "remember my Chicago trip"). A seat's hand-up (Apple's, or the deep seat's typed NEEDS_WEB) was a third way into a search. The lead-word rule `explicitWebQuery` was a fourth. Separately, "Checking web data for likes." alone (tai-mxchfqlf r2): a lookup that ended before an answer (no results, no page, an empty answer) returned its line without saying so, after the bridge line was already said.

**Built.**
- `queryWriter.ts`: the writer says which kind of ask it read: question, yes to her offer, again, or none. Apple types it as `asks`; the private cloud leads with SEARCH, YES, AGAIN or NO SEARCH.
- `startsSearch`: a fresh-marked turn searches whenever the writer wrote a query. Any other turn searches only for a yes after her reply asked him something, or a retry after a search. "No search" stands everywhere.
- `LIVE_QUERY_WRITER = 'pcc'` (Ty's route-1 on `e31728bc`: 22 of 25, median 667 ms; Apple 18). A conversation holding private-source facts is written by Apple on the Mac. The brain's exchange path is skipped on a fresh-marked turn.
- A hand-up starts no search. The deep seat is no longer offered the hand-up line. Its no-later-line now says to say so in a few words and offer to look it up; his yes then searches.
- `explicitWebQuery` and its two uses are deleted. "Search for X" is now the routing decision's needs-fresh field. Its description gains "Also true when Ty asks her to search, look up or check something online." (wording `asked`, live; `trained` is today's text; `ROUTER_VERSION` 9). The second use (the model-facts run from an explicit ask) is replaced by the fresh path, which already starts that run from the written query.
- The detached-lookup job (Ty's off-by-default setting) served only the explicit branch and has no caller now.
- A lead line is never the whole reply: whatever a lookup ends with is said after the lead. An empty answer from pages says "I read N pages for that but found nothing I could use, so I won't guess."
- route-1 measures: the 25 query cases scored by the host's rule (each carries `fresh`; floor 22); 13 must-not-search cases n01 to n13 end to end (a disclosure after her question, two "remember...", an answer to a question that offered nothing, two thanks, a new topic after a search, the two E4 sentences, a sentence naming the practice site, a disclosure about his sister, a commitment), where the bar is all 13 unsearched; and both needs-fresh wordings on six explicit cases e01 to e06 and the 61 routing cases. route-1 names `LIVE_QUERY_WRITER = 'apple'` if pcc misses a bar and Apple meets it, or says neither qualifies. It names the one-line change if `asked` misses any explicit case or drops routing below 47 while `trained` holds it.

**Built differently.** pcc went live before Ty's measurement (the measurement needs his Mac); route-1 names the change back.

**Also not changed.** The ask-first yes/no in a restricted conversation still uses a yes/no word rule (`webLookup.ts` YES/NO), a phrase list carried to v6.8.8.7.

**Tests.** `scripts/probe/route-1.test.mjs` (53); `tests/live-session/v6886-s5b-gate-r-query.ts` (31); `tests/live-session/v6886-s5b-gate-r-route.ts` (17); the rewritten lookup files listed below.

**Not verified on Linux.** pcc's and Apple's real writer counts, the must-not-search bar, and the `asked` wording's scores. All are route-1 on Ty's Mac.

## C2: the check-up said 7 of 7, a turn said 0 of 7

**Asked.** Why the check-up's identity answers pass when a real turn does not.

**Found.** The check-up asks i01 to i07 in a plain Apple session with the light instructions and no profile, no tools, default options (LocAIEvals `Core.swift` `AppleSubject.answer`). A turn asks in LocAI Senses' profile session (`AppleTurnProfiles.swift`: Dynamic Profiles, the light profile, its history view and tool hook). route-1's identity part uses the profile session without tools and still gets 0 of 7, so the profile session itself is the difference that matters. This is inference; it is not proved off the Mac.

**Built.**
- route-1 prints Apple's raw light answers to i01 to i07 (clipped to 160) in the detail.
- Two identity routings (`intents.ts` `IDENTITY_ROUTINGS`): `about-her` is an extra intent choice, validated as locai-help, marked aboutHer, always sent to the deep seat whatever the fast set or a pin; `locai-help-wide` has the intent description name questions about her under locai-help. `LIVE_IDENTITY_ROUTING` is null. With `locai-help-wide`, locai-help is already outside the fast set, so it reaches the deep seat as any locai-help question does.
- route-1 measures each on the 61 routing cases (held at 47) and on i01 to i07 (routed deep), prints r44's and r45's intent under each, and names the one-line change. The repeat check stays.
- The check-up: `scripts/tai-native/evals.mjs` `runIdentityRows` asks Apple's identity cases through LocAI Senses' light profile as a turn does, and replaces the Swift step's Apple identity rows (the private cloud's stay). Without profiles the rows are "not run" with the reason.

**What the count becomes.** Not known off the Mac. It is expected to fall from 7 of 7 to what route-1's identity part shows (0 of 7 on `e31728bc`) until the routing winner is live. That is the point: the check-up now reads what Ty hears.

**Tests.** `scripts/tai-native/evals.test.mjs` (22); `scripts/probe/route-1.test.mjs` (53).

**Not verified on Linux.** Apple's answers in the profile session; which routing wins.

## C3: "Remember that I live in Raleigh"

**Asked.** When he tells her to keep something, she keeps it, says so, and takes a correction.

**Found.**
- Hold: `n1a` says "tells her something" is none and has no choice for "keep this", so "Remember that I live in Raleigh" fell to hold, the nearest (`intents.ts` n1a).
- The light seat's echo: it sees only the last eight entries and can call no tool, and it repeated his sentence. Where the calendar line came from could not be pinned without his turn record.
- r50: the intent is read by the routing decision, whose intent field has no line describing `memory`. No request wording can move it. route-1 prints r50's intent and says so.

**Built.**
- Candidates `n1k` (a `keep` choice) and `n1s` (save widened to "remember this about me"). `LIVE_REQUEST_WORDING` stays `n1a` until Ty's run. Ten new request cases q26 to q35 (eight keep asks and disclosures, two must-not-change), scored per wording. route-1 reports r50.
- The keep path (`memory/keepTold.ts`, launcher route `keep-told`, noticer read and rules) runs before the reply, keeps it in her memory (TIA > Memory), and gives the reply seat a line of what was kept.
- His correction right after ("no, Durham") is read once more against the memory just kept and replaces or removes it (`replaceKept`; only a memory she wrote from his ask in the last 10 minutes).
- No double keep: the observer waits and skips a kept turn; the noticer skips kept turns.
- His message said back on the light seat is a non-answer (`opensWithHisWords`, at least four words; a reply that quotes a few of his words is not caught). The deep seat answers.

**Built differently.** The existing correction path refuses core memories, so it is not used. A kept "I live in Raleigh" is a core fact, and `replaceKept` is limited to what she just wrote from his ask.

**Not built.** A description line for `memory` in the intent field as a measured candidate (r50). `learner.ts`'s phrase rule stays until a keep wording is live (then it is retired with its tests). The keep path is not reachable live until `n1k` or `n1s` wins.

**Tests.** `tests/live-session/v6886-s6b-gate-c-keep.ts` (5); `scripts/tai-store/keep-told.test.mjs` (11); `tests/live-session/v6886-s4-gate-s.ts`; `scripts/probe/route-1.test.mjs` (53).

**Not verified on Linux.** Which wording wins; the hybridBrain keep branch and the observer's wait, which are not reachable under `n1a` without a build-time variant bundle (their pure parts are proved with the wording passed in).

## C4: own-call is live

**Built.** `LIVE_ACT_ARRANGEMENT = 'own-call'` (9 of 10, request 22, routing 47, no added wait on `e31728bc`). The errand pill stays; it no longer hides once an arrangement is live.

**Tests.** `tests/live-session/v6886-s5a-gate-f.ts`; `tests/mounted-ui/v6886-s5b-errand-pill.tsx` (3).

**Not verified on Linux.** Act-for-me on Ty's Mac.

## C5: how long a quiet stretch lasts

**Asked.** A setting for how long she listens in silence.

**Built.** TIA > Voice "Stop listening after quiet" as a pill row: 1, 2, 5, 10, 30 minutes; default 5 (`ttsPrefs` `quietMinutes`). The length is fixed at connect and sent as `idleSeconds`; a session already listening keeps its length. Her closing line says the length ("1 minute", "N minutes").

**Tests.** `tests/live-session/v6886-s6b-gate-c-voice.ts` (6); `tests/mounted-ui/v6886-s6b-quiet-pills.tsx`; `tests/live-session/v6886-s5b-gate-r-voice.ts`.

**Not verified on Linux.** The row on Ty's screen and the line spoken.

## C6: the start loses his first words

**Asked.** Why the first words after "listening" are lost, and why one start took 7 seconds.

**Measured.** LocAI Voice times the start from the page's ask (`askedAt`): each start stage, first audio to the recogniser, each restart with its end time, and where his first word began. It is in the voice report, the voice log and turn-1's receipt (restarts in the first 10 s, ms to first audio, ms to listening, first word before the last restart 1/0).

**Causes, from the code, not proved on the Mac.** With the BLUE as the default input the route sets no device, so voice processing is turned on (`InputChoice.swift` `voiceProcessingPlan`). Apple's voice processing binds the built-in device's path, the format changes after start (6 to 2 channels), and a change within 4 s restarts capture in place. The page showed "listening" at engine start, before audio reached the recogniser and before that restart, so his first words were lost. The 7 s: the code does not say. The new stage timings split it (rule 15: no fix without a receipt).

**Did.** The second option: the stage shows "listening" only after a native `captureSettled` event (at least 4 s after engine start while the restart window lasts). An older helper without the event keeps the old behaviour. Fixture sessions are not exercised by it.

**Tests.** `tests/live-session/v6886-s6b-gate-c-voice.ts` (6; the Swift is read, not run); `scripts/probe/turn-1.test.mjs` (18).

**Not verified on Linux.** The Swift (no toolchain here; it compiles first on the CI Mac), the timings, and whether the first word is now kept.

## C7: r5 and the noticer's unsteady reads

**Found.**
- r5: the noticer keeps at most five per session in reading order. A wrong keep of the one-off request or passing remark took the fifth place, so the commitment sentence was never read (`noticer.mjs` per-session limit).
- n2 and n7 were unsteady: temperature 0 still used Apple's default sampling, and no category fit a one-off request or a passing remark.

**Built.** Greedy sampling for the noticer's read only. Two non-keepable categories (one-off request, passing remark). A turn the limit leaves unread is named `per-session-limit`.

**Tests.** `scripts/tai-store/keep-told.test.mjs` (11); the unchanged noticer files listed below.

**Not verified on Linux.** Not provable off the Mac. Ty's closing check-up is the proof: r5 passes, n1 and r4 still pass, neither n2 nor n7 misses.

## route-1 after Gate C

About 1,200 on-device decisions, 42 light replies, 38 private-cloud calls, about 30 minutes, 64 receipt numbers. Nine numbers that duplicate printed lines or are fixed by the dataset left the receipt so C1's evidence fits.

## Tests

All ran in the container and passed, except the Swift-reading voice checks. `npx tsc -b` and `node scripts/preflight.mjs` pass. The Swift-reading voice checks (K3g and K3h in `v6886-s5b-gate-r-voice.ts`, and the Swift source reads in `v6886-s6b-gate-c-voice.ts`) are NOT RUN here (no Swift toolchain) and run on the CI Mac.

| File | Count |
|---|---|
| `scripts/probe/route-1.test.mjs` | 53 |
| `scripts/probe/turn-1.test.mjs` | 18 |
| `scripts/tai-native/evals.test.mjs` | 22 |
| `tests/live-session/v6886-s5b-gate-r-query.ts` | 31 |
| `tests/live-session/v6886-s5b-gate-r-route.ts` | 17 |
| `tests/live-session/v6871-context-budget.ts` | 6 |
| `tests/live-session/v6886-s3-gate-c-conversation.ts` | 16 |
| `tests/live-session/v688-u4-web.ts` | 5 |
| `tests/live-session/v6881-gate-b.ts` | 11 |
| `tests/live-session/v6884-a5-lookup.ts` | 1 |
| `tests/live-session/v6882-gate-f.ts` | 19 |
| `tests/live-session/v688-p1a-turns.ts` | 7 |
| `tests/live-session/v688-p1b-turns.ts` | 16 |
| `tests/live-session/v6882-after-b.ts` | 19 |
| `tests/live-session/v6882-gate-e-ask.ts` | 11 |
| `tests/live-session/v6883-corrective-g4.ts` | 9 |
| `tests/live-session/v6886-s5a-gate-k.ts` | 7 |
| `tests/live-session/v6871-web-lookup.ts` | (rewritten; see TEST_DISPOSITION) |
| `tests/live-session/v6886-s6b-gate-c-voice.ts` | 6 |
| `tests/live-session/v6886-s6b-gate-c-keep.ts` | 5 |
| `scripts/tai-store/keep-told.test.mjs` | 11 |
| `tests/mounted-ui/v6886-s5b-errand-pill.tsx` | 3 |
| `tests/mounted-ui/v6886-s6b-quiet-pills.tsx` | (new; see TEST_DISPOSITION) |

Also run: `v6886-s4-gate-s.ts`, `v6886-s5a-gate-f.ts`, `v6886-s5b-gate-r-voice.ts` (only K3g and K3h fail, NOT RUN), `v6872-eval-datasets.ts`. Ran and passed unchanged: `evals-c8` (4), `evals-gate-a` (6), `evals-pcc` (5), `noticer-c4` (5), `noticer-g3` (7), `noticer-owed` (6), `noticer-title` (4), `noticer-unsure` (6), `gate-e-memory` (12), `probe-receipts` (3), `permanent-suites.ts`, `quick-lane.test.mjs` (47), `tai-persona-registry.tsx` (5). Counts for rewritten and new files are in docs/TEST_DISPOSITION.md, "v6.8.8.6 session 6B, Gate C".

## Not verified on Linux

Every count route-1 produces (pcc and Apple writers, the must-not-search bar, the `asked` wording, identity routings, keep wordings, r50); the check-up's new identity rows; the Swift (LocAI Voice's settled start, timings; it compiles first on the CI Mac); the quiet row and the first-word fix on Ty's Mac; the noticer's closing check-up.

## Questions for Ty

| # | Question | Default taken | What it means in use | Scenario |
|---|---|---|---|---|
| 1 | Who writes the search query? | pcc writes every search; an exchange in a private-source conversation is written on the Mac. | Searches are written in the private cloud, except when private facts are in the conversation. | He asks about parking at RDU; pcc writes the query. After he has shared his mail, Apple writes it on the Mac. |
| 2 | What does a hand-up do? | It offers instead of searching. | She says in a few words she can't tell, and offers to look it up; his yes then searches. | The deep seat can't answer a current-facts question; she offers; he says "yes"; she searches. |
| 3 | How does "search for X" start a search? | The routing decision's fresh field (wording `asked`). | No lead-word list; if `asked` misses, route-1 names the one-line change. | "Search for the best lot at RDU" is read as needing the web. |
| 4 | How long a quiet stretch? | 5 minutes, a setting in TIA > Voice; applies to the next session. | A session already listening keeps its length. | He sets 10 minutes; the next listening session hangs up after 10 quiet minutes. |
| 5 | When does the stage say "listening"? | Only after the native settle (at least about 4 s while the restart window lasts). | The stage says "listening" a few seconds later, but his first words are not lost. | He taps the mic with the BLUE as input; the stage waits for the settle, then shows "listening". |
| 6 | How much of his message said back is caught? | At least 4 words. | A reply that quotes only a few of his words is not caught. | He says "Remember that I live in Raleigh"; a light reply that repeats it back is dropped and the deep seat answers. |
| 7 | How long can a correction replace a kept memory? | Only within 10 minutes, and only a memory she wrote from his ask. | An older or core memory is never replaced by "no, ...". | She keeps Raleigh; he says "no, Durham" a minute later and it is replaced. |
| 8 | The noticer's two new non-keepable categories. | One-off request and passing remark are never kept. | Fewer wrong keeps crowd out the five-per-session limit. | "Can you grab milk" is no longer kept in place of the commitment. |
| 9 | The restricted-conversation yes/no. | Still a word rule (`webLookup.ts` YES/NO), carried to v6.8.8.7. | In a restricted conversation, his yes or no to ask-first is read by words, not by the writer. | She asks "want me to look it up?"; "sure" is read by the word list. |
