# LocAI Studio — Plan v5.5.0.2
**Base:** v5.5.0.1. **Goal: the firm ground the seam needs.**

---

## 0. The same bug, a third time, and what actually stops it

v5.5.0.1's headline was *"a hand-enumerated subset of a registry is a bug waiting
for the next entry."* I fixed the **display** map and left the **send** map.

`ProjectWorkspace.tsx:681`:

```ts
webSearch: !!tools.webSearch,
xSearch: !!tools.xSearch,
codeInterpreter: !!tools.codeInterpreter,
imageGeneration: !!tools.imageGeneration,
googleSearch: !!tools.googleSearch,
codeExecution: !!tools.codeExecution,
urlContext: !!tools.urlContext,
```

Seven flags typed out. **`applyPatch`, `toolSearch`, `hostedShell`, `skills`,
`fileSearch`, `computerUse` and `browserUse` are not among them.** So Astra's Edit
files toggle stores `project.tools.applyPatch = true` and the sender throws it
away. GPT was telling the truth for the third time in three builds: *"this session
exposes no apply_patch."*

The comment sitting directly under that block, from v4.7, reads:

> *"A toggle the send path does not read is a switch that does nothing, which is
> the failure the registry exists to prevent."*

It was written when two flags were added by hand. The lesson was recorded and the
**shape** was left in place, so it happened again.

**The fix is structural, and it is the only item here I would call non-optional:**

1. **Spread, never enumerate.** `...tools` into the options object, with the two
   Gemini aliases folded after. A tool added to the registry reaches the wire
   with no edit here.
2. **A compile-time check.** `ChatOptions`' tool fields are derived from `ToolId`
   — `Partial<Record<ToolId, boolean>>` — so a registry entry with no home in the
   options type is a build error rather than a silent drop.
3. **Then grep `!!tools\.` and `!!config\.` across the tree** and kill every other
   copy. Compare's rail, the Gemini panel and the Roundtable each keep one.

Until (2) exists this recurs. It has recurred three times.

---

## A. THE ARCHIVE IMPORT — IT ALREADY WORKS, IN THE WRONG PLACE
*Smoke 7, and this is better news than it looked.*

**There are two importers.**

`ArchiveBackup.tsx:232` — `accept=".zip"`, multi-part aware, calls
`importArchivePart`. **This is the real one and it does what you need.**

`Account.tsx:391` — `accept=".json"`, labelled **"↑ Import backup.json"**. This is
the legacy prompts-and-history importer from before the archive existed.

You reached for the one that is labelled like the thing you wanted. That is not a
user error; it is two controls with one obvious name.

**Fix:**
- The account page's importer accepts **both** and routes by extension — a `.zip`
  goes to `importArchivePart`, a `.json` to the legacy path. Relabel it
  **"Import backup"**.
- The `ArchiveBackup` widget says plainly that this is where a full archive goes,
  and names the multi-part case (`part1.zip`, `part2.zip` — select them all).
- **Verify the round trip on 5,300 entries before anything else in this build
  ships.** That is the migration, and it is the only test that matters today.

## A.2 THE MANIFEST SHOULD DESCRIBE THE CONTENTS
You are right that counts and a version do not let you confirm anything.

**Fix — the manifest becomes an inventory:** entries broken down by tier
(meta / thumb / prev / out) with byte totals, collections by name, chat projects
by provider with chat counts, memory files by path and size, and settings keys by
name. Plus what was deliberately excluded, and why.

Then "did my stances come across" is answerable by opening `MANIFEST.json`,
without importing anything.

---

## B. PROJECTS — LIMITS, RENAMES AND SAVE
*Item 1.*

- `MAX_PROJECTS_PER_PROVIDER` 3 → **5**; `MAX_CHATS_PER_PROJECT` 3 → **5**.
- **Rename a chat**, everywhere, not just projects. The pencil next to a project
  gets a sibling on each chat row.
- **"Save chat to Gallery" saves the chat you are in**, not every chat in the
  project. Read the current chat, not the project's list.

**And I need to find out what renamed your chats.** Nothing in v5.5.0.1 touched
chat titles deliberately, so either the title-from-first-message logic re-ran on
load, or my project-row edit disturbed the id that titles key off. **This gets a
reproduction before a fix** — silently rewriting your data is the worst class of
bug in this app and I will not guess at it.

---

## C. THE TURN BUDGET — ONE COMPONENT, EVERYWHERE
*Item 2, 2A, and I agree with you about max tokens.*

**What Chat already has** (your screenshot): *Budget for one turn* — Tool rounds
with a slider, "Stop at" as a numeric field with `0 = no ceiling`, and a line
saying the ceiling stops the NEXT round rather than the one in flight.

**What Projects got in v5.5.0.1:** two sliders I invented, in the wrong place,
capped at 12.

