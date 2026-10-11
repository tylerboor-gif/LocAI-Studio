# LocAI v6.7.2 — EXECUTION ENVIRONMENTS / COST GOVERNOR / TOOL TRUTH / 6.7 FINAL CLOSURE BUILD PLAN
## “Anything you can do, the Hub can do better.”

**Date frozen:** 2026-10-01  
**Target release:** `6.7.2`  
**Implementation mode:** isolated cloud engineering against the supplied v6.7.1 archive  
**Starting archive:** `LocAI-studio_v6_7_1.zip`  
**Starting archive SHA-256:** `d6c59131180f9e556cd4b1ed55c4925b1cdae4883728d5c0d835c0aec7d7eda0`  
**Starting package version:** `6.7.1`  
**Starting archive files:** `1,279`  
**Starting built `dist/`:** `96` files  
**Starting inner folder:** `LocAI-studio_v6.7.1/`  
**Required delivery:** clean `LocAI-studio_v6_7_2.zip`, inner folder `LocAI-studio_v6.7.2/`

**Primary predecessor plans:**
- `LocAI_v6_7_1_COST_RUNTIME_INTERACT_HARDENING_BUILD_PLAN_2026-10-01.md`
- `LocAI_v6_7_0_FINALIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-09-30.md`
- `LocAI_v6_7_GEMINI_FRONTIER_DISCOVERY_SELF_BUILD_RELIABILITY_CLOSURE_PLAN_2026-09-29.md`

**UI guidance to consult only where this plan changes UI:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These are living design authorities, not immutable contracts. Current implementation reality and this plan outrank stale examples. Reuse existing LocAI primitives before inventing new UI.

---

# 0. RELEASE INTENT

v6.7.1 landed substantial backend hardening successfully: GPT-6.1 Sol integration, improved frontier pricing/settlement, conservative Hub ceiling reservation, Runtime-II verifier/repair provenance work, artifact package export, rejected-job bookkeeping, cross-surface capability cleanup, and cache-support machinery.

Owner smoke and source audit then showed two things:

1. several corrective items were only partially implemented, especially Interact UI/count semantics and cross-surface cache identity;
2. LocAI still lacks a first-class **Execution Environment authority** that can expose the substantial hosted sandbox/runtime capabilities already supplied by frontier providers.

v6.7.2 is the **final 6.7 closure release**. It must put the remaining Artifact Runtime II / execution / cost-governance foundations behind us.

The product doctrine for this release is:

> **Anything a frontier model can do in its first-party product/API environment, Hub should be able to expose under LocAI governance where the provider API permits it. LocAI then improves the experience through model choice, shared context, collaboration, caching, budgets, verification, resilience, artifact lineage and local ownership.**

This does **not** mean unrestricted access to the user’s computer or external systems.

The governing permission rule is:

> **Inside an explicitly authorized LocAI job/project/table sandbox: let the model work.  
> Crossing a consequential boundary: ask the owner.**

Examples that should **not** repeatedly bother the owner once the workspace is authorized:

- read/write files deliberately placed in the Hub job or Project scope;
- run Python/Node/shell inside an isolated provider-hosted sandbox;
- install ordinary packages inside that isolated sandbox when the provider permits it;
- transform/render/convert/package files;
- run tests and deterministic verification;
- use already-enabled hosted tools inside the configured execution allowance;
- create output artifacts inside the contained workspace.

Examples that **must still require explicit authority**:

- access files outside the authorized LocAI scope;
- touch the owner’s local computer/desktop;
- enable or broaden outbound network access beyond the configured policy;
- browser/computer actions against real external services/accounts;
- send messages, purchases, deletes or other external side effects;
- inject credentials/secrets into an execution environment;
- materially expand spend beyond the existing job/role ceiling;
- downgrade a hard-ceiling guarantee to “unbounded/unknown” pricing without owner consent.

The release is complete only when:

- LocAI has one shared execution-environment authority used by Hub, Projects and Roundtable;
- OpenAI Hosted Shell, Anthropic execution, Google Antigravity and existing xAI Code Execution are represented honestly through that authority;
- Antigravity is implemented as an execution environment/agent harness, **not** as a normal model in New Models;
- execution/runtime/tool prices feed every monetary authority globally;
- Hub can reserve bounded execution/tool envelopes without turning “hard ceiling” into a lie;
- Resilience Crew can optionally use cost-aware failover without resetting the job wallet;
- provider tools/capabilities shown by LocAI are exact-model/provider truthful;
- Artifact Runtime II can ingest outputs from provider execution environments and return coherent owner artifacts;
- remaining v6.7.1 Interact/caching/UI defects are closed;
- targeted deterministic tests pass, then one typecheck, one complete deterministic suite and one production build pass;
- no paid provider/browser smoke is run by the builder;
- docs/release notes/version/package are updated from the exact final tree.

---

# 1. EXECUTION DISCIPLINE — CLOUD-SOL READ BEFORE TOUCHING CODE

## 1.1 Stable rooted cloud tree first

Unpack `LocAI-studio_v6_7_1.zip` into a **stable rooted cloud workspace**.

Do not work from:

- `/tmp`;
- transient overlays;
- disposable extraction folders;
- ephemeral browser/local-machine state.

Before edits:

- verify the SHA above;
- verify `package.json` is `6.7.1`;
- verify the archive contains no `.git`, `node_modules` or `.locai`;
- initialize/restore local git history inside the stable cloud tree;
- commit an untouched baseline checkpoint;
- maintain a short stable `RESUME.md`/checkpoint note so `resume` returns directly to the last finished phase.

Commit after every major phase in §15.

## 1.2 No broad repo archaeology

Do not re-audit all of LocAI.

Inspect:

- files named in this plan;
- direct callers/consumers necessary to make the named fix correct;
- current exact-model/provider registries required for Tool Authority Modernization;
- tests necessary to prove the named acceptance criteria.

The only intentionally broader audit in this release is the **bounded tool-authority audit** in §8. It is limited to the curated provider/model roster already present in LocAI. Do not expand into unrelated product research.

## 1.3 No paid/provider calls

Make **zero paid inference/tool calls**.

Do not call OpenAI, Anthropic, Google, xAI, Kimi, DeepSeek, Z.ai or Alibaba to prove the build.

Use:

- mocked/fake fetch;
- deterministic provider-wire fixtures;
- request/response parsers;
- mounted component tests;
- binary fixture round trips;
- typecheck;
- production build;
- existing deterministic Bench claims only where genuinely needed.

Owner live smokes remain owner work.

## 1.4 No browser/computer-use smoke

Do not run cloud browser, local browser or computer-use visual smokes.

For UI changes:

- use current source;
- use the two UI guidance documents;
- reuse existing navigation/settings primitives;
- do not request additional screenshots.

## 1.5 Provider facts frozen here

The pricing/tool/runtime facts in §§4–7 were revalidated against first-party provider documentation on 2026-10-01.

Do not repeat that research during the build unless:

- current code directly contradicts a frozen fact;
- an implementation-required schema detail is genuinely absent from this plan;
- an official first-party response already available in the repo proves the frozen fact obsolete.

If blocked, research **only the exact missing first-party detail**, record the source/effective date, then continue. Do not wander into provider marketing/review pages.

## 1.6 No scope deferral

Do not weaken a required acceptance criterion to obtain a green suite.

If a required integration cannot be safely completed against the provider API available in the current architecture, stop and identify the exact blocker. Do not silently convert the requirement into a follow-up item.

The explicit research follow-ups in §14 are the only intentional deferrals.

## 1.7 Preserve already-good v6.7/v6.7.1 systems

Do not rewrite without necessity:

- Gemini Interactions transport generally;
- GPT-6.1 Sol exact model contract/default integration;
- New Models lifecycle/qualification architecture;
- existing Runtime-II sandbox/bridge generally;
- Hub contained workspace architecture;
- artifact immutable revision/snapshot model;
- rejection/owner-learning provenance landed in v6.7.1;
- existing global navigation/topbar;
- Gallery/Accounts;
- existing provider tint/theme system;
- current Projects/Roundtable context semantics.

