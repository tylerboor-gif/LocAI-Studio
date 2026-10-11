# LocAI Studio — Plan v5.5.0.1
**Base:** v5.5.0. **Verdict: fixes first, not Hub Phase 1.**

Two things force that. The marquee `apply_patch` test cannot run at all — its
toggle is unclickable — so the headline feature of v5.5.0 is unverified rather
than working. And Chrome crashes at boot, which is the browser the whole Chrome
path of Phase 1 depends on. Building Phase 2 on top of either would be building
on something we have not seen work once.

Everything here is small. The two model analyses you attached are correct and
saved me the diagnosis on three of them.

---

## A. ASTRA'S FOUR TOOLS CANNOT BE SWITCHED ON
*Smoke 1, 2, 3 — one hand-maintained list.*

**And yes: "Edit files" IS the patch tool.** `applyPatch` renders under that
label. It is fully wired as of v5.5.0 — parser, executor, approval card — and
this is the only thing standing between you and the marquee test.

**Root cause.** `ChatConfigPanel.tsx:931`:

```tsx
enabled={{
  webSearch: config.webSearch, xSearch: config.xSearch,
  codeInterpreter: config.codeInterpreter, imageGeneration: config.imageGeneration,
  fileSearch: config.fileSearch, urlContext: config.urlContext,
  computerUse: config.computerUse, browserUse: config.browserUse,
}}
```

Eight flags, typed out by hand. **Astra's four are not among them.** So
`enabled[t.id]` is `undefined`, the switch draws as off, and `onToggle` writes
`config.applyPatch = true` into a field this object never reads back. The value
changes; the switch never moves. Dead by appearance, not by gating —
`toolAllowedOnModel` was right all along.

**Fix.** Pass the config itself and let `ToolsSection` read `enabled[t.id]`
directly. A hand-enumerated subset of a registry is the same failure as every
whitelist this month: **the registry decides which tools exist, so the registry
decides which flags are read.**

Then grep for the sibling: the Gemini panel, the Compare rail and the Projects
rail each build their own version of this object.

---

## B. A MODEL CANNOT APPEND TO ITS OWN CORE FILE FROM A PROJECT
*Smoke 4. Grok diagnosed this precisely and he is right.*

His words: *"every write to that path is rewritten under the project scope and
then fails."*

**Root cause.** `memoryTool.ts:1012` — v5.4.1.2's redirect:

```ts
const WRITES = new Set(['create', 'str_replace', 'insert', 'digest']);
if (rawPath === root || rawPath.startsWith(`${root}/`)) return rawPath;
redirected = `${root}/${leaf}`;
```

It rewrites **any** write outside the scope root. That was meant to stop models
scattering new files across the root — and it also catches `insert` into
`/memories/Core_Memories_Grok.md`, rewriting it to
`…/scope/proj:0d50daee-…/Core_Memories_Grok.md`, which does not exist. So the
append fails, and the model's only remaining route is `promote`.

**Fix — redirect only when the target does not already exist.** An existing file
is a deliberate destination; a novel root path is the sprawl we were preventing.
Two lines, and it restores exactly the behaviour v5.5.0's promote change assumed
was available.

**Grok's fallback also revealed a second thing worth keeping:** he named the
promoted file from the `summary` string, producing
`/memories/LocAI Research.md digest (v5.4.1, 6 Sep 2026)…md`. `summary` is meant
to be a description, and v5.5.0 overloaded it as an optional filename. Separate
them — `as_name` for a filename, `summary` stays prose — and sanitise whatever
lands in a path.

---

## C. THE PROJECTS RAIL LOST ITS CEILING AND ITS ROUNDS
*Smoke 4, and you are right that I removed them.*

Taking out the max-tokens slider in v5.4.1.1 took the **spend ceiling** and
**tool rounds** controls with it. So Grok hit a limit you had no way to see or
change, and the message named a "file read budget" that has no control anywhere.

**Fix:** restore both to the Projects rail on all five providers, and make the
limit message name the control that governs it. A limit the user cannot see is
indistinguishable from a bug — that is the whole reason it got reported as one.

---

## D. GPT SAYS IT HAS NO MEMORY TOOL IN PROJECTS
*Smoke 4.*

Claude had exactly this symptom in v5.4.1.2 and it was a provider-specific
exclusion. This needs the same check on the OpenAI path before I change anything:
does `toolsForRequest` return `memory` for `/openai`, and does
`makeOpenAiCompatSender` forward `fileTools` intact? One look, then the fix — I
am not guessing at a third instance of a pattern I have now been wrong about
twice.

---

## E. PROJECTS DOES NOT LOOK LIKE ROUNDTABLE
*Smoke 6 — and the analysis you attached is exact.*

Not a component problem; a **page-scoped CSS** one. The Roundtable page has three
rules that no `*-projects` page has:

```css
.app-shell[data-page="compare-projects"] .main-content { overflow: hidden; padding-bottom: 12px; }
.app-shell[data-page="compare-projects"] .main-content > .studio-pagehead { flex: none; }
```

Meanwhile every Projects page still inherits the studio rule:

```css
.app-shell[data-ui="studio"] .main-content { padding-bottom: 168px; }
```

