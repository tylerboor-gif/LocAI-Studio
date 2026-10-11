# LocAI Studio — Build Plan v5.4.1
**Base:** v5.4.0. **Source:** Ty's 5 Sep smoke pass + eight QoL items.

---

## 0. Two root causes explain most of the list

**A — the Projects crash is an infinite render loop, and it is mine.**
**B — tiered memory's new commands were never reachable, and that is mine too.**

B is the bigger finding: the manifest-first design that v5.4.0 was built around has
not actually run once. Everything else on the list is small.

---

## A. THE PROJECTS CRASH — A PUBLISH LOOP
*Headline. Explains the stutter, the input lag, the shaking scroll and the crash
while idling.*

### A.1 Root cause

`ProjectWorkspace.tsx:284`:

```tsx
usePublishTips(
  `project:${provider}`,
  <ChatTips provider={registryProvider} />,   // ← a NEW object every render
  active,
);
```

`usePublishTips` has `node` in its effect dependencies. JSX creates a fresh object
on every render, so the dependency is never equal to last time, so the effect
fires **on every render**. It calls `publish()`, which is `setEntry` inside
`TipsSlotProvider` — and that provider is mounted **outermost, around the whole
app**. So one publish re-renders everything, which re-renders
`ProjectWorkspace`, which builds another element, which publishes again.

That is a tight loop with a React state update in it. It does not stop when you
stop typing, which is exactly why it crashes **while idling**, and why the input
lags and the scroll judders — the browser is re-rendering the entire tree
continuously in the background.

Chat does not do this because `Chat.tsx:442` wraps its node in `useMemo`. I
memoised one caller and not the other.

### A.2 The fix — three layers, because one is not enough

**1. Memoise the node in Projects.** Immediate stop. One line.

**2. Make the hook impossible to misuse.** A hook that loops when a caller forgets
`useMemo` is a trap, and the next surface to publish tips will fall in it. Hold
the node in a ref and key the effect on `pageKey` and `active` only:

```ts
// v5.4.1 — the node lives in a ref and is NOT a dependency. A caller passing
// fresh JSX must not be able to drive a render loop through the provider.
const nodeRef = useRef(node);
nodeRef.current = node;
useEffect(() => {
  if (!active) return;
  publish({ pageKey, node: nodeRef.current });
  return () => publish(null);
}, [publish, pageKey, active]);
```

**3. Move the slot off React context onto a subscription store**, the same shape
`attention.ts` and `workLog.ts` already use. Today publishing re-renders the whole
app because the provider wraps everything; with a store only `TipsPill`
re-renders. **This is the structural fix** — layers 1 and 2 stop this loop, layer 3
stops the class.

### A.3 Also fix while here
`Chat.tsx:435` — `useEffect` with **no dependency array** calling `setTipsVisible`
on every render. React bails out when the value is unchanged, so it is not a loop,
but it runs on every render of every chat page forever. Give it a real trigger.

**Acceptance:** open a project, type nothing, wait two minutes. React DevTools
should show no re-renders. Typing should not lag.

---

## B. TIERED MEMORY'S NEW COMMANDS WERE UNREACHABLE
*Explains smoke 1, smoke 5, and why the manifest design never ran.*

### B.1 Root cause

`appTools.ts:339`, the memory tool's parameter schema:

```js
enum: ['view', 'create', 'str_replace', 'insert', 'delete', 'rename'],
```

v5.4.0 added `manifest`, `search`, `digest` and `promote` to the handler and to
the tool's **description** — and never to the **enum**. A model cannot emit a
command the schema forbids. The parameters `query`, `summary` and `source_hash`
are missing too.

So: the handler works, the description tells the model to use it, and the wire
refuses. Three of the four smoke results follow from this.

- **Smoke 1 — Claude used the sticky note.** Asked to "check your memory", the one
  reading command it could actually call was `view`, which needs a path it did not
  have. `manifest` — the command that answers "what is in here" — was not
  offered, so it reached for `add_note` and correctly reported it could not read
  it back.
- **Smoke 5 — promote refused.** GPT could not emit `promote`, so it tried
  `create` at a Core path. The scope guard refused that, correctly. The refusal
  was right; the missing command was not.

