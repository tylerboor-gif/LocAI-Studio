# v6.8.8.14 session 1: TIA on your iPhone (10 minutes), then tell Claude the five results

> **No Swift changed.** No Mac app is rebuilt, and macOS asks you for nothing. $0.

## Before you start

1. Pull `claude/zealous-tesla-023iat` in GitHub Desktop, restart LocAI's launcher and reload the page.
2. In TIA › Settings › System & Remote: your Tailscale login is there and **Remote access** is on. Zero-egress is off.
3. Tailscale is on, on the Mac and on the iPhone. If you have not run this on the Mac before, run it once:

```bash
tailscale serve --bg --https=443 http://127.0.0.1:8891
```

## The walk (iPhone 16 Pro Max)

| Minutes | Do | Expect |
|---|---|---|
| 0 to 2 | In **Safari**, open `https://<your mac>.<your tailnet>.ts.net/remote/` | Three steps, and nothing that offers to pair there |
| | Share › **Add to Home Screen**, **Open as Web App** on, Add. Open **TIA** from the Home Screen | "Let's find home." |
| 2 to 3 | On the Mac press **Pair a phone**. Type the code on the phone | The same three words on both. Press **They match** on the Mac. She rises on the edge of the screen: "Home · " and her brain |
| 3 to 4 | The keyboard button: type "What's on today?" | It says "From this iPhone", and the answer grows as she writes. The Mac shows it too and stays silent |
| 4 to 6 | **Tap to talk**, allow the microphone, ask something | Your words, then hers, in her own voice from the phone. Tap her to cut in. **Mute** puts out the orange dot at the top of the iPhone |
| 6 to 10 | The brain button › This iPhone › **Phone checks**. Run all five, then **Copy the results** | Five verdicts. Paste the text to Claude |

For check 3, turn Wi-Fi off in Control Centre, wait for the line to come back, and turn it on again. For check 2, Safari may ask for a second press.

**The five results decide session 2.** Please send them before it starts, whatever they say.

## Know before you go on

- **The sealed preview is not fully sealed.** In Chromium a page inside it can still try a direct connection (WebRTC); the header has no working way to forbid it there. Nothing of yours is shown in it yet. Check 4 says whether your iPhone has the same hole; session 2 closes it before any result opens on the phone.
- **Her voice reaches the phone only if it is a Kyutai Pocket voice** (Paul and the others). One of Apple's voices can only be played by the Mac; the phone then shows her words and says why.
- **A free brain picked on the phone changes the Mac's too,** as before. A paid one is the phone's own.
- **Sending, deleting and spending** are still answered at the Mac.
- Your **Ask TAI Shortcut** works as it did. Its page moved to `/remote/legacy`; the links in its answers still lead to it.

## Status and links

- CI: green on the first try, [51816025590](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51816025590) on `4a1aa8f4`; 208 of 208 test files. Report: [GATE_S1](docs/build-contract/v6.8.8.14/GATE_S1.md).
- Plan: [PLAN](docs/build-contract/v6.8.8.14/PLAN.md). Kickoff: [SESSION_1](docs/build-contract/v6.8.8.14/SESSION_1.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- `package.json` stays 6.8.8.13 until this build's close.

## Questions for Ty

1. **The five results** of Phone checks, as copied text.
2. **A message from your phone is no longer read aloud by the Mac,** typed or spoken: she answers where you asked (your D15 and D56). If you want typed ones spoken at the Mac as before, say so.
