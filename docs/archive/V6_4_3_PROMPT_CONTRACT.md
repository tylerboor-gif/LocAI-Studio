# v6.4.3 — Runtime Prompt Contract

What actually reaches a model, per surface, in what order, as of v6.4.3 (after
the Phase-4 Hub/tool work). Written from the code paths, not from intent.

**Why this exists.** Instruction text is assembled from several places on every
surface, and until v6.4.3 one of those places was chosen by *URL matching* — so
DeepSeek, Z.ai and Alibaba silently received xAI's identity, tips and
disclaimer. A contract nobody had written down is a contract nobody could check.

**Scope.** §23 permits correcting four things only: wrong recipient/provider,
stale tool or memory behaviour, contradictory precedence, and duplicate
instructions that materially change behaviour. Prompt prose was **not** rewritten
for style.

---

## 1. Direct Chat and Code

**Composition** — `utils/systemPrompts.ts` → `chatSystemFor(speaker, config.systemPrompt)`:

| Order | Source | Behaviour |
|---|---|---|
| 1 | User system prompt (`config.systemPrompt`) | **Replaces** everything below when non-empty |
| 2 | `systemPromptFor('chat:<speaker>')` | A saved per-provider override, if the user made one |
| 3 | `CHAT_DEFAULT` | Generic fallback |

**Precedence is replacement, not composition.** A user prompt does not append to
the provider default — it supersedes it. That is existing behaviour and is
correct; it is recorded here because "system prompt" reads like something that
layers, and it does not.

**Recipient — the v6.4.3 fix.** `speaker` was
`SPEAKER_BY_BASE[apiBase] ?? 'xai'`, a four-entry URL table. Any provider not in
it fell through to xAI, which took identity, tips, footer disclaimer, tool
registry, capability lookup, Work Log attribution, memory writer, slash identity
and cost estimate with it. Alibaba made it structural: its base is
`/alibaba-api/{region}/{workspace}`, so no table of strings could ever match it.

Every mount now **declares** `provider`, and `speaker` is
`provider ?? SPEAKER_BY_BASE[apiBase] ?? 'xai'`. Because `chatSystemFor` keys on
the speaker with a *generic* fallback rather than xAI's, a new provider receives
the generic default — never Grok's. Pinned by fixture: every `<ChatPage` mount
carries `provider=`.

**Provider overlay.** None beyond identity. Tips and the footer disclaimer are UI,
not prompt text, and are not sent.

**Tools.** From `TOOL_CAPABILITIES[providerKey]` plus app function tools. DeepSeek
accepts only `function` and hosted `web_search`; every other built-in type is
*silently ignored by the provider*, so the serializer drops them rather than
sending something that vanishes.

**Transport note.** DeepSeek is one-shot in this release. The UI says so
(`streams={false}` plus a composer note) rather than showing streaming language
over a non-streaming call.

---

## 2. Projects

**Composition** — `buildProjectSystemPrompt` in `utils/projectModel.ts`:

| Order | Source |
|---|---|
| 1 | Provider identity line (`identityLine`) |
| 2 | Projects core prompt |
| 3 | The Project's own instruction (`project.systemPrompt`) |
| 4 | **Pinned** source bodies, budget-capped, truncation stated |
| 5 | On-demand source manifest (names, sizes, hashes — no bodies) |
| 6 | Cross-chat conversation index, when enabled |

Here the layers **compose**; they do not replace. A Project instruction adds to
the identity and core prompt rather than superseding them.

**Unchanged in v6.4.3.** Recorded because the Context inspector reads the same
function, so what the inspector shows is what is sent.

**Memory overlay.** Project scope first, Core readable, `coreWrites: 'user-only'`.
Models may write observations, proposals and contested claims; decisions,
accepted facts and Core promotion are the user's.

---

## 3. Roundtable

Seat stance presets **replace** the editable base
(`cfg.systemPrompt.trim() || systemPromptFor('roundtable', …)`), and a stance is
selected by default — so the text shown in the editable card is, in normal use,
never sent. That is a pre-existing precedence trap documented in
`systemPrompts.ts` itself; it is restated here because it is exactly the kind of
contradiction §23 asks to surface. **Not changed in v6.4.3:** altering it would
change Roundtable behaviour, which is outside this release.

File tools are gated by **role**, not by prompt: only the builder seat writes.

---

## 4. Hub — Lead

`planJob` composes: role identity and brief · crew roster · project file index ·
Project instruction · output target (repository vs project files) · the plan JSON
shape and its rules.

**New in v6.4.3 (§28).** The plan shape now permits an optional `verify` array:
`[{"script":"typecheck"}]` or `[{"artifact":"path"}]`. The prompt states that
scripts must be on LocAI's named non-daemon allowlist **and present in the target
workspace's package.json**, and that *saying the work is done is not
verification*. Only the two executable shapes survive `parsePlanChecks`; anything
else is dropped rather than approximated. v6.4.3.1 applies the declared check at
ordinary worker completion as well as Lead completion.

**New in v6.4.3 (§27).** If the returned plan contains a dependency cycle, LocAI
removes one edge to make it runnable and **persists that repair on the job**,
rendering it on the board above the approval control. The user's ordinary consent
gate therefore applies to the corrected graph, not to a plan they never saw.

---

## 5. Hub — Implementer / Engineer / UI / QA / Reviewer / Scribe

`runRoleTurn` composes: role identity and brief · job goal · project file index ·
Project instruction · a closing instruction to report what was done.

**Authority overlay (v6.4.2, unchanged).** Run memory, run notes and ordinary
Project observations need no approval. Three acts queue for the user instead:
Core promotion, deletion outside the run's own tier, and any claim to Accepted
Fact or Decision. This is a *consent* layer above `resolveScope`; the memory
hierarchy itself (own run tier + parent Project + Core) is untouched.

**Workspace overlay (v6.4.3, §24–§26).** A job writes inside its own workspace,
whose **realpath** is the authority root. Canonical project and repository bytes
are not written by workers. Scripts run by allowlisted name — never shell text —
with a timeout and process-tree termination.

---

## 6. Precedence summary

| Surface | User prompt | Provider default | Composition |
|---|---|---|---|
| Direct Chat / Code | **Replaces** | Fallback only | Replacement |
| Projects | Adds (Project instruction) | Identity + core always present | Compositional |
| Roundtable | **Stance preset replaces** the editable base | — | Replacement (documented trap) |
| Hub Lead / roles | Job goal + Project instruction add | Role brief always present | Compositional |

---

## 7. Verified in this release

- No Grok/xAI instruction, identity, tip or disclaimer can reach DeepSeek, Z.ai
  or Alibaba: identity is declared per mount, and `chatSystemFor` falls back to
  the *generic* default rather than xAI's.
- Tool instructions match what each provider accepts; unsupported types are
  dropped before sending rather than silently ignored on arrival.
- Memory instruction reflects the v6.4.2 authority model, including that models
  propose and the user decides.
- The Hub plan prompt states the verification contract, and the runner honours
  exactly the checks it describes.

## 8. Known contradictions left in place

- **Roundtable stance replacement** (§3). Real, documented, out of scope.
- **Direct Chat replacement semantics** (§1). Correct, but easy to misread as
  layering; stated rather than changed.
