# v6.4.2 — Discrepancy log

Every place where the FINAL FROZEN BUILD PLAN, the provider research pack, or an
inherited v6.4/v6.4.1 comment disagreed with what the code or the provider docs
actually do. Recorded as found, during the build, with what was done about it.

## How to read this list

Most entries here are **closed**. This is a record of variance found and handled
during the build, not a defect backlog — please read the status column before
treating any line as outstanding work.

**Status classes**

| Status | Meaning | Count |
|---|---|---|
| ✅ **Resolved implementation variance** | Found during the build, fixed in this release, covered by a test where testable. Nothing outstanding. | 28 |
| 🔭 **Architectural follow-up** | Real, understood, and deliberately out of v6.4.2 scope. Recorded so it is not rediscovered. Tracked in `FOLLOWUPS.md`. | 3 |
| 📋 **Known limitation** | Checked as far as the sources allow; documented and contained, with behaviour that is safe either way. | 1 |

There is **no open blocker**. D13 — Qwen's hosted Web Search availability — had
its authorized first-party check on 2026-09-12. The sources still conflict, and
a third reading emerged that the dedicated Web Search capability page does not
list `qwen3.8-flash` among supported models at all. It is therefore closed as a
documented Known Limitation (`docs/V6_4_2_KNOWN_LIMITATIONS.md`) with
`unknown` retained, which fails every hard requirement, so behaviour is safe
whichever reading turns out to be right.

**Origin classes** — **Plan**: the plan said something the code contradicted ·
**Code**: an inherited defect the plan did not predict · **Evidence**: provider
research correction · **Tension**: two accepted requirements that pulled against
each other.

**Index**

| # | Origin | Status | Subject |
|---|---|---|---|
| D1 | Code | ✅ | Prompts chip fell back to browser defaults (`.chip` undefined) |
| D2 | Code | ✅ | Rail height and shell grid had two sources of truth |
| D3 | Code | ✅ | Locked providers were given fake children |
| D4 | Code | ✅ | Dedupe id had become the download filename |
| D5 | Code | ✅ | Projects barcode + space-less provider tint |
| D6 | Plan | ✅ | §10's consent half was already satisfied |
| D7 | Tension | ✅ | Where the Hub authority gate belongs |
| D8 | Code | ✅ | Approval queue was tab-local |
| D9 | Evidence | ✅ | Z.ai has no Vidu and no reference-to-video |
| D10 | Evidence | ✅ | Wan 3.0 already covers edit and extension |
| D11 | Evidence | ✅ | DeepSeek "AA observed price" is its own peak rate |
| D12 | Evidence | ✅ | Singapore is the most expensive Alibaba region |
| D13 | Evidence | 📋 | Qwen Web Search — checked, still conflicting, closed as Known Limitation |
| D14 | Evidence | ✅ | Alibaba availability is not uniform across regions |
| D15 | Code | 🔭 | Five parallel provider vocabularies |
| D16 | Code | 🔭 | Hub lifetime-accumulator shape |
| D17 | Evidence+Code | ✅ | Alibaba price is connection state, not model state |
| D18 | Plan | ✅ | Capability claims evidenced, not inferred |
| D19 | Code | ✅ | Hub spend would have been double-counted |
| D20 | Plan | ✅ | Unresolved region must not look like settled pricing |
| D21 | Plan | ✅ | Boolean gate must not overwrite tri-state |
| D22 | Code | ✅ | DeepSeek routes changed an existing fixture |
| D23 | Code | ✅ | Provider asset URLs are all short-lived |
| D24 | Code | 🔭 | Alibaba API host has no dev proxy entry |
| D26 | Plan | ✅ | Archiver moved onto the existing mediated CDN path |
| D27 | Plan | ✅ | DeepSeek Responses transport replaced the scaffold |
| D28 | Plan | ✅ | Asset proxy hardened to an exact-origin allowlist |
| D29 | Plan | ✅ | Adapter transport recorded apart from provider capability |
| D30 | Plan | ✅ | Eligibility centralised instead of reimplemented per picker |
| D25 | Code | ✅ | New ResultStage call site tripped a pinned count |
| D31 | Code | ✅ | New collaboration speakers could fall through to an incumbent transport |
| D32 | Code | ✅ | Shared compatible URL joining malformed Z.ai/Alibaba paths |

---

