# v6.6.5.1 — owner smokes. THE BUILDER RAN NONE OF THESE.

Every gate in this release is a deterministic, $0, production-path test. No paid
provider call was made and no browser automation was run.

**A — Interact navigation ($0).** Open GPT or Grok. Your conversations should be
in the sidebar under that provider, not as pills in the page. Click one: it
switches to that exact conversation. Hover the list (or Tab into it) and a dashed
“New chat” should slide in; move away and it retracts. Click it — you get a new
conversation that starts in **Chat**, even if the one beside it was Coding.
Switch it to Coding, reload, and confirm each conversation kept its own mode.

**B — Coding presets ($0).** Switch a GPT conversation to Coding. Engineer,
Reviewer, Debugger, Architect, Refactor and Concise should be offered. Switching
back to Chat returns the conversation presets. The transcript must not change
either way.

**C — legibility, both themes ($0).** Check that the selected conversation and
the selected Chat/Coding mode are obvious, and that the *inactive* mode still
reads as something you can click. This is the one thing tests cannot settle —
`OWNER VISUAL UNVERIFIED`.

**D — Hub file chips ($0).** In New Job, toggle Project file chips and confirm
the “N files in scope” line follows them. Do the same for Roundtable saved files.
Create the job and confirm its sources are exactly the chips you left selected.

**E — ticket draft durability ($0).** Start a ticket, type a title and body,
attach a file, pick a route. Switch conversation, switch provider, change space,
close the sheet. Reopen: everything should be there, attachment included. Reload
the page and check again. Then press **Discard draft** and confirm it clears —
and that **Close** does not.

**F — cost and evidence preview ($0).** With a route and model chosen, read the
estimate line. Toggle the image attachment, change the spend ceiling, turn Code
Interpreter on and off, select and clear a Prepared Repository — the line should
follow each change. Nothing should be sent while you do this. With no evidence
selected at all, it should refuse and say what is missing.

**G — GPT conversational image ($ per image, owner-controlled).** Only after the
deterministic tests pass. Generate one image in a conversation. Then ask for a
change and confirm it EDITS that image rather than making a new one. Then mask a
region and confirm only the painted area changes. Watch for preview frames while
it renders — they should be labelled and should not end up saved. Click a
thumbnail and check the provenance line describes what actually happened.
Stop at the first unexpected behaviour.

**H — selective provider canaries ($ tiny).** Only if still needed: one Qwen
retrieval call, one Z.ai web search, one Kimi turn. Do not run a broad paid
matrix. Gemini streaming is not part of this smoke.

**I — DeepSeek honesty ($ one turn).** A DeepSeek reply arrives in one block, not
token by token. That is now what the app claims; nothing should imply streaming.

**J — Grok preservation ($0 to look).** Web, X, code, image generate/edit,
attachments and MCP should be exactly as they were. A fresh conversation should
still have Code Interpreter **off**.
