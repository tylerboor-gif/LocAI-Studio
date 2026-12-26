# v6.9 "First Light": the plan

Locked by Ty on 26 December 2026, in five sessions. Built on `claude/loving-wright-aojtfz`, from `main` at `992bd7eb` (v6.8.8.14 merged, PR #133).

| Session | What | Kickoff |
|---|---|---|
| **1** | The archive of .14. The one Swift pass of the build (`interruptionRecognitionWindowMs` and `DesktopBridgeModule`). One truth for `Today` and `Needs you` on the Mac and the iPhone. The Hub's `Revise` on the Mac only. Shelf pictures and standing Spotlight search on the iPhone, each off until Ty turns it on at the Mac | [SESSION_1](SESSION_1.md) |
| **2** | Generate on the iPhone: pictures from pictures, video, the full Redo, and `gallery.add` (upload) with prompts. `runDebate` without a window, so a live Roundtable can be asked from the iPhone. "Distill to Build Plan" in one click | |
| **3** | The sweep of headers and sub-view pills across LocAI, so they line up. `ActionsRunner.tsx`: CI progress bars whose times come from earlier runs of the same size | |
| **4** | First Light Rev 8 on the desktop and Mobile First Light v2 (`origin/design/tia-phone-first-light`). A live warm-up of Pocket (Azelma) and the local weights, with rotating welcome lines. The Cockpit-Free Welcome Front Door (option A: a quiet translucent top bar, sidebars collapsed until he navigates or expands them) | |
| **5 and Gate Z** | Errands accepted on real sites, the decision on a desktop app wrapper, the close of v6.9 and the milestone grid | |

## Rules for this build

- **All Swift for sessions 1 to 4 is in session 1, Gate A.** Sessions 2, 3 and 4 change no Swift.
- **`package.json` stays 6.8.8.14** until Gate Z.
- **One CI run a session.** Every gate is pushed with `[skip ci]`; only a session's last push runs CI, after its checks pass here.
- **The Hub's `Revise` stays on the Mac for every kind of job in v6.9** (Ty, 26 December). It returns to the iPhone after v6.9, once the Hub harness is redesigned.
- **A phone tightens and never loosens.** What it may see of his files is turned on at the Mac, and no file's place on the disk goes over TIA Link.
- **The builder does not merge and does not start the milestone grid.** Ty does both.

## The archive (house rule 16)

`archive/build-contracts-to-v6.8.8.14`, made from `992bd7eb` before anything was trimmed.