## Phase 1 — carryovers

### D1 · §8 — "No separate Prompt typography system" (Code)
The plan assumed Prompts had grown a competing typography system. It had not.
`PromptDrawer` renders `className="chip promptdrawer-chip"`, and **`.chip` is not
defined in any stylesheet** — so the button fell back to the browser's default
font family and size while sitting beside composer chips styled inline at 11px
`var(--font-sans)` / weight 500 by `components/Chip.tsx`.

*Done:* `.promptdrawer-chip` in `19-v642.css` now carries the exact values from
`Chip`, rather than a second system being removed. Nothing was "unified" because
there was never a second system — only an absent class.

### D2 · §7 — the rail had two sources of truth (Code)
v6.4.1 correctly sized the pinned rail as `calc(100vh - var(--topbar-h))`, where
`--topbar-h` is measured from the live `.topbar` by `SettingsRail`. But the shell
grid still declared `grid-template-rows: 52px 1fr` — a literal. Whenever the bar
rendered taller than 52px (wrapped chip row, larger text scale) row 2 began above
the bar's bottom edge, so the rail's head slid under the chrome and its foot
overshot the viewport by the same amount. Each half was individually correct.

*Done:* the grid row now reads `var(--topbar-h, 52px)`. One variable drives both.

### D3 · §4 — locked providers were given fake children (Code)
v6.4.1 built the consolidated nav by walking `CLOUD_PROVIDER_ORDER` and asking
`navFor(space)` for a matching section. Any provider without one still rendered a
parent row carrying a synthetic `connect:<provider>` child. Consequences:
Anthropic and Kimi appeared under **Generate** as empty creative branches, and
DeepSeek/Z.ai/Alibaba appeared in every consolidated space at once.

*Done:* new `src/utils/providerSurfaces.ts` derives membership from the actual
route tables, so a provider cannot be advertised in a space whose pages it does
not have. Providers whose pages have not landed declare intent there instead, and
render a locked parent with **no** children.

### D4 · §9 — the dedupe id had become the filename (Code)
v6.4 (A1) fixed duplicate auto-downloads by keying the claim on an immutable
`resultId`, then reused that id as the download filename. Saved work landed in
Downloads as `grok-image-9f3a21c0.png`. The plan reads this as a naming
regression; the cause is that one value was made to serve two purposes.

*Done:* `generationFilename()` in `utils/download.ts` is a separate helper
(basename + prompt slug + local date-time). The claim key is untouched, so the
A1 regression test still passes.

### D5 · §5 — Projects' indicator and space-less providers (Code)
Two separate faults behind one symptom. Projects drew a fixed five-provider
`compareSplit(['xai','gpt','gemini','kimi','anthropic'])` barcode that could not
follow the responder; and `flatTint` fell back to `SPACE_TINT.xai` for any
provider without a LocAI space — which is all three v6.4.2 arrivals, so
Generate/Interact would have tinted grey for DeepSeek, Z.ai and Alibaba.

*Done:* Projects follows `projectsResponderTint`; space-less providers use their
registered connection accent. Compare and Hub keep composites built from actual
participants.

### D6 · §10 — the consent half was already true (Plan)
§10 asks that an approved job not require per-write approval for its own Run
memory and normal notes. That was **already** the behaviour: the v5.4.1.1
exemption in `toolBridge.ts` intercepts by tool **name** before
`requestToolApproval`, so every memory command except `compact` has always run
card-free on every surface. No consent was removed, because none was being asked.

The genuine gap was the other half of §10 — nothing stopped a Hub role promoting
to Core or deleting outside its own run tier.

*Done:* an authority gate, not a write gate. See D7.

### D7 · §10 vs §3 — where the authority gate belongs (Tension)
The obvious implementation is `coreWrites: 'user-only'` on run scope in
`resolveScope`. But §3 preserves v6.4 Hub memory truth and a regression test pins
`resolveScope({kind:'run'…}).coreWrites === undefined` — v6.4 decision #3 locked
G5 to Project chats only, deliberately.

*Resolved:* consent is layered **above** the scope contract. The Hub tool runner
intercepts the three authority-elevating acts (Core promotion, deletion outside
the run tier, any claim to Accepted Fact / Decision) and queues them for the
tray. `resolveScope` is unchanged, so tightening the consent UX cannot silently
re-cut the memory read boundary. Both requirements hold and all 34 existing tests
still pass.

