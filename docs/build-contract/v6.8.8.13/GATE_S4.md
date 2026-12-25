# v6.8.8.13 session 4: report

Kickoff: [SESSION_4](SESSION_4.md). Plan: [PLAN](PLAN.md). Branch `claude/stoic-wright-a45yj5`, from session 3's tip `de93e114`. `package.json` stays 6.8.8.12. **No Swift changed; no Mac app is rebuilt.** No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

**CI:** run [51674316628](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51674316628) on `df92ac28` was red on 3 test files, all fixed. Each met something a Mac does and Linux does not: TIA Home starts by herself there, and its temp folder is a system folder. The fix's run [51676463817](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51676463817) on `83b5e066`: **green**. Together they cover every change here.

| Item | State | Where |
|---|---|---|
| Start gate; the kickoff saved | DONE | `ec71b6fb` |
| 0.1 Claude's prompt cache for a conversation with TIA | DONE. It was not automatic: TIA's door never said a turn belongs to a conversation | `src/utils/tai/brains/paidBrain.ts:104`, `src/utils/anthropic.ts:424` |
| A1 The contract, its types and its one reader | DONE | `contracts/tia-link/schema.json:6`, `scripts/remote/tia-link-protocol.mjs:66`, `src/utils/tai/link/protocol.ts:28` |
| A1 Recorded sessions, replayed on both sides | DONE | `contracts/tia-link/fixtures/` (4) |
| A1 Once only, for seven days | DONE | `scripts/remote/link-intents.mjs:43` |
| A2 WebSocket with no package | DONE | `scripts/remote/ws-frame.mjs:103` |
| A2 The phone's door, `:8891` `/link/v1` | DONE | `scripts/remote/remote-tai.mjs:466`, `scripts/remote/tia-link.mjs:371` |
| A2 This Mac's door, `:8890` `/tai/link/v1` | DONE | `scripts/remote/tia-link.mjs:355`, `scripts/dev-local.mjs:1179` |
| A2 Ping, pong and resume | DONE | `scripts/remote/tia-link.mjs:192`, `scripts/remote/tia-link.mjs:201` |
| A2 A phone's voice into her one pair of ears | DONE; not proven on a Mac | `scripts/remote/link-voice.mjs:9` |
| A3.1 Zero-egress shuts the phone out | DONE | `scripts/remote/tia-link.mjs:161`, `scripts/remote/remote-tai.mjs:134` |
| A3.2 Origin, Funnel, login, P-256 keys, three words | DONE | `scripts/remote/tia-link.mjs:236`, `scripts/remote/link-identity.mjs:38` |
| A3.3 A phone tightens, never loosens | DONE | `scripts/remote/link-rules.mjs:15` |
| A3.4 Daily limit for a phone's paid calls | DONE | `scripts/remote/link-rules.mjs:72` |
| A3.5 Approvals rebuilt by Home, answered once | DONE | `scripts/remote/link-approvals.mjs:23`, `scripts/remote/link-rules.mjs:57` |
| A3.6 File tickets and the sealed page | DONE | `scripts/remote/link-tickets.mjs:38` |
| B1 The composer contract | DONE | `src/utils/tai/link/composerContract.ts:71` |
| B2 Needs, the Hub's cards, the tab's heartbeat | DONE | `src/utils/tai/link/mindSide.ts:71`, `src/utils/tai/controls/hostApp.ts:65`, `scripts/remote/tia-link.mjs:125` |
| C1 The shared client | DONE | `src/utils/tai/link/client.ts:42` |
| C2 The window on the link; the handoff with TIA Home | DONE | `src/utils/tai/link/desktopLink.ts:63`, `src/components/TaiAppHost.tsx:455` |
| C2 System & Remote | DONE | `src/components/TaiRemoteAccessPanel.tsx:47` |

## What it does now

- **One line to TIA.** The launcher keeps it. Your Chrome window, TIA Home and a paired phone are all on it, and each hears what happens in the others.
- **Closing Chrome loses nothing.** TIA Home goes on. When LocAI opens again, what you and she said meanwhile stands at the end of her conversation until you press "Got it".
- **You can see the cache work.** After a paid Claude reply, "TIA session usage" says how many tokens were read from the cache.
- **A phone reaches her with LocAI closed.** Before, it needed an open window.
- **The first cached turn costs a little more, every later one much less.** Writing the cache is 1.25 times the input price; reading it is a tenth or less.

## In the contract, not running yet

These are answered "not in this build", never with silence. They need v6.8.8.14's phone to be tried:

- making a picture or video, or asking in Interact or the Roundtable, from a phone (`make`, `ask`). The checks before them are here: an awake tab, the same composer contract, the daily limit;
- looking through the Mac from the phone, the cloud voices' tokens and tools, and handing a conversation over (`look`, `voice.token`, `voice.tool`, `handover`);
- `response.sentence`, `memory`, `sleep`, `make.progress` and `make.done` are defined and nothing sends them yet;
- no screen can give a phone a consent key, so what sends, deletes or spends is always answered at the Mac.

## Where the kickoff and the facts differed

- **A browser cannot send LocAI's credential on a WebSocket.** So this Mac's door asks for a ticket first, good once and for 30 seconds. Without it, another page on `localhost` could have opened the line.
- **Three messages were added to the contract:** `ack` (every request gets an answer, which is how a refusal reaches the phone), and `ping` from Home with `pong` from the client, so that both sides look after the line.
- **The older phone page can no longer approve something that sends, deletes or spends.** The kickoff says both "keep `/remote` untouched" and "those approvals stay on the Mac". I took the safer one: the card for it comes up on the Mac. Everything else on that page works as before.
- **Three words need more than the code and two keys.** They are few enough for a computer to try keys until they match: the review did it in 80 seconds. So the phone first sends a seal over its key, both sides add a fresh number, and only then is the key shown. Someone in between has one guess in sixteen million.
- **A phone's limit holds 25 cents for each paid call** until its cost is known, so several at once cannot all pass on the last dollar. A call whose cost is never learned counts as 25 cents.
- **A phone may change one paid brain for another, or go back to a free one, but not start paying.** The brain is hers for your turns at the Mac too, and those have no limit. See the question in [RESUME](../../../RESUME.md).
- **A code change is accepted, and any result rejected, at the Mac only.** The first can go on to a pull request; the second asks you why.

## What the tests and reviews caught in this session's code, all fixed

The tests and the older tests found three:

1. The Ask TAI shortcut would have crashed the launcher on its next question. My change reused a name inside that one route.
2. A reply that finished while the line was down never reached the phone.
3. A Stop sent before her reply began was lost.

An independent review then tried to break the phone's door. It found nineteen more, most of them proved by running them:

4. A phone could remove its own daily limit by asking for a ten-millionth of a dollar, which rounded to 0, and 0 is no limit.
5. A reply that cost money was not counted when the brain became a paid one after he asked.
6. After Zero-egress went on, messages already queued, a download already begun and an answer still being made could reach the phone. They are cut off now.
7. Before proving itself, a phone on your Tailscale could make the launcher use gigabytes of memory.
8. **Any web page could crash the launcher** with one image address. This is older than this session.
9. A page on another port of this Mac could call the launcher through LocAI's own address. Also older; with the link it could have posed as LocAI's window.
10. If the tab was busy for more than 3 seconds, a phone could be told its yes was "no longer waiting" while the action still ran.
11. A line break in a model's words could pass for another field of an approval.
12. The three words, above.
13. A Stop from the older phone page was lost in the second after the line broke.
14. Three messages that never got an answer locked phones out for good.
15. With a full disk, Zero-egress, Remote access off and Stop were refused.
16. Eight pairings that ran out blocked every new one.
17. The same id used for something else was answered as if done.
18. One phone could push the Mac's own ids out of the once-only list.
19. Removing a phone that was not there was answered "done".
20. Two pages of one phone took the line from each other for ever.
21. A voice start whose answer was lost could be answered as begun when it was not.
22. Reloading before reading "While LocAI was closed" lost it.

The red CI run led to one more:

23. A phone's message in the seconds after a reload, or after the launcher started again, could have woken TIA Home beside a window that still had her. It waits for the window now.

Each has a test now.

## Not done, not proven

- Anything on a real iPhone, over Tailscale, or with a real Secure Enclave key. The phone here is a test program with real P-256 keys.
- LocAI Voice taking a phone's sound: only the rules it shares with its stand-in were run.
- A real message to Claude, so the cache's saving is proven on what is sent, not on a bill.
- The older `/remote` page has no TIA Link yet; v6.8.8.14 replaces it.

## Tests

New: 5 test files, the tests' phone (`tests/support/linkClient.mjs`) and 4 recorded sessions, each in [TEST_DISPOSITION](../../TEST_DISPOSITION.md) with what it holds. TIA Link's server has 67 cases on real sockets with real keys, in about 4 seconds.

Run here, by your rule only the new ones and the older ones the change touches directly (352 files). 2 of those, and 9 others left out, need a Swift compiler; the CI Mac runs them. The full list of related files is the CI Mac's.

Also run here: the typecheck, the design check (no new allowlist entry), the artifact check, the boot check (56 views, 0 problems), and the real app in a real browser through Vite: the window's line, closing the tab, TIA Home answering, and the conversation there when LocAI opened again. For the milestone grid: `vite.config.ts` (E1).
