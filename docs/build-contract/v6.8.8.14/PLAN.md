# v6.8.8.14 "Pocket": the plan

TIA on Ty's iPhone as a free Home Screen app (`pocket/`), served by the Mac over the tailnet he already has. No Apple account, no App Store, $0. "One TIA, two bodies": her mind, memory, keys and tools stay on the Mac; the phone is ears, eyes, voice, hands-on answers and a place to read her.

Design reference: branch `design/tia-ios-companion` (`docs/ios-companion/DECISIONS.md`, D1 to D67, and the prototype). It is a reference: nothing here merges it. What was changed from it, and why, is in each session's report.

| Session | What | Kickoff |
|---|---|---|
| **1** | The archive of .13. `pocket/`: its build and serving on `:8891`, the install guide, the phone's own P-256 key, three-word pairing. Her body, Now, Thread, Talk (one pair of ears, D56), Today, Brains, Abilities, This iPhone. Five checks of what a Home Screen app may do on a real iPhone 16 Pro Max | [SESSION_1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.14/docs/build-contract/v6.8.8.14/SESSION_1.md) |
| **2** | The worlds: Generate, Interact, the Roundtable and the Gallery on the composer contract (`make`, `ask`), the phone's camera. What Session 1's five results said went first: the sealed preview, the pills, the signal bars. Hub Review and the Mac's files on the phone, and asking a whole Roundtable from it, did not fit and wait | [SESSION_2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.14/docs/build-contract/v6.8.8.14/SESSION_2.md), report [GATE_S2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.14/docs/build-contract/v6.8.8.14/GATE_S2.md) |
| **3** | What the real iPhone asked for (the Now screen lower, the swipe back, updates, a conversation only the phone began ending by itself); his Mac's files and the Hub's results on the phone; notices sent by the Mac itself; then Gate Z: the version, the close and the pull request. First Light moved to v6.9 (Ty, 25 December) | [SESSION_3](SESSION_3.md), report [CLOSEOUT](CLOSEOUT.md) |

## Rules for this build

- **No Swift.** Session 1 of .13 built the seams a phone needs (`holdForRemote`, `remoteAudioStart`, `remoteAudioChunk`, `remoteAudioEnd`). No Mac app is rebuilt.
- **`package.json` stays 6.8.8.13** until Gate Z (6.8.8.14 from session 3's close).
- **The contract is one file** (`contracts/tia-link/schema.json`). The phone, the launcher and the window read it; none keeps a list of its own.
- **A phone tightens and never loosens.** What sends, deletes or spends is answered at the Mac until a passkey or a native key is proven on his phone.
- **The Ask TAI Shortcut never breaks:** `/remote/api/ask`, `/remote/api/trigger` and `/remote/api/notices` stay as they are.
- **Nothing on a screen lies.** What is not wired yet is not offered as if it were.

## After this build

The $99 native app only if she earns it (D33): the shell is replaced, everything on the Mac is kept.