### D8 · §10 — the existing queue was tab-local (Code)
Repository writes already had a pending queue, but it rendered only inside the
**Board** view. A user on Team, Crew or Ledger had a top-bar attention dot with
nothing visible to act on.

*Done:* the sticky `ApprovalTray` sits under the job header, above whichever view
is open, and carries both queues. Emptying it clears the attention state.

---

## Provider evidence corrections

Carried from `V6_4_2_PROVIDER_RESEARCH.md`; repeated here so the discrepancy
record is complete in one place.

### D9 · Z.ai has no Vidu and no reference-to-video (Evidence)
The earlier brief listed "CogVideoX-3; Vidu modes" and reference-to-video. The
docs index contains no Vidu entry and the video schema accepts only
`cogvideox-3` with text-to-video, image-to-video and first/last frame. The final
plan (§27) already reflects this; recorded because it changed planned scope.

### D10 · Wan 3.0 already covers edit and extension (Evidence)
Wan 2.7 was framed as the specialist continuation/edit/reference path. Wan 3.0
handles all three via `reference_video`. Its one genuine 2.7-only capability is
`driving_audio`. Wan 2.7 is therefore a **narrower** fallback than planned —
which reduced scope rather than adding it. Wan 3.0 is additionally marked
**preview**, which belongs in Known Limitations.

### D11 · DeepSeek "AA observed price" is DeepSeek's own peak rate (Evidence)
The earlier brief recorded $0.30/$1.20 as external Artificial Analysis evidence.
Those are DeepSeek's first-party **peak** rates; off-peak is exactly half
($0.15/$0.60). Storing them as external evidence would have put a provider price
in the benchmark class and mispriced spend by 2x. The final plan (§24) corrects
this.

### D12 · Singapore is the most expensive Alibaba region, not the default (Evidence)
An earlier analysis note of mine called Singapore "the likely default", which
read as a recommendation. It is the **most expensive** of the six regions
($0.15/$0.47 against $0.113/$0.382). It is easy to land on by accident because
Alibaba's doc examples use it and the legacy `dashscope-intl` domain maps to it —
so an implementation inheriting the legacy endpoint silently pays the premium
tier. Corrected in the research pack.

### D13 · Qwen3.8 per-region Web Search matrix is contested — unresolved (Evidence)
The region tables on the `qwen3-8-flash` model page as retrieved 2026-09-11 show
Web Search supported in Beijing and Singapore and **unsupported** in Hong Kong,
Frankfurt, Tokyo and US Virginia. The user reports current first-party docs show
it **is** supported in the Global scope covering those regions. One of the two
readings is stale, or the model page is not authoritative for this capability.

*Status:* **open**. Seeds as `unknown` per §13's "unknown stays unknown", and must
be verified live against both the current model page and the dedicated Web Search
page before the Alibaba capability profile is seeded (plan §14, §17 item 1). Not
resolved by assertion in either direction.

### D14 · Alibaba availability is not uniform across regions (Evidence)
Qwen Image 3.0's current endpoint list names Singapore, Beijing, Hong Kong,
Frankfurt and Tokyo — **not** US Virginia. Wan 3.0 video does list Virginia. So
region governs model availability, not only price, and capability gating must be
per-model-per-region rather than a single Alibaba region setting.

---

## Phase 4b — provider union extension

### D15 · Five provider unions, not one (Code)
Adding a provider is not one edit. The codebase carries five parallel provider
vocabularies, each with its own union and its own `Record<union, …>` tables:
`Speaker` (Roundtable seats, Hub roles), `ProviderId` (Projects), `ProviderKey`
(tool/MCP/structured-output registries), `Provider` (model capability policy),
and `PriceProvider` (pricing). `utils/providerNames.ts` exists precisely because
these disagree, and it documents the history.

*Done:* all five extended together, which turned into exactly 17 compile errors —
every one a real table that would otherwise have silently missed the new
providers. The exhaustive `Record` types are what made this safe; a lookup keyed
on `string` would have returned `undefined` at runtime instead.

*Consequence:* the same five-way extension is a prerequisite for any future
provider, and is the reason Phase 4b came before the Generate branches.