This is a focused closure release, not a framework rewrite.

---

# 2. SOURCE-GROUNDED STARTING FINDINGS FROM v6.7.1

## 2.1 Current hard-ceiling envelope rejects hosted tools wholesale

Current source:

- `src/utils/billingEnvelope.ts`
- `src/utils/inferenceBroker.ts`

`boundedTextRequestUsd(...)` returns `null` when any request tool has a `type` other than `function`.

That made v6.7.1 safe but too conservative:

> any hosted tool / sandbox request can become “unbounded,” so a strict Hub ceiling may refuse to dispatch it.

v6.7.2 must replace this binary behavior with **bounded runtime/tool envelopes** for provider capabilities whose maximum exposure can be conservatively computed.

Unknown pricing must remain unknown; do not invent a bound.

## 2.2 Expected, reserved and actual spend are different concepts

Do not collapse them.

LocAI needs three separate numbers:

- **Expected** — likely spend estimate shown to the owner;
- **Reserved** — conservative worst-case amount held against an active hard ceiling before dispatch;
- **Settled/Actual** — provider-reported cost where available, otherwise LocAI-derived cost from authoritative usage dimensions/rates.

A `$5` reservation is not evidence that a job “cost $5.”

This distinction must persist into telemetry so future Luna decisioning is not trained on reservation artifacts.

## 2.3 Stable cache identity is not propagated globally

v6.7.1 added stable OpenAI cache machinery and Interact supplies a stable conversation identity.

Current source still allows Projects/Roundtable/Hub paths to fall back to request/action IDs, which churn each turn/task.

Relevant current path:

- `src/utils/api.ts`
- `src/pages/Chat.tsx`
- project sender/context paths;
- Roundtable sender/context paths;
- Hub worker/Lead sender paths.

Cache optimization is therefore not yet global.

## 2.4 Interact nav visual redesign did not actually land

Current source still uses Interact-specific parent/child navigation architecture and renders:

- `ConversationNavSiblings.tsx`;
- `ConversationRail.tsx`;
- `.conv-active-header`;

The active chat title/actions are mounted **inside the conversation body rail**, not the true shared page/header region.

The owner-visible result is exactly the old frustration:

- wrong visual family;
- ugly full-width block title row;
- visible seam/hierarchy;
- explicit design-authority requirements not followed.

This must be structurally corrected, not recolored.

## 2.5 Interact active-chat counts remain unreliable for some providers

Current predicate:

`meaningfulActiveConversation(...)`

counts a row as active when it has messages/draft **or** `titleLocked` **or** a non-placeholder title.

That can count migrated/renamed empty rows.

Owner smoke:

- xAI/OpenAI/Gemini/Anthropic/Kimi badges appear correct;
- DeepSeek/Z.ai/Alibaba show phantom counts despite no visible active chats.

Do **not** inspect the owner’s browser/IndexedDB/cache.

Fix any source-provable predicate/migration semantics with deterministic fixtures. If the provider-specific phantom state cannot be reproduced statically, document the remaining investigation item and stop there.

Acceptance invariant:

> **No meaningful transcript/draft/work = not an active conversation. A title alone does not make a conversation active.**

## 2.6 Gemini saved-system-prompt rail is still visually off-pattern

The feature works, but Gemini’s system-prompt section still does not match the compact hierarchy used by the other provider rails.

Use the existing shared prompt primitives; do not make another Gemini-only layout.

## 2.7 Interact settings rails contain stale architecture copy and broken responsive layout

Current issues:

- stale “Repository not visible from this space / only Hub…” copy is obsolete and misleading;
- `TurnBudgetSection` uses brittle inline sizing that causes labels such as “Memory read cap” to stack character-by-character in narrow rails.

Fix the shared component once.

Replace stale repository doctrine with current, context-aware language about:

- LocAI Source / workspace scope;
- what is actually mounted;
- what requires Hub/Project authority;
- what execution environments can see.

## 2.8 Tool authority is stale

Current source includes a tool registry whose comments still identify research compiled in early September.

Known drift includes:

- current Anthropic server/client tool versions;
- Anthropic Tool Search;
- xAI attachment/Collections/MCP tool authority;
- current xAI X Search billing semantics;
- Gemini Maps/Computer Use support on exact models;
- Kimi’s current Web Search integration path;
- stale/cross-provider copy about hosted environments;
- DeepSeek docs/comments that imply hosted tools where current direct Responses compatibility ignores them.

v6.7.2 creates a current exact-model/provider authority rather than adding one more layer of page-local switches.

## 2.9 Artifact Runtime II must now close the execution round trip

v6.7.1 materially improved verifier/repair/package logic.

The missing closure is now execution-environment integration:

> authorized LocAI workspace input → provider execution environment → created/modified binary/text files → imported LocAI workspace output → immutable artifact revision → verification → owner deliverable/package.

The Artifact Runtime must not remain web-app-specific.

A PDF/DOCX/XLSX/PPTX/ZIP or other generated binary file is still an artifact/deliverable.

---

# 3. NON-GOALS

Do **not** expand v6.7.2 into:

- Luna / OpenAI Decisions API implementation;
- universal LocAI-owned execution VM/container infrastructure;
- full autonomous execution inside ordinary Interact chats;
- arbitrary local-desktop control;
- “approve every shell command” UI;
- broad Kimi tool-ecosystem integration beyond repairing Web Search and preserving current exact capabilities;
- broad GLM/Z.ai tool integration research;
- broad Qwen/Alibaba tool integration research beyond correcting clearly authoritative existing pricing/tool wires;
- a new artifact marketplace/import ecosystem;
- Gemini Live/TTS/Lyria/Deep Research expansion;
- unrelated model additions;
- new visual design language;
- paid qualification calls.

**Luna** is the product name for the future decisioning/intelligence-governor layer. This release should make the execution/cost authority Luna-ready, but Luna remains theoretical here.

---

# 4. EXECUTION ENVIRONMENT AUTHORITY — CORE ARCHITECTURE

## 4.1 One internal abstraction

Create or extend one shared authority that answers:

> Given this provider/model/surface/task, what execution environment is available, what can it do, what may it access, how is it billed, and what outputs can return to LocAI?

Use an architecture appropriate to the existing repo, but it must expose equivalent semantics to:

```ts
interface ExecutionEnvironmentSpec {
  id: string;
  provider: ProviderKey;
  label: string;
  kind:
    | 'provider-hosted-shell'
    | 'provider-code-execution'
    | 'provider-managed-agent'
    | 'provider-code-interpreter';

  exactModels?: string[];
  capabilities: {
    shell?: boolean;
    python?: boolean;
    node?: boolean;
    filesystemRead?: boolean;
    filesystemWrite?: boolean;
    packageInstall?: boolean;
    persistentWorkspace?: boolean;
    outboundNetwork?: 'none' | 'allowlist' | 'provider-managed';
    artifactExport?: boolean;
    skills?: boolean;
    mcp?: boolean;
    customFunctions?: boolean;
    computerUse?: boolean;
  };

  inputLimits?: {
    text?: boolean;
    image?: boolean;
    binaryFiles?: boolean;
    maxFileBytes?: number;
  };

  billing: {
    authorityId: string;
    pricingConfidence: 'exact' | 'account-dependent' | 'unknown';
  };
}
```

Do not duplicate capability truth in page components.

## 4.2 Execution environments are not models

Especially:

> **Antigravity is an execution environment / managed agent harness with an underlying Gemini model. It must not be added as a normal New Models/model-picker entry.**

Likewise OpenAI Hosted Shell is not a model.

Model selection and execution-environment selection remain separate authorities.

## 4.3 Shared workspace remains LocAI authority

Provider environments are worker workbenches, not the canonical project.

