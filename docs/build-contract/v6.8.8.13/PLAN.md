# v6.8.8.13 "TIA Home": the plan, in five sessions

TIA's mind moves out of the Chrome tab into its own process on Ty's Mac, so closing the tab no longer stops her. v6.8.8.14 (`pocket/`, the iPhone app's link) builds on it.

**Where this outline comes from.** Ty's session 1 kickoff ([SESSION_1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.13/docs/build-contract/v6.8.8.13/SESSION_1.md)) fixes session 1 whole and says what sessions 3 to 5 use. The work list is [TIA_HOME](https://github.com/tylerboor-gif/LocAI-Studio/blob/design/tia-ios-companion/docs/ios-companion/TIA_HOME.md) (measured on v6.8.8.11). The kickoffs of sessions 3 to 5 are not written yet; where this page and a kickoff disagree, the kickoff wins.

| Session | What | Fixed by |
|---|---|---|
| **1** | Security cleanup: the leftover `grok.com` script, the Zero-egress check. Then every Swift change of the build: LocAI Vault, the Desktop Bridge, Media's first permission, barge-in, one pair of ears (D56) | Session 1's kickoff |
| **2** | Session 1's follow-ups, Compare retired, every shown switch sent, honest spend after Stop, Claude's output cap and cache, Gallery deletes, archived chats. No Swift | [SESSION_2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.13/docs/build-contract/v6.8.8.13/SESSION_2.md) |
| **3** | Ty's rulings and smoke fixes. TIA Home runs with no window. The provider keys can move into LocAI Vault, live | [SESSION_3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.13/docs/build-contract/v6.8.8.13/SESSION_3.md) |
| **4** | TIA Link: one live line to TIA for the window, TIA Home and a paired phone. Zero-egress shuts out the paired phone too (`:8891`) | [SESSION_4](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.13/docs/build-contract/v6.8.8.13/SESSION_4.md) |
| **5** | TIA Home, continued, against LocAI Vault; then the close (Gate Z: the version, the pull request, Ty's grid and merge) | Session 1's kickoff; house rules |

## Rules for the whole build

- **Session 1 is the only Swift session,** but for one slot in `Vault/VaultRules.swift` in session 3 (Ty, 24 December, afternoon). LocAI Vault holds no macOS permission, so Ty still meets macOS's permission questions at most once.
- `package.json` stays 6.8.8.12 until Gate Z.
- One CI run a session, on its last code push. Everything else carries the skip marker.
- The keys stay in Chrome until Ty moves them himself, on a card session 3 adds.
- **Ty's rulings of 24 December (afternoon):**
  - The key for xAI's account page (`management-api.x.ai`) gets a slot of its own in LocAI Vault, `xai-mgmt`. This reverses the morning's ruling (`c287278a`). It and xAI's other key never reach each other's address.
  - **Mac TIA's spend is tracked, never limited:** no hidden dollar cap, no shortened answers, no tool taken out for its price. Every approval gate, and the limits Ty sets in the Hub and the Roundtable, stay.
  - **Zero-egress is a switch for this Mac's desktop,** where TIA Home lives, and it shuts out the paired phone too. Session 4 enforces the phone's part at the phone's door (`:8891`).
- v6.8.8.14 needs no Swift change: session 1 builds the sound seam it will use.

## The work TIA Home needs (from TIA_HOME.md)

| # | Job | Session 1 does |
|---|---|---|
| 1 | One saved-settings store both sides read | Session 3: done |
| 2 | Split `TaiAppHost.tsx` into "her" and "the window" | Session 3: her part runs by itself (`home/homeMind.ts`). Session 4: the window, TIA Home and a phone are on one line, and what happens in one is seen in the others. The window still runs her while it is open |
| 3 | Provider keys into the Keychain, held by a signed Swift helper, never by Node | The helper, LocAI Vault. Session 3: the routes, and Ty's button to move them |
| 4 | Analyst's ideas, minutes and Project saves into the launcher's store | Session 3: ideas and minutes. Projects stay the window's |
| 5 | Full addresses for her calls to the launcher | Session 3: done |
| 6 | Tools that need LocAI's own page ask an open window | Session 4: the way there (`tab.request`, with the tab's heartbeat); the Hub's cards use it |
| 7 | One mind at a time | Session 3: done |
| 8 | Her existing tests, run against Home | |
| 9 | Keep the Mac awake while she runs on wall power | Session 3: done |
