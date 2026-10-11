# LocAI v6.2 — Contract Amendments

These amendments exist because several old absolutes were useful when LocAI was smaller but became incorrect or actively harmful as the project grew. They are not permission to ignore contracts casually. A future build that relies on an amendment should name it.

## A1 — Runtime truth outranks stale prose

**Old practical assumption:** the handoff/contracts could be treated as authoritative if source was ambiguous.

**Replacement rule:**

1. observed final wire/runtime behavior;
2. current official provider API contract;
3. current source code;
4. current project docs/handoffs;
5. recollection.

If these disagree, record the conflict and amend the lower layer. This prevents a stale sentence from forcing the code to recreate an old bug.

## A2 — Centralization is permitted when it enforces a cross-surface invariant

**Old pressure:** avoid extraction/refactoring and prefer highly local edits.

That remains good guidance against speculative abstraction. It is no longer an absolute. v6.2 proved that duplicated spend/usage/budget logic produced cross-surface failures: correct provider usage was dropped by callers, ceilings stopped at UI components, and identical concepts used different accounting rules.

**Replacement rule:** request identity, budget enforcement, usage normalization, cost-confidence semantics, and request tracing are intentionally centralized. Provider-specific schemas stay in provider adapters.

## A3 — “Local operation” is not synonymous with “free inference”

**Old wording:** memory/manifest reads “cost nothing” or are “always free.”

**Replacement rule:** IndexedDB/filesystem/tool execution performed locally has no direct provider API fee. Tool definitions, tool calls, memory/file results, and follow-up model continuations can still consume billable context. UI/docs must distinguish **local operation cost** from **model-context cost**.

## A4 — Unknown is not zero

A model/tool/operation with unknown or account-dependent pricing is never stored or displayed as confirmed `$0`. Use `unknown`, `estimated`, or a separately labelled possible fee.

A guaranteed hard ceiling may refuse an unpriceable request because LocAI cannot mathematically guarantee the ceiling. Normal no-ceiling usage should not be interrupted merely because exact pricing is unavailable.

## A5 — Cost-conscious, not confirmation-driven

Routine inference does **not** require “are you sure?” confirmation. The normal path is estimate → reserve internally if a hard ceiling exists → run → reconcile → trace.

Interruption is reserved for an explicit hard ceiling, consequential approval contract, or an operation whose requested guarantee cannot be honored.

## A6 — Read-only context discovery may run without approval

The old tool wording “nothing the model requests executes without user approval” is too broad for LocAI's current read-only file/memory model.

**Replacement:** consequential writes/actions continue through the approval broker. Read-only access to context the user already attached or placed inside the active project may execute autonomously when the surface visibly grants that scope. The request trace records that it happened.

## A7 — Final request, not upstream intent, determines context truth

A UI control may request “Full,” “Recent,” a tool allowance, or a ceiling. That claim is only true if the final provider adapter honors it. Provider-specific transformations must be traceable and may not silently override user-visible policy.

## A8 — Environment-specific agent instructions are not product law

`AGENTS.project.md` contains historical Grok/App-Builder/workspace instructions. They are useful provenance, not universal constraints. A capable agent working from another environment should use the files/tools actually available in that environment and preserve the product contracts rather than simulating Grok-specific paths.

## A9 — Hobby context

LocAI is Ty's personal hobby project. Product-management vocabulary can be useful when it clarifies scope, but builds should not be written or presented as workplace ceremony merely because Ty is a PM professionally.

## A10 — Parity is audited, not homogenized

**Old absolute:** every model-behavior change lands identically on every surface where that model appears, in the same build.

That rule correctly fought partial fixes, but LocAI now spans provider-native chats, model-specific tools/modalities, Projects, Roundtable collaboration, Hub orchestration and unique generative APIs. Literal sameness can itself create bugs or fake capability.

**Replacement:** walk every **relevant** surface/provider/model cell in the same build. Shared invariants (spend accounting, request tracing, approval rules, capability truth) must be consistent wherever they apply. A legitimate provider/model/surface difference is recorded as **not applicable** or **intentionally different (reason)** rather than erased for visual parity. Unsupported controls must not be added just to satisfy the matrix.