**Fix: extract Chat's block as `TurnBudgetSection` and mount it in Projects, the
Roundtable and Compare.** Not a similar-looking copy — the same component. Rounds
go to 40 to match Chat. The dollar field is numeric, 0.05 steps.

**On either/or.** I would keep both and make the relationship explicit rather than
forcing a choice, because they stop different things: rounds stop a loop, dollars
stop an expense, and a cheap infinite loop is still a bug. The honest wording is
**"whichever comes first"**, stated once under the pair. If you still want one
control after seeing them side by side, say so and it becomes a segmented
selector.

**On max tokens — yes, remove it as a control.** Everywhere. It is a footgun that
cuts an answer mid-sentence, and the dollar ceiling is the bound that actually
protects you. The request still *sends* a max (Anthropic requires one) — it is
computed from the model's own maximum, which is what Projects has done since
v5.4.1.1 and what nobody has missed.

**2A — `MAX_READ_ROUNDS` and tool rounds are the same thing now**, as of
v5.5.0.1: it reads the rail's value. The name is a leftover and should go, because
two names for one number is how the next person adds a second control for it.

---

## D. TEMPERATURE, AND ANOTHER SNAP AUDIT
*Item 3, and you are right to distrust it.*

Astra shows a temperature slider in Projects and not on Chat. GPT-5/6 **reject**
`temperature` outright — `temperatureFor` omits the field — so the slider is
moving a number that never reaches the wire. It is not that temperature is
subtly ignored; it is not sent at all.

**Root cause:** the Projects rail renders the slider unconditionally instead of
asking `temperatureFor` whether the model has one. Chat asks.

**Fix, and it is the same shape as §0:** the rail asks the registry for **every**
control, not just tools. A control the model does not accept is not rendered.
Then walk the grid — temperature, effort, thinking, max tokens, tool rounds,
ceiling — across all five providers × Chat / Code / Projects / Compare /
Roundtable, and write it down as N of N.

---

## E. PER-ROUND STREAMING, GLOBALLY
*Item 4, and I agree — no more whack-a-mole.*

v5.5.0 fixed this for Projects by setting `liveTurn`. GPT still dumps, which means
the OpenAI-compatible path does not emit between rounds the way the awaiting
transports do.

**Fix, once, in the shared layer:** the continuation loop emits a round boundary
into the stream — the same marker `InterleavedTurn` already knows how to place —
so every provider that streams gets the same shape without per-provider work. It
costs no tokens: it is a client-side separator, not a model instruction.

**Then the grid**: five providers × five surfaces, tool rows appearing inside the
reply as it arrives. Written down, not sampled.

---

## F. MEMORY EXPORT AND IMPORT, PER FILE
*Item 5. You asked in v5.5.0.1 and I moved it to v5.5.1 without saying so. That
was mine.*

Save one memory file to disk; load one back. In the Account memory pane, next to
Edit / Rename / Clear / Delete. A scope digest is expensive to regenerate and
there is currently nothing to keep it in.

---

## G. CLAUDE'S SPACE DOES NOT ASK FOR A KEY
*Item 6.*

Every other space lands on its account tab when its key is missing. Claude does
not, so a fresh Chrome profile reaches a Claude space with no key and no prompt.

**Fix:** whatever `spaces.ts` uses to pick a landing page when a key is absent has
no Anthropic entry — the same four-of-five signature as `PROVIDER_IDENTITY` in
v5.4.1.1. Add it, then check all eight spaces rather than the one reported.

---

## H. ORDER

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A** — the importer routes by extension; verify 5,300 entries | The migration is blocking everything you do next. |
| **2** | **§0** — spread not enumerate, plus the compile-time check | Unblocks apply_patch and stops the third recurrence becoming a fourth. |
| **3** | **G** — Claude's missing key landing | One line, and Chrome is your daily driver now. |
| **4** | **C** — `TurnBudgetSection` everywhere; max tokens removed | |
| **5** | **D** — rail asks the registry; walk the settings grid | |
| **6** | **E** — round boundaries in the shared loop; walk the grid | |
| **7** | **B** — limits, chat rename, per-chat save (and reproduce the rename) | |
| **8** | **F** — per-file memory export/import | |
| **9** | **A.2** — the manifest inventory | |
| **10** | Docs, amend the master handoff, package |

---

## I. WHAT WOULD MAKE ME SAY THE GROUND IS FIRM

Not "smoke passed." These three:

1. **A 5,300-entry archive exports from Safari and imports into Chrome intact**,
   confirmed against the manifest inventory.
2. **Astra edits a project file end to end** — toggle, card, diff, Run, changed
   file, old version in history.
3. **The settings grid is written down as N of N** — every control, every
   provider, every surface, checked rather than sampled.

Until those three, the seam waits. It is the one refactor where a pre-existing
bug and a refactor bug are indistinguishable.