### B.2 The fix

Add the four commands and three parameters to the schema. Then, because the guard
message was also unhelpful:

```ts
// v5.4.1 — name the way out. A scope-guard refusal that does not mention
// `promote` reads as "you may never write to Core", which is not the rule.
if (!writable(p)) {
  return err(
    `Cannot write directly outside ${root}. To move an existing entry up to `
    + 'Core, use command "promote" with its name — that is allowed and is '
    + 'recorded in the entry\'s history.',
  );
}
```

**Then re-run smoke 1–5.** They were not testing what they looked like they were
testing.

### B.3 Answering Ty's question in smoke 5
Yes, the refusal was correct **for a direct write**. A project seat writes into its
project's tier by default, deliberately, so working notes do not silently become
permanent facts. `promote` is the sanctioned path up, it needs no permission, and
it stamps `promotedFrom` so the history shows where the entry came from. It simply
was not callable.

---

## C. THE REST OF THE SMOKE PASS

### C.1 — Clear entries did not clear *(smoke 10)*
**Root cause.** `writeMemoryManually(path, '')` stores an empty string, and
`readFile` treats `''` as absent:

```ts
return typeof v === 'string' && v !== '' ? v : null;
```

So the file still exists but reads as nothing, the open editor keeps the body it
already had in state, and nothing visibly changes.

**Fix:** a real `clearMemoryFile(path, by)` in `memoryTool` that writes a
one-line placeholder rather than an empty string, stamps `cmd: 'cleared'`, and
lets the generated header carry a **"cleared by You on DATE"** line — Ty's own
suggestion and the right one, since a memory that can be blanked without a trace
is worse than one that cannot be blanked. The pane closes the open file and
refreshes.

### C.2 — The sticky note is global *(smoke 4)*
`add_note` writes one note per **space**, not per session, so every roundtable
shares it. That was right when a note was a scratchpad for a tab and is wrong now
that sessions are a real object.

**Fix:** scope the tab note the same way memory is scoped — `resolveScope` already
returns the surface key. A roundtable session gets its own note; the space-level
note stays for Chat and Code.

**And Ty is right that smoke 4 was a weak test.** Reading a note the model can
also see in the transcript proves nothing. The replacement: seat A writes, then
**start a new turn where seat B has no transcript access** and ask B who wrote it.
Rewritten in §F.

### C.3 — Where should notes go?
Smoke 4 asked. Now that memory is tiered the answer is: **memory, not the sticky
note.** The note is a human scratchpad you can see and edit in the rail; memory is
the model's record with provenance, tiers and a manifest. The Projects and
Roundtable system prompts should say so plainly, which is item 6.

---

## D. THE BUG LIST

**D.1 — Approval cards render inline and enormous *(item 1)***
Image 3 shows an `add_note` card as a full-height inline block pushing the
transcript down. `ApprovalHost` is `layout="inline"` in Projects and the card has
no height cap, so a long argument becomes a wall.

**Fix:** a `floating` layout — pinned above the composer inside the transcript
column, `max-height: 40vh` with its own scroll, and the argument body collapsed to
three lines with "show more". **Inside the page's own scroll container**, not
`position: fixed` on the window — that is what caused cards to bleed across pages
before. Applies to every surface that hosts a card.

**D.2 — Three independent scroll panes in Projects *(item 2)***
Roundtable already does this. Projects nests all three in one column, so the whole
page scrolls together. Give each pane its own `overflow-y: auto` and — the part
that bit us in v5.4.0 — `min-height: 0` on every flex ancestor. The
files/instruction/notes pane keeps its natural height and only scrolls once its
content exceeds it.

**D.3 — Response indicator sits under the composer *(item 3)***
The busy pulse is rendered after the transcript, outside its scroll container, so
the composer covers it. Move it **inside** the transcript, pinned to the bottom of
the scroll area above the composer. Check the same placement on Chat, Code and
Roundtable.

**D.4 — Save custom stances *(item 4)***
The five presets are a constant array. Add user stances alongside them, stored
like saved system prompts, with the same "start from" chips. Editing a built-in
one saves a copy rather than overwriting it.

