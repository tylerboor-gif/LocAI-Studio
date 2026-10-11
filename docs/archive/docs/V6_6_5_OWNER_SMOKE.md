# v6.6.5 — owner smokes (A–AG). THE BUILDER RAN NONE OF THESE.

Checkpoint One changes capability gating and one transport. There is no new
conversation shell yet, so the smokes are narrow on purpose.

**A — Gemini image, the headline repair ($ small, one turn).** Open Gemini →
Chat. Paste or attach a screenshot and ask something that can only be answered
by looking at it ("what colour is the button in this image?"). Before v6.6.5 the
picture never left LocAI and Gemini answered from the text alone while the turn
was still billed. It should now actually see the image.

**B — paperclip and paste agree ($0).** On a model with no image support (Kimi,
or a non-`-vl` DeepSeek id), confirm the 📎 control is absent **and** that Cmd+V
of an image now shows a short explanation instead of silently attaching. Text
paste must be unaffected. Then switch to a vision-capable model and confirm both
come back.

**C — Qwen / GLM honesty ($0).** On Qwen or GLM, confirm there is no image
paperclip. This is intentional: those chat transports do not send images yet.
The provider can; we cannot; the UI says what we can do.

**D — no regression elsewhere ($0 to look).** GPT, Grok and Claude chat should
be unchanged — attachments, hosted tools and streaming exactly as in v6.6.4.2.
Grok's image generation/editing path is untouched.

**E — Gemini streaming ($0).** Gemini replies still arrive in one settled block,
not token by token. That is unchanged and now recorded honestly; no spinner or
Cancel affordance should imply otherwise.

Nothing in this checkpoint performs an external action, and no practical-action
trust states exist yet — that is Checkpoint Two §25.

---

# Checkpoint Two additions

**F — the migration, on GPT Chat ($0).** Open GPT → Chat. Your existing GPT
conversation should be there as before, now shown as a named conversation in the
new strip at the top, auto-titled from your first message. Nothing should be
missing — including a half-typed message you never sent.

**G — siblings and reload ($0).** Press ＋ New chat, send something short, then
switch back to the first conversation and confirm its history is intact. Switch
forward again. Reload the page. Both must still be there, and you should land in
whichever you had selected. Give the two conversations different models and
confirm each keeps its own.

**H — rename / archive / delete ($0).** Double-click a title to rename; the name
must survive new messages. Archive one: it leaves the list, the surface moves to
a live sibling, and Restore brings it back with its history. Delete asks first,
and cancelling must not delete.

**I — nothing else moved ($0).** Claude, Grok, Gemini, Kimi, DeepSeek, Z.ai and
Qwen Chat are deliberately still single-conversation and should look and behave
exactly as they did in v6.6.4.2. That is the incremental migration working, not
a bug.

**J — Claude, a different transport ($0).** Open Claude → Chat. Your existing
Claude conversation should be there as conversation #1, with its own switcher.
Repeat Smoke G here. GPT runs the Responses path and Claude runs
`utils/anthropic.ts`; if siblings work on both, the seam is provider-neutral.

**K — every provider migrated ($0).** Grok, Gemini, Kimi, DeepSeek, Z.ai and
Qwen Chat and Code now also run on the conversation store and adopt their
existing history, but they do **not** yet show a switcher — that arrives with
the navigation work. Confirm each still opens with its previous history intact
and behaves exactly as before. Supersedes Smoke I.

**L — independent settings ($0).** In Claude, give two conversations different
models and different temperatures, reload, and confirm each kept its own.

**M — sibling isolation, the one that bit ($0).** In GPT Chat, stage an image
(or attach a file) in conversation A **without sending**. Switch to conversation
B. The composer must be empty — no carried-over image, no carried-over
attachment. Before this build both were shared across siblings and would have
been sent with B's next turn. Switch back to A and your staged image should be
waiting where you left it.

**N — Chat/Coding mode ($0).** Use the ◇ Chat / ⌗ Coding toggle on a
conversation. The transcript must be unchanged both ways. A sibling must stay in
Chat while this one is in Coding. Reload: each keeps its own mode. Coding shows a
short context panel that says no workspace is attached yet — that is accurate,
not a placeholder to ignore. Code surfaces (gpt-code, claude-code, code) offer no
toggle, because they are already Code.

**O — switchers everywhere ($0).** All fourteen Interact surfaces now have the
conversation strip. Supersedes Smoke K. Global navigation must look untouched.

