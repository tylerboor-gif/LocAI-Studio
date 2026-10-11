# v6.4.3 — Discrepancy log

Variance found during the build, classified so this reads as a record rather than
a backlog.

| Status | Meaning |
|---|---|
| ✅ **Resolved implementation variance** | Found and fixed in this release, covered by a fixture where testable. |
| 🔭 **Architectural follow-up** | Real, understood, deliberately out of scope. In `FOLLOWUPS.md`. |
| ⛔ **Open blocker** | Must be resolved before the affected capability can be claimed. |

**Phase 1: 6 resolved · 0 follow-ups · 0 blockers.**

---

### E1 · §4 — `configComplete` meant "non-empty", not "usable" ✅
Pointing the client at the mediated base exposed a v6.4.2 gap the region fixture
caught immediately: `buildProviderConnections` checked only that required fields
were non-empty, while `alibabaDeployment` also validates the workspace charset.
A malformed workspace therefore reported a **complete connection with no
deployment** — and because region gating is derived from the deployment, the
per-region availability rules silently disappeared rather than failing loudly.

*Fixed:* completeness for Alibaba now requires a resolvable deployment. Fixture
asserts a malformed workspace is not "complete".

### E2 · §4 — the mediated base changed what `compatProvider` sees ✅
`compatProvider` matched Alibaba on `maas.aliyuncs.com|dashscope`. Once the
browser calls `/alibaba-api/...` that pattern no longer matches, which would have
silently re-attributed Qwen turns to xAI in pricing and the work log — the exact
class of defect §6 exists to end.

*Fixed:* the mediated prefix is matched, the direct host retained for legacy and
diagnostics. §6's declared identity is the real repair; this is the safety net.

### E3 · §5 — the loop needed a non-message input type ✅
`DeepSeekRequest.input` was typed `DeepSeekMessageItem[]`, which is true only
for a first turn. Continuation appends the model's own `function_call` item and
our `function_call_output`, neither of which is a message.

*Fixed:* `DeepSeekInputItem` admits both, so the continuation shape is expressed
in the type rather than cast away at the call site.

### E4 · §9 — V4 Pro would have billed at Flash rates ✅
`priceFor('deepseek', model)` matched `startsWith('deepseek')` and returned the
Flash table. Adding `deepseek-v4-pro` to the selector would have under-reported
it by roughly **4.4x** with no error anywhere.

*Fixed:* `deepSeekPricingFor` resolves exactly, and an unrecognised id returns
Unknown rather than a plausible wrong number. Fixture asserts both, and that
V4 Pro costs materially more than Flash for identical usage.

### E5 · §8 — the GLM-Image 502 was undiagnosable, not disproven ✅
v6.4.2's creative transports used bare `fetch`, outside the retry policy every
incumbent chat transport already used. One HTTP 502 — the classic dropped
proxy-socket signature — was indistinguishable from a wrong request schema,
because nothing retried and the error named neither the endpoint family nor
whether a retry had happened.

*Fixed:* Z.ai creative, Alibaba submit/poll and DeepSeek Responses all route
through the existing `fetchWithGatewayRetry` (one retry, transient classes only,
never a 4xx). `describeProviderFailure` reports provider, endpoint family, HTTP
status, provider request/task id and retry state. The schema is still not
disproven — it is now falsifiable.

### E6 · §7 — six tabs had no settings rail at all ✅
v6.4.2 mounted Chat and Code for all three providers but added no rail branch,
so those tabs fell to the shell's empty note: no Model section, no system
prompt, no tools, no budget.

*Fixed:* one branch reusing the same `ChatConfigPanel` Claude and GPT use, with
`provider` driving the real tool registry, and model lists resolved through
`resolveRoster` so an uncallable model is disabled with its reason rather than
offered.

---

### E7 · §5 — the tool-round ceiling produced an empty bubble ✅
Found by the new behavioural continuation fixture, not by inspection. At the
ceiling the loop queued a "answer with what you already have" tool output and
then exited without sending it, so a model that kept requesting tools left the
user with **no text at all** — a silent failure that reads as the turn having
done nothing.