The canonical state remains:

- Hub job workspace;
- Project files;
- Roundtable/Project shared context;
- immutable artifact revisions.

General flow:

```text
LocAI canonical workspace revision N
        ↓ authorize/mount/copy
provider execution environment
        ↓ work
provider output/files/receipts
        ↓ import + validate
LocAI workspace revision N+1
        ↓
Artifact Runtime / verifier / owner review
```

A worker must never make an inaccessible provider sandbox the sole durable copy of owner work.

## 4.4 Permission policy

A provider runtime may automatically operate **inside the already-authorized workspace scope**.

Do not show approval cards for ordinary:

- workspace reads/writes;
- shell/code execution;
- package install inside the sandbox;
- local file conversion/rendering;
- deterministic tests.

Permission is required when the request crosses:

- workspace/file scope;
- network policy;
- external browser/computer/account;
- credentials;
- external side effects;
- spend authority.

Record grants/denials in the same receipt/provenance system.

---

# 5. PROVIDER EXECUTION ENVIRONMENTS — FROZEN FACTS

## 5.1 OpenAI — Hosted Shell / containers

Current first-party contract, verified 2026-10-01:

- Responses API supports hosted `shell`;
- hosted runtime currently uses Debian 12;
- working/downloadable artifact path is `/mnt/data`;
- Python 3.11, Node 22.16, Java 17, PHP 8.2, Ruby 3.1, Go 1.23 are preinstalled;
- containers can be created/reused across requests;
- Skills can be mounted into hosted shell;
- Tool Search can defer tool definitions and preserve cache performance;
- outbound/network policy must remain explicitly governed;
- container/session pricing is listed in §7.

Implementation requirements:

- represent Hosted Shell as an execution environment, not only a boolean tool;
- allow authorized Hub/Project/Roundtable files to be copied/mounted into the environment;
- retrieve generated files from the environment back into LocAI;
- reuse the same container during a coherent worker/session when safe and cost-effective;
- never imply Hosted Shell can see local Mac files unless LocAI explicitly supplied them;
- preserve exact tool/model eligibility;
- Tool Search should remain a token/caching optimization, not a new user-visible “power mode.”

## 5.2 Anthropic — Code Execution + Managed Agents

Current first-party contract:

**Server Code Execution**
- current server tool versions include `code_execution_20260521` / `code_execution_20260120`;
- Linux x86_64 container;
- Python 3.11;
- 5 GiB RAM;
- 5 GiB workspace storage;
- 1 CPU;
- network disabled;
- file access scoped to the workspace;
- containers can persist for provider-defined lifecycle;
- current execution pricing in §7.

**Managed Agents**
- provider-managed cloud sandbox/session;
- current session-runtime billing in §7;
- use current first-party Managed Agents contract;
- expose the broader managed-agent environment only where the current account/API path supports it;
- runtime state and files must flow back through LocAI rather than becoming a second canonical workspace.

**Current Anthropic tool versions/authority**
- Web Search: current versions include `web_search_20260318`;
- Web Fetch: current versions include `web_fetch_20260318`;
- Code Execution: current versions include `code_execution_20260521`;
- Tool Search: `tool_search_tool_regex_20251119` and `tool_search_tool_bm25_20251119`;
- MCP connector: `mcp_toolset`;
- current client toolsets include Computer and Browser contracts;
- exact model eligibility must be taken from first-party model/tool compatibility, not inferred by family.

Do not blindly keep old dated tool types merely because they still happen to work.

## 5.3 Google — Antigravity Managed Agent

**Integrate in this build. Do not defer to New Models.**

Current first-party contract:

- current base agent: `antigravity-preview-09-2026`;
- default underlying model: Gemini 3.8 Flash;
- underlying model may be configured to supported Gemini Flash variants;
- one interaction provisions/reuses a Google-hosted Linux sandbox;
- environment resources: 4 CPU cores / 16 GB RAM;
- environment compute is **not billed during preview**;
- default tools: `code_execution`, `google_search`, `url_context`;
- filesystem tools are enabled when an environment is present;
- code execution can run Bash, Python and Node;
- custom functions and remote MCP can be added;
- `max_total_tokens` is available as an agent budget control;
- environments may be reused by ID;
- current direct multimodal inputs are text/image;
- current environment source file support does **not** support arbitrary binary files;
- managed agents are preview and schemas/pricing can change.

Implementation requirements:

- first-class `google-antigravity` execution adapter;
- expose in Hub, Projects and Roundtable under their respective policies;
- do not expose as a normal Gemini model;
- map LocAI execution allowance → `max_total_tokens` plus LocAI-side tool/runtime constraints;
- stream progress/status into work log/telemetry;
- allow background/cancel flow where current architecture supports it;
- import generated sandbox files to LocAI;
- clearly gate binary-input jobs as unsupported unless LocAI has explicitly transformed them into supported inputs;
- record the exact underlying Gemini model in every receipt.

Antigravity **must not** be used for the resume-PDF parity smoke merely because it has a filesystem: current binary input support is not the right fit. GPT Hosted Shell / Claude execution are the intended initial document benchmark.

## 5.4 Google — ordinary Gemini tools

Complete exact-model Gemini tool authority in the same pass.

For `gemini-3.8-flash`, current first-party capability authority includes:

- Code Execution;
- Computer Use (Preview);
- File Search;
- Function Calling;
- Google Search grounding;
- Google Maps grounding;
- Structured Outputs;
- URL Context;
- caching;
- thinking low/medium/high.

Current Gemini 3.8/3.7 Computer Use support is real.

Do not globally enable each tool for every Gemini model. Exact model contract wins.

Computer Use remains a consequential boundary requiring owner approval/policy; Antigravity filesystem/shell work inside an authorized sandbox does not require per-command approval.

## 5.5 xAI — existing Code Interpreter plus missing hosted tools

Current LocAI Code Interpreter is the same provider capability xAI documents as:

- native `code_execution`;
- OpenAI-compatible Responses `code_interpreter`.

Do **not** create a duplicate “new xAI sandbox.”

Modernize xAI tool authority to include, where exact model/transport supports them:

- Web Search;
- X Search;
- Code Execution / Code Interpreter;
- Image Generation;
- Attachment Search;
- Collections Search / `file_search`;
- Remote MCP;
- passive `view_image` / `view_x_video` receipt semantics where returned.

Keep the file distinctions explicit:

- **LocAI Project/Hub files** = local canonical workspace;
- **xAI attached files** = request/provider Files API attachment path;
- **xAI Collections** = persistent xAI RAG/document store.

These are not interchangeable.

## 5.6 Open/local models

Do not build a universal LocAI VM in this release.

Create the execution authority so a future `locai-hosted` adapter can slot in cleanly for Ollama/open models.

No provider-native sandbox should be falsely claimed where none exists.

---

# 6. TOOL AUTHORITY MODERNIZATION

## 6.1 One exact chain

The source of truth must read conceptually:

```text
exact provider/model capability
        ↓
account/region qualification
        ↓
surface policy
        ↓
owner permission / execution allowance
        ↓
serializer/wire
        ↓
receipt
```

A React rail must not independently decide that a model “has Code.”

## 6.2 Bounded current-roster audit

Cloud-Sol must inspect the **existing curated model roster already in LocAI** and compare hosted-tool declarations against current first-party provider docs.

This is not a broad provider/model discovery sweep.

For each existing model/tool declaration:

- confirm exact support;
- confirm current wire/tool type;
- confirm server-vs-client execution;
- confirm relevant account/region qualifier;
- confirm cost authority;
- remove/disable stale lies;
- leave uncertain capability `Unknown` rather than guessing.

## 6.3 Anthropic required corrections

At minimum:

- update stale Web Search/Web Fetch/Code Execution types where current exact-model compatibility permits;
- add Tool Search authority for supported Claude models including Sonnet 5.5;
- confirm MCP connector authority;
- confirm current Computer/Browser toolset versions/eligibility;
- ensure Code Execution is correctly represented as Anthropic-hosted execution, not a LocAI-local Python tool;
- update user-facing copy accordingly.