### D16 · Hub spend table would have dropped the new providers (Code)
`hubEngine.onSpend` looked up a five-entry table of per-provider lifetime spend
accumulators. The new providers have no such accumulator, so the lookup would
have returned `undefined` and the call `table[provider](usd, …)` would have
thrown — or, had it been written defensively, silently discarded the charge.

*Done:* the table is now partial and explicit. A provider with an accumulator
uses it; one without records to the ledger instead, which is where the Hub's
per-role and per-job totals are read from, so no money is lost. A comment states
that a ninth provider must not fall through.

### D17 · Alibaba price is connection state, not model state (Evidence + Code)
Every other provider's price is derivable from the model id alone, which is the
assumption `priceFor(provider, model)` is built on. Alibaba's is not: the same
`qwen3.8-flash` bills differently by region, and region lives on the connection.

*Done:* `setAlibabaPriceRegion` publishes the resolved region from App once per
connection change, and `priceFor` reads it. With no region resolved it quotes
**Singapore — the most expensive of the six — and says so in the note**, rather
than quoting the cheaper standard tier and under-reporting the bill.

### D18 · Capability claims for new providers (Plan)
The plan expects capability profiles for the new providers. Where first-party
documentation did not confirm a capability, it is recorded as absent or `false`
rather than inferred from OpenAI-protocol compatibility:

- DeepSeek hosted tools: **only** `web_search`. Its Responses reference states
  every other built-in type is silently ignored, so an invented entry would fail
  without an error.
- Z.ai and Alibaba hosted tools: **none offered**. Alibaba's per-region web
  search matrix is contested (D13); Z.ai's is unretrieved.
- Remote MCP: `false` for all three. This registry's own history (the Gemini note
  in `utils/mcp.ts`) is that an optimistic `true` costs a build to discover.
- Structured output: `true` for Alibaba and Z.ai, both documented; **`false` for
  DeepSeek**, because its Responses reference does not state it and OpenAI
  compatibility alone is not evidence.

---

## Clarification pass + Phase 4c

### D19 · Hub spend would have been double-counted (Code — found by review)
`hub.ts` already writes the canonical Hub ledger row at the end of `roleTurn`,
with full correlation (job, role, task, project, model, note). `deps.onSpend`
exists **only** to bump each provider's lifetime accumulator, which is why every
incumbent passes `{ ledger: false }`.

My Phase 4b change added a `recordLedger` fallback in that hook for the three
providers that have no accumulator. That would have produced a **second ledger
row for the same charge** — double-counted spend and two telemetry executions
for one call, since v6.4.2 emits a `ModelExecution` from `recordLedger`.

*Done:* the hook now only bumps an accumulator when one exists, and writes
nothing otherwise. The money is already captured once, canonically; per-role and
per-job totals read from the ledger, so nothing is lost. A test asserts there is
exactly one `recordLedger({ space: 'hub'` in the engine and that the accumulator
hook contains no ledger write (comments stripped before the check, since prose
explaining an absent call is not a call).

### D20 · Unresolved Alibaba region must not look like settled pricing (Plan refinement)
Phase 4b returned the Singapore rate with `how: 'exact'` when no region was
connected. `exact` is the value every estimator in this app reads as
settlement-grade — `hubCost.rateFor` marks `assumed: p.how !== 'exact'` — so a
pre-connection guess would have rendered as a resolved figure.

*Done:* with no region resolved, pricing returns `how: 'family'` (read as
"assumed" everywhere), `matched: 'Singapore fallback'`, and a note beginning
**"Estimated"** that names Singapore as a conservative upper bound. With a region
connected it is `exact` and names the region. A callable Alibaba connection
requires a region, so settlement always has one; the fallback is estimate-only.

### D21 · A boolean tool gate must not overwrite a tri-state capability (Plan refinement)
`TOOL_CAPABILITIES`, `MCP_SUPPORT` and `STRUCTURED_SUPPORT` are booleans, so they
cannot distinguish "proven unsupported" from "not verified". Left alone, the
empty Alibaba hosted-tool list would have presented the contested Web Search
capability (D13) as **unsupported** — turning "we have not checked" into a claim.

*Done:* the two registries now answer different questions, and that is documented
at each declaration. The Model Profile's `Tri` is the capability truth; the
booleans are *operational gates* ("does LocAI render this control"). New
`capabilityState()` resolves them with the profile winning wherever it has an
opinion, and the gate consulted only when no profile exists. `capabilityLabel()`
renders three distinct outcomes — Supported / Not yet verified / Not supported /
Not offered here — and `capabilitySatisfies()` keeps `unknown` failing hard
requirements. DeepSeek structured output is the worked example: the control is
off, the capability remains `unknown`.