*Fixed:* hitting the ceiling now makes one final request with `tools` omitted,
so the model cannot ask again and has to reply. Its usage and cost are counted
like any other round. If it still returns nothing, the user is told the limit
was hit rather than shown an empty bubble. Fixture asserts three requests, no
tools on the settling call, and non-empty text.

### E8 · Access-scope failures were indistinguishable from unavailability ✅
Alibaba keys may carry a Custom accessible-model scope and an optional IP
whitelist, so "this model exists in this region" does not imply "this key may
call it". v6.4.3's failure text named the HTTP status but not the *class*, so a
403 read identically to a model genuinely not being offered — sending the user
to re-provision a workspace when the real fix is a key scope or an allowlist
entry.

*Fixed:* `classifyProviderFailure` separates `access-scope` (401/403) from
`availability` (404), `request` (other 4xx) and `transient`. The explanation for
an access-scope failure names the three real candidates — wrong region for the
key, Custom model scope, IP whitelist against the machine's public egress
address — and **explicitly denies the availability reading**. No key-permission
introspection was built. Regional capability truth stays documentation-derived
and is asserted unchanged by any credential outcome.

---

## Phase 2

### E9 · §17 (RC12) — the rail had four height definitions, two of them calcs ✅
The pinned rail was defined in `03-studio-chrome` (`height: 100%`),
`17-projects-foundation` (grid placement, `height: auto`), `18-v641`
(`height` **and** `max-height: calc(100vh - var(--topbar-h))`) and
`05-canvas-notes` (`position: fixed` under Welcome). Each was individually
reasonable; two of them computed a viewport height competing with the shell
grid, which v6.4.2 had already made the authority by sizing row 1 from the
measured `--topbar-h`.

The "ghost field" is the consequence, not a separate bug: when the calc and the
grid row disagreed the rail stopped short, and `.srail` was painted with the
**translucent** `--bg-panel`, so the leftover strip showed the page through it.
Gallery makes it obvious because its content is short.

*Fixed by subtraction.* The grid row is the only height; the zone takes
`height: auto` with `max-height: none`, the rail stretches as a grid child, and
`.srail-body` is the sole scroller. The pinned surface uses the opaque
`--bg-panel-strong` while the overlay rail keeps its glass, because translucency
is correct when it floats above content and wrong when it occupies a column. The
duplicate calc was **removed** from `18-v641.css` and replaced with a marker, so
the fixture that asserts its absence cannot be satisfied by adding a third
override.

### E10 · §15 — the search widget was centred against its neighbours ✅
The Gemini search region sat in normal flow between the destination chips and
the right-hand status controls, so its centre moved whenever either side changed
width — which they do, as providers connect and attention badges appear.

*Fixed:* absolutely centred against the bar itself, so neither side can shift
it, with a below-1100px fallback to flow rather than overlapping the chips.

### E11 · §10 (RC10) — one provider value served both destinations ✅
`switchGlobalDestination` resolved its provider from `activeCloudProvider`,
derived from the single global `activeSpace`. Choosing GPT in Interact therefore
moved Generate to GPT as well, and returning to Generate landed wherever
Interact had last been.

*Fixed:* `utils/destinationMemory.ts` holds `activeProvider` and
`lastPageByProvider` per destination. A Generate visit leaves Interact's memory
byte-identical, asserted by fixture. The same memory removes the two-click tax:
selecting a provider navigates to its remembered child, falling back to its
default, and only the already-active provider toggles its children. A remembered
page that no longer exists falls back rather than stranding the user on a dead id.

### E12 · E8 refinement — authentication and authorization are different fixes ✅
The first cut bucketed 401 and 403 together as `access-scope`. That sends a user
with a simply wrong key off to audit workspace Access Scope and IP allowlists,
and a user with a scope problem off to re-paste a key that was never wrong.