**D.5 — Jump to the bottom on send *(item 5)***
Sending while scrolled up leaves you looking at old turns. Scroll to bottom on
send, and while a reply streams **only if you were already near the bottom** —
auto-scrolling someone who has deliberately scrolled up is worse than not
scrolling. All four interact surfaces.

**D.6 — Claude shows no guidance in the instruction pane *(item 6)***
Two separate things.

*The missing panel:* the instruction pane renders provider guidance from a per
provider source that has no Claude entry — Grok, GPT, Gemini and Kimi have one.
Add Claude's.

*The contradiction, which matters more.* Ty asks which instruction wins. **Neither
— they are all sent, and the model picks.** Three texts reach a project turn: the
Projects core system prompt, the project's own instruction, and the memory tool's
description. v5.4.0 rewrote the tool description around manifests and digests and
**did not update the Projects core system prompt**, which still tells the model to
read attached files in full.

**Fix: make them agree.** The Projects core prompt gains the same guidance — check
the manifest first, digest a long file after reading it, do not re-read what you
have digested. And a rule for the future, going into CONTRACTS: *when a tool's
description changes how a model should work, every system prompt that also
describes that work changes in the same build.* This is the §0 lifecycle rule
applied to prose instead of code.

**D.7 — Account widget boards *(item 7)***
Three faults, one of them mine:
- **A duplicate API Console on GPT.** v5.4.0 added one to a page that already had
  one. Remove mine.
- **The GPT page bundles the key, ledger, tokenizer and console into a single
  widget id.** They should be four, each independently movable and resizable.
- **xAI's board does not use the full width.** GPT's does. Whatever GPT's board
  sets, apply to all five — this is a shared component with per-page config, so
  the fix is to make the config the same, not to fork the component.

**D.8 — Compare lands on Text → Image *(item 8)***
`App.tsx:594`: `useState('t2i')`. The nav lists Chat first and Chat is what the
space is for. Change the default to `'chat'` and check nothing else assumes the
initial mode is a generative one.

---

## E. ORDER OF WORK

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A** — the publish loop, all three layers | The app is unusable in Projects. Everything else is measured on a page that is currently thrashing. |
| **2** | **B** — the memory command enum + the guard message | Tiered memory has never actually run. |
| **3** | **C.1 · C.2** — clear entries, per-session sticky note | Small, and they finish the memory story. |
| **4** | **D.6** — reconcile the three instruction texts | Cheap, and it changes what every project turn does. |
| **5** | **D.2 · D.3 · D.5** — the Projects layout trio | One surface, one pass, then check the other three. |
| **6** | **D.1** — the floating approval card | Every surface. |
| **7** | **D.7 · D.8 · D.4** — accounts, Compare default, custom stances | |
| **8** | Docs, walk the grid, package | |

---

## F. SMOKE TESTS, REWRITTEN

The v5.4.0 set could not have caught B. These can.

1. **Projects, idle.** Open a project and do nothing for two minutes. No stutter,
   no crash. Type — no lag.
2. **Manifest.** Any project: *"list what you have in memory."* The model calls
   `manifest` and reports entries, without reading any bodies.
3. **Digest.** Attach a large file, ask it to read and digest it. New chat, same
   project: ask about the file — answered from the digest. Change the file, ask
   again — the manifest says stale and it re-reads that one.
4. **Promote.** Ask a project seat to promote a note to Core. It succeeds, and the
   Memory pane shows it in Core with "promoted from" in its history.
5. **Cross-seat memory, properly.** Roundtable: seat A writes a finding. Start a
   **new session** with only seat B and ask what it knows about the project — it
   should read A's note from the scope and name A as the writer.
6. **Sticky note.** Write a note in one roundtable session, open another — the
   note is not there.
7. **Clear entries.** Clear a memory file: the body empties, the header says
   cleared by you, and the history keeps the earlier writes.
8. **Approval card.** Trigger a long-argument tool in a project — the card is
   capped, scrolls, and does not follow you to another page.
9. **Scroll.** Scroll up mid-conversation and send — you land at the bottom. Scroll
   up while a reply streams — it does not drag you down.
10. **Compare** opens on Chat.
11. **Accounts.** All five boards use the full width; GPT has four separate
    widgets and one console.