### D22 · DeepSeek now has routes, which changed an existing fixture (Code)
The Phase 4b fixture asserted `!locked.hasPages` for DeepSeek, which was true
only while it had no nav routes. Phase 4c gave it `deepseek-chat` and
`deepseek-code`, so the assertion became stale — it was testing an absence rather
than the contract.

*Done:* the fixture now asserts the real §4 contract — a locked provider exposes
**no children even once its routes exist** — and verifies the suppression at its
source in `StudioSidebar`. A second test checks every new route is classified by
`destinationFor`, and that DeepSeek has no `Generate` group at all (§22).

---

## Phase 4d — mounting the pages

### D23 · Every provider asset URL in this release is short-lived (Code) — ✅ resolved
Qwen Image and Wan video URLs expire in **24 hours**; GLM-Image's in 30 days.
None of the incumbent creative pages had to think about this, because xAI and
OpenAI return inline data. A Gallery entry holding one of these links would
silently empty itself overnight.

*Done:* `utils/remoteAsset.ts` converts a provider URL to bytes at the moment of
receipt, before anything is displayed or filed, and both new creative pages call
it on every result. A test asserts both pages archive and that the archiver
actually reads bytes.

### D24 · Alibaba cannot have a static dev proxy entry (Code) — 🔭 follow-up
DeepSeek and Z.ai each have one fixed host, so a `vite.config.ts` proxy entry
works exactly as Kimi's does. Alibaba's host is
`{workspaceId}.{region}.maas.aliyuncs.com`, derived from the user's connection —
there is no single target to declare, so the adapter builds an absolute URL.

*Status:* correct for the transport, but **untested against browser CORS**. If
Alibaba does not send permissive CORS headers, the fix is a path-parameterised
dev proxy, not a guessed static host. Recorded in `FOLLOWUPS.md`; it cannot be
resolved without a live call, which this build does not make.

### D25 · A new ResultStage call site tripped a pinned count (Code) — ✅ resolved
The v6.4 A1 contract asserts the exact number of `<ResultStage` call sites, so
that a new creative page cannot quietly omit the immutable `resultId` that stops
duplicate auto-downloads. Adding Qwen Image / GLM-Image made it 6, and the suite
failed on the first run.

*Done:* the new site passes `resultId` from an identity minted once at
completion, and the pinned count is updated to 6 with a comment restating why it
is pinned. The test worked exactly as intended — this is recorded as evidence
that the guard is live, not as a defect.

---

## Clarification pass 2

### D26 · Archiving must not depend on third-party CORS (Plan) — ✅ resolved
The Phase 4d archiver fetched provider CDN URLs directly from the browser. A
provider CDN promises nothing about CORS, so that would have passed every unit
test and failed on the first real generation.

It also duplicated a mechanism this app already had: `vite.config.ts` carries an
`/xai-cdn` proxy and six call sites rewrite `https://vidgen.x.ai` onto it before
fetching.

*Done:* `mediatedAssetUrl` extends that existing pattern rather than adding a
second one — new proxy entries for the Alibaba result buckets (international and
mainland) and the Z.ai asset host, with the xAI rewrite folded into the same
table. An unproxied host is still attempted, but a failure is reported as a
cross-origin block naming the host and the two files that need an entry, rather
than as a missing file. The result hostnames are documented as unconfirmed
against a live generation in Known Limitations.

### D27 · DeepSeek scaffolding replaced with the documented transport (Plan) — ✅ resolved
Phase 4d routed DeepSeek Chat and Code through the shared OpenAI-dialect
`chat/completions` path. Acceptable as scaffolding, but it advertised a contract
the wire did not honour: the Model Profile describes a stateless Responses API
with a closed input-item list, a two-entry tool allowlist, and role-restricted
images.

