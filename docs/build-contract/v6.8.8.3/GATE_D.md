# v6.8.8.3 Gate D - Accounts share one section spine; the Hub's chip shows the Hub's own spend

**Status: built on Linux, not proven on Ty's Mac.** Builder's commit `2bd33a99`; tests and this report are on top of it. The candidate is the branch tip, named in the builder's report (house rule 14). Gate D touches the eight provider Account pages and the top-bar chip in the Hub.

## Ty's steps (about 10 min)

1. **Pull and restart.** No `npm install`.
2. **Open each provider's Account page** (xAI, GPT, Gemini, Kimi, Claude, DeepSeek, Z.ai, Alibaba). Every page now reads top to bottom as: Connection & readiness, Models · capabilities · pricing, Spend (the ledger, then the provider balance, then billing reconciliation), Work log, the provider's own section (only where there is one), then Diagnostics and, last, the API console, which is folded.
3. **Your saved layout is gone, once.** Each page starts from the spine even if you had rearranged it. Rearrange it again and it is kept.
4. **The Hub.** In the Hub, the top-bar chip says "Hub session: $…" and counts what the Hub itself spent since LocAI opened, on every provider. Run a Hub job and watch it move. The reset button beside it clears that total.

## 1. The spine

`src/components/accountSpine.tsx` (`accountSpine`) puts whatever widgets a page has into slot order. A page keeps its own file and its own extras.

| Slot | Section | Widget ids that go there |
|---|---|---|
| 1 | Connection & readiness | `connection-readiness` |
| 2 | Models · capabilities · pricing | `provider-models-pricing`, `models-and-pricing` |
| 3 | Spend | `spend-ledger` / `provider-spend`, then `provider-balance`, then `billing-reconciliation` |
| 4 | Work log | `work-log` |
| 5 | The provider's own section | any id the spine does not know, in the order the page gave them |
| 6 | Diagnostics, then the API console | `provider-diagnostics` / `connection-diagnostics`, then `api-console` |

The provider's own sections today: xAI Team (`team`), GPT Tokenizer (`tokenizer`), Gemini Live profiles (`gemini-live-profiles`), Alibaba regional profiles (`regional-profiles`). Kimi, Claude, DeepSeek and Z.ai have none, so their section is absent. A new provider widget with an id the spine does not know lands in slot 5 without any change to the spine.

- **The API console is folded.** The spine wraps it in the shared `AccountDiagnostics` fold ("API console"), closed.
- **Dense packing cannot reorder it.** The board packs a grid densely, so a half-width widget followed by a full-width one would leave a hole that a later widget fills, moving a later section above an earlier one. The spine widens the half-width widget before a full-width one to the row's end, so the order on the screen is the order in the list.
- **Not every page has every slot.** Where a page has no ledger or no balance, that part of slot 3 is just missing; nothing is invented.

### The same title, and what was not unified

**The board titles are the same on every page.** The spine sets one title for each shared widget: "Connection & readiness", "Models · capabilities · pricing" (both ids), "Spend" (both the spend ledger and provider spend), "Provider balance", "Billing reconciliation", "Work log", "Diagnostics", "API console". Those are the handles on the board. The provider's own widgets keep the title their page gave them.

**What was not unified:** the inner section headings inside each widget were not rewritten. A widget's body still carries whatever heading its own component has (an `AccountSection` title, the work log card's own heading, a balance card's own wording). Only the board titles were made the same. The card style (the shared glass pane and `AccountSection` composition) was already common to all eight pages and is unchanged.

## 2. Saved layouts reset once

Each page's `WidgetBoard` has a new storage key, from `accountBoardKey(provider)`: `locai-acct-layout-<provider>-spine-v1`, for `xai`, `gpt`, `gemini`, `kimi`, `claude`, `deepseek`, `zai` and `alibaba`. The old keys (`-v1` or `-v2`) are not read and are not deleted, so a saved layout from before cannot outrank the spine. Rearranging a page writes the new key. To reset again later, bump the `spine-v1` suffix.

## 3. The Hub's chip

The top-bar chip in the Hub showed xAI's session counter (the Hub's xAI roles plus any other xAI spend, and none of the Hub's spend on other providers). It now shows "Hub session: $…", the per-session total of every settled amount the Hub's engine reports for a role's turn, on any provider (`src/utils/hubSessionSpend.ts`, fed from the spend broker's known-dollar delta in `App.tsx`'s Hub `onSpend`).

- It is a display total, never a ledger. The canonical row is still written once, by the Hub's own ledger call, and each provider's own session counter still gets its amount.
- Zero, negative and non-finite amounts add nothing. The total clears when LocAI reloads, like the other session chips, and the chip's reset button clears it.
- The chip carries `data-session-spend="hub"` (a provider's carries its space's name).

## 4. Tests

New (behaviour only; no test reads a document):
- `tests/mounted-ui/v6883-gate-d.tsx` (6, registered in `suites.ts`): the spine's order and shared titles for a shuffled widget list (unknown ids to slot 5, both ids of a shared widget one title, no provider section where there is none); the API console in the shared closed fold and nothing else wrapped; a half-width widget before a full-width one widened (and the input untouched); the eight board keys are new and distinct; `hubSessionSpend` add, reset, subscribe (zero, negative, NaN and infinity add nothing; a throwing listener breaks nothing; reset of an empty total tells nobody); and **every provider page mounted** (xAI `AccountPage`, `GptAccountPage`, `GeminiAccount`, `KimiAccountPage`, `ClaudeAccountPage`, and `ProviderAccountPage` for deepseek, zai and alibaba) with a saved old-key layout that would put the console first: each renders its widgets in non-decreasing spine slot order, ends with the API console in its fold, has the shared Work log title, and does not start from the old layout. All eight pages mount in the harness; none had to be checked through `accountSpine` alone.
- `tests/mounted-ui/app-root.tsx` (+1): the real `App` switched to the Hub: one session chip, `data-session-spend="hub"`, "Hub session" in its words, it follows `addHubSessionSpend` with no reload, and the reset clears it. (Only `app-root.tsx` can mount `App`: the test runner replaces a Vite-only import for that one file.)

Changed because the behaviour changed: `tests/mounted-ui/app-root.tsx`, "all original provider panes": it asserted each page's own order of widgets; it now asserts the same set of widgets and that the order is the spine's.

## Checks

On Linux, in the container, from the worktree of the pushed tip with this gate's test changes. Nothing here is a claim about Ty's Mac. The commands and counts for the whole batch (Gates D, E and F) are in GATE_E.md, "Checks".

## Found, not changed

None new. The question carried from Gate C (D5, the Hub job limits) is unchanged; see GATE_C.md.

## Questions for Ty

1. **Screenshots** (as in GATE_B.md and GATE_C.md). **Default taken:** not committed (house rule 8); attached at the pull request.
