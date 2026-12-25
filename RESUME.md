# v6.8.8.13: your final check (5 minutes), then the grid and the merge

> **No Swift changed.** No Mac app is rebuilt, and macOS asks you for nothing.

## Before you start

1. Pull `claude/stoic-wright-a45yj5` in GitHub Desktop.
2. Restart LocAI's launcher and reload the page.
3. Cost: $0, or about 2 cents if you start GPT Live for a moment.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 2 | Close every LocAI tab, wait 30 seconds and run the line below. When she has answered, open LocAI › TIA › Companion | Nothing under the conversation. A **lime light** on her network says "2 while LocAI was closed" (your message and hers) |
| 2 to 3 | Click it, press **Close**, click it again, press **Got it** | Close: the light stays. Got it: the light goes out |
| 3 to 4 | TIA › Abilities › Permissions & Sources | One row about LocAI's code: **Read LocAI's source code**, under Mac & files. None under Web & browser |
| 4 to 5 | With OpenAI connected, **Cloud voice sessions** on and Zero-egress off: start a typed conversation on **Apple + Paid Cloud**, click **GPT Live** while it is on, then press Stop. Then reload the page | Both times GPT Live is ready to start without clicking anything else. Never "Unavailable." |

For minute 0, in Terminal:

```bash
curl -s http://127.0.0.1:8890/tai/home/turn -H 'X-LocAI-Client: locai-app' -H 'Content-Type: application/json' -d '{"text":"What time is it?"}'
```

## Then

1. **The grid.** On GitHub: Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow, runner `locai-sandbox`. Give it the pull request's last commit (all 40 characters) and `AUTHORIZE_FULL_GRID`. The CI Mac must be on.
2. **Merge** the pull request when the grid is green. Only you do either.

## Know before you go on

- **The lime light is on Mini TIA too,** as ideas and changes are, so you see it when LocAI opens on another page.
- **Removing the older source ability freed no room in the private cloud's tool list.** It was never one of those tools. The list is still full at 26, so the next new tool needs room made first.
- With "Read LocAI's source code" off, she answers a question about her code without reading it. No card asks any more.

## Status and links

- CI: green on the first try, [51802383079](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51802383079) on `3a2e05a1`, 6 min 23 s, receipt valid (8 passed, 0 failed); 235 of 235 test files passed. The lane's verdict is E1, neither pass nor fail: the version and the suite list changed, and 9 more files wait for the milestone grid.
- Pull request: opened from this branch into `main` (its number is on GitHub).
- Report: [CLOSEOUT](docs/build-contract/v6.8.8.13/CLOSEOUT.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Next: v6.8.8.14, the free Home Screen app for your iPhone.

## Questions for Ty

None open.