*Done:* `utils/deepseek.ts` serializes the documented contract — `store: false`,
system prompt in `instructions`, `input_text`/`output_text` parts, accepted item
types only, `max_output_tokens`. Tool building reuses the v6.4.1
`normalizeResponseFunctionTools` guard and adds DeepSeek's name charset and
uniqueness rules, dropping every built-in except hosted `web_search` — the API
ignores the others silently, and a silently ignored tool is worse than an absent
one. Images in system or assistant messages are dropped *and reported to the
user*, since a vanished attachment reads as the model ignoring the picture.
Provider identity, the peak/off-peak tier, cached-input rate and the work-log
name are all preserved. Z.ai and Alibaba stay on the shared dialect, which is
what both of them actually speak.

---

## Clarification pass 3 — Phase 5b

### D28 · The asset proxy had to be an allowlist, not a fetcher (Plan) — ✅ resolved
Extending `/xai-cdn` was right, but the first implementation matched hosts with
`startsWith`, which accepts `https://vidgen.x.ai.evil.test/…`. Proxying is a
capability, and a prefix match hands it to any host that can register a
lookalike subdomain.

*Done:* origins are now parsed and compared by **equality** (`parsed.origin ===
origin`), https only, credentials refused, unparseable URLs refused. The rewrite
carries path and query only — the origin comes from the proxy entry, so a
crafted URL cannot redirect the target. **Redirects get the same policy:** the
response's final `res.url` is re-checked, so an allowlisted origin cannot bounce
the fetch to an arbitrary one. Unknown hosts are still attempted directly and
reported as a named cross-origin path; the allowlist is never broadened to make
a failure go away. Five entries, enumerated, with a test asserting the count and
the lookalike refusals.

### D29 · Provider capability and adapter behaviour are different facts (Plan) — ✅ resolved
DeepSeek's Responses API does stream, so `tools.streaming: true` is correct
about the provider. But this release's adapter is one-shot, and a surface
reading `tools.streaming` would have shown cycling "Composing…" language while
nothing could arrive incrementally — promising something the transport does not
do, and making a deliberate design choice look like a stall.

*Done:* a separate `adapter: AdapterTransport` record on the profile, read
through `adapterStreams()` / `adapterCancellable()`. The provider fact is not
falsified; the adapter fact is what the UI consults. `ChatPage` gained
`streams` (defaulting to true, so no existing mount changes) which switches the
waiting label to "Waiting for the complete reply…" and renders a stated
transport note. Cancel remains available, because a one-shot request is still
abortable.

### D30 · Eligibility was about to be reimplemented three times (Plan) — ✅ resolved
Each picker already had its own partial gate: the Hub checked nothing, the
Roundtable checked "no key", Projects checked `c.ready`. Each would have needed
region and config-completeness logic added locally — a fourth, fifth and sixth
copy of a rule that `utils/providerNames.ts` exists to document the cost of.

*Done:* all four surfaces call `resolveRoster` / `providerSelectable` and render
the result. The one genuinely new shared helper is `providerIdForSpeaker`, added
to `providerNames.ts` rather than as a local map in whichever component reached
for it first. A test asserts each surface asks the resolver and that Hub and
Roundtable disable with the reason attached rather than filtering entries out.

---

## Completion pass — Phase 6

### D31 · New collaboration speakers could execute through an incumbent transport (Code) — ✅ resolved

The type and model maps included DeepSeek, Z.ai and Alibaba, but the shared Roundtable/Hub runner's
generic branch treated anything outside its explicit incumbent cases as Kimi-compatible. Direct pages
working did not protect Projects, Roundtable or Hub from this cross-provider dispatch error.

*Done:* speaker routing is exhaustive and separately testable. DeepSeek uses its Responses sender/key;
Z.ai uses its `/api/paas/v4` compatible base/key; Alibaba uses its resolved workspace base/key. Project
arms use the same provider-specific transports. Fixtures execute all three production branches with
injected zero-network senders and assert exact route identity.

### D32 · Shared compatible URL composition malformed Z.ai and Alibaba endpoints (Code) — ✅ resolved

The shared sender always appended `/v1/chat/completions`. Z.ai's configured base already ended in
`/api/paas/v4`, while Alibaba's helper already included `/v1`; one needed no extra version segment and
the other could become `/v1/v1`.

*Done:* `chatCompletionsEndpoint` joins by provider dialect: Z.ai receives
`/api/paas/v4/chat/completions`; Alibaba receives one `/compatible-mode/v1/chat/completions`. The same
production seam applies Qwen's valid-function-only guard. Exact URL and tool-shape fixtures pass.