*Fixed:* `authentication` (401 — the credential was not accepted; replace the
key) is now distinct from `access-scope` (403 — accepted, then refused
permission; change the key's permissions). An explicit provider code outranks the
status line in either direction, because some providers return 403 for an expired
credential. Neither class touches regional model availability, asserted by fixture.

### E13 · E7 refinement — the terminal request had to be a visible call ✅
The tools-omitted settling request was priced but not otherwise distinguishable,
so a capped turn could read as an ordinary one.

*Fixed:* it is counted in `rounds`, carries its own work-log entry, shares the
turn's cancellation signal, and the receipt now reports `providerCalls`,
`continuations` and `ceilingHit`. Fixture asserts that six tool-capable rounds
plus one forced answer reports **seven** provider calls, not six — a capped turn
that read as clean would otherwise inflate first-pass rates in Lessons Learned.

### E14 · Alibaba serializer could violate four documented constraints ✅
Owner-captured first-party error-reference evidence named rules the v6.4.2
serializer had no guard for. Each is now enforced at the single place a Qwen
request is built:

- `enable_thinking` is **omitted** unless the transport actually streams — a
  control that cannot work must not appear on the wire either.
- `tool_choice` is constrained to `auto`/`none`; any other value falls back to
  `auto` rather than failing the turn.
- A function tool literally named `search` is dropped in any casing, since the
  provider rejects it and a mid-turn 400 is worse than an absent tool.
- Array-shaped content is flattened to text unless the model's profile supports
  multimodal input.
- `buildQwenToolContinuation` **builds** the continuation rather than trusting a
  caller: the assistant `tool_calls` message is preserved and each
  `tool_call_id` answered exactly once, in call order, with missing, duplicate
  and unmatched ids all refused.
- `ossResolveHeader` supplies `X-DashScope-OssResourceResolve` only when a
  temporary provider URL is used as input.

### E15 · §16.2 — a second Wan model existed but was unreachable ✅
The creative pages hard-coded one model id each, so `wan3.0-video` and
`qwen-image-3.0-pro` sat in the profile registry with no way to select them.

*Fixed:* both pages resolve their roster through `resolveRoster`, so every
registered model is offered, lifecycle travels in the label, and an ineligible
one is disabled with its reason. Z.ai keeps a single honest identity row rather
than an empty-looking rail.

### E16 · §16.5/§16.6 — three empty wells and a duplicated notice ✅
Qwen Image rendered all three reference slots up front, reading as three
*required* inputs on a page where references are optional. The video page
rendered a full-width preview notice **and** repeated the same sentence in Tips,
in two different visual languages.

*Fixed:* only the next useful slot renders, with capacity stated before submit
rather than silently truncated. Lifecycle is one compact pill beside the header,
derived from the selected model's profile so switching Prime→standard updates it.

### E17 · §13 — two pill definitions for the same control ✅
`cloudPill` (12px / 6px 10px, no weight) and `Chip` (11px / 5px 12px / weight
500) were two geometries for the same job. A model picker on a GPT page and a
model picker on an xAI page sat in the same composer row at different heights
and text sizes. Nothing was broken; it read as two products.

*Fixed at the definition, not per page.* `cloudPill`'s values are now copied from
`Chip`, so the shared control language has one definition and a change reaches
both — six pages inherit it without being touched. `cloudCount` and `cloudLabel`
extend the same pill for numeric outputs and their labels, replacing GPT Image's
raw 48px number input. Focus and hover cannot live in an inline style object, so
they are declared on `.floating-command-bar` — the real composer row, after my
first attempt guessed two class names that do not exist. No capability, option
list or workflow changed.

### E18 · §14 — the required source rendered third ✅
GPT Image Edit ordered its sources: additional-sources button, clear-additional,
mask, **then** the primary Source image, then the collection picker that fills
it, then the guidance note. The required input appeared beneath two optional
extras, and the picker that populates it was detached from the well it fills.

*Fixed by regrouping only.* The primary source and its collection picker are one
stage; optional extras follow; the mask follows those. Same controls, same
handlers, same limits (`min={1} max={10}`, `accept="image/*" multiple`), same
guidance note — asserted by fixture so the regrouping cannot quietly become a
contract change.

---

## Phase 3

### E19 · §20 (RC6) — the recommender rewarded traffic, and fed itself ✅
`score += Math.min(20, evidence.executions * 2)` ran **before** any outcome
existed. A model that had simply been used a lot outranked one never tried — and
since the top recommendation is the one most likely to be used next, the score
reinforced itself. Nothing in a raw call count says the work was any good.

*Fixed:* execution count now affects **confidence only** and is described as
"sample size, not a quality signal". Performance moves the score only where real
`ExecutionOutcome` records exist, damped by `observedConfidence(tasks)` which
rises with completed **tasks** (not calls) and saturates at ten — so one lucky
task carries about a tenth of the weight of a settled record. `outcomePerformance`
skips absent fields rather than scoring them zero, because "nobody checked" is
not "it failed". Fixtures pin all of it.

### E20 · §19 (RC7) — `recordOutcome` had no production call site ✅
It shipped in v6.4.2 and was never called, so Lessons Learned could count calls
and never tasks: completion, first-pass and verification all read Unknown.

*Fixed at genuine boundaries only.* A Lead task settles immediately; a failure
records `failed`, and a **cancellation records `abandoned`** rather than failed,
since the model did not get it wrong. Explicit human acceptance in `acceptTask`
is the only place `userAccepted` is set true. Every outcome links the executions
that task consumed, which is what makes cost-per-success meaningful across a
multi-call task. `attempts` is now tracked on the task so `firstPass` and
`repairRounds` are facts rather than guesses.

**Deliberately not emitted:** a worker result sitting at `review` gets no
outcome — the crew produced something and nobody has judged it. And no Direct
Chat turn emits one; a fixture asserts `Chat.tsx` and `senders.ts` contain no
`recordOutcome` call at all.

*Self-correction:* my first comment referenced a `rejectTask` function that does
not exist. The UI's review gate offers Accept only; a rejected result is handed
back by reopening the task. The comment now says that instead of implying a
rejection path I had not checked for.

### E21 · §21 (RC8) — the facts existed, nothing had connected them ✅
Most Models & Roles cards read "detailed profile not seeded / pricing unknown".
The v6.4.2 layer had hand-seeded three new providers, which was right for three
models and wrong as a general answer — retyping fifty cards would have created a
second database to drift.

*Fixed as a view.* `incumbentProfiles.ts` composes from registries this app
already maintains: `CHAT_MODELS` and the live provider catalogs for identity and
vision, `utils/pricing` for rates, `toolCapabilities` / `structuredOutput` /
`mcp` for capability. Seeding runs from App, keyed on the catalogs, because
GPT's and Gemini's come from live `/v1/models` fetches — a util reaching for them
at import time would capture an empty list. **Unknown still means unknown:**
context limits are not in these catalogs, so they stay absent rather than being
defaulted, and an unlisted hosted tool is `'unknown'`, not `false`.

### E22 · §22 (RC9) — image generators were offered as Reviewers ✅
One undifferentiated profile list served both the Hub role picker and the
creative pages, so GLM-Image and Wan appeared as candidates for Lead and
Reviewer. An image generator cannot review a patch; offering it is not a neutral
extra option, it is a wrong answer wearing the shape of a choice.

*Fixed by derivation, not a second list.* `modelClass` reads the profile's own
output modalities — text out is crew, image or video out is a creative service —
so a model added to either side classifies itself with nothing to tag by hand.
`resolveRoster` takes `modelClass`, the Hub role picker asks for `'crew'`, and
the creative pages ask for `'creative'`. A refused generator carries the reason
rather than vanishing from the list.

---

## Phase 4

### E23 · §19 — the Lead path synthesized a quality signal ✅
`emitTaskOutcome(jobId, task.id, 'succeeded', { firstPass: true })` forced a
clean first pass onto every Lead task, including one that had already been
retried. Completion is a fact the runner observes; first-pass is a *quality*
claim, and asserting it makes the Lessons Learned first-pass rate a statement
about the emitter rather than the work.

*Fixed:* `firstPass` is derived from `attempts` inside `emitTaskOutcome` and
**callers can no longer pass it at all** — the field was removed from the
parameter type, so the mistake is now a compile error rather than a convention.
Verification and acceptance stay absent unless their own real event occurred.

### E24 · §25 — `path.resolve` does not follow symlinks ✅
`repoRel` in `scripts/dev-local.mjs` carries the comment "including via a
symlink target, which resolve() has already followed". It has not: `resolve` is
purely lexical. A symlink inside a root pointing at `/etc` collapses to a clean
relative path and passes the `..` check.

*Fixed for the new surface, and not repeated.* The job workspace checks
containment against `realpathSync` of **both** the root and the target, and for
a file being created it realpaths the deepest existing ancestor, since a path
that does not exist cannot be resolved. Tests create real symlinks — a directory
link and a file link — and assert that read, write, delete and move through them
are all refused. The inaccurate `repoRel` comment is left untouched rather than
changed mid-release; it is recorded in `FOLLOWUPS.md`.

### E25 · §26 — a daemon script would hang a job forever ✅
"Run package script by name" is safe only if the name cannot be `dev`. A daemon
never exits, so a task running one would block its job indefinitely and leave a
server bound to a port afterwards.

*Fixed:* two explicit lists — `RUNNABLE_SCRIPTS` and `DAEMON_SCRIPTS` — rather
than a pattern, so a newly added daemon has to be considered rather than
silently admitted. A fixture asserts the two lists never overlap. The child runs
detached and a timeout kills the process **group** (`process.kill(-pid)`),
because killing the npm wrapper alone would orphan the compiler it spawned.
Output is bounded at 200k characters so a runaway build cannot exhaust memory
through captured logs, and every run is `$0` by construction.

### E26 · §27 — a cycle and a self-dependency look identical to the runner ✅
Both produce a task whose dependency never settles, so it sits in `todo` while
the job reports itself idle. Self-dependencies were already filtered when a plan
was parsed; cycles were not.

*Fixed:* `validateTaskDependencies` reports self, cycle and missing-dependency
faults at plan time, each named in the terms the user would use ("could never
start", "depend on each other in a loop"). Rather than rejecting a plan the user
has already paid for, each cycle is broken at its last edge and the removal is
logged, so the plan stays runnable and the difference from the Lead's reply is
stated. A diamond dependency is explicitly asserted to be valid, since that is
the shape a naive cycle check gets wrong.

### E27 · §28 — the verification seam had no production caller ✅
Phase 4 built `emitVerifiedOutcome` and the safe runner but wired nothing to
them, so verification rate would have stayed Unknown — the exact gap §19 was
meant to close.

*Closed with the smallest linkage.* A plan may now declare
`"verify":[{"script":"typecheck"}]` or `[{"artifact":"path"}]`. `parsePlanChecks`
accepts only the two shapes the runner can actually execute and validates script
names against the same allowlist the runner enforces, so **a plan cannot smuggle
in a command by naming it as a check** — a daemon, a shell string and a
traversing artifact path are all dropped rather than approximated. `runTaskChecks`
executes them through `runWorkspaceScript` and contained file lookup; `hub.ts`
spawns nothing itself. A task that declared no checks runs nothing and records
plain completion with **no verifier field** — silence, not a pass. No UI, no
autonomous verifier, no replanning.

**v6.4.3.1 correction:** the completion caller now applies this same seam to
ordinary worker tasks. Results are persisted on the task and reach
`ExecutionOutcome`; cancellation, timeout and unavailable scripts stay
inconclusive rather than becoming verification failures. Passed declared
artifact checks also register their exact workspace path, without generalized
artifact discovery.

### E28 · §27 — a repaired plan must reach the approval gate as the corrected graph ✅
Breaking a cycle edge made the plan runnable but changed what the Lead proposed.
Logging it was not enough: the log is read after the fact, and the user's consent
would have applied to a plan they had not seen.

*Fixed:* each removed edge is persisted on the job as a `PlanRepair` — naming the
task, the dependency removed and why — and rendered on the board among the
pre-approval banners, above the approval control, stating that the plan shown is
the corrected one. A fixture asserts it renders before the blocked-task banner,
so it cannot drift below the point of decision. LocAI may repair a malformed
graph; it may not quietly change the plan and run it.
