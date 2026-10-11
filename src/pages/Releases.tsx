import { QUALIFICATION_MANIFEST as EMBEDDED_QUALIFICATION_MANIFEST } from '../data/qualificationSummary';
import { qualificationSummaryFrom,qualificationClaimLabel } from '../utils/bench/report';
/* §22 — Releases derives its numbers from the promoted immutable manifest with
   the SAME function Test Bench and the Markdown renderer use. There is no
   second serialized summary to drift from the run it claims to describe. */
import type { QualificationManifest } from '../utils/bench/types';
import { APP_VERSION } from '../types';
import { useEffect, useState } from 'react';
// Full release history — sourced from the actual dev log
// Tags: 🐛 bug fix · ✨ enhancement · 🎨 UI/design · 🔌 API/integration
//       💡 context or lesson · ⚠️ known caveat
// 💡 and ⚠️ have been in use since the v2.x entries but were missing from this
// union, which is where several of the project's standing TS2322 warnings came
// from. Listing them is purely additive.

interface Change {
  type: '🐛' | '✨' | '🎨' | '🔌' | '💡' | '⚠️';
  text: string;
}
interface Release {
  version: string;
  date: string;
  label?: string;
  changes: Change[];
}

const RELEASES: Release[] = [
  {version:'v6.8.3.2',date:'Oct 11, 2026',label:'Current · Efficiency, economics, evidence & TAI (CANDIDATE · BLOCKED)',changes:[
    {type:'✨',text:'Adds explicit optimization and provider eligibility evidence, shared asynchronous Batch lifecycle and independent Hub Batch work for eligible models, with authorization, standard financial admission, result reconciliation and Ledger settlement covered deterministically.'},
    {type:'🎨',text:'Same-version reissue after owner visual review: TAI gets a centred universal composer under the visualization, a readable left panel with Owner evaluation folded away, the visualization without its oval enclosure, and a content-sized HUD beside Voice & Session. Independent Batch work moves into the Mission Control settings rail as one compact, collapsed section. The qualification runner now records every independent result (FAIL, UNKNOWN, NOT RUN, failure class) instead of stopping at an isolated failure, and .gitignore is hardened for a future private repository.'},
    {type:'🐛',text:'Carries the evidence-parity and Test Lab TAI stage continuation. Existing Hub/Roundtable execution remains standard unless the owner explicitly chooses eligible independent Batch work; no automatic batching or paid provider calls were used for qualification.'},
    {type:'⚠️',text:'Full deterministic qualification is recorded in the packaged report. Browser geometry, provider-live checks, owner visual acceptance, inherited open issues and live paid Batch/cache behavior remain pending. Laya is NOT qualified; Gemini Search in Compare (deferred) is GEM-01c, deferred by owner decision. CANDIDATE, not RELEASE.'},
  ]},
  {version:'v6.8.3.1',date:'Oct 11, 2026',label:'Previous · Stabilization, lifecycle closure & UI debt (CANDIDATE · OWNER-LIVE PENDING)',changes:[
    {type:'✨',text:'TAI takes the Test Lab stage as a prototype of the future home screen: unboxed orb, greeting, live status, one floating composer, and side rails for the experiment and for voice and session. Readiness is truthful (Checking, Ready, Helper building, Launcher offline, Needs xAI key) and paid Grok consent is an explicit approval row.'},
    {type:'🐛',text:'A broken speech-helper pipe or closed event stream no longer kills the local launcher. Grok credential failures name their class (launcher, broker, transport, upstream, malformed); a launcher outage is never reported as an xAI failure.'},
    {type:'🐛',text:'Decision Lab statistics belong to the selected candidate; cases that never ran are Not run, not interrupted; Laya explains when a case cannot fit its window. Laya is NOT qualified: no Laya decision-quality result exists.'},
    {type:'🐛',text:'Hub: Inspect Files, Verification and Lineage work for standalone jobs; the Task Inspector opens in view; unrun tasks are never titled Verify and repair; Needs your attention appears only when a job has stopped and needs you. Verification shows PASS, FAIL, UNVERIFIED, INVALID or NOT RUN without rewriting history.'},
    {type:'🎨',text:'Gemini Search activity sits inside its own reply on Interact, Projects and Roundtable. Research prompts show a compact receipt with exact-ID Send to Hub. Artifact cards have one primary action; Roundtable name editing is compact.'},
    {type:'⚠️',text:'Open or owner-live: Gemini Search in Compare (deferred), Tesseract recovery, estimate calibration, Hosted Shell large builds, Hub scroll owners (needs owner measurements), Apple voice and voices on the Mac, Swift 6 warnings, real Laya decisions, paid Grok. CANDIDATE, not RELEASE.'},
  ]},
  {version:'v6.8.3',date:'Oct 10, 2026',label:'Previous · TAI voice, local Governor and Radial (CANDIDATE · OWNER PENDING)',changes:[
    {type:'✨',text:'Reusable TAI session controller coordinates transcripts, audio ownership, interruption and adapter switching. Composer now lives inside TAI in Test Lab; Apple local speech uses a disclosed fixture responder.'},
    {type:'🔌',text:'Local Laya audition uses the documented 0.3.0 instructions, noul answer and indexed score rubric. Grok voice remains consented, tool-off and duration-bounded with no automatic paid reconnect.'},
    {type:'🐛',text:'Paid voice teardown persists one derived base-cost receipt in the canonical Global Ledger. Credential disclosure matches existing browser key management and the loopback ephemeral-token broker.'},
    {type:'🎨',text:'Test Lab Radial uses provider sectors, a responsive paginated glyph ring, eligible source slots and list fallback. No Gallery promotion or Generate authority.'},
    {type:'⚠️',text:'Native integrated Apple speech, corrected real Laya inference, paid Grok and owner visual acceptance remain pending. Historical Hub/live limitations are retained. No paid builder calls; see the packaged v6.8.3 qualification report.'},
  ]},
  {version:'v6.8.2.3',date:'Oct 9, 2026',label:'Previous · Stabilization, Radial and qualification drafts (BLOCKED — owner gates pending)',changes:[
    {type:'🐛',text:'Verification distinguishes invalid contracts, native file checks and unverified visual behavior. Bounded repair stays root-linked; stopped native candidates can receive explicit owner completion with exceptions while automated failures remain unchanged.'},
    {type:'🎨',text:'Roundtable retains one spending control and scopes notices to the current session. Hub keeps Advisory/Hard Stop intent, visible run controls, pinned artifact ZIP export and measured preview sizing.'},
    {type:'✨',text:'Test Lab image-first Radial exposes provider, route and source slots. Rehearsals never generate or write Gallery output. Qualification packets are visible editable drafts across Interact, Projects, Roundtable and Hub; exact unknown model facts stay Unknown.'},
    {type:'💡',text:'Financial controls were audited with a decision matrix only. No new three-way authority control. Comparable cost history requires stage-matched unrounded receipts from independent jobs.'},
    {type:'⚠️',text:'Owner geometry, wheel/touch, final Tesseract completion and live qualification remain pending. Deterministic tests do not establish live compatibility. No paid builder calls.'},
  ]},
  {version:'v6.8.2.2',date:'Oct 9, 2026',label:'Previous · Spending posture and Roundtable continuity (BLOCKED — owner gates pending)',changes:[
    {type:'🐛',text:'New Roundtables and Hub Drafts default to Advisory: one visible spend target warns and continues authorized work. Saved tables and approved jobs preserve prior hard intent. Hard Stop is explicit, persists, and Full Send cannot override it.'},
    {type:'🐛',text:'The shared broker owns spend admission. A request that cannot fit or cannot be bounded is skipped alone; eligible later seats still answer. True strict exhaustion is summarized once. Metering, unresolved charges, role wallets and execution permissions remain on.'},
    {type:'🔌',text:'Kimi sends max_completion_tokens, accepts per-choice usage when the final top-level usage is absent, and keeps canonical Search Basic/Pro/Fetch fees separate. Web and application tools share the seat activity flow. Gemini Interactions and DeepSeek Responses cap semantics were checked against first-party documentation.'},
    {type:'⚠️',text:'Deterministic qualification does not establish live compatibility. The exact request behind the owner’s c3 live billing uncertainty is unidentified. Owner Hard/Advisory continuity smokes, Pro/Fetch and original visual/Hub gates remain pending. No paid builder calls.'},
  ]},
  {version:'v6.8.2.1',date:'Oct 9, 2026',label:'Previous · Surgical corrective reissue (BLOCKED — owner checks pending)',changes:[
    {type:'🔌',text:'Kimi corrective: Search Basic, Search Pro and URL Fetch use the documented standalone Moonshot APIs through canonical capabilities, service prices, permissions and the shared spending broker. Basic is the default; Pro and Fetch are explicit choices. The retiring $web_search echo is removed.'},
    {type:'🐛',text:'Kimi tool continuations preserve reasoning and full assistant messages, reconstruct streamed arguments, match every tool response, and support mixed Web/app batches. Durable invocation records prevent duplicate paid calls and retries; lost outcomes retain bounded exposure instead of blocking later eligible Roundtable seats.'},
    {type:'💡',text:'Receipts separate search/fetch fees from model tokens and retain tool identity, invocation/outcome and price provenance. Web availability, authorization, actual use and withholding are disclosed. K3 cache writes and existing Roundtable/Hub safeguards are preserved.'},
    {type:'⚠️',text:'No paid implementation calls. Deterministic provider transports qualify the production paths; live Moonshot compatibility and the bounded owner Roundtable search smoke remain pending. Existing 16-suite evidence is preserved with affected regressions rechecked; this is not a RELEASE declaration.'},
    {type:'🐛',text:'Roundtable answers again: composer and broker share one estimate (UTF-8 byte bound of the whole request), every seat sends a real output cap in its provider\'s own field, and one refused or failed seat no longer stops the others or is forwarded to them.'},
    {type:'🐛',text:'Hub Review closes the worker lease (no late "Resume with…"), the HTML check ignores LocAI\'s own scripts, a cut-off reviewer is "not judged" instead of a failed artifact, and Review offers Accept / Review verification / Verify saved output · $0 instead of a paid Plan.'},
    {type:'✨',text:'Full Send: one job-scoped spending authorization armed in Draft and bound to the approved plan. Your job-total ceiling stays hard unless separately waived (then alert only); approved role wallets and execution allowances remain hard. Stop disarms Full Send. Provider invoices are never capped by LocAI; files, network, credentials and tools are unchanged.'},
    {type:'🎨',text:'Test Lab Radial Gallery rehearsal: drop or pick a Gallery image, see all 22 Generate routes with honest reasons, hover to open, choose a source slot, get a rehearsal receipt. Nothing is sent or written to your Gallery.'},
    {type:'✨',text:'Guided Hub Draft recommends a connected crew and explains source, output, review and spending. Safe defaults apply to new jobs; existing choices are retained and advanced setup stays editable. Execution receipts retain native shell calls/runtime/request identity and imported hashes; valid saved output reuses delivery without another model call.'},
    {type:'🐛',text:'Hosted Shell file-count refusals block without retrying or silently changing runtimes. A real offline contained npm/Vite/Three build passed with separately approved source/profile. Review recovery describes produced output and verification; inspector and preview close controls have mounted coverage. TAI distinguishes manual quality changes from adaptive recovery.'},
    {type:'⚠️',text:'Disposition BLOCKED. Hosted Shell large-build compatibility is still UNKNOWN; the contained runner is a separate approved alternative. Real iframe readability, popover geometry and Test Lab wrapping need browser proof. All owner visual/live/native smokes and real integration/Self-Build acceptance remain pending; no >85% success claim. Governor remains audition-only.'},
      {type:'⚠️',text:'Governor remains audition-only; live/native smoke remain pending; Self-Build remains unearned. Owner checks are still required before this build is accepted.'},
  ]},
  {version:'v6.8.2',date:'Oct 8, 2026',label:'Lab interactions & surface closure',changes:[
    {type:'🎨',text:'Decision Lab, Test Lab and About now use the canonical page header and shared workspace height chain. Preferences explain their consequences; Bundle experiments is a visible lifecycle action.'},
    {type:'🐛',text:'TAI recovers from canceled startup and reports first-frame, render, resize and context failures with a visible fallback and retry. Rehearsals affect the scene; Universal Composer destinations light the existing local clusters. TAI stays Test-Lab-only with no routing, tools or spend authority.'},
    {type:'✨',text:'Radial Send To uses one nested provider-to-destination interaction, canonical provider accents and the full supported Generate family. Source carry is explicit; navigation never auto-generates.'},
    {type:'🐛',text:'Decisions uses endpoint-specific input-only pricing. Roundtable has compact economics and separate Unknown-price seat and hosted-tool permissions. Documented GLM Flash rates use the shared canonical authority; unresolved exact models remain Unknown.'},
    {type:'🎨',text:'Hub Recovery uses a form-sized disclosure. Shared owner popovers shift, flip and constrain within the viewport; opening a sibling closes the prior pre-run disclosure.'},
    {type:'⚠️',text:'Governor remains audition-only. Hosted Shell fixtures prove scratch/export separation, scoped pagination and dirty-runtime retirement; real provider large-build compatibility requires owner live smoke. Owner visual and live/native smoke remain pending. Self-Build remains unearned.'},
  ]},
  {version:'v6.8.1',date:'Oct 8, 2026',label:'Previous · Evidence integrity & owner labs',changes:[
    {type:'🐛',text:'Governor evidence excludes the case itself, future rows and downstream outcomes. Capability Lens parity, bounded aggregates, integer ordinal answers and neutral seeds keep advisory decisions grounded.'},
    {type:'✨',text:'Decision Lab previews human-readable evidence with exact egress in Advanced, compact decisions, case Looks good grading and separate Evaluations. Frozen policy/capability provenance and later outcome links survive reload without rewriting inputs.'},
    {type:'✨',text:'Test Lab adds local Test Plans and image-first Radial Send To using existing Generate capabilities. Enter opens a resolved Composer destination; Shift+Enter adds a line. All destinations remain unsent.'},
    {type:'🎨',text:'TAI Companion stays a powerless Test Lab visual experiment with persistent scene, quality tiers, calm motion and fallback. About becomes a focused product guide; Lab/About/Hub shells use bounded shared glass composition.'},
    {type:'💡',text:'Governor preferences share numeric drafts that commit on blur or Enter. Superseded project docs and obsolete root Agents are preserved in the archive.'},
    {type:'🐛',text:'Corrective: OpenAI Hosted Shell now separates disposable build scratch from declared artifact export, scopes retrieval to declared outputs, paginates provider file listings, and avoids blind dirty-runtime reuse after ambiguous stateful transport failures.'},
    {type:'🐛',text:'Corrective: shared inference admission now distinguishes known model inference cost from potential/unresolved hosted-tool exposure and genuinely Unknown model pricing. Provider wire-schema differences no longer determine economic eligibility for semantically equivalent known-cost work. Roundtable shows known, Unknown-price and hosted-tool categories before you ask.'},
    {type:'⚠️',text:'Governor remains audition-only. Owner visual/light-dark/narrow and live/native smoke remain pending; Luna unknown output exposure can exceed forecasts. Self-Build remains unearned.'},
  ]},
  {version:'v6.8.0',date:'Oct 7, 2026',label:'Previous · Intelligence labs',changes:[
    {type:'🐛',text:'Hub structured JSON boundaries, host-owned verifier identity, bounded format repair and real Retry Planning preserve the completed owner-flow implementation.'},
    {type:'✨',text:'Decision Lab auditions the provider-neutral Governor protocol through Luna Decisions with exact evidence preview, typed judgments, canonical accounting and local evaluation/reload/export. Governor remains audition-only.'},
    {type:'✨',text:'Test Lab Universal Composer slash navigation opens real destinations and unsent drafts. Exact names, autocomplete and local experiment lifecycle never auto-send or auto-promote.'},
    {type:'💡',text:'How LocAI Works explains spaces, authority, privacy/egress, spend and the TAI direction. Local user/Governor preferences enforce privacy/provider/spend policy before auditions.'},
    {type:'🎨',text:'Forge/unComfy are retired from visible navigation. Code/data/settings remain preserved and saved routes open a safe notice. Ollama remains Hub-only.'},
    {type:'⚠️',text:'Owner visual/light-dark/narrow and live-provider/local-runtime smokes remain pending. Luna has no provider output cap; unknown exposure blocks by default and approved live charges can overshoot forecasts. Self-Build remains unearned.'},
  ]},
  {version:'v6.7.9.2',date:'Oct 7, 2026',label:'Previous · corrective reissue',changes:[
    {type:'🐛',text:'Corrective reissue: Revise plan now receives and atomically commits the revised goal with the complete plan bundle. Fix plan uses the canonical local Save Plan transaction; corrections affecting success criteria hand off to normal intent reconciliation.'},
    {type:'🐛',text:'Claude Projects emits hosted and client tool results into shared persisted disclosures and exports. Currency mentions no longer consume Qwen prose as inline math; spaces, punctuation, emphasis and literal code survive streamed turns.'},
    {type:'🎨',text:'Account session labels use the shared transparent surface. xAI balance metadata and explanations follow the common Account hierarchy. Pre-run disclosure pills close their siblings and shift, flip or constrain at viewport edges. Owner visual acceptance remains pending.'},
    {type:'⚠️',text:'Compatible non-force dependency cleanup applied and the resulting tree requalified. Root adm-zip and KaTeX advisories remain separate security follow-ups; no forced breaking upgrade. Version remains 6.7.9.2.'},
    {type:'🐛',text:'Hub validates task execution intent before approval. Native design/file authoring stays separate from bounded package-build egress and isolated final verification. Revise plan accepts normal intent; material manual edits use Save & reconcile to update the plan, success criteria and blind checks together.'},
    {type:'🎨',text:'The pre-run Board leads with static settled spend/headroom, compact Acceptance and Recovery disclosures, and one readiness authority. Advanced execution controls and Task Diagnostics remain secondary; routine approval blockers are not State Check contradictions.'},
    {type:'🐛',text:'One assistant Markdown document keeps one semantic parse. Interact, Projects and Roundtable share tools → sources → usage → failure evidence. Tool previews are bounded with full evidence download; provider-native Project tool events and safe per-turn activity survive reload. Failed HTTP requests without usage remain failed, while unsent seats remain skipped.'},
    {type:'✨',text:'JSON transcript export preserves normalized tool, usage/source, activity, failure and produced-file evidence. Roundtable participation counts configured seats across repeated rounds; delivery copy requires successful current-run writes, never old files or refused writes.'},
    {type:'🎨',text:'Roundtable Overview uses the Projects brief/card/row grammar with table-specific sources, Producer, recorded spend and recent sessions. Owner Hub/live and conversation/Overview light-dark smokes remain pending. Self-Build remains unearned.'},
  ]},

  {version:'v6.7.9.1',date:'Oct 6, 2026',label:'Previous · corrective reissue',changes:[
    {type:'🐛',text:'DeepSeek’s Responses rounds, continuation and terminal tool-ceiling call use the canonical durable Hub budget broker and structured economic receipts. Recovery uses already-approved seats; Revise crew returns through plan and reapproval.'},
    {type:'🎨',text:'Spend Details is an independent sibling beside the plan summary. Alibaba catalog inspection presents real discovery counts and timestamp with raw JSON collapsed. Account interiors share section, model-row, metadata and diagnostic composition.'},
    {type:'🎨',text:'Ledger separates financial comparison from request evidence, identifies the daily spend series, and gives analytics readable working space. Leaderboard View changes mapped evidence; Size changes chart and table dimensions and survives Expand / Return. Capabilities uses a compact model list and exact-model detail sheet.'},
    {type:'✨',text:'Existing durable economics, bounded recovery, acceptance contracts, source-blind verification, Runtime II typed provider replay, managed setup journals and final artifact identity are preserved.'},
    {type:'⚠️',text:'Deterministic structural and behavioral evidence is separate from owner visual acceptance, which remains pending. No builder paid or browser smokes. A0 → A1 → Self-Build remain owner checks. Broader v6.7.9.2 conversational presentation parity is outside this reissue.'},
  ]},
  {version:'v6.7.9',date:'Oct 5, 2026',label:'Hub product truth',changes:[
    {type:'🐛',text:'Typed approval blockers open the actual claim, crew, execution, verification or repair authority. Standalone has no fake claim gate. Approve & Run reaches the scheduler; diagnostics share the same blocker and recovery truth.'},
    {type:'🔌',text:'Build tasks resolve bounded dependency access from explicit requirements. Offline verification uses a separate network-off session, including read-only workers. Hosted Shell with unbounded exposure remains Unknown under owner authority.'},
    {type:'🎨',text:'Draft has independent stacks, Crew separates identity from passive facts and tools, and compact mission actions sit beside one plan/spend cluster. Job Files / Outputs is the complete durable view with one current job ZIP and Inspector revision history.'},
    {type:'🎨',text:'Accounts and Connections use the same translucent content panes while retaining provider content and saved boards. Generate has model-neutral titles, selected-model Tips that refresh after model changes, understandable controls and stable source wells. Veo uses the shared negative-prompt editor and save behavior.'},
    {type:'🔌',text:'Alibaba catalog inspection follows configured regional pagination into raw canonical discovery without qualification. Normal selectable models require exact canonical pricing; Tokyo Qwen Image 2.1 Pro is $0.035333 per image. Generate shows parameter-aware estimates rather than a generic pricing badge.'},
    {type:'✨',text:'Provider funds and actual spend are scoped append-only reconciliation evidence, separate from LocAI telemetry and settlement. Squad Capability Lens queries existing authorities. Global Ledger shows a real interactive 3D evidence constellation, accessible fallback and readable canonical table.'},
    {type:'⚠️',text:'Qualification requires actual production interactions and exact promoted/package identity. Checkpoint recovery and focused corrections remain in the audit. No paid/provider/browser/devserver calls by builder. Owner Smoke A is pending; Self-Build remains UNEARNED behind A.'},
  ]},

  {version:'v6.7.8',date:'Oct 5, 2026',label:'Previous · corrective reissue',changes:[
    {type:'🐛',text:'Corrective reissue: Gemini Antigravity bills thought tokens once through canonical settlement. Hub distinguishes known subtotal, provider actual and unresolved spend across its shared views. Approved Unknown exposure continues without a new hold or approval.'},
    {type:'🐛',text:'Recovered model economics and completion evidence follow the actual WorkerAttempt executor. Logical ownership remains intact; ambiguous legacy recovery stays Unknown and per-model success cost excludes other executors.'},
    {type:'🎨',text:'Mission navigation anchors left and job actions right. All Account boards retain the newer provider-tinted glass treatment, contents and saved arrangement. OpenAI separates Manage connection from Open OpenAI console.'},
    {type:'🐛',text:'xAI balance uses signed prepaid-credit semantics, separate from promotional credits and usage; refresh clears stale values. Qwen Max/Flash/Omni expose verified custom functions through shared gates; Omni alone exposes verified search. Frozen Qwen3.7 tool support stays Unknown, with no sibling or creative-tool bleed.'},
    {type:'🐛',text:'Hub recovery continues a complete approved worker seat. Logical task ownership stays fixed; every attempt, live lane, receipt and spend row identifies the actual executor. Catalog-only models never become workers. Extra fallback seats require explicit owner approval.'},
    {type:'🐛',text:'Incomplete output and token allowance can continue once without a false authority prompt. Expired execution runtimes are validated read-only and recreated from durable files. Account, spend and genuine confirmation holds remain distinct; unknown local defects are never mislabeled as network failures. Inspector shows safe stage/status/request and all attempts.'},
    {type:'🔌',text:'Claude uploads use legal collision-safe filenames while canonical paths and mount mappings remain intact. Node/npm jobs select a capable environment from explicit requirements. Hosted Shell keeps unbounded runtime Unknown; known dimensions settle separately and receipts remain enabled.'},
    {type:'🎨',text:'Accounts share readable translucent panes and compact honest balances; Connections fills its bounded workspace. Mission actions share compact geometry with a clear primary; Spend details joins the job status cluster. Draft middle panes form a responsive 2×2 grid. Projects and Table place options below the prompt; transcript clearance follows actual composer height.'},
    {type:'🔌',text:'Alibaba retains the existing Tokyo key/workspace and adds named local regional profiles. Modern Qwen Responses, Qwen Image 2.1 Pro and exact Wan 2.7 modes extend existing adapters. Qwen Image 3.0/Pro and Wan 3.0/Prime remain. Exact Tokyo text pricing uses frozen dated inputs; discovery-only snapshots and unsupported provider-hosted duplicates stay unqualified.'},
    {type:'✨',text:'API Consoles support safe provider-driven paging and complete expandable raw responses. Price ingestion retains source and freshness. DeepSeek, GLM and conversational Qwen share canonical family core memory from new writes; no historical memories or creative-model memories are fabricated.'},
    {type:'⚠️',text:'Permanent deterministic qualification and exact package identity are required. No paid/provider or browser/devserver calls by builder. Owner visual/live promotion remains pending; Self-Build remains UNEARNED.'},
  ]},
  {version:'v6.7.7',date:'Oct 4, 2026',label:'Previous · corrective reissue',changes:[
    {type:'🐛',text:'Corrective reissue: DeepSeek, Z.ai and Alibaba API Consoles use their existing saved provider credentials. Alibaba adds read-only GET /api/v1/models for the configured regional workspace; raw results never register or qualify models.'},
    {type:'🎨',text:'Every provider Account board uses the same translucent panes while retaining its own content and saved arrangement. Connections fills the workspace, supports the standard quiet rail and has one page title. Global widgets occur once; Core System Prompts has one Chat & Code authority plus the distinct shared surfaces. Earlier provider prompt edits remain available until you adopt the shared prompt.'},
    {type:'🐛',text:'Build Crew help now describes capability, containment and remaining spend authority under Cost-aware failover. Recovery behavior is unchanged. Corrective deterministic qualification preserves the original run and development lineage.'},
    {type:'🐛',text:'Approve one execution authority envelope. Cost-aware recovery activates directly, retries transient provisioning once and evaluates replacements against the actual task, capabilities, containment and remaining wallet. New authority pauses at a stable holdpoint; completed work, checkpoints and receipts remain visible.'},
    {type:'🔌',text:'Claude Managed Agent uses exact permission objects and environment/session contracts. Hosted Shell preserves safe provider status, error and request ID evidence. Readiness distinguishes local configuration from unverified remote access; Hosted Shell runtime can remain Unknown.'},
    {type:'🎨',text:'Mission Control places revision actions and compact spend details beside approval, uses independent Draft columns and makes retained setup and failure history reachable. Team environment hints stay small. Source controls sit in composer options; Roundtable clearance follows actual composer height.'},
    {type:'🎨',text:'Connections owns one global WidgetBoard for spend, prompts, Memory, diagnostics, maintenance and Model Sweep. Provider pages retain their own balances, spend, credentials, models, activity and API Console. Saved layouts reconcile safely; Alibaba region and credentials stay unchanged.'},
    {type:'🔌',text:'Provider-aware read-only API Consoles preserve native authentication. Supported exact xAI API rates update the canonical pricing registry with endpoint and freshness evidence; scoped prices, missing IDs and model qualification remain separate.'},
    {type:'⚠️',text:'Both Unknown approvals remain separate; known costs and telemetry stay enforced. Permanent deterministic qualification preserves development corrections. Owner visual, provider and Three.js promotion remain pending; Self-Build is UNEARNED.'},
  ]},
  {version:'v6.7.6',date:'Oct 3, 2026',label:'Previous · corrective reissue',changes:[
    {type:'🐛',text:'Corrective reissue: mounted workspace bodies no longer inflate upfront model reservations. Optional tool grants do not constrain replacements; one shared capability/containment contract excludes candidates lacking enforceable offline isolation and selects Claude Managed Agent for code builds. Settled runtime is counted once; known model usage settles separately from Unknown.'},
    {type:'🎨',text:'Per-file revision ZIP buttons are removed. Current file Open/Download and one job ZIP remain; Artifact Inspector lineage offers Download revision rN for exact pinned history. Fresh deterministic qualification preserves the original run and correction lineage; owner live promotion remains pending.'},
    {type:'🐛',text:'Execution model reservations use actual supplied input and remaining wallets rather than full context plus preset output. Wire output is budget-shaped where enforceable; genuine known over-budget still blocks. Both Unknown approvals remain separate, with receipts and unresolved exposure preserved.'},
    {type:'✨',text:'Cost-aware recovery resolves functional environment capabilities and independently recalculates each candidate. Claude Node/package work selects Managed Agent; Gemini Antigravity and durable same-task/workspace continuity are preserved.'},
    {type:'🎨',text:'Left Worker Inspector coexists with Task Inspector. Lead capability recommendations stay advice; owner pre-run tool/environment edits retain paid planning history. Setup uses a 2×2 layout and Revise setup/plan actions.'},
    {type:'🎨',text:'Projects/Table gain compact parent pills, action tooltips and composer Source mode. Advanced Files stays separate; Table session/spend stays above Home. Hub offers one job package ZIP; generic artifact export remains.'},
    {type:'🔌',text:'Available balances stay separate from ledger spend: xAI uses official total and the saved Management key, Kimi retains its international USD path, DeepSeek uses the existing key. Unsupported APIs show console-only/Unknown. No inference credentials or ACLs are changed; Alibaba billing is deferred.'},
    {type:'⚠️',text:'No paid/provider/browser smokes by builder. Owner Three.js Behold and subsequent Self-Build promotion remain pending; deterministic qualification does not earn live success.'},
  ]},
  {version:'v6.7.5',date:'Oct 3, 2026',label:'Previous',changes:[
    {type:'🎨',text:'Interact creates and selects New Chat directly from a prospective sibling. Shared workspaces show one expanded parent, compact creation and fixed conversation children; existing identities and data stay intact.'},
    {type:'🎨',text:'Project/Table titles, parent management and Home live in the page header. Active conversation actions sit beside the local title. Roundtable seat spend and total share one row; Table Home uses the existing overview cards for its brief, sessions, sources, participants, spend and recorded outputs/activity.'},
    {type:'🐛',text:'Removed the Hub fixed 8,192-token output choke point. Strict output allowance follows remaining job/role/replacement headroom, conservative input reserve and canonical exact rates, capped by known native limits. No ceiling imposes no Hub cap.'},
    {type:'✨',text:'Separate owner-approved Unknown-spend policy is available in setup and existing job settings. It preserves the approved plan and artifacts, keeps known ceilings enforced, records known dimensions and never substitutes $0 or a fabricated bound for Unknown.'},
    {type:'💡',text:'Execution-specific Unknown approval remains separate. Current Source, cache receipts, artifact/runtime authority and Stop semantics are preserved. Pause-after-work versus Kill-now is recorded as future strategy only.'},
    {type:'⚠️',text:'Permanent Bench qualification uses the frozen owner plan. No paid/provider, browser/dev-server or visual smokes; owner promotion remains pending. Self-Build remains unearned.'},
  ]},
  {version:'v6.7.4',date:'Oct 2, 2026',label:'Previous',changes:[
    {type:'🐛',text:'One exact pricing authority now feeds estimate, reservation, execution and recovery. Missing runtime/tool exposure is named; Unknown remains approval-gated and never becomes a fake $0 total.'},
    {type:'🐛',text:'Completed execution renders final text and settles usage even when local import needs attention. Duplicate output paths converge; completed-output retrieval/import retry never reruns the model.'},
    {type:'💡',text:'Turn receipts expose fresh/cached input, cache creation TTLs, output/reasoning, model/runtime/tools, known partial amounts and pending provider actual separately. Roundtable historical spend and partial Producer success stay visible.'},
    {type:'🔌',text:'Fixed the production Source 400 by separating current indexed read-only search/list/read from the repository edit bridge. Existing Source modes and current-source-over-Memory rules remain.'},
    {type:'🎨',text:'Projects and Roundtables are sidebar parents with fixed chats/sessions. Existing IDs/files/settings stay intact. Parent headers, local Home/Overview and conversation links follow hierarchy; Roundtable spend is grouped above chat.'},
    {type:'🐛',text:'Fresh Hub jobs start Standalone. Explicit Draft/Plan rollback retains paid history; stage views are navigation. Unmapped claims are actionable, tiny plans proportional, execution switches and qualified tools share existing controls.'},
    {type:'⚠️',text:'Qualification reads the frozen owner checklist rather than builder notes. No paid/provider or browser/visual smokes; owner promotion pending. Self-Build remains unearned.'},
  ]},
  { version: 'v6.7.3', date: 'Oct 2, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Enforceable serial execution reserves model steps and hosted calls. Hosted Shell stays Unknown when runtime cannot be capped; owner approval permits the run with known costs recorded separately. Timeout and inactivity are never dollar ceilings.' },
    { type: '🐛', text: 'Execution receipts preserve cache/runtime/tool dimensions and pricing confidence. Cost-aware recovery keeps completed work and prior spend, using a bounded replacement wallet within remaining job headroom.' },
    { type: '🔌', text: 'Iterative read-only LocAI Source search/list/read works on Interact, Projects and Roundtable independently of Memory. Off/Auto/Armed reach the sender. Source failure is explicit; historical Memory cannot stand in for current code.' },
    { type: '🎨', text: 'Roundtable has its own destination between Compare and Hub. Legacy links, tables, sessions, files, notes and settings survive. Search and New Models/Ticket retain their existing anchors.' },
    { type: '🎨', text: 'Fixed Interact children with animated New Chat slideout; accurate Files popovers; actual Producer execution eligibility; compact Deep Work input; hosted runtime/tool prices below model tables.' },
    { type: '⚠️', text: 'No paid/provider or browser/visual smokes. Owner promotion remains pending. Self-Build remains unearned; Runtime-II and ordinary GPT-6.1 billing remain intact.' },
  ] },
  { version: 'v6.7.2', date: 'Oct 1, 2026', label: 'Previous', changes: [
    { type: '🔌', text: 'Shared Execution settings give Hub, Projects and the Roundtable Producer a provider workbench: OpenAI Hosted Shell, current Claude Code Execution or Managed Agent, Gemini Antigravity preview, and the existing Grok Code Execution path. Ordinary Interact stays a chat.' },
    { type: '🐛', text: 'Authorized workspace copies enter native environments; returned PDF, Office, ZIP and text files are checked and saved in LocAI, with immutable revisions and downloadable artifact packages. Provider expiry and unconfirmed cancellation cannot silently recreate a workspace.' },
    { type: '🐛', text: 'Expected, reserved and settled spend remain distinct. Known bounded Search/Fetch requests can reserve under a ceiling; unbounded execution requires explicit approval. Unknown runtime/tool charges never become free or poison cost-per-success rankings.' },
    { type: '🔌', text: 'Frozen current tool wires include Claude Search/Fetch/Code/Tool Search and scoped MCP, exact Gemini Maps/Computer Use, distinct Grok Attachment/Collections search, and Kimi native-search continuations. Published Pricing includes dated runtime/service rates and unresolved fees as Unknown.' },
    { type: '✨', text: 'Cost-aware Resilience is opt-in: preserve a durable checkpoint and the existing wallet, then select a cheaper eligible replacement only when its conservative reservation fits. Otherwise pause for the owner.' },
    { type: '🎨', text: 'Interact now uses shared navigation rows and the real page header. Empty renamed chats do not count as work. Shared saved prompts, wrapping turn-budget rows and stable production cache identities close the corrective UI pass.' },
    { type: '⚠️', text: 'No paid provider calls or browser/visual smokes. Owner visual/live promotion is pending. Native best-effort limits are not hard dollar guarantees; provider/account entitlement and unreported fees remain explicit. Self-Build remains unearned; Luna/Decisions and a universal VM are future scope.' },
  ] },
  { version: 'v6.7.1', date: 'Oct 1, 2026', label: 'Previous', changes: [
    { type: '🔌', text: 'GPT-6.1 Sol is the default for new GPT work, with exact pricing, Low through Max reasoning and shared hosted-tool capabilities. Existing saved models stay unchanged. Fast/Flex/Batch prices are recorded without processing-mode controls.' },
    { type: '🐛', text: 'Cache writes, cache reads and fresh input settle separately. Hard ceilings reserve conservatively and refuse unbounded or unknown-priced requests; incomplete usage does not free unproven headroom. Request details show cache savings and spend confidence.' },
    { type: '🐛', text: 'Runtime-II verification checks capabilities used by executable files as well as benchmark and self-test obligations. Owner revisions, Lead repairs and verifier repairs have distinct provenance; owner notes stay with the artifact revision and appear in Lessons Learned.' },
    { type: '🎨', text: 'Rejected stays Rejected. Compact Accept menu, optional owner note, rejection contributors, one artifact toolbar, readiness loader and Download artifact package from immutable pinned bytes.' },
    { type: '🎨', text: 'Gemini saved prompts and Gemini/Sonnet controls share exact policies. Video references use ordinary attachments; Omni preflight sits near Generate. Tool exhaustion allows a tools-free synthesis when the spend ceiling permits.' },
    { type: '🎨', text: 'Interact counts meaningful active conversations, keeps child titles visible and moves rename/archive/delete to the selected conversation header. Empty seeds and archives do not inflate counts.' },
    { type: '⚠️', text: 'No paid or browser smokes were run. Owner visual/live promotion remains pending; Self-Build remains unearned. Luna terminology does not implement Decisions API.' },
  ] },
  { version: 'v6.7.0', date: 'Sep 30, 2026 · finalization', label: '', changes: [
    { type: '🐛', text: 'Finalization: free Model Sweep and New Models share one lifecycle. Raw listed IDs cannot enter production selectors until qualified; shutdown Gemini previews remain historical. Current Nano Banana GA, Omni 1.1 and valid Veo Preview models retain their exact prices.' },
    { type: '🐛', text: 'Hub Gemini resume now replays exact local signed envelopes with stable task/turn IDs, even after the visible tail is clipped. Generic video and PDF input reaches the chosen wire through shared inline/Files routing.' },
    { type: '🎨', text: 'Gemini Interact regains shared system presets and saved prompts, current provider-accent controls, and automatic model output limits without a Max Tokens editor. New Models guidance wraps. Omni tips explain stateful editing, temporary file egress, and usage pricing.' },
    { type: '🐛', text: 'Live estimates use exact model pricing. Dynamic aliases show Unknown until a reported exact served model can settle safely; cached usage and visible spend share the receipt’s authority. Owner visual/live smokes remain pending; this cloud build does not earn Self-Build.' },
    { type: '✨', text: 'Gemini now runs on Google’s Interactions API. One resolver decides the wire for every Gemini surface; core requests use the stable v1 route, nothing is stored on Google by default, and every request row shows exactly which wire, version and state it used. Dynamic “-latest” aliases stay on the compatibility lane and are clearly labelled.' },
    { type: '✨', text: 'Gemini 3.8 Flash is the pinned default. Thinking levels come from Google’s published per-model matrix — a control only appears where Google defines one, and temperature is no longer sent where it was removed. Signed reasoning steps now carry across turns; editing a message (or real prompt trimming) restarts that chain and says so.' },
    { type: '✨', text: 'Omni 1.1 Flash (GA) replaces the shut-down Preview, with real pricing that settles from the tokens Google returns. Plain image generation uses the same path, and Nano Banana 2 Lite gets its own Thinking control.' },
    { type: '✨', text: 'Claude Sonnet 5.5: exact contract and price. “Thinking off” uses its lowest setting (between tools); changing effort mid-conversation moves that chat to adaptive thinking with a note, and the lock survives a reload.' },
    { type: '✨', text: 'New Models now separates “Newly discovered” from “Awaiting qualification”, and explains what “integrated” means. A model that is merely listed is no longer treated as supported, and nothing is supported without a resolved price.' },
    { type: '🐛', text: 'The grounded-search popover keeps its look; Google’s required search suggestions now show with it, and the search fee is stated as quota-dependent. Model Sweep no longer reports a failed Claude list call as “all known”. Trace rows and visible spend now come from the same exact rates — no more borrowed prices.' },
    { type: '✨', text: 'Self-Build verification now tells the truth. When hidden Runtime-II verification fails it says exactly what happened — the self-test was missing, skipped, threw (with the exact error) or timed out, or which capability was never attempted versus attempted and denied (with the host’s receipt state and reason) — and the repair worker receives that specific reason instead of a generic sentence. Evidence is labelled by the runner that produced it.' },
    { type: '✨', text: '“Build LocAI from Plan” now includes UI / UX Design. A blocked job explains why Accept / Accept + Final Review / Reject / Revise are not available yet, and long Worker reports say their field scrolls and offer Open large.' },
    { type: '🐛', text: 'Sonnet 5.5’s effort lock now follows real conversation history (including a Hub worker continuing a truncated task), per model, and Hub notices go to the job log instead of the worker’s output.' },
    { type: '⚠️', text: 'Streamed search citations use an unverified wire shape — if sources show “not returned”, send me that request row. Runtime-II proofs in this build use an emulated browser (labelled as such); the real-browser Chess check is yours.' },
  ] },
  { version: 'v6.6.6.9', date: 'Sep 28, 2026 · final recovery reissue', label: 'Previous', changes: [
    { type: '🐛', text: 'Final recovery: the Chess "Move" button works. Artifacts can now run local form handlers while any real form submission or navigation stays blocked, both in your preview and in hidden verification. A new $0 test clicks through e2 → e4 → Move on the real controls.' },
    { type: '✨', text: 'Final recovery: you decide before LocAI spends on a Lead review. When an artifact passes verification, the "Needs your review" chip offers Open artifact · Accept · Accept + Final Review (cost shown first) · Reject (you say what failed) · Revise. Only a rejection you blame on the model counts against that model; Revise counts as neither pass nor fail. Standalone artifacts now show their verification correctly, and revisions are re-verified before they reach you.' },
    { type: '🐛', text: 'Final recovery: planning and closing reviews show as live work (for example "grok-4.7 · closing review · live"), never idle while spending, and Stop appears only while something can actually be stopped. The artifact viewer: Expand fills the workspace, there is one scrollbar, the artifact appears once it is ready, and it stays loaded when you switch to WBS, Timeline or Log.' },
    { type: '🐛', text: 'Final recovery: spend truth. An OpenAI request that is stopped or loses its connection mid-reply is now recorded, as a labelled estimate if the usage figures never arrived (it used to record $0, which explains the GPT-6 Sol gap). Kimi K2.7 Highspeed is $0.38 cached / $1.90 / $8.00 per 1M, as verified in your console; Batch prices are stored for K2.7 Code and K2.6 (not Highspeed); Kimi search and URL-fetch calls are charged only when they return results.' },
    { type: '✨', text: 'Final recovery: a packaged Build From Plan job has a "Download candidate ZIP" button for the exact recorded package. The New Models intro text now shows in full. The draft header has three zones: title on the left, progress centered, actions on a glass panel at the right. "Producer" is used everywhere.' },
    { type: '🐛', text: 'Corrective reissue (same version): the Chess vs Grok crash is fixed. A malformed Runtime-II manifest now fails verification clearly instead of being skipped. The worker\'s finished output and artifact snapshot are saved before anything risky runs. After an interruption, "Verify existing output · $0" re-checks the exact same artifact without calling the model again, and the paid closing review becomes your choice. Standalone jobs no longer show an impossible "Reconcile workspace".' },
    { type: '✨', text: 'Corrective reissue: in the draft stage, Discard draft, Save as preset and Create job now sit together in the header pill, which shrinks to fit; the bottom "Ready to create" bar is gone and its summary is on the Ready chip.' },
    { type: '🐛', text: 'Corrective reissue: benchmark-specific behaviour (Tablature, Odd Meter) now lives only in benchmark adapters. LocAI Source covers server/ and migrations/, follows where code is used, and each answer shows exactly which code it read. The Projects LocAI Source card fits the rail, and Roundtable\'s LocAI Source sits under Files; Send to Hub carries the real evidence.' },
    { type: '✨', text: 'Corrective reissue: Roundtable stances are cleaned up. Build Planning and Post-mortem are gone (saved rooms move to their successors); Engineering Design Sprint does root-cause analysis for incidents; each stance defines its own verdict, with a fixed chair and dissent kept; stance requirements are enforced; Panel of Experts is the explicit default. "Builder" is now "Producer", only offered to seats that can actually write files. You can also freeze an agreed outcome as a Self-Build contract.' },
    { type: '🐛', text: 'Corrective reissue: Alibaba Tokyo image (input and output images) and Wan video (input + output duration) prices; Kimi K2.7 Highspeed verified and priced the same everywhere; the shut-down Codex models are retired with their historical prices kept. Promoted memories keep their sources, freshness is checked at startup, and the New Models intro text stays inside its popover. A same-version reissue now gets a new fingerprint and a new run record, and packaging is refused unless the tree matches the new qualification.' },
    { type: '🐛', text: 'Benchmarks no longer leak into the Hub: a job gets benchmark checks only from its own chosen benchmark, never because a model wrote a benchmark name or a goal mentions "tablature" or "metronome". Chess can no longer be held to Odd Meter checks, and a podcast transcript is never judged by guitar-tab rules. Tablature gets its own Benchmark preset.' },
    { type: '✨', text: 'LocAI Source: Interact, Projects and Roundtable can read LocAI\'s own code, read-only. It is used only when your message says "LocAI" and asks about how it works, a bug or the UI (or you arm it for the conversation). Only the relevant files and lines are read, never the whole repository, and each answer shows a receipt naming the snapshot. Projects can pin specific code and prepare a subsystem map; Roundtable seats can ask for more lines.' },
    { type: '✨', text: 'Ask any thinking surface to "make a ticket for that": it drafts a Work Queue ticket with its sources, and you confirm it before anything is routed. Repair with Hub and Roundtable\'s Send to Hub now pass a structured request (objective, diagnosis, acceptance, sources, dissent) instead of transcript text; the Hub Lead still plans the work.' },
    { type: '🐛', text: 'Memory provenance: saved findings record the code snapshot they came from and are marked STALE when that code changes (accepted and stale can both be true). Current source always outranks memory. Deleting memory now removes its provenance too (old orphans are cleaned up). A run compaction that could not be written no longer deletes your run notes.' },
    { type: '✨', text: 'Test Bench: each view scrolls, the candidate selection is confirmed on screen, a started run stays visible with progress and an Open report button, and completed runs survive reload. Self-Build keeps a structured build manifest alongside the Markdown plan, and a plan that changed after review can never qualify green.' },
    { type: '🐛', text: 'New Models cards keep all text inside the card. Published Pricing adds Z.ai GLM-Image ($0.015 per image) and CogVideoX-3 ($0.2 per video) from Z.ai\'s official page; older Codex ids that OpenAI no longer lists stay Unknown, with the reason shown.' },
  ] },
  { version: 'v6.6.6.8', date: 'Sep 25, 2026', label: '', changes: [
    { type: '✨', text: 'Artifact Runtime II: artifacts can ask the LocAI host for a model (model.invoke), a web search (tool.invoke, web.search only) or a file (file.read) through window.locai. A manifest is only a request: the effective limit is what the artifact asked ∩ the host maximum ∩ what you grant (Deny · Allow once · Allow for this session). The prompt shows exactly what leaves your machine, the target, the cost estimate and the ceiling; Revoke stops further calls at once; every call leaves a receipt; results never cross into another revision, and each revision starts with fresh state and no permissions.' },
    { type: '✨', text: 'Chess vs Grok is the Runtime II benchmark: the Hub builds a chess artifact that asks Grok for Black\'s move through the host. Move legality is judged by LocAI\'s own rules engine, never the artifact\'s. Hub-built Runtime II artifacts are verified through the real bridge on a $0 stub host.' },
    { type: '🐛', text: 'Pricing truth: one registry of every exact rate LocAI stores (OpenAI audio + image tokens, xAI Imagine image/video, Qwen regions and more), so Published Pricing no longer says Unknown for prices LocAI already charges against. Fixed aliases use their target\'s price; rolling aliases are Unknown by design. A missing-price report lists the real gaps.' },
    { type: '🐛', text: 'Estimates say what they know: "Known subtotal + unresolved audio usage" instead of "rate unknown"; ranges from ≥5 comparable local tasks are labelled local observed history; a prefix/family rate is never shown as a model\'s exact price. Gemini no longer counts base64 audio as text tokens, and a spend-limit block is never retried or reported as a network failure.' },
    { type: '✨', text: 'Test Bench: Run says exactly what is missing, the suites list scrolls, the page explains its inputs, and the Build contract takes a primary plan plus ordered corrective addenda (each hashed, overrides recorded).' },
    { type: '🐛', text: 'Ledger and Squad navigation now sits in the page header beside the title (no second bar in the page); the New Models popover always stays above workspace headers; New Models cards keep long ids inside their card; the Leaderboard evidence map has a Compact / Standard / Expanded size.' },
  ] },
  { version: 'v6.6.6.7', date: 'Sep 24, 2026', label: '', changes: [
    { type: '🐛', text: 'Corrective reissue (same version): Grok 4.7 planning requests its native JSON schema; Return to Plan opens an unsaved revision and clears the active approval identity. Squad and Ledger use one compact pinned local header; New Models actions stay within the popover.' },
    { type: '🎨', text: 'Leaderboard marks have bounded typography and a compact selectable legend instead of overlapping model names. Published Pricing displays only exact-id rates, shows Unknown for unmatched models, and expands details in place.' },
    { type: '🐛', text: 'Owner smoke repairs: New Models overflow, resolved Work Queue selection/counts, sticky Squad/Ledger navigation, editable canonical tickets and truthful staged repository selection.' },
    { type: '✨', text: 'Supported catalog models reconcile out of New; Return to plan records the owner\'s rejected review and preserves prior run evidence; crew defaults are explicit and cost affects no-evidence decisions.' },
    { type: '🔌', text: 'Hub planning uses native JSON mode for qualified pinned Gemini models and deterministic near-JSON recovery before any owner-requested paid retry.' },
    { type: '🎨', text: 'Leaderboard plots labeled evidence with detail; Published Pricing resolves exact model rates and has search/detail; repository qualification summarizes recommended scripts.' },
    { type: '🐛', text: 'Roundtable notes use their session scope, model-created notes retain provenance, seats show exact published prices, Qwen Web stays Unknown until qualified, and provider tool execution has structured receipts. DeepSeek control markup stays in diagnostics instead of conversation prose.' },
  ] },
  { version: 'v6.6.6.6', date: 'Sep 24, 2026', label: '', changes: [
    { type: '🐛', text: 'Corrective reissue (same version): stored model discovery no longer recurses through the display roster and crashes the application root. Sora 2 / Sora 2 Pro have durable retired tombstones; Gemini source metadata names its exact, date-aware resolver; stale artifact revisions return the structured revision-not-authorized denial.' },
    { type: '🐛', text: 'Tablature repair targets the cause: a preamble-only audio reply no longer settles, and a writer that failed for lack of evidence repairs its empty upstream instead of retrying itself. Repaired inputs invalidate stale downstream checkpoints; the writer reruns once as a fresh attempt and rewrites the same tablature.md with its lineage intact.' },
    { type: '✨', text: 'Test Bench is permanent: one engine, 16 named suites and a small release manifest replace per-version test piles. Full Release now really runs every blocking suite (it silently ran only version/typecheck/build before); an empty suite is UNQUALIFIED. $0 Benchmark canaries (website, behold, tablature) drive the real Hub with only model output substituted, and assert zero provider calls.' },
    { type: '✨', text: 'Benchmarks are first-class: behold, odd-meter and Tiny Stateful Website are labelled Benchmark presets generated from one canonical contract; Parity audit, Button honesty and Path check became Test Bench suites; Changelog + digest and the project smoke preset were retired.' },
    { type: '🐛', text: 'Model lifecycle: xAI discovery now authenticates; every raw id is reconciled as supported, alias, deprecated, retired (durable tombstone), ignored or new, so the "74 new models" backlog collapses to what is genuinely new. New image/video/audio/realtime models alert without becoming Hub candidates.' },
    { type: '🐛', text: 'Pricing truth: one exact-rate resolver. Grok 4.7 >200K output is now $12 (was under-billed at $6) and it has no text output limit; GPT-6 Sol/Luna 272K boundary; Opus 5.5 Fast Mode $8/$40 on the wire (speed + beta header); Fast+Batch is never inferred. Every published Gemini rate, including the Dec 31 → Jan 1 Flash change, image per-resolution and Veo per-second prices; coverage is shown separately from freshness.' },
    { type: '✨', text: 'Mission Control: Stop appears only for work that can actually be stopped; finished jobs read Complete or Ended with failures, never Paused; owner stops keep their provenance; one context popover at a time; the timeline starts at Lead planning; the Build Crew never says "Working" on a settled job; the artifact view has a proper header row.' },
    { type: '✨', text: 'Work Queue: one action bar, one router grouped by purpose, and Resolve ticket with fixed-in version, regression ID and receipt. Discard draft works from the first composer screen and never after a provider attempt; Standalone jobs show no Project files as selected; each crew seat says why its model is there.' },
    { type: '✨', text: 'Closing reviews inspect the immutable bytes of the exact revision with the verifier contract; harmless creative additions are notes, not defects, and a repair revises the same artifact (r1 stays available). Ledger/Squad navigation is sticky, Leaderboard and Published Pricing gain chart views over the same rows, and the Sources cards have a clearer, need-driven action.' },
    { type: '🔌', text: 'Artifact Runtime II substrate: capabilities are enabled, reserved (model.invoke, tool.invoke, file.read — declaring them never activates them) or unknown, with structured denials and a request/receipt envelope. No model or tool invocation from artifacts yet.' },
  ] },
  { version: 'v6.6.6.5', date: 'Sep 23, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Tablature closure: an audio listening/analysis task that writes no files no longer inherits the tablature.md obligation, so GPT-Audio stays on listening. Only the writer and correction tasks own the file; a stray file check the Lead attaches to a listening task moves to the writer and is disclosed before approval. Proof-listen still receives the current file plus the clip, and corrections revise the same file.' },
    { type: '✨', text: 'First-class exact contracts for Claude Opus 5.5 (always-on adaptive thinking, default effort medium, $4/$20, 0.05× cache reads, 1M/128K), GPT-6 Sol ($2/$10) and GPT-6 Luna ($0.10/$0.50) (effort none…max, default medium, 1.05M/128K, Fast mode 2×), and Grok 4.7 ($2/$6, 500K, effort low…xhigh, default high). Each fact carries its official source; anything unconfirmed stays Unknown.' },
    { type: '✨', text: 'New-model lifecycle: provider raw model lists are read before LocAI curation (OpenAI, Anthropic, Gemini, Kimi, and a new xAI path). New ids light a New models pill beside ＋ Ticket; Learn & Integrate creates one portable Qualification Packet (exact-id facts only, Unknowns listed) and hands it to Interact, a Project, Roundtable or the Hub (new Model Integration preset). Nothing changes production support until qualified.' },
    { type: '🐛', text: 'Published Pricing: provider and status filters work, rows update when live catalogs load, the four new models and Codex show their exact rates, and Unknown stays Unknown. Gemini audio estimates stay Unknown with a stated reason (no per-model rate is published). Sources & Freshness cards have one primary action (Mark re-checked) and an Official page link.' },
    { type: '✨', text: 'Mission Control: the Lead planning glow is no longer clipped, drafts use the same compact header-row lifecycle as jobs (the old full-width draft strip is gone), and the approval summary is a compact popup pill on the left with actions fixed on the right. Crew cards no longer show a duplicate "Default · X" segment. The waveform picker highlights the selected interval.' },
    { type: '🐛', text: 'Package fingerprints use one canonical file order everywhere (packager, ZIP, Test Bench, contained workspaces), fixing the ordering bug properly. Legacy test suites before v6.6.6.4 are archived; the Test Bench runs the current suites one case per gate.' },
  ] },
  { version: 'v6.6.6.4', date: 'Sep 22, 2026', label: '', changes: [
    { type: '✨', text: 'Mission Control composition: job identity, one live state chip and compact Draft → Complete stages sit beside the Mission Control heading above the unchanged spend scoreboard. Team/Board/Crew/Ledger and every action stay fixed top-right on the backdrop. The full-width grey bands are gone; each is a compact glass chip whose popover keeps the same information and actions (blocked, plan edited, plan corrections, review required, state check, attention). The Lead card shows Planning.' },
    { type: '🐛', text: 'Parallel execution truth: one live record per active task, not one slot per job. Finishing one task no longer blanks the header while another bills; live burn stays live until the last request ends. Active tasks lift on the plan flow and swimlanes; queued recovery is dashed and never animated; blocked tasks can never look busy.' },
    { type: '🐛', text: 'Closing review is its own authority. A failed review shows Review required — never Stopped — queues one bounded repair carrying the Lead\'s defects under the existing approval, and re-reviews. Accepting anyway requires a written reason and keeps the review. Repairs no longer mark an approved plan stale.' },
    { type: '✨', text: 'One canonical model contract with first-class Unknown and per-fact provenance, and a census over every selectable model on every surface (64; grows with registered catalogs, live catalogs and planned models). Registry defaults are no longer reported as facts. Per-role model controls (effort, thinking, temperature) render from each exact model and reach the production sender; unsupported settings are dropped with a reason and receipted.' },
    { type: '✨', text: 'Planner capability discipline: each task\'s audio, write, tool and structured-output needs are checked against its worker before approval; unfit blocks, unproven is disclosed, reassignments are shown as requested → substituted → reason. Tablature separates listening from writing: the audio model transcribes, any proven text writer writes tablature.md, proof-listen reads the current file, corrections edit the same file with hash lineage.' },
    { type: '🐛', text: 'Deliverables are a typed contract (path, shape, output authority) with a shape registry; the owing task must write its file; repairs inherit the whole obligation and may write only the owed file. Standalone jobs can now write files at all. The old reply-to-file shortcut is removed.' },
    { type: '✨', text: 'Artifact Runtime II website preview: a Hub-built Standalone or Project site becomes an exact pinned artifact revision, opens in the same sandbox (scripts only, no network), keeps local state per revision, and starts clean on a new revision. No deployment. New preset: Tiny stateful website (Artifact Runtime II smoke).' },
    { type: '✨', text: 'Global Ledger: Leaderboard (scoped, every dimension visible, performance × confidence, small samples labelled provisional, a hard-need eligibility column that evidence cannot override) and Published Pricing (official source, as-of, computed freshness, audited re-check, units never mixed, Unknown never $0, recorded price changes). Live refresh 22 Sep 2026: gpt-5.3-codex corrected from Unknown to $1.75/$14 with its change recorded.' },
    { type: '🐛', text: 'Clear draft for never-run drafts only; an explicit New job discards an unsubmitted handoff so Self-Heal or repository intent cannot leak into the next job. Test Bench evidence is earned by mechanism: a check that inspects source text is recorded as source-static and can never satisfy a behavioural claim.' },
    { type: '⚠️', text: 'Owner smokes (visual layout in light/dark, Tablature, Self-Heal, website preview, Self-Build canary) are in docs/V6_6_6_4_OWNER_SMOKE.md. The builder made no paid provider call and ran no browser.' },
    { type: '🐛', text: 'Reissue (owner smoke): repair bookkeeping. A repair now starts having produced nothing; its read/write scope says what it may touch, and only a real write_file / edit_file records a produced file. A no-op or prose repair can no longer satisfy an owed file that already existed, and it never mints a new artifact revision.' },
    { type: '🐛', text: 'Reissue (owner smoke): Mission Control. Per-crew spend lanes are visible again (a long active-workers label had squeezed them out; the aggregate scoreboard is unchanged). The header reads Job title → Standalone → state. The redundant Capabilities / controls row is gone from crew cards. Lead planning uses a dedicated colour on the header chip, the Lead card and the Lead lane, with a static strong state under reduced motion. Live plan-flow tasks now grow and lift visibly (they were being clipped); queued and blocked tasks never look active.' },
    { type: '🐛', text: 'Reissue (owner smoke): Global Ledger containment. Every Leaderboard and Published Pricing section sits on a Ledger glass pane; pricing source cards no longer overflow or collide, long notes clamp with a “more” toggle, and image/video/audio services are a contained table with their billing units.' },
  ] },
  { version: 'v6.6.6.3', date: 'Sep 22, 2026', label: '', changes: [
    { type: '🐛', text: 'Hub execution truth now distinguishes selected, queued, dispatching and running work. Active provider/model/task identity drives the header and live burn display; idle is honestly $0/min, Stop clears active burn, and Resume with… queues without inventing a provider start.' },
    { type: '🐛', text: 'Spend-ceiling recovery edits execution policy in place without staling an unchanged approved plan. Recovery workers remain visible, planner and generated repairs are capability-checked before approval/dispatch, and closing review can block completion.' },
    { type: '🐛', text: 'Tablature output must be substantive, Standalone artifacts have one durable job-owned registry, Self-Heal handoff survives navigation, and Self-Build receipts preserve starting and target versions independently with canonical package diff totals.' },
    { type: '✨', text: 'Controlled Artifact II Slice 0 adds a versioned, declared-capability bridge for bounded local state.read/state.write only. State is JSON-bounded, revision-scoped and durably stored; undeclared or wrong-window messages fail closed while sandbox and network-denying CSP remain unchanged.' },
    { type: '⚠️', text: 'Owner smokes remain the live Tablature, Self-Build and Self-Heal judgments in docs/V6_6_6_3_OWNER_SMOKE.md. Builder qualification is deterministic and makes no provider call or browser smoke.' },
  ] },
  { version: 'v6.6.6.2', date: 'Sep 20, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Hub lifecycle truth: Standalone persists through remount/reload and repeated Project transitions; Return to Plan is a real revision; Stop/Reopen clears consent; blocked dependencies cannot advertise Run; blocker actions and Manage presets navigate through explicit authorities.' },
    { type: '🐛', text: 'Tablature economics use semantic audio units instead of base64 size, label GPT-Audio duration conversion as a conservative preflight assumption, settle actual provider audio usage once, and classify spend-policy refusals before transport recovery.' },
    { type: '✨', text: 'Self-Building means repository plus external Build Plan. The Build LocAI from Plan preset stages the registered self root into a contained workspace, requires the plan, and expects qualification/package handback. Runtime-owned .locai staging is outside Vite watch without hiding real source edits.' },
    { type: '✨', text: 'Self-Healing means bounded Work Queue repair. Repair with Hub has a distinct route identity, opens an editable Repair Bundle, requires mapped work for every selected ticket, and advances or resolves only tickets with passed mapped-task evidence.' },
    { type: '🐛', text: 'Job presets are portable: one allowlist strips audio bytes, plan receipts, source snapshots, IDs and other instance state on save/migration. Current Self-Build/Self-Heal presets replace stale live-repository presets; the editor supports job-workspace output and workflow requirements.' },
    { type: '🐛', text: 'Owner-smoke correction: selected audio clips persist in the generic job workspace without requiring a repository code job. Start Over keeps inputs visibly, and retained repository identity has an explicit Remove Repository conversion.' },
    { type: '🐛', text: 'Owner-smoke reissue: GPT-Audio eligibility is checked against each turn payload, both Tablature listening/drafting turns receive the selected clip, text-only work routes away before dispatch, and only the drafting task owns tablature.md. Job-level Stop now preserves blocked evidence while silencing active attention until Reopen; Archive remains separate.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_6_2_OWNER_SMOKE.md. No browser or paid provider smoke was run by the builder; the three owner workflows remain explicitly owner-resolved claims.' },
  ] },
  { version: 'v6.6.6.1', date: 'Sep 20, 2026', label: 'Previous', changes: [
    { type: '✨', text: 'Bootstrap Closure. The build plan is the machine claim authority: its fenced appendix is parsed deterministically, frozen with its SHA into a Plan Receipt, and a Build Input Receipt binds source + plan + claim manifest at approval. Evidence comes from executed assertions, never from case metadata; seven integrity gates; a partial profile is never a RELEASE.' },
    { type: '🐛', text: 'Planner Output Contract: the paid Lead reply and its receipt survive every failure path; schema validation before any state transition; priced owner-only Retry planning; strict JSON + deterministic recovery because the Hub transport carries no schema field. Unknown-role substitution is structural and visible.' },
    { type: '✨', text: 'Build From Plan is a first-class Hub input with claim→task coverage gating approval. A Build From Plan job completes only when qualified and packaged: Qualify candidate → Send to Hub for Fix or Write candidate package. Test Bench takes arbitrary candidates, tracks run lifecycle, and offers Send to Hub for Fix / Mark as Baseline Candidate.' },
    { type: '🎨', text: 'Audio Clip Source: waveform, playback, scrub, handles, Play Selection stops at end; injected-decoder materialization writes a real hashed WAV into the contained workspace; one preflight enforces 30s–3m and the proven worker/transport before fetch. GPT-Audio-1.5 lives in the Hub/Squad catalog with a zero-fetch Responses guard. Build Crew master never rewrites children; Standalone is an explicit durable job identity.' },
    { type: '🐛', text: 'Finalization pass: Send to Hub for Fix now carries the structured repair packet, the frozen build plan and the failed candidate lineage instead of a prose goal. Baseline Candidates are durable with an explicit Accept as Baseline. The audio CDA fallback is a real request/approve/acquire path driven through the decoder packages own published API, with the cut performed in the contained workspace; a repair of an externally staged candidate is built from the exact qualified file; the accepted baseline is selectable in New Run; Squad can evaluate an audio-input task. GPT-Audio-1.5 has a registered profile so Squad and the Planner can see which workers accept audio. The release package is built and fingerprint-verified against the promoted manifest, and refuses delivery on any difference.' },
    { type: '🎨', text: 'Pre-smoke audit pass: Standalone job identity is read from the durable draft so an explicit selection cannot fall back to Project #1; Build Crew preference rows align on one grid; audio uses Preview Selection with compact Start/Stop fields instead of full-width sliders; the Test Bench report is structural glass over the backdrop with full-height internal scrolling and self-explaining tooltips instead of a white slab; repair planning is blocked until the failed candidate and its frozen plan are actually bound; baseline freezing verifies the nominated SHA before archiving; registered repository root ids travel end to end; baseline freezing of a current-tree candidate no longer requires a release manifest; and the Test Bench report fills the page with internal scrolling behind a floating glass action cluster instead of a page-width toolbar slab.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_6_1_OWNER_SMOKE.md — Test Bench aesthetics and real browser MP3/AAC decode. The paid guitar canary is optional and last. No paid provider calls were made by the builder. Qualification: RELEASE with 44/44 claims accounted; the exact run id, gate and counts are derived from the promoted manifest above.' },
  ] },
  { version: 'v6.6.6', date: 'Sep 19, 2026', label: 'Superseded', changes: [
    { type: '🐛', text: 'Corrective reissue, still v6.6.6. The first v6.6.6 qualification passed helper-oriented cases while production wires were missing. That immutable run is retained and explicitly superseded; this release is graded against the corrective plan with claim-specific production evidence.' },
    { type: '🎨', text: 'Projects now mounts bounded navigation in the real workspace: one current conversation, an on-demand sibling picker, visible New chat and truthful N/50 state. Existing Project storage and caps are unchanged.' },
    { type: '✨', text: 'Test Bench New Run works in-product. Baseline ZIP and Build Plan use staged file cards with name, size and hash; profiles configure executable lanes; the loopback launcher invokes the canonical runner with network/provider canaries off.' },
    { type: '✨', text: 'Qualification authority is manifest-contained and fail-closed: immutable run ID, full input identities, hashed corrective plan, plan coverage and release/checkpoint level render the same JSON, Markdown, Test Bench report and Releases summary.' },
    { type: '✨', text: 'Repository intake no longer mutates Output. A staged ZIP or prepared source gives the created job durable contained-workspace identity and activates its code-job tools; the original remains untouched.' },
    { type: '🔌', text: 'Controlled Dependency Access now has a real npm-only launcher seam: exact pinned package, fixed npm registry, separate matching approval, install scripts disabled, bounded acquisition and a persisted hash/byte receipt. Offline remains the default.' },
    { type: '✨', text: 'Mission Control now mounts Audio Clip Source. The original bytes remain canonical; a selected PCM WAV range is deterministically materialized into derived payload bytes with exact range/path provenance. Failure refuses instead of silently sending the full file.' },
    { type: '🔌', text: 'Audio delivery is explicit per task and proven through the real Hub worker assembly. Exact current Gemini workers receive native inline audio; exactly GPT-Audio-1.5 is added to Hub/Squad and stays on Chat Completions with hosted tools disabled. No hidden model substitution.' },
    { type: '🔌', text: 'Interact, Projects and Roundtable now join provider executions to one normalized success, failure or abandonment outcome at their actual settlement points. Quality evidence remains separate from spend.' },
    { type: '✨', text: 'A scoped guitar/audio task produces a real tablature.md artifact with source filename, selected range, materialized path and worker lineage. Whether a paid provider understood the music remains the owner canary, not a machine claim.' },
    { type: '⚠️', text: 'Builder verification is deterministic and $0: no browser, owner machine or provider call. Local folder intake, Gemini Interactions/shared streaming and musical-accuracy certification remain explicit corrective-plan deferments. Owner sequence: docs/V6_6_6_OWNER_SMOKE.md.' },
  ] },
  { version: 'v6.6.5.3', date: 'Sep 19, 2026', label: 'Previous', changes: [
    { type: '🎨', text: 'Interact sidebar geometry is now provider, current conversation title, and + New Chat — the leftover generic Chat row is gone. The picker is glass, not a black slab.' },
    { type: '🎨', text: 'Image settings sit in the composer utility strip as Image: Auto ▾. Ticket diagnosis is a compact glass card instead of a dark cost slab. Hub file chips use the same selected/unselected language.' },
    { type: '🐛', text: 'The everyday topbar Ticket route now delivers diagnosis policy to the destination conversation. It used to only seed text, so Memory and Code Interpreter from the open chat still ran.' },
    { type: '🐛', text: 'The diagnosis spend ceiling, model, and tool policy now govern the whole tool chain for that turn, then clear. The conversation model and tools stay as they were.' },
    { type: '✨', text: 'Releases shows a Qualification summary for this build. The full machine manifest lives in docs/qualification/ — the Test Bench tab is still v6.6.6.' },
    { type: '⚠️', text: 'Gemini modernization remains deferred. Owner smokes: docs/V6_6_5_3_OWNER_SMOKE.md. No paid builder calls.' },
  ] },
  { version: 'v6.6.5.2', date: 'Sep 19, 2026', label: 'Previous', changes: [
    { type: '🎨', text: 'The sidebar now shows the current conversation under each provider, not every sibling slot. Switch through a compact picker (active chats first, archived in a collapsed section). The provider count is active chats only — never 3/5, never a cap. + New Chat is a prospective sibling on desktop and a persistent + on touch. Coding is still a mode, not a nav item.' },
    { type: '🎨', text: 'Image settings moved out of the primary composer row into a compact non-wrapping summary such as Image: Auto · Refs 2 · Partials 3 · Mask, with a drawer for the rest. Chat/Coding and source chips got a stronger selected state so they stop disappearing into the honeycomb.' },
    { type: '🐛', text: 'GPT image Edit/Mask/Partials/Refs now go on the actual Responses request. The last release built those options and then sent a bare image_generation tool. Lineage now records what was submitted, not what the panel intended.' },
    { type: '🐛', text: 'Ticket diagnosis no longer inherits the destination chat\'s tools. Memory and Code Interpreter stay off for that turn unless you enable them on the ticket, and an explicit diagnosis model is chosen without changing the conversation\'s normal model afterwards.' },
    { type: '🐛', text: 'DeepSeek no longer offers or sends hosted web_search. The docs say OpenAI-style built-ins are ignored; sending them looked like a feature and did nothing.' },
    { type: '🔌', text: 'Qwen Web Search is enable_search on the chat path LocAI already uses. Z.ai Web Search is the documented web_search tool on chat/completions. Qwen File Search and Z.ai remote MCP are deferred with reasons — they need stores or transports LocAI does not have.' },
    { type: '⚠️', text: 'Gemini streaming and Interactions remain deferred. Owner smokes: docs/V6_6_5_2_OWNER_SMOKE.md. No paid provider calls were made by the builder.' },
  ] },
  { version: 'v6.6.5.1', date: 'Sep 18, 2026', label: 'Previous', changes: [
    { type: '🎨', text: 'Your conversations now live in the sidebar, under the provider they belong to, instead of as a row of faint pills in the page. Selecting one switches to that exact conversation; rename, archive and delete are on the conversation itself. Hover or tab to the list and a dashed “New chat” slides in beneath it — ignore it and it retracts, click it and it becomes a real conversation.' },
    { type: '🎨', text: 'The Chat/Coding switch is a proper segmented control: the selected mode has a real fill, border and weight, and the inactive one stays readable rather than looking disabled. Selected conversations and source chips got the same treatment.' },
    { type: '✨', text: 'There is one way to start a conversation, and it always begins in Chat — even when the conversation beside it is in Coding. Coding remains a mode you switch on, never a second kind of conversation.' },
    { type: '✨', text: 'The Code presets came back. Engineer, Reviewer, Debugger, Architect, Refactor and Concise now appear when a conversation is switched to Coding, using the original prompts from the old GPT Code tab rather than anything rewritten.' },
    { type: '🎨', text: 'Project and Roundtable files are selectable chips in Hub, in one shared style. Each chip is the actual file record, so what you can see selected and what the job actually reads are the same set.' },
    { type: '🐛', text: 'A ticket draft no longer disappears. Starting one, switching conversation or provider, closing the sheet and coming back used to wipe everything you had typed — the draft was owned by the component showing it. It now survives navigation and a reload, attachments included, and clears only when you create the ticket or explicitly discard it.' },
    { type: '✨', text: 'Before a diagnosis spends anything, you can see what it will do: the model, an estimated input size and base cost, which images are included, whether repository evidence is attached, what stays local, which tools are on, and a spend ceiling you can change. Opening that preview calls nothing. If nothing is selected for it to read, it stops and says so instead of paying for a guess.' },
    { type: '✨', text: 'Diagnosis has its own budget rather than inheriting whatever tools you left on in a chat. Memory and Code Interpreter are off by default, tool rounds are capped, and a cheaper model is recommended visibly — never substituted behind your back.' },
    { type: '✨', text: 'GPT image generation and editing is now actually reachable in a conversation: Auto/New/Edit, reference images, masked inpainting using the same brush as Forge, and up to three unfinished previews while it renders. Previews are labelled and never saved. Each image keeps a local record of how it was made, so the edit chain stays correct even with nothing from the provider.' },
    { type: '🐛', text: 'Masks are now sent in the format the image API actually reads. The brush exports a black-and-white mask for the local backends; OpenAI reads transparency. Sending the first as the second would have been a fully opaque mask with nothing to edit — the turn would have come back looking like it ignored you.' },
    { type: '🐛', text: 'DeepSeek no longer claims to stream. The streaming parser existed but nothing ever called it — every DeepSeek turn arrives in one block, and the app now says so instead of implying otherwise.' },
    { type: '⚠️', text: 'Gemini streaming and the Gemini Interactions migration remain deliberately deferred: both need changes to the request path every provider shares. Owner smokes: docs/V6_6_5_1_OWNER_SMOKE.md. No paid provider calls were made by the builder.' },
  ] },
  { version: 'v6.6.5', date: 'Sep 18, 2026', label: 'Previous', changes: [
    { type: '✨', text: 'Interact conversations are durable and plural. Every provider keeps as many conversations as you want, each with its own model, settings, attachments and unsent draft. Create, switch, rename, archive and delete from a compact strip; everything survives a reload. Your existing single chat per provider was carried over as conversation #1 — history, draft and model intact.' },
    { type: '✨', text: 'Coding is a MODE on a conversation, not a separate page. The old Code pages are gone and their history moved across as Coding conversations. A Coding conversation can stage a contained copy of this repository, name its files in context, and — only when you grant write authority on that conversation — let the model edit inside the copy. The original repository is never written.' },
    { type: '✨', text: 'Verification runs for real, and the panel tells the truth about it: a profile you approve reads “approved, not yet run” until you run it, only a real run reads “passed”, and any workspace edit marks a previous result stale rather than leaving a green tick describing a tree that no longer exists.' },
    { type: '✨', text: 'GPT makes and edits images inside the conversation. Ask for a picture, then say “make it night” and it edits the one you are looking at. Mask a region to change only that part — the same mask canvas Forge and unComfy use. Up to three unfinished previews can stream while it renders, and they are labelled as previews, never kept. Every image keeps its own edit lineage locally, so the chain is still correct when a provider has forgotten the request entirely.' },
    { type: '🔌', text: 'One capability authority for Interact. What a provider documents, what LocAI’s transport actually does and what the composer offers are now three separate facts, and a control appears only where our own transport implements it. A capability we have not verified with a provider is never rendered as “unsupported”.' },
    { type: '🐛', text: 'Gemini was throwing away every image you attached. The Interact sender flattened each turn to plain text, so a picture became the literal text “[object Object]” and never reached Google — while the model supported vision, the paperclip was offered and the turn was billed. Claude had the same defect for hosted image URLs. Both fixed.' },
    { type: '🐛', text: 'The paperclip and Cmd+V agree. Pasting an image on a model that cannot accept one now explains itself instead of silently attaching a picture that would be dropped.' },
    { type: '✨', text: 'Qwen, Kimi and Z.ai accept images on their vision-capable models — verified by inspecting what the transport actually sends, not by trusting a capability table. Qwen and Z.ai gain provider web search; Z.ai gains remote MCP.' },
    { type: '🔌', text: 'DeepSeek no longer pretends to have OpenAI’s hosted tools. Its documentation says web search, file search, code interpreter, computer use and MCP are ignored — a request carrying them succeeds while quietly doing nothing — so LocAI does not offer them, and says why. Real streaming, function calling and deepseek-flash vision all work.' },
    { type: '✨', text: 'A Work Queue ticket can be routed to one specific conversation, or a new one. The context arrives as a banner, your unsent draft is never overwritten, and nothing is sent until you send it.' },
    { type: '💡', text: 'Practical actions follow a trust ladder: research → prepare → preview the exact action → ask permission. A preview must say what will happen, at which service, with which details, what it costs and what data leaves LocAI, or it cannot be put to you for approval. v6.6.5 performs no external actions at all — approval records your consent, and carrying it out is still yours to do.' },
    { type: '⚠️', text: 'Gemini still does not stream: replies arrive in one block. The provider streams; our shared request path parses whole responses, and changing that touches every provider, so it was recorded honestly rather than half-built. Gemini’s Interactions API was evaluated and not adopted.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_5_OWNER_SMOKE.md (A–AG). Provider capability research with first-party sources and access dates: docs/INTERACT_CAPABILITY_RESEARCH.md. No paid provider calls were made by the builder, so every provider-facing behaviour above is UNVERIFIED BY OWNER SMOKE.' },
  ] },
  { version: 'v6.6.4.2', date: 'Sep 18, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'New Job binds to the selected Project’s real files: the inventory, the in-scope count, the created job’s source list and worker read_file all describe the same set. Switching Project A → B swaps the inventory; a subset survives persist/reload.' },
    { type: '🐛', text: 'A workspace mutation no longer continues if its Build Ledger checkpoint cannot be stored. Missing fingerprint after a change blocks resume until storage is restored and the live workspace is reconciled.' },
    { type: '🐛', text: 'Execution preflight validates the replacement worker that will actually run remaining tasks, not the original disconnected assignment.' },
    { type: '🎨', text: 'Roundtable has exactly one Send to Hub, in Files. Role preset editor is a compact mini-form (icon picker opens on demand). Work Queue disables disconnected providers. The travelling sidebar paddle remains removed.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_4_2_OWNER_SMOKE.md. No paid provider calls were made by the builder. Role Preset visual: OWNER VISUAL UNVERIFIED.' },
  ] },
  { version: 'v6.6.4.1', date: 'Sep 18, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Build Ledger checkpoints and artifact snapshots now use a strict IndexedDB write. If the write fails, the worker is not started and the artifact is not sealed. Retry works once storage is restored. Gallery/archive stay fail-soft.' },
    { type: '✨', text: 'Auto: same-cost-or-cheaper actually resumes an interrupted worker when every gate passes (connected, eligible, known cost at or below, ceiling, same workspace, no drift). Ask me still never auto-calls. One-shot claim; a failed launch opens a new opportunity.' },
    { type: '✨', text: 'Replacement workers go through the same Hub model/tool/write authority as ordinary workers. Workspace fingerprints persist after every successful mutation; drift blocks resume. Ollama failover is only offered when that role is actually wired.' },
    { type: '🎨', text: 'New Job is Job identity & goal → Crew → Sources & context → Run setup → Resilience / Build Crew → Ready to create. Shell, dedicated Jobs column and navigation stay as they were. The travelling sidebar paddle remains removed.' },
    { type: '🎨', text: 'Lead Review has one full body (drawer). Timeline/board are compact references. Roundtable Send to Hub lives in Files and describes the exact packet. Work Queue routing is Provider / Project / Roundtable / Hub pills. Ticket paste/drop attaches clipboard images with thumbnails; the body stays text.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_4_1_OWNER_SMOKE.md. No paid provider calls were made by the builder.' },
  ] },
  { version: 'v6.6.4', date: 'Sep 17, 2026', label: 'Previous', changes: [
    { type: '✨', text: 'Build Crew: a Hub job now owns its own state. Every task keeps a durable ledger — worker lease, attempts, tool and check receipts, files read and changed, workspace fingerprint and one next action — so work survives a usage limit, provider outage, reload or model swap.' },
    { type: '✨', text: 'Resume with… hands an interrupted task to another eligible worker as a new attempt on the SAME task and the same contained workspace. The replacement gets a short evidence packet, not a replay of the old conversation, and never repeats completed work. Spend and ceiling carry across attempts.' },
    { type: '✨', text: 'Failover policy per job: “Ask me” (default) pauses for your choice; “Auto: same cost or cheaper” only replaces with a connected model of known cost at or below the interrupted one, inside the ceiling. Unknown cost or eligibility always pauses.' },
    { type: '🐛', text: 'Offline Mode now classifies commands structurally: quoted paths to unapproved binaries, $( ), backticks, sh -c / bash -c, shell:true text and executables built from variables are all refused, and shell text fails closed at runtime. It remains a contained toolchain guard, not an OS sandbox.' },
    { type: '🐛', text: 'An artifact revision is only sealed after its bytes are durably stored; a failed write stays honest and retryable. The sidebar’s child spaces now follow the selected destination (Interact keeps Chat).' },
    { type: '🎨', text: 'Ticket opens as a compact drawer under the topbar instead of a full-screen modal (Quick Ask geometry unchanged). New Job reads as Identity → Crew → Sources → Run setup with summarised file scope. A completed job shows its Outcome and Lead Review high in the siderail. Role presets are edited inline in the grid with a real icon picker.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_4_OWNER_SMOKE.md. No paid provider calls were made by the builder.' },
  ] },
  { version: 'v6.6.3.1', date: 'Sep 17, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Tickets are never routed until they are saved to disk. If saving fails, the ticket stays in Work Queue marked “not saved”, LocAI retries, and routing stays off until it is stored.' },
    { type: '🐛', text: 'A code change whose required verification profile has not passed can no longer be accepted or continued “despite warning”, and its tickets cannot resolve. V&V concerns stay overridable once the profile passes.' },
    { type: '🐛', text: 'Offline Mode now also refuses programs outside the approved toolchain at runtime (Python, Perl, unknown binaries). Verification profiles record networkPolicy: offline. Where the launcher bridge is missing (Windows launcher), code jobs say so before they start.' },
    { type: '🎨', text: 'Mission Control’s centre reaches the bottom and scrolls: one vertical scroller, no viewport-based minimums. The Ticket sheet opens as a full-screen overlay; Quick Ask did not move.' },
    { type: '✨', text: 'Roundtable → Hub is always available from the Roundtable’s saved files (BUILD_PLAN.md preselected). Copied files record exact bytes and a SHA-256 hash, and Hub workers can read them in full.' },
    { type: '🐛', text: 'Older accepted artifacts are sealed to their exact bytes only when the recorded hash still matches; otherwise the viewer warns and nothing is invented. Attachments are shown as kept locally and not sent. The travelling sidebar marker is gone.' },
    { type: '⚠️', text: 'Owner smokes: docs/V6_6_3_1_OWNER_SMOKE.md. Older build notes moved to docs/archive/.' },
  ] },
  { version: 'v6.6.3', date: 'Sep 16, 2026', label: 'Previous', changes: [
    { type: '✨', text: 'Global ＋ Ticket pill beside Quick Ask (Quick Ask unmoved): Bug / Feature / Task / Maintenance / New integration, priority, attachments, and a Route control. Every ticket is saved to Work Queue before any routing.' },
    { type: '✨', text: 'Work Queue is a real backlog: filters, multi-select, Send to Interact / Project / Roundtable / Hub, Build workplan (a Hub draft for the Lead), release buckets, side-by-side diagnoses, owner-only close. Routing opens a prepared draft and never sends anything.' },
    { type: '✨', text: 'Diagnosis: a shared prepared-repository dossier, independent second opinions by default, and “Attach latest reply as diagnosis” in Interact, Projects and Roundtable. New Engineering design sprint stance writes BUILD_PLAN.md; Hub jobs can take Roundtable files as sources with provenance.' },
    { type: '✨', text: 'Contained self-heal: Hub code jobs stage a FIXED COPY (registered root or ZIP), run an owner-approved verification profile offline, repair at most twice from the real failure output, show a real diff, and export a candidate ZIP. The original repository is never modified; live repo writes are not available to code jobs.' },
    { type: '🐛', text: 'No-network guard for contained runs (sockets, TLS, DNS, fetch, scrubbed-env children and network binaries all blocked; loopback allowed). Edits require a fresh read of the live file — index hits are navigation only. ZIP import refuses traversal, links and oversize entries.' },
    { type: '🐛', text: 'Ticket status is honest: checks pass → review, owner accept → resolved, close is owner-only. Settled jobs are read-only at the engine (not just the UI). Old artifact revisions keep their own pinned bytes. Diagnostics exports redact secrets recursively. Hub centre column now scrolls (earlier height rules never matched).' },
    { type: '⚠️', text: 'Owner smokes in docs/V6_6_3_OWNER_SMOKE.md. No paid calls were made by the builder.' },
  ] },
  { version: 'v6.6.2', date: 'Sep 16, 2026', label: 'Previous', changes: [
    { type: '✨', text: 'Plan edits are safe. Save Plan keeps exactly what you changed — names, details, dependencies — at no cost, checks for cycles and missing roles, and returns to Approve. Regenerate with Lead is a separate, confirmed, paid rewrite. Update Plan is gone.' },
    { type: '✨', text: 'Mission Control draws the plan: a flow strip shows task order, parallel-ready forks, the artifact producer, V&V and repair tasks, and flags a dependency cycle the moment you tick it. Review plan jumps to it.' },
    { type: '✨', text: 'Executed jobs are archived, never deleted. The jobs rail is grouped Active / Recent / Archive; archiving keeps artifacts, spend, verification, outcomes, diagnostics and telemetry. Never-run drafts can still be deleted.' },
    { type: '✨', text: 'Accepted artifacts offer Create revision and Chain a job. Both make a new linked job and leave history untouched; a revision reads the source files and produces the next revision (r1 → r2) with lineage back to the original.' },
    { type: '🎨', text: 'Artifact result stage: peer tabs (Artifact / WBS / Timeline / Log), a clear Close (Esc), and height that follows the artifact within bounds with Expand/Collapse. Inspect files, Verification and Lineage open in one bounded side drawer.' },
    { type: '🐛', text: 'Deleting the active draft opens a clean New Job instead of highlighting an old job. Review = Every task: accepting the last worker now runs the closing review and settles the job without a second Run.' },
    { type: '🐛', text: 'Diagnostics is an in-app choice — safe, full or dismiss. The safe export no longer carries worker reports through artifact readiness (a v6.6.1 leak found by the new tests).' },
    { type: '🎨', text: 'V&V without a verdict line reads “V&V complete · verdict inconclusive”. The board column is Settled, not Accepted. Role capabilities are compact Web · X · Code chips. Hub, Accounts and Projects fill the window (the floating-composer reserve no longer applies there). Rounded sidebar nav; Ledger, Lessons Learned and spend panes are easier to read.' },
    { type: '⚠️', text: 'No paid provider calls and no autonomous browser smoke. Owner visual smokes are in docs/V6_6_2_OWNER_SMOKE.md.' },
  ] },
  { version: 'v6.6.1', date: 'Sep 16, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Hub artifact state machine: only the designated producer creates the artifact, assembled from every file its lineage wrote. An ingredient task no longer mints the final product, and Accept is offered only when the artifact is actually ready.' },
    { type: '🐛', text: 'Task review and artifact acceptance are separate owner decisions. Accepting a task no longer marks verification passed or the artifact accepted, and run-start reconciliation no longer promotes one into the other.' },
    { type: '✨', text: 'Review policy replaces the review gate: Final artifact (default), Every task, or Off. The approved plan runs under standing consent; a failed check auto-queues a bounded repair (revision N+1).' },
    { type: '🐛', text: 'Workers, V&V and repairs can read files earlier tasks in the job wrote. V&V ends with a VERDICT line. Deferred scripts run after the page loads in the artifact viewer; new checks catch missing element ids and local module imports.' },
    { type: '✨', text: 'Structured Hub events, a read-only state checker, and ⇩ Diagnostics export. Planning no longer shows as Run.' },
    { type: '⚠️', text: 'Owner Behold smoke passed on this build.' },
  ] },
  { version: 'v6.6.0', date: 'Sep 16, 2026', label: 'Previous', changes: [
    { type: '✨', text: 'Diagnose → Ticket → Workplan → Contained change → Verified repair: tickets, health de-duplication, work plans and a Work Queue route, with contained changes verified before they count.' },
    { type: '🐛', text: 'Shared exact-model eligibility reaches Hub preflight; existing drafts edit non-destructively; legacy Roundtable token state migrates to Auto; one local artifact path resolver; the jobs-rail tooltip is wired.' },
    { type: '⚠️', text: 'Shipped without a green typecheck; v6.6.1 restored the baseline.' },
  ] },
  { version: 'v6.5.1.1', date: 'Sep 16, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Hub execution preflight now receives live connections. Verification no longer increments artifact revision. A successful repair settles the root. A later successful call clears a stale model-unavailable mark. Projects dropped the hidden 32768 cap. Stage strip Draft opens Composer. Rail delete cannot erase executed jobs. Result preview is bounded; loader floats. Central scrolling unchanged.' },
    { type: '⚠️', text: 'No paid calls and no autonomous browser smoke.' },
  ] },
  { version: 'v6.5.1', date: 'Sep 15, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Never-run Mission Control jobs stay fully editable: Return to Draft/Team/Plan, reapprove, start over, or delete. Once a task has actually executed, that history is kept.' },
    { type: '🐛', text: 'Artifact repair is revision N+1 of the same lineage. A passing repair settles the original task so dependents can continue, and rejection/repair/recheck/accept update the artifact itself.' },
    { type: '✨', text: 'Verified interactive artifacts show a result card in the main Mission Control flow. Open artifact only appears for a real interactive-web app, not Markdown or ordinary Project files.' },
    { type: '✨', text: 'Projects, Roundtable, Hub and Compare now share one resolved model contract for thinking, temperature, tools and output caps. Haiku no longer sends Adaptive-plus-2048. Dollar Ceiling and Turn Ceiling remain the product limiters.' },
    { type: '🐛', text: 'A generic 400 no longer marks Grok unavailable in Roundtable. Truncated answers and tool-narration-without-an-answer get one bounded recovery. Launch Coach warns when search is assigned but not actually enabled.' },
    { type: '✨', text: 'Downloaded images use opaque names like grok-edit-09152026142300000 again. The prompt still lives in the file metadata, not the filename.' },
    { type: '⚠️', text: 'No paid provider calls and no autonomous browser smoke. Owner still has to prove Haiku, Grok Roundtable, Qwen long-form, Kimi tool settlement and the odd-meter card live.' },
  ] },
  { version: 'v6.5.0', date: 'Sep 15, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Reissue: interactive-web artifacts, checks, repair lineage and plan fingerprint now run on the production Hub write/verify/accept/run path. Helpers are no longer the only proof. SMOKE.md stays an ordinary file.' },
    { type: '✨', text: 'Mission Control can freeze a plan revision, show worker lanes, and keep Blocked as a condition rather than a destination. Hub sidebar now says Mission Control; Squad remains the depth chart.' },
    { type: '✨', text: 'Interactive-web artifacts are first-class Project records: manifest, entry, revision, verification and acceptance. A sandboxed in-app viewer opens them with scripts allowed and same-origin forbidden, the same rule as chat HTML preview.' },
    { type: '✨', text: 'A failed deterministic check can queue a scoped repair task that carries the failing evidence and the original checks, then stops at a repair ceiling. You can also accept despite a warning without rewriting the verifier result as a pass.' },
    { type: '✨', text: 'Odd-time visualizer/metronome is a built-in job preset with deterministic fixture checks. It is the first artifact-factory benchmark, not a music product.' },
    { type: '⚠️', text: 'No paid provider calls were made. Owner smoke still has to prove a live worker can produce and open the visualizer. Prepared retrieval and Generate scroll were not redesigned.' },
  ] },
  { version: 'v6.4.8', date: 'Sep 15, 2026', label: 'Previous', changes: [
    { type: '🐛', text: 'Generate scrolling is owned by the central workspace on the y-axis only. The studio 168px composer pad is removed on Generate pages so GenerationShell measured clearance is the single reserve. Owner smoke is still the geometry proof.' },
    { type: '🐛', text: 'Roundtable seat charges now write the shared ledger and telemetry with provider, model, project and session correlation, and still keep the room project total. Compare/Roundtable topbar chips include DeepSeek, GLM and Qwen when those connections exist, and they use session spend plus the adaptive formatter.' },
    { type: '✨', text: 'PDF Original renders preserved local bytes with PDF.js. Prepared Deep Work state is visible on source rows. Interact no longer leaks the rail-order comment. Model-native defaults resolve the same way on Interact, Roundtable and Hub.' },
    { type: '✨', text: 'Editorial Review + Launch proposes lenses from seated profiles, warns when Launch Coach has no search seat, and leaves Builder explicit. Mission Control keeps Draft through Complete, labels artifacts as candidate until accepted, and Hub Account is named Squad.' },
    { type: '🎨', text: 'Release Notes rows are gone from Projects, Compare and Hub sidebars. Version numbers in the topbar and Welcome still open Release Notes.' },
    { type: '⚠️', text: 'No paid provider calls were made in this build. Generate scroll, PDF canvas and Projects column geometry still need the owner smoke matrix. Prepared retrieval was not redesigned and should not be re-smoked unless something else broke it.' },
  ] },
  {
    version: 'v6.4.7', date: 'Sep 14, 2026', label: 'Previous',
    changes: [
      { type: '🐛', text: 'Historical v6.4.7 claim — owner smoke later found this insufficient: Generate pages scroll from one place again. The result card had been quietly making itself a scrollport, so a tall image scrolled inside the card and the canvas had nothing left to move — on the new provider pages and on xAI, the oldest one. The central canvas is now the only vertical scroller, and result stages grow with whatever they are showing.' },
      { type: '✨', text: 'Prepared Deep Work indexes are now actually used. LocAI has been building and storing them since v6.4.6, but Projects, Roundtable and Hub all still searched raw text — so choosing General or Long-form preparation changed nothing about what a model could find. All three now search the prepared index, and say so in the result.' },
      { type: '💡', text: 'Retrieval tells you which path answered. A prepared index, an out-of-date index, or a plain text scan are different levels of precision, and a locator is now labelled with which one produced it. An index that no longer matches the current file is never used in place of the live text.' },
      { type: '✨', text: 'DOCX files can be previewed as themselves. Original view renders the document locally so you can check LocAI parsed it correctly before trusting Deep Work over it. Parsing, Rendered, Text, Deep Work and download are unchanged — this is a sanity check, not a new parser, and it is not Word-perfect.' },
      { type: '🐛', text: 'Preview Jump To works. It had been searching the whole page and scrolling the wrong thing; it now scrolls the Preview body. Close moved to the left beside the title so it cannot slide under a rail at narrow widths.' },
      { type: '✨', text: 'Interact rails match their providers. DeepSeek, GLM and Qwen now carry their own accent, and reasoning controls follow each provider: DeepSeek Off/Low/High/Max with temperature disabled while it reasons, GLM-5.3 Low/High/Max with no misleading Off, Qwen Off/Low/Medium/Max. Parameters now sit directly under the model, above the system prompt.' },
      { type: '✨', text: 'Roundtable has an Editorial review + launch stance. Seats search prepared sources and read exact ranges instead of asking for a whole manuscript, work developmental, line and reader lenses, and the Builder writes session notes beside the source. A launch seat uses web search only when a seated model verifiably has it, and the stance states what it needs rather than seating anything for you.' },
      { type: '🎨', text: 'Small spend is visible. A job costing $0.0004 used to display as $0.000; spend now keeps adding precision down to six decimals rather than rounding real money to zero. Display only — no receipt, settlement or pricing maths changed.' },
      { type: '⚠️', text: 'The multi-agent book proofreading benchmark is a v6.5 target and is not claimed here. This release builds the retrieval, document and Roundtable foundation it needs. Hub/Mission Control maturity, Squad and model-profile cleanup, connection-scoped model availability and the navigation pass move to v6.4.8.' },
    ],
  },
  {
    version: 'v6.4.6', date: 'Sep 14, 2026', label: 'Previous',
    changes: [
      { type: '✨', text: 'Hub Mission Control now has a durable Draft → Team → Plan → Approve → Run → Review → Complete lifecycle, one canonical phase derivation, local source-policy preflight, conditional Blocked lanes and editable task dependencies before approval.' },
      { type: '🐛', text: 'Worker reports, observed tool work, deterministic verification and final outcomes are separate evidence. Failed checks cannot become success through generic acceptance, and semantic Hub attention survives navigation until its exact condition is acknowledged.' },
      { type: '🎨', text: 'The stable Task Inspector exposes prompts, dependencies, live activity, reads/writes, checks, attempts, spend and verified artifacts. Mission Control adds actual/estimate ratio, burn, Job headroom, unpriced calls and per-seat ceilings.' },
      { type: '✨', text: 'DOCX and PDF are first-class Project sources. LocAI keeps original bytes locally, extracts deterministic structured text with page/heading/table locators, flags scanned PDFs and risky document features, and restores originals through full backups.' },
      { type: '✨', text: 'Prepare for Deep Work builds a local $0, profile-driven structure/chunk/hash/lexical index. search_sources ranks authorized Project chunks; read_file remains the exact-source authority. Optional semantic indexing is deferred and Gallery vectors remain isolated.' },
      { type: '🐛', text: 'Telemetry publishes one versioned snapshot, canonicalizes provider/model identities and excludes legacy-unverified outcomes from strong recommendation evidence while preserving their factual history.' },
      { type: '🎨', text: 'Shared Preview adds Rendered/Text/Original modes, find/jump controls and original document downloads. The central generation canvas owns scrolling, result cards no longer trap the wheel, and Gallery uses a provider-neutral master index.' },
      { type: '✨', text: 'The owner-run lowercase behold preset defines a bounded seven-beat SVG crew benchmark with deterministic existence, SVG marker, external-resource and exact seven-beat checks plus Project artifact handback.' },
      { type: '💡', text: 'The v6.4.5 Hub smokes are recorded accurately: attempt one had zero source scope; attempt two wrote SMOKE.md but missed objective content. Those were source-policy and verification findings, not a Kimi quality verdict.' },
      { type: '⚠️', text: 'No paid provider or autonomous browser smoke ran in this build. Complex DOCX fidelity, OCR for scanned PDFs, optional semantic Project vectors and the owner-run lowercase behold benchmark remain explicit runtime/future boundaries.' },
    ],
  },
  {
    version: 'v6.4.5', date: 'Sep 13, 2026', label: 'Previous',
    changes: [
      { type: '🎨', text: 'Gallery is now a provider-neutral top-level destination, xAI Files lives under Accounts → xAI, and provider sidebars no longer duplicate archive navigation.' },
      { type: '🐛', text: 'Use Prompt and Redo route by originSurface first, provider plus mode second, and legacy mode last. New-provider recipes and ordered media inputs survive archive offload, including Wan reference audio.' },
      { type: '✨', text: 'Qwen Image now has exact Text → Image and Image → Image tabs, verified 1–6 output requests with ordinary Result Sets, full negative-prompt composition/saving, and reproducible provider controls.' },
      { type: '✨', text: 'DeepSeek Chat, Code and Projects expose Off, Low, High and Max Responses reasoning. High is the default, and temperature is unavailable while reasoning owns sampling.' },
      { type: '🎨', text: 'Shared result containment, Quick Ask positioning, sidebar marker geometry, Squad model-class separation and four-column recommendation rows have one stable layout authority.' },
      { type: '🎨', text: 'Projects use canonical connection truth, show creation fields before their newest-first lists, move Answering into Instruction, and place Home / Overview beside the Project/chat identity.' },
      { type: '⚠️', text: 'Z.ai and Qwen Image remain owner-proven from v6.4.4.1. Wan and CogVideoX live canaries remain uncertified; hosted Z.ai image editing remains deferred. No paid calls or autonomous browser smoke ran in this build.' },
    ],
  },
  {
    version: 'v6.4.4.1', date: 'Sep 13, 2026', label: 'Previous',
    changes: [
      { type: '🐛', text: 'Recovered the four Z.ai/Alibaba Generate routes from a maximum-update-depth loop. Their settings now use the existing page-keyed controls portal; the duplicate external React-node publisher that fed App state back into every render is gone.' },
      { type: '🐛', text: 'Generate, Interact and Accounts now paint from independent remembered provider identities. Neutral Connections cannot overwrite Account memory, and Projects remains responder-driven.' },
      { type: '🎨', text: 'The fixed settings rail, reserved grid track and responsive variants share one physical width; hidden-rail routes cannot leave a pinned overlay. New-provider Account pages fill and scroll within the usable center height.' },
      { type: '🎨', text: 'The shared sidebar marker follows measured row centers and the sidebar gutter for both parent and child rows. Provider parents remain modestly stronger than children, and Quick Ask is centered by the topbar with its stale left nudge removed.' },
      { type: '🐛', text: 'v6.4.4 provider work remains intact: strict synchronous Qwen Image, canonical outputUrl history, truthful Unknown cost semantics, bounded results, provider-accent loading, compact errors, and Wan/CogVideo capability validation.' },
      { type: '⚠️', text: 'v6.4.4 passed deterministic gates but failed owner runtime testing on first mount of the new Generate pages; those claims are superseded here. v6.4.4.1 validation is $0 only. The owner must run the free shell lap before the GLM Image and Qwen Image canaries.' },
    ],
  },
  {
    version: 'v6.4.4', date: 'Sep 13, 2026', label: 'Superseded',
    changes: [
      { type: '🔌', text: 'Corrected Qwen Image to one synchronous multimodal request/response contract and repaired new-provider creative archives to the canonical outputUrl field while keeping unresolved prices Unknown.' },
      { type: '✨', text: 'Added provider-native Wan and CogVideoX modes, bounded creative results, provider-accent loader wiring, compact provider errors and same-provider navigation behavior.' },
      { type: '⚠️', text: 'Not release-ready: owner testing found a React maximum-update-depth failure when opening the newly added generative surfaces, preventing their UI and shell work from being validated. v6.4.4.1 is the recovery release.' },
    ],
  },
  {
    version: 'v6.4.3.2', date: 'Sep 13, 2026', label: 'Previous',
    changes: [
      { type: '🐛', text: 'Aligned Qwen Image multimodal request and response handling, and introduced one provider-neutral exact-URL authority for authenticated remote result retrieval instead of guessed CDN host allowlists.' },
      { type: '🐛', text: 'Creative failures identify request, provider processing, response parse, asset retrieval or archive stages, including when provider work may already have incurred cost.' },
      { type: '🎨', text: 'Pinned-rail height, destination topbar identity, provider hierarchy, selection marker and Quick Ask containing-block geometry received scoped shell corrections.' },
      { type: '⚠️', text: 'No live provider call was made. Creative prices without first-party rates remained Unknown, never $0.' },
    ],
  },
  {
    version: 'v6.4.3.1', date: 'Sep 13, 2026', label: 'Previous',
    changes: [
      { type: '🐛', text: 'Hub workspace listings no longer follow symlinks, so an external directory cannot disclose its filenames or metadata through the isolated job workspace.' },
      { type: '🐛', text: 'Declared deterministic checks now run for ordinary worker tasks as well as Lead tasks. Pass, fail, cancellation and timeout remain distinct outcome evidence; tasks without a check gain no synthetic verification.' },
      { type: '🐛', text: 'The safe runner now requires a script to be both allowlisted and present in that workspace package.json. Missing scripts are unavailable, not failed tests, and arbitrary commands remain impossible.' },
      { type: '🔌', text: 'Qwen Image and Wan archive the exact HTTPS result URL observed in the authenticated Alibaba poll through a short-lived one-use same-origin grant. Gallery bytes remain canonical without trusting an OSS wildcard or guessed Tokyo host.' },
      { type: '🎨', text: 'Qwen, Wan and CogVideoX source wells reveal progressively and pack responsively inline while keeping each provider’s source rules and capacity.' },
      { type: '💡', text: 'Hub is documented as an execution substrate, not a self-healing orchestration loop. Passed declared artifact checks register concrete workspace outputs; generalized artifact discovery remains future work.' },
      { type: '⚠️', text: 'All validation is deterministic and $0. No browser or paid provider smoke was run; the owner smoke card limits live retesting to materially affected seams.' },
    ],
  },
  {
    version: 'v6.4.3', date: 'Sep 12, 2026', label: 'Previous',
    changes: [
      { type: '🐛', text: 'Qwen reaches Alibaba again. Calls now go through LocAI\'s own origin instead of the workspace host directly, which the browser was blocking at CORS preflight before Alibaba ever saw the request. The upstream is rebuilt from your connected region and workspace; no other host can be reached.' },
      { type: '🐛', text: 'DeepSeek finishes tool work. It could ask to read a project file and then stop, because the reply carried a tool call and nothing answered it. The full function-call loop now runs, every round is priced, and hitting the tool limit still produces an answer instead of an empty bubble.' },
      { type: '🐛', text: 'DeepSeek, GLM and Qwen chats no longer identify as Grok. Provider identity is declared by each page rather than guessed from the request URL — which could never have worked for Alibaba, whose address depends on your workspace.' },
      { type: '✨', text: 'The three new providers get real settings rails: model, system prompt, tools, budget and connection state. Models you cannot currently call are shown disabled with the reason, not hidden. DeepSeek V4 Pro and GLM-5.3 are selectable, each priced from its own confirmed table.' },
      { type: '✨', text: 'Generate and Interact remember where you were independently, and one click on a provider takes you back to the page you left. The landing screen now opens the same six destinations as the top bar.' },
      { type: '🎨', text: 'Controls that mean the same thing look the same across composers. The pinned settings rail reaches the bottom of the window and no longer trails a translucent ghost strip. GPT Image Edit groups its source controls around the source itself.' },
      { type: '✨', text: 'Lessons Learned receives real task outcomes from the Hub, so completion, first pass and verification stop reading Unknown. Recommendations no longer treat "used a lot" as "works well" — call count is sample size now, and only real results move the ranking.' },
      { type: '✨', text: 'Hub jobs get an isolated workspace with a deterministic check runner, so a task can declare a verification that is actually run. Workers cannot write outside that workspace, including through a symlink.' },
      { type: '⚠️', text: 'Creative rates for GLM-Image, CogVideoX, Qwen Image and Wan are still Unknown and are recorded as Unknown, never as free. A failed call now tells you whether it was your key, your key\'s permissions, a dropped connection, or the request itself.' },
    ],
  },
{
    version: 'v6.4.2', date: 'Sep 12, 2026', label: 'Previous',
    changes: [
      { type: '🔌', text: 'DeepSeek, Z.ai/GLM and Alibaba/Qwen are first-class provider spaces for their supported Chat, Code and creative workflows, with declared connection requirements, per-model eligibility, provider-native request adapters and local archiving of expiring creative results.' },
      { type: '✨', text: 'Projects, Roundtable and Hub can execute the three new text providers through each provider’s own key, endpoint and spend/provenance path. Qwen function tools are normalized on the production path; no new-provider role can fall through to another provider.' },
      { type: '✨', text: 'Hub Account adds Models & Roles character sheets, user preferences and deterministic recommendations. Global Ledger adds Lessons Learned from separate local execution and task-outcome telemetry, always showing sample sizes and Unknown where evidence is absent.' },
      { type: '🐛', text: 'Generate/Interact destination switching, Welcome provider doors, Roundtable seats and Project origin groups now derive from central route, connection and speaker truth instead of incumbent-only arrays.' },
      { type: '⚠️', text: 'Unretrieved GLM-Image, CogVideoX, Qwen Image pixel-tier and Wan video rates remain Unknown, never $0. Qwen Web Search stays a closed unknown capability. No paid or browser smoke was run; owner validation remains required for live endpoints, CORS/CDN hosts and provider responses.' },
    ],
  },
  {
    version: 'v6.4.1', date: 'Sep 11, 2026', label: 'Previous',
    changes: [
      { type: '✨', text: 'One scalable shell: Generate, Interact and Accounts now select provider-native surfaces from the left rail; Projects, Compare and Hub keep their own task spaces. Provider accents follow the active responder, while multi-provider identity reflects the configured roster.' },
      { type: '🔌', text: 'Central Connections recognizes existing xAI, OpenAI, Gemini, Anthropic and Kimi credentials and exposes locked foundation entries for DeepSeek, Z.ai and Alibaba. LocAI can open with none connected; credentials remain isolated and disconnecting never deletes creative or project history.' },
      { type: '🐛', text: 'Projects open the last active conversation, keep the independently scrolling navigation rail usable, persist per-turn Work Log evidence and show an unmistakable provider-accent Send state. Project Home remains one click away.' },
      { type: '🐛', text: 'Hub normalizes Kimi function tools without unsupported empty types, preserves blocked Runs with explicit recovery, keeps completed stages inspectable and clears acknowledged attention. The Account canvas, New Job shell and shared Settings rail receive targeted layout repairs.' },
      { type: '⚠️', text: 'Typecheck, production build, the preserved v6.4 contracts (26/26), v6.4.1 touched-path contracts (8/8) and 12 offline regression groups pass without provider calls. The QA runners and dependencies are project-local. Browser and live-provider smoke remain user-run; v6.4.2 work is not part of this checkpoint.' },
    ],
  },
  {
    version: 'v6.4.0', date: 'Sep 11, 2026', label: 'Previous',
    changes: [
      { type: '✨', text: 'Projects Foundation: a Project owns its conversations, sources, knowledge, artifacts and spend. Project Home shows the objective, conversations, sources, knowledge with authority, decisions, artifacts, Roundtable/Hub runs, spend and recent activity. Any configured model can continue any conversation; every reply keeps a permanent badge and colour for the model that wrote it.' },
      { type: '✨', text: 'Explicit source authority: each Project source is Pin (body sent), On demand (listed, read with read_file) or Off. The Context chip shows what the next responder receives. Cross-chat awareness sends an index and reads other conversations on demand with read_project_chat, logged in the Work Log.' },
      { type: '⚠️', text: "v6.4 migration note: Existing selected Project files remain available to models but are no longer automatically injected in full on a conversation's first turn; explicit Pin/Include controls now govern full-body context." },
      { type: '🐛', text: 'Memory boundaries: a Project reads its own memory and Core, never another Project; a Hub run reads its own tier, its parent Project and Core. In Project chats, models write observations and proposals; decisions, accepted facts and Core promotion are yours. Digests go stale when their source changes.' },
      { type: '🐛', text: 'One generated image, one automatic download (rerenders and page returns no longer re-download). The generation loader animates again. Reference Builder has a real Upload mode and bounded scrolling. One duration control across Text/Image/Reference → Video and Video Composer. Browser-default controls restyled. Project spend is lifetime per Project and no longer loses a paid hop; ledger rows record the Project and model.' },
      { type: '⚠️', text: 'Typecheck, production build and all deterministic suites pass ($0, including a rendered Projects workspace). No browser or paid provider smoke was run — layout and live-provider behaviour are for you to confirm.' },
    ],
  },
  {
    version: 'v6.3.1', date: 'Sep 10, 2026', label: 'Previous',
    changes: [
      { type: '✨', text: 'Generative cleanup: one title Tips system; floating Edit Session composer with historical node records; multi-Set Video Composer and shared inherited/manual voice capacity.' },
      { type: '🐛', text: 'Exact-tab prompt/history origin, system Favorites reconciliation, local Video Edit input and source-derived video contracts. Reference Sets are model-neutral and synchronize live. Account widgets use measured masonry row spans.' },
      { type: '🔌', text: 'GPT Image 2.5 Flare/Sunburst, multi-output image Result Sets, masks and additional edit sources; Gemini resolution/search/video-image pathways; Veo Lite/4K/extension; separate Omni conversational video. No proven Imagine transport refactor.' },
      { type: '⚠️', text: 'Provider/API browser smoke is user-run. Gemini official docs changed: Flash Lite also accepts video-image; Omni 1.1 differs from Preview. 1.1 pricing and incomplete usage remain Unknown. See docs/V6_3_1_HANDOFF.md.' },
    ],
  },
  {
    version: 'v6.3.0', date: 'Sep 10, 2026',
    changes: [
      { type: '✨', text: 'Result Sets present multiple outputs as one stage with filmstrip, Compare, Save Selected, Save All-to-folder and ZIP fallback. Every result is still an ordinary independent Gallery asset.' },
      { type: '✨', text: 'Edit Sessions add persistent local parent/child lineage without changing normal Quick Image → Image. Reference Sets evolve the existing local Collection storage with semantic roles and separate hidden-guidance provenance.' },
      { type: '✨', text: 'Video Composer combines supported start/end frames, Reference Sets, preset voices and audio choices beside the proven video pages. Mixed combinations remain an explicit provider-runtime verification case.' },
      { type: '🐛', text: 'Continue now sends the whole clip through xAI’s dedicated extension endpoint. Bridge means pinned start/end frames; Capture Frame means local extraction. Gallery actions, redo and metadata keep those operations distinct.' },
      { type: '🐛', text: 'Optional xAI Files reuse now requests a 30-day TTL in the required multipart order, reconciles all listing pages, and falls back to authoritative local Gallery bytes when ids are missing or near expiry.' },
      { type: '🎨', text: 'Opaque xAI Gallery action codes are replaced with human-facing workflow names. Tips are a compact explicit control, and current model pickers distinguish Image 2.0 / Video 1.5 defaults from still-active Quality, Speed and classic Video.' },
      { type: '🔌', text: 'Seven $0 Imagine wire cases and three $0 Veo wire cases lock request serialization. The provider audit also corrected Veo images to the official inlineData envelope and removed an undocumented style-reference type.' },
      { type: '⚠️', text: 'Version, TypeScript, production build and deterministic gates pass. No paid provider or browser-runtime smoke was run. ESLint remains at the recovered 221-finding baseline; see docs/V6_3_TEST_RESULTS.txt.' },
    ],
  },
  {
    version: 'v6.2.1', date: 'Sep 9, 2026', label: 'Previous',
    changes: [
      { type: '🐛', text: 'Chat and Code recover conversations, drafts, settings and attached sources after reload. Interrupted requests are marked and never automatically resent. KeepAlive now mounts pages on first visit and avoids unrelated updates while hidden.' },
      { type: '🐛', text: 'Gallery metadata loads in a batch; its viewport is measured again on activation so thumbnails can appear without a first scroll. Large-archive responsiveness remains a user smoke check.' },
      { type: '🐛', text: 'Projects and Roundtable now offer client file/memory tools on Chat Completions as well as Responses. Offline tests cover parallel tool replies, one continuation and both usage receipts.' },
      { type: '🎨', text: 'Projects has Account access and New Chat above Answering. Four storage capacities rise to 50 with visible creation controls. Roundtable uses one effective model for picker, rail and sender; new/unset Grok text selections use 4.6.' },
      { type: '✨', text: 'File previews stay with their workspace, Roundtable session or Hub job. HTML/SVG render in an isolated, script-free pane; CSV tables, expandable JSON, raw source and full downloads are available. Existing file cards are preserved.' },
      { type: '🐛', text: 'Tips escape clipped page containers. Hub permits the existing free direct plan for one worker without a Lead and can resume after accepting reviewed work.' },
      { type: '✨', text: 'Hub can use an installed Ollama model as a local Scribe: bounded draft generation, $0 API spend, no cloud fallback or direct writes, mandatory result review and unload afterward. Local-only Hub no longer requires a cloud key.' },
      { type: '⚠️', text: 'Production compilation and 12 offline regression groups pass. Browser tooling was unavailable; live provider, local model and visual/performance smoke checks are handed to Ty. See docs/V6_2_1_HANDOFF.md.' },
    ],
  },
  {
    version: 'v6.2.0',
    date: 'Sep 8, 2026',
    label: 'Previous',
    changes: [
      { type: '\u2728', text: "Spend Integrity foundation: every frontier inference path now has a request/receipt layer that can distinguish actual, derived, estimated, unknown and local-$0 cost instead of treating every dollar figure as equally certain." },
      { type: '\u2728', text: "Request Trace in Diagnostics shows when one click fans out into retries, tool continuations, Roundtable seats, Hub workers, planning/review or generative calls — with context sizes and cost provenance, but without storing the raw prompt or project-file text." },
      { type: '\u{1F41B}', text: "Projects' dollar ceiling now actually reaches provider requests; Gemini usage is no longer dropped; Project message receipts aggregate all continuation hops instead of displaying only the final one." },
      { type: '\u{1F41B}', text: "Roundtable no longer silently truncates Gemini to 12 messages or auto-replays full project files to every seat. Index + read-on-demand is the default; full file injection is explicit and warned as multiplicative." },
      { type: '\u{1F41B}', text: "Hub no longer silently hires a Lead for one-worker jobs, no longer asks for a duplicate Lead review, and reserves role + job ceilings atomically so parallel workers cannot all spend the same remaining budget." },
      { type: '\u{1F41B}', text: "Spend audit repairs across Compare and generation: Kimi/Gemini Compare gaps, GPT/xAI/Gemini image tracing, Sora/Veo video accounting, xAI TTS, cloud embeddings, hosted search, hosted-tool double-counting, OpenAI long-context/cache billing, and a Text→Image batch bug that multiplied an already-batched estimate by the image count a second time." },
      { type: '\u{1F50C}', text: "Ollama is now a local test/resource adapter: LocAI can probe or launch the daemon through its existing loopback launcher, discover installed models, run a $0 API smoke turn through Request Trace, report tokens/timing, and unload the model." },
      { type: '\u{1F4A1}', text: "Project contracts were amended where old absolutes had become harmful: unknown is not zero, local reads are not necessarily token-free, final wire behavior outranks stale docs, and cross-surface financial/request invariants may be centralized deliberately." },
      { type: '\u26A0\uFE0F', text: "Build-server npm registry DNS was unavailable, so the source passed a 207-file TS/TSX syntax pass, targeted strict runtime typecheck and 5/5 deterministic integrity tests here; full npm typecheck + Vite build remains the first local release gate." },
    ],
  },
  {
    version: 'v6.1.2.1',
    date: 'Sep 8, 2026',
    label: 'Previous',
    changes: [
      { type: '\u{1F41B}', text: "Fixed a crash on first render in v6.1.2: the Projects arm table read a constant declared further down the same function, so the app opened on the failure panel instead of the studio. The constant now lives at module scope where the ordering hazard cannot recur." },
    ],
  },
  {
    version: 'v6.1.2',
    date: 'Sep 8, 2026',
    label: 'Previous',
    changes: [
      { type: '\u{1F41B}', text: "Every surface tells a model how to read the rest of a file. v6.1.1 fixed the reader and left the sentence that announces truncation saying only \u201ctreat these as unread\u201d \u2014 so three of five seats dutifully reported the gap and stopped, on a Roundtable that cost real money. The header now names read_file, and Chat and Code have the tool for the first time, against the files attached in that conversation." },
      { type: '\u{1F41B}', text: "One price resolver. Spend chips looked up prices by exact model id, so a dated id from a live catalog priced at zero and moved nothing \u2014 not the chip, not the lifetime total, not the ledger. Family matching everywhere, and a model with no published rate now says \u201crate unknown \u2014 not counted\u201d instead of quietly reading zero." },
      { type: '\u{1F41B}', text: "The Hub can read a plan out of a reply that has prose around it, and a failed parse keeps the reply instead of eating the turn. Plan estimates now include reasoning tokens and tool rounds and are shown as a range \u2014 the old figure quoted $0.008 for a turn that cost fifty cents." },
      { type: '\u{1F41B}', text: "A one-role job skips planning entirely and says so; a crew with no Lead is blocked with an instruction rather than having one silently hired for it. Job files start with nothing in scope, the composer asks, and the job's project can be changed afterwards." },
      { type: '\u2728', text: "The Crew room: one column per member, what they were told word for word, what they are saying as it streams, every tool call inline, and who is waiting on whom. Board cards name what is happening \u2014 thinking, read_file, writing \u2014 with a timer, instead of an anonymous pulse." },
      { type: '\u2728', text: "The spend scoreboard is now the banner on the title row beside \u201cHub\u201d, at hero size, wrapping rather than truncating. Tips are per tab: starting a job, the crew, the work, the room, the money." },
      { type: '\u2728', text: "Projects is its own space. One surface, one list, and a picker for which model answers \u2014 open a chat another model started and you can carry it on rather than being told to go elsewhere. Five mounts and five nav entries became one." },
      { type: '\u2728', text: "Consolidate memory: hand old digests to a cheap crew that re-reads the source in full and writes one merged file, keeping what still holds and marking what it cannot verify. The originals are never touched." },
      { type: '\u{1F41B}', text: "Gemini turns can no longer hang \u2014 the one transport with no stream to watch now has a deadline of its own. And vite preview finally has the proxy table, so a built preview is a working app rather than a wall of 404s." },
    ],
  },
  {
    version: 'v6.1.1',
    date: 'Sep 8, 2026',
    label: 'Previous',
    changes: [
      { type: '\u{1F41B}', text: "Models can read a whole file. read_file returned the first 40,000 characters and said so in a footnote, so every agent reading a long handoff reviewed \u2014 and summarised into memory \u2014 its first 40%. It now takes a line range, states the file's real length, and names the exact call that fetches the next piece. Reconcile flags the digests written before this so you can retire them." },
      { type: '\u{1F41B}', text: "The Roundtable can finish a thought after using a tool. Its transport was the last one keeping a single tool call instead of a list, and it faked tool results as a new message rather than answering the response that asked \u2014 so a seat that said \u201cI'll read this now\u201d was cut off there, and billed. Rebuilt on the shape Projects uses." },
      { type: '\u{1F41B}', text: "A silent turn closes itself. If a provider sends nothing for three minutes the turn ends with an explanation instead of locking the composer until you press Stop." },
      { type: '\u{1F41B}', text: "Spend chips agree. GPT's session chip never moved (its bump was left to each caller), and project turns reached the per-project chip and nothing else \u2014 not the lifetime total, not the ledger. One writer per provider, from one table, on every surface." },
      { type: '\u{1F41B}', text: "Grok's cost shows up. The request never asked xAI for usage, so every Grok turn on the plain chat path priced at zero." },
      { type: '\u2728', text: "Repository roots. Point crews at a clone or another project by pasting its path: new roots are read-only until you say otherwise, and nothing outside this app's own source is watched by Vite, so a write there cannot reload the app under you." },
      { type: '\u2728', text: "See the diff before you apply it, and a patch that fails typechecking rolls itself back. Apply now backs up, writes, runs tsc -b, and restores the file if it fails \u2014 handing the compiler's error to the crew as its next task. Two cheap smoke presets prove the whole loop for pennies." },
      { type: '\u{1F41B}', text: "The pinned settings rail scrolls again. Max-token sliders are gone from chat, Compare and the Roundtable seats \u2014 the dollar ceiling is the bound. Saved prompts sit under the button that saves them; the Roundtable's stance text sits above its presets; work-log rows grow to fit what you opened." },
      { type: '\u2728', text: "Chats from another space carry that space's colour in the list and a stamp at the top of the transcript, so an old Grok conversation opened in GPT's space never reads as if it happened there. Word documents that Word names unusually now import, and every refused file says what to do instead." },
    ],
  },
  {
    version: 'v6.1.0',
    date: 'Sep 8, 2026',
    label: 'Previous',
    changes: [
      { type: '\u2728', text: "Hub Rev. 2. A job composer (goal, project, preset, crew, files in scope, settings, chaining), a stage strip that shows where the job is, and a scoreboard strip with actual, estimate, burn rate and each role against its ceiling. Every paid control says what it costs before you press it." },
      { type: '\u2728', text: "Estimates by logic, not by a model: list-price arithmetic on the Plan button, the Approve button, every task card and the job. Actual vs estimate is recorded per job and per task." },
      { type: '\u2728', text: "Role toolboxes come from the registry per provider and model: GPT tool search, hosted shell and skills; Gemini URL context; Claude web fetch and code execution; Grok X search and code. Computer/browser use is left out of unattended crews, and says why." },
      { type: '\u2728', text: "Repository access through the dev launcher (works in Chrome and Safari): crews can search, read and propose writes to the live source under an allowlist; every repository write waits for your approval and is verified with tsc -b. A Repository widget on every Account tab lets you browse, edit, download, delete and restore any file the crews can touch \u2014 previous versions are kept in .hub-backups." },
      { type: '\u2728', text: "Review gate, job ceiling, parallelism, memory scope (read everything or job-private) and output target (project files or repository) per job. Run notes fold into the project's memory at job end. Role and job presets, yours editable, built-ins protected, on the Hub Account tab." },
      { type: '\u2728', text: "Global Ledger (Hub sidebar): spend by day, estimate vs actual per job and the overrun trend, ceiling stops, cost per task class per model, and the savings each Lead named." },
      { type: '\u2728', text: "Send to Hub from any project chat and from the Roundtable's file log. Four new Roundtable tables: Build planning, Editorial review, Post-mortem / RCA, Design critique." },
      { type: '\u2728', text: "Memory: an archive tier models never read, and Reconcile \u2014 re-homes tiers orphaned by the project merge, archives duplicate digests and stray root files, and shows the plan before anything moves. Nothing is deleted." },
      { type: '\u2728', text: "Downloads: every project and Roundtable file row, every file card, and the whole project as a zip. Projects are listed by the space they were made in." },
      { type: '\u{1F41B}', text: "The settings rail no longer pushes the page when it opens. Role cards drag from a handle so the Lead button and the brief are clickable. The Hub chip carries every provider's tint, reversed from Compare." },
    ],
  },
  {
    version: 'v6.0.0',
    date: 'Sep 7, 2026',
    label: 'Previous',
    changes: [
      { type: '\u2728', text: "The Hub. A crew of roles \u2014 Lead, Implementer, Scribe, Reviewer \u2014 each bound to a model and a dollar ceiling you choose, working one goal in a shared project. The Lead plans; you approve the plan once; roles run in parallel; every write is a revision; a role at its ceiling stops; Stop aborts everything. Teams, Board (swim lanes, drag-and-drop, work breakdown, timeline) and Ledger, with the cost pinned at the top." },
      { type: '\u2728', text: "Projects are shared across every provider. One list, files and memory in common; each chat belongs to the model that started it and the others can read it. Claude can now work in the project Grok started without you copying files." },
      { type: '\u2728', text: "An append-only spend ledger behind the account chips: who, which model, which task, how much." },
      { type: '\u{1F41B}', text: "Light mode: the preview pane and Quick Ask were dark-on-dark because a panel colour token did not exist. It does now, in both schemes." },
      { type: '\u{1F41B}', text: "The approval card hovers over the conversation instead of shrinking it. The settings rail no longer opens when you close the preview pane, and the pane slides aside when the rail opens." },
      { type: '\u2728', text: "Quick Ask is a pill in the top bar; focus drops the tray." },
      { type: '\u2728', text: "Memory: one notes file per model per project (no more sprawl), and a manual Promote to core that verifies the copy before removing the original. Compact refuses before showing an empty card." },
      { type: '\u{1F41B}', text: "Gallery at scale: thumbnails no longer ride on the index, so selecting a collection or jumping the timeline does not rebuild every card. A health line names records without thumbnails." },
      { type: '\u2728', text: "Model sweep on the Account tab (free), Notes by tab as an Account widget, work-log rows that open and copy, generated images with Remove, projects\u2019 dollar ceiling defaulting to 0." },
      { type: '\u{1F3A8}', text: "npm run dev no longer starts ComfyUI. A Launch button on the unComfy and Forge pages asks the local launcher to start one \u2014 refused while the other is up." },
    ],
  },
  {
    version: 'v5.5.1',
    date: 'Sep 7, 2026',
    changes: [
      { type: '\u2728', text: "Every project can build. Turn on the Builder switch in a project's settings and any model \u2014 Grok, GPT, Gemini, Kimi or Claude \u2014 can write or edit its files. Off (the default) means the write tools are not offered at all." },
      { type: '\u{1F41B}', text: "Every write shows a card first. The v5.5.0 patch tool was described as passing through the approval card, but on the project path it did not \u2014 that is why the diff-and-Run test had never been seen. It has one now, with the diff drawn in it." },
      { type: '\u2728', text: "A preview pane. Click a file in a project, a roundtable, or the card a model leaves on its reply, and it opens in a pinned column beside the conversation: markdown rendered, code with line numbers, previous versions selectable. Drag its edge to resize; Esc closes it. It shares the screen with the settings rail." },
      { type: '\u2728', text: "Quick Ask, in the top bar from every space: a one-shot Gemini lookup on your key. It says whether the answer came from Google Search or from the model, and offers the paid Flash model if the lite one is rate-limited." },
      { type: '\u2728', text: "Memory can be compacted \u2014 a model proposes a shorter entry, you see the diff, nothing changes until you approve. The memory read budget is a slider in the Budget block and applies everywhere." },
      { type: '\u{1F3A8}', text: "Under the hood, the senders and the tool executor moved out of the app shell into their own modules, each declaring exactly what it depends on. Two stale-dependency bugs surfaced immediately and were fixed: re-entering a key on an Account tab now reaches the Roundtable and the image tool without a reload." },
      { type: '\u{1F41B}', text: "The \u201cLibrary state only\u201d export downloads. Its button was hidden by a check for archive entries, which that export has none of by design." },
      { type: '\u2728', text: "All-time spend can be set by hand on every account tab. Generated images have a Remove control." },
      { type: '\u{1F41B}', text: "The xAI Code tab offers grok-4.6, which xAI names as its coding model. Fable 5.1's description matches what it is for." },
      { type: '\u26A0\uFE0F', text: "Approval and security code (toolApproval, toolBridge, the write guard, vite.config, server/, hub/) can be read by a model and never written, enforced at the one place writes happen." },
    ],
  },
  {
    version: 'v5.5.0.3',
    date: 'Sep 7, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Restoring a backup restores the pictures. The first part of every export carried a second copy of every reference image and embedding in the whole library inside its app-state file \u2014 over a gigabyte of text \u2014 and reading it failed after the records were written and before any media was. That is why everything newer than one date arrived as a record with no thumbnail." },
      { type: '\u{1F41B}', text: "One bad file inside a backup no longer stops the rest. Media is restored first; collections, projects, memory and settings each restore on their own and are named if they fail. Re-importing an older broken part recovers its media." },
      { type: '\u2728', text: "Two new exports: \u201cSince a date\u201d re-exports every entry from a day you pick, with media, and \u201cLibrary state only\u201d carries collections, favourites, references, memory, settings and spend totals in a few megabytes \u2014 importable on its own." },
      { type: '\u{1F41B}', text: "Spend totals survive a restore. The app was reading them into memory once at startup, so the next paid turn wrote the old figure back over the imported one. The app now reloads after an import." },
      { type: '\u2728', text: "All-time spend chips on the xAI Account can be set by hand (\u270E set) \u2014 for after a migration, or to match the vendor console." },
      { type: '\u{1F3A8}', text: "The tool-rounds and dollar-ceiling block in project settings sits after reasoning effort and thinking, not between temperature and effort." },
      { type: '\u{1F41B}', text: "Wiping the gallery also clears embeddings, stars and archived documents, and no longer looks for a prefix nothing writes." },
      { type: '\u26A0\uFE0F', text: "Exports refuse to write a zip that would exceed 65,535 files or 4 GB, instead of producing one that cannot be opened." },
    ],
  },
  {
    version: 'v5.5.0.2',
    date: 'Sep 7, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Restoring a backup now tells you what each file contained, what came back, and what the backup did not carry at all \u2014 and it refuses the same part twice instead of accepting it and misbehaving." },
      { type: '\u{1F41B}', text: "Lifetime spend survives a migration. The rule that kept API keys out of an export was matching any name containing the letters \u201ckey\u201d, which caught your spend totals too." },
      { type: '\u{1F41B}', text: "Wiping the gallery now removes the full-size images as well as the thumbnails. It was leaving the largest files behind, attached to records that no longer existed." },
      { type: '\u{1F41B}', text: "GPT-6 Astra's Edit files switch reaches the request. The project send path listed seven tools by name and the new ones were not among them." },
      { type: '\u{1F41B}', text: "Astra no longer shows a temperature slider it cannot use \u2014 that setting was never being sent." },
      { type: '\u{1F41B}', text: "A space with no key opens on its account tab. Claude did not, so a fresh browser landed somewhere with nothing to do." },
      { type: '\u2728', text: "One budget control everywhere: tool rounds up to 40 and a dollar ceiling, whichever comes first. The max-token slider is gone \u2014 it cut answers off mid-sentence and the money is the bound that matters." },
      { type: '\u2728', text: "Save and load an individual memory file. Five projects and five chats each. Chats can be renamed." },
    ],
  },
  {
    version: 'v5.5.0.1',
    date: 'Sep 7, 2026',
    changes: [
      { type: '\u{1F41B}', text: "GPT-6 Astra's four switches \u2014 Edit files, Tool search, Hosted shell, Skills \u2014 turn on. The panel was reading from a hand-written list of eight tools that the new four were never added to, so the switches looked dead while the app was allowing them the whole time." },
      { type: '\u{1F41B}', text: "Astra can use this app's tools at all. It was missing from the list of models allowed to have them, so it had no memory and no image tool in projects \u2014 it was telling the truth when it said so." },
      { type: '\u{1F41B}', text: "LocAI opens in Chrome. A fresh browser with no key saved took a shorter path through the app than the one after logging in, and React refuses that." },
      { type: '\u{1F41B}', text: "A model can add to its own core memory file from inside a project again. Writes to it were being redirected into the project's own memory, where the file does not exist." },
      { type: '\u{1F41B}', text: "The spend ceiling and tool rounds are back in project settings \u2014 removed by accident with the token slider, which is why a model hit a limit with no control to explain it." },
      { type: '\u2728', text: "A full export now really is full: tiered memory, favourites, references, notes, stances and board layouts all travel, with a manifest listing what is inside. API keys are deliberately left out." },
      { type: '\u2728', text: "Projects can be renamed and deleted, not just chats." },
      { type: '\u{1F3A8}', text: "Project pages match the Roundtable: no dead band under the composer, and a new project reads from the top." },
    ],
  },
  {
    version: 'v5.5.0',
    date: 'Sep 6, 2026',
    changes: [
      { type: '\u2728', text: "A model can now edit your project files. GPT-6 Astra proposes an exact change, you see the diff, and nothing is written until you press Run \u2014 the previous version is kept in that file's history either way." },
      { type: '\u{1F41B}', text: "Adding something to a model's core memory adds it to that model's file instead of making a new one beside it. Three models did the same wrong thing on the same day and all three were doing exactly what the command implemented." },
      { type: '\u{1F41B}', text: "The project composer sits at the bottom of the conversation instead of floating over the page, and the conversation reaches it. It was pinned to the window, which is right on the chat pages and wrong here." },
      { type: '\u{1F41B}', text: "Tool calls and round markers appear inside a reply as it arrives, on every provider. The live turn had no id to match them against, so they were invisible until the turn finished." },
      { type: '\u{1F3A8}', text: "Memory now explains its own shape to the models \u2014 one store, one file each, yours is named after you \u2014 which is what stops them inventing their own filing system." },
    ],
  },
  {
    version: 'v5.4.1.2',
    date: 'Sep 6, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Claude has a memory tool. He never did \u2014 the app withheld its own on the assumption Anthropic's built-in one was being sent, and in projects it never was. He said so three times and was right every time." },
      { type: '\u{1F41B}', text: "GPT and Kimi projects answer every tool call they make. Only the last one was being answered, so any turn with two calls failed after you had paid for it." },
      { type: '\u{1F41B}', text: "Saving a note to the wrong folder saves it in the right one instead of failing. Models were being told they may only write inside a folder named after a random id, and giving up." },
      { type: '\u{1F41B}', text: "Models are told their own memory file by name, so they add to it instead of creating a new one each time." },
      { type: '\u{1F41B}', text: "The xAI account page fills the window. It was sitting inside a two-column grid, so the board could never be wider than half the page." },
      { type: '\u{1F41B}', text: "Approval cards are no longer clipped by the fix that made the project panes scroll." },
      { type: '\u{1F3A8}', text: "Project settings explain how memory works and show the work log. The composer is the width of the conversation, the conversation reaches it, and the waiting indicator says which model is thinking." },
    ],
  },
  {
    version: 'v5.4.1.1',
    date: 'Sep 6, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Asking a model what is in its memory works on the first try. The two commands the whole design leads with were being refused for not naming a file \u2014 which they do not take." },
      { type: '\u{1F41B}', text: "The project instructions you write on the Account page are actually sent now. They never were, which is why one model kept writing notes to the sticky pad instead of memory: it had never been told otherwise." },
      { type: '\u{1F41B}', text: "A tool call that fails still answers, so a turn cannot die silently after you have paid for it." },
      { type: '\u{1F41B}', text: "Unticking a project file means it \u2014 the model can no longer read it with a tool and bill you for the file you just excluded." },
      { type: '\u{1F41B}', text: "Project pages have three panes that scroll on their own. The panes were told to scroll last build and had no height to scroll inside." },
      { type: '\u{1F41B}', text: "A note written at one roundtable appears at that roundtable \u2014 it was being saved somewhere nothing displayed." },
      { type: '\u{1F41B}', text: "Account pages pick up their new layout instead of restoring the old saved one. Gemini and Kimi projects show their own prompt presets, not xAI's." },
      { type: '\u2728', text: "Word documents and images can be added to a project. Images ride as pictures the model can look at, not as text." },
      { type: '\u2728', text: "xAI now bills correctly above 200,000 tokens, so long roundtables stop under-reading. Sora and Imagine Quality show their retirement dates before you spend on them." },
      { type: '\u2728', text: "Roundtable seats remember their thinking setting, and saved stances can be renamed and deleted." },
      { type: '\u{1F3A8}', text: "The \u201cworking\u201d indicator sits inside the conversation and the model name is readable. A reply arriving scrolls with you. Approval cards are the size of the question." },
    ],
  },
  {
    version: 'v5.4.1',
    date: 'Sep 5, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Project tabs stop stuttering, lagging and crashing while you sit there. The tips panel was re-drawing the entire app in a loop, whether or not you were doing anything." },
      { type: '\u{1F41B}', text: "Models can finally use the memory commands added last build. The tool described them and the wire refused them, so the whole index-first design had never once run \u2014 which is why a model asked to check its memory reached for the sticky note instead." },
      { type: '\u{1F41B}', text: "Promoting a note to shared memory works, and being told no now explains how to do it rather than sounding like a wall." },
      { type: '\u{1F41B}', text: "Clear entries actually clears, and records who cleared it and when." },
      { type: '\u{1F41B}', text: "Each roundtable session gets its own sticky note instead of every table sharing one." },
      { type: '\u{1F41B}', text: "Claude's projects show the same guidance panel every other provider has had." },
      { type: '\u{1F41B}', text: "The project system prompt and the memory tool no longer tell the model two different things about reading files." },
      { type: '\u{1F3A8}', text: "Project pages have three panes that scroll on their own, like the roundtable \u2014 a long instruction no longer drags the conversation with it." },
      { type: '\u{1F3A8}', text: "The \u201cworking\u201d indicator sits inside the conversation instead of hiding behind the composer." },
      { type: '\u{1F3A8}', text: "Sending returns you to the bottom; a streaming reply only follows you down if you were already there." },
      { type: '\u{1F3A8}', text: "Approval cards float above the composer, capped in height, instead of pushing the conversation off screen." },
      { type: '\u{1F3A8}', text: "You can save your own roundtable stances beside the five built-in ones." },
      { type: '\u{1F3A8}', text: "Account pages fill the window on every provider, GPT's key, spend, tokenizer and console are four movable panels, and its duplicate console is gone. Compare opens on Chat." },
    ],
  },
  {
    version: 'v5.4.0',
    date: 'Sep 4, 2026',
    changes: [
      { type: '\u2728', text: "Tiered memory. A project or a roundtable now has memory of its own, separate from the shared store \u2014 findings, decisions and notes about files stay with the work that produced them, and models can still read and write the shared one." },
      { type: '\u2728', text: "Models start with an index instead of the whole store: a line per entry with a summary, who wrote it and when. They open only what they need, which is the difference between memory costing a few hundred tokens a turn and a few thousand." },
      { type: '\u2728', text: "After reading a long file a model can write down what is in it. Next time it reads the note instead of the file \u2014 and if the file changes, the note is flagged so that one gets re-read and the rest do not." },
      { type: '\u2728', text: "At a roundtable every seat shares one memory and can read the others' notes, with the writer's name on every line." },
      { type: '\u2728', text: "The API Console is on every provider's account page, not just xAI's." },
      { type: '\u{1F3A8}', text: "Compare shows each question once, with the five answers beneath it, instead of repeating the question inside every column. Older rounds fold away to the question alone." },
      { type: '\u{1F41B}', text: "Project chats scroll properly instead of running off the bottom of the page. The same fix reached Compare's panes." },
      { type: '\u{1F41B}', text: "Work log entries are readable in the settings rail, not just on the account page." },
      { type: '\u{1F3A8}', text: "The whole composer is clickable, not just the text box. Memory files gained a Clear entries button that keeps the file and its history." },
    ],
  },
  {
    version: 'v5.3.2.2',
    date: 'Sep 4, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The memory pane shows who wrote last, correctly. Every file's record shared one entry in storage, so two models writing at once could overwrite each other's \u2014 which is why a file could name the wrong model and a two-day-old time." },
      { type: '\u{1F41B}', text: "A project turn survives a reload. The reply was only saved once it finished, so a refresh mid-answer lost work you had already been charged for; it is now saved as it arrives." },
      { type: '\u{1F41B}', text: "Long project answers no longer slow the tab to a crawl. Each chunk was re-formatting the entire reply from the beginning." },
      { type: '\u{1F41B}', text: "Claude's project rail knows which model it is talking to. One mis-spelled provider name meant it listed no tools, never locked temperature, and skipped its own settings checks." },
      { type: '\u{1F41B}', text: "GPT projects open on the model you expect instead of whichever one happens to sort first \u2014 which is why they were briefly offering tools GPT-6 has and your key does not." },
      { type: '\u2728', text: "Projects gained reasoning effort and extended thinking, per model, and they reach the request. The max-tokens slider is gone: projects send the model's full budget and the dollar ceiling is the only limit you set." },
      { type: '\u2728', text: "A model this app knows but your key cannot use yet is shown greyed with the reason, instead of flashing once and vanishing. The list re-checks itself as you work." },
      { type: '\u2728', text: "File search can finally be switched on for GPT \u2014 there is now somewhere to paste the vector store id." },
      { type: '\u2728', text: "Every account page can show what its key returned and what this build left out." },
      { type: '\u2728', text: "Each space's own saved system prompts appear in its projects, under the instruction box." },
      { type: '\u2728', text: "Tool search, hosted shell and skills are offered on the GPT-5.6 family too, not only GPT-6." },
      { type: '\u{1F3A8}', text: "Projects show their rounds, so a turn that chains several tool calls reads as several. The Compare system-prompt box is now marked read-only, because Compare deliberately sends none and typing there did nothing." },
    ],
  },
  {
    version: 'v5.3.2.1',
    date: 'Sep 4, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Gemini can use this app's tools everywhere it is offered \u2014 Projects, Compare and the Roundtable were sending a schema Google refuses, so every tool failed together and looked like a Gemini problem rather than one unwelcome field." },
      { type: '\u{1F41B}', text: "A generated picture comes from the model that asked for it. In Compare and the Roundtable every request was borrowing xAI's engine, including xAI's own pane and GPT's, both of which have engines of their own." },
      { type: '\u{1F41B}', text: "A tool request inside a project can be answered. The approval card was waiting on a message that had not been written yet, which is why a turn could hang until you reloaded." },
      { type: '\u{1F41B}', text: "Stop in a project ends the turn immediately and clears anything waiting on you." },
      { type: '\u{1F41B}', text: "Projects opens at its full token ceiling instead of a chat-sized one. A long read was ending mid-answer with nothing on screen to say why." },
      { type: '\u{1F41B}', text: "The memory pane can no longer disagree with the file it is describing, and a write whose record fails to save now says so instead of going quiet." },
      { type: '\u2728', text: "Every project rail lists this app's tools, so a model that can make you a picture stops claiming it cannot. Tool switches also clear themselves when you pick a model that cannot host them \u2014 in Projects and in Compare." },
      { type: '\u2728', text: "GPT-6 Astra reaches the Code tab as well as Chat, and the GPT account page now shows exactly which models your key returned and which ones were left out." },
      { type: '\u2728', text: "A refused request leaves the whole response on the provider's account page \u2014 status, error type and request id \u2014 instead of one sentence in a bubble." },
      { type: '\u{1F3A8}', text: "Drop files straight onto a project's file pane." },
      { type: '\u{1F3A8}', text: "Tips now carry everything the interface told you once: what each tool does, which models enforce a shape, what effort costs. Generated from the same tables the rails use, so they cannot drift." },
      { type: '\u{1F3A8}', text: "Compare panes grow to fit long answers. Work logs are readable and scrollable on every account page, and the rails open showing them." },
      { type: '\u{1F3A8}', text: "Enter sends in project chats. Release Notes appear in every space." },
    ],
  },
  {
    version: 'v5.3.2',
    date: 'Sep 3, 2026',
    changes: [
      { type: '\u2728', text: "GPT-6 Astra, with a 1.05M context window and five reasoning levels. Long prompts bill at a higher rate above 272K tokens and the estimator now knows that, so your spend ceiling stops where it says it will." },
      { type: '\u2728', text: "Astra's new tools: tool search, hosted shell and skills. File editing is registered but not switched on yet \u2014 it needs somewhere to apply the changes, and that is the next build." },
      { type: '\u2728', text: "Gemini's File Search can finally be switched on: the rail has a box for the store name, which is the piece that was missing." },
      { type: '\u{1F41B}', text: "Kimi can finish a turn that uses a tool. The replayed conversation was carrying the answers without the questions they answered." },
      { type: '\u{1F41B}', text: "Gemini can use this app's tools alongside Google Search again \u2014 the API started requiring the combination to be requested explicitly." },
      { type: '\u{1F41B}', text: "Claude and Gemini projects can read their own files and use this app's tools. Both senders were quietly dropping the tools the workspace handed them." },
      { type: '\u{1F41B}', text: "Compare's Gemini pane calls tools instead of printing what it would have called." },
      { type: '\u{1F41B}', text: "The gallery stops blanking every thumbnail when you generate something new." },
      { type: '\u{1F41B}', text: "Multi-image edit and image edit price the source photos you add. They had been quoting a text-to-image run." },
      { type: '\u{1F41B}', text: "Compare's work log shows Compare's work. It was filtering five providers down to one." },
      { type: '\u{1F3A8}', text: "Compare keeps each pane's history instead of replacing it, so you can ask a follow-up without losing what you were comparing. Enter sends." },
      { type: '\u{1F3A8}', text: "Generated pictures appear in the pane or seat that asked for them, on every provider." },
      { type: '\u{1F3A8}', text: "The time spine scrolls, and follows the wall as you move through the archive." },
      { type: '\u{1F3A8}', text: "Tips open over the page instead of being clipped inside the heading. Escape or a click closes them." },
      { type: '\u{1F3A8}', text: "Tool rounds default to 10 everywhere, from one setting rather than two that disagreed." },
    ],
  },
  {
    version: 'v5.3.1',
    date: 'Sep 3, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Compare's side-by-side chat renders again. A pane's display glyph was being used as its identity, so the moment any pane started answering, the view looked up a colour under \u201c\u2726\u201d, found nothing, and took the whole page down." },
      { type: '\u{1F41B}', text: "Compare's approval cards appear under the pane that asked. They were being filed under the same glyph, so they matched nothing and never showed \u2014 with five models answering one prompt, a card in the wrong column is worse than no card." },
      { type: '\u{1F41B}', text: "Kimi can finish a turn that uses a tool. Moonshot's responses are stateless, so the second half of the turn was asking it to continue a conversation it had never stored; the transcript is replayed instead." },
      { type: '\u{1F41B}', text: "Opus 4.8 offers Adaptive thinking rather than a fixed budget. It was missing from the list of models that take the adaptive form and quietly fell through to the older shape." },
      { type: '\u{1F41B}', text: "Stop stands the turn down immediately instead of waiting for the network to agree, and records a diagnostic you can copy if a request keeps running anyway." },
      { type: '\u2728', text: "Every provider shows its rounds. \u201cRound 1 \u2014 memory\u201d and \u201cRound 2 \u2014 memory, memory\u201d were only ever written by Claude's transport; the others had the same information and never logged it." },
      { type: '\u2728', text: "Roundtable seats and Projects can use this app's tools \u2014 memory, images, notes \u2014 with the approval card appearing on the seat that asked." },
      { type: '\u2728', text: "Roundtable sends on Enter, like every other composer." },
      { type: '\u{1F3A8}', text: "Kimi is pink. The old coral was assigned arbitrarily and sat too close to Claude's clay at chip size; Claude's is true to Anthropic's brand, so Kimi moved." },
      { type: '\u{1F3A8}', text: "One status line above a reply instead of two. The model name and a rotating word were being printed by separate pieces of the page, so a turn could say it was thinking twice." },
      { type: '\u{1F3A8}', text: "Tips collapse into a pill beside the page heading instead of vanishing forever on first use." },
      { type: '\u{1F3A8}', text: "Nothing claims there are four models any more. Compare has five panes and shows however many you have keys for; the Roundtable presets no longer count the seats either." },
    ],
  },
  {
    version: 'v5.3.0',
    date: 'Sep 3, 2026',
    changes: [
      { type: '\u{1F41B}', text: "A chat page comes back to a Send button when a turn ends. After any reply that used a tool, the page could keep showing Stop forever \u2014 and a reload was the only way out." },
      { type: '\u{1F41B}', text: "The dollar ceiling holds for the whole turn, not just its first request. A reply that ran eight rounds of tools was only ever metered on the first one." },
      { type: '\u{1F41B}', text: "Stop reaches the part of a turn that happens after a tool runs. It had been a visible button with nothing behind it." },
      { type: '\u2728', text: "Compare's panes can use this app's tools, with the approval card in the pane that asked rather than on a page you cannot see." },
      { type: '\u2728', text: "Approval cards are cancelled per provider. Leaving one chat page used to silently decline every other provider's waiting card." },
      { type: '\u2728', text: "An image approval now tells you the model, the expected wait and the price before you run it." },
      { type: '\u{1F3A8}', text: "The account page accounts for Projects and Compare too \u2014 including the fact that Compare deliberately sends no system prompt." },
    ],
  },
  {
    version: 'v5.2.8.2',
    date: 'Sep 3, 2026',
    changes: [
      { type: '\u{1F41B}', text: "GPT can write memory in two hops without a red error. Hop 2 now stays on the Responses API and uses the effort setting currently on the rail, not the one from when the tab first loaded." },
      { type: '\u{1F3A8}', text: "The approval card (Add to tab note, and the rest) leaves after it runs. The work-log row in the bubble is the record; the card is only the ask." },
      { type: '\u{1F3A8}', text: "If a tab is waiting on you, that space\u2019s name in the Studio top bar bounces until you open it. The animation used to be wired to an older tab strip that Studio does not use." },
      { type: '\u{1F3A8}', text: "The provider\u2019s mark pulses under the bubble until the whole turn \u2014 tools included \u2014 is finished. That is why \u201cGrok is thinking\u2026\u201d used to vanish the moment the first tool row appeared." },
      { type: '\u2728', text: "Picking a model snaps every illegal pair off the rail: Extra effort on an older GPT, computer use on Haiku, Kimi temperature 0.7, Grok 4.6\u2019s missing effort ladder. Hosted tools are per model, not only per provider." },
      { type: '\u{1F3A8}', text: "Claude\u2019s switches, buttons and sliders wear the same clay as the top bar. They had been near-black because Claude was the only cloud space without an accent. Gemini and Kimi toggles now use the same blue and coral as their top-bar chips." },
      { type: '\u2728', text: "Claude and Kimi still offer Generate image. They have no image API of their own \u2014 the card routes to a neighbour that does (xAI Imagine). That stays." },
      { type: '\u2728', text: "Haiku 4.5 and Gemini Flash-Lite (including the -latest alias and 3.8 Flash) are in the grunt-work lineup. Haiku takes a thinking budget, not adaptive thinking." },
      { type: '\u26A0\uFE0F', text: "Codex is a model you pick (gpt-5.3-codex), not a tool. There is no Codex switch. Computer use is GPT-5.6 and the Claude models the toolset page lists; Haiku does not get it." },
    ],
  },
  {
    version: 'v5.2.8.1',
    date: 'Sep 3, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Kimi's footer no longer says \u201cGPT can make mistakes.\u201d Identity comes from who is speaking, not from whether the tab has an API prefix." },
      { type: '\u{1F41B}', text: "GPT actually writes memory, and the work log shows the path. He used to narrate a write that never ran \u2014 or run it under Grok's name if another tab was focused." },
      { type: '\u{1F3A8}', text: "Tool rows and assistant text interleave the same way on Grok, GPT and Gemini as they already did on Claude and Kimi. Save to Gallery sits under the reply, not in the middle of the actions." },
      { type: '\u{1F41B}', text: "A 502 is a dropped local connection, not the vendor rejecting you. The app retries once and says so. Raising the timeout would not have helped \u2014 a hung-up socket does not wait for a clock." },
      { type: '\u2728', text: "Spend chips say when they are estimating, and \u201cusage not returned\u201d instead of $0.00 when the API sent no counts. Claude's cache-hit rate for Fable 5.1 is modelled. OpenAI Sol/Terra/Luna and Claude Opus 4.5\u20134.8 prices match the 2 Sep 2026 lists." },
      { type: '\u2728', text: "Kimi can carry tools and thinking effort on one request via Moonshot's Responses API. If that endpoint is missing on the key, chat/completions stays as the fallback and the work log says so." },
      { type: '\u2728', text: "Computer use and Claude's browser toolset are available as human-in-the-loop: the model asks for a screenshot or a click, a card appears, you attach a picture or skip. LocAI does not take over the desktop." },
      { type: '\u{1F41B}', text: "GPT (and Grok on the same Responses path) no longer 400 on reasoning effort. The Responses API wants `{ reasoning: { effort } }`; we had been sending the Chat Completions name `reasoning_effort`." },
    ],
  },
  {
    version: 'v5.2.8',
    date: 'Sep 2, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Claude's Chat and Code tabs could not run any of this app's tools \u2014 no images, no saved prompts, no notes. Memory worked because it takes a different path, which is why this went unnoticed. Both are fixed, and the app no longer compiles if a tab forgets to wire its tools up." },
      { type: '\u{1F41B}', text: "Memory files show who actually wrote them. Three separate lists named the same five providers and disagreed, so a file could be named for GPT, signed by GPT, and credited to Grok. There is one list now." },
      { type: '\u{1F3A8}', text: "A tool-using turn is one reply again, not three. Each round used to start a new bubble, so you saw the tool rows, then an \u201cended without a written reply\u201d notice, then the answer." },
      { type: '\u2728', text: "Tool activity now appears where it happened in the reply. \u201cFirst, let me check both files\u201d reads above the read, not below it." },
      { type: '\u{1F41B}', text: "Edits to a memory file save. The history block at the top is generated, so anything typed into it was discarded on save \u2014 while looking perfectly editable. It sits above the editor now, marked as generated." },
      { type: '\u{1F3A8}', text: "The Claude rail said \u201cExtended thinking\u201d twice for two different controls; the first is Thinking effort. And every provider's system-prompt box asked how you wanted Grok to behave." },
      { type: '\u2728', text: "xAI and GPT can use memory in Compare. The Account tab's system-prompt card now also lists the Roundtable's five stance presets and states which text actually wins." },
      { type: '\u26A0\uFE0F', text: "The dev proxy change from the unreleased 5.2.7.6 has been rolled back. It was written to fix failures a network outage had caused \u2014 changing working infrastructure on a theory, which Ty stopped, correctly." },
    ],
  },
  {
    version: 'v5.2.7.5',
    date: 'Sep 2, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Kimi can use tools and memory. Her chat tab was the only one that never passed the app the handler it needs to run them, so no tools were ever attached to her requests \u2014 she had been telling the truth every time she said she couldn't see any." },
      { type: '\u{1F41B}', text: "GPT replies again. After running a tool, the follow-up request still offered tools but had nowhere to put a second request \u2014 so when it wanted to write a second memory the turn ended in silence. The follow-up is a full round now, and on the last permitted round tools are withheld so the model has to answer in words." },
      { type: '\u2728', text: "A turn that ends with no reply says why instead of showing an empty bubble." },
      { type: '\u{1F3A8}', text: "The tab that needs you bounces, using the same animation the failed-generation chip has always used." },
      { type: '\u2728', text: "Claude and Kimi can write memory from the Compare tab too. xAI and GPT can't there yet \u2014 their follow-up machinery lives in the single-provider chat pages \u2014 and the tips say so rather than leaving you to find out." },
      { type: '\u2728', text: "Claude Fable 5.1 added, with thinking and effort controls that point releases were previously excluded from." },
    ],
  },
  {
    version: 'v5.2.7.4',
    date: 'Sep 1, 2026',
    changes: [
      { type: '\u{1F41B}', text: "GPT's memory writes complete. Two things were wrong at once: it was told its file was named \u201cCore_Memories_<You>.md\u201d and reasonably wrote that as \u201cAssistant\u201d, giving a path that did not exist; and when it asked for two tools at once, the app replied before the model had finished asking for the second. Its file is named outright now, and answers wait until the reply has finished asking." },
      { type: '\u{1F41B}', text: "The welcome screen's hover card is readable in light mode. It has a fixed dark background but was using the page's text colours, so in light mode it was dark text on a dark card." },
      { type: '\u{1F4A1}', text: "When a model is sent no tools, the work log now says why \u2014 how many were declared, whether a handler was attached, how many rounds remained. Kimi reporting \u201cno functions were passed to me\u201d could previously mean either the model was wrong or the app was; now it is answerable." },
    ],
  },
  {
    version: 'v5.2.7.3',
    date: 'Sep 1, 2026',
    changes: [
      { type: '\u{1F41B}', text: "GPT's tool turns stop failing. When it asked for two tools at once \u2014 which it does whenever it can \u2014 this app answered one of them, and OpenAI requires every request in a reply to be answered together. It looked intermittent because it only happened when the model was being efficient." },
      { type: '\u{1F41B}', text: "Kimi is sent an effort level it recognises. K3 accepts only low, high and max \u2014 there is no \u201cmedium\u201d and no way to switch its thinking off \u2014 and this app was sending OpenAI's words. Requests also state plainly that tools may be used, and the work log now lists what was attached on Kimi's route, which it never did before." },
      { type: '\u{1F41B}', text: "Maths renders for every model, not just Gemini. Kimi writes the other standard LaTeX brackets and they were arriving as raw text." },
      { type: '\u2728', text: "Ask GPT for a picture and GPT makes it, filed under GPT. Claude and Kimi still borrow Grok's, because neither has an image model at all \u2014 and they say so." },
      { type: '\u2728', text: "A reply in flight now shows a changing line \u2014 Thinking, Weighing it up, Drafting \u2014 so a long pause reads as work rather than a hang. It costs nothing: the words are picked here, not asked for." },
    ],
  },
  {
    version: 'v5.2.7.2',
    date: 'Sep 1, 2026',
    changes: [
      { type: '\u{1F41B}', text: "GPT can use memory and the other tools again. It was being sent them on an endpoint that refuses tools whenever a reasoning effort is set \u2014 which is always. The app now works out which endpoint can serve everything a request is carrying, rather than guessing from one setting, and says which one it chose in the work log." },
      { type: '\u{1F3A8}', text: "Every Account tab is a full widget board, edge to edge. The provider cards were previously stuck inside a two-column grid, which is why they hugged one side with dead space beside them. Every pane can be moved and resized now, and the Arrange button sits above the board rather than in it." },
      { type: '\u2728', text: "The work log has its own Account pane with room to read, and the version in the settings rail is capped so it cannot push everything else off the bottom." },
      { type: '\u2728', text: "Models show that they are thinking while a reply forms, so a long pause no longer looks like a hung request." },
      { type: '\u{1F41B}', text: "\u201cCancelled\u201d now says who cancelled: you, the turn's spending ceiling, or the connection dropping." },
    ],
  },
  {
    version: 'v5.2.7.1',
    date: 'Sep 1, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Grok, GPT and Kimi can write to memory. When no web search or code tool was switched on, their requests took a different route inside the app \u2014 and on that route the memory tool was being offered to Kimi alone and dropped for everyone else. Whether memory worked depended on an unrelated toggle, which is why it looked like Grok had lost the ability." },
      { type: '\u2728', text: "Each model now keeps its own memory file, and there is one shared file they can all read \u2014 written to only when you ask. A file per model means an entry cannot be misattributed: the file is the name." },
      { type: '\u2728', text: "Entries are signed and timestamped by the app, to the minute, rather than by the model. That is why one signed itself \u201cAssistant\u201d: it was being asked for a name it does not reliably know." },
      { type: '\u2728', text: "Memory is on by default." },
      { type: '\u2728', text: "Every system prompt this app adds to your requests is now visible and editable in the Account tab, per provider \u2014 including the roundtable's. It is sent on every turn and you are billed for it, so it belongs on screen rather than in the source." },
      { type: '\u{1F41B}', text: "The Cancel button works on Image \u2192 Image and Multi-image edit. It was wired to an empty function; the same bug was fixed on Text \u2192 Image two years of builds ago and its neighbours were missed." },
      { type: '\u2728', text: "Pictures generated by Claude, Kimi and Gemini appear in the conversation, not only in the Gallery. Only Grok's route ever handed the image back to the chat." },
      { type: '\u{1F41B}', text: "Claude and Kimi show real session spend instead of $0.00, and Compare lists all five." },
      { type: '\u{1F3A8}', text: "The Account board gains and loses columns with the window and packs panes into the gaps instead of stopping at two per row, and \u201cArrange panes\u201d looks like a button now." },
      { type: '\u{1F41B}', text: "The tab that needs you pulses on itself rather than drawing a ring outside its own edges, which is why you could not see it." },
    ],
  },
  {
    version: 'v5.2.7',
    date: 'Sep 1, 2026',
    changes: [
      { type: '\u2728', text: "Memory files keep a full history of who wrote to them, not just who wrote last \u2014 which is why the panel used to credit one model for everyone's work. Every contributor is now named at the top of the file, so the models can see each other's entries too." },
      { type: '\u{1F41B}', text: "GPT and xAI write to memory without asking first, like the others already did. GPT's turn was stopping dead waiting for an approval it should never have needed." },
      { type: '\u2728', text: "The shared file has a name: Core_Memories.md. Models are told to append to it and sign their entries, and your existing file has been renamed to match. You can rename memory files yourself from the Account tab, and the history follows the file." },
      { type: '\u{1F41B}', text: "The tab that needs you now actually ripples. It never fired for anyone \u2014 the notice was filed under one name for a space and looked up under another. Approval requests also stay in the space that raised them instead of following you around." },
      { type: '\u2728', text: "The Account tabs are arrangeable. Press \u201cArrange panes\u201d, drag them by the title bar, and make them wider or narrower; your layout is remembered per space." },
      { type: '\u2728', text: "Maths renders as maths. Also numbered and nested lists, block quotes, rules, keyboard keys, subscripts, collapsible sections, HTML entities and escaped characters \u2014 all of which used to arrive as raw source." },
      { type: '\u{1F3A8}', text: "The Welcome screen's colour change eases in and out instead of snapping. It was a hard cut on every hover." },
      { type: '\u{1F41B}', text: "Ask Gemini for a picture and Gemini makes it. Every space was routing image requests through Grok, so the Gallery credited the wrong model. Claude and Kimi have no image model of their own, so they still borrow Grok's \u2014 and now say so." },
      { type: '\u2728', text: "The Roundtable rail gains per-seat agentic notes and the MCP server panel, and the prompts no longer claim there are four models at the table." },
      { type: '\u{1F3A8}', text: "Account moved to the top of the sidebar, above Gallery, in every space." },
    ],
  },
  {
    version: 'v5.2.6.1',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Memory edits stick now. Files were shown with a short history block above them, and that block was being counted as part of the file \u2014 so adding a line \u201cat the top\u201d put it inside the history block, which was then discarded on save. The edit reported success and vanished. The history is printed above the file now and is no longer something an edit can land in." },
      { type: '\u{1F41B}', text: "Gemini answers in its own blue again. Moving it onto the shared chat page in 5.2.6 meant it inherited a colour lookup that only knew four providers and treated anything unfamiliar as GPT." },
      { type: '\u2728', text: "The Roundtable shows each seat's tokens, time and cost under its reply, and the tool calls, memory writes and approvals it made \u2014 attributed to the seat that made them." },
      { type: '\u2728', text: "Projects and Compare get the same activity detail under their replies as the chat tabs." },
      { type: '\u{1F41B}', text: "Compare was reporting Gemini as free. It bills per token like everything else and now says so, using the same price list the Gemini tab uses." },
    ],
  },
  {
    version: 'v5.2.6',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u2728', text: "Gemini's chat tab is the same tab as everywhere else. It had its own page, which is why four builds of improvements \u2014 the prompt drawer, the work log rows under replies, the turn budget, the composer details \u2014 all reached every other space and stopped there. Its own tools, its own settings and its citations stay Gemini-specific; everything else is now shared. One thing it loses for now: replies arrive complete rather than typing themselves out." },
      { type: '\u{1F41B}', text: "Memory edits work again. Files are shown with a short history block at the top that isn't part of the stored file \u2014 so when a model quoted a line to edit, the quote couldn't be found and the edit failed silently. Reading and writing now agree on what the file is." },
      { type: '\u2728', text: "A memory self-test in every Account tab. It creates, reads, edits, inserts, checks provenance, tries a write it should refuse, and deletes \u2014 with a pass or fail for each. No model, no tokens, one click." },
      { type: '\u{1F41B}', text: "The Use button on saved prompts works in Claude, Kimi and Gemini chat. It was a list of pages that had never been extended past GPT, with everything else falling through to a path those tabs don't read." },
      { type: '\u{1F41B}', text: "Your Gemini key is out of the URL. It was appended to every request as a query parameter, which is why it appeared in the terminal log \u2014 it travels as a header now. A hung connection is also retried once instead of surfacing as a 502." },
      { type: '\u2728', text: "The work log says who did what: every row carries the provider that made the call, and shows only the current space by default." },
      { type: '\u2728', text: "Numbered lists, nested lists, block quotes and horizontal rules render properly, and links are clickable \u2014 including citations from MCP servers, which arrive without a domain and would otherwise have pointed back at this app." },
    ],
  },
  {
    version: 'v5.2.5.1',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Gemini works again. Yesterday's fix stripped a field Google rejects, but it also stripped the names of every tool's own arguments \u2014 leaving a list of required arguments that no longer existed. One 400 traded for another. Both are gone now." },
      { type: '\u2728', text: "Chat and code tabs get the full prompt library in their composer drawer: edit, delete, version history and send-to-tab, exactly as the image and video tabs have. They had a simpler, load-only list; there is now one implementation for both." },
      { type: '\u2728', text: "Every request logs the tools it carried. If a server or a memory tool reached the provider, the work log says so by name \u2014 so you never have to ask a model what tools it has, which it answers unreliably." },
      { type: '\u{1F3A8}', text: "The xAI account page is laid out in two columns instead of one long stack, with the reading-heavy panels spanning the full width." },
    ],
  },
  {
    version: 'v5.2.5',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Memory works in the GPT and xAI spaces. It never had \u2014 those two ask for a tool a different way to Claude, Kimi and Gemini, and that second path had no memory handler at all, so every attempt came back \u201cUnknown action\u201d. That is why your shared file only ever said \u201clast written by Claude\u201d: nobody else had managed to write to it." },
      { type: '\u2728', text: "Memory files now carry their own history at the top \u2014 who started the file, who wrote to it last, how many times \u2014 so the models can see each other's edits rather than only you seeing them. The app maintains that block; a model cannot edit it." },
      { type: '\u{1F41B}', text: "Your saved prompts appear in the tab you saved them in. The composer drawer was matching prompts by a name prefix that only ever matched xAI's chat tab and the built-in starters, so anything saved in Claude, GPT or Kimi chat was invisible everywhere. It now uses the same scoping the prompt library has always used, including sending prompts between tabs and spaces." },
      { type: '\u{1F41B}', text: "Gemini can use this app's tools. Every tool-carrying request was being rejected outright because Google's schema does not accept a field the other four providers require \u2014 one unwelcome key, and all four tools failed together." },
      { type: '\u2728', text: "On Gemini 3 and newer, this app's tools and Google Search, code execution and URL context now work in the same turn. They used to take turns." },
      { type: '\u{1F41B}', text: "Remote MCP on Gemini is settled: Google's older endpoint, which this app uses, rejects it outright. The panel stays and says so plainly rather than pretending. It returns when we move to their newer API." },
      { type: '\u2728', text: "Every MCP call now appears as its own line with its arguments and result \u2014 and a call that failed is shown as a failure. MCP servers return errors as ordinary successful results, so a failed lookup used to render with a green tick." },
      { type: '\u2728', text: "A space that is waiting on you ripples in the top bar. Turns that stop for an approval no longer depend on you happening to be looking at the right page." },
    ],
  },
  {
    version: 'v5.2.4.1',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Pinning the rail shifts the page again in the xAI space. Entering xAI without landing on a specific page set a \u201cshowing the welcome screen\u201d flag that nothing cleared, and the layout kept treating every xAI page as a home page \u2014 which is why it only broke after you had visited another provider first." },
      { type: '\u2728', text: "Gemini has the full settings rail: the agentic switches, the turn budget, the work log, memory, and the MCP panel back. Its rail was a separate component and had quietly missed three builds of improvements. There is now one shared section, so no space can miss the next one." },
      { type: '\u2728', text: "The turn budget moved to the top of the agentic section, where you can find it. It was below three paragraphs of explanation." },
      { type: '\u{1F4A1}', text: "MCP now reports itself. The servers attached to each request, and the tool list the provider says it found on them, both land in the work log \u2014 so \u201cno MCP tools this session\u201d can be checked against what actually happened instead of taken at the model's word." },
      { type: '\u2728', text: "Memory has a proper manager in every Account tab: read any file, edit it, delete it, or clear the store. Every file shows who wrote it last, who started it, and how many times it has been changed \u2014 five models sharing one set of notes needs a paper trail." },
      { type: '\u{1F41B}', text: "The diagnostics panel no longer runs a live image generation to prove something settled months ago. It was charging you every time you smoked the app." },
      { type: '\u{1F4A1}', text: "Projects and roundtables start scope-only: core memories are off by default there, and the tips panel says so. Reading shared notes costs tokens on every turn that opens them." },
    ],
  },
  {
    version: 'v5.2.4',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Pinning the settings rail shifts the page again. If your system has Reduce Motion switched on, the rail pinned itself and never told the rest of the app \u2014 so it stayed an overlay sitting on top of the page instead of taking a column of its own." },
      { type: '\u{1F41B}', text: "MCP servers now actually reach GPT and xAI. Every provider was being sent Anthropic's format for a server connection, which the others quietly ignore \u2014 which is why a correctly configured DeepWiki produced \u201cno MCP tools attached this session\u201d on both. Gemini is now honestly marked as unsupported rather than offering a connection that goes nowhere; that returns when we move to Google's newer endpoint." },
      { type: '\u2728', text: "Five MCP servers you can add in one tap \u2014 DeepWiki, Context7, GitMCP, Semgrep and Hugging Face. All remote, all working with just a URL. Adding your own server is unchanged and sits right below them." },
      { type: '\u{1F41B}', text: "The session figure in the top bar was showing your lifetime spend for Claude and Kimi, which is why it never matched the message beneath it. Both numbers were right; the chip was reading the wrong one." },
      { type: '\u{1F41B}', text: "Gemini turns that used tools were under-reporting their cost \u2014 only the last round was counted. Every round is now summed, and multi-round turns everywhere add up their tokens instead of showing the final round alone." },
      { type: '\u{1F41B}', text: "xAI's per-call charges for web search, X search and code execution now count toward your spend, not just the work log. They are billed on top of tokens and the model decides how many to make." },
      { type: '\u2728', text: "Every tool operation gets its own line under the reply \u2014 what was asked, what ran, what came back, and for memory, exactly which file was written. If a line is there, it happened: these come from the code that did the work, not from the model describing it." },
      { type: '\u2728', text: "A budget for a single turn: how many tool rounds it may take, and how many dollars it may spend before stopping. Six rounds was never enough for real work and was never adjustable." },
      { type: '\u{1F41B}', text: "Kimi and Gemini can finally use this app's tools. They were enabled in 5.2.3 but a second, older gate still excluded them, so the feature shipped unreachable. Cheaper models \u2014 Haiku, the mini tiers \u2014 are no longer blocked from tools either; every call still needs your approval." },
      { type: '\u{1F4A1}', text: "The memory panel now tells you what your stored notes cost to read, in tokens and in dollars per turn. Storing is free; reading is not." },
    ],
  },
  {
    version: 'v5.2.3',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The Gallery no longer keeps showing a search you already cleared. Ranking a large archive by meaning takes a few seconds; clear the box during that window and the finished search would arrive anyway and re-filter the wall \u2014 an empty search box, eighty cards, and no obvious way back. A result now only lands if it belongs to the query still in the box, and while one is showing there is a chip saying which query and offering to show everything." },
      { type: '\u{1F3A8}', text: "One search bar. There were two, bound to the same box of text, and only one of them ran a semantic search \u2014 which is why it sometimes seemed not to work at all. The filter bar keeps the search, the \u2726 toggle now sits beside it." },
      { type: '\u2728', text: "Saved conversations are documents now. A roundtable or project chat you save to the Gallery keeps its full text \u2014 previously anything past 2,000 characters was never written at all \u2014 renders with proper headings per speaker, and scrolls. The card shows how the conversation opened. Entries saved before this build show what was kept and say so plainly." },
      { type: '\u2728', text: "Kimi and Gemini can use this app's tools. They always could as models; what was missing was the loop on this side. Both now ask, wait for your approval on the same card every other space uses, and carry on with the result." },
      { type: '\u2728', text: "Memory works in every space, over one store. Claude uses Anthropic's own memory tool; xAI, GPT, Gemini and Kimi get the same six commands as a function they can call. A note one model writes, another can read. It never leaves this browser, and the whole store is readable and erasable from any of their rails." },
      { type: '\u2728', text: "Every space explains what it can do. The agentic panel is no longer Claude-only: each provider lists its own switches, the things that need no switch (chaining, parallel calls, reasoning carried between tool calls), and its own real limits \u2014 Gemini's built-in tools stepping aside for custom ones this build, Kimi and Gemini having no remote MCP." },
      { type: '\u{1F4A1}', text: "xAI charges per tool call on top of tokens \u2014 about half a cent per search or code run. Those now appear individually in the work log with their price, so an agentic turn shows what it actually cost. They are not yet added to the spend total; that meter moves in a build of its own." },
    ],
  },
  {
    version: 'v5.2.2.1',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Opening an image Claude generated for you no longer breaks the Gallery. The cost recorded on those entries was a whole estimate object \u2014 a low, a high and a label \u2014 where a single number belonged, and the detail view tried to round it. The card, the thumbnail and the prompt were always fine; only opening it failed. New entries store the midpoint, and older ones now simply omit the cost line instead of taking the page down with them." },
    ],
  },
  {
    version: 'v5.2.2',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "New generations appear in the Gallery again. They were always being saved \u2014 nothing was ever lost, and a page reload would have shown them \u2014 but the Gallery only re-read the archive when a counter changed, and that counter was built from the session list, which stops growing at fifty entries. Anyone past their fiftieth generation had a Gallery that never refreshed. It now hears about the write itself, from the one place every save goes through." },
      { type: '\u{1F41B}', text: "Semantic search stops hanging on \u201cChecking index\u201d. Before every search it checked which prompts were already indexed by fetching them one at a time \u2014 thousands of separate reads on a large archive. It reads them in one pass now. Clearing or wiping the index is the same fix." },
      { type: '\u{1F41B}', text: "The Gallery\u2019s second search box behaves like the first. The filter bar\u2019s box did not run a semantic search on Enter and did not exit semantic mode when you cleared it \u2014 so an empty search box could keep showing eighty results with no obvious way back. Both boxes now do the same thing." },
      { type: '\u2728', text: "A work log in the rail. Every tool this session: what the model asked for, what you allowed, what came back, how long it took, and each round of a chained turn. It sits beside the conversation rather than inside it, because text in a transcript is re-sent, and re-paid for, on every later turn." },
      { type: '\u2728', text: "Claude can keep notes between conversations. Switch on Memory in the rail and it writes what it learns to a private store in this browser \u2014 nothing leaves the machine, every write is in the work log, and you can read or erase the whole thing from the same panel." },
      { type: '\u{1F41B}', text: "Claude\u2019s reasoning survives a tool call. When a turn used a tool, the thinking it had done beforehand was being thrown away, so the second half of the turn started over and you paid for the same reasoning twice. It is now carried across, which is both cheaper and more coherent on multi-step work." },
      { type: '\u{1F3A8}', text: "Tool approvals look the same everywhere. Claude\u2019s asked with a plain browser pop-up and a slice of raw JSON; every other model asked with a proper card you can read, edit and cost. Claude uses the card now. Nothing runs without you pressing Run, exactly as before." },
      { type: '\u2728', text: "The Roundtable has a settings rail: temperature, max tokens and effort for each seat, with the controls a given model cannot honour shown disabled and explained rather than hidden. The roundtable panel itself is unchanged. There is also a how-to-use panel there covering what a roundtable is for, how the builder role turns argument into files, and where the money goes." },
      { type: '\u{1F41B}', text: "Gemini\u2019s roundtable seat was being sent neither a temperature nor a token limit while every other seat was. It now gets both." },
      { type: '\u{1F4A1}', text: "Two things Claude could already do that nothing on screen admitted to: it chains tools inside a single reply (search, then run code on what it found, then answer) and it can call several at once. Both are explained in the rail, along with which of them need a switch \u2014 neither does." },
    ],
  },
  {
    version: 'v5.2.1',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The Gallery scrolls again, and a date on the spine jumps to it again. Both were one bug. The wall is bounded by the column it sits in, which is bounded by the page, which is bounded by the window \u2014 and 5.1.9 slipped a new wrapper into that chain when it made every tab keep its work. The wrapper had no height of its own, so the chain went slack from there down and the wall simply grew to fit all 4,200 cards. Nothing overflowed, so there was nothing to scroll, and jumping to a date had nowhere to jump to. The wrapper now carries the height it interrupted." },
    ],
  },
  {
    version: 'v5.2.0',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "Welcome is a door, not a generator. The centre prompt box, Make/Using chips and Make-it button are gone. A branding banner (wordmark, version, Open workspace) sits above the question. Seven destination cards \u2014 xAI, GPT, Gemini, Kimi, Claude, Compare, and one local backend \u2014 open the workspace. Hovering a card tints the honeycomb; Compare gets the same multi-colour wash as the Compare page. The top bar still has eight tabs once you are inside: Forge and unComfy stay two spaces; Welcome collapses them to whichever is live, defaulting to unComfy purple." },
      { type: '\u{1F3A8}', text: "The archive strip shows sixteen random stills, still flipping on the same 15-second beat as the tagline, still pausing under the cursor. Video, saved chats and Reference Builder contact sheets stay out of it. Hover still opens the metadata card, with Open and Redo both on the card." },
      { type: '\u{1F3A8}', text: "The honeycomb on Welcome actually moves. It was already a living field, tuned so quiet that the cursor lamp was what you noticed. Welcome-only: stronger drift, a standing subdivision, louder rest brightness, a pulse every four seconds. Chat, Gallery and every working screen are unchanged \u2014 the extra motion is gated on a flag that is zero everywhere else." },
      { type: '\u{1F3A8}', text: "Account tabs fill the window. The 1100px cap that left a field of honeycomb on a wide monitor is gone, on every Account tab, not just xAI. Cards pair on a wide screen; spend, diagnostics and semantic search take the full width." },
      { type: '\u{1F3A8}', text: "Spend chips no longer mix. This session is one row, all-time is the row below it. Same ledger on every Account tab, so xAI and Compare pick it up together and GPT / Gemini / Kimi / Claude keep showing only themselves." },
    ],
  },
  {
    version: 'v5.1.9.1',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "npm run dev is the local launcher again. 5.1.9 had overwritten it with a hosted-preview start that bound Vite to all interfaces on port 8080 and never started ComfyUI. Your machine's command is unchanged from 5.1.8: it starts ComfyUI on 8188 (that port was never moved) and Vite on 5173, which is the address your Gallery is stored against. Open localhost:5173 as before \u2014 a different port is a different archive, not a missing one." },
    ],
  },
  {
    version: 'v5.1.9',
    date: 'Aug 31, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Tabs keep their work when you leave them. A crash-guard added in 5.1.7.2 was wiping every tab on each navigation \u2014 drafts, sources, un-run prompts, in-flight results \u2014 by remounting the whole page tree so a previous error would clear. The guard still catches a throw and still clears the error when you move; it no longer throws away the other tabs to do it. Going back to Welcome after you have started work also leaves those tabs intact." },
      { type: '\u{1F41B}', text: "The studio actually opens after you paste a key. Login used to skip seven pieces of setup that the rest of the app needs, so the moment you entered, React stopped rendering and the crash panel came up. Those steps now run on the login screen too, which costs nothing you can see and means entering the studio is the same app, not a second one." },
      { type: '\u{1F41B}', text: "Projects, Gallery, Reference Builder and every Account tab now stay mounted the same way the generate and chat tabs already did, so a project chat, a gallery search, or a key you were halfway through pasting is still there when you come back. Hidden project workspaces no longer fight over the settings rail." },
      { type: '\u2728', text: "Account tabs agree on what they show. xAI and Compare list current and all-time spend for every provider. GPT, Gemini, Kimi and Claude show only their own. The smoke diagnostic and the semantic-search picker sit on every account tab, including Claude, which had neither." },
      { type: '\u{1F41B}', text: "Semantic search actually runs. The xAI account tab was treating your xAI key as an OpenAI key, so the cloud option looked available and then failed. Local embeddings now pin the WASM backend (they were hanging on a Node package the browser cannot load) and there is a Test button that embeds a sample phrase so you can see the model load, or the error, without opening the Gallery." },
      { type: '\u{1F3A8}', text: "Account pages use the width they have. Key and spend sit as a pair on a wide screen instead of a 720px column in a sea of honeycomb, and GPT no longer repeats xAI\u2019s spend chips." },
    ],
  },
  {
    version: 'v5.1.8',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u2728', text: "When a model generates an image for you in chat, the picture now appears in that conversation instead of only landing silently in the Gallery. The gallery entry also records which model made it and what it cost, so an image you find later can tell you where it came from." },
      { type: '\u{1F41B}', text: "The export menu no longer opens cropped. It was drawn inside the session list, which scrolls and clips \u2014 so the menu was cut to a sliver. It now escapes that container entirely and anchors to the button wherever the page has scrolled." },
      { type: '\u2728', text: "Roundtable sessions and project chats can be saved to the Gallery, not just exported to a file. That is what makes clearing a session safe when you are at the cap: the conversation stays searchable in the app rather than surviving only as a download you have to remember making." },
      { type: '\u{1F3A8}', text: "Notes by tab are compact. Each note used to take a full-width block with its name and text stacked, so a handful of short notes filled the top of the screen. They are chips now \u2014 name and text on one line, flowing to fill the width, with the full note on hover." },
    ],
  },
  {
    version: 'v5.1.7.3',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The xAI space opens. An archive entry saved before this app started recording costs has no cost on it, and the recent-work rail printed that figure without checking \u2014 so it crashed on the first old entry it met. The rail only appears in the xAI space, which is why every other space opened fine and this looked like an xAI problem when it was an archive one. An entry with no recorded cost now shows a dash, because \"nobody wrote down what this cost\" and \"this cost nothing\" are different facts." },
      { type: '\u{1F41B}', text: "Opening a generation from the Welcome screen shows its image again. The detail card was reading the picture off the entry itself, but archive images do not live there \u2014 they are stored separately and fetched on demand. Cards in the grid fetch them; this card did not, so anything opened straight from Welcome arrived with no preview, and since the image is also the click target, no way into the lightbox either. One missing lookup, both halves of the symptom." },
    ],
  },
  {
    version: 'v5.1.7.2',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u{1F41B}', text: "No screen in this app can go blank again. Every page is now wrapped so that if something fails to render, you get a panel naming what broke and where, with a button to copy the report \u2014 instead of a white page. The top bar and sidebar stay alive too, so you can navigate away from a broken view rather than losing the whole app. This does not make the underlying bug disappear, but it turns \"it went white\" into something that can be fixed in one pass instead of three." },
      { type: '\u26A0\uFE0F', text: "The xAI space failure is not yet located. Three releases have now shipped with a blank page, twice because I fixed the instance I could see rather than the class, so this build gives you the diagnostic instead of another guess: open the xAI space and the panel will name the component. Send that and it gets fixed exactly, once." },
    ],
  },
  {
    version: 'v5.1.7.1',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Projects opens. The previous fix moved the offending code above one early exit and there were two \u2014 it still sat below the first, which fires while projects are still loading. Verified this time against every exit in the component rather than the one I happened to be looking at." },
      { type: '\u2728', text: "Gemini stops paying for a model that will not answer. If a model fails all its retries, the app remembers that for the session and goes straight to the working one next time \u2014 so you pay the twelve-second wait once instead of on every message. It is forgotten on reload, so a model that recovers gets used again." },
      { type: '\u2728', text: "New chats default to \"Gemini Flash (latest)\", which is Google's own routing alias for whichever Flash is currently serving. That also answers why the list looks redundant: the \u2018latest\u2019 entries follow Google's routing while the numbered ones pin a specific version \u2014 and pinning a brand-new version is exactly how you end up waiting on one that is capacity-limited." },
    ],
  },
  {
    version: 'v5.1.7',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Projects opened to a blank white page. A change in the last build put a piece of setup code below an early exit, so the amount of setup differed depending on whether a project was selected \u2014 React refuses that and stops rendering, which on this app takes the whole page down. Entirely my doing, and fixed." },
      { type: '\u{1F41B}', text: "Gemini's failures in Compare are fixed, and the reason it worked in its own tab is the same reason it did not work there. When a connection is dropped outright, the request throws instead of returning an error code \u2014 and the retry only knew how to read error codes. So in Compare, where the connection dies, neither the retries nor the model fallback ever ran. They do now, and if every attempt still dies you are told the connection dropped rather than being left to assume the model refused." },
      { type: '\u{1F3A8}', text: "Gemini's chat tab caught up with the rest of the app: replies render as formatted text (including tables), each carries its token counts and how long it took, the bubbles use the theme instead of a fixed blue, and there is an intro panel like every other provider has. Its cost is also calculated from the token counts Gemini reports rather than estimated by counting characters." },
      { type: '\u2728', text: "Each Roundtable session has its own export button, next to its delete button. There was an export before, but it lived in the sessions header and only ever saved the session you were looking at \u2014 no help when the one you want to keep is the one you are about to remove. The delete confirmation now points at it too." },
    ],
  },
  {
    version: 'v5.1.6',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Tables render. No provider could produce one because our own markdown renderer never supported them \u2014 it handled bold, headings, bullets and code and stopped there, so the rows fell through as literal pipes and dashes. It affected all five equally, in chat, Projects and the Roundtable, because they share one renderer. Cells keep their bold and inline code, and a stray pipe in ordinary prose is still just a pipe." },
      { type: '\u2728', text: "Projects can be cross-chat aware, per project and off by default. When on, each turn carries a brief digest of the project's other chats \u2014 what each one asked and where it landed \u2014 so a new chat starts knowing what the others established. It costs no extra model call to produce, it is capped at the newest four chats however many you have, and the composer shows its token cost on its own segment so you can see what it adds before you send." },
      { type: '\u2728', text: "Any project can be sent to the Roundtable, carrying its files and the recent conversation. This is the answer to wanting a project edited: Projects deliberately cannot write files \u2014 there is no builder role and no reviewable log there \u2014 and the Roundtable has both. No builder is assigned on arrival; that stays your choice, as it already was." },
      { type: '\u{1F41B}', text: "Every Claude 4.5 model was being mistaken for a 5-series one. The check for \"is this a 5 model\" also matched the 5 inside names like claude-sonnet-4-5, so those models had their temperature stripped and were sent a style of thinking they do not accept \u2014 which would have failed outright. Found by running the logic against every model ID on your key rather than trusting that it compiled." },
    ],
  },
  {
    version: 'v5.1.5',
    date: 'Aug 30, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Effort and extended thinking are two different settings, and this app had been treating them as one. You spotted that from the desktop app and you were right. Worse, the old \"Off\" was not off: on the current Claude models, leaving thinking unspecified runs it anyway, so that setting was still spending thinking tokens and still billing them as output. They are now separate controls that send what they say they send." },
      { type: '\u2728', text: "Effort runs Low through Max and defaults to High, which is what the API itself defaults to. Extended thinking is Adaptive or Off, on by default \u2014 Claude decides how much to think per request, which it does better than a fixed budget. Turning thinking off caps effort at High, so Extra and Max grey out with the reason rather than failing when you send." },
      { type: '\u2728', text: "This app's own tools \u2014 generate an image, save a prompt, add a note \u2014 are now listed in the settings rail. They already worked; nothing on screen said so. There is no switch and no slash command: ask in plain language and a confirmation appears naming the tool. Nothing runs unless you agree, which is why they are listed rather than toggled." },
      { type: '\u2728', text: "Gemini falls back automatically when it is overloaded. After three retries it tries the previous Flash generation, and when that happens the reply says so in its first line \u2014 a silent swap would make a five-way comparison meaningless, since you would be reading a model you did not pick." },
      { type: '\u{1F4A1}', text: "A correction to the last release note: it blamed Gemini's failures partly on this app firing five providers at once. That was wrong \u2014 they are five different companies' servers and our traffic has no bearing on Google's capacity. The cause is demand for a very new model." },
    ],
  },
  {
    version: 'v5.1.4',
    date: 'Aug 29, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Claude Opus 5 failed every request with \"temperature is deprecated for this model.\" The 5-series has retired that setting entirely \u2014 there is no value that works, so the field has to be left out rather than set to something safe. The app now omits it, and the slider switches itself off with the reason when a model doesn't accept one." },
      { type: '\u{1F41B}', text: "Gemini failing in Compare with \"currently experiencing high demand\" now retries twice before giving up. That message is Google asking you to try again, and the app was treating it as a dead end \u2014 which hits Compare hardest, because five providers fire at once and Gemini's request lands inside your own burst every time. Only overloads retry; a genuinely bad request still fails immediately." },
      { type: '\u{1F41B}', text: "Claude's app tools were switched off, not hidden. The permission list that decides which models may use them had never been updated, so the feature added last build could not fire at all \u2014 no toggle, nothing in the slash menu, nothing to find. Ask for one in plain language and you'll get a confirmation naming what it wants to do; the Claude tips panel now explains this." },
      { type: '\u{1F41B}', text: "Opening an image from a result pane let the sidebar show through it. The lightbox is fixed to the screen, but it was being rendered inside the panel that keeps generated pixels true \u2014 and that panel deliberately seals itself off, which trapped the lightbox inside with it. Opening the same image from the Gallery always worked, which is why it looked so strange." },
      { type: '\u{1F3A8}', text: "Thinking and effort are labelled as the different things they are: GPT, Grok and Kimi take an effort level the provider interprets; Claude takes a budget of tokens it may spend thinking, billed as output. The temperature slider finally explains itself too, on every provider that has one." },
      { type: '\u{1F41B}', text: "Claude's settings were crowding into Kimi's slot on the Compare composer row \u2014 its chip had been nested inside Kimi's group, so five providers were being spaced as four. Claude also gained the thinking control it was missing from the Compare rail." },
      { type: '\u{1F41B}', text: "Claude's colour in the Compare backdrop was rendering correctly and sitting directly behind the composer, where nothing could see it. Moved to the middle of the canvas." },
    ],
  },
  {
    version: 'v5.1.3',
    date: 'Aug 29, 2026',
    changes: [
      { type: '\u2728', text: "Claude can use tools now. At the Roundtable it reads the project files and can hold the builder seat \u2014 it could talk but not see anything on the table before this. In Chat and Code it can ask to run a tool, and you get a prompt describing exactly what it wants to do; nothing runs unless you say yes, and declining is passed back so it can tell you what it could not do rather than losing the turn." },
      { type: '\u2728', text: "Extended thinking has real settings: Off, Low, Medium, High, Extra, Max, each with a tooltip and the token budget it spends. The old control collapsed everything above Medium into one budget \u2014 three of the rungs were the same request wearing different labels. Every provider's ladder now comes from one place, so each model offers exactly the levels it actually accepts." },
      { type: '\u{1F41B}', text: "The Compare tab icon dropped Kimi's and Claude's colours whenever the tab wasn't active. It was painted from the list of who answers the current request, which shrinks when you're elsewhere \u2014 two different questions sharing one answer. The icon now shows who Compare represents, which doesn't change based on where you're standing." },
      { type: '\u{1F41B}', text: "Compare still said \"four engines\" everywhere \u2014 the hero, the button, the placeholders \u2014 because Claude was missing from the list those count. Worse, the counter only knew how to say \"four\" or \"three\", so five would have read as three. It counts properly now, and the Roundtable no longer claims a fixed number of seats either." },
      { type: '\u{1F3A8}', text: "Claude's clay joined the Compare backdrop, which carries every provider's colour at once and had been missing one." },
      { type: '\u2728', text: "Claude has its own system-prompt presets \u2014 pair programmer, straight answer, critical reviewer, plain language \u2014 written for how it actually differs, not copied from another provider's set with the name changed." },
      { type: '\u2728', text: "The older Claude models on your key are priced properly instead of showing \"estimated\". Anything genuinely unknown still says so." },
    ],
  },
  {
    version: 'v5.1.2',
    date: 'Aug 29, 2026',
    changes: [
      { type: '\u2728', text: "Claude takes a seat at the Roundtable and a pane in Compare's side-by-side chat. Five answers to one prompt now, and the Ask all button grows a fifth stripe on its own \u2014 it has always counted the real provider list rather than a fixed four." },
      { type: '\u2728', text: "Claude gained two more tools: reading a URL you name, and running Python in Anthropic's sandbox to work something out. Both run on Anthropic's side, so nothing executes on your machine. The tools that WOULD run locally \u2014 file editing, shell, computer use \u2014 are deliberately not here; those need the approval flow this app uses for anything it runs itself." },
      { type: '\u{1F41B}', text: "The Roundtable's built-in prompts said \"you are one of four models\" \u2014 true when they were written, wrong the moment a fifth seat existed, and wrong in the other direction whenever someone runs with three. They no longer count. Each model is already told exactly who else is in the room, so the number was redundant even before it was inaccurate." },
      { type: '\u2728', text: "Claude has a discipline in the design-sprint prompt, alongside the others: implementation detail and honesty about cost \u2014 what breaks, what it touches, and saying when something is more work than it looks before the room commits to it." },
      { type: '\u{1F3A8}', text: "Claude wears its deeper clay everywhere it sits beside Kimi \u2014 the Roundtable chips, the Compare pane, the button stripe. The lighter tint stays on the top bar, where the two never appear together." },
    ],
  },
  {
    version: 'v5.1.1',
    date: 'Aug 29, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Claude could not answer a single message. Requests were going through the proxy correctly, but the browser's origin header was being passed along with them \u2014 so Anthropic read the call as coming from a web page and refused it under its browser rules. The header is stripped now. It was a server-to-server call all along; it had just been carrying a label that said otherwise." },
      { type: '\u{1F41B}', text: "The diagnostics panel was reporting perfect health while first contact was failing, because nothing it checked ever contacted a provider. It now calls each configured provider's model list \u2014 free on every one of them \u2014 so a misconfigured connection shows up before you spend anything finding it. It never makes a billed call, and a provider you haven't set up is skipped rather than failed." },
      { type: '\u{1F41B}', text: "The Claude space was wearing another space's colours. It had no backdrop palette of its own, so it inherited the default; it now has a deeper clay one, warmer than the tab so the atmosphere supports the tab rather than repeating it." },
      { type: '\u{1F41B}', text: "Claude's settings rail described an xAI model. The line explaining reasoning effort had three cases \u2014 one Grok model, OpenAI, and \"otherwise assume Grok\" \u2014 so any new provider inherited Grok's text. It reads from the model registry now, which also means the next provider added cannot repeat this." },
      { type: '\u{1F41B}', text: "The top bar showed xAI's session spend while you were in the Claude or Kimi space, because those two were never named in that line and fell through to the default. Both are named now, and the session and last-export figures take the colour of the space you're in." },
      { type: '\u{1F3A8}', text: "Parameters moved up under the system prompt. Model, instruction and the dials that shape a reply are one decision; tools, answer shape and connected servers are another. It used to sit below both." },
      { type: '\u2728', text: "Claude's Code tab has an intro panel like every other Code tab \u2014 written for what that tab is for, rather than repeating Chat's." },
      { type: '\u{1F3A8}', text: "Claude's Roundtable colour is a deeper clay than its top-bar tab, so it stays distinct from Kimi's coral at chip size. The tab keeps the lighter tint, which never appears beside Kimi's." },
    ],
  },
  {
    version: 'v5.1.0',
    date: 'Aug 29, 2026',
    changes: [
      { type: '\u2728', text: "Claude is a provider space now \u2014 Chat, Code, Projects, its own Account tab, sitting between Kimi and Compare so nothing else moved. Opus 5, Sonnet 5, Haiku 4.5 and Fable 5, read live from your key rather than hardcoded, with spend tracked in the top bar and priced from a table verified this week." },
      { type: '\u26A0\uFE0F', text: "Worth knowing before you start: a Claude Pro or Max subscription does NOT cover API usage. They are separate products on separate billing \u2014 the API runs on prepaid credits from the Console, so a key with no credits will fail even while your subscription is active. The Account tab says so and links to the top-up page." },
      { type: '\u2728', text: "Claude's effort control is a thinking budget rather than a dial, because that is what Anthropic actually offers. Turning it up spends tokens thinking before the answer starts, and those bill as output. Enabling it also fixes temperature at 1 \u2014 an Anthropic rule \u2014 so the temperature control switches itself off rather than sending a value that would be rejected." },
      { type: '\u2728', text: "Gemini 3.7 Flash added, and new chats start on it. It launched two weeks ago and is the current best Flash tier; 3.6 is still there and still current." },
      { type: '\u2728', text: "Reasoning effort now offers what each model actually supports instead of the same three levels everywhere \u2014 GPT-5.6 has six, and two of them were unreachable. Models with no effort control say so instead of showing a dial that does nothing." },
      { type: '\u{1F4A1}', text: "Claude can reach MCP servers, making it the fourth provider that can. Kimi remains the one that cannot." },
    ],
  },
  {
    version: 'v5.0.8',
    date: 'Aug 28, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Fixed the failure that charged you for half a conversation. When a Projects chat with files asked GPT to read one, the follow-up request after the read was sent with a temperature GPT-5 refuses \u2014 so the first half of the turn ran and billed, then the second half died with \"Only the default (1) value is supported.\" The follow-up path had its own hardcoded temperature that skipped the compatibility check the first request goes through. Every request path now goes through the same check; none of them carries its own idea of what a model accepts." },
      { type: '\u{1F41B}', text: "The per-provider Chat tabs got the same treatment \u2014 a fresh GPT chat session defaulted to a temperature GPT-5 refuses, so the first message of a new session could fail the same way. Six request paths, one rule, one place it lives now." },
      { type: '\u{1F41B}', text: "Roundtable's speaker requests now use that same shared check. They happened to be sending valid values, but through a hand-written rule that would have silently missed the next model with a constraint \u2014 the exact way the Kimi and GPT failures started." },
    ],
  },
  {
    version: 'v5.0.7',
    date: 'Aug 28, 2026',
    changes: [
      { type: '\u2728', text: "Projects finally lets you choose how much gets sent. The composer carries a scope row now: This turn / Recent / Everything for the conversation, next to a live readout of the file side \u2014 and that readout counts your actual selection, so unticking files shows \"3 of 5 files\" instead of claiming \"full files\" while boxes are off. One line answers \"what am I about to pay for\" right where the Send button is, and the controls and the request read the same values, so the row cannot describe a request the app does not make." },
      { type: '\u2728', text: "Every Projects reply carries its own receipt \u2014 tokens in and out, how long it took, and what it cost \u2014 the same as Chat. The old version kept one \"last N in / N out\" line at the top of the page, which was one turn of truth for an entire transcript. Older messages saved before this simply show no line." },
      { type: '\u{1F3A8}', text: "Projects looks like the rest of the app now. The transcript, files, instruction and notes panels are glass over the field, with messages and content sitting on solid plates \u2014 the same lit-surface, glass-frame, solid-content order every other space follows. The scope row and receipts live inside the same composer pill Chat uses." },
      { type: '\u{1F3A8}', text: "Forge and unComfy's result panes collapse when empty, joining the other eight generate tabs. They were skipped last build with a note saying the code was ambiguous; on a proper read it wasn't \u2014 it was just shaped differently." },
      { type: '\u{1F41B}', text: "When Gemini fails, the error now tells you what Gemini actually said. \"Gemini 500\" was the entire message before \u2014 the next failure will name the cause, which is the difference between a bug report and a shrug." },
    ],
  },
  {
    version: 'v5.0.6',
    date: 'Aug 28, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Replies were arriving with \"No response was returned.\" stuck on the front of them. A turn where a model calls a tool produces no text of its own, and that was being read as an empty answer \u2014 so the notice fired and the real reply streamed in behind it. The same root explains two things you saw in Roundtable: Kimi reported using tools without saying anything, and Grok appeared to stop as soon as it had read the files." },
      { type: '\u2728', text: "When a model in a Roundtable spends its whole turn reading and never speaks, it now gets asked once more \u2014 without tools, so it has to answer in words. Bounded to a single retry per turn and it respects your spend ceiling, because a silent extra call is the last thing this app should make. If it still says nothing, you get the same honest note as before." },
      { type: '\u{1F3A8}', text: "The glass no longer disappears when a generation lands. The opaque backing that keeps generated pixels true was being applied to the whole result pane rather than to the image inside it, so a wide pane went solid the moment it had something to show. The backing now hugs the media; the frame around it stays glass." },
      { type: '\u{1F41B}', text: "The sidebar marker was being painted underneath the rows \u2014 it always had been, but the new row plates stopped it showing through. It sits above them now, and in the gutter beside the row rather than on top of it." },
      { type: '\u2728', text: "Projects gained Temperature and Max tokens in its settings rail. Both were already being sent on every turn with values you could not see or change. Temperature disables itself, with the reason, on models that only accept their own \u2014 and it now reaches Gemini too, which was quietly ignoring it." },
      { type: '\u{1F3A8}', text: "Projects messages are drawn from the same surface scale as the rest of the app, so replies stop reading as flat grey boxes. Result panes across the remaining xAI tabs now collapse when empty, the way Image \u2192 Image and Multi-Image Edit already did." },
    ],
  },
  {
    version: 'v5.0.5',
    date: 'Aug 28, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "The sidebar shows the backdrop properly again. Rather than trading tint for readability, every label in that column now sits on its own small plate \u2014 so the field runs at close to full strength in the gaps between rows, where there is nothing to read. Measured on both themes: the plate mixes from the same colour the page background does, so it is a light plate on the light theme and a dark one on the dark theme, and text never loses contrast when you switch." },
      { type: '\u{1F41B}', text: "Chat messages are no longer grey slabs. Both bubbles were built from the interface accent colour, which is almost black on the light theme \u2014 so a grey reply sat on a grey question. They are drawn from the space's own colour now, over a background that flips correctly with the theme." },
      { type: '\u{1F41B}', text: "The sidebar's active marker is the right colour. Its position was fixed last build; the marker itself was still painted from that same near-black accent, with a soft glow of the same, so it read as a dark smudge bleeding across the row instead of an indicator on it. It now carries the colour of whichever space you are in." },
      { type: '\u2728', text: "Chat replies show how long they took, alongside the token counts \u2014 the same round-trip figure the Compare tab already had. Total time, start to finish." },
      { type: '\u{1F41B}', text: "Compare's Gemini picker was offering only the 2-series models while actually using a 3-series one. It had its own hardcoded list, and because the model in use wasn't on that list the dropdown quietly displayed the wrong one. It now reads the same live catalogue the Gemini space does." },
      { type: '\u{1F3A8}', text: "Source and result panes are glass at last. They were made to shrink to fit their contents last build, which was the precondition \u2014 but they stayed fully opaque, so the space they gave back was the only thing that changed. They now let the surface through, while anything holding an image or text still sits on a solid plate so the pixels stay true. Result panes also collapse when empty instead of holding a screenful of nothing." },
    ],
  },
  {
    version: 'v5.0.4',
    date: 'Aug 28, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Small text is readable again, everywhere. Timestamps, token counts, section headers, turn counts and the Save to Gallery link had all become hard or impossible to read once the surface behind them lit up. The two greys they use were hand-picked years ago for an opaque page and measured 3.0 and 1.3 against the glass \u2014 far below the 4.5 needed. They are now solved rather than chosen: the dimmest values that stay readable on every surface in the app, on both themes. The sidebar and top bar also carry a little more backing, which is the trade that let the text stay soft instead of going near-black." },
      { type: '\u2728', text: "Roundtable holds five sessions per roundtable and five roundtables, up from three, and the roundtables list now shows its own count \u2014 that ceiling used to be invisible until the New field stopped working without saying why. Projects keeps its own limits and is untouched: the two features were sharing one number, so raising it for one would have quietly changed the other." },
      { type: '\u{1F41B}', text: "Compare's Image \u2192 Image tab was showing Text \u2192 Image's prompt and results. The two modes shared one set of state, so switching carried the previous tab's work across with it. They are three independent workspaces now \u2014 side-by-side chat too \u2014 each keeping its own prompt and its own results, the way every provider's own pair of tabs already behaved." },
      { type: '\u{1F41B}', text: "Imagine 2.0 works in Compare's Image \u2192 Image. It was being called without the quality tier it requires, which is what produced the empty 500. Compare and the xAI page have always called the same underlying function, so this was an argument mismatch rather than a wiring problem; the call now matches the xAI page exactly, and that page was not touched." },
      { type: '\u{1F3A8}', text: "Compare's side-by-side replies render as formatted text instead of raw markdown, so the model that formats most heavily no longer reads worst. Each reply can be saved to the Gallery, and the whole comparison exports as one document \u2014 the question once, then each engine's answer under its own heading." },
      { type: '\u2728', text: "Source panes collapse when empty and grow back the moment you start dragging a file in, so they stop holding a screenful of nothing without ever making the drop target harder to hit. On Image \u2192 Image you can now drop anywhere on the page. On Multi-Image Edit every slot grows into its own large target, a drop that misses them all fills the next empty one, and dropping several files at once fills several slots." },
      { type: '\u{1F41B}', text: "The sidebar's active marker sits correctly against the row now. Its vertical position was measured and its horizontal position was a hardcoded guess, so it landed on the right row in the wrong column." },
      { type: '\u26A0\uFE0F', text: "The Imagine 2.0 diagnostics probe says what it actually costs. It makes two billed image generations per press \u2014 a minimal request and a full one \u2014 but the note claimed one, so the second charge looked like a billing fault. The behaviour is unchanged; the sentence was wrong." },
    ],
  },
  {
    version: 'v5.0.3',
    date: 'Aug 27, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "Response panes are solid again. Making Compare's four chat panes see-through passed every readability check and still made the page worse \u2014 four large, mostly-empty transparent rectangles in a row stop looking like panels and start looking like wallpaper, and with nothing solid left in the middle of the screen your eye has nowhere to rest. They keep the glass edge, the lift and the provider colour on the border; they just stop letting the pattern through. The composer is the most solid thing on the page now, which is what it should have been all along." },
      { type: '\u{1F41B}', text: "The top bar finally has the backdrop. The rule to make it see-through has been sitting in the stylesheet since v5.0.2 doing nothing, because an older rule aimed more precisely at the same element kept overriding it \u2014 the same trap as the main canvas one build earlier, one file over." },
      { type: '\u2728', text: "Switching to another provider now lands on that provider's Chat tab. Chat is the one screen that works with nothing set up \u2014 no source image, no collection, no local backend running \u2014 so it is the sensible place to arrive. Forge and unComfy are unchanged; they have no chat, and their first useful screen really is the generate tab." },
      { type: '\u{1F41B}', text: "The sidebar's active marker landed on the wrong row. It was measuring each item's position from the top of its own group rather than the top of the column, so it sat one section high \u2014 picking Chat lit the row above it. It measures against the column directly now, which no layout rule can quietly redefine." },
    ],
  },
  {
    version: 'v5.0.2',
    date: 'Aug 27, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "The Welcome screen is alive now, and it is the liveliest surface in the app. It had been receiving the new backdrop all along \u2014 underneath an opaque layer that covered it completely. With that lifted, the lattice reacts there like everywhere else, and because Welcome is a front door rather than a working screen it also breathes on its own: a slow drift, and a soft bloom every few seconds from a point that wanders. Everywhere else stays still until you approach it, deliberately." },
      { type: '\u2728', text: "The version now shows on the Welcome screen. It lives in the top bar, which Welcome hides \u2014 so the first screen you see was the one screen that could not tell you what it was." },
      { type: '\u{1F41B}', text: "The top bar was the last part of the shell the backdrop could not reach, for the same reason the centre column could not: it was painting an opaque colour over it. It now carries the light like the sidebar does." },
      { type: '\u{1F41B}', text: "Kimi never answered in Compare's side-by-side chat. It was being sent a temperature it refuses \u2014 K3 accepts only its own \u2014 so the request failed before it started while the other three replied. Which models accept which settings is now recorded in one place that both the request and the label on the slider read, so the two cannot disagree. The slider also names the models it applies to and says why the others ignore it." },
      { type: '\u{1F41B}', text: "\"No response was returned\" now explains itself. Reasoning models count their thinking against the same output budget as their answer, so at higher effort they can spend all of it before writing a word \u2014 an empty pane and a real charge. When that is what happened, the pane says so and tells you which of the two settings to change." },
      { type: '\u2728', text: "Gemini and Kimi show token counts in Compare, and every pane now shows how long it took. Neither was missing the data \u2014 Kimi's was arriving and being thrown away, and Gemini's was never read out of the response. Time is total, start to finish, because a fast first word followed by a slow finish is not a fast model." },
      { type: '\u{1F3A8}', text: "Compare's chat panes and the Roundtable transcript are glass, so the surface runs behind your conversation instead of stopping at the pane edge." },
      { type: '\u2728', text: "Compare has an Account tab: every provider's running spend at once, plus diagnostics. It deliberately does not borrow one provider's account page \u2014 that would imply this space belongs to that provider." },
      { type: '\u{1F3A8}', text: "xAI's \"Billing & Usage\" is now \"Account\", matching every other space, and Compare's wordmark reads LocAI Studio rather than a second product name." },
    ],
  },
  {
    version: 'v5.0.1',
    date: 'Aug 27, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The surface was invisible everywhere except the sidebar and the rail, and the reason turned out to predate it by a long way: a rule from v3.4 paints the centre column an opaque colour, and it outranks the rule added in v4.10.2 that was meant to make it see-through. So the backdrop has never actually been visible behind the main stage of this app, and the new field was being covered by the same thing. Both are fixed together." },
      { type: '\u{1F41B}', text: "The honeycomb was drawing in near-black. Its colour was inherited through a chain that quietly fell back to the interface accent, which is almost black in the light theme \u2014 so instead of a soft chromatic lattice you got heavy dark cells at full strength, and the sidebar text became hard to read against them. The field now has its own explicit colour that cannot fall back to anything." },
      { type: '\u{1F3A8}', text: "It is quiet at rest now. The first build held the lattice at a third of full brightness everywhere, all the time, which read as heavy wallpaper rather than a living surface \u2014 and because it looked the same whether you were moving or not, the part that actually responds was invisible against its own background. At rest it is now barely there; the light, the swirl and the ripple bloom out of nothing, which is what makes them register." },
      { type: '\u{1F41B}', text: "On a Retina display the cursor light was tracking the wrong point. The shader was mixing screen pixels and layout pixels, so the lattice drew too small and the pool of light sat short of the actual cursor. On a non-Retina screen the two are identical, which is why it looked correct while being wrong." },
      { type: '\u2728', text: "The sidebar has a proper backing again, so labels stay readable with the field running behind them." },
      { type: '\u{1F4A1}', text: "The self-check for the surface was passing without ever confirming a frame had been drawn \u2014 it verified the canvas existed and its colours resolved, and stopped there. It now fails if nothing has actually rendered." },
    ],
  },
  {
    version: 'v5.0.0',
    date: 'Aug 27, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "The honeycomb is alive, and it is everywhere. It used to be a fixed pattern on three surfaces \u2014 the Welcome sky, the top bar and the sidebar \u2014 with a light moving over it. It is now a single continuous surface behind the entire app: the tiles swirl around your cursor, subdivide as you approach, breathe outward when you hold still, and every click sends a ripple across the whole window from the exact point you touched." },
      { type: '\u{1F3A8}', text: "Pages are glass now. Panels are translucent windows onto that surface rather than opaque slabs on top of it, so the light and the lattice run underneath your content instead of stopping at a pane's edge. There is no frosted blur anywhere in it \u2014 the effect costs nothing per frame." },
      { type: '\u{1F41B}', text: "Your generated images were being tinted. The layer added in v4.10.3 to get colour onto panes blended over every result, every Gallery thumbnail and the lightbox, in the current space's colour, following your cursor \u2014 so the same picture looked bluer in xAI than in GPT. The app exists to let you judge model output and the chrome was quietly editing it. That layer is gone; colour now reaches a pane by being seen through it, and nothing paints over your results." },
      { type: '\u2728', text: "The sidebar answers. The active marker slides between items instead of blinking, rows lean toward the cursor, icons wake as you pass, and a press gives way under your finger. Every route, icon, label and offline badge is exactly where it was." },
      { type: '\u{1F4A1}', text: "It gets out of the way when it matters. The surface stands down completely while Forge or unComfy is generating \u2014 a background animation should never take the graphics card from the thing you actually asked for \u2014 and comes back afterwards." },
      { type: '\u{1F4A1}', text: "Three quality tiers, and it always tells you which one you are on. If your machine cannot keep up, or your browser drops the graphics context, or you have asked your system for reduced motion, it steps down and says so in Diagnostics with the reason and the measured frame cost. You can also pin a tier yourself." },
      { type: '\u2728', text: "The stylesheet was one 4,433-line file where the ordering was load-bearing and invisible. It is now ten ordered files behind a single manifest, split so the result is byte-for-byte identical to what it replaced." },
      { type: '\u26A0\uFE0F', text: "Small grey micro-labels (10px uppercase) measure below the 3:1 contrast target. This is not new \u2014 they were already below it on opaque panes \u2014 but it is now measured and recorded rather than assumed. Fixing it means changing a colour used across all seven spaces, so it is flagged for its own build rather than bundled into this one." },
    ],
  },
  {
    version: 'v4.10.3',
    date: 'Aug 25, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "The backdrop now reaches the pages. It was mounted behind everything, which is correct for stacking and fatal for visibility \u2014 it could not show on any opaque surface, so the Gallery wall, the Code page and the generate panels got nothing while the margins glowed. A second, additive layer sits above the panes and tints them instead of covering them, so the light lands where you actually look. The base wash underneath is pulled back, because it is no longer carrying the effect alone." },
      { type: '\u{1F41B}', text: "The Gallery's cursor light is back. v4.10.2 removed the wall's own sheen on the promise that the new backdrop would replace it \u2014 a promise the layering could not keep. The global light genuinely reaches the wall now." },
      { type: '\u{1F41B}', text: "Generating from a reference could fail with \"reference_audios is not supported for this model\". A reference remembers the model it was built for, and the page has its own model dropdown; they are separate values, and the check was reading one while the request sent the other. The check now reads what is actually on the wire, selecting a reference brings the dropdown with it, and a model that cannot speak simply leaves the voices out and says so rather than failing the whole generation." },
      { type: '\u{1F41B}', text: "Pinning the settings rail no longer changes the look of the page. Its panel was a hardcoded near-black, invisible as a fault while the rail was a passing overlay and obvious once pinned open on a light theme. It follows the theme now; dark mode is unchanged to the pixel." },
    ],
  },
  {
    version: 'v4.10.2',
    date: 'Aug 25, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "One backdrop, behind the whole app. The light now runs continuously across the top bar, the sidebar, the rail and the canvas instead of stopping at a pane's edge \u2014 the Gallery's old glow was painted inside the entry wall, so it ended in a visible rectangle and existed nowhere else. It follows your cursor, drifts slowly on its own, and each space carries its own colour." },
      { type: '\u{1F3A8}', text: "Compare gets all four provider colours at once \u2014 xAI indigo, GPT teal, Gemini blue and Kimi coral, drifting past each other \u2014 rather than one tint standing in for a space that is multi-provider by definition." },
      { type: '\u{1F41B}', text: "Why previous tint work was invisible: xAI's and Compare's space tints are literally grey, kept neutral on purpose so the honeycomb reads correctly. Anything reusing them produced a grey wash. The backdrop has its own chromatic palette, and light mode is given MORE colour than dark, not less \u2014 a tint at twelve percent over near-white is not subtle, it is absent." },
      { type: '\u{1F41B}', text: "Reference \u2192 Video failed with \"Invalid base64-encoded image\" on a reference that had built cleanly. The image helper passes anything that is not an image straight through unchanged \u2014 correct for a thumbnail, wrong for the code that hands the result to xAI, which treated \"a string came back\" as \"image bytes came back\". A video member, or an entry stored as a link rather than bytes, sailed through to the request." },
      { type: '\u2728', text: "That path now guarantees what it returns or explains itself: \"Reference 2 cannot be used \u2014 it is stored as video/mp4, not an image.\" It also reads one more storage tier before giving up, and recovers a stored link by fetching it. Building a reference now fails loudly on a bad member instead of quietly drawing a placeholder into the contact sheet and leaving the failure for generation time." },
      { type: '\u{1F4A1}', text: "Panes let the light land on them. Cards, the two big generate panels and the rail are a few percent translucent \u2014 enough for colour to register across a large surface, far too little to touch text contrast, and no frosted glass anywhere." },
    ],
  },
  {
    version: 'v4.10.1',
    date: 'Aug 25, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The Reference Builder's add-drawer showed the wrong images. It cached the first collection's photos and never looked again, so selecting a different reference kept showing the previous one's set \u2014 which read as both \"wrong images\" and \"images missing\", because they were simply somebody else's. The cache now knows which collection it belongs to." },
      { type: '\u2728', text: "That drawer also had only one way in \u2014 images already filed into this collection \u2014 so building a reference meant a trip to the Gallery to file everything by hand first. It now offers three: this collection, every image in your Gallery, or a file straight off your disk. An uploaded file is filed into the Gallery first, because a reference image is a Gallery entry; there is no second library hiding inside a reference." },
      { type: '\u{1F41B}', text: "Reordering collection chips in the Gallery now reaches the pre-designation dropdown on every composer. It never did, because composer pages never unmount \u2014 that dropdown loaded its list once at startup and only refreshed after a generation. Collections now announce their own changes and every list listens, so this class of staleness cannot come back in a new surface." },
      { type: '\u{1F3A8}', text: "Voices moved out of the rail and onto the canvas, always visible beside the images they belong with, in a grid that uses the space instead of a 320-pixel scroll box. Reference \u2192 Video now says where a reference's voices come from whether it has any or not \u2014 silence used to read as \"no such option\" when the control simply lived on another page." },
      { type: '\u{1F4A1}', text: "Voice previews are real, billed calls \u2014 about four hundredths of a cent each. Small, but nothing this app charges should go uncounted, so the first play of a voice now appears in the session spend and every replay after it is free, shared across both pickers." },
      { type: '\u{1F41B}', text: "A Roundtable transcript naming a speaker this build no longer knows crashed while assembling the request, making that roundtable unusable rather than merely odd. Unknown speakers now degrade to an unattributed line." },
      { type: '\u{1F41B}', text: "Two smoke tests were lying. The honeycomb check could only read one of the two colour formats browsers return, so it reported a failure about its own parser; and the version check pinned a hardcoded \"4.8.x\", which rotted the moment 4.9 shipped. It now asserts what actually matters \u2014 that types.ts and package.json agree on the version \u2014 which never needs updating again." },
    ],
  },
  {
    version: 'v4.10.0',
    date: 'Aug 24, 2026',
    changes: [
      { type: '\u2728', text: "Reference Builder. Build a reusable cast — up to 7 images, up to 3 preset voices, drawn from your own collections — and reuse it across every Reference \u2192 Video generation instead of re-picking files each time. A reference is a collection with a recipe attached, so any collection can become one, chips already show it in the Gallery, and \u201crebuild\u201d is simply opening the same collection again." },
      { type: '\u{1F3A8}', text: "Building a reference renders a contact sheet entirely on this machine \u2014 no network call \u2014 and files it into the Gallery as a real entry. Rebuilding replaces the sheet rather than piling up a new one each time, and it renders at whatever aspect the reference last actually generated at." },
      { type: '\u{1F4A1}', text: "References stay local by default. Images are sent fresh with every generation, exactly like Reference \u2192 Video always worked \u2014 nothing is uploaded to xAI unless you turn on \u201cKeep uploaded copies on xAI\u201d for that specific reference, off by default. The Files tab now shows exactly what you chose to upload and what it belongs to; it stays empty until you opt in." },
      { type: '\u2728', text: "Reference \u2192 Video gained a real model choice \u2014 both Imagine Video models work, with different limits \u2014 an aspect selector, and a picker for your built references. Dropping files by hand still works exactly as before; picking a reference just replaces that step." },
      { type: '\u2728', text: "Text \u2192 Video and Image \u2192 Video gained an optional voice, available on Imagine Video 1.5: pick up to 3 preset voices with a one-line description of each and a preview you can actually hear before choosing. Leave it empty and nothing changes \u2014 the request sent is identical to before this existed." },
      { type: '\u{1F41B}', text: "A reference with \u201ckeep uploaded copies\u201d turned on but never actually built \u2014 no file ever uploaded \u2014 would have passed validation with nothing to send. Generating now checks for that specifically and points back to the Builder." },
      { type: '\u{1F4A1}', text: "The Gallery's chip order not propagating to the reference and collection pickers on generative tabs is fixed at the root: those two pickers, the Gallery, and now the Reference Builder all read and sort collections from one shared module instead of three (going on four) independent copies that had quietly drifted apart." },
      { type: '\u{1F3A8}', text: "The cursor-lit hover effect on Gallery cards now follows you into the gaps between them too, instead of switching off the moment you leave a card." },
      { type: '\u26A0\uFE0F', text: "Built and typechecked, with the request bodies and the pure logic verified by hand against a mocked server \u2014 not smoked in a browser. Worth a real pass: build a reference end to end, generate from it, and try a voice on Text \u2192 Video." },
    ],
  },
  {
    version: 'v4.9.2',
    date: 'Aug 18, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Gallery filter menus stayed open when you opened another, stacked on top of each other, and a long one vanished behind the wall. Two faults: each pill owned its own open state and called stopPropagation, so the click that opened a second menu could never reach the listener meant to close the first. The bar owns which menu is open now \u2014 exactly one, closed by Escape or a click anywhere else \u2014 and the menu is portaled to the page body with its position anchored in JS, so nothing in the wall can clip or cover it." },
      { type: '\u{1F3A8}', text: "The ambient layer finally shows up. It was mixed from --accent, which is near-black in the light theme, so every gradient was a black smudge at half opacity on a white page \u2014 technically present, practically invisible. The palette is explicit and chromatic now, with its own strength per theme. Same for the spine: its bars carry the app's indigo rather than a near-black tint." },
      { type: '\u{1F3A8}', text: "Cards are lit by the cursor. A soft highlight tracks your pointer across the image while you hover \u2014 the card reads as illuminated rather than merely raised. Coalesced to one write per frame and driven entirely through CSS custom properties, so hovering re-renders nothing." },
      { type: '\u{1F3A8}', text: "Click a card and its neighbours answer, each delayed by its real distance from the click. It is the gesture that makes the wall feel like one surface instead of a grid of unrelated tiles." },
      { type: '\u{1F3A8}', text: "Selecting entries dims the rest of the wall, so a selection reads as focus rather than as a list of ticked boxes. Day headers arrive a beat after their row, and the filter pills grew a caret that turns while their menu is open." },
      { type: '\u2728', text: "Mode and Provider menus are ordered by volume \u2014 at four thousand entries the useful order is what you actually make, not the order the enum happens to be declared in." },
      { type: '\u2728', text: "Windows support: `npm run dev:win` starts the app on a Windows PC, with docs/README_WINDOWS.txt covering setup end to end. The app itself was always cross-platform; only the Mac launcher was not, and it fails before the UI appears rather than degrading. The Windows launcher starts the UI only and says so \u2014 one-command local-backend startup needs process groups and taskkill, and nobody should ship that untested." },
    ],
  },
  {
    version: 'v4.9.1.1',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The Gallery would not scroll, and every hover, click and checkbox lagged a third of a second or more. Both were the same bug. The route stylesheet gives the growing role to `.gallery-scroll` and pins every other direct child of the column with `flex: none`. Wrapping the wall in the new spine container moved `.gallery-scroll` one level deeper, so the wrapper took `flex: none` and sized to its content \u2014 and the wall inside it, whose max-height the more specific route rule had already cancelled, grew to its full 140,000 pixels. Nothing was bounded, so nothing scrolled." },
      { type: '\u{1F41B}', text: "The lag was the same 140,000px. The virtualiser reads the wall's own height to decide how much is \"one screen\", so an unbounded wall meant a screen was the entire archive: it rendered all 4,200 cards on every interaction. Measured, not guessed \u2014 at a real 760px viewport the window is 45 cards; unbounded it is 4,200. The wrapper is now the flex child, and the viewport reading is clamped to the browser window so a future layout regression shows up as a short wall instead of as mysterious lag." },
      { type: '\u{1F3A8}', text: "Collection chips now visibly arm. Selecting entries turns the whole strip into a labelled drop zone \u2014 the chips grow, go dashed in the accent colour, and each shows how many entries it is about to receive. The previous version grew them by four pixels, which is not growth anyone can see." },
      { type: '\u{1F4A1}', text: "The rail's Collections card is gone. It duplicated the chips, and two controls for one job is how they drift apart. Rename and delete moved onto the chips themselves, revealed on hover, with delete asking once before it acts." },
      { type: '\u{1F41B}', text: "Scroll updates are coalesced to one per frame. A flick used to queue dozens of renders of a sixty-card subtree, and the queue is what you feel." },
    ],
  },
  {
    version: 'v4.9.1',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The Gallery wall rendered as four full-width letterbox slivers with nothing to scroll. One null reference caused all of it: the wall was measured from a mount effect with an empty dependency array, but the wall only renders once the archive has loaded, so at first paint the node did not exist, the effect bailed, and it never ran again. Measured width stayed 0 for the life of the page and the resize observer was never attached." },
      { type: '\u{1F41B}', text: "A width of 0 fell back to 240px, 240px gave one column, one column gave full-width cards whose height was still computed from the fake 240px \u2014 hence the sliver \u2014 and a handful of such rows was shorter than the viewport, so there was nothing to scroll and the selection controls sat off where nobody would look. Measurement is now a callback ref, which fires when the node mounts and again on every remount: the lifecycle a conditionally rendered node actually has." },
      { type: '\u{1F41B}', text: "The fallback itself was the deeper fault. `Math.max(240, wallW)` turned \"not measured yet\" into a confident wrong layout instead of an obvious absence \u2014 a silent fallback, which is the one thing this codebase has a standing rule against. The wall now refuses to lay out until it has a real measurement and says so for the frame it takes." },
      { type: '\u{1F41B}', text: "Width no longer includes the scrollbar gutter. clientWidth counts padding, and feeding the padded figure to the row model overstated the usable width enough to overflow the last column at some densities." },
    ],
  },
  {
    version: 'v4.9',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u2728', text: "The Gallery is a library you navigate, not a list you page through. Load more is gone: only the rows near the viewport exist in the DOM, against a spacer of the full computed height. A 4,000-entry archive now costs about the same to render as a 40-entry one." },
      { type: '\u2728', text: "A spine down the left edge \u2014 one bar per day, sized by how much you made that day, grouped by month. Click any day to travel there. It is a ruler drawn on the canvas rather than a second sidebar, and it sits on the LEFT deliberately: anything near the right edge fights the settings rail's hover-reveal." },
      { type: '\u2728', text: "Date became navigation instead of a filter. Picking a month scrolls you to it and leaves your mode, provider and collection exactly as they were \u2014 which is how you actually browse: you remember what you made, not when." },
      { type: '\u2728', text: "Filter pills carry live counts, and each count is computed with its OWN filter lifted. \"Kimi 12\" means twelve if you switched to Kimi, not twelve of the ones already showing \u2014 a count that reads zero for every option you have not picked is worse than no count at all." },
      { type: '\u2728', text: "Collections are pinned chips under the filter bar: click to filter, drag to reorder, and when entries are selected they GROW into drop targets. One control that browses, receives and rearranges, instead of a panel that only received." },
      { type: '\u2728', text: "A density slider takes entries from 96px to 300px live. The same page is a contact sheet or a browsing wall depending on what you are doing, and it remembers where you left it." },
      { type: '\u{1F3A8}', text: "The page breathes. Two counter-drifting gradient layers on co-prime durations so the ambient light never visibly repeats; day bars that pulse where you are; cards that settle in rather than appear; a landing pulse when you arrive from Welcome. All of it transform, opacity and gradient position \u2014 no animated blur, no backdrop-filter, nothing that re-rasterises on a timer while your GPU is holding 12 GB of weights." },
      { type: '\u{1F4A1}', text: "The 392px maintenance column moved into the Studio rail, so the wall gets the horizontal space they were competing for and the Gallery finally has a rail like every other space. Every tool came with it \u2014 Add entry with its optional prompt field, Add pre-populated entry, thumbnail matching, video maintenance, backup and restore \u2014 and every file tool keeps its drop rectangle, resized for the narrower column." },
      { type: '\u{1F41B}', text: "Opening an entry from Welcome no longer depends on that card happening to be rendered. Focus resolves through the row model by position, so it works for an entry ten thousand rows down; if a filter is hiding it, the filters clear rather than scrolling you to nothing." },
      { type: '\u{1F41B}', text: "Thumbnail hydration follows the visible window with two screens of margin either side. Tied to the old page count it would have left everything past the first few rows a permanent grey placeholder." },
      { type: '\u{1F41B}', text: "xAI cost estimates now name the tier they priced. Imagine 2.0 really is cheaper than Imagine Quality at 1K/low \u2014 $0.04 against $0.05 \u2014 because 2.0 is tiered where the quality model is flat per resolution, so the two curves cross. Prices re-verified against docs.x.ai; the defect was that the estimate never said which tier it had used, so a legitimate crossover looked like an error. An unknown model id also no longer inherits the quality price in silence \u2014 it says so." },
      { type: '\u{1F41B}', text: "The version stamp in the top bar has room on both sides for a four-part or double-digit number." },
      { type: '\u2728', text: "The rail's recent cards gained Edit, routing to the image-edit page of the space you are standing in rather than always xAI's. The destination is a field in the space registry, so a new space wires it up by filling in one line." },
      { type: '\u26A0\uFE0F', text: "Built and typechecked, not smoked. Worth a pass over the Gallery: scroll deep, drag onto a chip, open an entry from Welcome." },
    ],
  },
  {
    version: 'v4.8.4',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Text \u2192 Video was offering you image models. Compare's image page stays MOUNTED behind the video tabs \u2014 keep-alive \u2014 and a mounted portal still writes to the shared settings-rail host, so the hidden page's t2i settings won the node and the visible video page had none. Both Compare pages now take an `active` prop and only portal when they are the tab you are looking at. The rail was never empty; it was somebody else's." },
      { type: '\u2728', text: "The video tabs finally have their own settings rail: one card per engine with its own clip length, plus the shared aspect. A fixed-duration engine keeps a readable, disabled select with its reason attached rather than vanishing \u2014 the mismatch between engines is information, not clutter." },
      { type: '\u{1F41B}', text: "Every Gemini tool in Compare's chat was decorative. The request read `gemTools.googleSearch`; the tool registry has called that tool `webSearch` (wire name google_search) since v4.5, so the expression was permanently false. The chip lit, the answer went out ungrounded, and nothing reported a problem. Now driven off the registry, with url_context wired too. File search stays deliberately off \u2014 it needs a store name Compare cannot supply, and the panel already renders it blocked." },
      { type: '\u{1F3A8}', text: "The helper-until-you-touch-the-rail contract is a shared component now, not Compare's private trick. `RailSettings` exports the readout, the provider card and the rail select, all provider-agnostic \u2014 a single-provider tab adopts the whole pattern by passing one group. Chat, generate and video all consume it, so there is one implementation to fix instead of three to drift." },
      { type: '\u{1F3A8}', text: "Composer chips justify properly with four providers. The old fixed three-column grid made Gemini and Kimi share the right-hand cell, which is why the row read lopsided; groups are distributed edge to edge now, so three and four both look deliberate." },
      { type: '\u{1F3A8}', text: "On Compare's chat pill the optional system prompt was the tallest thing on screen and the prompt was one line. Inverted: the system prompt is a quiet line that grows only if you write in it. The footer no longer repeats the placeholder word for word \u2014 the placeholder is the instruction, the footer is the shortcut." },
      { type: '\u{1F3A8}', text: "The video tabs' Render button is multi-coloured like the rest of Compare, built from the live provider list so a missing key changes the stripe count rather than leaving a lying gradient." },
      { type: '\u{1F41B}', text: "The Welcome strip says \"From your archive\" and now means it. It stopped after 400 records while walking the index in ascending KEY order, then sorted that slice by time \u2014 so on a 4,000-entry archive the shuffle could only ever reach a fixed, arbitrary tenth of the library. New `idbGetAll` reads the whole index in ONE transaction instead of one per record, and the cap is gone." },
      { type: '\u{1F41B}', text: "`npm run build` passes again. The documented gate had drifted to `npx vite build`, which does not typecheck \u2014 so seven TypeScript errors had accumulated behind it, one of which was the dead Gemini tool flag above. Two others mattered: WelcomeLauncher promised `outputUrl` and `prompt` were always present when the archive guarantees neither, and Roundtable indexed its speaker table with an unchecked string, which would have read a property off undefined and white-screened a keep-alive page." },
      { type: '\u{1F4A1}', text: "336 lines of unreachable code left App.tsx. `uiMode` has been the constant 'studio' since v4.2, so its else branch could not evaluate \u2014 that branch held a hand-rolled sidebar of 56 nav-item buttons contradicting the standing rule that the sidebar comes from nav.ts, a second HistoryPanel, and the whole `filteredHistory` / PAGE_MODE plumbing that fed only it. Each removal was proved unreachable by the compiler before it was cut. Nothing visible changed: the live rail panel does its own per-tab filtering." },
      { type: '\u26A0\uFE0F', text: "Compiled, not smoked. The typechecker proves the wiring; it does not prove the video rail looks right. Worth a pass over Compare's five tabs." },
    ],
  },
  {
    version: 'v4.8.3.3',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "Compare's composer stops showing chips before you have chosen anything. The chip row is helper text until you touch the settings rail, and only then becomes a readout \u2014 chips that appear before a decision look like state you set." },
      { type: '\u{1F3A8}', text: "The drawer row was showing the models-and-temperature helper where the prompt affordance belongs. Corrected." },
      { type: '\u{1F3A8}', text: "The rail groups tools under provider cards with a tinted left border, so four providers no longer stack four bare \"Tools\" headings. MCP stays one session toggle." },
    ],
  },
  {
    version: 'v4.8.3.2',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Compare's settings rail was empty because the portal target only existed for Projects pages. The host, not the portal, was the bug." },
      { type: '\u{1F41B}', text: "Welcome's gallery focus id is cleared once consumed, so it cannot stick and re-open an entry you have moved on from." },
      { type: '\u{1F3A8}', text: "Justified chip groups; ReferencePicker sits above the source panel on image-to-image; unComfy LoRA error copy names the architecture mismatch." },
    ],
  },
  {
    version: 'v4.8.3.1',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u{1F41B}', text: "A white screen after leaving Welcome, and the lesson behind it: pages mounted with display:none still RENDER. Reference \u2192 Video called estimateCost with a `model` variable that did not exist in scope, and one ReferenceError on any keep-alive page takes the whole app down the moment Welcome unmounts." },
      { type: '\u2728', text: "Compare chat settings moved into the Studio rail by portal, so the rail shows a panel instead of its empty note." },
    ],
  },
  {
    version: 'v4.8.3',
    date: 'Aug 17, 2026',
    label: 'Recovery',
    changes: [
      { type: '\u{1F41B}', text: "Rebuilt from a clean 4.8.2 after a broken package blanked navigation out of Welcome. Welcome's hover and click paths are split \u2014 the card opens the Gallery on that entry, Redo restores the recipe." },
      { type: '\u2728', text: "unComfy LoRA loader inputs and plain-language errors; the prompt drawer chip reaches Forge and unComfy; July 2026 Imagine pricing; timestamps in Chat and Roundtable; CompareVideo height by flex rather than arithmetic." },
    ],
  },
  {
    version: 'v4.8.2',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u2728', text: "Welcome's Redo works for entries outside the working set: it loads `meta:` straight from the archive rather than bouncing you to the Gallery to find something the in-memory history had already cycled out." },
      { type: '\u{1F3A8}', text: "Compare's chat and generate modes share one language \u2014 hero shrinks on first ask, results above, floating glass pill below, settings justified across it." },
      { type: '\u2728', text: "Chat gains a settings panel with per-provider tools from the registry, temperature, and an MCP session gate." },
    ],
  },
  {
    version: 'v4.8.1',
    date: 'Aug 17, 2026',
    changes: [
      { type: '\u2728', text: "Roundtable takes Kimi's tools from the shared registry instead of a hand-written list, with continue-turn padding and a token estimate." },
      { type: '\u{1F3A8}', text: "Compare's navigation gains Interact; the version moves in the top bar; the first pass at the side-by-side chat glass pill." },
    ],
  },
  {
    version: 'v4.8',
    date: 'Aug 16, 2026',
    changes: [
      { type: '🐛', text: "Kimi's two failures and Gemini's 500 in the sprint roundtable were one bad message. A model that emits only a tool call and no prose committed an empty assistant turn — and Moonshot rejects the entire request when any assistant message is blank, so a single empty turn poisoned every later turn by every speaker. Empty turns are now refused at write, and filtered on the way out so transcripts saved before this build become usable again rather than permanently broken." },
      { type: '✨', text: "Large projects stop losing files. A 139-file project against the character budget meant ten arrived and 129 did not, which is why all three models correctly reported the same truncation. Raising the number would not fix it — no context window holds a real codebase. Above twenty files the default flips to an index plus read_file: the model sees every file that exists and fetches what it needs." },
      { type: '💡', text: "So read_file is now offered to every Roundtable speaker rather than only the builder — with an index, it is the only route to a file's contents, and withholding it would leave reviewers reasoning from filenames. Writing is still the builder's alone. Project chats get the read half too, deliberately without write: they have no builder role and no write log, and a model quietly rewriting your uploaded document with no record is not something to add casually." },
      { type: '🎨', text: "Every composer grows with its text now — Roundtable, Projects and Compare included. This was asked for globally twice and delivered partially twice, so it is a shared hook rather than a fourth copy. The order matters: reset the height before measuring, or the box grows and never shrinks." },
      { type: '✨', text: "Roundtables can be renamed and deleted, not just sessions. Rename was double-click only and undiscoverable; delete did not exist, so at a cap of two the space filled and stayed full. The cap is three now, and deleting confirms first because it takes every session with it." },
      { type: '🐛', text: "Kimi's web search toggle is back, and it does something. The flag hiding it was set when Kimi genuinely had no hosted search and nobody revisited it when the v4.5 registry said otherwise — so the registry and the panel disagreed and the panel won. The echo loop behind it is wired: the model asks, we hand its request straight back, and Moonshot runs the search on their side." },
      { type: '⚠️', text: "Known vendor bug on that path: Moonshot's own documented echo returns a 400 on kimi-k3 while working on kimi-k2.6. If a search turn fails on K3, that one is theirs — try K2.6." },
      { type: '✨', text: "Export any conversation as Markdown, plain text or JSON — Chat, Code, Projects and Roundtable. Roundtable exports keep speaker names, so a debate still reads as a debate. Images are deliberately left out: they are in the Gallery already, and inlining them would produce a file no editor opens comfortably. Attachments are listed by name and size instead." },
      { type: '✨', text: "Save a response to the Gallery. Stored as text rather than rendered to a picture — a response is kept for what it says, and an image of words is unsearchable and unreadable at thumbnail size. The Gallery draws these as text cards, and they collect, star and export like anything else." },
      { type: '💡', text: "The index-mode copy was rewritten too. It used to tell the model that full file contents \"were provided earlier in this chat\" — true in a long conversation, false in a fresh one, and it left the model with no way to get a file it needed. It now states plainly that it has the list and not the contents, and names the tool that fetches them." },
    ],
  },
  {
    version: 'v4.7',
    date: 'Aug 16, 2026',
    changes: [
      { type: '🐛', text: "Editing an older saved prompt no longer overwrites the newest one. The expanded view resolved which version to show from your selection and gated edit mode on it, then saved to the newest row regardless — so editing v1 in a three-version family rewrote v3 and left v1 untouched. Silent, no error, and you would only notice when the newest version had become something you never wrote. Found by Kimi in a review of this codebase." },
      { type: '🐛', text: "The top bar layout is back. The honeycomb had position: absolute, but an older `.topbar > *` rule scored higher than the component's own selector and forced it into the flex flow — where a full-width item under space-between claimed the left half and pushed everything right. The v4.6.1 fix was written as a narrower rule beside the old one, which does nothing: superseding a selector means deleting it." },
      { type: '🐛', text: "Attached files now show in the transcript, and the token estimate counts them. The estimator built its own payload without the attachment block, so a 40,000-character document cost you nothing on screen — which is exactly why it was impossible to tell whether files had gone out twice. Chips on each message show what was sent in full, what was cut, and what did not fit." },
      { type: '💡', text: "Those caps are ours, not the provider's: 20,000 characters per file, 120,000 per request. They were always applied; now they are visible." },
      { type: '🐛', text: "Dropping a file on a source panel fired the handler twice — the outer wrapper and the inner body both bound it with no stopPropagation, so one drop meant two file reads and two state transitions. Found by Kimi." },
      { type: '🐛', text: "Inline code no longer gets mangled by the formatter. Code spans were converted in place, leaving their contents in the string for every later pass, so bold markers inside backticks rendered as literal HTML. Order was the bug, not escaping — spans are extracted to placeholders first and restored last." },
      { type: '🐛', text: "A collection holding two hundred unstarred images no longer reports itself as empty. The reference list has filtered to starred entries since v4.3.6 and the empty state never caught up — it was telling you your data was gone. The star tooltip also described demotion behaviour that stopped existing in the same release." },
      { type: '✨', text: "Gallery collection cards drag to reorder, and the order sticks. Distinguished from image drops by MIME type rather than by inspecting the payload, so a collection id can never be misread as an entry id." },
      { type: '💡', text: "Projects finally received the v4.5 tool registry. It had drifted the same way the chat rail did before it: the outer condition admitted Gemini and then four of five toggles excluded it, and Kimi was shut out entirely despite having hosted web search. Both surfaces now share one component — and the schema builder reached Projects with it." },
      { type: '✨', text: "The Roundtable builder role is live. The builder can list, read and write project files; everyone else reads and reviews. Permission is decided by which speaker the loop is running, never inferred from the tool call, so a model cannot talk its way into writing. Every write keeps the version it replaced, and a log in the rail shows what changed and why." },
      { type: '💡', text: "The tool loop is bounded at four rounds, and the model is told when it has reached the last one so it wraps up rather than being cut off mid-thought. No per-call confirmation — approval is per turn, reviewed afterwards through the log. A gate on every call would be unusable by the fifth message." },
      { type: '✨', text: "MCP: connect a remote tool server and the model can use it. Worth being precise about what this is — the provider connects to the server from their own network and results come back in the conversation, exactly like web search. Nothing runs on your machine and nothing on your disk is read. xAI, GPT and Gemini; Kimi's integration lives in their terminal app, not their API." },
      { type: '⚠️', text: "MCP endpoints must be https, and that is an error rather than a warning: the provider connects from their infrastructure, so anything else would carry your token and every tool argument unencrypted across a network you cannot see. Servers arrive switched off." },
      { type: '💡', text: "Connecting a server does not disable the native tools. They are provider-native and cheaper; MCP is for reaching what the provider cannot. Where a server looks like it duplicates something already switched on, you get a warning rather than a decision made for you." },
      { type: '✨', text: "New Roundtable stance: Design sprint. Grok on product and architecture as builder, Gemini on engineering because it alone can read a URL and run code, GPT on UX because it can draw a mockup rather than describe one, and Kimi on verification precisely because it has no tools and no stake in defending an implementation it produced. Every turn ends in a structured verdict with a flag for when the question needs you rather than more discussion." },
      { type: '💡', text: "Attached project files now declare their own completeness up front — how many arrived whole, how many were truncated, how many were dropped — with an instruction to treat the rest as unread. The per-file markers were already correct, but they sit at the end of a file body, so a reader forms conclusions about code that stops mid-function and learns their view was partial only afterwards." },
      { type: '🐛', text: "Smaller, all from Kimi's review: sequential IndexedDB reads in the reference picker batched (and filtered before reading, not after); the mask export contract written down honestly, since antialiased strokes mean it was never pure black and white; a slider band clamped to its track; a per-render random id replaced with a stable one; the size-preview flash removed rather than repaired, because the canvas beside it already draws the real thing." },
    ],
  },
  {
    version: 'v4.6.1',
    date: 'Aug 16, 2026',
    changes: [
      { type: '🐛', text: "The honeycomb, fourth attempt, with the actual root cause. It was never a wiring bug — the CSS shipped and the pointer listener ran. xAI's tint is #9ca3af and Compare's is #8b8f98, both grey, and light mode's background is pure white. At 26% opacity masked to 34% ambient alpha, the stroke resolved to about #f0f1f2 on #ffffff. It rendered perfectly and could not be seen." },
      { type: '💡', text: "I reached for opacity to fix the \"headline is illegible\" report when the keep-out mask already solved that. Fading the whole texture was the wrong lever and it went to zero. Contrast is now handled by --comb-ink, which darkens the tint against the page in light mode and lifts it in dark, and the strengths went back up." },
      { type: '✨', text: "One honeycomb component, three mounts: Welcome sky, topbar, and now the navigation sidebar — each tinted to the active space, each lit by the pool of light that follows your cursor, all sitting beneath the tabs. Three separate implementations had accumulated across v4.5 and v4.6; adding the sidebar was the moment to stop writing variants." },
      { type: '💡', text: "New diagnostic: Honeycomb visibility reports computed opacity AND stroke-to-background luma distance. \"Renders\" was never the right question — a thing can render perfectly and be invisible, and those two failures looked identical for three builds." },
      { type: '🐛', text: "Pinning the rail on Compare no longer lays it over the page. One flag was answering two questions: Compare had showsHistoryRail false, so no grid column was reserved, so v4.3.9's \"pinned without a column stays an overlay\" rule fired. Compare does have a rail — Panel, Files, Notes — it just is not a history rail. Split into hasRail and showsHistoryRail." },
      { type: '🐛', text: "The composer prompt drawer was cut off and fed the wrong list. It showed saved SYSTEM prompts, which belong in the settings rail where they are managed. It now shows chat prompts — the starter set plus anything saved from the composer — and sits on the transcript-options row, left-justified, opening in bounds." },
      { type: '✨', text: "Starter prompts are structured outputs now. Make me a budget, Make me an app, Compare my options, Explain this to me, Review my work — each carries an answer shape, so loading one sets up both the words and the form." },
      { type: '🐛', text: "Interact composers grow as text wraps, using the same three lines the Generate composer has had since v3.x rather than a second implementation. Reset to auto first or scrollHeight reports the old height and the box only ever grows." },
      { type: '✨', text: "The Roundtable builder role. Exactly one speaker may write to the project files; everyone else reads and argues. A single writer is not a limitation — it deletes write serialisation, merge conflicts and last-write-wins destruction outright. It is a role rather than a hardcoded provider, so someone without an xAI key can point it at GPT." },
      { type: '✨', text: "File tools as custom functions: list_files, read_file, write_file. Read and list are safe on any speaker; write is gated to the builder. There is deliberately no delete — a model that can remove a file can remove the wrong one, and the recovery story for that is an export you may not have taken." },
      { type: '⚠️', text: "Every model write is a revision, never an overwrite in place. The previous contents are pushed onto the file's history before the new text replaces them, capped at eight so an unbounded history cannot quietly fill the storage quota — and quota pressure is what evicts an archive. A smoke check asserts a write cannot destroy what it replaced." },
      { type: '💡', text: "Reviewers can propose edits for the builder to apply, behind a toggle. Without it, disagreement between speakers has nowhere to go and they can only restate positions at each other. With no builder set, nobody writes — which is exactly how every earlier roundtable ran, so nothing saved before this version changes behaviour." },
    ],
  },
  {
    version: 'v4.6',
    date: 'Aug 16, 2026',
    changes: [
      { type: '🐛', text: "Attachments survive tool calls. The Responses path flattened every message to plain text and discarded anything that was not a text part — so switching on image generation, code interpreter or web search made your attached image vanish before the request was even built. The model was not refusing to look at the picture; it never received one. Its own comment said \"web search is text-driven so we drop inline images\", which was true when web search was the only hosted tool and quietly false ever since." },
      { type: '🐛', text: "The honeycomb-on-hover is back on the Welcome screen. Fixing the legibility bug in v4.5 replaced the mask shorthand outright, and replacing a shorthand discards every layer it held — including the cursor pool. The hero keep-out is now a third layer composited over it rather than a replacement for it." },
      { type: '🐛', text: "The topbar honeycomb actually renders. v4.5 built it as a three-layer CSS mask on .topbar::after and it never painted. Rather than debug a fragile compositing chain, this reuses the SVG pattern approach already proven on the Welcome screen — tinted per space, lit by the same pool of light that follows your cursor." },
      { type: '✨', text: "Transcript modes on Chat and Code, using the Roundtable's exact vocabulary. This turn sends only what you typed; Recent sends the last 24 messages; Everything sends the lot. The control sits in the composer footer beside the token count it changes, because a cost setting buried in the rail is one nobody connects to the cost." },
      { type: '✨', text: "Saved prompts are reachable from the composer, not just the settings rail. The rail still owns naming, saving and deleting; the composer shelf only loads. A prompt saved with an answer shape restores both — loading the words without the form gives you half a setup and no sign the other half is missing." },
      { type: '✨', text: "Collection chips drag to reorder, and the order flows straight through to the References dropdown because both read the same array. Arrow buttons alongside, since a reorder you can only do with a mouse is not a reorder everyone can do." },
      { type: '✨', text: "Gallery images can be attached straight to a provider's Chat composer. Videos are excluded — no chat tab accepts one, and a button that silently does nothing is worse than no button." },
      { type: '✨', text: "Clear chat in the settings rail: empties the transcript and leaves your model, system prompt, tools and temperature exactly as they were. New conversation resets everything; this is the one you actually reach for mid-session. Confirms first, because it is not undoable and sits next to a button that looks similar." },
      { type: '🎨', text: "xAI Chat now defaults to Grok 4.6 and Code to Grok Build 0.1. Both ids were verified against the model catalog rather than typed from the request — inventing a model id is a mistake this project has made before. Affects fresh sessions only; existing saved configs keep what they had." },
      { type: '💡', text: "New diagnostic: Decoration targets. Three builds have now shipped CSS attached to a selector nothing renders — data-page=\"roundtable\" when the page id was compare-projects, :root[data-theme=\"dark\"] when this app uses prefers-color-scheme, and .topbar::after. Valid CSS, no error, no effect. The check asserts the elements exist and that the space tint resolves." },
      { type: '💡', text: "Two more diagnostics: Attachments on tool calls asserts an image survives the Responses conversion, testing the exact exported function the sender uses rather than a copy — a test against a re-implementation is how the original bug went unnoticed. Transcript modes asserts each mode sends what it claims and reports what it left out." },
    ],
  },
  {
    version: 'v4.5',
    date: 'Aug 16, 2026',
    changes: [
      { type: '✨', text: "Every provider's tools are wired, and there is now one place that knows what each can do. utils/toolCapabilities.ts replaced four separate answers to \"does this model have web search\" — a hand-written toggle block, two request builders, and nothing at all in the tips. They had already drifted: Kimi's tools panel was hidden entirely despite it having hosted web search, and Gemini was missing url_context and file_search outright." },
      { type: '🎨', text: "The tools rail is generated from that registry. A provider that gains a tool gains a switch, a plain-language blurb and a tip with no edit anywhere. A provider that lacks one shows nothing — and if a saved config has it switched on, a notice says it is not being sent rather than leaving a dead toggle looking live." },
      { type: '✨', text: "Answer shape: ask for a filled-in form instead of an essay. Pick fields and types in the settings rail, press Add to prompt. The generator cannot emit an invalid schema — object root, additionalProperties always stated, nullables as type arrays, arrays always carrying an items schema, empty choice lists caught before they leave. Every one of those is a documented 400 you will now never see." },
      { type: '💡', text: "The Roundtable's jury verdict reads structured output first and falls back to the old text form. It was pure string-matching — a model that phrased the line differently broke the parse silently. The fallback stays because Kimi cannot be held to a schema at all, so a four-way table always has one speaker answering in prose." },
      { type: '✨', text: "The / menu is now a capability router. It offers shortcuts for the tools this provider actually has, so the list differs per tab. A slash command never switches a tool on for you — turning on something billable because you typed a slash would be a nasty surprise." },
      { type: '✨', text: "Tips for tools, answer shape and the / menu, written per provider and generated from the same registry, so a tip cannot describe a tool the tab does not have. Written for someone who has never heard the word \"tool\" — and every entry says what it cannot do in the same breath as what it can, because the surprise is always the limit." },
      { type: '🐛', text: "The Welcome headline is readable again. The lattice mask was inverted: it concentrated the honeycomb at 50%/34%, which is exactly where the headline sits, and the cursor pool then added more of it wherever you pointed. Now the comb thins behind the hero and lives toward the edges, with a soft page-coloured plate under the text." },
      { type: '🐛', text: "The whole v4.4 pass was tuned against the dark theme and read as grey mush in light mode. Strengths are theme-aware now — and the first attempt at that used a [data-theme] selector, which this app does not have. It selects by prefers-color-scheme, so light mode would have silently kept the dark values. Caught in review." },
      { type: '🎨', text: "The honeycomb extends into the topbar across every space, tinted to that space and lit by the same pool of light that follows your cursor. Drawn as a mask over a flat tinted fill, because a data-URI SVG cannot read a CSS variable and baking the colour in would mean seven encoded copies of one tile." },
      { type: '💡', text: "One pointer listener for the whole app now, in App.tsx. The Welcome aurora and the topbar comb both read the same two custom properties, and two writers for one value is the duplicate-registry mistake wearing a different hat." },
      { type: '🐛', text: "Found and fixed out of scope: the space tint table existed verbatim in two components and near-verbatim in a third. Consolidated into spaces.ts. Three registries for one fact is how a chip ends up a different colour from the pane it opens." },
      { type: '⚠️', text: "Moonshot retires kimi-k2.5 and the moonshot-v1 series on 31 August 2026. The catalog was already clean; a smoke check now guards both the model list and the pricing table, since a retired id lingering in pricing is how a dead model stays selectable from a saved config." },
      { type: '💡', text: "Four new diagnostics: the tool registry (unsupported tools must never reach the wire, configured-only tools must be gated), the schema builder (every documented rejection asserted against), retired models, and the cursor light — that last one catches a CSS variable being shadowed locally, which would silently stop the comb tracking with nothing in the console." },
    ],
  },
  {
    version: 'v4.4',
    date: 'Aug 15, 2026',
    changes: [
      { type: '🎨', text: "New Welcome screen: an aurora well over a honeycomb lattice, both tinted by whatever you are pointing at. The comb reveals itself in a pool of light that follows the cursor, the archive strip and the eyebrow line rotate together on one 15-second beat, and hovering a generation card takes the whole page to that generation's provider colour." },
      { type: '🐛', text: "The bloom is no longer a grey rectangle. It was a child of .welcome-launcher, and .app-shell sets overflow:hidden — a 90px-blurred gradient was being scissored to its element box. That hard edge was the clip, not the gradient. The whole atmosphere is portalled to document.body now, where nothing is in the path." },
      { type: '🐛', text: "Descenders stopped being cut off the headline. -webkit-background-clip:text clips to the element box, and line-height:.92 puts the tail of a g or y outside it. Fixed with padding-block-end plus a matching negative margin, so nothing in the layout moves." },
      { type: '🐛', text: "The lattice no longer drops out in patches. A 1px hairline inside a 30-degree repeating-linear-gradient lands on fractional pixels and whole repeats round away to nothing. It is an SVG pattern now — integer tile bounds, crisp at any zoom. It is also an actual hexagon rather than the crossed diamonds it was drawn as before." },
      { type: '🐛', text: "\"Open workspace\" goes somewhere. It used to clear the splash flag and set no page at all, so you landed on whatever `page` happened to hold — which initialises to image-to-video. Main chrome would come back over a tab nobody chose. The destination now comes from each space's own nav registry, and a smoke check asserts every space resolves one." },
      { type: '🐛', text: "Token usage no longer reads 0 in · 0 out · $0.00000 on a turn that clearly cost money. Usage was only captured on response.completed, but incomplete is an equally real terminal state. Usage is now taken from any event that carries it, so a silent under-report cannot reach the session spend figure." },
      { type: '✨', text: "Models stop apologising for a limitation this client does not have. Asked for something interactive, Grok would answer \"I can't render a preview in this chat (it's text-only)\" and downgrade to a JSON description of a page — true of most chat clients, not of this one. The default system prompt now says what the output surface can actually do." },
      { type: '💡', text: "The shell's background drops out via a body class the launcher adds on mount and removes on unmount, rather than a second flag set from separate state. v4.3.9 was spent removing exactly that split on the rail; repeating it here would have been the same bug in a new place." },
      { type: '⚠️', text: "Custom properties: no --wl-mx/--wl-my defaults are declared on the sky layer. A local declaration beats an inherited one, so defining them there would permanently shadow the values the pointer handler writes to :root. Defaults live in the var() fallbacks." },
      { type: '💡', text: "An archive card can be unmounted mid-hover by the 15-second reshuffle, and a removed node never fires mouseleave. Cleanup on unmount releases both the page tint and the rotation pause, so the screen cannot be left tinted to a generation that is no longer on it." },
    ],
  },
  {
    version: 'v4.3.9',
    date: 'Aug 15, 2026',
    changes: [
      { type: '🐛', text: "The pinned rail no longer takes over the page. Going pinned switches the rail to position:static, which makes it a real grid item — but it only has a column to land in when the shell sets data-rail=\"on\", and that flag is computed separately and forced off on every home page and while the Welcome flag is set. When the two disagreed there were FOUR children in a TWO-column grid: the rail claimed its own implicit row and the topbar was squeezed into a 224px column. The pinned layout is now scoped to data-rail=\"on\", so there is one source of truth. Pinned without a column stays the overlay it already knew how to be, held open — which was the documented intent of the v4.3.6 guard all along." },
      { type: '🐛', text: "The Welcome strip shows ten, because it now reads the archive. It was reading `history`, which useStorage caps at 50 entries, then filtering out every video mode — with eight stills among the last fifty generations it could only ever show eight cards no matter what the limit was set to. It reads meta: from IndexedDB now, the same permanent index the Gallery uses. The grid is also pinned to five fixed columns; auto-fill made the count depend on container width." },
      { type: '🎨', text: "Welcome launcher, properly. A two-layer aurora that drifts with the selected provider's tint, a gradient-cut hero, a composer that lights its own edge on focus, and a sheen on the primary action. Everything animated is transform or opacity only — no blur or shadow keyframes, which is what made the old bloom stutter." },
      { type: '✨', text: "Archive cards explode their metadata on hover: a dashed connector with node dots, rows arriving along a shared axis with a stagger, tinted by the space that made the thing. Three earlier attempts were clipped because the launcher shell and the grid both bound their children and no amount of negative inset beats an ancestor's overflow. This one measures the card and draws in a portal on document.body, so nothing is in the path — the same trick MaskCanvas uses for the brush ring." },
      { type: '✨', text: "Interactive preview in chat. An html, svg or xml block gets a Preview toggle that renders it live. Worth being clear about what this is NOT: the code interpreter is a Python sandbox on the provider's machine and can only ever return stdout — rendering a page is a client job, so this needs no provider support at all." },
      { type: '⚠️', text: "That preview runs in an iframe with sandbox=\"allow-scripts\" and deliberately WITHOUT allow-same-origin. Granting both together is equivalent to no sandbox: the frame could reach back into this origin and read the archive, the key cookie and localStorage. Do not add it, and do not swap srcdoc for a blob: URL, which would inherit the origin." },
      { type: '✨', text: "Archive maintenance in Diagnostics. Eviction protection can now be requested rather than only warned about — it is a permission request and cannot delete, move or reset anything. Unreachable media gets a read-only scan that reports the count and measured size, and removal is a separate second click that re-reads the archive index first, so a scan left open cannot delete media that has since become live. The index itself is never a deletion target on any path." },
      { type: '🐛', text: "History cards had two buttons doing the same job. The small one now loads the prompt text only and leaves your current settings and sources alone; the full-width Redo still restores the whole recipe." },
      { type: '🐛', text: "Text → Image renders no longer leak into the Code tab's rail. Chat keeps them, because images the model draws in conversation belong there. Known limit: an in-conversation image and a tab render are archived identically, so the chat rail still shows both — separating them needs a surface field, and archive meta is a whitelist on write, so that is a migration rather than a one-liner." },
      { type: '💡', text: "The project-file smoke warning was the test's own fixture, not the app. Its selected file held 27 characters, and an index entry's filename header is longer than that, so index mode was correctly not smaller and the check warned every run. Fixture enlarged; the assertion means something now." },
    ],
  },
  {
    version: 'v4.3.8',
    date: 'Aug 15, 2026',
    changes: [
      { type: '🐛', text: "Roundtable composer is reachable. The workspace asked for calc(100vh - 52px - 56px), which counted the topbar and nothing else — not the page header above it, not .main-content's padding, not its 20px flex gap. It overshot the available box by roughly 99px, and v4.3.7's overflow:hidden then clipped exactly the band the composer sits in. Height now comes from the flex parent, so there is no number left to be wrong. The v4.3.7 selector fix was real and is retained; it just was not the cause." },
      { type: '🐛', text: "Inpaint paint is visible again. The strokes canvas was filled with OPAQUE black and the preview was composited with source-in, which keys off alpha rather than luminance — so the accent fill was kept across the whole surface and the layer was a uniform wash before you touched it. Strokes had been landing correctly the entire time and changing nothing on screen. Strokes now live on a transparent layer (erase = destination-out) and the pure black-and-white export the backends need is composited on demand." },
      { type: '✨', text: "Size preview is an actual preview. It read none of the {w,h} the settings panel dispatches and flashed a full-canvas wash for 720ms. It now draws a contained, proportional rectangle with the numbers on it, tracks the slider while you drag, and fades once you stop." },
      { type: '💡', text: "Chat and Code were re-sending everything, every turn. Projects got a 24-message window and Roundtable got transcript modes in 4.3.5; the two tabs that run longest got neither. They sent the full transcript, including code-interpreter output the UI had injected into the message text, with every attached image's base64 replayed from the first turn onward." },
      { type: '🐛', text: "New utils/chatWire.ts is the single source of truth for the Chat/Code payload: 24-message window, tool chrome stripped from assistant text, images replayed for the last 5 attachments only. The composer's estimate reads the same function, so the number on screen cannot drift from the bytes on the wire." },
      { type: '✨', text: "Token estimate on every chat tab. It was gated behind isGpt, so xAI Chat and Code never showed one at all, and on GPT it counted only the draft box — the cheapest part of a request. It now counts system prompt + windowed history + draft, shows an input-side cost, and names what was not re-sent instead of trimming silently. o200k is GPT's tokenizer, so off-OpenAI this is labelled an approximation rather than presented as a reading." },
      { type: '✨', text: "Tool and search activity is now expandable in Chat and Code — code, output and sources in a collapsed block you can open. Because it lives on the message as structured data instead of inside the text, it is cheaper than the raw dump it replaces rather than more expensive." },
      { type: '🎨', text: "Chat and Code adopt the Roundtable's message treatment: speaker badge and name above the bubble, speaker tint on a left rule, model named while it is answering. Tints come from SPEAKER_META, the same registry the Roundtable panes and the Compare chip read." },
      { type: '🐛', text: "A code run no longer looks like a web search. The Responses path called onSearching(true) with no tool the instant a request was sent, and the UI's fallthrough glyph was a globe — so every turn opened with the web-search icon regardless of what ran. Waiting on the model is now its own state." },
      { type: '⚠️', text: "The image cap is a real trade-off: a follow-up about an attachment from more than five images ago will not have the pixels to look at. The transcript and the archive keep it; only the wire stops carrying it." },
      { type: '💡', text: "Compare's side-by-side chat panes deliberately did NOT get the message treatment in this build. Landing it well on Chat and Code first was the call; extrapolating comes after." },
    ],
  },
  {
    version: 'v4.3.7',
    date: 'Aug 15, 2026',
    changes: [
      { type: '🐛', text: "Roundtable: page id is compare-projects — CSS overflow lock now matches so the composer cannot scroll away." },
      { type: '✨', text: "Gallery: Favorite selected toolbar control (2+ cards); card stars retained." },
      { type: '🐛', text: "Tool busy labels name the real tool (web / X / code / image) across Responses events — no more always-Searching-the-web." },
      { type: '🐛', text: "MaskCanvas rewritten: paint + brush ring work again; accent paint layer is the hit target; size overlay on inpaint surface." },
      { type: '✨', text: "Local Size rail: full-width sliders + Match source above them (Forge + unComfy inpaint/i2i)." },
      { type: '✨', text: "Welcome bloom restored; smoke tests cover stars helper, tool routing gate, app version." },
    ],
  },
  {
    version: 'v4.3.6',
    date: 'Aug 15, 2026',
    changes: [
      { type: '🐛', text: "Nav lock: navigate() and space switches clear Studio Welcome so data-welcome cannot hide the sidebar on real pages." },
      { type: '🐛', text: "data-welcome only on the initial Studio Welcome — provider home tabs keep topbar + sidebar." },
      { type: '✨', text: "Welcome recents: exploded isometric callout panel (stem + Model/Mode/Space/When) + Make it again — not cramped inside the thumb." },
      { type: '✨', text: "Gallery: star on each card (bottom-left); bulk Favorite selected next to Sort Compare runs (needs 2+ selected)." },
      { type: '🐛', text: "Pinned rail on home, favorites-only refs, MaskCanvas, size sliders, Roundtable composer pin from earlier 4.3.6 work retained." },
    ],
  },
  {
    version: 'v4.3.5.1',
    date: 'Aug 14, 2026',
    changes: [
      { type: '✨', text: "Selective project files (Projects + Roundtable). Search, All/None/visible bulk actions — not 200 tiny clicks. contextFileIds on the project; undefined still means all for legacy." },
      { type: '✨', text: "Roundtable transcript modes: Continuation only · Recent history (default) · Entire transcript. Tokenizer estimate follows the mode and files mode." },
      { type: '✨', text: "Roundtable per-speaker tools (Web, Code, X, Image / Gemini Search+Code) wired through runRoundtableSpeaker. Files index/full fingerprint parity with Projects." },
      { type: '✨', text: "Roundtable glass pill composer. Account smoke tests cover file selection + transcript slice behavior." },
    ],
  },
  {
    version: 'v4.3.5',
    date: 'Aug 14, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Projects token burn. System prompt defaults to a file INDEX after the first full inject per chat; full bodies only when the file set is new to that chat or the user hits Re-read project files. History is windowed (last 24 messages) on the wire; the UI still shows the full transcript." },
      { type: '\u{1F41B}', text: "Tool/search markup is stripped for the outbound request (and expandable in the UI for insight). Display does not equal tokens." },
      { type: '✨', text: "Projects: Answering… busy indicator; this-turn token estimate (gpt-tokenizer); session + last-call usage; spend metering via costPer1M + onUsage." },
      { type: '\u26A0\uFE0F', text: "Earmark: auto-summarize older turns beyond the hard window — not in this release." },
    ],
  },
  {
    version: 'v4.3.4.2',
    date: 'Aug 14, 2026',
    changes: [
      { type: '✨', text: "Projects: delete chat. Each chat row has a ✕; last chat is replaced with a fresh empty one rather than leaving a project with nowhere to type." },
      { type: '✨', text: "Projects: model + tools live in the app Settings slide-out rail (portal), same place as Chat/Code config — not a fourth tab on the project side pane. Files / Instruction / Notes stay on the canvas." },
      { type: '✨', text: "Projects: glass pill composer (chat-composer-shell / chat-composer-pill), matching Chat and the generative FloatingCommandBar." },
      { type: '\u26A0\uFE0F', text: "Legacy Project_handoff_*.txt files are no longer shipped in the package; LOCAI_MASTER_HANDOFF and LocAI_ARCHITECTURE remain the resume docs." },
    ],
  },
  {
    version: 'v4.3.4.1',
    date: 'Aug 14, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Projects image-tool plumbing. Chat kept hosted image results off the message text via onImage; Projects had no sink, so multi-MB data URIs went into onChunk, blanked the pane during stream, and risked replaying as tokens. ProjectWorkspace now passes onImage, stores results on ProjectMessage.generatedImages, and renders them with MediaBlock — same contract as Chat." },
      { type: '\u{1F41B}', text: "makeOpenAiCompatSender forwards onImage into sendChatMessage for every OpenAI-compatible project tab (xAI, GPT, Kimi)." },
      { type: '✨', text: "Project Settings toggles: clearer on/off chrome so the xAI black accent no longer reads as a missing control." },
      { type: '\u26A0\uFE0F', text: "Roundtable still intentionally runs with tools off (argument, not search). Not a miss." },
    ],
  },
  {
    version: 'v4.3.4',
    date: 'Aug 14, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Imagine 2.0 controls restored. quality, resolution, aspect_ratio and n are on the wire again for Text-to-Image, Image-to-Image, Multi-Image Edit and Compare. Still never send response_format:b64_json on 2.0 — URL path + /imgen inline. Earlier empty 500s tracked to long/complex prompts more than to the field set; short prompts and the full probe both succeed." },
      { type: '✨', text: "Project Settings rail. Files / Instruction / Notes / Settings. Settings carries the same provider-native tools as Chat and Code: web search, X search, code interpreter, image generation (xAI); web + code interpreter (GPT); Google Search grounding + code execution (Gemini). Toggles persist per project and flow through SendArgs into the send adapters." },
      { type: '✨', text: "Roundtable messages use MessageContent (rich text) like Projects and Chat — bold, headings, code blocks and media render instead of raw markdown." },
      { type: '\u26A0\uFE0F', text: "Some long or moderated 2.0 prompts still return empty 500s upstream. That is not a missing control field. Prefer shorter prompts when diagnosing." },
    ],
  },
  {
    version: 'v4.3.3.6',
    date: 'Aug 14, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Imagine 2.0 generates again. Probe proved minimal { model, prompt } returns 200 through the Vite proxy; quality + resolution hang the socket; a minimal retry right after a hung full request also hangs. generateTextToImage now sends model+prompt only for 2.0 on the first attempt — no full body, no poisoned retry. Quality/resolution chips stay visible but are not put on the wire until a one-field probe names a safe field." },
      { type: '✨', text: "Project messages use the same rich-text renderer as Chat and Code (bold, headings, lists, fenced code blocks, inline media). ProjectWorkspace had been printing raw markdown with whiteSpace:pre-wrap, so **asterisks** and tool markup looked broken. MessageContent is now a shared component." },
      { type: '\u26A0\uFE0F', text: "2.0 quality, resolution and aspect are intentionally omitted on the wire. Default medium quality still applies server-side when the field is absent. Isolation of which single control field is fatal is the next diagnostic, not this release." },
    ],
  },
  {
    version: 'v4.3.3.5',
    date: 'Aug 14, 2026',
    changes: [
      { type: '✨', text: "Grok 4.6 is selectable in xAI Projects. It was already in CHAT_MODELS with the verified id and pricing; the Projects tab used a hard-coded whitelist that omitted it, so the model never appeared — the same class of silent miss called out in the v4.3.2.1 comment on that whitelist." },
      { type: '✨', text: "Imagine 2.0 probe on Account → Diagnostics. Direct curl with a minimal body succeeds; the same body through the Vite /v1 proxy produces a socket hang-up for this model only (Quality and Speed work through that proxy). The probe runs the minimal shape and the full controls shape through the exact path Text-to-Image uses, and shows status, timing, hang-up flag and body snippet for each — so the next session has data instead of another theory." },
      { type: '\u{1F41B}', text: "Empty-500 error text on Imagine 2.0 now points at the known proxy-vs-curl discrepancy and at the Account probe, instead of leaving only “the server returned no detail”." },
      { type: '✨', text: "imageCapabilities registry updated for 2.0 (and the obsolete speed id removed) so it matches IMAGE_MODELS / types." },
      { type: '\u26A0\uFE0F', text: "Imagine 2.0 still fails through the app proxy. The probe is the diagnostic; a transport fix is the next step once the probe result is in hand. Each successful probe costs one image generation." },
    ],
  },
  {
    version: 'v4.3.3.4',
    date: 'Aug 13, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Imagine 2.0 requests now SUCCEED even when a parameter is unsupported. This model does not reject a bad field \u2014 it severs the connection, returning no status and no body, which left three successive guesses at the culprit with nothing to go on. The request is now sent in full; if it dies, it retries once with the only shape ever proven to work (model and prompt) and logs exactly which fields were dropped. The image arrives either way, and the console names the offending field instead of costing another release to find it." },
      { type: '✨', text: "A QUALITY control appears on Text to Image when Imagine 2.0 is selected \u2014 low or medium \u2014 and is hidden for every other engine, since no other model accepts the field." },
      { type: '\u26A0\uFE0F', text: "The cost estimate for 2.0 quotes the MEDIUM tier at both resolutions. Low is two cents cheaper per image and the estimate does not yet read the control, so a low-quality run is over-quoted rather than under-quoted \u2014 the safe direction to be wrong in." },
    ],
  },
  {
    version: 'v4.3.3.3',
    date: 'Aug 13, 2026',
    changes: [
      { type: '\u{1F41B}', text: "IMAGINE 2.0, ACTUALLY FIXED. The v4.3.3.2 release notes described this fix but the code never contained it: the edit script that removed response_format hit an error partway through and aborted before writing, so the app kept sending b64_json and kept getting its connection severed. The URL-handling half of the fix HAD landed, which made the notes look honest and the behaviour look unchanged. Both halves are now in." },
      { type: '\u{1F4A1}', text: "2.0 severs the connection when asked for base64 \u2014 proven by calling the API directly: identical request without response_format returns an image, with it the socket hangs up. It now returns a temporary url, and the bytes are fetched and inlined immediately through the /imgen proxy route, because an archive holding a link that will 404 later is worse than useless." },
      { type: '\u{1F41B}', text: "Reverted v4.3.3.1's forcing of quality and resolution on 2.0 \u2014 built on a theory the direct call disproved. Quality is optional and defaults to medium, confirmed by the billed rate with the field absent." },
    ],
  },
  {
    version: 'v4.3.3.2',
    date: 'Aug 13, 2026',
    changes: [
      { type: '\u{1F41B}', text: "IMAGINE 2.0 NOW WORKS. The model severs the connection when asked for base64 \u2014 the socket hangs up with no response at all, which the dev proxy surfaced as a bare 500 with an empty body. Proven by calling the API directly: the identical request without response_format returns an image every time, and adding response_format kills it. The docs only ever demonstrate base64 with the older engines, and the native SDK spells the field image_format, so base64 is treated as unsupported on 2.0." },
      { type: '\u{1F4A1}', text: "2.0 returns a TEMPORARY url instead. An archive holding a link that will 404 later is worse than useless, so the bytes are fetched and inlined immediately \u2014 through a new /imgen proxy route, because the image host is a different origin and the browser would block the fetch. NOTE: proxy changes need a dev-server restart; Vite does not hot-reload them." },
      { type: '\u{1F41B}', text: "Reverted v4.3.3.1's forcing of quality and resolution on 2.0. That was built on the theory that the 500 was a validation error, which was wrong \u2014 quality is optional and the server does default to medium, confirmed by the direct call billing at the medium rate with the field absent." },
    ],
  },
  {
    version: 'v4.3.3.1',
    date: 'Aug 13, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Imagine Image 2.0 returned a 500 on every request, with an EMPTY response body \u2014 a server fault rather than a validation error, so there was nothing to read. The tell was in GET /v1/image-generation-models: 2.0 publishes its price as a matrix keyed on (quality, resolution) with no scalar fallback, unlike the older engines which carry a single image_price. Both fields are now sent as required for this model rather than trusting the documented default." },
      { type: '\u{1F41B}', text: "The Cancel button on Text to Image was wired to an empty function \u2014 it did nothing at all, which is why a hung request could not be stopped. It now aborts the request for real." },
      { type: '\u{1F41B}', text: "A failed generation could surface a blank error. The API's own message is used when there is one; when the body is empty the message says so, instead of showing nothing and leaving you without anything to act on." },
    ],
  },
  {
    version: 'v4.3.3',
    date: 'Aug 13, 2026',
    changes: [
      { type: '✨', text: "IMAGINE IMAGE 2.0 is available on every xAI image tab \u2014 text-to-image, image-to-image and multi-image edit \u2014 as a model option alongside Quality and Speed. Same endpoint as the others, so it is a model id and one parameter rather than a new code path. Its published pricing is wired in, and because price varies by resolution the estimate follows the 1K/2K choice." },
      { type: '\u{1F41B}', text: "SAVE PROMPT looked disabled and gave no sign it had worked. It was painted permanently in the app's dimmed colour \u2014 the same colour used for disabled controls \u2014 and clicking produced no feedback, so a working button looked broken and a successful save looked like nothing happened. It now reads as live and confirms with a tick." },
      { type: '\u{1F41B}', text: "Asking for an image in chat sent a `size` parameter the images endpoint does not accept, hidden behind a type cast that skipped the check. Aspect requests were being silently ignored; it now sends the documented aspect_ratio." },
      { type: '\u{1F4A1}', text: "The `quality` parameter is gated to Imagine 2.0, which is the only model that supports it \u2014 sending it to the older engines risks a rejection for an unknown field." },
    ],
  },
  {
    version: 'v4.3.2.1',
    date: 'Aug 13, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE TIPS PANELS DISAPPEARED from Chat and Code. The new actions panel was nested inside a block that only renders when a mount supplies introTips \u2014 which the xAI chat and code tabs never do. Everything in that block, old and new, was invisible. It now renders whenever there are tips OR actions to describe, and opens by default, because a feature nobody can find is not a feature." },
      { type: '\u{1F41B}', text: "Grok 4.6 never appeared in the model list. Adding it to the catalog was not enough: the chat tabs ran a hardcoded whitelist of three ids. That is now an EXCLUDE list, so a new model shows up by default and only has to be argued out." },
      { type: '\u{1F41B}', text: "\"/\" did nothing on Chat and Code \u2014 the palette shipped inside the shared composer component, and those two tabs render their own. Same hook, now wired to their textarea, floating above the composer with arrow keys, Enter and Escape." },
      { type: '\u{1F41B}', text: "Images generated on the generative tabs were showing in the Chat and Code side rail. Those pages had no entry in the page-to-mode table, so the fallback matched on SPACE alone and swept up every render in xAI. Conversation tabs now match only images the model drew in-conversation." },
      { type: '\u{1F3A8}', text: "Asking for an image in chat now generates it IN THE CHAT and files it to the gallery, instead of throwing you out to the generate tab with the prompt loaded. The request was made in the conversation, so the picture belongs in the conversation." },
    ],
  },
  {
    version: 'v4.3.2',
    date: 'Aug 13, 2026',
    changes: [
      { type: '✨', text: "ASK IT TO DO THINGS. Grok and GPT chat and code can now propose actions \u2014 save a prompt, add to this tab's note, set up an image \u2014 and carry them out once you approve. NOTHING RUNS ON ITS OWN: the model proposes, a card appears with the arguments filled in, and you press Run. The card is also the form, so you can edit anything before it happens." },
      { type: '\u{1F4A1}', text: "Image requests open the generate page with the prompt loaded rather than firing from the chat tab. The image pages own model choice, aspect handling, collection filing and cost display; a second generation path would have been a worse one, and you still press Generate." },
      { type: '\u{1F50C}', text: "Tools are offered PER MODEL, not per provider. An allow-list covers the Grok 4 and GPT-5 families; non-reasoning variants, mini models and image/video ids are blocked outright, and anything unverified gets a plain conversation instead. Roundtable seats and the older models kept on the chat pages for reproducing past results are protected by construction \u2014 an old model handed a tool list either errors or ignores it silently, and silent is worse." },
      { type: '✨', text: "Type / at the start of any composer for shortcuts \u2014 framing, detail, clear \u2014 with arrow keys, Enter and Escape. Only a LEADING slash counts, so a date, a ratio or a file path mid-prompt is left alone." },
      { type: '✨', text: "Roundtable turns are selectable: 1, 2 or 3 per speaker. One keeps a continuation cheap and fast; three lets them actually argue. Roundtables saved before this build are unchanged \u2014 an absent setting means the three turns they were produced under." },
      { type: '✨', text: "Grok 4.6 added \u2014 same price as 4.5, stronger at agents and tool use. Note the model id is grok-4.6 with a DOT; the obvious guess from other providers would have been grok-4-6 and would have failed at runtime. Cached input tokens are now modelled at a quarter of the fresh rate, so long conversations stop reading high." },
      { type: '\u{1F3A8}', text: "Chat and code get the Roundtable transcript treatment \u2014 tinted, rounded message blocks instead of bare text, so who said what is readable without reading a word. Both tabs also gained a tips block describing the new actions, which changes its advice when the selected model cannot use them." },
      { type: '\u{1F41B}', text: "Compare showed 'xAI Studio' in the top bar, which read as the wrong space entirely; it now says Roundtable. The API console rejected a path typed without a leading slash \u2014 it supplies the slash itself now, which is what it should always have done." },
    ],
  },
  {
    version: 'v4.3.1',
    date: 'Aug 12, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE STICKY NOTE WIDGET NEVER EXPANDED, on any tab. Two rules written in the same build collided: putNote deletes a record when its text is empty, and the expand handler wrote a single space as a placeholder \u2014 which trims to empty, so the record was deleted the instant it was created. Presence and content were the same flag; they are now separate, and notes carry an explicit open state. Notes also gained a discard button, distinct from collapse." },
      { type: '\u{1F41B}', text: "Reaching for Generate slid the settings rail out over the button. The trigger strip ran the full height of the window, so it sat directly under the composer's bottom-right corner. It now stops above the composer band, with a 120ms intent delay on the way in and none on the way out \u2014 the slide is the interactive part and stays exactly as it was." },
      { type: '✨', text: "The settings rail carries the last five generations FROM THE TAB YOU ARE ON, below settings and spend, with redo and open-in-gallery. Opening in the gallery deep-links to that entry, paging forward if it sits past the current page rather than landing silently at the top." },
      { type: '\u{1F4A1}', text: "That recap matches on space AND mode, not on the tab key: a history entry records a GenerationMode and a provider, never a tab key, so matching directly would have shown nothing on GPT, Gemini, Forge and unComfy \u2014 most of the app. The panel's lightbox is portalled to the body, because the rail is itself an overlay and a lightbox inside it would open behind its own parent." },
      { type: '✨', text: "CLICK-TO-SIZE on the local image and inpaint panes: a dropped image offers its own dimensions, confirmed by a translucent wash in the page accent \u2014 ember on Forge, royal purple on unComfy. Sizes round down to a multiple of 8, because offering the raw pixel size would hand you a number the sampler then silently changes." },
      { type: '✨', text: "The mask canvas shows a real brush ring that follows the cursor and scales with the image, so the stamp size is visible before the first stroke instead of being a guess. Erasing draws a dashed outline rather than a filled one \u2014 it is a different act and should not look like painting." },
      { type: '\u{1F3A8}', text: "unComfy is spelled with a lowercase u throughout." },
      { type: '\u{1F41B}', text: "AMENDED IN THIS RELEASE: the Gallery's maintenance panel now scrolls independently of the entry wall. Two earlier attempts failed for the same reason \u2014 bounding a child with max-height does nothing while its PARENT still scrolls. The Gallery route no longer scrolls as a page at all; the entry wall and the maintenance panel each own their overflow, and the filter bar stays put instead of sliding away." },
    ],
  },
  {
    version: 'v4.3.0',
    date: 'Aug 12, 2026',
    changes: [
      { type: '✨', text: "NOTES. A sticky note per tab \u2014 draggable, resizable, always editable \u2014 for the things you learn about a page: 'doesn't handle perspective well'. Collapse it into a widget in the settings rail when it is in the way. Position is stored as a percentage of the viewport, not pixels, because a note parked at the right edge of a wide window would otherwise sit off-screen in a narrow one with no way to drag it back." },
      { type: '✨', text: "Open a Gallery entry and there is a note field directly above the send-to row \u2014 the natural place to record 'waste of credits' is next to the thing that cost them. The Gallery's side column summarises every tab note, read-only, and clicking one jumps to that tab to edit it. Tab notes and entry notes are different objects sharing ONE store, separated by scope key, so the summary is a single grouped read rather than a second system to keep in step." },
      { type: '\u{1F41B}', text: "THE WELCOME CARDS WERE ALL BLANK. Media is not stored on a history entry \u2014 the entry holds an id and the pixels live in IndexedDB under prev:/thumb:/out: keys. The strip was rendering entry.thumbnailUrl, which is empty for anything loaded from the archive. The Gallery had walked that tier chain correctly for six versions, fifty lines away; that logic is now extracted to utils/archiveThumb.ts and shared, rather than written a third time." },
      { type: '✨', text: "Archive cards expand into their metadata on hover \u2014 prompt, provider, model, mode and date \u2014 with the reshuffle paused while a card is open so nothing vanishes mid-read. Hover is intent-gated at 140ms, or the whole row flares as the cursor crosses it; focus opens immediately, since arriving by keyboard is already intent." },
      { type: '\u{1F41B}', text: "Descenders were shearing off the hero and page titles. Text painted through background-clip has no overflow room, so a tight line-height cuts the tails from g, y and p." },
    ],
  },
  {
    version: 'v4.2.2',
    date: 'Aug 12, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "THE RAIL NO LONGER DIMS THE WHOLE APP TO OPEN. A full-page scrim was the heaviest possible way to announce a 288px drawer; the rail carries its own edge shadow instead and the page stays readable behind it." },
      { type: '\u{1F3A8}', text: "Rail typography rebuilt. Every label was wide-tracked dimmed mono \u2014 the least readable combination available, applied to the most content. Labels are now small sans at a legible weight with an accent tick, and mono is reserved for numbers, where fixed width actually earns something. Spend chips give the figure the weight and lift on hover." },
      { type: '\u{1F41B}', text: "The welcome bloom was cut off in a hard line: the launcher scrolls, and a scrolling box cannot paint a child reaching past its edge. It is anchored to the viewport now and masked so it fades into the page instead of ending at a border." },
      { type: '✨', text: "Sidebar hover takes the current provider's accent rather than a neutral grey wash, with an accent edge on the active route \u2014 the space you are in is now legible from the nav alone." },
      { type: '\u{1F41B}', text: "Gallery 'Load more' sat OUTSIDE the scrolling region, so it drifted off screen exactly when it was needed. It lives in the scroll pane now and sticks to the bottom of it." },
      { type: '\u{1F41B}', text: "Starting a generation grew the composer by a whole row: the queue badge, cancel and submit were stacked in a column. They share one row now, with only the cost estimate beneath." },
      { type: '\u{1F3A8}', text: "Prompts moves to second position beside Collections in every composer. Welcome shows ten stills in two rows of five, drawn at random from the archive, reshuffling every fifteen seconds \u2014 videos are excluded, since a video card shows a poster frame at best and a blank box while it fetches." },
      { type: '\u{1F4A1}', text: "Interaction pass: cards lift and reveal an 'again' affordance on hover, buttons answer to press, the rail grip reads as a handle. All of it suppressed under prefers-reduced-motion." },
    ],
  },
  {
    version: 'v4.2.1',
    date: 'Aug 12, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE RAIL SHOWED EVERY PROVIDER'S SETTINGS AT ONCE \u2014 seven stacked CONTROLS blocks. Generative pages stay mounted and hide with display:none, so every page's composer was portalling into the same rail simultaneously. Only the page you are actually looking at portals now, tested by offsetParent and re-checked on navigation." },
      { type: '\u{1F41B}', text: "The settings rail, prompt popover, welcome box and thumbnails were built with hardcoded dark values, so in light mode they were near-black panels on a white page. All of them derive from theme tokens now \u2014 both themes correct by construction rather than by a second set of overrides." },
      { type: '\u{1F3A8}', text: "ONE CONTROL ROW in every generative composer: collections sits with the other options instead of on a line of its own, the generate button anchors the opposite end, and the cost estimate is seated directly beneath it. Two rows meant crossing the bar twice to find out what a generation would cost." },
      { type: '\u{1F3A8}', text: "Overlap and overhang pass. The canvas reserves room for the floating composer so results no longer sit under it; rail, composer and popover have an explicit z-order; nothing in a flex row refuses to shrink; and chips sized for a 1200px bar now wrap in a 288px rail instead of running off the edge. Focus rings on every new control." },
      { type: '✨', text: "Welcome draws at RANDOM from the whole archive rather than walking the most recent few \u2014 the last eight things you made are the eight you least need reminding of \u2014 shows eight at a time, and has a button through to the gallery." },
      { type: '\u{1F3A8}', text: "The ambient bloom is back on Welcome, and it takes the accent of whichever provider is selected. Static radial gradients, deliberately not the animated 140px blur that stuttered." },
      { type: '\u{1F41B}', text: "The Gallery's entry grid and maintenance panel scroll independently \u2014 reaching the backup controls used to mean scrolling past the whole archive." },
    ],
  },
  {
    version: 'v4.2.0',
    date: 'Aug 12, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The hero and every page title were invisible in light mode \u2014 they used a hardcoded white-to-transparent gradient with background-clip:text, so on a light page it was white text on white. Both now derive from --text and follow the theme." },
      { type: '\u{1F3A8}', text: "THE TOP BAR IS LEGIBLE AGAIN. 4.1.x shrank every provider to 12.5px dim grey with a 7px dot and faded the locked tab to 30% white, which made its label unreadable \u2014 a regression against v4.0.3, which was better at this. Tabs are pronounced, fully labelled, provider-tinted, with real hover and active states; a locked tab stays readable and carries a padlock instead of dissolving." },
      { type: '✨', text: "GENERATIVE CONTROLS NOW APPEAR IN BOTH the composer and the settings rail, on image and video pages only. They are not two copies kept in sync \u2014 a portal renders the SAME controlled components twice against the same page state, so changing one IS changing the other. Nothing to synchronise means nothing to drift. Chat and code are untouched." },
      { type: '✨', text: "New src/utils/imageCapabilities.ts \u2014 the companion to the video capability registry, describing what each image model is FOR, plus typical wait and price. Every id was read out of this codebase, never from memory. Unpriced models report 'unpriced' rather than a confident $0.00." },
      { type: '\u{1F41B}', text: "Clicking a thumbnail on Welcome dumped you in the Gallery. It now redoes that generation \u2014 the same path the Gallery's redo uses, so the whole recipe comes back, not just the prompt." },
      { type: '\u{1F3A8}', text: "Welcome's recents rotate every five seconds, paused on hover so a card cannot slide out from under the cursor, and disabled under prefers-reduced-motion. The provider header row is roughly half its old height (B1), and the saved-prompt count badges are gone from the sidebar." },
      { type: '\u{1F4A1}', text: "TY MODE RETIRED. The v4.0.3 chrome now ships as a complete, buildable source tree at reference-v4.0.3/ in the package instead of a second live code path. Two chromes in one file made every page-level change cost twice and was quietly discouraging the overhaul this branch exists to do." },
    ],
  },
  {
    version: 'v4.1.5',
    date: 'Aug 11, 2026',
    changes: [
      { type: '\u{1F41B}', text: "EVERY SAVED PROMPT VANISHED in Studio while the sidebar counts still showed them. The shelf is fed `prompts={onWelcome ? [] : ...}`, and `onWelcome` is the legacy xAI welcome flag \u2014 which stayed true on the xAI space because nothing in Studio ever clears the old showWelcome state. Studio now reads its own welcome state." },
      { type: '✨', text: "THE PROMPT DRAWER MOVES ONTO THE COMPOSER, as the mockup has it: a Prompts chip beside the model controls, opening upward into a searchable popover with the three scopes. A saved prompt is something you reach for while writing one, so it belongs where you are typing \u2014 not in a sidebar, and not in the rail where the last build parked it." },
      { type: '\u{1F4A1}', text: "Delivered by context rather than props. FloatingCommandBar is shared by nine pages that each render it themselves; threading a prop through all nine would be nine chances to miss one. App provides, the composer consumes, and no page component changed." },
      { type: '\u{1F3A8}', text: "The popover holds the real prompt shelf \u2014 versions, move-to-tab, delete, export and import all still work. Only the container moved. Escape and outside-click close it." },
    ],
  },
  {
    version: 'v4.1.4',
    date: 'Aug 11, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The sidebar reappeared on Welcome and, because the grid had already collapsed to a single column, stacked ABOVE the launcher and pushed it half a page down behind one unified scroll. Cause: v4.1.2's `display:none` was written earlier in the stylesheet than a `[data-ui=studio] .sidebar { display:flex }` of identical specificity. Same specificity, later wins. The welcome rules are now last in the file and say so." },
      { type: '✨', text: "WELCOME IS A TAKEOVER, NOT A PAGE. No top bar, no sidebar, no rail \u2014 just the launcher, centred in its own scroll container. Asking someone to read a sidebar of routes before they have decided anything is the cognitive load Studio exists to remove. 'Open workspace' skips straight through." },
      { type: '✨', text: "Welcome is no longer a tab. The wordmark is the way home, as it was before Studio, and it carries the active space's accent \u2014 a Welcome tab made the front door look like a peer of the provider spaces." },
      { type: '\u{1F3A8}', text: "The launcher gained a reactive detail panel: pick a provider and it tints to that accent and shows the routes that provider actually offers, with the one you are about to open lit. Model catalogs are fetched per provider at runtime, so this shows real routes rather than a hardcoded model list that would rot." },
    ],
  },
  {
    version: 'v4.1.3',
    date: 'Aug 11, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The page heading floated off-centre. It carried max-width:1180 with margin:auto, so it centred itself inside a full-width column while every page body below it started at the canvas gutter. It now shares that gutter \u2014 same left edge as the content." },
      { type: '✨', text: "SAVED PROMPTS MOVE INTO THE RAIL. The shelf is a per-tab tool, not navigation; parked under the nav it left a column of dead space with the list clipped at the viewport edge. In the rail it gets room, and the rail stops being nearly empty on generate pages. Ty Mode keeps it in the sidebar." },
      { type: '\u{1F3A8}', text: "Compare's chip is a segmented bar rather than a dot \u2014 a 7px square cannot show a four-way split, which is why the roundtable colours never read. Four segments in the chat modes, three where Kimi has no image or video endpoint." },
      { type: '\u{1F3A8}', text: "The Studio sidebar stops at its last nav item instead of stretching a divider and an empty filter box down the page." },
    ],
  },
  {
    version: 'v4.1.2',
    date: 'Aug 11, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The Welcome page painted a raw, unstyled chat config panel across the workspace. The rail wrapper used ONE flag to mean two different things \u2014 'not in Studio' and 'no rail on this page' \u2014 so Welcome fell through to the pass-through branch and rendered the panel chain naked into a zero-width grid column, where it overflowed across everything." },
      { type: '\u{1F41B}', text: "Welcome was rendering into a ~90px gutter with its headline broken across four lines, because the sidebar and rail columns were still reserved. It is a launcher, not a page inside the workspace, and is now full-bleed with both columns collapsed." },
      { type: '\u{1F3A8}', text: "Display type, eyebrows and surfaces brought onto the mockup's scale: clamped display headings, mono eyebrows at .2em with a lit accent dot, canvas panels on layered shadows, and the composer carrying an accent-tinted edge that brightens on focus." },
      { type: '\u{1F4A1}', text: "Eyebrow text uses a brightened accent (#9aa3e8) rather than the accent itself \u2014 #5E6AD2 on #050506 falls under 4.5:1." },
    ],
  },
  {
    version: 'v4.1.1',
    date: 'Aug 11, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The version stamp vanished in Studio. It lives inside the same container as the space tabs, and the Studio branch replaced that whole container \u2014 taking the wordmark and the stamp with it. Both are now rendered by the Studio top bar itself." },
      { type: '\u{1F41B}', text: "There was NO RIGHT RAIL on generation pages. v4.1.0 wrapped the existing panel chain, which on a generate page ended in the history panel \u2014 retiring history from Studio therefore left the chain resolving to nothing, so the rail did not become a settings rail, it stopped existing. Studio now owns its rail and always renders it." },
      { type: '\u{1F41B}', text: "Chat pages would have lost their config panel \u2014 model picker, reasoning effort, temperature \u2014 for the same reason. The panel chain is now written once and shared by both chromes, so a panel cannot exist in one mode and vanish in the other." },
      { type: '✨', text: "SPEND CHIPS have a home: the settings rail, where the space's own context surrounds them. Local backends read 'free' rather than $0.00, because the honest statement is that local generation costs GPU time and electricity, not nothing." },
      { type: '\u{1F3A8}', text: "Every Studio page now opens with a header \u2014 who is answering, what the page does, and any caveat the route carries. Rendered once from the nav registry rather than added to thirty-nine page components, so a page cannot end up without one." },
      { type: '\u{1F3A8}', text: "Result surfaces and composers restyled: rounded to 20px, floating with a soft accent focus ring. Applied to the shared classes every page already uses, so the redesign reaches the pages without rewriting them." },
    ],
  },
  {
    version: 'v4.1.0',
    date: 'Aug 11, 2026',
    changes: [
      { type: '✨', text: "STUDIO. A new chrome, and Welcome is now a destination rather than an xAI-only overlay: say what you want to make, optionally who should make it, and it routes you to that provider's tab with the prompt already carried over. Provider is no longer the first decision a newcomer has to make in order to see anything." },
      { type: '✨', text: "TY MODE. The v4.0.3 chrome, intact, one toggle away in the topbar and remembered across sessions. Nothing was deleted to build Studio \u2014 the old topbar, sidebar and history rail still render, they just render in Ty Mode. If Studio is wrong, the fix is a click, not a rollback." },
      { type: '\u{1F3A8}', text: "The history rail is retired from working pages and the right rail becomes a SETTINGS rail: it stays out of the way until you reach for the right edge, then slides over the page and slides back when you leave. Pin holds it open as a normal column. History lives in the Gallery, which already had all of it." },
      { type: '\u{1F4A1}', text: "The rail reveal is pure CSS hover/focus \u2014 deliberately NOT React state, because re-rendering a panel of live controls on every mouse pass is what made the prototype stutter. The scrim carries no backdrop-filter, and the topbar's blur is dropped in Studio since it sat on an opaque background and blurred nothing while still costing a composited frame." },
      { type: '✨', text: "Saved prompts get three scopes: this page, this tab, everywhere. Storage is unchanged and nothing was migrated \u2014 the same per-tab key you have always saved under is now READ properly, so a prompt written on Gemini Image is finally reachable from Gemini Video. Rows outside the current tab say where they live, and the sidebar shows a per-tab count." },
      { type: '\u{1F41B}', text: "The tab key a prompt saves under was a twelve-branch ternary, duplicated verbatim in two places, every branch cast `as never` to get past the fact that GenerationMode contains none of those strings. The type escape was hiding the reason no wider scope was possible. It is now one function in utils/promptScope.ts." },
      { type: '✨', text: "New src/nav.ts: every route each space offers, in one registry. The sidebar was 270 lines of hand-written JSX with one activeSpace branch per space \u2014 which is exactly the shape that let the v3.8 Kimi bug through. Studio's sidebar and the Welcome launcher both read from it, so the two chromes cannot disagree about which pages exist." },
      { type: '\u{1F3A8}', text: "Compare's topbar chip carries a split of every speaker's tint rather than one colour \u2014 four segments for the chat modes, three where Kimi has no image or video endpoint. Roundtable now leads that space's sidebar; side-by-side is a mode within it." },
      { type: '\u{1F50C}', text: "The one-local-backend-at-a-time rule is unchanged and now visible before you click: the waiting tab wears a padlock and says which backend is holding the GPU. As before, the lock only applies while the holder is actually connected." },
    ],
  },
  {
    version: 'v4.0.3',
    date: 'Aug 10, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Chat/Code composers and independent scroll were still wrong after 4.0.2. Root cause: main-content:has(.chat-main) { overflow:hidden } plus height:0/100% keep-alive wrappers broke the scroll chain, and a nested outer+inner bordered field read as a cheap frame instead of a floating pill." },
      { type: '\u{1F3A8}', text: "Unified floating glass pill across Chat, Code, Gemini Chat, and generate tabs. Same model as FloatingCommandBar: position:fixed inset from --sidebar-w / --rail-w, one translucent surface (color-mix + blur), soft elevation shadow, transparent textarea \u2014 text scrolls behind the glass." },
      { type: '\u{1F41B}', text: "Keep-alive mounts back to display:block/none only. No height traps. main-content scrolls the chat body; sidebars stay put." },
      { type: '✨', text: "Shared classes .chat-composer-shell and .chat-composer-pill; hover/focus lifts border and shadow to the space accent." },
    ],
  },
  {
    version: 'v4.0.2',
    date: 'Aug 10, 2026',
    changes: [
      { type: '\u{1F41B}', text: "Attempted restore of floating glass chat composer and Gemini independent scroll after 4.0.1 regressions." },
      { type: '\u26A0\uFE0F', text: "Incomplete. Absolute positioning inside a broken height parent and :has() overflow rules left scroll broken and the composer still looking framed. Superseded by 4.0.3." },
    ],
  },
  {
    version: 'v4.0.1',
    date: 'Aug 10, 2026',
    changes: [
      { type: '\u{1F50C}', text: "Provider-native tools on Responses for xAI and GPT: web search, code interpreter, image generation; X search on xAI only. Code tabs default code interpreter on." },
      { type: '\u{1F50C}', text: "GPT Tools section no longer hidden behind hideWebSearch \u2014 Web / Code / Imagine are visible and honest." },
      { type: '\u{1F50C}', text: "Gemini Path B: Google Search grounding and Run Python when needed via generateContent tools, with source list and code-execution blocks under replies. Not Responses-shaped." },
      { type: '✨', text: "Kimi stays on Chat Completions + reasoning_effort \u2014 no fake hosted tools." },
      { type: '\u26A0\uFE0F', text: "Composer/scroll layout regressions introduced here; fixed in 4.0.3." },
    ],
  },
  {
    version: 'v4.0.0',
    date: 'Aug 10, 2026',
    changes: [
      { type: '✨', text: "Phase 0 blast-radius foundation for 4.x. useChatSession isolates messages/input/config per chat surface so future UI work does not edit a god-object App state block." },
      { type: '✨', text: "Keep-alive mounts for xAI/GPT/Kimi chat+code and Gemini chat \u2014 drafts and in-flight work survive tab switches." },
      { type: '\u{1F4A1}', text: "No Responses tools or visual redesign in this build. Deliberately small so the next pass could land tools without re-breaking mounts." },
    ],
  },
{
    version: 'v3.11.1',
    date: 'Aug 9, 2026',
    changes: [
      { type: '\u{1F41B}', text: "GPT CODEX COULD NOT ANSWER AT ALL: \"This model is not supported in the v1/chat/completions endpoint.\" The Codex line is served only by /v1/responses. That path already existed here \u2014 written for xAI's hosted tools \u2014 but was gated on having no apiBase, and it hardcoded xAI's URL. Both fixed, and hosted tools are guarded so a Codex request routed there cannot accidentally acquire web search." },
      { type: '\u{1F41B}', text: "Sending a project .zip timed GPT out. The 20k-character cap was PER FILE with no total, and a project zip expands to dozens of files. The whole attachment is now budgeted to 120k characters, and anything that does not fit is NAMED in the message rather than dropped silently." },
      { type: '\u{1F3A8}', text: "Gemini Chat and Code get the app's standard shell \u2014 independently scrolling transcript with a floating glass composer over it. They were the last surfaces still on the legacy layout." },
      { type: '✨', text: "Gemini Chat accepts attachments for the first time: text files, images and .zip archives expanded in the browser, by drop, picker or \u2318V. Attachments ride with one message and are never stored on it, so they are not replayed on every later turn." },
      { type: '\u{1F3A8}', text: "Compare video composer tidied: clip length moved to its own labelled row with readable controls instead of near-invisible pills fighting the price text, the first-frame block given room to breathe with its collection picker beside it rather than crushed above it, and the Sora sunset notice centred under its pane." },
      { type: '\u{1F3A8}', text: "Compare's Generate sidebar reads Text \u2192 Image, Image \u2192 Image, Text \u2192 Video, Image \u2192 Video." },
    ],
  },
  {
    version: 'v3.11.0',
    date: 'Aug 9, 2026',
        changes: [
      { type: '\u{1F3A8}', text: "COMPARE VIDEO \u2014 Text \u2192 Video and Image \u2192 Video across xAI, Sora and Veo. One prompt, three engines, three independent renders that finish minutes apart: each pane owns its progress, elapsed timer, error and cancel, so a finished clip is playable while the others are still working." },
      { type: '✨', text: "The engines DO NOT AGREE ON PARAMETERS and the UI says so rather than pretending. Sora takes 4/8/12s, Veo renders a fixed 8s with native audio, xAI has its own. Prompt, source frame and aspect are shared; duration is per-provider, and controls that do not apply are GREYED rather than hidden. This compares interpretation of a prompt, not a like-for-like race." },
      { type: '✨', text: "Provider list comes from a CAPABILITY REGISTRY, not hardcoded \u2014 scoped to this tab as a trial. Sora shuts down on 24 September; removing it should be deleting one entry rather than hunting hardcoded threes through tiles, gradients, panes, dispatch and copy, which is the sweep that went wrong twice in the 3.10 line. The Sora pane already carries its own sunset notice." },
      { type: '✨', text: "Cost is projected BEFORE you press the button, because a run spends real money three times over with no free local escape. Unpriced engines are counted separately and recorded as $0 rather than inflating the estimate with a guess." },
      { type: '✨', text: "Compare runs now file themselves into Compare Image and Compare Video collections, and share a compareId so a run can be reassembled from the archive later \u2014 the same idea as a seed lab grid. The Gallery gained a Sort Compare runs button that reads older entries' OWN stored settings and files them retroactively, skipping anything already tagged." },
      { type: '\u{1F41B}', text: "The roundtable's floor banner is fixed properly this time. Two attempts positioned it at a measured offset above the composer and it got buried twice; it now lives INSIDE the transcript as its last child, below the final response, where no composer height can cover it." },
      { type: '\u{1F4A1}', text: "Verified: file and .zip attachment works on every provider's Chat and Code tab \u2014 they share one component. Kimi is right that it cannot CREATE or send files; no chat model can. Receiving is different: this app extracts text client-side, so Kimi reads what you attach. Projects work with it." },
    ],
  },
  {
    version: 'v3.10.3',
    date: 'Aug 8, 2026',
        changes: [
      { type: '\u{1F41B}', text: "The \"everyone has used their turns\" prompt was buried behind the composer. It sat at a hardcoded offset that assumed a two-row prompt box, and the box grows as you type. Both the banner offset and the transcript's bottom padding are now measured from the composer's real height, so the arithmetic cannot drift again." },
      { type: '\u{1F41B}', text: "Compare's hero tiles and the Generate button's gradient now come from ONE participant list, along with the wording. A button reading \"Ask all four\" could previously show three colours and three tiles, because each was hardcoded separately \u2014 which is how \"swept it everywhere\" kept meaning \"swept the strings I grepped for\"." },
      { type: '\u{1F41B}', text: "PROJECT CHATS NOW KNOW WHICH MODEL THEY ARE. A project named after this app, holding this app's own documentation \u2014 which is full of an assistant called Claude building it \u2014 talked Kimi into claiming it was Claude. There was nothing anchoring it: the roundtable tells each model who it is, but the single-provider projects never did. An identity line is now sent first and shown GREYED above the instruction box, so nothing reaches the model unseen." },
      { type: '\u{1F41B}', text: "The instruction pane read \"Applies to every chat in <project name>\", which for a project called LocAI UI looked exactly like a global override. It now says \"Sent with every message in this project only\", with the name as secondary text \u2014 a UI string should not change meaning based on what the user typed." },
      { type: '✨', text: "Roundtables can be renamed, not just their sessions. Double-click, as with sessions." },
      { type: '✨', text: "A line from a Bad Friends roundtable joins the rotating quips on the xAI, GPT and Gemini welcome screens \u2014 each keeps its own list, since a Gemini fact makes no sense on the GPT screen." },
      { type: '\u26A0\uFE0F', text: "Gemini's roundtable history is capped: the opening question, a visible trim marker, and the most recent turns. This is a HYPOTHESIS about the intermittent 500s, not a confirmed diagnosis \u2014 Gemini is the only participant receiving one enormous merged block, and the failures track size rather than shape. If it still fails, log the request size next." },
    ],
  },
  {
    version: 'v3.10.2',
    date: 'Aug 8, 2026',
        changes: [
      { type: '\u{1F3A8}', text: "The Roundtable is laid out like the xAI chat tab now: three independent columns, and only the transcript scrolls. The rails, the spend chips and the project total stay put, and the composer floats over the conversation on glass instead of sitting below it in flow." },
      { type: '✨', text: "You can see who is thinking. The speaker's badge appears the moment they are called on \u2014 pulsing, in their colour, before a single token arrives \u2014 rather than leaving you watching an empty pane during a slow model's turn." },
      { type: '\u{1F41B}', text: "GEMINI'S 500s IN THE ROUNDTABLE WERE OURS, not the server's. Every other model's turn is mapped to role 'user' so the speaker can tell who said what \u2014 which makes a Gemini request a run of consecutive same-role turns, and Gemini rejects that. Adjacent same-role turns are now merged before sending." },
      { type: '\u{1F41B}', text: "xAI showed $0.000 in the roundtable because no price table was handed to it. Fixed from the shared model catalog. Gemini still reads $0 and that is honest \u2014 it reports no usage at all, and an invented figure would be worse than a zero." },
      { type: '✨', text: "Bad friends joins the stances: warm, funny, and constitutionally unable to let a detail slide. It is the only preset where being funny is the instruction \u2014 the pedantry still has to surface real problems." },
      { type: '✨', text: "Sessions can be renamed (double-click) and deleted, with a confirm, and the rail never ends up empty. Project attachments gained a Remove all, also confirmed \u2014 a dropped zip can expand to dozens of files." },
      { type: '✨', text: "Kimi has a spend chip on the Compare topbar, the reset clears it with the others, and the Compare wordmark reads xAI · GPT · Gemini · Kimi." },
      { type: '\u{1F4A1}', text: "Stop buttons were already on every chat, code, project and roundtable composer \u2014 they replace Send while a reply is streaming, which is why they are not visible before you start. Verified rather than changed." },
    ],
  },
  {
    version: 'v3.10.1',
    date: 'Aug 8, 2026',
        changes: [
      { type: '\u{1F41B}', text: "THE v3.10 SIDEBAR FIXES NEVER REACHED DISK. The edit script wrote the file only after all four replacements, so one failed assertion discarded every good edit with it — the duplicate Compare sidebar, the suppressed rail and the Roundtable grouping were all reported as fixed and none of them shipped. Every edit now writes immediately." },
      { type: '\u{1F41B}', text: "Compare's sidebar is one block again, not two. Chat has left the Generate section \u2014 it was the same surface as Side by side listed twice \u2014 so Generate holds the image comparisons and Interact holds Side by side and Roundtable. One Gallery, in Account, where it always was." },
      { type: '\u{1F41B}', text: "No generations rail on either Compare conversation surface. Both make conversation, not images, so 272px of empty rail was wrong on each." },
      { type: '\u{1F41B}', text: "\"Three engines\" is now derived from the mode rather than swept a third time. Chat runs four with Kimi; the image modes run three, because Moonshot has no image endpoint. The hero, the placeholders and the button label all follow the count." },
      { type: '\u{1F3A8}', text: "The provider settings under the prompt share equal width instead of clustering left, centre and right." },
      { type: '\u{1F41B}', text: "KIMI PROJECTS \u2014 REAL ROOT CAUSE. api.ts already omits temperature when reasoning is active, and it has had a Kimi branch since v3.8. But that gate opens with `!!opts.reasoningEffort`, and the projects sender never passed one \u2014 so the Kimi branch never fired, a temperature went out, and Kimi rejected it with an error no UI control could clear. Both the projects and roundtable senders now pass an effort, which makes the omission happen. The v3.10 temperature value stays as a second line of defence." },
    ],
  },
  {
    version: 'v3.10.0',
    date: 'Aug 7, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "ROUNDTABLE \u2014 Compare's Projects tab. Four models in ONE conversation instead of four parallel panes: they hear each other and answer in turn, each speaking as itself and addressing the others by name. Laid out like a normal chat tab rather than Compare's columns, because side-by-side answers 'who says it better' and this answers 'what do they work out together'." },
      { type: '✨', text: "There was no memory problem to solve. All four APIs are stateless and already replay the full transcript each turn, so there is no cross-provider session id to synchronise \u2014 the transcript IS the memory and it lives with the project. Each speaker gets its own VIEW: its own turns as assistant, everyone else's as user prefixed with the speaker's name." },
      { type: '\u26A0\uFE0F', text: "THIS IS AN AGENT LOOP and the limits are the safety mechanism, not politeness. Three turns each before the floor returns to you, and a per-continuation spend ceiling checked BEFORE EVERY CALL \u2014 because each turn replays a transcript that grew on the last, so cost climbs faster than turn count. That is the same shape that burned credits in v3.9.6.4, by design this time rather than by accident." },
      { type: '✨', text: "Three stances: panel of experts, devil's advocate, jury of peers. They exist because models are agreeable \u2014 left alone, four of them converge on bland agreement in about two rounds. Each preset assigns friction as an instruction. The jury asks for an explicit VERDICT line, which is reported as stated rather than inferred: guessing at consensus from tone would be a confident, false claim." },
      { type: '✨', text: "Spend is tracked across the PROJECT'S WHOLE LIFE, per provider, not per session \u2014 chips beside each speaker plus a project total. Files, notes, instructions and multiple sessions all work as they do in the other Projects tabs, and files are given to every model so they argue from the same material." },
      { type: '✨', text: "The tab is a persistent mount: a roundtable runs for minutes and survives you navigating away. One provider failing does not end it \u2014 the others still have something to say, and a partial debate beats none." },
      { type: '✨', text: "Kimi joins the regular Compare chat tab as a fourth pane, chat only. The image modes stay three-wide: Moonshot has no image endpoint, and a pane that exists to explain an absence is worse than no pane." },
      { type: '\u{1F41B}', text: "The Compare sidebar was DUPLICATED \u2014 I added a second Interact group instead of extending the one already there, so Gallery appeared twice and the nav read as two half-menus. The Roundtable now sits in its own Together group inside the existing sidebar, because it is a different kind of surface from the side-by-side modes rather than a fourth mode." },
      { type: '\u{1F41B}', text: "Kimi project chats failed with \"invalid temperature: only 1 is allowed for this model\" and there was no way to resolve it from the UI. Kimi rejects any temperature but 1, exactly as the GPT-5 and o-series do. Both the projects sender and the roundtable sender now send the value those models accept." },
      { type: '\u{1F41B}', text: "Dropping a .zip into a plain chat did nothing \u2014 Projects has expanded archives since v3.7 but the Chat and Code tabs had no file handling at all. They now take dropped or picked files through the same extractor, so DEFLATE zips expand there too. Attached text rides with that one message and is NOT stored on it, so it is never replayed on later turns." },
      { type: '\u{1F3A8}', text: "The generations rail is gone on the Roundtable \u2014 it produces conversation, not images, so 272px of empty rail was wrong. The panel beside the transcript carries the options instead." },
    ],
  },
  {
    version: 'v3.9.6.4',
    date: 'Aug 7, 2026',
    changes: [
      { type: '\u{1F41B}', text: "A GENERATED IMAGE POISONED THE CONVERSATION IT APPEARED IN, and it cost real money. The image was delivered through onChunk, which appends to the assistant message's TEXT — so a multi-megabyte data URI became part of the history. Every later turn replayed it as tokens, and every render re-ran a regex over it. That is why the chat hung, why there were no console logs, and why toggling the tool off did not help: the poison was in the history, not the request." },
      { type: '✨', text: "Images now live on the message as their own field and are never written into its text. History stays small, rendering stays cheap." },
      { type: '✨', text: "Defensive stripper on the way OUT of every chat request, for both transports and all providers: any base64 payload that has leaked into prose is replaced with a short marker before sending. Conversations already poisoned in a live session repair themselves on the next turn rather than needing a reload. Attached images you upload are untouched — only base64 in prose is removed." },
      { type: '\u{1F3A8}', text: "Chat images now file themselves into the Gallery automatically, tagged into a Chat collection so they are filterable and bulk-deletable in one gesture. Nothing is downloaded and no CORS is involved — the image is already a complete data URI in memory, so filing is the same call every generate tab makes." },
      { type: '\u26A0\uFE0F', text: "PROMPT PROVENANCE IS LABELLED, NOT GUESSED. The archived record says whether the prompt came from the tool or is the triggering user turn stored verbatim. \"Make that one at night\" describes a delta, not an image, and presenting it as the generation prompt would be inventing provenance." },
    ],
  },
  {
    version: 'v3.9.6.3',
    date: 'Aug 7, 2026',
    changes: [
      { type: '✨', text: "THE TOOL CALL WAS ALWAYS CORRECT. The base64 payload in the last screenshot is a real generated image coming back from xAI — tools: [{ type: 'image_generation' }] works. It just never rendered." },
      { type: '\u{1F41B}', text: "splitMedia only lifted out URLs ENDING in a media extension, and a data: URI has no extension. So the one URL shape our own emitter produces was the exact shape the renderer skipped, and a real image printed as a wall of base64. Data URIs are now recognised by their type header, both inside markdown and bare." },
      { type: '\u{1F41B}', text: "\"Enabling image generation turns on web search\" was the BUSY INDICATOR, not the toggles \u2014 those are independent and were verified. Image-tool progress sets the same flag web search uses, and the bubble hardcoded \"Searching the web...\" for it. It now names the tool that is actually running." },
    ],
  },
  {
    version: 'v3.9.6.2',
    date: 'Aug 7, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE IMAGE GENERATION TOGGLE FLIPPED WEB SEARCH. I built it by string-replacing a copy of the web-search toggle and got the replacement ORDER wrong, so its onClick became onChange({ webSearch: !!!config.imageGeneration }) — it wrote to the wrong field and never set imageGeneration at all. That is exactly the reported symptom: web search turning itself on while the image toggle sat frozen. Fixed." },
      { type: '\u{1F4A1}', text: "On the naming question: both strings are correct and they are different things. The REQUEST sends tools: [{ type: 'image_generation' }] — which is what the code has always sent. The RESPONSE comes back with an output item of type 'image_generation_call'. Request tool name, response item name." },
      { type: '✨', text: "Response parsing hardened. xAI's documented example is NON-streaming and reads response.output[] for image items; we stream and relied only on response.output_item.done. Now three paths feed one de-duplicating emitter — output_item.done, image_generation_call.completed, and the output array on response.completed — so whichever way the stream reports it, the image arrives once." },
      { type: '\u{1F41B}', text: "A media link that fails to load showed a bare broken-image glyph. A model with no image tool will happily answer with a plausible URL it invented, so that state is reachable — it now says the link did not load and points at the toggle that would have made a real one." },
    ],
  },
  {
    version: 'v3.9.6.1',
    date: 'Aug 7, 2026',
    changes: [
      { type: '✨', text: "IMAGE GENERATION IN xAI CHAT AND CODE. Hosted tools only exist on the Responses API \u2014 plain chat/completions hands the model no tools at all, which is why asking Grok for an image there produced prose about not being able to. This app already had a Responses path (web search moved there when Live Search was retired), so the fix was to generalise that one function to carry a tool SET rather than a hardcoded web_search, and add an Image generation toggle beside Web search in the sidebar." },
      { type: '✨', text: "The hosted tool returns BARE base64 in an image_generation_call output item \u2014 no data-URL prefix. We add one and emit it as a markdown image, so the media renderer from v3.9.6 displays it with no further wiring. Two features that were built a day apart met in the middle." },
      { type: '\u{1F4A1}', text: "One correction to the advice this was based on: chat/completions DOES support tools in general (function calling). What it cannot do is HOSTED tools, where xAI runs the tool server-side \u2014 those are Responses-only, exactly as web search already was here. The recommendation was right; the reason given for it was not." },
      { type: '\u26A0\uFE0F', text: "Only the tools you switch on are sent. Enabling image generation does not quietly enable web search, and the toggle appears only in the xAI space \u2014 GPT and Kimi ride a different transport and would reject the parameter." },
    ],
  },
  {
    version: 'v3.9.6',
    date: 'Aug 7, 2026',
    changes: [
      { type: '✨', text: "IMAGES AND VIDEO RENDER IN CHAT. With Imagine in chat enabled on the xAI console, Grok 4.5 answers with an ordinary markdown image link in the text stream \u2014 not a tool call, not an image part. So nothing needed wiring on the request side at all; what was missing was rendering. Chat, Code and Project conversations now show images and clips inline, with Open and Download beside them, for any model that answers with a media URL." },
      { type: '\u{1F41B}', text: "Pasting an image (\u2318V) did nothing anywhere. The attachment plumbing already existed in Chat \u2014 there was simply no paste handler. Now works in Chat, Code and Project composers across every provider, with a preview strip and a Remove button. A clipboard holding text still pastes as text." },
      { type: '\u{1F41B}', text: "ZIP DROP WAS BROKEN FOR REAL-WORLD ZIPS. The reader was written for archive restore, where our own exports are STORE-only, and it skipped every compressed entry with a console warning. Anything made by Finder, Windows or the zip command is DEFLATE, so a dropped code archive reported no text files inside. Now inflates via the browser's own DecompressionStream \u2014 no dependency, and Safari has had it since 16.4." },
      { type: '✨', text: "Project chats accept image attachments too, translated per provider: OpenAI-style parts for xAI, GPT and Kimi; inlineData for Gemini, whose content shape is different. The translation happens in the adapter so no caller has to know both." },
      { type: '\u{1F41B}', text: "Grok 4.5 added to the xAI Chat tab. It was on Code and Compare but not Chat \u2014 an omission rather than a curation choice, and it is also the model that answers with images." },
    ],
  },
  {
    version: 'v3.9.5',
    date: 'Aug 7, 2026',
    changes: [
      { type: '✨', text: "SEMANTIC SEARCH CAN NOW RUN ON YOUR OWN MACHINE. all-MiniLM-L6-v2 via transformers.js \u2014 no key, no per-search cost, and no prompt text leaves the computer. Choose the backend per-machine in any Account tab. The OpenAI backend stays available for anyone who prefers it." },
      { type: '\u26A0\uFE0F', text: "Honest about what local means: first use downloads the model (~23 MB) from the Hugging Face CDN and caches it in the browser. Every embedding after that is computed here. The library is loaded by DYNAMIC IMPORT, so anyone who never opens semantic search downloads none of it \u2014 it lands in its own 558 KB chunk rather than the main bundle." },
      { type: '\u{1F41B}', text: "VECTORS FROM DIFFERENT MODELS ARE NOT COMPARABLE. MiniLM is 384 dimensions, OpenAI's is 512, and the coordinate spaces are unrelated even before the length differs. Cached vectors now record which backend made them, ranking SKIPS vectors from the other one rather than scoring them as zero, and switching backends re-indexes instead of silently returning nonsense. Legacy bare-array vectors are treated as OpenAI, which is what they are." },
      { type: '\u{1F3A8}', text: "DIAGNOSTICS, in every Account tab. Nine checks aimed squarely at the failures that look fine: an archive round-trip that writes every field and reads it back one by one, space-registry completeness, thumbnail sanity, grid integrity, orphaned media, storage headroom and persistence, backup freshness, semantic-index consistency, and whether settings can be saved at all." },
      { type: '✨', text: "The round-trip check is the important one. offloadEntry's meta record is a WHITELIST, so a field not named there is dropped silently \u2014 which has happened twice (negativePrompt and settings in v3.2.4, gridId and gridCoordinate in v3.9.1). The third time gets caught by a button rather than by noticing months later." },
      { type: '✨', text: "Export findings hands over a JSON report of the problems only \u2014 ids, counts, sizes and error text, with enough context to debug from. No prompts, images or keys, so it is safe to paste anywhere. Copy findings does the same to the clipboard." },
      { type: '\u{1F4A1}', text: "This is not a unit test suite and does not pretend to be. It answers one question \u2014 is the archive still holding together \u2014 for the parts of the app where silence is expensive. Every significant bug in recent memory was found by a person looking at a screenshot; these checks aim at that class." },
    ],
  },
  {
    version: 'v3.9.4',
    date: 'Aug 6, 2026',
    changes: [
      { type: '\u{1F41B}', text: "B3 ROOT CAUSE: Veo entries were archiving the ENTIRE MP4 as their thumbnail. GeminiVideo set thumbnailUrl to the video's own data URI, so every Veo card on the Gallery wall held several megabytes of base64 video in an <img> that can never display it. TextToVideo.tsx has captured a real frame since v2.x, fifty lines away in another file \u2014 read the working implementation first. Fixed at the source, and the Gallery now treats a video-typed thumbnail as ABSENT so records written before this build self-heal into a real still on first scroll." },
      { type: '\u{1F3A8}', text: "B2: the detail panel's action buttons are grouped by destination \u2014 xAI, GPT, Gemini and Local \u2014 each bordered and tinted with the space it sends to, so you look for the colour first and the verb second. A group renders only if it can actually do something with that record; an empty tinted box would be worse than no box." },
      { type: '✨', text: "New doors from the Gallery: GPT Edit, Gemini Edit, Forge i2i and Forge inpaint. Veo gets all four of its slots \u2014 first frame, last frame, subject reference, style reference \u2014 wired individually, since which slot you meant is not inferable from the destination page." },
      { type: '✨', text: "For a video entry, Continue in Veo grabs the clip's LAST FRAME and makes it the next shot's first. Veo cannot take a clip back by reference yet, so the button says what it actually does rather than promising extension." },
      { type: '\u{1F41B}', text: "B1: Veo clips stamp V instead of G. A generated video is a different thing from a still and should read as one at a glance." },
      { type: '\u{1F3A8}', text: "The Veo image slots are grouped into three bordered sections \u2014 Frames, Subject references, Style \u2014 so the border carries the meaning the tips panel had to explain in prose. Uniform width, aspect-reactive height: a portrait reference no longer sits letterboxed in a square box, and a mixed-aspect row reads as intentional." },
      { type: '\u{1F41B}', text: "The Slot component in GeminiVideo was defined INSIDE the page component, so React saw a new component type every render and remounted all six panes on each keystroke. Hoisted." },
      { type: '✨', text: "Gemini Image Edit gained a tips panel, and its source panes now auto-extend: filling the last one reveals the next up to the cap, clearing one collapses the gap, and the redundant + Add source button is gone." },
      { type: '✨', text: "Collection pickers now sit ABOVE their drop zones everywhere \u2014 pulling from the archive is the faster path and should come first \u2014 and every remaining image-input tab got one: xAI Image \u2192 Video, Forge img2img and inpaint. Audited rather than fixed one screenshot at a time." },
    ],
  },
  {
    version: 'v3.9.3',
    date: 'Aug 5, 2026',
    changes: [
      { type: '\u{1F41B}', text: "The v3.9.2 chassis migration covered the cloud IMAGE tabs and missed the VIDEO ones \u2014 Sora Video and Veo Video were still stacked with their own prompt cards. Both now use the shared shell, so every cloud generation tab in the app has the same glass command bar, the same loading behaviour and the same keyboard contract. The component is renamed CloudStudio, since it is no longer image-only." },
      { type: '✨', text: "VEO, PROPERLY. The Gemini video tab was text-to-video and nothing else. It now exposes every image input Google documents: a FIRST FRAME (image \u2192 video), a LAST FRAME (first + last is an interpolation \u2014 Veo works out the motion between two images you chose), up to THREE SUBJECT references that hold a character or product's appearance steady, and a single STYLE reference that applies a look instead. Plus resolution, negative prompt, and portrait/landscape." },
      { type: '✨', text: "Every one of those five image slots can pull straight from a Gallery collection, so your own archive is the input rather than your Downloads folder. The archived record now says which inputs were used, and the mode is image-to-video when a first frame was sent \u2014 so the Gallery filter and the request agree." },
      { type: '✨', text: "SORA REMIX. Rework a finished generation instead of starting over: paste a video id (or reuse your last render, captured automatically) and the prompt describes only what should change. Size, duration and model are inherited from the parent." },
      { type: '✨', text: "Sora's reference image gained a collection picker too, as did GPT Image Edit's source." },
      { type: '✨', text: "CloudStudio gained a notice slot for warnings that are true before you press anything \u2014 the Sora deprecation heads-up now renders there, still red, rather than being buried in the cost line. It also carries real progress percentages again, which Sora's polling reports and the migration would otherwise have flattened to a spinner." },
      { type: '\u26A0\uFE0F', text: "UNVERIFIED: the Veo request field names for lastFrame and referenceImages were not tested against a live call. Every one is optional and omitted when unused, so a wrong name can only break the feature that uses it \u2014 never plain text-to-video or image-to-video \u2014 and the API error is surfaced verbatim. If a reference request 400s, the field name is the first thing to check." },
      { type: '\u{1F4A1}', text: "Deferred with reasons: Veo video EXTENSION (needs a prior clip passed back by reference, and our clips are local Blobs), and Sora's /videos/edits endpoint. Both are real capabilities, neither is a small addition." },
    ],
  },
  {
    version: 'v3.9.2',
    date: 'Aug 5, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "ONE SHELL FOR EVERY IMAGE GENERATION TAB. CloudImageStudio was implementing its own layout \u2014 static prompt card on top, wrapping control row, loading block above everything \u2014 while the eight xAI tabs used GenerationShell + FloatingCommandBar. Two implementations of the same idea, and the better one was not the shared one. GPT Image, GPT Edit, Gemini Image and Gemini Edit now use the xAI shell: glass command bar pinned to the viewport, canvas-first, chips in the bar's own row." },
      { type: '✨', text: "The loading veil now sits ON the result pane rather than in a block above it \u2014 the single change that most separated the xAI pages from the cloud ones. Enter submits, Shift+Enter is a newline, and the prompt field auto-grows to a 160px cap instead of being a fixed three-row box." },
      { type: '\u{1F41B}', text: "GenerationShell hardcoded the floating bar's position as left: 224+20 and right: 272+20 \u2014 literal sidebar and rail widths. Since v3.8.1 the rail collapses via [data-rail=off], so those offsets were ALREADY WRONG in any space without a rail, invisible only because Kimi has no generate tab. Both are now CSS variables on .app-shell, read by the grid and the bar from one source." },
      { type: '✨', text: "FloatingCommandBar gained a Cancel slot. Cloud tabs had one before the migration and losing it would have been a silent regression; it shows only while a request is in flight." },
      { type: '\u{1F41B}', text: "GPT's size validation message was a red caption under the controls. It is a rejection, not a hint, so it now renders in the bar's error banner where an API 4xx would." },
      { type: '\u{1F4A1}', text: "Design principle, now settled: what you build muscle memory around stays constant; what you notice varies. The prompt box is the one control touched on every generation in every space, so it does not move. Accent, wordmark, sidebar contents, copy and capability carry the difference \u2014 and the real structural differences (Kimi's absent Generate section, unComfy's graph rail, Compare's three panes) are honest ones." },
      { type: '\u26A0\uFE0F', text: "Forge and unComfy image pages are NOT converted in this build. They carry bespoke progress reporting and settings state, and folding them in alongside a cloud refactor would have put the whole app's generate surface in one blast radius. They remain stacked; converting them is a scoped follow-up." },
    ],
  },
  {
    version: 'v3.9.1',
    date: 'Aug 5, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE ARCHIVE ATE THE GRID IDS. v3.9's seed lab set gridId and gridCoordinate on each entry through an `as unknown as HistoryEntry` cast, but offloadEntry's meta object is an explicit WHITELIST — a field not named there never reaches IndexedDB. So grids held together in memory and dissolved on reload. This is the v3.2.4 failure (negativePrompt and settings dropped for four versions), in the same function, one version later. Both fields are now DECLARED on HistoryEntry so the compiler can see the whole record, and the whitelist carries them with a comment saying what that object is." },
      { type: '✨', text: "Gallery integration (build plan phase 5). A Seed lab grids strip lists every grid in the archive; picking one shows just that grid, in the order the cells were run \u2014 oldest-first, because newest-first would mirror the layout and a mirrored comparison is worse than useless." },
      { type: '✨', text: "The detail panel shows a cell's grid position and offers View the whole grid, so any single result leads back to the comparison that produced it." },
      { type: '✨', text: "Reopen these settings loads an archived local generation's parameters back into the tab that made it. It reuses forgeStateFromInfotext and comfyStateFromInfotext \u2014 the parsers written for drag-and-drop PNG import \u2014 rather than adding a third way to read a settings string. Offered only on Forge and unComfy entries: a cloud entry's settings string is prose, not parameters." },
      { type: '\u26A0\uFE0F', text: "Grids run on v3.9 keep their human-readable coordinate (it rode inside the settings string, which was whitelisted) but have no gridId and cannot be regrouped. Re-run anything you want assembled." },
    ],
  },
  {
    version: 'v3.9.0',
    date: 'Aug 5, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "SEED LAB \u2014 Forge and unComfy. Lock the seed, sweep one or two parameters, read the result as a grid. This is the one feature no cloud provider can offer: none of them gives you a stable seed across runs, so 'change one thing and hold everything else still' is only possible on your own machine." },
      { type: '✨', text: "The seed primitive already existed \u2014 both backends have resolved, applied, reported and archived seeds since v3.2. The seed lab is an ORCHESTRATION layer over working plumbing, which is why it arrived as one build rather than three." },
      { type: '✨', text: "Forge's axes are declared; unComfy's are DERIVED. A1111's parameter surface is a published contract so it can be written down, but ComfyUI's depends on the resolved graph \u2014 Flux exposes Guidance and has no CFG worth sweeping, a workflow without a LoRA loader has no weight axis. Hardcoding 'CFG' there would render a control that silently does nothing, the same failure the graph pruning in v3.2.3 exists to prevent." },
      { type: '✨', text: "Each page has its own instructions, presets and tooltips. Forge offers Find the sampler, Sampler \u00D7 CFG, Where steps stop paying, Dial the LoRA and Compare checkpoints; unComfy offers Find the guidance, Steps \u00D7 guidance and the distilled-model step test. Every axis carries a plain-language explanation of what that parameter actually does." },
      { type: '✨', text: "If no seed is locked when you press Run, one is chosen AND LOCKED before the first cell \u2014 letting each cell randomise would quietly make the whole comparison meaningless." },
      { type: '✨', text: "Strictly sequential, because that is how a GPU works. A failed cell does not end the run, Stop interrupts the backend mid-image, and both tabs stay mounted so a ten-minute grid survives you glancing at the Gallery." },
      { type: '✨', text: "Every cell is a real archive entry carrying its grid id and coordinate in its settings, so a result you like months from now still explains how it was made. Cells cap at 36 and the estimated wall-clock time shows before you commit." },
      { type: '\u{1F41B}', text: "Kimi's chat avatar showed 'G'. It was hardcoded, which was fine while every space was Grok or GPT; Kimi made it wrong. Now derived from the API base, so no call site changed." },
      { type: '\u{1F41B}', text: "Compare said 'both' in seven places \u2014 copy left over from when it was a two-way comparison. It has been three-way since v3.5." },
      { type: '\u26A0\uFE0F', text: "Grids fill the archive faster than anything else in the app. The storage bar and the 5-day backup nag added in v3.6 start earning their keep immediately." },
    ],
  },
  {
    version: 'v3.8.1',
    date: 'Aug 5, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE KIMI TAB WAS RENDERING THE GPT WELCOME. Not four bugs \u2014 one. runSpaceTransition was an if/else chain over the space id whose FINAL ELSE WAS GPT, not an error. Kimi was added to nine of ten touchpoints and missed that branch, so switchSpace('kimi') set the sidebar to Kimi and the page to 'gpt-home'. GPT branding, GPT tiles, GPT thumbnails and 'GPT generations' all followed from that one omission \u2014 and because the sidebar was right, it looked plausible enough that a screenshot caught it rather than the code." },
      { type: '\u{1F3A8}', text: "Space registry (src/spaces.ts). A top-level tab's identity \u2014 label, tooltip, landing page, home route, logo, whether it has a history rail \u2014 is now data in one file instead of ten scattered conditionals. The topbar tab row, the wordmark, goHome and the transition all read from it. THERE IS NO DEFAULT SPACE: a lookup that misses throws rather than silently falling back to whichever provider was last in a chain." },
      { type: '✨', text: "Kimi's welcome is rebuilt around conversations. The v3.8 version read 'no media' as 'nothing to show' \u2014 but Kimi does accumulate artifacts, they are chats. The thumbnail marquee becomes a Pick up where you left off strip of recent project chats; the Generate/Ask split becomes one Ask action; tiles reduce to the three surfaces that exist; the platform balance sits on the card because no other space can show one. Archive import/export is gone from this space \u2014 Kimi writes nothing to the spine and backup lives in the Gallery." },
      { type: '✨', text: "The history rail is collapsed entirely on Kimi's Welcome, Projects and Account \u2014 the grid drops from three columns to two rather than reserving 272px for an empty panel. Chat keeps its config rail, which is a different component in the same slot." },
      { type: '\u{1F41B}', text: "B1/B2 \u2014 xAI sidebar: Interact now sits ABOVE Generate, matching GPT, Gemini and Kimi, and it gained a Welcome item. Projects moved out of Generate into Interact, where it belongs: it is a conversation surface, not a generation mode." },
      { type: '\u{1F41B}', text: "The xAI welcome overlay condition was duplicated in three places and the new Welcome nav item would have made a fourth. It is now one constant, xaiWelcomeVisible. 'projects' renders THROUGH the overlay rather than under it, which is why the Welcome button moves the page as well as raising the flag." },
      { type: '\u{1F41B}', text: "B5 \u2014 Grok 4.5 is now offered in xAI Projects. CHAT_TAB_MODELS is the Chat tab's deliberately narrowed pair; Projects is a different surface and gets every chat-capable Grok." },
      { type: '✨', text: "B4 \u2014 Project files accept drag and drop, not just the upload button. The drop zone only clears on a leave that actually exits the pane, so dragging over a child does not make it strobe." },
      { type: '\u{1F3A8}', text: "B3 \u2014 Kimi's accent is coral pink. It sits clear of Forge's ember, the only other warm accent, and the two never appear on screen together." },
    ],
  },
  {
    version: 'v3.8.0',
    date: 'Aug 4, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "Kimi space (Moonshot). Chat, Projects and Account \u2014 no Generate section, because Moonshot exposes no image or video endpoint. This is the first space in the app that is purely an Interact surface and contributes nothing to the Gallery; it only reads from it." },
      { type: '✨', text: "Chat cost nearly nothing to build. Moonshot's API is OpenAI-compatible, so sendChatMessage drives it unchanged through a /kimi proxy prefix \u2014 exactly how GPT Chat already works. Projects cost literally nothing: adding 'kimi' to ProviderId and reusing the v3.7 adapter was the whole change. This is the chassis work from 3.6 and 3.7 paying for itself." },
      { type: '✨', text: "Model selection and every parameter live in the sidebar config panel, per the rest of the app. No separate Code tab \u2014 kimi-k2.7-code is just another entry in the model list." },
      { type: '✨', text: "REAL SPEND, NOT AN ESTIMATE. Kimi is the only provider here that reports an account balance (/v1/users/me/balance), so the Account tab shows the platform's number beside our own token-math estimate and labels them as different things. Where the response shape is not what we expected, it prints the raw payload rather than a confidently wrong $0.00." },
      { type: '✨', text: "Reasoning effort is provider-aware. K3 cannot stop reasoning \u2014 there is no 'off' \u2014 and its scale is low/high/max, not the none/low/medium/high used by Grok and GPT. The panel renders Kimi's three, because offering the other two would render buttons the API rejects." },
      { type: '\u{1F41B}', text: "Web search is hidden in the Kimi space. Moonshot documents the tool as being updated and not recommended for production, and a toggle that silently does nothing is worse than no toggle." },
      { type: '\u26A0\uFE0F', text: "Pricing is UNVERIFIED. The per-million rates are read from published docs, not measured against an invoice, and the estimate assumes the more expensive cache-miss input rate because a response does not say which applied. The platform balance is the number that counts. Models are read live from /v1/models and never hardcoded \u2014 Moonshot retires IDs on a schedule (k2.5 and moonshot-v1 sunset 31 Aug 2026), and a saved model that vanishes from the catalog now falls back to a live one instead of 404ing on every message." },
      { type: '\u{1F4A1}', text: "Deliberately deferred: Compare's fourth pane, and archive-aware vision (feeding Gallery entries to K3 as image input) \u2014 the latter touches the spine and deserves its own build." },
    ],
  },
  {
    version: 'v3.7.0',
    date: 'Aug 4, 2026',
    changes: [
      { type: '\u{1F3A8}', text: "Projects, reimagined. Each of xAI, GPT and Gemini now has its own Projects tab in Interact, beside Chat rather than replacing it. A project holds a shared instruction, a file set, a notepad, and up to 3 independent chats that all inherit the same context. Up to 2 projects per provider." },
      { type: '✨', text: "One chassis, three providers. ProjectWorkspace takes an accent, a model list and a send adapter \u2014 nothing in it is provider-aware, the same pattern as CloudImageStudio. xAI and GPT share one transport (sendChatMessage already accepts an apiBase); Gemini's generateContent arrives as a single chunk and the workspace treats that identically to a stream." },
      { type: '✨', text: "Zip attachments, extracted client-side. No chat API accepts an archive, so a dropped .zip is expanded in the browser and every text file inside becomes its own project file, named <zip>/<entry> so its origin stays visible. The reader is the one written for archive restore in v3.6." },
      { type: '✨', text: "The Files pane lists exactly what is accepted, because a format that cannot become text cannot reach the model. Images and PDFs are refused with a reason rather than accepted and silently ignored." },
      { type: '✨', text: "File budgets are announced, not silent: 20k characters per file and 120k total, and anything trimmed says so in the prompt itself \u2014 a model that is told it is seeing half a file will not answer as if it saw all of it." },
      { type: '✨', text: "Notes pane is explicitly never sent. The instruction pane explicitly always is. Both say so on screen." },
      { type: '✨', text: "Chat projects are stored in IndexedDB (chatproj:<provider>), not localStorage \u2014 extracted file text passes the 5 MB localStorage ceiling immediately. They ride in part 1 of an archive backup alongside collections, and are included in a records-only export since they carry no pixels." },
      { type: '\u26A0\uFE0F', text: "The old xAI Projects page is retired. Its pinned-generation data is left intact in localStorage rather than migrated or deleted, and the Gallery's pin control still writes to it \u2014 but there is no longer a page that displays it. Decide in the next build whether to migrate or remove." },
      { type: '\u{1F4A1}', text: "Project chat spend is not yet metered. Seed lab remains the other open item." },
    ],
  },
  {
    version: 'v3.6.1',
    date: 'Aug 4, 2026',
    changes: [
      { type: '✨', text: "B2: Records-only export. Prompts, settings, collections, stars, projects and the full metadata index without a single pixel \u2014 megabytes instead of gigabytes, for when the media is already backed up elsewhere. It deliberately does NOT reset the backup clock: it carries nothing that cannot be regenerated, so marking you 'safe' would be a lie." },
      { type: '✨', text: "B3: Star a reference. \u2606 on any thumbnail in Reference from Collection pins it to the top of every collection it belongs to. Stars live at star:<id> in the archive rather than localStorage, so they are a backup tier and survive a restore." },
      { type: '\u{1F41B}', text: "B1 (xAI Projects tab): NOT FIXED \u2014 searched, not reproduced. There is no code path that writes to projects outside the Projects page's own Create button, which is correctly disabled on an empty name. See the handoff: this needs one detail about what is appearing before a fix can be anything better than a guess." },
      { type: '\u{1F4A1}', text: "E1 (Projects \u2192 per-provider chat projects) is scoped but not built. It replaces the surface B1 is about, so the two are sequenced together in the next build." },
    ],
  },
  {
    version: 'v3.6.0',
    date: 'Aug 4, 2026',
    changes: [
      { type: '\u{1F41B}', text: "THE BACKUP DID NOT BACK UP THE ARCHIVE. exportAllData() serialised the IN-MEMORY history \u2014 the sidebar working set, capped at 50 entries \u2014 plus prompts. It never read IndexedDB, so the meta:/thumb:/prev:/out:/coll:/emb: records that ARE the library were absent from every backup ever taken. Import could write into the archive; export could never read it out. A verified export on a 3,300-entry archive contained 50 entries." },
      { type: '✨', text: "Real archive export, in the Gallery under \u26E8 Backup. Walks IndexedDB, writes media as actual .png/.jpg/.mp4 files under media/<tier>/, plus records.json, collections.json and a state.json carrying prompts and projects. The result is browsable in Finder, not an opaque blob." },
      { type: '✨', text: "Full export or Since last export. The incremental filters archive records by timestamp against the last archive backup \u2014 the same stored value the staleness nag reads, so the two clocks cannot disagree." },
      { type: '✨', text: "The export measures itself before writing a byte and splits into numbered parts above 700 MB. ZIP32 offset fields are uint32: past 4 GB the writer would produce a CORRUPT archive rather than an error, which is the worst possible failure for a backup. Part size is conservative because the zip builder holds the part in the JS heap while assembling, so the real peak is roughly double." },
      { type: '✨', text: "Parts are staged, never concurrent. Safari cancels a programmatic download that starts while another is still saving, which would silently lose parts of a backup. Each part is built, handed over, and the UI waits for you to click for the next. The last-backup clock only advances once the FINAL part is saved." },
      { type: '✨', text: "Restore from backup accepts the parts in any order and de-duplicates by key, so re-importing the same part is harmless. This needed a zip READER \u2014 zip.ts could only ever write \u2014 written for the store method the exporter uses." },
      { type: '✨', text: "Storage readout: browser usage against quota with an amber/red bar, and whether persistent storage was actually granted (it may not have been). Last archive backup shows in the topbar as a \u26E8 chip that turns amber past 5 days and opens the panel." },
      { type: '\u{1F41B}', text: "THE BUILD GATE WAS HIDING FOUR REAL BUGS. Nine TS codes were excluded as benign noise. GeminiVideo archived every Veo clip through `mode: 'text-to-video' as never`, which silenced the wrong complaint \u2014 the actual error was a MISSING REQUIRED FIELD, inputImageUrl. Compare rendered the Gemini chat pane without its required usage prop. Home's local Page union omitted 'code', making the Code tile a type error. Gallery declared forge and comfy TWICE in the provider-badge literal. All fixed; the gate is now a plain count of zero with no exclusion list." },
      { type: '\u{1F3A8}', text: "CloudImageStudio: one chassis for cloud image tabs. GPT Image and Gemini Image were two hand-maintained implementations of a single layout \u2014 which is why Gemini Image had to be rebuilt by hand in 3.5.3 to match GPT. Both now render through the shared shell. A new provider supplies option pills, an adapter and an accent, not a page layout." },
      { type: '\u{1F4A1}', text: "Seed lab (locked seed, X/Y parameter grid) is earmarked for the next build." },
    ],
  },
  {
    version: 'v3.5.5',
    date: 'Aug 3, 2026',
    changes: [
      { type: '🐛', text: "Gemini generation tabs stay mounted (display:none when inactive) so navigating away mid-generate keeps progress, prompt, and result. Compare uses the same pattern. Standing rule: generation surfaces should keep state unless there is a real resource reason to unmount." },
      { type: '✨', text: "Compare topbar session chips show all three providers: 𝕏 · G · ✦ (Gemini in cobalt)." },
      { type: '🎨', text: "Compare Chat generate button is tri-colored (black / teal / cobalt) like t2i and i2i — not a two-tone split." },
      { type: '💡', text: "Version discipline: the prior ship was mis-tagged 3.5.5 in the package; its notes now live under v3.5.4. This build is the real closing 3.5.x." },
    ],
  },
  {
    version: 'v3.5.4',
    date: 'Aug 3, 2026',
    changes: [
      { type: '🐛', text: "Gemini Gallery thumbs were '?': generations stored blob: object URLs which expire on reload and never reached IndexedDB (only data: images are offloaded). Images now convert to data: URIs before archive; useStorage also heals any leftover blob: URLs." },
      { type: '✨', text: "Gallery provider badge: gemini entries show a G badge (same pattern as GPT)." },
      { type: '🎨', text: "Gemini Welcome mirrors GPT Studio: collage from Gemini archive only, rotating greetings every 6s, quick prompt + tiles. Right history sidebar stays empty on welcome." },
      { type: '🎨', text: "Compare t2i/i2i options: xAI left, GPT center, Gemini right (three columns)." },
      { type: '🐛', text: "Compare prompts scoped by mode: compare-t2i / compare-i2i / compare-chat no longer share one pool." },
      { type: '✨', text: "Compare Chat is three-way: Gemini pane + model select on the right; Ask all three." },
      { type: '💡', text: "Design rule: prompts save to the tab that saved them; history sidebar only shows generations for the active tab (welcome screens show none)." },
    ],
  },
  {
    version: 'v3.5.3',
    date: 'Aug 3, 2026',
    changes: [
      { type: '🎨', text: "Gemini Image prompt UI matches GPT: prompt card first, compact pill options (short model select, aspect, collections, save) with Generate on the right." },
      { type: '🎨', text: "Gemini Chat matches GPT chat layout: empty center + tips, message composer at bottom, model/system/params in the right rail (no history sidebar on chat)." },
      { type: '✨', text: "Gemini Image/Video results use LoadingOverlay progress and ResultPanel with Save — same pattern as GPT." },
      { type: '🎨', text: "Compare topbar and hero show three engines (xAI · GPT · Gemini). Prompt options: xAI left, GPT center, Gemini (blue) right." },
      { type: '🐛', text: "Gemini model labels normalized (Nano Banana 2 etc.) while the mono line shows the real API id (including -preview when that is what the key lists)." },
      { type: '✨', text: "Gemini Video tab with live Veo 3.1 / Veo 3.1 Fast (predictLongRunning + poll). Same card layout and ResultPanel pattern." },
    ],
  },
  {
    version: 'v3.5.2',
    date: 'Aug 3, 2026',
    changes: [
      { type: '🐛', text: "Root cause of Gemini 404: /gemini proxy was inserted outside the Vite proxy object in 3.5.0/3.5.1, so every call 404'd from the dev server while catalog silently returned hardcoded fallbacks — Test connection looked green (3+3) but Generate failed. Proxy is now correctly registered." },
      { type: '🐛', text: "Account Test now distinguishes Live catalog vs fallback-only and lists the exact model IDs returned for your key. Saving or testing pushes the live list into Image and Chat pickers." },
      { type: '✨', text: "Gemini Chat is a real multi-turn surface (Chat + Code consolidated into one sidebar tab) with model picker, system instruction, and temperature." },
      { type: '✨', text: "Image tabs: GPT-density prompt bar, CollectionSlot (multi pre-designate), ReferencePicker from Gallery collections, model role captions, current Nano Banana defaults (3.1 / Pro / Lite; 2.5 marked LEGACY)." },
      { type: '✨', text: "Account tab parity: masked key, spend ledger, live model list, restart-proxy guidance." },
    ],
  },
  {
    version: 'v3.5.1',
    date: 'Aug 3, 2026',
    changes: [
      { type: '🐛', text: "Gemini image 404 fixed: fallback model was the retired gemini-2.0-flash-preview-image-generation. Defaults are now gemini-2.5-flash-image (Nano Banana), gemini-3.1-flash-image, and gemini-3-pro-image-preview. Catalog filter recognizes live *-image models." },
      { type: '🐛', text: "Gemini key save now prefetches the model catalog on mount and after Account save, so Image tabs pick up live models without a full reload." },
      { type: '🎨', text: "Inactive Gemini topbar tab keeps a cobalt tint (same pattern as GPT/Forge/unComfy inactive colors)." },
      { type: '🎨', text: "Gemini topbar tab moved left of Compare (order: xAI · GPT · Gemini · Compare · Forge · unComfy)." },
      { type: '🐛', text: "unComfy generations stuck until you navigated back: history poll used bare setTimeout which can stall when the pane is display:none. Poll now uses a MessageChannel-backed delay; WS also surfaces a Finishing stage when the graph completes." },
    ],
  },
  {
    version: 'v3.5.0',
    date: 'Aug 3, 2026',
    changes: [
      { type: '✨', text: "Gemini space: cobalt accent, Welcome / Chat / Code / Text→Image / Image Edit (multi-ref) / Account. Live catalog from /v1beta/models with fallbacks. Multi-image edit is the headline feature." },
      { type: '✨', text: "Compare page expands to three providers for t2i and i2i — xAI, GPT, and Gemini — with a three-segment generate button (black / teal / cobalt). Chat compare remains two-provider this build." },
      { type: '🎨', text: "Topbar logo miss from 3.4.1 fixed: default space now reads LocAI Studio (was still Grok)." },
      { type: '🔌', text: "Vite proxy route /gemini → generativelanguage.googleapis.com. Restart the dev server after unpacking so the route is live." },
      { type: '💡', text: "Storage keys, IDB name, and embedded metadata stamps stay on the grok-studio prefix so existing archives and downloads continue to work." },
    ],
  },
  {
    version: 'v3.4.1',
    date: 'Aug 3, 2026',
    changes: [
      { type: '🎨', text: "Product rename: the app is now LocAI Studio everywhere the UI previously said Grok Studio (login wordmark, home hero, browser title, space-tab tooltip, export/import alerts, Account copy, Match Thumbnail labels, README). Model IDs, API paths, localStorage keys, IndexedDB name, and embedded metadata stamps stay unchanged so existing history and downloads continue to work" },
      { type: '🎨', text: "package.json name is now locai-studio; packaging artifacts use LocAI-studio_v3.4.1.zip with matching nested folder" },
    ],
  },
  {
    version: 'v3.4.0',
    date: 'Aug 2, 2026',
    changes: [
      { type: '🐛', text: "Reference picker popover no longer clips behind neighbouring source panes. It portals to document.body with fixed positioning, clamps to the viewport, and closes on outside click / Escape" },
      { type: '🐛', text: "Second reference no longer overwrites Source 1. 'Add next from collection' always targets the first empty slot (via a live ref), and per-slot pickers on filled panes are labeled Replace so the intent is obvious" },
      { type: '🎨', text: "Image→Image Reference picker moved to a left-aligned row above the source pane — same pattern as Multi and r2v — so the history sidebar can never cut it off" },
      { type: '✨', text: "Bullshit Sandbox Level 3 draws real animated wires. Dragging an output handle paints a live dashed bezier that follows the cursor; completed connections stay as permanent gradient wires with a soft glow. Drop targets pulse when a wire is over them" },
      { type: '🐛', text: "Gallery drag ghost is canvas-drawn now — a clean card with the real thumbnail and a multi-select count badge. The old HTML-element ghost was dropped by the browser, which fell back to the smushed default" },
      { type: '🎨', text: "Design system refresh across the whole UI: ambient accent wash on the main stage, deeper cards, glass floating command bar, primary button glow, active nav accent bar, richer space-tab presence, accent-tinted scrollbars, and a more pronounced gallery card lift" },
    ],
  },
  {
    version: 'v3.3.6',
    date: 'Aug 2, 2026',
    changes: [
      { type: '🐛', text: "unComfy progress no longer disappears after the first generation. Progress now lives on the result pane (the GenerationShell pattern): previous images stay under a dimmed veil, the bar-wave animation and step counter stay visible, and you can still Interrupt. The old top-of-page LoadingOverlay scrolled out of view the moment a result existed — that path is gone" },
      { type: '🐛', text: "Face-swap progress froze mid-job because the swap pass was submitted under a new clientId while the WebSocket was still listening on the first one. Both passes now share the same clientId so step/preview events keep flowing through the whole run" },
      { type: '✨', text: "Reference picker (E2). On Image→Image, Multi-Image Edit, Reference→Video, and unComfy source panes: 'From collection' opens a grid of images from any Gallery collection. Click one to fill that source slot. Multi and r2v also get a 'Fill next slot' control that walks empty panes in order. Picking a reference auto-files the next generation into that collection" },
      { type: '🎨', text: "Gallery drag ghost is a clean floating card with a count badge for multi-select — not the browser's smushed default thumbnail" },
      { type: '✨', text: "Star prompts in the library. Starred families float to the top of the shelf so a long list stays usable without deleting or reordering everything" },
      { type: '💡', text: "unComfy download after a face-swap now saves the swapped image, not the pre-swap base" },
    ],
  },
  {
    version: 'v3.3.5.1',
    date: 'Aug 2, 2026',
    changes: [
      { type: '🐛', text: "The collection picker on xAI tabs now sits in a single control row below the prompt — matching the GPT layout: [File into] [Save prompt] [spacer] [Generate on the right]. The broken two-row split that moved the Generate button is fixed" },
      { type: '✨', text: "Pre-designate multiple collections per generation. After picking a collection, a + button lets you add more — every generation on that tab files into all of them. Each tab remembers its own set" },
    ],
  },
  {
    version: 'v3.3.5',
    date: 'Aug 2, 2026',
    changes: [
      { type: '🐛', text: "unComfy Image→Image generation failed with 'Required input is missing: resolution_steps'. Some ComfyUI versions call the megapixels input 'resolution_steps'. The graph now sends both names and lets pruneGraph keep whichever the schema accepts" },
      { type: '🐛', text: "GGUF encoders selected by auto-preselect were sent through the wrong loader (CLIPLoader instead of CLIPLoaderGGUF), causing the 'clip_name not in list' rejection. clipIsGguf is now set during auto-preselect, and added to SHARED_KEYS so it persists across tabs" },
      { type: '🎨', text: "The collection picker on xAI generating tabs now sits below the prompt field instead of beside it, where it is easier to find and does not crowd the prompt row" },
      { type: '✨', text: "Bullshit Sandbox Level 3 now requires real drag-and-drop wiring: each completed node shows a draggable output handle with its data type, and you drag it onto the downstream node's input port. No more one-click buttons — you wire it yourself, like ComfyUI but with a coach" },
      { type: '🎨', text: "Tutorial hints scale with level: plain English on Level 1, input/output types on Level 2, raw class names and wire sources on Level 3" },
    ],
  },
  {
    version: 'v3.3.4',
    date: 'Aug 1, 2026',
    changes: [
      { type: '🐛', text: "Gallery thumbnails heal themselves. Some entries — intermittent i2v videos, and occasional Flux images — showed a blank card even though the media was fine (it played when you opened it). Those entries had no thumbnail tier at all: the capture missed at generation. Cards now fall back to the full output — using an image directly, or grabbing a frame from a video on the fly and caching it — so a blank card fixes itself as soon as it scrolls into view" },
      { type: '✨', text: "Face restore gained a CodeFormer fidelity slider — the real knob for fixing the waxy, over-smoothed look. Higher keeps the swapped face's actual detail; lower lets CodeFormer reinvent it. The restore-strength note now points you at lowering it when results look plastic" },
      { type: '🐛', text: "The interactive Sandbox tutorial no longer clips its Start Here flag or coaching popovers, its slot hints are correct (each slot now names what it actually needs rather than mislabeling ports), and Inspect mode defaults to the Text→Image workflow instead of Image→Image" },
      { type: '✨', text: "The Bullshit Sandbox tutorial is now two flows and three levels. Pick Text→Image or Image→Image, then Level 1 (order the nodes), Level 2 (order them AND configure each node's key parameter from tooltip'd dropdowns, wiring done for you), or Level 3 (order, configure, and wire it yourself). Every node, parameter and choice carries flavor-text and a why. It is a real, staged ComfyUI tutorial for a first-timer" },
      { type: '🎨', text: "unComfy seed defaults to -1 and stays there on unlocked runs — random every time, the Stable Diffusion convention — instead of being overwritten with the last number used. The actual seed is still shown under the result and saved with the entry; lock the seed to reuse one" },
    ],
  },
  {
    version: 'v3.3.3',
    date: 'Aug 1, 2026',
    changes: [
      { type: '🐛', text: "Saved-face swap crash, addressed at the right moment this time. Your run report showed the swap JOB itself aborting — the crash is inside that job's own ComfyUI cleanup (ram_release walking the cache), specific to the saved-face-model node. Freeing the cache AFTER the swap (3.3.2) was too late. Now the cache is cleared BEFORE the swap runs, so its cleanup has no stale entry to trip on, and a failed saved-face swap is freed and retried once automatically. The base image is preserved throughout, so a swap that still fails leaves you the original rather than a hang" },
      { type: '✨', text: "THE INTERACTIVE BULLSHIT SANDBOX. A new Learn mode turns workflow-building into a drag-and-drop puzzle: the real Flux pipeline is broken into its actual nodes, shuffled into a tray, and you drag each onto the next glowing slot in execution order — with a big Start Here flag on the first. Right drops snap in and celebrate; wrong ones explain the mismatch instead of just rejecting you, and every node and slot carries flavor-text tooltips on what it does and why the order matters. Finish the chain and it lights up. It teaches the exact graph the Text to Image tab builds for you. Flip to Inspect mode for the real-workflow view you already had" },
    ],
  },
  {
    version: 'v3.3.2',
    date: 'Jul 31, 2026',
    changes: [
      { type: '🐛', text: "Generation stalling after the first successful saved-face swap is fixed. Your testing pinned it exactly: it only happened with a saved face model, not a dropped photo, the terminal kept printing, and unloading models recovered it — all of which pointed to stale cache. ReActor's Load-Face-Model node leaves an execution-cache entry that ComfyUI's next-run cleanup cannot walk, so the SECOND generation died in cleanup. After a saved-face swap the app now frees ComfyUI's cache (weights stay loaded, so no slow reload) and the next run starts clean" },
      { type: '✨', text: "Face swap can now map multiple faces within a single image. Two new fields take comma-separated indices — which face(s) in the image to replace, and which face(s) from your source to use — numbered left to right from 0, paired in order. Multi-image face mapping comes later" },
      { type: '🐛', text: "The xAI welcome screen now dismisses when you pick a sidebar tab, matching the GPT home's behavior — previously the splash lingered over the generating tabs" },
      { type: '🎨', text: "Each space tab wears a subtle shade of its own accent when inactive — GPT teal, Forge ember, unComfy purple — so the row reads as distinct spaces and the active tab's full color stands out" },
      { type: '✨', text: "Saved prompts now belong to the exact tab they were saved on and show only there, instead of pooling on one shared local shelf. Prompts saved under the old shared shelf surface on their space's Text→Image tab so nothing is lost" },
      { type: '✨', text: "Prompt cards have a 'Send to…' control — push any saved prompt to any other generating tab, across spaces, and it arrives in that tab's prompt box. This is what makes per-tab prompts convenient rather than confining" },
    ],
  },
  {
    version: 'v3.3.1',
    date: 'Jul 31, 2026',
    changes: [
      { type: '🐛', text: "Face swap failed with 'Invalid image file'. The second-pass swap job loaded the base render by filename, but ReActor's LoadImage reads ComfyUI's INPUT folder while the render was saved to the OUTPUT folder — so the name existed nowhere it looked. The finished image is now re-uploaded into the input folder before the swap, which is where LoadImage can actually find it" },
      { type: '🐛', text: "GGUF text encoders now register. A .gguf encoder is listed by CLIPLoaderGGUF, a different node from the standard CLIPLoader the app was reading — so a dropped GGUF encoder never appeared, the wrong encoder stayed selected, and you got the SamplerCustomAdvanced shape mismatch (512x2560 vs a 3072-wide model). Both loaders are read now, GGUF encoders show in the picker, and the graph routes them through the GGUF loader. Drop the file in text_encoders, press Rescan, and it appears" },
      { type: '🐛', text: "Removed the prepaid-balance poll that fired on load and after every generation and only produced red 400s in the console — the value has not been shown in the main UI since 3.2.12. The Account tab still fetches it where it is actually displayed" },
      { type: '✨', text: "Bulk-select in the Gallery. Cmd/Ctrl-click or the corner checkbox selects multiple cards; drag any one of them onto a collection to file the whole set at once. A banner shows the count and clears the selection" },
      { type: '🎨', text: "The Gallery now echoes each space's accent — the Collections panel carries an accent bar and card-hover shadows are tinted per space (teal on GPT, ember on Forge, purple on unComfy)" },
    ],
  },
  {
    version: 'v3.3.0',
    date: 'Jul 31, 2026',
    changes: [
      { type: '🐛', text: "FACE SWAP NO LONGER CRASHES GENERATIONS — the real fix this time. The crash was never about wiring. ReActor returns a bare None when it cannot swap, and newer ComfyUI's memory-cleanup pass walks the output of EVERY executed node and calls a method on it — so the instant ReActor runs and yields None, cleanup crashes, no matter how many Save nodes consume it. The two-Save attempt in 3.2.12 could not have worked because the ReActor node was still in the graph. Face swap now runs as a SEPARATE second job after the base image is generated, saved and returned. If the swap job crashes in ComfyUI's cleanup, the base image already exists and you keep it — the swap is genuinely optional now, not able to take the render down. The base graph contains no ReActor node at all" },
      { type: '🐛', text: "The pre-designated collection is now per-tab. Choosing a collection on one generating tab used to pre-load it on all of them; each tab remembers its own now" },
      { type: '✨', text: "Send a finished image straight into unComfy from the Gallery — royal-purple 'unComfy i2i' and 'unComfy inpaint' buttons on any image entry drop it in as the source, ready for a local edit" },
      { type: '🎨', text: "Collection cards in the Gallery are now exactly four to a row" },
      { type: '🎨', text: "Gallery card hover is more pronounced — a higher lift with a springy curve and a shadow tinted to the current space's accent" },
    ],
  },
  {
    version: 'v3.2.12',
    date: 'Jul 31, 2026',
    changes: [
      { type: '🐛', text: "Face swap could wedge a whole generation. ReActor returns None when it cannot swap — first run while it downloads its models, or when no face is detected — and a None flowing into Save Image crashes ComfyUI's own output-cache walker (NoneType is not callable), hanging the run. We cannot patch ComfyUI, so the swap is now NON-FATAL: the base render is always saved by the primary Save node, and the swap gets its own separate Save node. A failed swap loses only the swap — you still get the image. The app prefers the swapped result when it exists and falls back to the base otherwise" },
      { type: '✨', text: "Bullshit Sandbox, rebuilt (stages 2-4 combined). After you generate, the tab lays out the ACTUAL graph that ran — read from the run diagnostics — left to right in execution order, each node a card grouped by dependency depth, no node editor and no overlap. Every node explains what it does; hover any connection to see what data flows through it (MODEL, LATENT, CONDITIONING…) and why that order is required. Until the first generation it previews what your current settings would build, so it is never blank" },
      { type: '✨', text: "The run report is now short. 'Copy last run report' on the Backend tab copies a compact digest — outcome, the node list, the execution order, timing — small enough to paste in a message, instead of the full multi-thousand-character graph. In the console, __comfyReport() prints the same digest; the full object is still at window.__lastComfyRun for when it is wanted" },
    ],
  },
  {
    version: 'v3.2.11',
    date: 'Jul 31, 2026',
    changes: [
      { type: '🐛', text: "The negative prompt field on every unComfy tab was permanently uneditable — it was disabled whenever CFG was 1, which is klein's default, so it shipped dead. The field now always accepts text; the note still explains that a negative has no effect at CFG 1 on distilled models, but you can type and it takes effect the moment you raise CFG" },
      { type: '🎨', text: "The Face swap photo drop zone is much larger — a proper 120px target with a clear drop-or-browse prompt and an 88px preview, instead of the thumbnail-sized strip it was" },
      { type: '✨', text: "A recommended Face Restore model is now preselected when one is installed — CodeFormer first, then GFPGAN, else whatever is available — rather than defaulting to 'none'. Never overwrites a choice you have already made" },
      { type: '✨', text: "The three unComfy tabs now keep independent settings and prompts. Model, text encoder, VAE and encoder family stay shared — you should not have to re-pick your model per tab — but steps, CFG, size, seed, prompt, negative, face swap and ControlNet are held per tab, so tuning inpaint no longer disturbs text-to-image. A prompt loaded from a Gallery card lands on the tab you loaded it into, not all three" },
      { type: '✨', text: "Diagnostics (Sandbox groundwork, stage 1): every generation now records a structured run report — the exact graph sent, the node execution order ComfyUI reported, and the outcome — to window.__lastComfyRun in the console, with the last 20 kept in window.__comfyRunLog. A 'Copy last run report' button on the Backend tab puts the whole thing on the clipboard, so reporting a bug no longer means firing blind" },
    ],
  },
  {
    version: 'v3.2.10',
    date: 'Jul 30, 2026',
    changes: [
      { type: '🐛', text: "The launcher found the right base directory (models loaded) but ComfyUI crashed on startup with FileNotFoundError for custom_nodes/ inside it — ComfyUI requires that folder to exist in any base directory it is pointed at, and a shared MODELS directory usually has none because custom nodes live with the install. The launcher now creates an empty custom_nodes/ in the base directory before starting; the install's own custom nodes still load from the default search path" },
    ],
  },
  {
    version: 'v3.2.9',
    date: 'Jul 30, 2026',
    changes: [
      { type: '🐛', text: "THE SETTINGS RAIL SCROLLS NOW, and here is why every prior attempt failed. The rail is rendered as the third grid child with NO wrapper — the settings component's own root div is the grid cell, and it had no height bound and no overflow, so it grew to its content height, ran past the 100vh grid row, and the shell's overflow:hidden clipped the tail. There was no scroll container on that column at all. Previous fixes targeted .right-panel and .panel-body — classes this column has never used — so they were dead code that changed nothing on screen. The column is now bounded to the grid row height and scrolls. Verified against the real DOM structure rather than assumed" },
    ],
  },
  {
    version: 'v3.2.8',
    date: 'Jul 30, 2026',
    changes: [
      { type: '🐛', text: "EVERY DROPDOWN EMPTIED OUT, and the launcher did it. ComfyUI Desktop keeps its models somewhere other than its program folder and points at them with --base-directory. Starting main.py bare made ComfyUI look in <programdir>/models, which on a Desktop install is empty — hence zero models, zero encoders and only the built-in pixel_space VAE, while every file sat untouched on disk. The launcher now finds the real base directory (COMFY_BASE_DIR in .env, else ~/ComfyUI-Shared) and passes it" },
      { type: '🐛', text: "The settings rail was clipping its own tail, so the Face swap section was rendering but unreachable — it looked like ReActor had never been built. Root cause: .panel-body was a flex child without min-height:0, which means it is sized by its content and the overflow simply gets cut rather than scrolled. Fixed, with bottom padding so the last control clears the window edge. The same omission was cutting off the Sandbox page" },
      { type: '🎨', text: "Face swap moved to the top of the rail, above Sampling. A brand-new feature buried under six sections is a feature nobody finds even when scrolling works" },
      { type: '🎨', text: "The Sandbox's Test / Copy / Show JSON buttons moved to the TOP of the card. They were below a seventeen-step list, so reaching them meant scrolling to the end of the longest page in the app — removing the dependency beats tuning the scroll" },
      { type: '🎨', text: "The Sandbox is named the Bullshit Sandbox, as requested" },
      { type: '✨', text: "The collection picker sits under the prompt field on every generating tab, which is where the decision is actually made. The value still lives once in App and is applied by wrapping the archive entry points; a small context exists purely so the control can be rendered in the right place without threading props through eleven pages. The eight xAI tabs share one prompt bar, so they were covered by a single insertion" },
      { type: '💡', text: "Version note: 3.2.7 was corrected in place before this, not re-numbered. Milestones are earned — a version number should not advance because I broke something between builds" },
    ],
  },
  {
    version: 'v3.2.7',
    date: 'Jul 30, 2026',
    changes: [
      { type: '✨', text: "Collection pre-designation now works on EVERY generating tab — all eight xAI image and video modes, the three GPT tabs, Compare, and both local spaces. Pick a collection once and everything you generate on that tab files itself into it" },
      { type: '💡', text: "Built at app level rather than per page. v3.2.6 put the picker on the two local pages, which was the wrong altitude — filing is an archive concern, not a backend concern. One picker and one wrapper around the two archive entry points now covers eleven pages, and a provider added later inherits it for free instead of needing its own copy. The two duplicate page-level pickers were removed rather than left alongside it" },
      { type: '💡', text: "Chat and code tabs are deliberately excluded: they produce conversation, not gallery entries, so a picker there would be a control that files nothing. Backend, Sandbox, Gallery, Projects, Files and Account are excluded for the same reason" },
    ],
  },
  {
    version: 'v3.2.6',
    date: 'Jul 30, 2026',
    changes: [
      { type: '✨', text: "FACE SWAP, and you never touch ComfyUI to use it. ReActor's node is found by the SHAPE of its inputs rather than its name — the face-swap node is whatever class takes input_image, source_image and swap_model, no matter what the pack calls it. Menu labels are not class names and third-party packs rename freely, so a signature is the stable thing to match on. Same lesson as the scheduler, applied before it could cost anything" },
      { type: '✨', text: "Build a face ONCE and reuse it forever. Drop a photo, name it, and it becomes a saved face model — after that 'put me on a motorbike over a canyon' is one line of prompt with no file hunting. The swap runs after the image is finished, so it never alters the composition you asked for, and it is one wire in the graph whether on or off" },
      { type: '✨', text: "NEW TAB — Sandbox. It shows the workflow this app builds and sends, step by step in the order it runs, with every connection named and traced to whichever step feeds it, and a plain-language line on what each step is for. There is a Test button that runs a fixed prompt to prove the plumbing, and the raw API JSON is copyable for when something fails" },
      { type: '💡', text: "The Sandbox is deliberately NOT a guide to wiring nodes in ComfyUI. The request was step-by-step instructions for building a graph in the editor so the wiring could be reported back — but that costs an hour in the interface you hate AND makes a human the transport layer for information the app can already read. /object_info describes every node; the app knows the wiring because it built it. So the page shows the answer instead of asking for it" },
      { type: '✨', text: "Pre-designate a Gallery collection before generating, on both local pages. A themed run now files itself as it goes instead of leaving twenty cards to sort afterwards. Collections created here appear in the Gallery and vice versa — same coll: records, no second source of truth" },
      { type: '🎨', text: "Royal purple replaces the green. Green and GPT's teal both sit in the blue-green half of the wheel and two neighbouring hues cannot carry a space identity between them. Purple is 130-odd degrees from teal and opposite Forge's ember, so all four accents are now distinguishable from each other rather than just from their neighbour" },
      { type: '✨', text: "npm run dev now starts ComfyUI for you. It runs ComfyUI's own bundled virtualenv rather than asking Launch Services to open the desktop app — which is what made the earlier attempt unreliable, since `open -a` returns immediately whether or not the port ever binds. COMFY_DIR in .env wins, otherwise the usual install paths are checked; if none is found it says so and starts the UI anyway. npm run dev:ui is still pure Vite for instant restarts" },
      { type: '💡', text: "To answer the standing question directly: a browser cannot spawn a process, so the app itself will never launch a backend. But this launcher is Node, and Node can — so one command is now genuinely one command" },
    ],
  },
  {
    version: 'v3.2.5',
    date: 'Jul 30, 2026',
    changes: [
      { type: '✨', text: "REDO IN FORGE / REDO IN UNCOMFY, from any Gallery card. Local generations restore the whole recipe — sampler, schedule, steps, CFG, seed (locked), size, model, encoders, VAE, LoRA stack, denoise — not just the prompt, and the source image comes back for image-to-image. The button appears only on local generations, because a cloud generation has no parameters to restore and one button that silently does less on half the records is worse than two honest ones" },
      { type: '🐛', text: "stubFromRecord dropped provider, model and settings, so a redo could only ever have restored the prompt no matter what the archive held. Fixed — this was the last link in the chain that v3.2.4 started" },
      { type: '💡', text: "Redo reads the archived A1111 infotext back into parameters, so one format now serves import, export and redo instead of three. A record saved before v3.2.4 has no settings blob; its button says so on hover rather than silently restoring less" },
      { type: '✨', text: "THE FORGE MODULE UI IS GONE. forge_additional_modules is a persistent server-side setting, not a per-request one, and attaching Flux's encoders meant Forge tried to bolt them onto every checkpoint including SDXL — it broke working models twice and needed a curl to recover. Flux never generated through Forge on Apple Silicon at any quantisation anyway. Forge keeps SD and SDXL; Flux lives on unComfy" },
      { type: '✨', text: "In its place, the plain VAE override SD/SDXL users were actually asking for: a dropdown, an absolute-path field for builds whose /sdapi/v1/sd-vae endpoint 404s, and an explanation that a --vae-dir flag REPLACES the search folder rather than extending it. Requested three builds ago and finally delivered without the Flux machinery wrapped around it" },
      { type: '🐛', text: "Switching checkpoints now always clears any attached module. Carrying one model's attachment across to another is the exact cascade that broke every checkpoint in v3.1, and redo deliberately does not restore modules from old records for the same reason" },
      { type: '🎨', text: "The unComfy rail was 272px like every other space while carrying roughly twice the controls, so labels wrapped into each other. It widens to 340px with the history sidebar tightened, taking room from the generously-sized result pane rather than the controls, and steps down at 1500px and 1280px. Scoped to this space; the other four keep their proportions exactly" },
      { type: '✨', text: "ControlNet, detected rather than assumed. If ComfyUI reports ControlNet models the section appears on Image → Image and Inpaint with model, weight, start and end; the source image is the hint. If it reports none, the rail says where the files go. Nothing is hardcoded and the nodes are resolved from /object_info like everything else" },
      { type: '💡', text: "ControlNets are architecture-specific and FLUX.2 is new enough that few exist for it yet — the UI says so rather than letting a mismatched file fail as an unreadable shape error. ReActor and other third-party packs are not wired up: their node contracts cannot be verified without seeing them in a real /object_info, and guessing node signatures is what cost two builds this week" },
    ],
  },
  {
    version: 'v3.2.4',
    date: 'Jul 29, 2026',
    changes: [
      { type: '🐛', text: "ARCHIVE FIX, and the most consequential bug in the project so far. The Gallery record type has always declared negativePrompt and settings, and the detail panel has always rendered them — but the meta: write in offloadEntry never included either field. So every local generation since v3.0 archived its prompt and discarded the recipe that produced it. The A1111 infotext, the sampler, the seed, the whole parameter set stopped at the archive boundary. Reproducibility is the entire point of the spine; a prompt without its parameters is a note. Both fields are now written" },
      { type: '🐛', text: "Blank Gallery cards. isImageOutput required a data:image URI exactly, and a backend that serves a PNG as application/octet-stream produced a data URI matching neither the image nor the video branch — so out:, prev: and thumb: were all skipped and the card came up empty while the image sat in memory intact. Any non-video data URI is now treated as a still image, because we are holding the bytes either way and a blank card is the one outcome with no upside" },
      { type: '🐛', text: "ComfyUI's /view does not always send an image content-type. Results are now re-tagged from the filename extension before they reach the archive, so the mislabelled case cannot arise in the first place" },
      { type: '🐛', text: "Neither local backend had a provider badge — every Forge and unComfy card rendered with no origin marker. Added FRG and FLX" },
      { type: '🐛', text: "The unComfy LoRA panel was hidden entirely when ComfyUI reported no LoRA files, so it looked as though Flux LoRAs were unsupported. The section is always visible now and says where the files belong. Flux LoRAs work here exactly as SDXL ones do" },
      { type: '💡', text: "Textual embeddings are deliberately absent rather than missing. They are trained against a CLIP text encoder and FLUX.2 does not use one — it reads prompts with a Qwen3 language model, so an SD or SDXL embedding has nothing to attach to. The panel says so instead of leaving an empty field that could never work" },
    ],
  },
  {
    version: 'v3.2.3',
    date: 'Jul 29, 2026',
    changes: [
      { type: '🐛', text: "Flux2Scheduler takes steps, width and height — and NOT a model wire, unlike BasicScheduler which does. v3.2.2 passed model to both, so every generation died on 'Flux2Scheduler.execute() got an unexpected keyword argument model'. The node's own schema was printed in the console two lines above the error" },
      { type: '✨', text: "So the graph is now validated against ComfyUI's published schema before it is sent: any input a node does not declare is dropped, and what was dropped is logged. Node signatures differ between classes doing the same job and change between versions — encoding each one by hand is how this broke twice, so it is no longer done by hand. Classes we have no spec for are left untouched, since absence of information is not licence to delete" },
      { type: '💡', text: "A user-supplied workflow is never pruned. It already ran in ComfyUI, so its signatures are correct by definition and ours are the ones worth doubting" },
      { type: '🐛', text: "The catalog was fetched twice at startup. StrictMode double-mounts in dev and the guard was a useRef, which is recreated on each mount — moved to module scope" },
    ],
  },
  {
    version: 'v3.2.2',
    date: 'Jul 29, 2026',
    changes: [
      { type: '🐛', text: "GENERATION WAS REJECTED BY MY OWN FIX. v3.2.1 loosened the FLUX.2 detection from 'both nodes present' to 'any node present' to be more tolerant. This build has Flux2Scheduler but NOT EmptyFluxLatent, so the loosened flag put the graph on the FLUX.2 path and then emitted a latent node class ComfyUI has never heard of — reported as \"Node 'Canvas' not found\", Canvas being the title I gave that node. A family-level guess where a per-node check was needed" },
      { type: '✨', text: "Every node class is now resolved individually against what /object_info actually lists, with ordered candidates and a regex sweep as backstop: latent, scheduler, reference-edit, mask load, invert, grow, noise-mask and LoRA loader. Node classes get renamed and split upstream constantly; the only reliable question is whether this exact class exists on this install, and that is now the only question asked" },
      { type: '✨', text: "Graceful degradation instead of hard failure. No ReferenceLatent means image-to-image falls back to denoising from the encoded source rather than refusing. No LoRA loader means the stack is skipped rather than breaking the graph. Missing inpaint nodes now say which ones and what to do. Flux2Scheduler has no denoise input, so inpainting always takes the basic scheduler" },
      { type: '🎨', text: "The Backend tab reported 'FLUX.2 nodes: present/absent', which hid the exact split that caused this bug. It now names the resolved class for each job — latent node, scheduler node, reference edit, inpaint nodes — so a mismatch is visible before it becomes a rejected generation" },
      { type: '✨', text: "dev:local no longer launches the ComfyUI desktop app. Launching an app means owning its lifecycle and startup, and `open -a` returns immediately whether or not the port ever binds, so the script either lied or blocked for five minutes. It now just reports whether anything is answering on 8188 and gets out of the way. Start ComfyUI however you like; the app only cares that it is there" },
      { type: '⚠️', text: "Still outstanding, third build running: stripping Flux module UI from the Forge page, auto-clearing modules on checkpoint switch, and VAE dropdowns for SD/SDXL" },
    ],
  },
  {
    version: 'v3.2.1',
    date: 'Jul 29, 2026',
    changes: [
      { type: '🐛', text: "FLUX GENERATION WORKS. The 403 was ComfyUI's origin check: recent builds validate the Origin header against their own host to block cross-site POSTs, and the Vite proxy rewrote Host but forwarded Origin as localhost:5173. GETs passed, which is why the catalog half-filled, and POST /prompt was refused with no message. The proxy now presents ComfyUI's own address as Origin and Referer" },
      { type: '🐛', text: "The Backend tab reported 'Samplers: 0' and 'FLUX.2 nodes absent' while the graph that actually produced an image uses KSamplerSelect, EmptyFlux2Latent and Flux2Scheduler — so the nodes were there and the parser was wrong. Recent ComfyUI has migrated some node definitions to a schema where a combo input is {type:'COMBO', options:[…]} instead of the legacy [[…],{…}] tuple, and it is per-node, which is exactly why the loaders parsed and the sampler did not. The reader now accepts every schema, falls back across node classes for samplers and schedulers, and logs what /object_info actually said" },
      { type: '🎨', text: "The unComfy accent was four degrees off the GPT space's teal and read as the same colour. Moved to a green-dominant hue with the accent/text relationship INVERTED against GPT — deep button with lighter text, where GPT is a lighter button with darker text — so the two differ on two axes rather than one" },
      { type: '✨', text: "ONE LOCAL BACKEND AT A TIME, enforced rather than advised. Flux/unComfy holds the lock by default; the other local tab is greyed out and padlocked, and clicking it lands you on the holder's Backend tab where a single button unloads and hands over. The lock only applies while the holder is actually connected, so an offline backend can never lock you out of a working one" },
      { type: '✨', text: "npm run dev:local now starts ComfyUI rather than Forge, since Flux is the default. It never guesses a path — COMFY_DIR in .env for a source checkout, otherwise the macOS desktop app by name — and it starts exactly one backend. LOCAL_BACKEND=forge flips it back" },
      { type: '🐛', text: "The unComfy prompt library was showing the xAI text-to-image shelf, because the page-to-mode mapping had a forge- branch and no comfy- one, so it fell through to the default. Fixed, and Forge and unComfy now SHARE one local shelf rather than six separate ones" },
      { type: '✨', text: "Saved prompts from either local page carry the whole recipe — sampler, schedule, steps, CFG, size, seed and lock state, denoise, LoRA stack, model and encoders — and the cards show an engine badge, the model name and the key numbers at a glance. Restoring routes the snapshot to whichever page is open and translates between Forge's cfgScale and ComfyUI's cfg, so a recipe saved on one is not useless on the other" },
      { type: '✨', text: "Gallery entries for unComfy generations now record encoder family, batch size, denoising strength, model format and whether a user-supplied workflow was used, on top of the A1111 infotext fields — so a local generation round-trips through the same metadata parser as every other provider" },
      { type: '🐛', text: "The version string was hardcoded in four places and had drifted. There is now a single APP_VERSION constant in types.ts that the topbar, the welcome footer and exported file metadata all read from" },
      { type: '⚠️', text: "Still outstanding: stripping the Flux module UI from the Forge page, auto-clearing modules on checkpoint switch, and VAE dropdowns for SD/SDXL. Deferred for a third build now — they all live in ForgeSettings.tsx and deserve one focused pass" },
    ],
  },
  {
    version: 'v3.2',
    date: 'Jul 29, 2026',
    changes: [
      { type: '✨', text: "NEW SPACE — unComfy. Flux runs on this machine at last, through ComfyUI, without ever opening ComfyUI. Text → Image, Image → Image and Inpaint, dark emerald accent, and the same shape as the Forge space: sidebar for modes, settings rail on the right, live progress on the result pane" },
      { type: '💡', text: "Why ComfyUI and not Forge: Forge's own bundled 4-bit unpacker (quick_4bits_ops.py) casts through a uint16 lookup table Metal has no kernel for, and Q8_0 needs about 32 GB. ComfyUI uses city96's implementation, which decodes 4-bit GGUF on Metal correctly. Forge keeps SDXL; Flux moves here" },
      { type: '✨', text: "Every picker is filled from ComfyUI's own /object_info, which is its description of what THIS install will accept — models, text encoders, VAEs, LoRAs, samplers, schedulers. Not one filename is hardcoded, and a missing node class costs one picker rather than the page" },
      { type: '✨', text: "You pick a FILE, not a loader. GGUF and safetensors are loaded by different nodes in ComfyUI; the page works that out and builds the right graph. The node graph is generated at send time and you never see it" },
      { type: '✨', text: "Live sampling progress and partially-denoised previews over ComfyUI's WebSocket, plus a real Interrupt that stops the GPU — the same two things that made the Forge page feel different from a cloud tab" },
      { type: '✨', text: "Architecture-aware defaults, per model. Selecting FLUX.2 klein distilled sets 4 steps at CFG 1 because it is step-distilled; selecting SDXL sets 30 at CFG 7. The negative prompt box disables itself at CFG 1 and says why, rather than silently doing nothing" },
      { type: '✨', text: "Advanced escape hatch: paste your own exported API workflow and we substitute prompt, seed, size and model into YOUR graph instead of ours. This page is not allowed to be a ceiling" },
      { type: '✨', text: "'Unload models' on the Backend tab — the honest version of a kill button. A browser cannot kill a process, but POST /free drops the loaded weights, which is what actually gives your memory back" },
      { type: '✨', text: "Mutual exclusion warning: if Forge and ComfyUI are both live, both pages say so. Two backends each holding a model in 16 GB of shared memory ends with one of them killed mid-render" },
      { type: '🐛', text: "dev:local no longer orphans the backend. It spawned with piped stdio, so when this launcher exited the Python child survived with no reader on its pipe and every write failed with BrokenPipeError — the error we spent three builds in v3.1.x blaming on the options endpoint. Now stdio:'inherit', and shutdown signals the whole process group with a SIGKILL fallback" },
      { type: '🐛', text: "Forge's Generate button is disabled until a checkpoint is chosen, and says so, instead of sending a render with no model and surfacing a 500" },
      { type: '💡', text: "fp8 is flagged on sight. Apple Silicon has no Float8 dtype, so an fp8 checkpoint fails the moment sampling starts — ComfyUI's own docs only offer fp8 builds of klein, which is a trap on this hardware. Errors are translated: fp8, out-of-memory, shape mismatch and a missing GGUF loader each get a sentence about what to actually do" },
      { type: '⚠️', text: "Not in this build: stripping the Flux module UI from the Forge page, auto-clearing modules on checkpoint switch, and VAE dropdowns for SD/SDXL. Those touch a page that currently works and deserve their own pass rather than being rushed in alongside a new space" },
    ],
  },
  {
    version: 'v3.1.2',
    date: 'Jul 29, 2026',
    changes: [
      { type: '🐛', text: "v3.1.1 BROKE EVERY CHECKPOINT and this reverts it. Putting forge_additional_modules into a generation's override_settings — even as an empty array — makes Forge reload weights mid-request, and the connection dies with BrokenPipeError in under a second. v3.0 worked precisely because it never sent that key on a render. It is gone from generation payloads entirely" },
      { type: '✨', text: "Modules are now applied ahead of the render and VERIFIED BY READING THEM BACK. The options endpoint often answers with a broken pipe while it loads weights, but the write usually lands anyway — so the honest test is what Forge reports afterwards, not the status code. It polls for up to a minute and says plainly whether the attachment took" },
      { type: '🐛', text: "The diagnostic no longer bolts Flux encoders onto whatever checkpoint happens to be loaded — it attaches modules only when the checkpoint under test actually needs them, and reports a failed attachment with the exact ls -lh command to check the paths" },
      { type: '💡', text: "Your build has no /sdapi/v1/sd-vae endpoint (it 404s), which is why the module dropdown reads 'none found'. That is expected on some A1111/Forge versions and is not an error — absolute paths via Attach Flux set are the supported route regardless" },
    ],
  },
  {
    version: 'v3.1.1',
    date: 'Jul 29, 2026',
    changes: [
      { type: '🐛', text: "THE REAL CAUSE, from a direct curl: POST /sdapi/v1/options dies with BrokenPipeError [Errno 32] because that call triggers a synchronous multi-gigabyte model reload and the connection drops before Forge answers. Not a proxy artifact — it failed the same way outside the app. Every version that attached modules through that endpoint was building on sand, and v3.1 compounded it by reading the failure as 'bad paths' and refusing to generate on a setup that was correct" },
      { type: '✨', text: "Modules now travel INSIDE the generation request as override_settings, which process_images applies before forge_model_reload() reads them — so they arrive in time, and the model load happens within a request that already has a ten-minute timeout. No separate blocking call exists any more" },
      { type: '🐛', text: "Sending an empty module list is now meaningful: any non-Flux render explicitly clears the attachment, so a server left poisoned by an earlier build heals itself on the next ordinary SDXL render rather than needing a curl" },
      { type: '✨', text: "VAE / text encoder picker is shown for EVERY checkpoint, not only Flux. Most SD and SDXL models bake a VAE in, but overriding one is normal — hiding the control made it look impossible" },
      { type: '✨', text: "Run diagnostic on the Backend tab: a one-step 256px test render using the exact checkpoint and modules the tab is set to. It reports backend reachability, checkpoint count, what modules Forge holds versus what the tab will send, and whether the render passed — turning 'it doesn't work' into a specific line of evidence in seconds instead of minutes" },
      { type: '✨', text: "Every Forge call now logs to the console under [forge] — request, checkpoint, module paths, status and errors — so a stuck setup leaves a trail" },
      { type: '💡', text: "A step-by-step Flux guide on the Backend tab, including the ls -lh command to prove each of the four files is real rather than a saved error page, and a plain statement of why Flux fails where SDXL works: the checkpoint is only the transformer" },
    ],
  },
  {
    version: 'v3.1',
    date: 'Jul 28, 2026',
    changes: [
      { type: '🐛', text: "FLUX WOULDN'T LOAD — 'You do not have CLIP state dict!'. A GGUF checkpoint contains ONLY the transformer: 776 transformer keys, zero VAE, no CLIP, no T5. Forge attaches those separately as forge_additional_modules, set through /sdapi/v1/options as absolute paths (and NOT accepted inside a txt2img override_settings block). The settings rail now has a 'VAE / text encoders' picker that does exactly that, adopts whatever you already selected in Forge's own UI, warns before you generate when a Flux checkpoint has none attached, and accepts a pasted absolute path when Forge reports no modules at all" },
      { type: '✨', text: "Forge errors are translated instead of dumped: the CLIP assertion becomes an instruction, an fp8 checkpoint on Apple Silicon is named as the fp8 problem it is, and an out-of-memory tells you what to shrink" },
      { type: '✨', text: 'Forge generation finally shows its work — the full loading overlay with step counts, a progress bar and Stop, and honest text while the model loads into memory (that first minute is not a hang). If Forge sends no live preview, the panel says what stage it is at rather than showing an empty box' },
      { type: '✨', text: 'Save prompt on the Forge tabs now saves the WHOLE recipe: negative prompt plus every parameter — checkpoint, sampler, scheduler, steps, CFG, size, seed, hires, LoRA stack and attached modules. Prompt cards show the key ones as chips, and Use restores the entire setup rather than just the words. Gallery entries carry the same detail in A1111 infotext format, so they round-trip through our own metadata parser' },
      { type: '✨', text: 'COMPARE gained two arenas. Image → Image runs one source image and one instruction through both engines side by side. Chat runs one question through both, streaming into two panes, with the parameters split black and teal — and only the ones that apply: model and reasoning effort on both sides, temperature on the xAI side ONLY, since GPT-5 and o-series reject a custom value. Tools and web search stay off so the reply is the model alone. Max tokens is shared, and each pane reports its own tokens and cost' },
      { type: '✨', text: 'npm run dev:local starts the backend and the UI together — skipping the launch if one is already running, finding it via FORGE_DIR or the usual folders, waiting for the API before Vite, and shutting it down cleanly on Ctrl-C. Kept out of plain `npm run dev` on purpose: model loads are slow and UI restarts should stay instant' },
      { type: '🐛', text: "SD 1.5 was generating two-headed dogs, and it was our fault: the default 1024x1024 is right for SDXL and wrong for a model trained at 512, which sees room for two subjects and grows a second body. Resolution, steps and CFG now follow the checkpoint's architecture — 512 for SD 1.5, 1024 for SDXL, and for Flux 1024 at CFG ~1 with no negative prompt" },
      { type: '🐛', text: "HOTFIX for a bug that broke every model: forge_additional_modules is a PERSISTENT server-side setting, and the auto-attach POSTed Flux's T5/CLIP/VAE paths globally — after which Forge tried to bolt them onto SDXL and everything else, breaking all checkpoints until cleared. Modules are now sent ONLY when the loaded checkpoint is Flux/SD3, actively CLEARED before any other architecture generates, silent auto-attach is removed (the rail's Attach button is the explicit path), and a rejected module path surfaces as an instruction to verify the files instead of a mystery failure" },
      { type: '🐛', text: "Flux modules, the LAST mile: the setup script pointed --vae-dir at your A1111 folder, and that flag REPLACES Forge's search path — so ae.safetensors copied into ~/forge/models/VAE was invisible no matter how many times anything rescanned. Forge loads modules by absolute path regardless, so the rail now has a one-click 'Attach Flux set' that composes all three paths from your Forge folder, and the app auto-attaches them on connect when a Flux checkpoint is loaded and nothing else is configured. Compare's three arenas also moved to the sidebar, matching every other space" },
      { type: '🐛', text: 'The Flux downloader hardened after a real run: the VAE now tries ungated mirrors before Black Forest Labs\' licence-gated repo (which returns a bare 401 to curl), and the model goes to YOUR configured checkpoint folder by reading start-forge.command rather than assuming Forge\'s own' },
    ],
  },
  {
    version: 'v3.0',
    date: 'Jul 28, 2026',
    changes: [
      { type: '✨', text: 'FORGE — local Stable Diffusion joins the studio. A fourth space in ember, running on your own machine through Stable Diffusion WebUI Forge: Text → Image, Image → Image, and true Inpainting, all terminating in the same Gallery as everything else. No key, no credits, no rate limits, no filters, works offline' },
      { type: '✨', text: 'The live denoising preview: Forge reports the partially-formed image every poll, so you watch it resolve step by step — and Interrupt genuinely stops the GPU rather than just closing our eyes. Neither cloud provider can do either' },
      { type: '✨', text: 'Real inpainting at last. Paint a mask with a proper brush (paint, erase, adjustable size) and everything outside it is preserved pixel-for-pixel — the thing GPT Image structurally cannot do, since its masks are only prompt guidance' },
      { type: '✨', text: 'LoRA stack: pick from your installed LoRAs, stack as many as you like, each with a −5…5 weight slider (the shaded band marks the typical range; double-click resets to 1.0). Trigger words are surfaced from LoRA metadata when present. Held as structured data and only composed into <lora:…> syntax at send time — so Gallery cards show real chips, redo restores slider positions, and pasting a prompt with tags parses them back INTO the stack' },
      { type: '✨', text: 'Presets are PER CHECKPOINT, not global — 30 steps at CFG 7 suits SDXL and is flatly wrong for a Lightning model wanting 6 steps at CFG 1.5. Draft/Balanced/Quality are saved baselines you re-baseline from whatever is on screen, with few-step architectures detected by name until you do' },
      { type: '✨', text: 'Nothing about your models is hardcoded. Checkpoints, LoRAs, embeddings, samplers, schedulers, upscalers and VAEs are all read from the backend, so an install with four hundred LoRAs and one with none both work unchanged. Every catalog call fails soft — a missing endpoint costs you one picker, not the page, and the Backend tab names which ones your build did not answer' },
      { type: '✨', text: 'Backend page: connection state, what Forge can see, a rescan that picks up new files without a restart, and a launch-config helper that assembles the command from folders YOU type — the app never reads your disk. Plus setup-forge.command, which clones Forge from upstream and can reuse your existing A1111 model folders' },
      { type: '🐛', text: 'VIDEO ENTRIES LOST THEIR CLIPS — the deepest storage bug in the project. Eviction past the 50-entry history cap deleted out:<id> for every entry, but images survive that via their permanent 640px preview while video had NO permanent tier: the blob was the only copy, and the CDN link it came from expired long ago. Video blobs are now exempt from eviction. My v2.9.10 frame-capture fix made the loss visible by filling the image tiers, so the lightbox silently served a still where a clip should have been' },
      { type: '🐛', text: 'The lightbox no longer passes a still frame off as a video — for video entries it asks for the CLIP specifically, and says plainly when only the archived frame remains' },
      { type: '🐛', text: 'Sora clips were never persisted at all: the video branch required an http:// URL and OpenAI returns a data URI, so nothing was written. Both providers now store properly' },
      { type: '✨', text: 'Repair videos (Gallery): drop the .mp4 files you still have and they are matched back to the entries that lost them — by id in the filename, then by timestamp — with every pair reviewable and overridable before anything is written' },
      { type: '🎨', text: 'The API Console accepts any absolute path and works without a key, so it can now be pointed at Forge (/sdapi/v1/…) as well as either cloud provider' },
    ],
  },
  {
    version: 'v2.9.10',
    date: 'Jul 27, 2026',
    changes: [
      { type: '🐛', text: "REF → VIDEO THUMBNAILS, actually solved — by copying the code that always worked. The sidebar captures frames from a video element MOUNTED IN THE DOM that has decoded frames; every page-side attempt used a DETACHED element waiting on 'loadeddata', an event Safari never fires for detached video. So capture silently timed out every single time. There is now one shared capture util used everywhere: it buffers the clip as a blob (same-origin, cannot taint the canvas), attaches the element to the document, tries BOTH a seek and a brief play() to force a decode, and draws on timeout rather than giving up" },
      { type: '🐛', text: 'REF → VIDEO REDO: the effect that receives restored sources listed only the singular image in its dependency array, so when redo handed over the full set — leaving the singular empty — React never re-ran it and no source ever reached a pane. Deps now include the set. Ancient entries with nothing stored fall back to the single source, then the output frame' },
      { type: '🐛', text: 'Image → Video was archiving its SOURCE IMAGE as the gallery card art, and Text → Video / Video Edit archived nothing at all. All four video tabs now capture a real frame at generation time' },
    ],
  },
  {
    version: 'v2.9.9',
    date: 'Jul 26, 2026',
    changes: [
      { type: '🐛', text: "Ref → Video, the ACTUAL two lines: (1) Gallery redo builds a stub from the archive, and stubFromRecord only gave an inputImageUrls array to multi-image entries — r2v stubs carried undefined, so the per-source restore never ran. Now both modes get the array, with the single-source fallback for older entries. (2) Frame capture was handed the RAW CDN URL — cross-origin, so toDataURL() threw on a tainted canvas and silently returned nothing; capture now goes through the same-origin proxy. Belt-and-braces: a video entry can no longer use its source image as card art at all — an empty placeholder heals from the sidebar instead of confidently showing the wrong image" },
      { type: '🐛', text: 'Compare\'s history sidebar is quiet now — it only ever showed generations from elsewhere, which is noise on a head-to-head screen. Saved prompts stay' },
      { type: '🎨', text: 'The GPT Welcome screen gets its bloom: a soft teal radial glow behind the hero, cousin to the Grok aurora — and its taglines now rotate in place every few seconds instead of only changing on re-entry' },
      { type: '✨', text: 'Spend parity: an xAI all-time ledger now accumulates alongside the GPT one, and BOTH account tabs show the full picture — each provider\'s session, combined session, and both all-time totals' },
      { type: '💡', text: 'The GPT space finally has tips: a laymen-first walkthrough on the Code tab (open by default — use a starter, fill the brackets, save as .html, double-click), plus collapsible how-it-works cards on Chat, Text → Image, Image Edit, and Sora Video' },
    ],
  },
  {
    version: 'v2.9.8',
    date: 'Jul 26, 2026',
    changes: [
      { type: '🐛', text: "THE WHOLE v1 LINE AND MOST OF 0.x WERE INVISIBLE — not deleted, hidden. The v2.9.6 collapse only gave a caret to versions matching a two-part '.0' pattern, which excluded 'v1.0.0', and never treated inception as a line anchor. Every build is present again: the log now groups by major line and each line is guaranteed exactly one anchor carrying its remainder" },
      { type: '🐛', text: 'Ref → Video thumbnails, found at last: in addEntry, a VIDEO output that also had an image input fell into the image-input branch and was thumbnailed from its SOURCE. No amount of frame capture could win because that branch ran first. A captured frame now takes precedence for any non-image output — which fixes Image → Video and Capture → Extend cards too' },
      { type: '🐛', text: 'Ref → Video redo restores all three references again: r2v entries never declared inputImageUrls, so the indexed per-source lookup found nothing. Entries now carry the full array, and redo falls back to the single stored source for anything generated before this build' },
      { type: '🐛', text: 'History and saved-prompt sidebars are now correct per tab: each GPT tab shows only its own modes (Text → Image, Image Edit, Sora), and welcome screens in both spaces show empty sidebars instead of inheriting whatever page sat behind the overlay' },
      { type: '✨', text: 'Starter prompts added to the GPT Code tab — budgeting tool, project schedule, frontend UI, code review, and debugging. Written for how Codex responds: explicit spec, stated definition of done, and an instruction to ask before assuming' },
      { type: '🎨', text: 'Release archives now carry their version in both the filename and the folder inside' },
    ],
  },
  {
    version: 'v2.9.7',
    date: 'Jul 26, 2026',
    changes: [
      { type: '✨', text: 'GPT STUDIO WELCOME: the GPT space gets its own front door — teal hero, its own taglines (no aurora, no Grok), quick tiles for every GPT tab, import/export, and a collage built ONLY from GPT-stamped archive entries' },
      { type: '🐛', text: 'GPT generate tabs no longer unmount when you navigate away — they use the same display-toggle mount as the xAI tabs, so an in-flight Sora render or image job survives a detour and is still there when you come back' },
      { type: '✨', text: 'Sora instrumentation: every call (create, each poll, content fetch) now logs to the console with the full status object, and when OpenAI sends no progress figure the UI reports elapsed seconds and poll count instead of an animation with nothing behind it' },
      { type: '✨', text: 'Sora duration is a snapping slider across 4 / 8 / 12 / 16 / 20s, defaulting to 4s. Pricing confirmed at ~$0.10/s, so video spend is now RECORDED rather than zeroed' },
      { type: '✨', text: 'Session spend is now per-provider: each space shows its own running total, Compare shows both, and the reset clears whichever space you are standing in. Both account tabs show xAI / GPT / combined' },
      { type: '🎨', text: "Retired the Prepaid chip — xAI's Management API can't expose promotional credit, so it was a permanently empty field pretending to be data" },
      { type: '🐛', text: 'GPT chat and Code empty states show the selected model again, and the config panel shows real per-million prices — the catalog was mapping to a field name the panes never read' },
      { type: '🎨', text: 'GPT generate panes and Compare now span the full content width, matching the Grok tabs' },
      { type: '✨', text: 'GPT Chat and GPT Code now carry DIFFERENT preset families — conversation presets (Advice, Research, Writing, Explain, Concise) for Chat, and Codex ones (Engineer, Reviewer, Debugger, Architect, Refactor, Concise) for Code, instead of the same engineering set on both' },
    ],
  },
  {
    version: 'v2.9.6',
    date: 'Jul 26, 2026',
    changes: [
      { type: '🐛', text: "Compare was sending 'grok-imagine-image-speed' — a model id I invented rather than read. The real fast model is 'grok-imagine-image'; Compare now builds its menu from the app's own IMAGE_MODELS catalog so it can never drift again" },
      { type: '✨', text: 'GPT Code tab joins Chat in the GPT sidebar — live-curated Codex models (5.3 → 5.1 mini) with their own system-prompt presets written for how GPT actually behaves: Engineer, Reviewer, Debugger, Architect, Concise' },
      { type: '🎨', text: 'A Code tile joins the Grok Welcome screen' },
      { type: '🎨', text: 'The progress animation now sits ON the result pane for every generate tab — over the empty state, or over your last result — instead of floating in a separate card below' },
      { type: '🎨', text: 'Compare opens on a proper landing: a large xAI-vs-GPT emblem and intro that shrinks smoothly into a slim strip the first time you generate. Both empty panes now wear their provider mark' },
      { type: '🐛', text: 'Ref → Video, fixed at the source this time: the video\'s own first frame is captured at generation and written straight into the entry, so Gallery cards can never fall back to reference image 1. Redo now restores ALL THREE references (the mode was falling through to the single-image path, which is why it dropped one image into whatever pane was free)' },
      { type: '🐛', text: 'Prompts saved on Compare now file under their own mode instead of leaking onto the Grok Welcome screen' },
      { type: '🐛', text: 'THE PHANTOM 500, SOLVED: it was never OpenAI failing. Node pools TLS sockets for keep-alive; upstreams close idle ones on their own schedule; a request sent over an already-dead pooled socket dies with "socket hang up" before any response exists, and Vite reports that as a bare 500. Keep-alive pooling is now disabled across every proxy target, which explains and fixes both the Sora poll failures and the 1-in-5 image failures. Retries now also cover thrown network errors (a dropped socket rejects the fetch outright, so status-only retries never saw it), and Pro-only resolutions are blocked on sora-2' },
      { type: '🎨', text: 'Release notes collapse: current build, each major line, and inception show by default; carets reveal every build in between' },
    ],
  },
  {
    version: 'v2.9.5',
    date: 'Jul 26, 2026',
    changes: [
      { type: '✨', text: 'COMPARE: a third space where one prompt goes to both providers at once. xAI controls sit left in house black, OpenAI right in teal, and a single split black/teal button fires both simultaneously — each pane resolves the moment its own provider answers. Both results archive with their stamps. Topbar reads xAI vs. GPT' },
      { type: '✨', text: 'SORA VIDEO in the GPT space: text → video, or drop a reference image for image → video. Model, size and duration (4–20s) are configurable, with live render progress, a working cancel, and auto-download. Built on OpenAI\'s documented job-and-poll flow (POST /videos → GET /videos/{id} → /content)' },
      { type: '⚠️', text: 'Honest note on Sora: OpenAI has DEPRECATED the Sora 2 models and Videos API with shutdown announced for Sep 24, 2026. The tab works today and says so in-app. Per-second pricing is an unverified third-party estimate, so spend records $0' },
      { type: '🐛', text: 'Redo from the GPT sidebar was landing on Grok tabs — history routing was reading the mode and ignoring the provider. GPT records now redo inside the GPT space, and every send-to button is space-aware: xAI-only sends vanish in the GPT space, where i2i becomes "use as GPT edit source"' },
      { type: '🐛', text: 'Redo GPT on an image-sourced generation (i2i, multi, r2v, video edit) now lands on Image Edit with the source image carried across, instead of dumping the prompt into Text → Image' },
      { type: '✨', text: 'Save prompt buttons added to GPT Text → Image, Image Edit, Sora Video and Compare' },
      { type: '🐛', text: 'Intermittent 500s on quality:high — that is OpenAI\'s server failing under long renders, not a timeout on our side. Added one automatic retry, a plain-English explanation when it still fails, and 10-minute proxy timeouts so long renders are never severed locally' },
      { type: '🎨', text: 'Topbar tabs are wider and bolder, and "Grok" reads "xAI" on the tab (branding elsewhere unchanged)' },
    ],
  },
  {
    version: 'v2.9',
    date: 'Jul 25, 2026',
    changes: [
      { type: '🎨', text: 'The GPT space stops cosplaying as Grok: topbar reads GPT Studio / v2.9 (no aurora — that codename belongs to the xAI side), and every "Grok" string in chat, the composer footer, the system-prompt placeholder and the empty state now follows the provider' },
      { type: '🐛', text: 'Temperature is GONE from the GPT config panel — GPT-5 and o-series reject custom values, so offering the slider was a lie. Never sent for OpenAI' },
      { type: '✨', text: 'Image Studio splits into Text → Image and Image Edit, mirroring the Grok tabs. Same model family, different endpoints: /images/generations vs /images/edits (which requires a source)' },
      { type: '✨', text: 'GPT image requests now show the full loading overlay with a working Cancel that truly aborts the in-flight request. Plus auto-cancel: when a generation fails, the rest of that mode\'s queue is dropped instead of replaying a systemic error at full price' },
      { type: '✨', text: 'Live token counter in the chat composer — exact o200k count of your draft, updating as you type, local and free' },
      { type: '✨', text: 'Spend ledger in GPT Account: session and all-time chat totals, accumulated from each reply\'s usage object. Honest limit — OpenAI gives a normal project key no balance endpoint, so this is our tally, not your account balance' },
      { type: '🐛', text: 'Prompt library: the action row wraps, so ⤴ Ver no longer pushes Delete off the edge' },
      { type: '🐛', text: 'The prompt library now renders in BOTH spaces — saving a prompt from GPT chat had been sending it somewhere invisible' },
      { type: '✨', text: 'Gallery cards gained a redo pair: ↻ Redo 𝕏 restores the prompt and sources to its origin tab, ↻ Redo GPT sends the prompt across to the GPT Image Studio' },
    ],
  },
  {
    version: 'v2.8',
    date: 'Jul 25, 2026',
    changes: [
      { type: '✨', text: 'THE GPT SPACE: folder tabs in the topbar switch between Grok Studio and a full OpenAI workspace — a fade-through transition and a teal re-theme make it unmistakably somewhere else. First click asks for your key once (browser-only storage, same local-first deal); every return to Grok lands on the Welcome screen' },
      { type: '✨', text: 'GPT Chat: streams GPT-5.6 (Sol/Terra/Luna) and o-series models with reasoning effort, per-reply token usage and cost, and a model list CURATED LIVE from your own /v1/models response — the app stays current when OpenAI ships new models' },
      { type: '✨', text: 'GPT Image Studio: generation plus guided regional editing (drop a source image and the prompt edits it). Arbitrary sizes divisible by 16 (ratio 1:3–3:1), quality tiers, auto-download with stamped metadata. Honest copy: GPT edits are guidance-based regeneration, not pixel-exact inpainting — and per-image pricing is unverified, so spend records $0 until it is' },
      { type: '✨', text: '✦ SEMANTIC SEARCH in the shared Gallery: toggle the ✦ and describe what you remember — results rank by MEANING via embeddings. Indexing an entire archive costs about half a cent, one time; each search costs a millionth of a dollar; vectors cache forever in IndexedDB' },
      { type: '✨', text: 'Tokenizer in the GPT Account tab: exact o200k token counts computed locally (free, offline), with per-model cost estimates and honest caveats about reasoning tokens and conversation re-sending. Plus a second API Console aimed at api.openai.com — run the /v1/models check from inside the UI' },
      { type: '🎨', text: 'One Gallery, one Release Notes: both spaces terminate here. GPT generations wear their provider badge; each space\'s sidebars only show its own history' },
      { type: '🎨', text: '"Empty space is potential, son." joins the Welcome rotation, as commanded' },
    ],
  },
  {
    version: 'v2.7',
    date: 'Jul 25, 2026',
    changes: [
      { type: '✨', text: 'Gallery is alive: ← → arrow keys, on-screen carets, and swipe gestures move between entries while a card (or full view) is open, and wall cards lift on hover. The wall now claims every column the window allows and the tools column widened — empty space is potential' },
      { type: '✨', text: 'Gallery card details gained third-slot sends: ◼◼ Multi 3 and ◼▶ Ref 3 (card details only, by design)' },
      { type: '🐛', text: 'Ref → Video Gallery thumbnails fixed at the true root: entries were BORN with the source preview as their thumbnail, so frame capture never engaged. New entries start blank and capture the generation\'s frame; existing sidebar entries heal with a one-time capture pass' },
      { type: '🎨', text: 'Welcome collage breathes: every few seconds one tile quietly swaps for a different archived thumbnail with a soft ripple. Projects is now reachable straight from the Welcome screen' },
      { type: '🎨', text: 'Source panes: the ENTIRE pane accepts drops (header included) and empty panes are taller — no more aiming at an inner zone. Aspect-reactive sizing unchanged' },
      { type: '🎨', text: 'Duration sliders on the video tabs are longer with 5s / 10s / 15s tick marks' },
    ],
  },
  {
    version: 'v2.6',
    date: 'Jul 24, 2026',
    changes: [
      { type: '✨', text: 'Projects — first pass: workspaces with a goal, a notepad, pinned prompts (with their versions), and pinned generations. Pin from any Gallery card via the new ▣ Projects chips; everything references your library and archive, so nothing is ever duplicated and deleting a project never deletes work. Lives in the Generate section' },
      { type: '✨', text: 'Prompt versioning (manual): ⤴ Ver on any prompt card saves an edited copy as the next version. Cards show their newest version with a v-badge; expanding reveals the full history (v3 · v2 · v1) with any version selectable for Use / Copy / Edit / Delete' },
      { type: '🎨', text: 'Generating no longer blanks the results pane — your last results stay visible under a subtle progress veil until the new ones land' },
      { type: '✨', text: 'Gallery card details are editable: prompt AND date (ingested files often carry the wrong timestamp — fixing the date re-slots the card correctly). SD ingests now capture the FULL deets: negative prompt and the complete settings block (steps, sampler, CFG, seed…), displayed on the card' },
      { type: '🎨', text: 'Collections redesigned as wrapping 3:4 cards in a wider tools column — no more single-row sprawl' },
      { type: '🐛', text: 'Multi-Image results pane now has its +R1/+R2 buttons (the handler was never wired to that tab)' },
      { type: '🎨', text: 'Six more welcome greetings join the rotation' },
    ],
  },
  {
    version: 'v2.5',
    date: 'Jul 24, 2026',
    changes: [
      { type: '✨', text: 'Every downloaded image now carries its full generation record inside the file (PNG iTXt / JPEG COM): prompt, model, settings, provider, timestamp. Files round-trip back into the Gallery years later with everything intact — screenshots and chat-app re-uploads strip metadata, that\'s physics' },
      { type: '✨', text: 'Add Pre-Populated Entry (replaces Match Thumbnail): bulk-drop images and their embedded metadata becomes the Gallery entry — Grok Studio files round-trip completely; Stable Diffusion "parameters", ComfyUI workflows, JPEG comments, and Midjourney (best-effort) are sniffed. Entries slot in by embedded timestamp' },
      { type: '✨', text: 'Collections: create them in the Gallery aside, drag any card onto a collection to file it, toggle membership from the card detail, click to filter. A card can live in many collections; deleting a collection never deletes cards' },
      { type: '✨', text: 'Gallery filter row expanded: sort · date · mode · collection · provider, on their own row' },
      { type: '🔌', text: 'Provider-neutral posture: every archive record now declares its origin (xai / stable-diffusion / midjourney / external / …) with neutral text badges on cards — the seam future GPT/Gemini integrations plug into' },
      { type: '🎨', text: 'Gallery moved to the top of the Account section' },
      { type: '🐛', text: 'Result-pane overlays gained +R1/+R2 (Reference → Video slots) and now wrap gracefully; sidebar send rows wrap onto a second line instead of cramming' },
      { type: '🐛', text: 'Perf at 2300+ generations: archive loads in chunks of 250 instead of one giant read, and the maintenance panel reuses the Gallery\'s already-loaded records instead of re-reading the entire archive on every visit' },
    ],
  },
  {
    version: 'v2.4',
    date: 'Jul 13, 2026',
    changes: [
      { type: '🐛', text: 'Welcome buttons un-buried: the collage\'s fade layer was painting over them (they stayed clickable via pointer-events). Collage now runs 19 thumbnails across top and bottom (38 total) at higher opacity with a softer center fade' },
      { type: '✨', text: 'Prompt cards reorder by drag-and-drop — grab any card and drop it where it belongs (the cramped ⬆⬇ buttons are gone). Order persists' },
      { type: '✨', text: 'Reference → Video is a first-class citizen: ◼▶¹/◼▶² send buttons on sidebar image rows, video last-frames, and Gallery cards target its reference slots directly; its panes now use the reactive aspect-conforming grid from v2.1' },
      { type: '🐛', text: 'Ref → Video entries were never recognized as videos (missing from the video-type checks), so frame capture never ran and the Gallery showed source 1\'s thumbnail. Fixed — thumbnails now come from the generation itself. Pre-existing entries update the first time they\'re seen in the sidebar' },
      { type: '🎨', text: 'Sidebar download button retired to make room for the new sends — ↓ Download now lives in the Gallery card detail (best surviving copy: full-res, preview, or stored clip)' },
      { type: '✨', text: 'README.txt ships in the zip: explicit first-time macOS setup (Terminal, Homebrew, Node, npm, the port-5173 data rule, troubleshooting)' },
    ],
  },
  {
    version: 'v2.3',
    date: 'Jul 13, 2026',
    changes: [
      { type: '🐛', text: 'Multi-image redo restores ALL sources permanently: each source now gets its own archive-class 640px preview (prev-in:<id>:<n>) that survives the 50-entry full-res cap, and restore falls back per-source. Entries evicted before this build can only recover source 1 — that data was already deleted' },
      { type: '🎨', text: 'Aspect ratio dropdowns show a shape swatch beside every option (and on the chip itself) — a tall box for 2:3, a wide one for 16:9, a dashed square for auto' },
      { type: '🎨', text: 'Welcome screen reimagined: the cards are retired, replaced by a faded collage of your own gallery thumbnails behind the hero — the archive as ambience — plus six new rotating greetings' },
      { type: '✨', text: 'Saved prompt cards can be reordered with ⬆⬇ (per mode, persistent; hidden while searching)' },
      { type: '✨', text: 'Gallery Maintenance lives inside the Gallery now — both tools sit to the right of the grid and refresh the wall in place on success; the separate tab is gone' },
      { type: '🐛', text: 'Image cost display now reacts to the selected model: Quality $0.05/image (verified live — 500,000,000 ticks), Speed $0.02. Note per xAI\'s pricing surface, price is per model, not per resolution — 1K and 2K cost the same, now echoed in the label' },
    ],
  },
  {
    version: 'v2.2.3',
    date: 'Jul 12, 2026',
    changes: [
      { type: '🐛', text: 'Gallery Redo (and repeat send-to) fixed for good: every generation tab kept a "last consumed image" guard that never reset, so once an image had been sent to a pane ONCE, any later injection of that same image — e.g. a Gallery redo resolving the identical stored file — was silently ignored. Guards now reset between injections while keeping their StrictMode double-fire protection' },
    ],
  },
  {
    version: 'v2.2.2',
    date: 'Jul 12, 2026',
    changes: [
      { type: '🐛', text: 'Gallery thumbnails vanished under any date pick or "Oldest first": hydration only ever loaded the newest 60 of the RAW archive, so filters that surfaced other records rendered permanent placeholders — including fresh generations and freshly matched thumbnails. Hydration now targets exactly the filtered slice on screen' },
      { type: '🐛', text: 'Cards no longer downgrade to blank on scroll-out when no small thumbnail exists to fall back to' },
    ],
  },
  {
    version: 'v2.2.1',
    date: 'Jul 12, 2026',
    changes: [
      { type: '✨', text: 'Add Entry pane has a prompt field — set it before dropping and it\'s stamped onto every file in that drop (single or bulk); leave blank to add prompts later via ✎' },
      { type: '🐛', text: '"Already has a thumbnail" mismatch addressed from three sides: the matcher now treats corrupt/truncated thumbnails as missing, an Overwrite checkbox lets you force-replace the nearest entry\'s image, and Gallery cards self-heal — a blank card now reads its thumbnail straight from the archive when scrolled into view' },
      { type: '🎨', text: 'Match Thumbnail is now Gallery Maintenance, seated between Gallery and Files in the sidebar' },
      { type: '✨', text: 'Each generation tab shows a ⧗ badge beside its submit button when it has jobs in the queue' },
    ],
  },
  {
    version: 'v2.2',
    date: 'Jul 12, 2026',
    changes: [
      { type: '🐛', text: 'Gallery is now crash-proof: an error boundary catches any failure (the suspected cause of "date filter navigates off the UI"), shows the actual error message inline, and offers a one-click ↺ Reset instead of a dead app — if it fires, the message it shows is exactly what to report' },
      { type: '✨', text: 'Gallery date options update live as new generations land, and the archive reloads when queue jobs finish while the tab is open' },
      { type: '🐛', text: 'Gallery Redo fallback: when a record has no stored source (imports, external, pre-preview-tier entries), the OUTPUT image is seeded into the source pane instead of leaving it empty' },
      { type: '✨', text: 'Prompt cards have both buttons again: ↑ Use (sends to the current tab\'s input) and ⎘ Copy (clipboard)' },
      { type: '🎨', text: 'Queue chip turns red, reads "⚠ generation failed", and bounces when a job errors — failures now rethrow from every generation page so the queue can see them' },
      { type: '✨', text: 'Code tab ships with three starter prompt cards — budgeting tool, project schedule, frontend UI — written as fill-in-the-[BRACKETS] vibe-coding templates' },
      { type: '✨', text: 'External Gallery entries wear a small 𝕏 badge on their thumbnail corner' },
      { type: '✨', text: 'API Console on the Account page: read-only GET requests (dropdown of /v1/models, language-models, image-generation-models, api-key, files — plus any custom /v1 path) with pretty-printed responses, so you can verify live models and pricing straight from the source' },
      { type: '🐛', text: 'Gallery date-filter crash found and fixed — the error boundary caught it on first contact: dayKey was declared below the filter pipeline that called it (temporal dead zone), and only executed when a date was actually selected. Declarations hoisted' },
      { type: '🔌', text: 'Verified via the API Console: grok-imagine-image-quality-20260403 / -latest / image-pro are aliases of the existing Imagine Quality model (same engine, $0.05/image) — annotated in the picker rather than listed as duplicates' },
    ],
  },
  {
    version: 'v2.1',
    date: 'Jul 11, 2026',
    changes: [
      { type: '✨', text: 'Interact section: Chat and Code are now separate tabs with independent conversations and configs — Chat carries Grok 4.20 / 4.3, Code carries Grok 4.5 / Grok Build (same chat-completions endpoint, different defaults). Also fixed a stale default that pointed Chat at the retired grok-3-mini' },
      { type: '✨', text: 'Add Entry pane (below Match Thumbnail): bulk-drop generations made on grok.com or the Grok app — images become i2i entries, MP4s become i2v entries with the clip stored locally — cataloged by timestamp with full card functionality. Add prompts later via the new ✎ editor in any Gallery card' },
      { type: '✨', text: 'Match Thumbnail now supports bulk drops with a per-file result list' },
      { type: '✨', text: 'Dual send-to-multi everywhere: every ◼◼ button is now a pair targeting Source 1 or Source 2 directly' },
      { type: '🎨', text: 'Multi-Image sources: reactive side-by-side grid — each pane\'s height follows its image\'s aspect ratio instead of a cramped fixed strip' },
      { type: '🐛', text: 'Gallery date filter rebuilt at day granularity (one option per day with entries) with a timestamp sanity guard' },
      { type: '🎨', text: 'Prompt cards: "Use prompt" is now "⎘ Copy prompt" (clipboard, with ✓ confirmation)' },
      { type: '🎨', text: 'Release notes now carry real per-version dates (pre-v1.7 dates are best-effort reconstructions)' },
    ],
  },
  {
    version: 'v2.0',
    date: 'Jul 10, 2026',
    changes: [
      { type: '✨', text: 'Generation queue: submit from any tab and keep working — jobs line up and run one at a time. The topbar chip (◌ N) shows what\'s running and queued; pending jobs can be removed with ✕. Near-zero overhead: the queue holds tiny job descriptors, nothing heavy' },
      { type: '🎨', text: 'Gallery hardened for 500+ archives: a month filter joins mode/sort, changing any filter resets pagination (no giant stale renders), and cards now RELEASE their 640px preview when scrolled far off-screen and re-load it on return — long scrolls no longer accumulate memory' },
      { type: '✨', text: 'New Match Thumbnail tab (replaces Repair Thumbnail, which fulfilled its purpose): drop a downloaded generation image and it attaches to its blank Gallery card by timestamp — filename Date.now() or file date, ±5 min, nearest thumbnail-less entry wins. Clear "found / not found / already has one" responses' },
      { type: '🎨', text: 'Welcome 2.0: breathing aurora glow, gradient wordmark with a slow sheen, hover-lift cards, and a rotating not-too-serious greeting that cycles every few seconds' },
    ],
  },
  {
    version: 'v1.9.9',
    date: 'Jul 10, 2026',
    changes: [
      { type: '✨', text: 'Gallery cards now send anywhere: the detail view has the full sidebar button set — ✦ Edit, ▶ Animate, ◼◼ Multi, ▶◼ Capture (videos), and ↻ Redo — pulling the prompt and source image(s) through the same tiered pipeline, including all sources for multi-image redos' },
      { type: '✨', text: 'JSON imports now populate the Gallery archive only — the history sidebar is your live working set and is no longer flooded (imports used to push current work past the 50-entry cap, evicting its full-res images)' },
      { type: '🐛', text: 'Gallery tally corrected: it now reports how many cards are actually rendered vs. matching, plus the archive total when filters are active' },
      { type: '🐛', text: 'History-entry routing fixed: video-edit redos open the Video Edit tab (not i2v), and capture entries no longer route to a nonexistent page' },
      { type: '✨', text: 'Clicking the version number in the topbar opens Release Notes' },
      { type: '🔌', text: 'Credit widget: relabeled "Prepaid" with an explanatory tooltip — re-verified against xAI\'s Management API docs: only the prepaid balance is exposed; promotional/free credits remain console-only with no endpoint' },
    ],
  },
  {
    version: 'v1.9.8',
    date: 'Jul 9, 2026',
    changes: [
      { type: '🐛', text: 'History sidebar no longer loses cards: the localStorage save could hit the browser quota (large legacy thumbnails were saved raw) and its last-resort fallback DELETED the entire saved history — surfacing as "cards vanish after ~an hour" on the next reload. localStorage now stores tiny metadata only (~1KB/entry, quota-proof), thumbnails re-attach from IndexedDB on startup, and nothing ever deletes the key' },
      { type: '🐛', text: 'Gallery sharpness: cards now upgrade to the 640px preview when scrolled into view (and only then), and new archive thumbnails are stored at 480px for Retina displays. Entries from before the preview tier keep their original quality' },
      { type: '✨', text: 'Saved prompt cards can now be edited in place — ✎ Edit opens the full text plus an optional title; titled cards show their name in the list, and search matches titles too' },
      { type: '🎨', text: 'Utility tab icons modernized to match the geometric style: ◐ Billing, ≡ Release Notes, ▦ Gallery, ▤ Files, ❖ Repair' },
      { type: '🔌', text: 'Note: 2K defaults and Grok 4.5 shipped in v1.9.7 and are unchanged here — if you don\'t see them, the topbar version will read v1.9.7 or older, meaning a stale extraction or cached dev server' },
    ],
  },
  {
    version: 'v1.9.7',
    date: 'Jul 9, 2026',
    changes: [
      { type: '✨', text: 'New 640px preview tier: every image generation keeps a permanent mid-size copy alongside the archive, so send-to, redo, and the lightbox stay usable even after the full-resolution copy ages out of the 50-entry cap' },
      { type: '🐛', text: 'Send-to / redo / animate buttons no longer silently fail on older or imported entries — every image load now walks a fallback chain (full-res → 640px preview → in-memory → thumbnail) and delivers the best copy that still exists' },
      { type: '🐛', text: 'Import → Gallery race fixed: the Gallery now refreshes only after archive writes complete (imports were racing IndexedDB and sometimes never appeared). Archiving is chunked for large files' },
      { type: '✨', text: 'Gallery: newest-first by default regardless of import order, with a Newest/Oldest sort control, duplicate-proof loading, and a ↺ refresh button' },
      { type: '🎨', text: 'Lightbox honesty: viewing an entry whose full resolution is gone now says "archived preview" instead of silently showing a small render' },
      { type: '✨', text: 'All image tabs (t2i / i2i / multi) now default to 2K resolution' },
      { type: '🔌', text: 'Grok 4.5 added to Chat (released on the xAI API today): smartest xAI model, $2/$6 per 1M, configurable reasoning effort' },
    ],
  },
  {
    version: 'v1.9.6',
    date: 'Jul 8, 2026',
    changes: [
      { type: '✨', text: 'New Gallery tab: every generation\'s prompt, settings, and preview is archived permanently in IndexedDB (a few KB each) — searchable, filterable by mode, loaded in pages of 60, and mounted only while open so it stays light. Click any card to see the full prompt, copy it, or jump to that tab with it pre-filled' },
      { type: '✨', text: 'Archive survives history clears and sidebar removals — full-resolution images still cap at the newest 50, but prompts and thumbnails are forever (Gallery has its own delete / wipe controls)' },
      { type: '🎨', text: 'History sidebar now shows the 10 most recent per tab, with a pointer to the Gallery for everything older' },
      { type: '🐛', text: 'Multi-Image redo and welcome cards now restore ALL source images (each source is stored individually) instead of only the first' },
      { type: '✨', text: 'Per-tab history: each generation tab\'s sidebar shows only its own results (t2i, i2i, multi, t2v, i2v+extends, ref, edit, capture); the utility tabs aggregate everything' },
      { type: '🎨', text: 'Auto-backup every 10 generations removed — everything persists locally in IndexedDB now. Manual export buttons remain' },
      { type: '🐛', text: 'Imports now reach the Gallery: entries already in the sidebar from pre-archive sessions were skipped as duplicates and never archived. The app now backfills archive records on startup and on every import' },
      { type: '✨', text: 'Import button added to the Gallery header; the archive auto-refreshes when an import lands' },
      { type: '🔌', text: 'The app now requests persistent storage from the browser (navigator.storage.persist) to protect the local archive from automatic eviction' },
    ],
  },
  {
    version: 'v1.9.5',
    date: 'Jul 8, 2026',
    changes: [
      { type: '🐛', text: 'Welcome cards: rebuilt as a transform-driven marquee — auto-drifts right-to-left from the newest card, scrubs with wheel/trackpad/drag, and horizontal gestures can no longer trigger browser back-navigation. Native overflow scrolling is out of the picture entirely' },
      { type: '🐛', text: 'Multi-image generations now auto-download: one image saves directly, batches save as a single .zip (browsers only allow one download per gesture — that\'s why only the first image ever appeared)' },
      { type: '✨', text: 'Multi-Image Edit: results auto-download too, and the results pane now has the full button set — ✦ Edit, ▶ Animate, + Source (feed a result back in as a source), and ↓' },
      { type: '🎨', text: 'Result panes redesigned: images render at their natural aspect ratio — no more black letterbox crush — and every result opens fullscreen on click (videos via the ⛶ button)' },
      { type: '🐛', text: 'History download button works again: it now pulls the full-resolution image (or locally saved video) from IndexedDB instead of the emptied in-memory copy' },
      { type: '✨', text: 'Video history persists: clips are saved locally to IndexedDB at generation time, so thumbnails, lightbox, and downloads keep working after xAI\'s ~30-minute URL expiry' },
      { type: '🐛', text: 'Text → Video generations now appear in the video history sidebar and route to the right tab from welcome cards (they were filtered out entirely)' },
      { type: '🔌', text: 'Added grok-imagine-video-1.5-preview (released in preview this week) to the video model picker' },
    ],
  },
  {
    version: 'v1.9.4',
    date: 'Jul 7, 2026',
    changes: [
      { type: '🐛', text: 'Welcome gallery scrolls at last — the real cause was the 1fr grid column lacking min-width:0, so a wide card row blew the whole column past the viewport. Fixed; horizontal swipes no longer fall through to browser navigation' },
      { type: '✨', text: 'New Text → Video tab: generate a clip from a text prompt alone (verified against xAI docs), with the same aesthetic, duration slider, model/aspect/resolution controls, extend, and capture' },
      { type: '🐛', text: 'Saved prompt cards: clicking a card (or its handle) now only expands/collapses — it no longer auto-sends. Only "Use prompt" sends to the field' },
      { type: '🎨', text: 'The generating/progress animation now flows below the source and result panes instead of above them' },
    ],
  },
  {
    version: 'v1.9.3',
    date: 'Jul 7, 2026',
    changes: [
      { type: '🐛', text: 'i2v double download fixed at the source: the video was being downloaded both centrally (in the polling routine) and again by the page — the duplicate page-level download is removed' },
      { type: '🐛', text: 'Welcome cards scroll again (auto + manual): the row is now wrapped in a stretched band so it constrains and scrolls instead of expanding to its content width' },
      { type: '🐛', text: 'Chat save-prompt button works: saved chat prompts now appear in the library on the Chat tab, with a ✓ confirmation; selecting one fills the chat box' },
      { type: '🐛', text: 'Lightbox now closes when you click anywhere (not just the ✕)' },
      { type: '🎨', text: 'Image → Video duration slider lengthened' },
    ],
  },
  {
    version: 'v1.9.2',
    date: 'Jul 7, 2026',
    changes: [
      { type: '🐛', text: 'Memory: full-size JPEG generations were being kept full-size in memory (the thumbnail check misfired) — now every history entry keeps only a small thumbnail, which should stop the export-time crashes' },
      { type: '🐛', text: 'IndexedDB images for entries that age out of the 50-entry cap are now cleaned up, preventing unbounded disk growth' },
      { type: '🐛', text: 'Sending a history image to a source pane now sends full resolution (loads from IndexedDB instead of a small in-memory copy)' },
      { type: '🐛', text: 'i2v / video-edit double download fixed — the download now fires once, imperatively, instead of from a reactive effect' },
      { type: '🐛', text: 'Automatic history export no longer fires multiple downloads (guarded to once per 10-generation milestone)' },
      { type: '🐛', text: 'Welcome cards scroll again — the row was expanding to its content width instead of constraining and scrolling; now fixed (auto + manual)' },
      { type: '✨', text: 'Reset-session button moved to the left of the session cost' },
      { type: '✨', text: 'Repair Thumbnail tab now supports bulk drop — multiple images download together as a .zip' },
      { type: '✨', text: 'Unsent chat prompts persist when you leave and return to the Chat tab' },
    ],
  },
  {
    version: 'v1.9.1',
    date: 'Jul 6, 2026',
    changes: [
      { type: '🐛', text: 'Memory: full-resolution images now live in IndexedDB, not the JS heap — history keeps only small thumbnails in memory, which should stop the reload-on-memory crashes' },
      { type: '🐛', text: 'Web search no longer hangs: the Responses API call now streams, so text appears live instead of a blank "searching" wait' },
      { type: '🐛', text: 'Welcome cards scroll again — auto-scroll continues under the cursor and only pauses on an actual scroll gesture' },
      { type: '✨', text: 'Import history JSON button on the welcome screen; Export button added next to the topbar “Last export” widget' },
      { type: '✨', text: 'Image → Video / Reference → Video duration is now a 1–15s slider (the dropdown was clipped past 8s)' },
      { type: '✨', text: 'New Repair Thumbnail tab: re-encodes a thumbnail-less image cleanly at its original resolution, keeping the filename' },
      { type: '✨', text: 'Per-tab saved-prompt import/export (separate from full history) + a Save-prompt button in Chat' },
      { type: '🎨', text: 'Tips moved back to the top of each generation tab' },
      { type: '🎨', text: 'Prompt field grows again as text wraps; API errors now show as a prominent banner instead of a small chip' },
    ],
  },
  {
    version: 'v1.9',
    date: 'Jul 6, 2026',
    changes: [
      { type: '✨', text: 'New Files tab: view, download, and delete your xAI-stored files, and create/revoke public share links' },
      { type: '✨', text: 'Public links default to a 1-hour expiry; expiry adjustable from 1 hour up to 30 days, updatable in place' },
      { type: '🔌', text: 'Full xAI Files API client (upload, list, delete, content download, public-url create/revoke)' },
      { type: '🐛', text: 'Multi-image edit 422 fixed: request now uses the plural images array of {type,url} objects xAI expects' },
      { type: '🔌', text: 'Chat web search migrated to the Agent Tools API on the Responses endpoint — Live Search (search_parameters) was retired by xAI and returned 410' },
      { type: '🎨', text: 'Tips & Examples panels restored on every generation tab, restyled to the current borderless aesthetic' },
      { type: '🎨', text: 'Lower memory use: off-screen history rows now skip paint via content-visibility' },
      { type: '🐛', text: 'Every destructive Files action (delete file, revoke link) requires an explicit confirm' },
    ],
  },
  {
    version: 'v1.8',
    date: 'Jul 4, 2026',
    changes: [
      { type: '🐛', text: 'Release Notes now opens correctly from the welcome screen (overlay no longer covers it)' },
      { type: '🐛', text: 'Welcome screen: removed the duplicate prompt field and the strip of the last result pane that bled through at the bottom' },
      { type: '🐛', text: 'Capture → Extend: "Capture current frame" now grabs the exact frame you see — capture reads from the visible, scrubbable video instead of a hidden duplicate' },
      { type: '🐛', text: 'Release Notes: only the newest version is labeled "Current" now (removed stale duplicate labels)' },
      { type: '🔌', text: 'Chat web search fixed: uses xAI Live Search (search_parameters) instead of the Anthropic-style tool that caused a 422' },
      { type: '✨', text: 'Image → Video: full supported duration range (1–15s) shown in the duration picker' },
      { type: '✨', text: 'Welcome screen: history cards auto-scroll right-to-left, and pause when you scroll them yourself' },
      { type: '🎨', text: 'History sidebar: lighter memory use — thumbnails lazy-load and videos only load metadata until viewed' },
      { type: '🎨', text: 'Tooltips added to every supported generation parameter' },
    ],
  },
  {
    version: 'v1.7',
    date: 'Jul 4, 2026',
    changes: [
      { type: '🎨', text: 'Direction 3 / Variation B aesthetic — floating command strip, source-first layout, borderless canvas' },
      { type: '🎨', text: 'New GenerationShell + FloatingCommandBar + SourcePanel + ResultPanel primitives shared across all generation tabs' },
      { type: '🎨', text: 'Text→Image, Image→Image, Image→Video, Multi-Image, Reference→Video, Video Edit all restructured to match welcome-screen aesthetic' },
      { type: '🎨', text: 'Prominent source images: full-width preview panels, no more thumbnail-sized attachments' },
      { type: '🎨', text: 'Pill-chip control row: model, aspect ratio, resolution, count all as compact chips instead of stacked form fields' },
      { type: '🐛', text: 'Video auto-download deduplication: module-level Set survives StrictMode double-mount (was firing twice in dev)' },
      { type: '🐛', text: 'Same dedup applied to Video Edit auto-download' },
      { type: '✨', text: 'Release Notes fully caught up through v1.7' },
    ],
  },
  {
    version: 'v1.6',
    date: 'Jul 3, 2026',
    changes: [
      { type: '🐛', text: 'Welcome cards work again: navigateFromHome reordered to navigate() first, then set injections (state was being wiped by navigate\'s clear logic)' },
      { type: '🐛', text: 'Prompt bleed final fix: navigate() now also clears injectedVideoUrl to prevent cross-tab leakage' },
      { type: '🐛', text: 'Video edit API request body corrected: video: {url} instead of video_url (was silently failing)' },
      { type: '🐛', text: 'Auto-export delayed 3s after generation download to avoid browser download race' },
      { type: '✨', text: '✦ Edit send-to-i2i button on Image→Image result pane (both single and multi views)' },
      { type: '✨', text: 'Dedicated Video Edit tab (✎ in sidebar) with full workflow: source video preview, edit prompt, TipsPanel, cost estimate, auto-download' },
      { type: '✨', text: 'Video edit tips: object swap, colorize, background change, style transfer examples' },
      { type: '✨', text: 'Extend button improved: passes live video URL to Capture tab for frame scrubbing, with console diagnostics for debugging' },
      { type: '🎨', text: 'Removed broken inline ✎ Edit form from i2v result (now dedicated tab)' },
    ],
  },
  {
    version: 'v1.5.2',
    date: 'Jul 3, 2026',
    changes: [
      { type: '🐛', text: 'Release Notes tab: sidebar button now properly wired (was missing routing)' },
      { type: '🐛', text: 'Prompt bleeding across tabs: navigate() now clears pending prompt/image injections before switching pages' },
      { type: '🐛', text: 'Extend button: passes live video URL from history entries to Capture tab for frame scrubbing (falls back to last frame if URL expired)' },
      { type: '✨', text: '✦ Send to i2i button added to Image→Image result pane for chained edits' },
      { type: '✨', text: 'Auto-export cadence changed from every 10 to every 5 generations' },
      { type: '🎨', text: 'Cancel button in loading overlay: pill-shaped compact style, matches modern aesthetic' },
      { type: '🎨', text: 'Cards and result containers: shadow-only design (no borders), radius-xl (20px), softer feel' },
      { type: '🎨', text: 'Buttons: fully pill-shaped globally, smaller font, press-down animation' },
      { type: '🎨', text: 'Drop zone previews enlarged to 320px max-height for better source image visibility' },
      { type: '🎨', text: 'Sidebar: sections lighter with less visual weight' },
      { type: '🎨', text: 'Complete Release Notes coverage from v0.1 to current' },
    ],
  },
  {
    version: 'v1.5.1',
    date: 'Jul 2, 2026',
    changes: [
      { type: '🐛', text: 'History import order: imported entries now sort ascending by timestamp so newest lands at top of sidebar and left on welcome screen' },
      { type: '🐛', text: 'Drop protection: global dragover/drop handlers prevent accidental file drops outside zones from reloading the app' },
      { type: '🐛', text: 'Auto-export: fixed download element not being appended to DOM, added historyRef to avoid stale closure' },
      { type: '✨', text: '↑ Prompt button on history sidebar cards — sends prompt to active generation pane' },
      { type: '✨', text: 'Modern bar-wave loading animation replaces spinning circle' },
      { type: '🎨', text: 'Saved prompt library: delete button moved to expanded view only (no more accidental deletion)' },
      { type: '🎨', text: 'PromptLibrary expand chevron: larger touch target' },
      { type: '🎨', text: 'Cards use border-radius-xl (20px), pill-shaped buttons, box-shadow depth' },
    ],
  },
  {
    version: 'v1.5.0',
    date: 'Jul 2, 2026',
    changes: [
      { type: '✨', text: 'Welcome screen persists across all generation tabs until first generation fires (except Billing)' },
      { type: '✨', text: '📎 Image attachment button in welcome screen prompt bar' },
      { type: '✨', text: 'History cards preserve full image aspect ratio (objectFit: contain, not crop)' },
      { type: '✨', text: 'Auto-export JSON backup every 10 generations' },
      { type: '✨', text: 'Saved prompts redesigned as searchable accordion with expand-to-preview' },
      { type: '✨', text: 'Auto-download images on generation (matches video behavior)' },
      { type: '✨', text: '▶◼ Open in Capture button on i2v result — passes live URL to VideoToFrame' },
      { type: '✨', text: 'History sidebar: lazy thumbnail loading, 50-entry cap' },
      { type: '✨', text: 'Manual ↺ credit balance refresh in topbar' },
      { type: '🎨', text: 'Box shadows on cards and result containers, button press animation' },
    ],
  },
  {
    version: 'v1.3.0',
    date: 'Jul 1, 2026',
    changes: [
      { type: '✨', text: 'Team Management panel using Management API key: prepaid credit balance in topbar, transaction history, monthly spending limit editor' },
      { type: '✨', text: 'Chat tab with Grok 4.3, Grok 4.20, Grok Build — streaming SSE responses, web search toggle' },
      { type: '✨', text: 'System prompt presets: Advice, Research, Code, Writing, Concise, General' },
      { type: '✨', text: 'System prompt save/load/delete with searchable accordion' },
      { type: '✨', text: 'Chat code blocks: ⎘ Copy and ↓ Download with auto language detection' },
      { type: '✨', text: 'Reasoning effort control (Off/Low/Medium/High) for Grok 4.3' },
      { type: '✨', text: 'Reference→Video tab: up to 3 reference images guide style without being first frame' },
      { type: '✨', text: 'i2i output → i2i chain button in history sidebar' },
      { type: '✨', text: 'API key ACL editor: update model and endpoint access from within the app' },
      { type: '✨', text: 'Welcome screen (Concept 1 cards + Concept 5 aesthetic)' },
      { type: '✨', text: 'Multi-file history import/merge; backup includes prompts + system prompts' },
      { type: '🐛', text: 'Chat 422 errors fixed: reasoning_effort only sent for supported models, temperature omitted when tools/reasoning active' },
      { type: '🐛', text: 'Credit balance derivation: correct sign convention (net not abs), val field parsing' },
      { type: '🔌', text: 'Correct model IDs: grok-4.3, grok-4.20, grok-build-0.1 (retired grok-3 family)' },
    ],
  },
  {
    version: 'v1.2.0',
    date: 'Jul 1, 2026',
    changes: [
      { type: '✨', text: 'Redo button in every history sidebar: restores original prompt + source image' },
      { type: '✨', text: 'Send-to buttons: ▶ i2v, ✦ i2i, ◼◼ multi for image entries; ✦ i2i for video last frame' },
      { type: '✨', text: 'Thumbnail lightbox: click any history card to open full-size viewer' },
      { type: '✨', text: 'Multi-file JSON import with deduplication' },
      { type: '✨', text: '↺ Reset session spend button in topbar' },
      { type: '✨', text: 'Grok Code Fast model in chat lineup' },
      { type: '🐛', text: 'Scroll fix: min-height: 0 on grid items so generation panes fully scrollable' },
      { type: '🐛', text: 'display:contents replaced with display:flex on page wrappers (Safari scroll bug)' },
      { type: '🐛', text: 'Result max-height increased from 480px to 72vh so full outputs visible' },
      { type: '🐛', text: 'Image pricing corrected: $0.02 standard, $0.07 quality' },
      { type: '🎨', text: 'All generation pages always-mounted (tab state preserved on navigation)' },
    ],
  },
  {
    version: 'v1.1.0',
    date: 'Jun 30, 2026',
    changes: [
      { type: '✨', text: 'VideoToFrame (Capture→Extend) tab: drop any video, seek to any frame, send out to any tab' },
      { type: '✨', text: 'Reference→Video API integration (reference_images array, grok-imagine-video only)' },
      { type: '✨', text: 'Video edit inline form on i2v result (✎ Edit button)' },
      { type: '✨', text: 'Extend inline form on i2v result (↗ Extend button)' },
      { type: '✨', text: 'History JSON export/import (backup all entries)' },
      { type: '✨', text: 'Session spend tracker: charged on attempt including failures, ↺ reset button' },
      { type: '✨', text: 'Prompt Library: save and reload prompts per generation mode' },
      { type: '🔌', text: 'Last-frame capture via canvas: thumbnails freeze on final frame' },
      { type: '🐛', text: 'Video CDN URL proxy /xai-cdn to bypass canvas taint on cross-origin frames' },
      { type: '🐛', text: 'React StrictMode double-invoke: consumedImageRef guard' },
    ],
  },
  {
    version: 'v1.0.0',
    date: 'Jun 30, 2026',
    label: 'Milestone',
    changes: [
      { type: '✨', text: 'Text→Image: grok-imagine-image and grok-imagine-image-quality, 1–4 images, 1K/2K, aspect ratio picker' },
      { type: '✨', text: 'Image→Image: side-by-side comparison, all options' },
      { type: '✨', text: 'Multi-Image Edit: 3 source image slots' },
      { type: '✨', text: 'Image→Video: 480p/720p/1080p, 1–15s, grok-imagine-video-1.5' },
      { type: '✨', text: 'Cost estimator on every generation form' },
      { type: '✨', text: 'Per-tab history sidebar with mode filtering' },
      { type: '✨', text: 'Session spend tracker in topbar' },
      { type: '✨', text: 'Dark/light mode auto-detect' },
      { type: '✨', text: 'API key login page — stored in session, never transmitted except to xAI' },
      { type: '✨', text: 'TipsPanel: collapsible "💡 Tips & Examples" on each tab' },
    ],
  },
  {
    version: 'v0.9',
    date: 'Jun 29, 2026',
    changes: [
      { type: '🔌', text: 'Vite proxy for all xAI API calls (/v1 → api.x.ai, /xai-cdn → vidgen.x.ai) to bypass CORS' },
      { type: '🔌', text: 'compressDataUri caps at 200KB before localStorage to prevent quota overflow' },
      { type: '🐛', text: 'Tiered quota fallback: strip old inputImageUrls → trim to 15 entries → clear' },
      { type: '🐛', text: 'Video outputUrls stripped on save (expire in ~30min)' },
      { type: '🎨', text: 'Black accent (light mode), white accent (dark mode) — Aurora branding' },
    ],
  },
  {
    version: 'v0.8',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'Progress percentage during video generation with cancel support' },
      { type: '✨', text: 'Loading overlay with mode-specific messaging and wait time estimates' },
      { type: '✨', text: '3-column grid shell: sidebar 224px | main 1fr | right 272px' },
      { type: '🐛', text: 'AbortController wiring: cancel button actually cancels the fetch and polling loop' },
    ],
  },
  {
    version: 'v0.7',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'HistoryPanel with per-tab filtering (video tabs group together)' },
      { type: '✨', text: '↻ Redo button restoring original inputs' },
      { type: '✨', text: 'Remove and clear controls on history entries' },
      { type: '🔌', text: 'localStorage persistence: history and saved prompts survive reloads' },
    ],
  },
  {
    version: 'v0.6',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'Aspect ratio picker (auto/16:9/9:16/1:1/etc.), ultrawide for quality model' },
      { type: '✨', text: 'Count picker 1-4 images, 1K/2K resolution toggle' },
      { type: '✨', text: 'Model selector component (quality vs standard)' },
      { type: '🎨', text: 'ImageOptions and ModelSelector extracted into shared components' },
    ],
  },
  {
    version: 'v0.5',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'Image→Video: 480p/720p/1080p, 1-15s duration slider' },
      { type: '✨', text: 'Video generation with async polling (submit + poll pattern)' },
      { type: '🔌', text: 'POST /v1/videos/generations with image: {url: dataUri}' },
      { type: '🔌', text: 'GET /v1/videos/{request_id} polling every 3s' },
      { type: '🐛', text: 'Video thumbnail capture via onLoadedData seek + onEnded fallback' },
    ],
  },
  {
    version: 'v0.4',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'Image→Image editing with drop zone and preview' },
      { type: '✨', text: 'Multi-Image Edit with 3 source slots' },
      { type: '🔌', text: 'POST /v1/images/edits with single or multi image array' },
      { type: '🐛', text: 'Data URI handling: read file as base64 then send in request body' },
    ],
  },
  {
    version: 'v0.3',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'Text→Image tab: prompt textarea, generate button, result display' },
      { type: '✨', text: 'Basic cost estimation ($0.02/$0.07 per image)' },
      { type: '🔌', text: 'POST /v1/images/generations integration' },
      { type: '🎨', text: 'Card-based layout with borders and padding' },
    ],
  },
  {
    version: 'v0.2',
    date: 'Jun 29, 2026',
    changes: [
      { type: '✨', text: 'Login page — API key input with masked display' },
      { type: '✨', text: 'Basic tab shell with sidebar navigation' },
      { type: '🔌', text: 'API key stored in sessionStorage (never transmitted except to xAI)' },
      { type: '🎨', text: 'Dark theme by default with CSS custom properties' },
    ],
  },
  {
    version: 'v0.1',
    date: 'Jun 29, 2026',
    label: 'Inception',
    changes: [
      { type: '✨', text: 'Initial React + TypeScript + Vite scaffold from de0ch/grok-frontend' },
      { type: '✨', text: 'Runs at localhost:5173, targets Mac Mini M2 Pro' },
      { type: '🔌', text: 'Basic xAI Aurora Imagine API connectivity' },
    ],
  },
];

const TYPE_LABELS: Record<Change['type'], string> = {
  '🐛': 'Bug Fix',
  '✨': 'Enhancement',
  '🎨': 'UI/Design',
  '🔌': 'Integration',
  '💡': 'Context',
  '⚠️': 'Caveat',
};


/** Major line for a version string: 'v2.9.5' → 2, 'v0.7' → 0 */
function majorOf(version: string): number {
  const m = /^v(\d+)/.exec(version);
  return m ? Number(m[1]) : 0;
}

/** A line's headline build: v2.0, v1.0.0, v0.6 — the '.0' of its major line. */
function isLineZero(version: string): boolean {
  return /^v\d+\.0(\.0)?$/.test(version);
}

export function ReleasesPage() {
  const [QUALIFICATION_MANIFEST, setQualificationManifest] = useState<QualificationManifest>(EMBEDDED_QUALIFICATION_MANIFEST as never);
  const QUALIFICATION_SUMMARY = qualificationSummaryFrom(QUALIFICATION_MANIFEST);
  // The final qualification is produced after the single production build.
  // Read its packaged projection; the embedded manifest remains the dev/offline fallback.
  useEffect(() => {
    const abort = new AbortController();
    void fetch(`${import.meta.env.BASE_URL}qualification/v${APP_VERSION}-qualification.json`, { signal: abort.signal })
      .then(r => r.ok ? r.json() : null)
      .then((m: QualificationManifest | null) => { if (m?.version === APP_VERSION && m.runAddressed && m.runId && Array.isArray(m.claims) && m.planCoverage?.authority?.sha256) setQualificationManifest(m); })
      .catch(() => { /* Source/dev usage keeps the embedded qualification. */ });
    return () => abort.abort();
  }, []);
  // v2.9.8: the previous collapse quietly ATE two whole lines. It only ever
  // attached a caret to a row matching /^v\d+\.0$/ — which excluded 'v1.0.0'
  // (three parts) — and the inception row was never treated as a line anchor.
  // Result: the entire v1 line and every 0.x build but one had no caret to
  // reveal them. Now the log is grouped BY MAJOR LINE, and every line gets
  // exactly one anchor row that carries its remainder. Nothing can be orphaned.
  const current = RELEASES[0];
  const inception = RELEASES[RELEASES.length - 1];
  const [qualificationOpen, setQualificationOpen] = useState(false);

  const isHeadline = (rel: Release) =>
    rel === current || rel === inception || isLineZero(rel.version);

  // Group in descending order, preserving the array's existing newest-first order.
  const lines: Array<{ major: number; headlines: Release[]; tail: Release[] }> = [];
  for (const rel of RELEASES) {
    const k = majorOf(rel.version);
    let line = lines.find(l => l.major === k);
    if (!line) { line = { major: k, headlines: [], tail: [] }; lines.push(line); }
    (isHeadline(rel) ? line.headlines : line.tail).push(rel);
  }
  // A line with no headline at all (shouldn't happen, but be safe) promotes its newest.
  for (const line of lines) {
    if (line.headlines.length === 0 && line.tail.length > 0) {
      line.headlines.push(line.tail.shift() as Release);
    }
  }

  const [openMajors, setOpenMajors] = useState<Set<number>>(new Set());
  const toggle = (k: number) => setOpenMajors(prev => {
    const n = new Set(prev);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });

  const renderChanges = (rel: Release) => (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
      {rel.changes.map((ch, n) => (
        <li key={n} style={{ display: 'flex', gap: 8, marginBottom: 7, fontSize: 12.5, lineHeight: 1.55 }}>
          <span style={{ flexShrink: 0 }}>{ch.type}</span>
          <span style={{ color: 'var(--text-dim)' }}>{ch.text}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="card" style={{ maxWidth: 720 }}>
      <div className="card-title">Release Notes</div>
      <div className="card-subtitle" style={{ marginBottom: 20 }}>
        {RELEASES.length} builds since inception — showing the current release and
        each major line; open a caret for everything in between.
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex', gap: 14, flexWrap: 'wrap',
        padding: '10px 14px', marginBottom: 24,
        background: 'var(--bg3)', borderRadius: 12,
        fontSize: 11, color: 'var(--text-dim)',
      }}>
        {(Object.keys(TYPE_LABELS) as Change['type'][]).map(t => (
          <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>{t}</span> {TYPE_LABELS[t]}
          </span>
        ))}
      </div>

      {lines.map(line => (
        <div key={line.major}>
          {line.headlines.map(rel => (
            <div key={rel.version} style={{ marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 15, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{rel.version}</span>
                {rel.label && (
                  <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', background: 'var(--accent-bg)', color: 'var(--accent-text)', borderRadius: 999, padding: '2px 9px' }}>{rel.label}</span>
                )}
                {rel === inception && !rel.label && (
                  <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)' }}>Inception</span>
                )}
                <span style={{ fontSize: 11, color: 'var(--text-dimmer)', marginLeft: 'auto' }}>{rel.date}</span>
              </div>
              {rel.version === QUALIFICATION_SUMMARY.version && (
                <div className="ticket-estimate card-glass" style={{ marginBottom: 10 }} data-qualification>
                  <div className="est-kicker">Qualification</div>
                  <div className="est-line" data-qualification-summary>
                    Gate {QUALIFICATION_SUMMARY.gate} · {QUALIFICATION_SUMMARY.level} · plan coverage {QUALIFICATION_SUMMARY.planAccounted}/{QUALIFICATION_SUMMARY.planTotal} ·
                    {' '}{QUALIFICATION_SUMMARY.claimCount} claims · {QUALIFICATION_SUMMARY.deferred} deferred · {QUALIFICATION_SUMMARY.ownerSmoke} owner smoke · {QUALIFICATION_SUMMARY.liveCanary} live canary ·
                    {' '}{QUALIFICATION_SUMMARY.proven} lanes proven · {QUALIFICATION_SUMMARY.contradicted} contradicted
                  </div>
                  <div className="hub-fine">run <code>{QUALIFICATION_SUMMARY.runId}</code> · <a href={QUALIFICATION_SUMMARY.href} data-qualification-deeplink>{QUALIFICATION_SUMMARY.href}</a></div>
                  <button type="button" className="hub-linkbtn" data-qualification-open
                    onClick={() => setQualificationOpen(v => !v)}>
                    {qualificationOpen ? 'Hide report' : 'Open report'}
                  </button>
                  {qualificationOpen && (
                    <div data-qualification-report style={{ textAlign: 'left', marginTop: 8 }}>
                      <div className="hub-fine">Package {QUALIFICATION_SUMMARY.package} · typecheck {QUALIFICATION_SUMMARY.typecheck} · build {QUALIFICATION_SUMMARY.productionBuild}</div>
                      <div data-owner-visual-status>Deterministic implementation evidence: {QUALIFICATION_SUMMARY.gate}. Owner visual acceptance: PENDING.</div>
                      {QUALIFICATION_MANIFEST.ownerSmoke.map((note,i)=><p className="hub-fine" key={`owner-${i}`}>{note}</p>)}
                      {QUALIFICATION_MANIFEST.claims.map(cl => (
                        <div key={cl.id} className="est-line" data-claim={cl.id} data-verdict={cl.verdict}>
                          <strong>{qualificationClaimLabel(cl.id,cl.verdict)}</strong> · {cl.title}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {renderChanges(rel)}
            </div>
          ))}

          {line.tail.length > 0 && (
            <div style={{ marginBottom: 30 }}>
              <button
                onClick={() => toggle(line.major)}
                style={{
                  background: 'var(--bg3)', border: 'none', borderRadius: 999,
                  fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer',
                  padding: '5px 12px', display: 'flex', alignItems: 'center', gap: 6,
                }}>
                <span style={{
                  display: 'inline-block',
                  transform: openMajors.has(line.major) ? 'rotate(90deg)' : 'none',
                  transition: 'transform 0.15s',
                }}>›</span>
                {openMajors.has(line.major) ? 'Hide' : 'Show'} {line.tail.length} more build{line.tail.length === 1 ? '' : 's'} in the v{line.major} line
              </button>
              {openMajors.has(line.major) && (
                <div style={{ marginTop: 16, paddingLeft: 12, borderLeft: '2px solid var(--border)' }}>
                  {line.tail.map(sub => (
                    <div key={sub.version} style={{ marginBottom: 22 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 9 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{sub.version}</span>
                        <span style={{ fontSize: 11, color: 'var(--text-dimmer)', marginLeft: 'auto' }}>{sub.date}</span>
                      </div>
                      {renderChanges(sub)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
