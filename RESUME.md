# v6.8.8.13 session 5 is built: a 12-minute check

> **No Swift changed.** macOS asks you for nothing, and no Mac app is rebuilt.

**CI is still running:** run [51711081401](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51711081401) on `ccd0e12f`. Wait for it before you begin.

## Before you start

1. Pull `claude/stoic-wright-a45yj5` in GitHub Desktop.
2. Restart LocAI's launcher and reload the page. The launcher changed, so a reload alone is not enough.

Cost: a few cents if you ask with Claude. The optional GPT Live minute is about 5 cents, plus a little if she uses a tool.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 4 | TIA › Abilities › Permissions & Sources › Mac & files: turn on **Read LocAI's source code** (for Claude, also **Cloud may see**). Ask TIA: "Look up where paidBudget is defined in your own code and tell me what it does" | A real file and line (`src/utils/tai/brains/paidBrain.ts`), and that her paid calls are tracked, not limited |
| 4 to 6 | Open the model picker in Interact, then in Projects, Roundtable, the Hub and Squad | **GPT-6.3 Astra** is there. No Pro mode, no Ultrafast; Fast is offered |
| 6 to 8 | TIA's side rail. Optional: with OpenAI connected, **Cloud voice sessions** on and Zero-egress off, pick **GPT Live**, 1 minute, say one sentence, press Stop after 15 seconds | A GPT Live card with "How soon she speaks" and a voice list (Marin). She answers aloud; the cost appears in the top bar |
| 8 to 10 | TIA › Settings › System & Remote. Then TIA › Companion, and look in the rail for Apple Intelligence | No large empty gap under the short cards. No "Companion" heading. Apple Intelligence is under **More brains** |
| 10 to 12 | Look at Mini-TIA on a page with a wide header row. Open New models | She can sit in the empty part of the header and never covers its words or buttons. Finished models are under **Wired in recently** |

If GPT Live fails to start, send me the words on screen. It has never spoken to OpenAI, so this is the most likely thing to need a fix.

## Know before you go on

- **Your phone may now choose a paid brain** for its own messages, under its daily limit. Your choice on the Mac is not changed by it. System & Remote shows which brain a phone uses.
- **An older hole is closed:** the launcher could be led to read a file outside LocAI's folder, or a settings file with secrets in `scripts`.
- **The next new tool for TIA needs room made.** The private cloud's limit is nearly full.

## Status and links

- Report: [GATE_S5](docs/build-contract/v6.8.8.13/GATE_S5.md). Earlier: [GATE_S4](docs/build-contract/v6.8.8.13/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.13/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.13/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.13/GATE_S1.md). Plan: [PLAN](docs/build-contract/v6.8.8.13/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Next: this check, then Gate Z closes v6.8.8.13.

## Questions for you

1. **Two abilities read LocAI's code:** the new "Read LocAI's source code" (Mac & files) and the older "Read LocAI's own source" (Web & browser). Remove the older one, or merge them?
2. **May a phone's paid brain read what you said at the Mac in the same conversation?** It does now, as any brain you switch to does. Your private sources stay out unless you let cloud brains see them. I would keep it: without it, the phone loses the thread.