**P — Coding is real now ($0/local).** In a conversation, switch to ⌗ Coding and
press Attach repository. A contained copy is staged — the original repository is
never written. The panel should name the workspace and file count, show no
verification profile yet, and show "May write" **unchecked**. Leave it unchecked
and confirm the conversation cannot write. Tick it, and it can. A sibling
conversation must still have no workspace at all.

**Q — one model for Coding ($0).** The Interact sidebar no longer lists Code for
any provider. Your old Code conversations should appear in that provider's
conversation list as Coding-mode conversations, history intact, marked by origin.
Supersedes Smoke N's page expectations.

**R — delete really deletes ($0).** Stage an image in a conversation, attach a
file, then delete the conversation and confirm. Reload. It must not reappear, and
neither should its image or attachment. A Gallery image it referenced must still
be in the Gallery — references die, shared bytes do not.

**S — ticket handoff ($0).** Route a Work Queue ticket to a specific Interact
conversation and to a new one. Both must show the context banner, the canonical
ticket must stay in Work Queue, and **nothing may be sent** — no message should
appear in the transcript until you write one.

**T — the model can actually use the workspace ($ one turn).** In a Coding
conversation with a repository attached and "May write" **off**, ask the model to
change something in a file. It should read the file, then tell you it cannot
write and describe the change instead. Tick "May write" and ask again: it should
make the edit in the contained copy. The original repository must be unchanged
either way.

**U — the old Code route is inert ($0).** If you still have a bookmark to a
`…-code` page, opening it must show that provider's conversations, not an empty
parallel surface, and must not create a new conversation there.

**V — delete takes the workspace with it ($0).** Attach a repository to a
conversation, make an edit, delete the conversation. The staged copy must be gone
from disk — not just hidden. A sibling's workspace must survive.

**W — handoff lands where you chose ($0).** From Work Queue, route a ticket to a
named Interact conversation that already has a half-typed draft. You should land
in that exact conversation, your draft must be intact, and nothing may be sent.

**X — Claude hosted images ($ one turn).** Send Claude an image that is a hosted
`http(s)` URL rather than a pasted file. Before v6.6.5 the URL was dropped and
Claude answered from the text alone while the turn was billed. It should now see
the image.

**Y — approved is not passed ($0, local).** In a Coding conversation, approve the
verification profile. The panel must read "approved, not yet run" and "Last run:
never run" — no green tick anywhere. Press Run verification and confirm the
result is what actually happened. Then make a workspace edit: the result must
change to "the workspace changed since the last run", not stay passed.

**Z — honest repository label ($0).** The Coding panel should say it attaches
*this LocAI repository* and state plainly that choosing among several is not
built. It must not imply a repository picker exists.

# Checkpoint Three smokes

**AA — GPT images in the conversation ($ per image).** In a GPT conversation, open
the Image panel, leave it on Auto and ask for a picture. It should arrive in the
conversation, not in Generate. Then say "make it night" — that should EDIT the
previous image, not start a new one. Click a thumbnail: the provenance line must
describe the real chain.

**AB — masked inpainting ($ per image).** With an image in the conversation,
press "Mask a region", paint over one part, and send a change. Only the painted
area should change. This uses the same mask canvas as Forge/unComfy, so brush,
erase and clear behave exactly as they do there.

**AC — partial previews ($ per image).** Set Previews to 2 or 3 and generate.
Unfinished frames should appear and be labelled as previews. They must never end
up in the image strip — only the finished image is kept.

**AD — Qwen, Kimi and Z.ai vision ($ one turn each).** These now accept images on
vision-capable models (`qwen3-vl-*`, `kimi-k3`/`k2.6`, `glm-*v`). Attach a picture
and ask about it. On a text-only id of the same provider the paperclip must stay
hidden — the capability is per model, not per provider.

**AE — DeepSeek honesty ($0).** DeepSeek must offer NO hosted web search, file
search, code interpreter, computer use or MCP. Hovering a hidden one should say
DeepSeek documents that it does not support it. Streaming, function calling and
`deepseek-flash` vision must all work.

**AF — Grok unchanged ($0 to look).** Web, X, code, image generate/edit,
attachments and MCP must be exactly as they were in v6.6.4.2.

**AG — Gemini still does not stream ($ one turn).** Gemini replies still arrive in
one block. That is recorded, not hidden; nothing should imply otherwise.
