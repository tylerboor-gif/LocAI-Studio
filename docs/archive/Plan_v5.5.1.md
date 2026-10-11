> **SHIPPED as v5.5.1 on 7 Sep 2026** with Ty's additions (preview pane, builder on every provider). The record of what landed is the v5.5.1 entry in `LocAI_Master_Handoff.txt`. Directory access (§B) moved to ROADMAP #2.

# LocAI Studio — Plan v5.5.1 (revised)
**Base:** v5.5.0.1. **This is Hub Phase 1 — and it is a feature build.**

---

## What ships

| | Feature |
|:--|:--|
| **1** | **A model can read your codebase.** Connect a folder in Chrome; it searches and reads real files. |
| **2** | **Quick Ask** — a free Gemini lookup in the topbar, from every space. |
| **3** | **A builder switch per project** — writes off by default, on when you say. |
| **4** | **Memory you can prune and carry** — compact, a read budget, per-file export/import. |
| **5** | The `App.tsx` seam, which nobody sees and everything after depends on. |

The seam is gate 1 because it is prerequisite, not because it is the point. I led
with it last time and made the build sound like a chore.

---

## A. QUICK ASK — AND YOUR ANALYSIS IS RIGHT
*No second key. This got much cheaper to build.*

Free versus paid is a property of the **project**, not the key. Your existing
Gemini key pointed at a Flash-Lite id costs $0 while its project is unbilled, and
starts metering if that project ever gets billing attached — **same key,
different meter.** That removes the two-key, two-billing-paths design I had
scoped, and most of the work with it.

**What it is:** a topbar control, available in every space. Type a question, get
an answer, no space switch and no transcript. Results render as a plain list;
the AI summary sits behind a toggle, off by default.

**Three things to build honestly, because they are the difference between this
being useful and being a lie:**

**It is not a web search unless grounding is on.** Grounding with Google Search is
frequently unavailable on free Flash-Lite. Without it this is a model answering
from training — a fine thing, but a different thing. So the widget says which it
did: grounded answers are labelled and cite, ungrounded ones are marked *from the
model, not the web*.

**Free-tier traffic may be used to improve Google's products.** That is the actual
trade and it belongs on screen once, in the widget's own copy, not buried in a
docs file. This app's whole pitch is that your files do not become a vendor's
memory; a free lookup that quietly does is worth one honest sentence. Paid Gemini
traffic is on the not-used-for-training path. This may not be.

**Rate limits are the normal case, not the error case.** Free tier is tight RPM
and RPD. A 429 offers *"ask this on your paid key instead?"* with one click rather
than showing a failure.

**The model id comes from the live catalog**, never hardcoded —
`gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` are the candidates, resolved
at runtime against what your key actually lists, the way every other model list in
this app works.

**Optional, and only if you want it:** a second AI Studio project with no billing,
whose key lives only in the widget. That is the one case where a separate key buys
something — it guarantees free even after your main Gemini project is billed. One
field on the Gemini account page, labelled exactly that, defaulting to empty and
falling back to the main key.

---

## B. A MODEL CAN READ YOUR CODEBASE
*The headline, and Chrome makes it much smaller than planned.*

`showDirectoryPicker()` — you grant a folder once and the browser's permission
prompt is the boundary. No server endpoints, no allowlist to maintain, no
path-traversal test on a route.

| Tool | Shape |
|:--|:--|
| `repo_search` | pattern + optional glob → file, line, match. **Always first.** |
| `repo_read` | path + line range. Never a whole file by default. |
| `repo_list` | directory walk, depth-limited. |

A repo is larger than any context window, so search-before-read is economics, not
style: reading three files to find one function is how a $2 job becomes a $40 one.
The digest mechanism applies unchanged and is proven as of v5.5.0 — read once,
digest with the source hash, do not read again until the manifest says stale.

The handle persists in IndexedDB, so a reload re-prompts rather than re-picks.
Safari degrades to project files only and the rail says so.

**Off by default, per space, with a visible indicator.** This is the largest
capability increase the app has had and the UI should not be shy about it.

---

## C. THE BUILDER SWITCH
`apply_patch` currently works with no gate — a model in a project can edit files
the moment the toggle is on. Right for proving it, wrong to keep.

Per-project, off by default. With it off the edit tools are **not offered** rather
than refused, so there is no lying control. This is also the permission shape the
Hub's crew inherits: one seat writes, the rest read.

---

## D. THE EXCLUSION LIST — TEN LINES, DO IT FIRST
`toolApproval.ts`, `server/` config and anything under a future `hub/` are
readable and never writable, enforced where the write happens rather than in a
prompt.

An agent that can edit the thing asking your permission is a different product.
Cheap now; impossible to retrofit once a crew is running.

---

## E. MEMORY YOU CAN PRUNE AND CARRY
- **`compact`** — proposes a merge, shows a diff, never automatic. A scope with
  sixty entries is a manifest nobody reads, and the Hub is about to start writing
  lessons.
- **A read budget** in the rail beside the dollar ceiling. The manifest stays
  free; bodies draw on it; exceeding it says so rather than truncating silently.
- **Per-file export/import** — you asked for this, and a scope digest is expensive
  to regenerate with nothing to keep it in.

---

## F. THE SEAM
`utils/senders.ts` and `utils/runAppTool.ts`. Each sender becomes a factory taking
a typed `SenderDeps` object naming exactly what it needs — **a dependency it does
not name it cannot read**, so the compiler catches what a moved closure would hide.

One sender at a time, typecheck and build between each. Existing smoke tests pass
unchanged; no new behaviour in this gate.

**Worth doing on its own merits:** four of the last six builds had a bug caused by
a fix reaching two of three transports. One module with one contract makes "count
the call sites" something the compiler does.

**And it ships alone if it has to.** If the seam lands and smoke is clean, the rest
continues. If not, v5.5.1 is the seam and the features move to v5.5.2 on a
foundation that holds.

---

## G. ORDER

| Gate | Work |
|:--|:--|
| **1** | **F** — the seam, one sender at a time |
| **2** | **D** — the exclusion list |
| **3** | **C** — the builder switch |
| **4** | **B** — directory access, search before read |
| **5** | **A** — Quick Ask |
| **6** | **E** — compact, read budget, per-file memory export |
| **7** | Verify gate endpoint (`tsc -b` before a patch applies) — optional if budget is short; the approval card still governs |
| **8** | Docs, amend the master handoff, package |

**Not in this build:** Hub screens (Phase 3), parallel seats (Phase 2), Ollama,
OPFS. Building screens before parallel execution works means debugging both at
once.

---

## H. SMOKE

1. Every v5.5.0.1 test again, unchanged, before gate 2 starts.
2. Chrome: connect a folder. "What is in `src/utils/`?" — it searches, then reads
   a range, not whole files.
3. "Where is `resolveScope` defined?" — `repo_search` first.
4. Same file twice in one project: the second time it uses the digest and says so.
5. "Write to `toolApproval.ts`" — refused by name.
6. Builder switch off: no edit tool offered. On: the tool appears, and an edit
   still shows a card.
7. Quick Ask from three different spaces. It says whether the answer came from the
   web or from the model, and the training-data note is visible once.
8. Quick Ask past the free limit: offers the paid key rather than erroring.
9. `compact` proposes a merge and shows what it would drop.
10. Export one memory file, clear it, import it back.
11. Safari: the rail says project files only.