## 6.4 Gemini required corrections

At minimum:

- add exact Google Maps capability;
- add exact Computer Use capability;
- preserve exact Google Search / URL Context / Code Execution / File Search / Function Calling;
- preserve incompatibility rules among built-in tools where provider contract requires them;
- do not make Antigravity another ordinary tool pill.

## 6.5 xAI required corrections

At minimum:

- add Attachment Search;
- add Collections Search / File Search;
- add Remote MCP authority;
- update X Search settlement to current **per-item** billing rather than old per-call pricing;
- parse `usage.server_side_tool_usage_details.x_posts_fetched`;
- parse `usage.server_side_tool_usage_details.x_users_fetched`;
- prefer xAI provider-reported `cost_in_usd_ticks` as authoritative actual cost when present;
- retain individual tool counts for telemetry even when provider total USD is authoritative.

Current X Search pricing is no longer safely represented as `$0.005 per x_search call`.

## 6.6 DeepSeek

Current direct DeepSeek Responses compatibility supports function tools and ignores standard hosted built-ins such as:

- `web_search`;
- `file_search`;
- `code_interpreter`;
- `computer_use`;
- `mcp`.

Keep direct-DeepSeek hosted-tool UI honest.

Clean stale comments/copy that imply a DeepSeek-native hosted web tool if the current wire does not actually provide it.

## 6.7 Kimi

Required now:

- repair current Web Search integration so it matches the current supported API/tool path for the exact Kimi models LocAI exposes;
- preserve Kimi cache-write/cache-hit pricing/telemetry already known;
- do not fabricate per-tool prices where first-party pricing is not authoritative.

Explicit follow-up research item after v6.7.2:

> **Kimi official tool ecosystem deep dive** — Code-Runner, QuickJS, Excel, Fetch, Memory, Rethink, Convert, Base64 and other current official tools, including API availability, exact model eligibility, billing and whether they qualify as hosted execution environments.

Do not expand that research into this build beyond what is required to make Web Search truthful.

## 6.8 Z.ai / GLM and Alibaba / Qwen

Perform only the bounded current-roster truth audit necessary to avoid lying controls.

Do **not** launch a broad integration project here.

Create explicit post-v6.7.2 research items for:

- GLM/Z.ai hosted tools/MCP/search exact-model matrix and pricing;
- Qwen/Alibaba broader tool ecosystem/execution capabilities.

Important: current Alibaba web-search docs and individual model pages can differ by model/path/region. Do not “fix” Qwen based on a family assumption. Exact model + current transport + Tokyo/global workspace authority must agree.

---

# 7. FROZEN RUNTIME / TOOL PRICING AUTHORITY

All prices below are **list-price authorities frozen 2026-10-01**.

Account credits/free quotas may lower the provider invoice. Unless LocAI can authoritatively know the remaining allowance, **hard-ceiling reservation must not assume free quota remains**.

Store:

- source/provider;
- native currency where applicable;
- effective date;
- pricing mode;
- confidence;
- account-dependent/free-quota note.

## 7.1 OpenAI

**Hosted containers: Hosted Shell / Code Interpreter**

- 1 GB: `$0.03` per 20-minute container session;
- 4 GB: `$0.12`;
- 16 GB: `$0.48`;
- 64 GB: `$1.92`;
- eligible sessions billed by minute with a 5-minute minimum.

**Web Search**
- `$10 / 1,000 calls`;
- search content tokens also billed at model rates.

**File Search**
- tool calls: `$2.50 / 1,000`;
- storage: `$0.10 / GB / day`, first 1 GB free.

**Regional processing**
- current eligible data-residency endpoints for models released on/after 2026-03-05 may carry a 10% uplift.

Keep the exact GPT-6.1 Sol inference/cache/long-context schedule already landed in v6.7.1.

Do not expose Fast/Flex/Batch as casual user UI in this release.

## 7.2 Anthropic

**Code Execution**
- when used without qualifying Web Search/Web Fetch:
  - first `1,550` container-hours / organization / month free;
  - additional usage `$0.05 / container-hour`;
  - 5-minute minimum;
  - if files are included, execution time may be billed because files are preloaded even when the tool is not ultimately called.
- current Code Execution is free of additional execution charge when paired with qualifying current Web Search/Web Fetch tool versions; model/token/tool charges still apply.

For hard-ceiling reservation, do **not** assume the organization’s remaining 1,550-hour allowance is known. Reserve paid list runtime unless authoritative quota state exists.

**Managed Agents**
- `$0.08 / running session-hour`;
- only `running` status time accrues; idle/approval/rescheduling/terminated time does not;
- session runtime replaces separate code-container-hour billing for Managed Agents.

**Web Search**
- `$10 / 1,000 searches`;
- plus standard token costs for returned search content.

**Web Fetch**
- no separate tool fee;
- fetched content becomes normal billed input tokens;
- use `max_content_tokens`/equivalent to bound cost exposure.

## 7.3 Google Gemini / Antigravity

**Antigravity / Managed Agent environment compute**
- CPU/memory/sandbox execution: `$0` during current preview;
- inference tokens and applicable hosted tools are still billed;
- this is preview pricing and must carry an effective-date/preview flag.

**Gemini 3.x Google Search**
- first 5,000 shared search requests/month may be free;
- then `$14 / 1,000 search queries`.

Hard-ceiling reservation must use the paid rate when remaining monthly allowance is unknown.

**Google Maps grounding**
- first 5,000 shared prompts/queries/month may be free;
- then `$14 / 1,000 search queries`.

Again, do not assume free quota remains.

**File Search**
- indexing embeddings: `$0.15 / 1M tokens`;
- storage currently free;
- query-time embeddings currently free;
- retrieved document tokens billed as ordinary model input.

**URL Context**
- no separate tool fee;
- retrieved content is billed as input tokens.

**Computer Use**
- no separate tool fee in the current pricing table;
- charged through regular model tokens.

Preserve Gemini 3.8 Flash current inference/caching pricing already present in v6.7.

## 7.4 xAI

**Web Search**
- `$5 / 1,000 successful calls`.

**Code Execution / Code Interpreter**
- `$5 / 1,000 successful calls`.

**Attachment Search**
- `$10 / 1,000 successful calls`.

**Collections Search / File Search**
- `$2.50 / 1,000 successful calls`.

**Remote MCP**
- no xAI invocation fee; token usage still applies.

**X Search — CURRENT SEMANTICS**
Effective 2026-09-21:

- `$5 / 1,000 posts fetched`;
- `$10 / 1,000 user profiles fetched`.

Do not reserve/settle X Search as a flat per-call fee.

Provider Responses usage exposes:

- `x_search_calls`;
- `x_posts_fetched`;
- `x_users_fetched`.

xAI also returns `cost_in_usd_ticks`, which covers model tokens and server-side tools. When present:

> provider-reported total USD is settlement authority; LocAI’s derived dimensional cost remains an audit/reconciliation record, not the number that overwrites provider truth.

## 7.5 Alibaba current web-search economics

For the existing built-in web-search path, current first-party Model Studio docs identify separate model-token and search-policy fees.

For Japan/Tokyo Global deployments, current `agent` policy list rate is approximately:

- `$0.573411 / 1,000 calls` (equivalent provider CNY list authority may also be stored);
- retrieved web content increases model input tokens.

Alibaba Web Search MCP is a different service:

- first 2,000 invocations currently free;
- then `CNY 29 / 1,000`.

Do not merge built-in web search and Web Search MCP into one tool/rate.

Because the broader Qwen tool matrix is explicitly deferred, only apply rates to existing, exact, validated wires.

## 7.6 Kimi / Z.ai / unresolved provider tool rates

Never invent a dollar value.

Use:

- `Unknown`;
- exact native-currency model rates where already authoritative;
- explicit “tool fee unresolved” metadata.

Unknown price must never render as `$0.00`.

---

# 8. GLOBAL MONEY AUTHORITY — EVERYWHERE MONEY APPEARS

The owner requirement is explicit:

> **All new runtime/tool prices must flow through every estimator, tokenizer-derived estimate, preflight, telemetry path, receipt, ledger and Published Pricing surface globally.**

Do not create a sandbox-only calculator.

## 8.1 Normalized billable dimensions

Extend the shared usage/receipt model as needed to preserve dimensions separately:

### Model inference
- fresh input tokens;
- cached input tokens;
- cache-write/cache-creation tokens;
- output tokens;
- reasoning/thinking tokens;
- modality-specific tokens where provider bills separately;
- service tier / processing mode;
- long-context tier;
- regional uplift.

### Execution environment
- environment id/type;
- container size/class;
- runtime milliseconds/minutes;
- running vs idle time where provider differentiates;
- environment reuse/new allocation;
- environment USD/list-price contribution.

### Hosted tools
- tool ID/wire name;
- successful invocation count;
- query/item counts when provider bills per item;
- search-result/retrieved-content token counts;
- embedding/index tokens;
- storage usage where LocAI can observe it;
- tool USD/list-price contribution.

### Budget telemetry
- expected USD;
- reserved USD;
- released reservation USD;
- settled/actual USD;
- provider-reported USD if available;
- LocAI-derived USD;
- reconciliation delta;
- confidence;
- source/effective date.

## 8.2 Do not poison the future decisioning dataset

Store these concepts distinctly:

- `expectedUsd`;
- `reservedUsd`;
- `derivedUsd`;
- `providerReportedUsd`;
- `settledUsd`;
- `pricingConfidence`.

Do not train future logic on a single ambiguous field called `cost`.

Where provider credits/free quota may apply but LocAI cannot know the remaining allowance:

- estimate/list-price remains explicit;
- hard-ceiling reservation uses conservative paid list price;
- provider-reported billing, when available, settles actual;
- no fabricated “free” receipt.

## 8.3 Tokenizers remain token authorities, not price tables

If current architecture separates token estimation from pricing, preserve that separation.

But all token estimates used in:

- preflight;
- Hub expected spend;
- execution envelope;
- Roundtable turn budget;
- Project task budget;

must feed the same price authority.

Do not duplicate rates inside tokenizer code.

## 8.4 Published Pricing

Extend Published Pricing so owner can see, with effective date:

- inference rates;
- cached/cache-write rates;
- hosted runtime/container rates;
- hosted tool/search/file rates;
- native currency where applicable;
- account/free-quota caveats;
- preview/free-compute caveats;
- Unknown where unresolved.

Group visually by provider and type. Do not turn the page into a raw registry dump.

---

# 9. BOUNDED EXECUTION ALLOWANCES — HARD CEILING WITHOUT TRAINING WHEELS

## 9.1 User-facing concepts

Do **not** add another competing dollar budget.

Owner-facing concepts remain:

1. **Job ceiling** — absolute all-in authorization for the job;
2. **Role ceiling** — maximum share a role may consume;
3. **Execution allowance** — resource/tool limits describing how workers may consume that already-authorized budget.

Internally, “execution envelope” is fine.

UI copy should use **Execution allowance**.

## 9.2 Presets

Provide compact presets:

- `Lean`;
- `Balanced`;
- `Roomy`;
- `Custom`.

Preset data may include provider-appropriate bounds such as:

- max runtime;
- max environment size/class;
- max hosted searches;
- max code/shell invocations;
- max total agent tokens;
- max file-search calls;
- max tool rounds;
- whether network is disabled/allowlisted;
- whether computer/browser actions remain approval-gated.

Do not pretend every provider supports identical resource knobs.

A preset resolves into provider-specific limits through the shared execution authority.

## 9.3 Hub placement

Place the primary control at the **Crew stage**, near the existing all-in job ceiling/crew controls.

Desired visual density:

> `Execution · Balanced ▾`  
> `≤ 15m sandbox · ≤ 10 searches · reserve ≤ $0.42`

The details belong in a popover/drawer, not another giant role card.

Worker cards may show a tiny read-only indicator only when relevant:

> `Exec: OpenAI Shell · Balanced`

Do not add five sliders to every role card.

## 9.4 Pre-run truth

Before Run, display:

> `Expected: $0.74`  
> `Worst-case reserved: $1.31 / $2.00 ceiling`  
> `Model $0.93 · execution $0.18 · hosted tools $0.20`

Expected and reserved must be visually distinct.

If a capability is unpriced/unbounded:

> `Hard ceiling cannot cover <tool>. Approval required before that capability can run.`

Do not label the job hard-capped if it is not.

## 9.5 Projects placement

Add one collapsed/shared **Execution** section to Project settings/Agentic Behaviour.

Default presentation:

> `Execution · Balanced`  
> `Workspace files: allowed`  
> `Network: Ask`  
> `Computer: Ask`

Do not expose provider-specific container internals unless Custom is opened.

## 9.6 Roundtable placement

Do **not** add another settings block to every seat card.

Roundtable receives one table-wide execution control integrated with the shared Agentic Behaviour / Budget-for-one-turn area.

Suggested compact presentation:

> `Table execution · Balanced ▾`

The details popover may list effective seat environments:

- GPT → OpenAI Shell;
- Claude → Code Execution / Managed Agent;
- Gemini → Antigravity or ordinary Code Execution;
- Grok → Code Interpreter;
- unsupported seat → None.

Each seat retains exact-model tool eligibility.

## 9.7 Interact

Do not add full autonomous execution-environment controls to ordinary Interact in this build.

Keep normal hosted tools truthful.

Future product work may add an explicit escalation such as “Give this chat a workspace.”

---

# 10. CONSERVATIVE RESERVATION ALGORITHM

Replace “any hosted tool = null/unbounded” with a composable upper bound.

Conceptually:

```text
worstCaseReservation =
    worst-case model inference
  + worst-case cache write
  + max execution runtime/container charge
  + max hosted-tool charges
  + max search/retrieval charges
  + known regional/service uplift
```

The bound must be based on actual configured limits.

Examples:

### xAI Code Execution

20 successful calls max:

`20 × $0.005 = $0.10`

plus worst-case Grok tokens.

### OpenAI Hosted Shell

If a 1 GB container is allowed for up to one current billing session:

reserve the provider’s current maximum container charge implied by the allowance plus model/tool tokens.

Do not reserve four container sessions unless the allowance permits four.

### Anthropic Managed Agent

If the allowance permits at most 15 running minutes:

reserve:

`0.25 hour × $0.08 = $0.02`

plus Claude inference/tools.

### Google Antigravity

Environment compute contribution is currently `$0` during preview, but:

- Gemini model token bound;
- `max_total_tokens`;
- Google Search/Maps paid-list rates;
- other enabled tool rates

still contribute.

The pricing record must retain that environment compute is preview-free, not permanently free.

## 10.1 Quotas/free tiers

Do not rely on unknown account free quotas to guarantee a hard ceiling.

Examples:

- Google 5,000 shared Search/Maps allowance;
- Anthropic 1,550 free Code Execution hours;
- OpenAI first free File Search storage GB;
- Alibaba MCP free quota.

Unless LocAI can authoritatively read remaining quota:

- preflight may mention the allowance;
- reservation uses the paid list rate;
- settlement uses provider actual where available.

## 10.2 Unknown pricing

When a required operation has genuinely unknown pricing:

1. if an equivalent bounded environment/tool can satisfy the task, Resilience/selection may offer that route;
2. otherwise pause for owner approval before that unbounded operation;
3. never silently treat Unknown as `$0`.

---

# 11. RESILIENCE CREW — COST-AWARE FAILOVER

Extend the existing resilience logic; do not build a separate scheduler.

Current purpose:

> resume/replace a worker after tool/model interruption.

