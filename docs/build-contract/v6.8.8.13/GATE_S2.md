# v6.8.8.13 session 2: report

Kickoff: [SESSION_2](SESSION_2.md). Plan: [PLAN](PLAN.md). Branch `claude/stoic-wright-a45yj5`, from session 1's tip and its one later paperwork commit (`c287278a`). `package.json` stays 6.8.8.12. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

**CI: green.** Run [51643979216](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51643979216) on `8d835e23`: 9 checks pass, 0 fail, 0 not run. It ran again what the run before it left open and what the fix changed. That run, [51641278127](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51641278127) on `e18c221b`, was red: 984 of its 986 test files passed, and both failures were tests out of step with this session (one still counted Compare; one wanted Claude's sender in the list of files that carry model instructions). The two runs together cover every change.

| Item | State | Where |
|---|---|---|
| Start gate; the kickoff saved | DONE | `bce8a0d8` |
| 0.1 `xai-mgmt` slot in LocAI Vault | **NOT DONE, on purpose** | See "One thing left out" |
| 0.1 The preflight line says LocAI Vault | DONE | `scripts/native-preflight.mjs:6` |
| 0.2 An automation that must stay on this Mac opens no web page | DONE | `src/utils/tai/capabilities/dispatch.ts:228`, `policy.ts:110`, `scripts/zero-egress.mjs` `sendsOut` |
| 0.2 TIA's Claude default is Sonnet 5.6 | DONE; a saved choice is kept | `src/utils/tai/brains/paidChoice.ts:23` |
| 0.2 Your rulings recorded | DONE | "Your rulings", below |
| A Compare retired | DONE | `src/spaces.ts:252`, `:340`, `src/globalNavigation.ts:68`, `src/utils/modelIntegration.ts:57` |
| B.1 Every shown switch is sent | DONE | `src/utils/modelRequestOptions.ts:26`, `:33`, `src/utils/senders.ts:346`, `:542`, `:884`, `:949`, `src/pages/Chat.tsx:561` |
| B.2 Image generation has Off | DONE | `src/components/ConversationImagePanel.tsx:17` |
| B.3 The permanent parity test | DONE | `tests/surface-parity/v68813-s2-visible-switches-sent.ts` |
| C1 Gallery deletes stay; notes open and download | DONE | `src/utils/galleryRecords.ts:67`, `:123`, `:135`, `src/pages/Gallery.tsx` |
| C2 Stop is booked | DONE; Projects too | `src/utils/inferenceBroker.ts:472`, `src/pages/Chat.tsx:573`, `src/components/RoundtableWorkspace.tsx:680`, `ProjectWorkspace.tsx:719` |
| C3 Claude's output cap, the notice, the cache | DONE | `src/utils/modelContract.ts:80`, `src/utils/anthropic.ts:421`, `:437`, `src/utils/outputLimit.ts:4`, `src/utils/cacheWire.ts:67` |
| C4 Archived chats | DONE | `src/components/ConversationNavSiblings.tsx:78`, `ArchivedConversation.tsx`, `src/utils/conversationActions.ts` |
| C5 Top bar; Hub text carried; Log out | DONE | `src/utils/topBarFit.ts:30`, `src/components/HubWorkspace.tsx:526`, `src/App.tsx:2481` |

## One thing left out

Your kickoff asks for an `xai-mgmt` slot in LocAI Vault. The paperwork commit made after it, which you asked me to include, records your decision of 24 December to leave that key out. They contradict each other, so I followed the later one: `VaultRules.swift` is unchanged and **no Swift file changed at all**. If you want the slot after all, it is one line in session 3.

## Where the kickoff and the facts differed

- **"Raise output limit" is not in the notice.** Interact, Projects and Roundtable have had no output-limit control since v5.5.0.2. The notice says what you can do there: lower Effort, or say "Continue".
- **The Gallery's old list was not old.** `grok_studio_history` is the live Recent list, and a "one-time" copy ran on every start. It now runs once.
- **Skills need IDs.** OpenAI has no "skills" switch; a skill is named by its ID on your account. The switch asks for them, as Files does.
- **Claude's caps give way under a dollar ceiling.** The larger caps would have made Hard stop refuse seats that used to run. A cap nobody chose now grows past 8,192 only while the request holds at most a quarter of what is left.

## What the reviews found, all fixed before the push

Three reviews tried to break the new code. The last one checked my fixes for the first two, and found four of them incomplete; those are fixed too. Besides faults of my own, they found older ones that these changes would have exposed:

1. Claude's cached turns were billed too low by LocAI for every model but Haiku 5.5: the new text in each message was counted as free.
2. A Claude turn that searched the web was booked at about half its cost.
3. A Claude or Gemini reply cut off by the network was filed as finished, its unreported part at $0.
4. A long Claude tool turn could end in an error after every round was paid for (Opus 5.6, Sonnet 5.6, Fable 5.2).
5. OpenAI's shell, skills, file edits and computer use had request shapes OpenAI would refuse. They had never been sent.
6. After reading a page, Claude lost the page as soon as it used one of LocAI's tools.
7. "Tool rounds" did nothing for Claude in Interact: every turn stopped at 6.
8. The computer-use card never said what the model wanted done, or that OpenAI had flagged the action. It does now.
9. A tool that a dollar ceiling takes out of a message (Claude's code interpreter, computer or browser use) was taken out silently. The reply says so now.

The OpenAI shapes come from OpenAI's own published types, not from a live call.

## Your rulings

- Grok 4.7 under Hard stop keeps the honest worst-case hold: $3.00, or $4.40 above 200K.
- `repository-modernization.yml` stays blocked in Test Bench › GitHub Actions.
- Compare is retired for good.
- xAI's account-page key stays out of LocAI Vault (24 December).

## What you will notice

- **Compare is gone.** Its page, Home's Compare door and "switch to compare" open the Roundtable. Your Roundtables are untouched. The Ledger now calls their spend "roundtable".
- **Pictures in GPT chats start at Off.** Before, every GPT message carried the picture tool.
- **Claude's prompt cache is on** in Interact, Projects and Roundtable. Hub › Global Ledger › Optimization › Off turns it off.
- **Log out** asks first, then removes every provider's saved key from this browser. Chats, projects and pictures stay.
- An automation you saved earlier that opens a web page is refused until you allow it to leave this Mac.

## Not done, not proven

- No real message was sent to any provider: caching, the higher caps, and OpenAI's shell, skills, file edits and computer use are proven on the request only.
- An item you deleted on the old build may come back once, at the first start of this one: nothing had recorded that delete. Delete it again and it stays gone.
- **TIA's web errands with Claude are sent without their browser tool.** Her $1 budget rule removes it. This is older than this session and not fixed here; I queued it as a task of its own.
- `vault-sim.mjs` was not run here (no Swift toolchain in this container). No Swift changed; the CI Mac's run of the Swift simulations passed.

## Tests

New: 15 files. 365 test files that name the changed code were run here and pass; the rest are the CI Mac's. Boot check: 56 views, 0 problems. Every changed test is in [TEST_DISPOSITION](../../TEST_DISPOSITION.md) with its reason; one was deleted (Compare's video clock). For the milestone grid: `src/utils/bench/suites.ts` (E1), and `scripts/dev-local-win.mjs` (one word in a comment of the Windows launcher, which no test reaches).
