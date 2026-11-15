# v6.8.7.3 — Gates 1 and 2: conversation, memory, and the Mac-side store

Linux-verified only. Your Mac proves it with `pickup-a` (Checkpoint A).

## Gate 1 — Conversation (D1, D9)

**What you can do now**

- Ask the minor-key question and get a real answer from Qwen; follow up ("Like a minor key in a song.") and be understood.
- See TAI reach for Apple's private cloud by himself when Qwen's answer falls short, or when a question is too deep for
  this Mac. The stage says "Thinking harder (Apple's private cloud)". The reply's receipt names it and says why.
- See how much of Apple's private cloud is left: in Decision Lab › Health, on the Routing tab, and beside the switch.
- Turn the standing permission off with one switch: "Let TAI use Apple's private cloud when he needs to". Off means
  only when you say "think harder".

**How it works**

| Step | Who | When |
|---|---|---|
| 1 | Apple | Quick things: greetings, commands, quick facts, definitions, sums, short writing help. |
| 2 | Qwen | Anything that needs explaining or reasoning; music, technical, advice and planning questions. Your pins win. |
| 3 | Apple's private cloud | "Think harder"; a question the decision calls deep; a Qwen reply caught as a non-answer. Once per question. |

- **The decision.** LocAI flags a turn before anyone answers when it has a question word (why, how, explain, what
  about), more than 12 words, a specialist word, or follows a turn Qwen answered. Flagged turns are decided first.
  Other turns: Apple starts answering while the decision is taken, and his first words wait for it for at most 600 ms.
- **Apple's exit.** Apple may reply with one exact word when a question needs more than a sentence or two. LocAI never
  shows or speaks it and gives the turn to Qwen.
- **Non-answers** are caught before a word is shown or spoken: a clarifying question in reply to a complete question,
  "not sure what you mean", "I can't help with that". From Apple it goes to Qwen; from Qwen it goes up once.
- **Clarifying questions** are allowed when a request really lacks something. Never two in a row.
- **History.** A follow-up carries the conversation on every route. When Apple's session is rebuilt, the last question
  and answer go to him in full. Each reply's context record lists the earlier turns it was given and what Apple's own
  session holds (turns and tokens, measured after the reply). That measurement closes the "retained history" half of
  carried exception 4; image tokens stay unknown.
- **Honest labels.** A reply's model field names the model that answered. The Routing tab states the rule in force.
- **Private sources never go.** Earlier turns made from Mail and other private sources are withheld from the request,
  as before. A turn that itself uses what LocAI read on this Mac does not go at all; TAI says "I kept this one on the Mac."

**Two places where the code and the plan differ (safer reading taken; see RESUME, Questions for Ty)**

1. Apple gives no percentage for the private-cloud quota. It gives three states (plenty left, running low, used up) and
   a reset date. "Running low" stands in for the plan's "under 15%": TAI stops escalating by himself and keeps the rest
   for "think harder". When this Mac cannot read Apple's figure, LocAI shows its own count of uses today, labelled so.
2. Flagged turns are decided before Apple starts, in both arrangements. The decision usually takes longer than 600 ms,
   so running it beside Apple's answer would let Apple answer the very questions it should hand up.

**Barge-in (D9).** One test matrix covers both settings: you speak over a reply (TAI stops under both); "mm-hm" pauses
then resumes under conversational and stops him under immediate; a redirect is followed; "what you heard" is exactly
what was spoken. See [GATE_1_BARGEIN_AND_PROBES](GATE_1_BARGEIN_AND_PROBES.md).

**Checked by:** `tests/live-session/v6873-conversation.ts` (your three turns replayed first), the router tests,
`tests/live-session/v6873-bargein-matrix.ts`. On your Mac: `pickup-routing-cost`, `pickup-routing-flagged`,
`pickup-pcc-quota`, `pickup-pcc-escalation`, `pickup-bargein`.

## Gate 2 — Memory (D2) and the Mac-side store (D3)

**What you can do now**

- Mention something twice across sessions and find TAI knows it.
- Ask about last week's conversation and get an answer with the date.
- Clear your browser data and lose no conversation and no TAI setting.

**Memory**

| Tier | How it gets there | Does it fade? |
|---|---|---|
| Core | You said "remember…", or typed it in yourself. | Never. First in line. |
| Known | A noticed memory reinforced twice; an import; your correction. | No. |
| Noticed | TAI picked it up from your own words after a session. | In 30 days, unless reinforced. Then it is deleted, text included. |

- **Noticing** runs on the Mac after a session ends and the Mac has been idle for 20 seconds, never beside a live
  conversation. Apple's on-device model reads your own turns only, one at a time. At most five per session.
- **Never kept without "remember…":** health, money, other people's private details, anything from Mail, and anything
  said after a Mail read in that session. A fixed screen and the model's own category must both clear a memory.
- **No invented memories.** A proposed memory must be made of your own words, or it is refused.
- **Reinforcing:** you say it again, or TAI uses it and your next turn isn't a correction. Two make it Known.
- **Fixing:** "that's wrong" or "forget that" deletes it on the spot. "No, it's …" replaces it. A new memory on the same
  subject replaces the old one, which stays only in the "TAI learned" log.
- **First use:** TAI confirms a noticed memory in passing, once.
- **Past conversations:** each finished session's summary is saved with its date and a link to the transcript.
- No approval prompts anywhere.

**The Mac-side store.** Saved conversations (with retained look images) and TAI's preferences now live in
`.locai/tai/store/` on the Mac. First run copies them from the browser, checks the counts, then reads from the Mac. The
browser copy is left untouched for this build and no longer written.

**Still in browser storage (not moved in this build; listed for a later one)**

| Group | Examples |
|---|---|
| Hub and chat | job records, outputs, thumbnails, previews, collections, stars, chat projects, embeddings, documents, audio |
| Models and money | model preferences, intake, discovery, tombstones, qualification packets, pricing, provider finance |
| App | runtime settings, UI layout, provenance, routing, reasoning, Decision Lab, Desk Lab choices, credentials for Gemini |
| TAI safety records | action records and pending activity (kept where they are: they fail closed on unreadable storage) |

**Checked by:** `tests/storage-integrity/v6873-memory-tiers.ts`, `tests/storage-integrity/v6873-mac-store.ts`. On your
Mac: `pickup-memory` and the import step in `pickup-a`.