New optional purpose:

> preserve task progress when a worker is about to exhaust its role/runtime allowance and another eligible worker can finish safely inside the remaining job budget.

## 11.1 User policy

Extend the existing “If a worker stops” policy with an explicit option such as:

- `Ask me` (safe/default while Luna is absent);
- `Resume same worker`;
- `Cost-aware failover`.

Do not silently enable cost-based model substitution for owners who did not authorize it.

## 11.2 Trigger conditions

Cost-aware failover may be considered when:

- role budget nearly exhausted;
- execution allowance nearly exhausted;
- provider/runtime cost uncertainty blocks continuation;
- provider capacity/rate limit interrupts work;
- tool ceiling is reached and task is resumable.

## 11.3 Invariants

Before failover:

- create/preserve a durable checkpoint;
- preserve task intent/acceptance criteria;
- preserve artifact/workspace state;
- compute remaining **job** budget;
- filter candidate workers by capability;
- require candidate’s conservative reservation to fit remaining budget.

Replacement worker receives the **remaining wallet**, not a new budget.

Do not reset:

- committed spend;
- reservations;
- repair counts;
- task lineage.

If no safe candidate exists:

> pause and ask the owner.

## 11.4 Telemetry

Record:

- stop reason;
- original model/environment;
- checkpoint id;
- candidate models/environments considered;
- expected remaining cost;
- selected failover;
- owner policy;
- final delta vs continuing original worker.

Future Luna should be able to learn from this history.

---

# 12. ARTIFACT RUNTIME II — FINAL CLOSURE

## 12.1 Execution outputs become first-class artifacts

Provider environment outputs must be imported into the LocAI workspace/artifact model.

Support both text and binary bytes.

At minimum, deterministic fixtures must prove safe round trip for representative:

- `.pdf`;
- `.docx`;
- `.xlsx`;
- `.pptx`;
- `.zip`;
- ordinary source/text/web files.

Do not reinterpret binary data as UTF-8 text.

## 12.2 Provider sandbox is never the only copy

Before a job/task can be considered complete:

- requested deliverables are imported;
- LocAI stores/pins them;
- artifact revision identity exists where appropriate;
- provider environment id remains metadata, not ownership.

## 12.3 Resume/document parity benchmark

Add a deterministic no-provider acceptance fixture for this intended owner workflow:

> owner supplies a resume PDF → execution-capable worker receives authorized document → worker returns revised PDF → LocAI imports it as one coherent deliverable → verifier checks it is a valid PDF and expected output exists → owner can download the result/package.

Do not attempt a paid live edit.

The fixture may use a mocked provider execution adapter and a known-valid generated PDF.

Owner live smoke after delivery should target GPT Hosted Shell or Anthropic execution, not Antigravity’s current binary-input-limited path.

## 12.4 Runtime-II verifier parity

Preserve v6.7.1 capability-declaration fixes.

Extend verification so provider-execution-generated artifacts cannot bypass:

- required file existence;
- artifact manifest;
- expected MIME/type;
- Runtime-II declarations where interactive;
- requested output contract.

Do not claim “verified” because the provider returned a file.

## 12.5 Artifact package / owner review

Preserve:

- immutable revision packaging;
- `locai.artifact.json`;
- owner Reject/Revise/Accept paths;
- owner-learning provenance;
- visibly Rejected terminal result.

Clean any remaining overlapping/sticky review UI encountered in source while implementing the shared artifact/execution output path, but do not redesign Mission Control generally.

---

# 13. v6.7.1 CARRYOVER CORRECTIONS

## 13.1 Interact navigation — do it structurally this time

Do not merely tweak `.nav-provider`.

Provider rows and child rows must reuse the existing visual/navigation primitives used by the other studio spaces wherever structurally possible.

Requirements:

- same row geometry/density/radius;
- same parent/child hierarchy;
- same active treatment;
- same provider accent discipline;
- selected conversation remains visible as child navigation;
- conversation picker/New Chat behavior remains;
- no duplicate management controls in the child.

## 13.2 Real page header for active conversation

Delete the body-level faux header pattern.

Current problem:

`ConversationRail` renders `.conv-active-header` inside the chat body.

Move:

- active conversation title;
- Rename;
- Archive;
- Delete / applicable management;

into the real Interact page/header row.

The child nav still shows the conversation title for orientation.

Remove the visible seam between header and chat field by fixing the responsible hierarchy/border/background layer, not painting over it.

## 13.3 Interact active-count predicate

Update semantic active-chat counting so:

- archived rows excluded;
- untouched seeded placeholders excluded;
- empty migrated/titleLocked/renamed rows excluded unless they contain actual meaningful work;
- transcript/draft/work makes a conversation active.

Add fixtures for:

- empty titleLocked row;
- renamed empty row;
- migrated placeholder;
- message-bearing row;
- nonempty draft;
- archived row.

If owner-specific DeepSeek/Z.ai/Alibaba phantom counts cannot be reproduced after this source correction:

- document as a future IndexedDB/migration investigation;
- do **not** inspect the owner’s browser storage.

## 13.4 Gemini saved-system-prompt parity

Use the same shared compact saved-prompt component/layout as the other provider rails.

No Gemini-only pile of controls.

## 13.5 Agentic Behaviour responsive cleanup

Fix `TurnBudgetSection` / shared agentic settings as a responsive grid/flex system.

Do not use another hardcoded tiny label width.

Desired structure:

```text
Label           Control                Value
Tool rounds     ───── slider ─────       6

Memory read     ───── slider ─────      34k
cap

explanation spans full row beneath
```

At narrow rail widths, labels must wrap by words, never character-by-character.

One fix must apply to every provider/surface using the shared component.

## 13.6 Stale repository copy

Remove/replace the hardcoded message that says the repository is simply unavailable outside Hub.

Use contextual copy based on the actual surface:

- Interact: current chat/local source authority;
- Projects: project files/context;
- Roundtable: table/project read authority;
- Hub: job workspace;
- execution environment: only files explicitly supplied/mounted to it.

Do not promise access that is not actually wired.

## 13.7 Stable cache identity everywhere

Propagate durable cache identity through:

- Projects;
- Roundtable seats;
- Hub Lead;
- Hub workers;
- Hub repairs/revisions;
- continuing execution-environment sessions where applicable.

Stable identity should map to the semantic work unit:

- Project conversation/thread;
- Roundtable table + seat;
- Hub job + role/task/continuation;
- repair continuation of the same task should preserve the reusable prefix identity when safe.

Do not use per-request trace/action id as the primary cache identity.

Preserve deterministic tool ordering.

Add production-callsite tests, not only helper tests.

## 13.8 OpenAI reasoning/cache-preserving configuration update

Where current OpenAI API/model path supports a cache-preserving configuration-update mechanism for reasoning changes, use it rather than unnecessarily invalidating an otherwise reusable prompt prefix.

Do not add complexity to models/providers that do not support it.

## 13.9 Regional uplift

Ensure current exact pricing/settlement applies configured provider regional uplift when the actual endpoint/account route requires it.

Do not globally add 10% to every OpenAI request.

---

# 14. EXPLICIT POST-v6.7.2 RESEARCH ITEMS — RECORD, DO NOT IMPLEMENT NOW

Add these to the roadmap/current docs so they are not lost:

## 14.1 Kimi tool ecosystem deep dive

Research current official Kimi API availability, exact model eligibility, billing and execution semantics for:

- Code-Runner;
- QuickJS;
- Excel;
- Fetch;
- Memory;
- Rethink;
- Random Choice;
- Convert;
- Base64;
- other official current tools;
- third-party MCP support.

Goal: decide which belong in Tool Authority and which constitute an execution-environment adapter.

## 14.2 Z.ai / GLM tool ecosystem

Research exact current:

- hosted Web Search;
- MCP;
- code/sandbox capabilities;
- file/retrieval tools;
- billing;
- exact GLM model eligibility.