That 168px reserved room for a **fixed** composer floating over the canvas.
Projects' composer moved into the column in v5.5.0, so you now pay for the bar
twice — once in layout, once as empty padding beneath it. Roundtable cancelled
that rule; Projects never did.

**Fix:** give all five `*-projects` pages the same three rules, and stop centring
the empty-state hint (`margin: 0 auto` with top padding, not `margin: auto`) so a
new project reads from the top like the Roundtable does. **Do not touch the
archive** — as the analysis says, this is CSS.

---

## F. CHROME CRASHES AT BOOT
*Bug 1 — and the attached diagnosis is right.*

`App` returns `<LoginPage>` early when there is no key. The hooks **below** that
return — `migrateLegacyCore`, `attention`, `tabPrompts`, `setInputFor` and the
rest — run only once a key exists. Safari has your key, so first paint takes the
studio path and every hook runs. **A fresh Chrome profile has no key**, so the
first render is short and the render after login is longer. React counts hooks,
sees more, and throws.

There is a comment in `App.tsx` around line 2832 saying this exact thing was
known and the return was moved down. Later work put more hooks under it again.

**Fix:** move every hook above the `if (!apiKey) return <LoginPage … />` guard.
No behaviour change, and it is the same rule the old comment already states.

**Worth adding while there:** a lint rule for hooks after a conditional return.
This is the second time.

---

## G. EXPORT COMPLETENESS
*Bug 2, and it matters more than usual because it is the bridge to Chrome.*

The export was written before collections, favourites, built references and
tiered memory existed. **Audit before you trust it**, and the audit is cheap:
export, unzip, and check the manifest against what the app actually stores.

Known to be captured: archive entries, `chatproj:*` (projects **and** roundtables
— confirmed in v5.3.2), prompts, system prompts.
**Suspect and to verify:** collections, favourites, reference builds, tiered
memory (`mem-prov:*` per-file provenance is new as of v5.3.2.2), saved stances,
account board layouts, tab notes.

**Fix:** whatever is missing goes in, and the export gains a manifest listing
what it contains and the app version that wrote it — so the next time this
question comes up it is answerable by opening the zip.

**Do this before you migrate to Chrome.** It is the only thing standing between
your Safari archive and the new profile.

---

## H. PROJECTS NEED SAVE, RENAME AND DELETE
*Bug 3.*

Today: one Save at chat level that saves every chat. Wanted: **save an individual
chat**, and **save / rename / delete a whole project**.

**And your Smoke 5 point deserves the same treatment.** Scope memories are
expensive to regenerate and there is no way to keep one — so **export and import
per memory file** goes in with this. Leaving the `scope/proj:*` entries in place
is fine and is not interfering with anything; they are addressed by path and the
manifest only shows the current project's.

---

## I. THE FREE GOOGLE SEARCH
*Bug 4 — real, and worth doing properly rather than quickly.*

You are right that **free is not cheap**, and I collapsed the two last time. What
you described is a lookup that replaces a web search: no key logging, no cookies,
answers from Gemini's free tier.

**Scope for a later build, in one paragraph so it is not lost:** a topbar quick-ask
that holds its own free-tier key separate from your paid one, renders results as a
plain list with the AI summary behind a toggle, and fails into "ask a paid model"
rather than erroring when the free tier rate-limits. The account page needs to
show both keys without confusing which one bills. **Not this build** — this build
is about making v5.5.0's features reachable.

---

## J. ORDER

| Gate | Work | Why |
|:--|:--|:--|
| **1** | **A** — the rail reads the config, not a hand-typed subset | Unblocks the entire apply_patch test. |
| **2** | **F** — hooks above the login gate | Unblocks Chrome. |
| **3** | **B** — redirect only when the target is new; split `as_name` from `summary` | Restores core appends. |
| **4** | **C** — ceiling and rounds back in the Projects rail | A limit you cannot see reads as a bug. |
| **5** | **D** — check GPT's memory path, then fix | |
| **6** | **G** — export audit and manifest | Do before migrating to Chrome. |
| **7** | **E** — the three page-scoped CSS rules | |
| **8** | **H** — project save/rename/delete, per-chat save, memory export | |
| **9** | Docs, package | |

**Then Hub Phase 1 resumes** at the `App.tsx` seam, with `apply_patch` finally
proven and Chrome working — which is the state Phase 1 assumed it was starting
from.

---

## K. SMOKE — SHORT

1. GPT-6 Astra, any surface: the four Astra toggles switch on and stay on.
2. Astra in a project: "fix the typo on line 3." Card, diff, Run, file changes.
3. Grok in a project: "add this finding to your core memory." It appends to
   `Core_Memories_Grok.md`. No new root file, no scope rewrite.
4. Projects rail shows a spend ceiling and tool rounds, and hitting one names it.
5. Chrome, fresh profile: boots to Login, accepts a key, and enters the studio
   without a hook error.
6. Export from Safari, import into Chrome: collections, favourites, references,
   memory and stances all arrive.
7. Projects: save one chat, rename a project, delete a project.
8. A new project reads from the top and the composer sits under the transcript
   with no dead band.
