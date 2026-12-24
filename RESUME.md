# v6.8.8.13 session 2 is built: a 10-minute check

> **No Swift changed. No Mac app is rebuilt and macOS asks for nothing.** Restart LocAI's launcher and reload the page; that is all.
>
> Your kickoff expected LocAI Vault to rebuild. It does not: I left out the slot for xAI's management key, because your decision of 24 December, recorded after the kickoff, was to leave it out.

**CI is green:** run [51643979216](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51643979216) on `8d835e23`. You can begin.

## Before you start

1. Pull `claude/stoic-wright-a45yj5` in GitHub Desktop.
2. Restart LocAI's launcher and reload the page.

Cost: about 10 to 20 cents, for a few Claude messages.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | Look at the top bar, at your usual window size and full screen | No Compare tab. No tab is covered or cut off. The Roundtable opens with your old sessions in it |
| 1 to 3 | Claude › Interact, Sonnet 5.6 or Opus 5.6: send a message, then a second one within 5 minutes. Open the receipt under the second answer | Some tokens read as **cached** |
| 3 to 4 | Ask for something long. Press **Stop** while it writes | The text stays. The receipt says "≥ $… known", not $0.00 |
| 4 to 6 | In the chat list on the left, archive a chat. Open **Archived (1)**, read it, press Restore | It opens read-only, and comes back with everything in it |
| 6 to 7 | Gallery: delete a picture you can spare. Reload | It stays gone |
| 7 to 8 | Hub: type a sentence in the "What do you want?" box, then **Set it up by hand** | Your sentence is in the goal box |
| 8 to 9 | GPT › Interact: look under the message box | "Image: Off" |
| 9 to 10 | Press **Log out**, read the question, then **Cancel** | It names the providers whose keys it would remove. Nothing changes |

## Know before you go on

- **An item you deleted on the old build may come back once.** Nothing had recorded that delete. Delete it again and it stays gone.
- **Automations:** one you saved earlier that opens a web page is refused until you turn on "May use things that leave this Mac" for it.
- **OpenAI's shell, skills, file edits and computer use** are sent for the first time. Their form comes from OpenAI's own published types; no real call has been made.
- With a dollar ceiling set, Claude's code interpreter, computer use and browser use are left out of a message, because their price has no upper limit. That is as before; now the reply says so.
- **TIA's web errands with Claude** are sent without their browser tool, because of her own $1 budget rule. It is older than this session and not fixed; it is queued as a separate task.

## Status and links

- Report: [GATE_S2](docs/build-contract/v6.8.8.13/GATE_S2.md). Session 1: [GATE_S1](docs/build-contract/v6.8.8.13/GATE_S1.md). Plan: [PLAN](docs/build-contract/v6.8.8.13/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Next: session 3's kickoff (TIA Home runs; the keys move). Before it moves a real key, it should save a made-up one, rebuild LocAI Vault, and see whether macOS asks for your password.

## Questions for Ty

1. **xAI's management key.** Leave it in Chrome, as you decided on 24 December, or add the slot to LocAI Vault in session 3 (one line of Swift)?
2. **Your paired phone.** With Zero-egress on, may TIA's replies still reach it? Today they do. It matters for v6.8.8.14.