## 14.3 Alibaba / Qwen tool ecosystem

Research exact-model/region/transport current support for:

- built-in web search;
- web extractor;
- MCP;
- search/image-search;
- code/sandbox/agent execution if any;
- exact billing in Tokyo/Global workspace.

Do not rely on family-level assumptions.

## 14.4 Future LocAI-native execution VM

Long-term architecture only:

> one LocAI-governed execution substrate usable by local/open models and optionally frontier models.

Do not implement in 6.7.2.

## 14.5 Interact workspace escalation

Future UX concept:

> “Give this chat a workspace”

Do not turn ordinary Interact into a hidden autonomous agent in this build.

---

# 15. PHASE ORDER / CHECKPOINTS

## Phase A — baseline + version scaffold

- establish stable tree;
- verify baseline SHA/version/files;
- commit untouched baseline;
- bump version authority to `6.7.2` where appropriate;
- add this plan to `docs/build-contract/`;
- create/update stable resume/checkpoint note.

Commit.

## Phase B — money schema + pricing authority

Implement §§7–8 first:

- billable dimensions;
- tool/runtime pricing;
- expected/reserved/settled separation;
- xAI X Search current billing;
- provider-reported xAI total;
- Published Pricing propagation;
- regional/account/free-quota metadata.

Run focused pricing/receipt tests.

Commit.

## Phase C — bounded execution allowance / Broker

Implement §§9–10:

- execution allowance model;
- Hub Crew UI;
- Projects/Roundtable compact controls;
- conservative reservation math;
- known-tool/runtime bounds;
- Unknown behavior.

Run budget/Broker/preflight mounted tests.

Commit.

## Phase D — execution-environment authority + OpenAI

Implement shared authority and OpenAI Hosted Shell adapter:

- workspace input;
- contained execution metadata;
- artifact output import;
- container reuse/session identity;
- receipts.

No provider call.

Commit.

## Phase E — Anthropic execution

Implement:

- current Code Execution;
- current hosted tool versions;
- Tool Search;
- Managed Agent adapter where current API/account contract permits;
- workspace/output/receipt integration.

Commit.

## Phase F — Google Antigravity + Gemini tools

Implement:

- Antigravity execution adapter;
- model-under-environment semantics;
- `max_total_tokens`;
- environment lifecycle/status;
- artifact import;
- binary-input eligibility guard;
- current Gemini Maps/Computer Use exact capability authority.

Commit.

## Phase G — xAI/tool-authority modernization

Implement:

- attachment/Collections/MCP;
- current X Search receipt billing;
- bounded existing Code Execution;
- current-roster provider/tool audit;
- DeepSeek honesty;
- Kimi Web Search fix;
- explicit Unknown/deferred items for Kimi/GLM/Qwen.

Commit.

## Phase H — Resilience cost failover

Implement §11 against current Builder/Resilience Crew.

Do not create another scheduler.

Commit.

## Phase I — Artifact Runtime execution closure

Implement §12:

- binary workspace round trip;
- provider output import;
- resume/document parity fixture;
- artifact verifier integration;
- package/review preservation.

Commit.

## Phase J — v6.7.1 corrective UI/cache pass

Implement §13 only:

- Interact structural nav;
- true header;
- count predicate;
- Gemini saved prompts;
- Agentic Behaviour layout;
- stale repository copy;
- global stable cache identity;
- regional uplift/config-update if applicable.

Commit.

## Phase K — deterministic closure + docs/package

Only after targeted tests are green:

1. `npx tsc -b --pretty false` or repo-equivalent;
2. one complete `npm test`;
3. one production `npm run build`.

Run only the smallest existing deterministic release/Bench profile required to honestly prove changed claims.

No paid provider calls.

Update docs/release notes and package from the exact tested tree.

---

# 16. TEST MATRIX — BOUNDED BUT SERIOUS

## 16.1 Pricing / receipts

Required deterministic proof:

- OpenAI container/tool rates resolve exactly;
- Anthropic runtime/tool rates resolve exactly;
- Google Antigravity compute is preview-free but model/tool spend remains;
- Google free allowances are never assumed available for hard-ceiling reserve;
- xAI Web/Code/Attachment/Collections rates;
- xAI X Search per-post/per-profile settlement;
- xAI `cost_in_usd_ticks` wins actual settlement while dimensions remain recorded;
- Unknown price never becomes zero;
- native currency/effective date survives registry → Published Pricing.

## 16.2 Execution allowance

Fixtures for:

- expected < reserved;
- known hosted tool request obtains finite bound;
- overlapping role/job ceilings reserve atomically;
- allowance exhaustion blocks before overspend;
- unused reserve releases;
- ambiguous provider outcome conservatively retains reservation;
- unknown/unpriced capability pauses/blocks rather than pretending `$0`.

## 16.3 OpenAI Hosted Shell adapter

Mock:

- create/reuse environment;
- send authorized input file;
- produce output file;
- import output to job workspace;
- settle container/runtime receipt;
- stable cache/session identity;
- no local-file authority leakage.

## 16.4 Anthropic adapter

Mock:

- current Code Execution request type;
- runtime usage parse;
- Web Search/Web Fetch/Tool Search current wire;
- Managed Agent session receipt if integrated;
- workspace file round trip;
- network disabled by default where contract says so.

## 16.5 Google Antigravity

Mock:

- `antigravity-preview-09-2026`;
- default/selected underlying Gemini recorded;
- `max_total_tokens`;
- fresh vs reused environment;
- default tools;
- filesystem-enabled environment;
- output file import;
- environment compute `$0 preview` line item;
- Google Search paid-rate reservation;
- binary input refusal/eligibility;
- cancel/background status parsing where implemented.

## 16.6 xAI

Required:

- Code Interpreter == Code Execution single capability;
- Attachment vs Collections distinct wires;
- X Search posts/users usage fields;
- provider-reported cost settlement;
- Remote MCP token-only tool fee semantics.

## 16.7 Artifact Runtime / binary output

Fixtures:

- binary bytes survive output import;
- PDF remains valid magic/header;
- ZIP remains valid archive;
- artifact revision pins exact output bytes;
- package includes pinned files + metadata;
- live workspace mutation after pin does not alter downloaded revision.

## 16.8 Cost-aware Resilience Crew

Fixture:

- worker approaches role allowance;
- checkpoint created;
- cheaper eligible worker selected only when policy enabled;
- replacement reservation fits remaining job ceiling;
- spend does not reset;
- no safe replacement → owner pause.

## 16.9 Interact / shared UI

Mounted/component tests must prove actual structure, not merely button reachability:

- provider/child rows reuse shared navigation class/primitive or equivalent asserted structure;
- `.conv-active-header` body pattern removed;
- title/actions mounted in actual Interact header region;
- no duplicated sidebar management controls;
- no seam-producing duplicate header block;
- saved-prompt component parity;
- Agentic Behaviour labels wrap normally;
- stale repository copy absent;
- active-count predicate excludes empty titled/titleLocked rows.

Do not claim “visual redesign proven” solely because Rename still works.

## 16.10 Cache identity production paths

Tests must invoke actual:

- Project sender;
- Roundtable seat sender;
- Hub Lead/worker sender;

twice with the same semantic work identity and prove stable provider cache identity.

Then change semantic identity and prove it changes.

---

# 17. UX REQUIREMENTS — EXECUTION WITHOUT A COCKPIT

Cloud-Sol: the owner explicitly does **not** want an Approval Popup Simulator.

## 17.1 Hub Crew stage

The job ceiling stays visually primary.

Add a compact execution row/card, not a giant new settings panel.

Example:

> **Execution** `Balanced ▾`  
> OpenAI Shell · Claude Code · Gemini Agent eligible  
> **Reserve up to $0.42** inside the existing `$2.00` job ceiling

Expanded details may show resource caps.

Do not make role cards significantly taller.

## 17.2 Pre-run

Use a compact cost composition:

> Expected $0.74  
> Reserve $1.31 / $2.00 ceiling  
> Model $0.93 · Runtime $0.18 · Tools $0.20

The owner should understand it without knowing what a “billing envelope” is.

## 17.3 Projects

One collapsed **Execution** card in settings.

Do not duplicate every provider tool.

## 17.4 Roundtable

The screenshot shows the rail is already dense.

Use one shared table execution control near Agentic Behaviour/Budget rather than per-seat controls.

Seat cards may show a tiny capability chip only.

## 17.5 Permission messaging

Prefer plain language:

- “Works inside this job’s files automatically.”
- “Network access requires approval.”
- “Computer/browser actions require approval.”
- “This environment cannot read binary source files.”
- “Hard ceiling reserves paid list price because your remaining provider free quota is unknown.”

Do not write provider-internal jargon where user intent is enough.

---

# 18. DOCUMENTATION / RELEASE NOTES

Update existing authoritative docs; do not create a stack of new narrative documents.

At minimum update:

- architecture/codemap sections for Execution Environment authority;
- pricing/telemetry authority;
- Hub hard-ceiling semantics;
- Resilience cost failover;
- Artifact Runtime output import;
- current tool authority;
- release notes UI;
- roadmap/current-state docs;
- product naming references so future decisioning layer is **Luna**, not Jev.

Do not claim Luna Decisions API is integrated.

Record the explicit research backlog from §14.

For future “How LocAI Works” content, add concise source material explaining:

- model capability vs execution environment;
- provider-hosted sandboxes;
- files: View / Read / Edit / Export;
- why provider files/RAG stores differ from LocAI canonical files;
- expected vs reserved vs actual spend;
- automatic sandbox work vs consequential permission boundaries.

Do not build a new How LocAI Works page in this release unless that page already exists and requires only content update.

---

# 19. OWNER LIVE SMOKE HANDOFF — DOCUMENT, DO NOT RUN

Include a concise owner-smoke checklist in the handoff.

Suggested post-build live smokes:

### A. Cheap cost truth smoke
One minimal GPT-6.1 Sol request; compare:

- LocAI receipt;
- OpenAI console;
- cache/runtime/tool line items.

### B. Hosted execution parity smoke
Upload a simple PDF/document to a standalone Hub job:

> “Add this short line and return a clean PDF.”

Use an execution-capable GPT/Claude worker.

Expected:

- contained sandbox;
- no repeated file-write approval spam;
- finished PDF returns as artifact;
- owner can download one coherent deliverable/package;
- receipt separates model/runtime/tool cost.

### C. Antigravity smoke
Use a text/source-code task, not PDF binary input.

Expected:

- Antigravity visibly represented as execution environment;
- underlying Gemini model shown;
- bounded token/search allowance;
- generated file returns to LocAI;
- environment compute line item shows current preview `$0` with preview note.

### D. Roundtable
Give one seat an execution task.

Expected:

- table-wide allowance remains compact;
- correct seat environment engages;
- no sidebar explosion.

### E. Interact UI
Verify:

- shared nav visual family;
- real header row;
- no title block seam;
- Gemini saved-prompt parity;
- no broken Agentic Behaviour label wrapping;
- phantom counts improved.

If DeepSeek/Z.ai/Alibaba counts remain provider-specific after source predicate fix, stop and record it; do not dig through browser storage during the release build.

---

# 20. RELEASE ACCEPTANCE CHECKLIST

## Execution authority
- [ ] One shared execution-environment authority exists.
- [ ] OpenAI Hosted Shell integrated.
- [ ] Anthropic hosted execution integrated.
- [ ] Google Antigravity integrated as environment, not model.
- [ ] Existing xAI Code Interpreter mapped to Code Execution authority.
- [ ] Canonical workspace remains LocAI-owned.
- [ ] Provider outputs import back into LocAI.

## Cost governance
- [ ] Expected / reserved / actual are distinct.
- [ ] Hosted tool/runtime rates are globally authoritative.
- [ ] Hard ceiling can bound known hosted execution.
- [ ] Unknown pricing never becomes `$0`.
- [ ] Free quota is not assumed for hard-ceiling reserve.
- [ ] xAI X Search per-item billing fixed.
- [ ] xAI provider total used when available.
- [ ] Published Pricing includes runtimes/tools/effective dates.

## Resilience
- [ ] Cost-aware failover is opt-in.
- [ ] Checkpoint preserved.
- [ ] Replacement worker gets remaining budget only.
- [ ] Unsafe/unbounded replacement pauses.

## Tool truth
- [ ] Anthropic current tool versions/Tool Search.
- [ ] Gemini Maps/Computer Use exact authority.
- [ ] xAI Attachment/Collections/MCP.
- [ ] DeepSeek direct hosted-tool copy honest.
- [ ] Kimi Web Search current.
- [ ] Current-roster audit completed without family guessing.
- [ ] Deferred Kimi/GLM/Qwen research recorded.

## Artifact Runtime II
- [ ] Binary outputs round-trip safely.
- [ ] PDF/DOCX/XLSX/PPTX/ZIP fixtures.
- [ ] Execution output can become immutable artifact revision.
- [ ] Package export remains pinned-revision correct.
- [ ] Verifier checks requested deliverable, not mere existence.

## v6.7.1 corrective closure
- [ ] Interact rows actually share LocAI nav visual language.
- [ ] Chat title/actions live in true header.
- [ ] Body faux header removed.
- [ ] Active-count predicate tightened.
- [ ] Gemini saved prompts match shared rail.
- [ ] Agentic Behaviour responsive labels fixed.
- [ ] Stale repository message replaced.
- [ ] Stable cache identity in Projects/Roundtable/Hub.
- [ ] Regional pricing handled where authoritative.

## Closure
- [ ] No paid provider calls by builder.
- [ ] Targeted tests pass.
- [ ] One full typecheck passes.
- [ ] One full deterministic test suite passes.
- [ ] One production build passes.
- [ ] Docs/release notes updated.
- [ ] Version is `6.7.2`.
- [ ] Clean package contains no `.git`, `node_modules`, `.locai`.
- [ ] Delivery ZIP is produced from exact tested tree.

---

# 21. FINAL REMINDERS TO CLOUD-SOL

1. **Do not turn execution allowance into another dollar budget.** The job ceiling is still the owner’s all-in money authority.
2. **Do not let hard ceiling mean “best effort.”** Reserve conservatively or say the capability is unbounded.
3. **Do not confuse provider runtime with canonical workspace.** LocAI owns the durable work.
4. **Do not add Antigravity to New Models.** It is an execution environment with an underlying Gemini model.
5. **Do not ask for approval every time a sandbox writes a file.** Permission belongs at consequential boundaries.
6. **Do not assume provider free quota remains.** Hard ceilings use paid list-rate bounds unless quota state is authoritative.
7. **Do not merge expected, reserved and actual cost.** Future Luna needs clean data.
8. **Do not copy provider tools by family regex.** Exact model/transport authority wins.
9. **Do not over-research Kimi/GLM/Qwen in this release.** Named research items are deliberate.
10. **Do not “fix” Interact by recoloring the existing bespoke structure.** Reuse the actual shared navigation/header language.
11. **Do not inspect owner browser storage to chase phantom counts.** Fix source-provable semantics; earmark the rest.
12. **Do not weaken Artifact Runtime verification because a provider sandbox returned a file.**
13. **Do not build a LocAI universal VM now.** Build the adapter contract so one can arrive later.
14. **Do not defer foundational 6.7 plumbing to 6.8.** This is the closure pass.

The target product behavior is simple:

> The owner asks LocAI for an outcome.  
> LocAI gives the right frontier model the right governed workbench, inside the owner’s files and budget.  
> The model works without unnecessary interruption.  
> LocAI measures the real cost, verifies the result, preserves the lineage, and hands back the finished deliverable.

That is the floor v6.7.2 is meant to establish.
