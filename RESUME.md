# v6.8.8.13 session 4 is built: an 8-minute check

> **No Swift changed.** macOS asks you for nothing, and no Mac app is rebuilt.

**CI is green:** run [51676463817](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51676463817) on `83b5e066`. You can begin.

## Before you start

1. Pull `claude/stoic-wright-a45yj5` in GitHub Desktop.
2. Restart LocAI's launcher and reload the page. The launcher and Vite both changed, so a reload alone is not enough.

Cost: a few cents, for two short Claude replies.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | TIA › Settings › System & Remote, scroll to Remote access | "This window's link: Connected". The daily limit for your phone reads 5 |
| 1 to 3 | Turn **Remote access** on (it needs your Tailscale login first). Then turn **Zero-egress** on (TIA › Abilities › Overview) and come back | "Your phone's link" goes from Ready to **Blocked**. "This window's link" stays **Connected** |
| 3 to 4 | Turn Zero-egress off again | "Your phone's link" is Ready |
| 4 to 6 | Close every LocAI tab, wait 30 seconds, and run the line below. Then open LocAI again and go to TIA › Companion | Her answer in Terminal. Then "While LocAI was closed", your question and her answer, in the conversation. **Got it** puts them away |
| 6 to 8 | TIA with **Claude Sonnet 5.6** as her paid model (Apple + Paid Cloud). Ask a real question, then a second one that follows it. Look at **TIA session usage** in her side rail | After the second reply: "… tokens in (… **read from the cache**)". A quick question Apple answers on this Mac shows no such line: ask one that needs thought |

For minute 4, in Terminal:

```bash
curl -s http://127.0.0.1:8890/tai/home/turn -H 'X-LocAI-Client: locai-app' -H 'Content-Type: application/json' -d '{"text":"What time is it?"}'
```

If "This window's link" says "Not connected" for more than a few seconds, the launcher or Vite is still the old one: restart it.

## Know before you go on

- **Your phone now reaches TIA with LocAI closed.** The page at `/remote/` works as before, with one change: it can no longer approve something that sends, deletes or spends. That card comes up on this Mac.
- **There is no new phone screen yet.** v6.8.8.14 is the first to use the link from an iPhone. Pairing with three words is ready for it.
- **An older bug is fixed:** any web page could have crashed the launcher with one image address.

## Status and links

- Report: [GATE_S4](docs/build-contract/v6.8.8.13/GATE_S4.md). Earlier: [GATE_S3](docs/build-contract/v6.8.8.13/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.13/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.13/GATE_S1.md). Plan: [PLAN](docs/build-contract/v6.8.8.13/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Next: session 5's kickoff (TIA Home continued, then the close).

## Questions for Ty

1. **May your phone choose a paid brain when none is chosen?** I built no: it may swap one paid brain for another or go back to a free one. The choice is hers for your turns at the Mac too, and those have no limit. If you want it, I would let a phone's choice count for the phone's own messages only.
