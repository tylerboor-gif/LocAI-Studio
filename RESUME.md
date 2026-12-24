# v6.8.8.12: your final check (5 minutes), then the grid and the merge

## Before you start

1. Pull `claude/friendly-clarke-zbn6z5` in GitHub Desktop.
2. **Restart LocAI's launcher.** The new file search lives there.
3. No Swift changed: no app is rebuilt and macOS asks nothing new.
4. Cost: about $0.05, for two short messages and one TIA answer.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | **Claude › Interact**: pick **Claude Opus 5.6**, say hello. Then **Claude Sonnet 5.6** | Both answer. No "Off" for thinking, no temperature, no Fast mode; Effort starts at Medium |
| 1 to 2 | **Hub › Squad**: click the Implementer card | Both 5.6 models are in front. Opus 5.5 and Sonnet 5.5 are under "Legacy & older generations" |
| 2 to 3 | **Hub › Mission Control › New job**: open a seat's Model menu | Both are there |
| 3 to 5 | **TIA › Companion › Apple + Paid Cloud**: pick Opus 5.6 and ask one question that needs working out | She answers. The violet Thought may light late: Claude sends it when a stretch of thinking ends |

If Opus 5.6 is refused with a message about data retention, that is Anthropic's 30-day rule for this model. Sonnet 5.6 has no such rule in its guide.

## Then

1. **The grid.** On GitHub: Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow, on `locai-sandbox`. Give it the candidate's full SHA (the pull request's last commit) and `AUTHORIZE_FULL_GRID`. The CI Mac must be on.
2. **Merge** the pull request when the grid is green. Only you do either.

## Know before you spend

- **In a Hub job under Hard stop, Grok 4.7 holds $3.00 a call** while it runs ($4.40 for a very long prompt) and gives back what it did not use. xAI's output limit does not cover its thinking, so nothing less is a true maximum. With less than that left, the job stops before Grok is asked.
- The five Hub fixes are proven by tests, not yet by a real job of yours.

## Status and links

- CI: green, [51475577175](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51475577175) on `9500bac6`, 5 min 49 s, receipt valid (9 passed, 0 failed). The run before it, [51473854840](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51473854840) on `73781b7d`, was red on one test file, fixed; together they cover every change here.
- Pull request: opened from this branch into `main` (its number is on GitHub).
- Report: [CLOSEOUT](docs/build-contract/v6.8.8.12/CLOSEOUT.md); gate by gate [BUILD_STATE](BUILD_STATE.md).

## Questions for Ty

1. **Grok and Hard stop.** Keep the true maximum ($3.00 held a call), or let Hard stop hold a likely cost for Grok, knowing one call could then pass your limit?
2. **TIA's Claude** still starts on Sonnet 5.5. Move it to Sonnet 5.6? Same price.
3. **`repository-modernization.yml`** cannot be started from Test Bench, because it uploads files to a published release. Keep it blocked?
