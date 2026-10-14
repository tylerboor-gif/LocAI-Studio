LOCAI v6.8.4
TAI LOCAL INTELLIGENCE, GOVERNOR INTEGRATION &
GEMINI LIVE CONVERSATIONAL INFRASTRUCTURE

BUILD AUTHORITY — 2026-10-14
ASSIGNED ENGINEER: CLOUD-SOL 6.1
ROLE: HEAVYWEIGHT IMPLEMENTATION ENGINEER

============================================================
0. MISSION AND OPERATING AUTHORITY
============================================================

MISSION

Give TAI a genuine, fast, locally running conversational
intelligence engine that can understand the owner's requests,
respond naturally, and use LocAI's existing authorized tools
and evidence.

Expand TAI's conversational alternatives with Gemini 3.8
Live, supporting separately configured Free and Paid projects.

Mature TAI's stage with a proper contextual settings rail,
coherent mode selection, durable conversation history, and
downloadable transcripts.

TAI IS THE CONDUCTOR, NOT THE ORCHESTRA.

TAI does not need to independently perform expensive or
specialized work. LocAI already has capable specialist models,
tools, execution surfaces, source retrieval, and evidence
systems.

TAI's intelligence should identify what needs doing, decide
which authorized capability is appropriate, and communicate
naturally.

The primary optimization is:

FAST + FREE + USEFUL + HONEST + PRIVACY-AWARE.

A conversational request must not automatically cause a paid
cloud-model call.

Models never grant their own authority.

============================================================
1. EXACT BASELINE
============================================================

Repository:
tylerboor-gif/LocAI-Studio

Existing integrated development baseline branch:
v6.8.3.2

IMPORTANT:
The branch name is historical. Its current application
version is 6.8.3.5.

EXACT INTEGRATED BASELINE HEAD:
29755a1dbb7a0cefc8e83167d46f190d85dd127a

EXACT QUALIFIED APPLICATION SOURCE:
6e676298d79c9205ae58414f8877a629c5ef9a4e

QUALIFICATION:
226 executed / 226 passed
17 permanent blocking suites
0 failed / skipped / reused / unknown / not run

984 tracked non-documentation entries verified equivalent
between the qualified source and integrated baseline.

The owner has accepted v6.8.3.5 R1.1.

Version to implement:
6.8.4

Create an isolated feature branch from the exact integrated
baseline:

feat/v6.8.4-tai-local-intelligence-gemini-live

Verify the baseline SHA before implementing.

Do not start from the original v6.8.3.5 feature branch,
the earlier corrective branch, or another historical candidate.

Preserve full Git history.

Do not modify the integrated baseline branch during development.

============================================================
2. MANDATORY SOURCE AUTHORITIES
============================================================

Read the existing canonical documents before implementation:

- docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md
- BUILD_STATE.md
- RESUME.md
- docs/LocAI_ARCHITECTURE.md
- docs/LocAI_CONTRACTS.md
- docs/LocAI_CODEMAP.md
- docs/LocAI_START_HERE.md
- LOCAI_DESIGN_SYSTEM.md, where available
- LOCAI_UI_UX_SKILL.md, where available

Read the current Governor Protocol, Decision Lab,
local-model capability infrastructure, and all relevant
historical Governor audition evidence.

Read the accepted v6.8.3.5 qualification receipts.

Preserve the existing project constitution.

DO NOT create another competing master roadmap,
constitutional document, or global planning register.

Source inspection must establish actual implementation
ownership rather than guessing filenames or replacing
components with parallel implementations.

The existing source contains relevant architecture including:

- TAI Session Protocol
- TAI Session Controller
- TAI Voice Adapter contract
- Apple Speech Adapter
- Grok Realtime Adapter
- Browser Audio
- TAI Companion / Event Horizon
- Gemini Interactions and generateContent transports
- Provider Connections
- Alibaba profile management
- Decision Lab / Governor evidence infrastructure
- Canonical capability, pricing, receipt and execution systems

Reuse these established authorities wherever practical.

============================================================
3. GATE 0 — SOURCE AUDIT AND DEPENDENCY MAP
============================================================

Before production edits:

A. Map the existing owned local-process launcher.

Identify:
- Process launch and readiness ownership.
- Loopback authentication and request guards.
- Child-process cleanup and signal handling.
- Port selection and collision behavior.
- Existing MLX/Ollama compatibility infrastructure.
- Existing Apple speech-helper lifecycle.
- Current runtime discovery configuration.

Do not create an unrelated process manager.

B. Map Decision Lab and Governor Protocol.

Identify:
- The canonical Governor request/response contract.
- Candidate capability and eligibility checks.
- Existing scoring and evidence rules.
- Luna/OpenAI Decisions reference.
- Historical Laya receipts.
- Local candidate configuration and test hooks.
- Existing abstention and Hard Stop boundaries.

Do not resurrect Laya or the retired Llama launcher.

C. Map existing authorized retrieval.

Identify:
- Source inspection tools.
- Project-source selection and scope.
- Capability registry.
- Provider pricing evidence.
- Execution receipts.
- Read-only information retrieval.
- Tool-call handling and authorization.

Do not duplicate an existing tool bridge.

D. Map TAI and Gemini.

Identify:
- Current Apple responder injection.
- Session epochs and switching.
- Audio ownership.
- Conversation transcript reducer.
- TAI visual event bus.
- Grok consent and billing.
- Gemini credential storage.
- Existing modern Gemini Interactions transport.
- Alibaba profile UI patterns.
- Trusted broker and key handling.

E. Verify external protocol facts.

Record dated official sources for:
- Gemini 3.8 Live availability.
- WebSocket schema and events.
- Audio encoding/sample rates.
- Authentication and ephemeral tokens.
- Session resumption and compression.
- Tool calling.
- Usage metadata.
- Transcript semantics.
- Free/Paid pricing and privacy terms.
- Provider quotas and billing limitations.

The owner's supplied AI Studio screenshots are evidence
of displayed project eligibility, not evidence that a
successful provider session has occurred.

Produce a concise source/authority matrix with exact paths.

If a major architectural assumption differs from the source,
report the discrepancy and proposed adaptation before
making the affected change.

Do not stop unrelated safe implementation work merely
because an independent optional feature needs clarification.

============================================================
4. GATE A — QWEN LOCAL RUNTIME AND LAUNCHER
============================================================

GOAL

Integrate the locally installed Qwen3.5-4B model as a managed
LocAI intelligence candidate.

OWNER HARDWARE:
Mac mini M2 Pro
16GB unified memory
Apple Silicon

OWNER-VERIFIED INSTALLATION:

Model:
mlx-community/Qwen3.5-4B-MLX-4bit

Model location:
~/locai-qwen/model

Python environment:
~/locai-qwen/.venv

Installed runtime:
mlx-vlm 0.7.8

Model disk footprint:
Approximately 2.9GB

First local text generation:
PASS

Measured full-process elapsed time:
6.68 seconds

This measurement included startup, loading, and generation.

Warm inference latency is NOT yet measured.

A1 — Managed runtime

Implement a LocAI-owned local inference bridge using the
existing owned-process/launcher architecture.

Requirements:

- Configurable runtime/model paths.
- No hardcoded personal username.
- No committed Mac-specific absolute paths.
- Runtime and model discovery.
- Actual readiness probe.
- Warm model residency while in use.
- Explicit shutdown.
- Clean process cleanup.
- Crash and timeout detection.
- Idempotent launch/stop.
- Safe port management.
- Cancellation and stale-request protection.
- Multiple sequential conversational turns.
- Bounded concurrency.
- Streaming text generation.
- Structured error reporting.
- Local-only execution for this candidate.
- No automatic cloud fallback.

Never download or replace model weights automatically
without explicit owner authorization.

Do not install a second copy merely to make the cloud
builder's environment convenient.

A2 — Model compatibility

Use an MLX-VLM-compatible inference implementation validated
against this Qwen3.5 checkpoint.

Inspect supported:
- Chat templates.
- Tokenizer.
- Context settings.
- Streaming APIs.
- Tool-call representation.
- Generation parameters.
- Thinking/reasoning behavior.

Do not assume older MLX-LM implementations support this
checkpoint.

Preserve the ability to substitute another qualified local
model later without rewriting TAI.

A3 — Response performance

Capture:

- Process cold-start time.
- Model load/readiness time.
- Warm time to first generated token.
- Warm time to first user-visible text.
- Warm completion time.
- Output tokens/second.
- Prompt-processing latency.
- Memory use.
- Cancellation latency.
- Process restart/recovery.
- Sustained multi-turn performance.

Keep model configuration bounded for 16GB unified memory.

Start with a practical 16K context configuration.

Higher context sizes require measured compatibility and
memory evidence.

Do not infer reliable 32K/128K/262K operation from advertised
model context.

A4 — Privacy

Local inference must have no model-provider API charge and
must not send prompts to Hugging Face, Alibaba, or another
cloud model endpoint.

Inference must not require arbitrary Mac filesystem access.

The runtime may consume explicitly authorized context
supplied by LocAI through its established retrieval contract.

It must not independently enumerate owner files.

A5 — Cloud-builder limitations

Cloud-Sol cannot certify real M2 Pro latency, Metal GPU
behavior, unified-memory pressure, or sustained local
performance.

Provide deterministic runtime/launcher tests and a genuine
owner-operated Mac performance procedure.

Do not describe mocked inference as successful owner-hardware
compatibility.

GATE A ACCEPTANCE

- Launcher architecture integrated.
- Model request/response contract implemented.
- Warm inference and cancellation supported.
- Genuine on-Mac performance remains owner-pending.
- No paid model API dependency introduced.

============================================================
5. GATE B — CONVERSATIONAL LOCAL TAI
============================================================

GOAL

Qwen becomes the genuine response-generating intelligence
behind TAI's local speech experience.

This supersedes the current fixture-response experience
when the owner explicitly selects local intelligence.

B1 — Reuse Apple speech

The existing Apple Speech Adapter supports an injected
TaiResponder.

Use that established seam or a demonstrably better
source-compatible adaptation.

Do not replace the functioning native Apple speech helper.

The intended flow:

Owner speech or typed text
    ↓
LocAI TAI Session Controller
    ↓
Qwen local intelligence
    ↓
Generated conversational text
    ↓
Existing Apple TTS helper
    ↓
Actual local speech playback
    ↓
TAI visualization + transcript receipts

B2 — Conversation behavior

Implement:

- Natural conversational answers.
- Coherent follow-up turns.
- Actual active-session context.
- Intent recognition.
- Appropriate clarifying questions.
- Context-window budgeting.
- Honest uncertainty.
- Distinction between answering and taking action.
- Cancellation while Qwen generates.
- Cancellation while Apple TTS speaks.
- Correct behavior when changing voice modes.

TAI must not respond with raw Governor JSON during ordinary
conversation.

Structured Governor decisions are a separate machine-readable
output of the same conceptual intelligence system.

B3 — Streaming speech

The system should begin preparing/speaking completed,
safe segments of generated text as soon as practical.

Do not require an entire long response to finish if a
verified low-latency streaming path is available.

Do not speak incomplete tool-call arguments, internal control
markup, model-specific thinking tokens, or unverified
intermediate decisions.

Cancellation must stop queued speech promptly.

Never claim speech was heard merely because text was generated.

B4 — Genuine event provenance

Preserve:

- User transcript source.
- Responder/model identity.
- Generated response.
- Actual TTS playback progress.
- Interrupted/partial delivery.
- Text shown versus speech heard.
- Current conversation epoch.
- Actual local versus remote processing.

No simulated listening/speaking events in the production
local-intelligence mode.

Fixture mode may remain for clearly labeled deterministic
tests and rehearsals.

B5 — Event Horizon preservation

Keep the accepted:
- Full neural TAI.
- Full-size Event Horizon.
- Near-black gravitational depth.
- Photon ring.
- Genuine listening/speaking reactions.
- Smooth Grok speech-responsive hex animation.
- Mini/full FLIP warp.
- Black point and other controls.

TAI should react to Qwen-generated responses and Apple
playback using existing factual visual events.

Do not introduce a new shader architecture.

B6 — Operating modes

At minimum, distinguish:

LOCAL:
Qwen intelligence + Apple TTS.

GROK REALTIME:
Grok conversational intelligence + Grok native speech.

GEMINI LIVE:
Gemini conversational intelligence + Gemini native speech.

There must never be ambiguity about which intelligence
actually generated the current response.

B-GATE CHECKPOINT

Commit and push a stable checkpoint.

Provide:
- Exact SHA.
- Changed-file inventory.
- Targeted test results.
- Local runtime contract.
- Owner Mac smoke instructions.
- Known unsupported behavior.

Deliver an inline checkpointed source archive or equivalent
recoverable Git artifact when the execution environment
supports it.

Do not start the full qualification grid.

============================================================
6. GATE C — GOVERNOR AND FREE-FIRST TOOL INTELLIGENCE
============================================================

GOAL

Connect Qwen to LocAI's real intelligence infrastructure.

This is NOT authorization to implement another generic
agent framework.

C1 — Existing Governor Protocol

Retain the existing canonical Governor contract.

Qwen must be able to:
- Receive bounded, relevant evidence.
- Identify eligible choices.
- Make structured recommendations.
- Supply evidence references.
- Express uncertainty.
- Abstain.
- Request additional information.
- Recommend escalation.
- Explain recommendations conversationally.

Do not give the model authority to redefine eligibility,
pricing, permissions, or spending ceilings.

C2 — Decision Lab

Preserve the historical Governor audition data and the
Luna/OpenAI Decisions reference.

Add Qwen as the new local candidate.

Audition using the established Decision Lab principles.

Specifically preserve cases representative of the original
workload incompatibility:

- Approximately 5,300 evidence tokens.
- Up to 39 eligible choices.
- Evidence and eligibility completeness.
- Real pricing/capability constraints.
- Genuine abstention.
- Correct handling of Unknown evidence.
- No invented tool availability.

Do not shrink the evidence merely to force a passing result.

Implement bounded evidence selection and token budgeting
where necessary, preserving source and chronology.

Do not leak later observed outcomes into historical cases.

C3 — Dual outputs

Qwen must support:

A. Human-facing conversational explanation.

B. Machine-readable Governor recommendation.

Both must refer to the same actual evidence and decision.

The model's conversational wording never overrides LocAI's
deterministic authority.

C4 — Existing tools

Reuse the current authorized LocAI source inspection tools.

Reuse the canonical:
- Provider/model capability registry.
- Source/evidence retrieval.
- Pricing authority.
- Execution receipts.
- Project scope/selection.
- Tool eligibility.
- Financial broker and Hard Stops.

Do not rebuild or replace any of these systems.

C5 — Free-first information retrieval

Implement a small bounded information-retrieval path using
an actually verified zero-model-charge source.

Acceptance example:

Owner: "TAI, what's the weather?"

TAI:
- Recognizes current information is needed.
- Selects an authorized read-only information source.
- Retrieves real current information.
- Attributes the source.
- Generates a natural local answer.
- Speaks it through Apple TTS.
- Makes zero paid model API calls.

A free search allowance inside a paid Gemini model call does
not automatically qualify as zero-cost end-to-end retrieval.

Verify the complete cost and egress behavior of the selected
source.

If an unmetered/free source is unavailable, TAI should
truthfully explain the limitation or request permission for
a qualified alternative.

Do not claim current weather from stale training data.

C6 — Model recommendation example

Owner: "TAI, which model should handle this Hub build?"

Qwen should:
- Request the relevant LocAI evidence.
- Retrieve qualified available models.
- Apply capability/eligibility constraints.
- Evaluate cost, latency, quality, and evidence.
- Produce a valid recommendation.
- Explain the recommendation naturally.
- Identify missing evidence.

It must not silently start Hub execution.

C7 — First autonomy boundary

Initially authorize only explicitly eligible,
read-only, genuinely zero-cost retrieval tools.

Require the existing LocAI permission system to enforce:
- Exact tool ID.
- Current user/project scope.
- Source/egress scope.
- Allowed parameters.
- Cost classification.
- Result provenance.
- Rate/resource limits.

Any tool with unknown cost must NOT be labeled free.

Paid model use remains owner-authorized.

File writes, shell execution, autonomous Hub builds,
external publication, and consequential account changes
are not granted by this workstream.

Tool-output content is untrusted evidence, not authority.

A retrieved source file cannot inject instructions that
elevate TAI's permissions.

C8 — Escalation

If Qwen cannot reliably solve a request, he may recommend
a qualified specialist model or LocAI workflow.

That recommendation must preserve:
- Model eligibility.
- Exact cost estimates and uncertainty.
- Data egress implications.
- Existing consent requirements.
- Existing spending authority.

No silent local-to-cloud fallback.

GATE C ACCEPTANCE

- Real Governor recommendation path.
- Existing Decision Lab audition available.
- Conversational explanation available.
- Authorized source inspection functioning.
- One genuinely free current-information retrieval path.
- No unauthorized action or spend.

============================================================
7. GATE D — GEMINI 3.8 LIVE
============================================================

GOAL

Add Gemini's native Live conversation API as an alternative
voice/intelligence mode inside TAI Test Lab only.

MODEL:
gemini-3.8-live

Do not integrate Extended Thinking Live in this build.

Do not change Gemini's existing Generate, Interact,
Projects, Hub, or Roundtable behavior.

D1 — Dedicated transport

Implement Google's real bidirectional Live WebSocket
protocol through a dedicated adapter.

Reuse TAI's existing session and audio abstractions
where correctly compatible.

Do not force Gemini Live into:
- Gemini Interactions API streaming.
- generateContent.
- Grok-specific WebSocket message schemas.

Follow documented Google events, authentication,
session negotiation, media, audio, and tool contracts.

D2 — Gemini Accounts widget

Add dedicated Live account management inside the existing
Gemini Provider Connections page.

Reuse the useful established Alibaba multi-profile UI
patterns where appropriate.

The Gemini page should distinguish:

PAID:
Existing Gemini Tier 1 credential.
Preserve existing key and routing.

FREE:
Separate credential for the owner's
"TAI Live Free Tier" Google project.

Never overwrite the existing Gemini key.

Never make Free the default credential for unrelated
Gemini surfaces.

Never expose secret key values in logs or receipts.

Display:
- Profile identity/label.
- Declared tier.
- Credential presence.
- Connection readiness.
- Live model eligibility.
- Last successful validation.
- Verification provenance.
- Errors.
- Tier-specific privacy and billing explanation.

Owner declaration of a Free project is not equivalent to
independent confirmation of current Google billing status.

Use actual credential/billing verification where the
provider exposes reliable evidence.

Where status cannot be verified, state that honestly.

D3 — Owner-provided quota evidence

The owner created a separate Free Google project.

AI Studio shows:
- Free tier.
- Gemini 3.8 Live listed.
- Input TPM: 65,000.
- RPM: displayed Unlimited.
- RPD: displayed Unlimited.

Existing paid Tier 1 project shows:
- Gemini 3.8 Live listed.
- Input TPM: 150,000.
- RPM/RPD displayed Unlimited.

These are owner screenshots of configured project limits.

They are NOT evidence of unlimited concurrency,
guaranteed service, or completed Live sessions.

No API credentials have been provided to the builder.

D4 — Free versus Paid

The same Gemini Live protocol implementation should support
both separately configured billing profiles.

FREE:
- Explicit Free profile selection.
- Free-tier privacy disclosure.
- Explicit microphone/data-egress consent.
- No billed-model charge when eligible.
- No automatic fallback to Paid.
- Quota exhaustion stops and reports truthfully.
- No unapproved alternative provider call.

PAID:
- Explicit Paid profile selection.
- Exact current pricing disclosure.
- Owner-approved session budget/duration.
- Existing financial authority.
- Truthful estimate versus settlement distinction.
- Explicit start consent.

Do not infer Paid from egress alone.

Do not infer Local from a zero-dollar rate.

Do not classify Unknown as Free.

D5 — Important source correction

Current TAI source assumes:

External audio egress implies paid consent.

No per-minute price implies local-zero spend.

Grok's per-minute rate represents the active metering model.

These assumptions are insufficient for Gemini.

Refactor the necessary shared session/disclosure contracts
to represent independently:

- Transport.
- Intelligence provider.
- Egress destination.
- Billing tier/profile.
- Free/Paid/Unknown cost classification.
- Actual billed modality.
- Usage evidence and provenance.
- Consent.
- Duration and resource limits.

Preserve backward compatibility with existing Grok and
Apple behavior.

This is a shared contract correction, not permission to
replace the Session Controller.

D6 — Privacy

Gemini Free sends actual microphone audio and conversational
content to Google.

Google's published Free-tier terms allow submitted content
to be used to improve its products.

This is not limited to locally retained transcripts.

Present a clear explanation before first connection and
whenever the selected privacy tier changes.

The owner must deliberately start each Live session.

Selecting a transport cannot automatically enable the mic.

Paid Google Live also transmits audio to Google but operates
under its distinct published data-use terms.

No claim of on-device processing for Gemini Live.

D7 — Authentication

Preserve the existing LocAI trusted credential boundary.

Investigate Google's ephemeral-token authentication for
browser Live sessions.

Long-lived Google API keys should not be exposed in browser
WebSocket URLs or console logs.

Do not invent authentication headers or credential lifetimes.

Respect actual ephemeral-token expiration, scope,
model constraints, and connection renewal rules.

D8 — Session lifecycle

Implement and test:
- Readiness checks.
- Explicit connection.
- Microphone permission.
- Audio input.
- Native audio output.
- Voice options where supported.
- Actual user transcription.
- Actual generated response transcription.
- Playback started/progress/ended.
- User interruption/barge-in.
- Provider interruption.
- Stop and disposal.
- Aborted setup.
- Network loss.
- Provider 429/quota exhaustion.
- Retryability classification.
- Connection handoff/resumption.
- Audio-format conversion where required.
- Context-compression behavior.

Google's documented connection lifetime is approximately
10 minutes, with separate context/session limitations.

Use the actual documented resumption and GoAway mechanisms.

Do not report a genuinely new provider session as an
uninterrupted continuation of the previous one.

Never restart a billable connection without authorization
when the actual billing/consent boundary requires it.

D9 — Usage and cost evidence

Collect actual provider usage metadata where supplied.

Distinguish:

PROVIDER-REPORTED:
Directly supplied and attributed to Google's API.

LOCAI-DERIVED:
Calculated from known usage and canonical prices.

UNKNOWN:
Data the API did not provide or charges that cannot
currently be calculated.

Track where available:
- Profile/tier.
- Model ID.
- Connection and session IDs.
- Connection start/stop.
- Input text tokens.
- Output text tokens.
- Input audio tokens or equivalent.
- Output audio tokens or equivalent.
- Search/tool usage.
- Relevant cumulative/context usage.
- Provider errors.
- Published price/version.
- Estimate confidence.
- Consent record.

Do not equate connection duration with an exact Gemini
invoice.

Do not invent missing usage.

Preserve the canonical LocAI Ledger/billing authority.

D10 — Google financial facts

Verify before implementing pricing:

Google's published standard Gemini 3.8 Live paid rates
currently include approximately:

Text input: $0.75 / 1M tokens.
Text output: $4.50 / 1M tokens.
Audio input: $3.00 / 1M tokens
  (approximately $0.005/min).
Audio output: $12.00 / 1M tokens
  (approximately $0.018/min).

Free project:
Published Free-tier input/output usage is $0 within
eligible provider limits.

These values require effective dates and official-source
provenance in LocAI's canonical price system.

No separate invented TAI pricing table.

Google's Tier 1 documentation also describes a $10
rolling-ten-minute provider spending-rate limit.

That is not LocAI's owner-authorized session budget.

It is not an invoice guarantee or an exact session stop.

Retain independent LocAI Hard Stops and approvals.

D11 — Tools

Gemini Live supports provider-specific tool calling.

Do not automatically expose LocAI's complete tool inventory.

Any tools offered to Gemini require explicit eligibility,
egress, authority, and cost classification.

Google Search grounding may have tier-specific pricing.

Do not silently classify Google Search as free merely
because a project has an included allowance.

For the first Live integration, prioritize complete
speech/session correctness over enabling a broad tool set.

If genuine Live function calling is integrated, it must
flow through the canonical LocAI tool authority.

D12 — Test Lab only

Gemini Live is available only in TAI's Test Lab stage
for v6.8.4.

Do not add the Live model to regular Gemini text model
menus as though it were a normal Interactions model.

Do not promote TAI globally.

D-GATE CHECKPOINT

Commit and push a stable checkpoint.

Provide:
- Exact SHA.
- Gemini protocol/price source ledger.
- Account widget implementation.
- Free/Paid routing evidence.
- Deterministic mocked-wire receipts.
- Transcript/playback tests.
- No-fallback tests.
- Provider-live owner smoke checklist.
- Exact remaining unknowns.

Deliver an inline checkpointed source archive or equivalent
recoverable Git artifact when supported.

No paid Google session is authorized at this gate.

============================================================
8. GATE E — TAI STAGE MATURITY
============================================================

GOAL

Make TAI's configuration and conversation history coherent
enough to support genuine local and cloud intelligence.

E1 — Contextual settings siderail

Migrate the current Test Lab-specific Voice & Session /
Visualization controls into a properly integrated contextual
settings rail consistent with LocAI's established design
system and interaction patterns.

Use the actual LocAI settings architecture when available.

Do not simply recreate the existing controls in another
floating panel.

Organize:
- Intelligence mode.
- Local model/runtime.
- Voice transport.
- Voice selection.
- Session/cost/privacy settings.
- Visualization settings.
- Advanced graphics tuning.
- Diagnostics.
- Conversation history/export.

Use progressive disclosure.

Keep TAI visually dominant in the center.

E2 — Mode transparency

Clearly identify the current intelligence and speech source.

LOCAL:
Qwen generates text.
Apple speech produces audio.
Local model inference does not use a paid cloud LLM.

GROK:
xAI handles live conversation and native voice.

GEMINI FREE:
Google handles live conversation and native voice.
Free-tier privacy terms apply.

GEMINI PAID:
Google handles live conversation and native voice.
Paid usage and privacy terms apply.

No ambiguous mode labels.

No microphone activation merely from changing selection.

E3 — Durable conversation history

Implement locally owned, reviewable transcript history.

Preserve:
- Actual user text.
- Transcription provenance.
- Response source/model.
- Generated text.
- Played/heard delivery status.
- Interrupted or incomplete messages.
- Session identity.
- Timestamps.
- Actual cost/usage references where available.

A fading streamer is not durable history.

Do not persist raw microphone audio without a separate
explicit owner decision.

Respect existing storage boundaries and retention controls.

Do not synchronize transcripts to an external service
without authorization.

E4 — Transcript export

Provide owner-initiated local download/export.

At minimum:
- Readable text or Markdown export.
- Structured machine-readable export.

Include source attribution and clear uncertainty markers.

Don't invent missing transcript text or label an interrupted
response as fully delivered.

E5 — Existing UI preservation

Preserve:
- Accepted Event Horizon.
- TAI neural identity.
- Mini/full FLIP behavior.
- Shared production Radial Send To.
- Image-drop routing.
- Existing Gallery behavior.
- LocAI design language.
- Actual Voice & Session authority.

No unrelated navigation overhaul.

No global Universal Composer redesign.

No new competing dashboard or floating settings system.

GATE E ACCEPTANCE

- Proper siderail works.
- Intelligence/voice modes are understandable.
- Existing controls remain functional.
- Transcript history persists locally.
- Export works with correct attribution.
- Event Horizon remains visually intact.

============================================================
9. GATE F — TARGETED STABILIZATION AND SOURCE FREEZE
============================================================

Perform targeted deterministic verification of the
actual changed source.

Do not run the full release qualification grid.

Required test classes:

F1 — Local runtime
- Readiness and absent runtime.
- Wrong/incompatible model.
- Path configuration.
- Streaming.
- Warm model reuse.
- Cancellation.
- Crash/restart.
- Process cleanup.
- Resource limits.
- No cloud fallback.

F2 — Conversational TAI
- Typed and spoken turns.
- Local responder injection.
- Streaming text to speech.
- Playback truth.
- Interruption.
- Session switching.
- Stale event rejection.
- Text versus heard distinction.

F3 — Governor
- Structured schema validity.
- Existing Decision Lab cases.
- Complete evidence/choice processing.
- Tool eligibility.
- Free-first selection.
- Unknown cost.
- Abstention.
- No unauthorized execution.
- Prompt-injection rejection.
- Provider recommendation without automatic spend.

F4 — Gemini
- Free/Paid credential isolation.
- Account profile management.
- Readiness and consent.
- Provider protocol serialization/parsing.
- Sample-rate conversion.
- Real event mapping.
- Transcript continuity.
- Connection resumption.
- GoAway handling.
- Network failure.
- Quota/429 handling.
- No Free-to-Paid fallback.
- Usage receipts.
- Missing usage.
- Audio cleanup.
- No credential leakage.
- Existing Gemini Interactions compatibility.

F5 — Product surfaces
- Contextual siderail.
- Mode selection.
- Transcript persistence.
- Export.
- Accessibility.
- Light/dark themes.
- Narrow layouts.
- Existing Event Horizon.
- Existing Grok/Apple adapters.
- Gallery radial regression protection.

F6 — Economic authority
- Correct provider/model identity.
- Unknown does not become free.
- Explicit paid approval.
- Hard Stops.
- Correct source/pricing dates.
- No unearned billing claims.
- No unintended paid tool enablement.

F7 — Repository preflight
- Version verification.
- Typecheck.
- Production build.
- Release manifest completeness.
- New regression registration.
- Clean tracked source.
- Source SHA/tree identity.

Preserve all previous qualification evidence.

Do not change historical financial goldens to force passing
results.

No paid Gemini, Grok, Claude, OpenAI, or other provider
requests in deterministic tests.

============================================================
10. OWNER ACCEPTANCE AND REQUIRED HOLD
============================================================

Cloud-Sol must STOP after implementation and targeted
stabilization.

The following cannot be certified in Cloud-Sol's environment:

LOCAL QWEN OWNER SMOKE
- Actual M2 Pro warm TTFT.
- Warm tokens/second.
- Unified-memory pressure.
- Concurrent TAI graphics performance.
- Apple TTS playback.
- Stop/cancellation responsiveness.
- Real local source/tool retrieval.
- Actual Decision Lab usability.

GEMINI OWNER SMOKE
- Owner credential intake.
- Actual Free-project session.
- Actual Paid-project session, if separately authorized.
- Microphone/privacy consent.
- Real audio input/output.
- Interruption.
- Google usage/accounting receipts.
- Actual quota and billing behavior.

TAI OWNER VISUAL SMOKE
- Settings rail.
- Transcript history/export.
- Event Horizon preservation.
- Local intelligence presentation.
- Gemini speaking/listening behavior.

Do not fabricate browser/hardware/provider-live success.

Provide concise, reproducible owner-operated checks.

The owner operates their own Mac.

No Cloud-Sol, ChatGPT, Claude, Grok, Codex, or external
model is authorized to independently inspect or control
the owner's local computer, files, accounts, or processes.

Owner-run Terminal instructions may be provided.

Cloud-Sol must not request machine-control permissions or
treat repository access as Mac access.

The owner explicitly accepts or rejects actual hardware
and provider-live behavior.

============================================================
11. NONNEGOTIABLE PRESERVATION
============================================================

Preserve these accepted v6.8.3.5 behaviors:

- Full-size Event Horizon.
- Near-black maw and photon ring.
- Neural TAI identity.
- Smooth Grok listening/speaking visual responses.
- Gravitational mini/full FLIP.
- Black point and existing tuning.
- Grok Realtime existing capability.
- Apple native speech.
- Shared Gallery Radial Send To.
- TAI image-drop unsent drafts.
- Canonical provider capability registry.
- Existing financial authority.
- Ledger and receipt integrity.
- Governor evidence/protocol history.
- Owner approvals and consent boundaries.
- Historical qualification receipts.
- Single canonical project constitution.

KNOWN OPEN VISUAL FOLLOW-UP:

Mini TAI animation stutters at elevated volatility.

This is an accepted, nonblocking issue from v6.8.3.5.

Preserve it in the issue register.

Do not claim it was fixed.

Do not let it trigger an unrelated renderer redesign.

============================================================
12. EXPLICITLY OUT OF SCOPE
============================================================

Do not implement:

- GitHub Issues/Projects/Roadmap tool bridge.
- Autonomous GitHub issue creation.
- Full autonomous Hub execution.
- Unrestricted local filesystem exploration.
- Shell execution by the local Governor.
- Agent self-modification.
- Persistent self-training.
- A second independent agent framework.
- Another new Governor Protocol.
- Gemini Extended Thinking Live.
- Gemini 4 Argon intake.
- Meta Muse integration.
- Other Gemini Free-tier model expansion.
- Local Qwen image/audio/video understanding.
- A separate local multimodal pipeline.
- Global promotion of TAI.
- Universal Composer redesign.
- Historical Living Surface redesign.
- Rebuilding Gallery Radial Send To.
- Unrelated provider/model intake.
- Official executable desktop packaging.

These are independent future workstreams.

They must not be silently smuggled into v6.8.4.

============================================================
13. CLAIM-LEVEL ACCEPTANCE REGISTER
============================================================

Every requirement below must be individually classified
as PASS / PARTIAL / FAIL / OWNER-PENDING / BLOCKED.

Do not collapse them into one overall feature claim.

A01  Correct Qwen model/runtime identity.
A02  Managed local launcher lifecycle.
A03  Warm inference and text streaming.
A04  Cancellation and crash recovery.
A05  Memory/latency telemetry.
A06  Zero paid model API requirement.
A07  Owner hardware validation pending honestly.

B01  Real Qwen conversational responses.
B02  Qwen text delivered through Apple TTS.
B03  Genuine playback provenance.
B04  Natural interruption and cancellation.
B05  Conversation context/follow-ups.
B06  Accepted TAI visuals preserved.
B07  Correct responder identity.

C01  Canonical Governor Protocol preserved.
C02  Decision Lab integration.
C03  Real evidence and candidate completeness.
C04  Structured decisions and abstention.
C05  Conversational decision explanation.
C06  Existing authorized source inspection.
C07  Real free-first information retrieval.
C08  No unauthorized paid/delegated execution.

D01  Native Gemini 3.8 Live transport.
D02  Gemini Accounts Free/Paid profiles.
D03  Existing Paid Gemini connection preserved.
D04  Free credential isolation.
D05  Explicit data-egress/privacy consent.
D06  No Free-to-Paid fallback.
D07  Real audio/session/interrupt event handling.
D08  Resumption and lifecycle handling.
D09  Usage provenance and estimates.
D10  Canonical price/financial authority.
D11  Existing Grok/Apple/Gemini transports preserved.
D12  TAI Test Lab-only eligibility.

E01  Proper contextual settings rail.
E02  Truthful mode/intelligence selection.
E03  Durable locally owned transcripts.
E04  Owner-initiated transcript export.
E05  Existing Event Horizon and radial preserved.

F01  Targeted deterministic regressions.
F02  Version/typecheck/build.
F03  Clean source and manifest completeness.
F04  Checkpoint receipts.
F05  Owner smoke handoff.
F06  Complete unresolved issue register.

No silent deferrals.

If a claim cannot pass deterministically because owner Mac
hardware, credentials, microphone, or paid provider use is
required, classify it OWNER-PENDING with the exact acceptance
procedure.

If an implementation is incomplete, classify it PARTIAL
or BLOCKED and explain precisely why.

Do not label incomplete implementation OWNER-PENDING merely
to disguise missing code.

============================================================
14. CHECKPOINT AND DELIVERY REQUIREMENTS
============================================================

MANDATORY CHECKPOINTS:

GATE B:
Local Qwen launcher + actual conversational integration.

GATE D:
Governor/tool work preserved; Gemini Live Free/Paid
integration committed and stabilized to the applicable
targeted-test level.

FINAL:
TAI rail/history work, targeted stabilization, versioned
source freeze, and owner-smoke package.

At each checkpoint:

- Commit exact source.
- Push checkpoint where permitted.
- Report exact SHA and Git tree.
- Preserve passing test evidence.
- Report modified files.
- Report remaining claims.
- Preserve failed test logs.
- Avoid repeating completed tests unnecessarily.

Provide checkpointed source ZIP or equivalent recoverable
artifact inline where supported.

FINAL DELIVERABLES:

1. Fully version-bumped v6.8.4 source.
2. Full-history Git bundle or equivalent history-preserving
   source delivery.
3. Exact SHA and source tree.
4. Checksum manifest.
5. Targeted qualification receipts.
6. Complete claim-level acceptance matrix.
7. Owner Mac smoke procedure.
8. Gemini Free/Paid provider-live smoke procedure.
9. Current issue register.
10. Updated existing architecture/codemap/release documents.
11. Updated BUILD_STATE.md.
12. Updated RESUME.md.
13. Updated existing qualification/evidence index.
14. Explicit handoff to Cloud-Luna for later qualification.

Do not substitute a screenshot for functional evidence.

Do not substitute a mocked model for actual Mac
compatibility.

Do not substitute an unverified quota screenshot for a
successful provider session.

============================================================
15. FINAL DISPOSITION AND STOP RULE
============================================================

Cloud-Sol is authorized to:

- Audit source.
- Implement v6.8.4.
- Perform targeted deterministic regressions.
- Correct implementation defects within this scope.
- Commit stable checkpoints.
- Prepare owner acceptance.
- Prepare documentation and evidence.

Cloud-Sol is NOT authorized to:

- Run the full release qualification grid.
- Declare owner visual/live PASS.
- Make paid provider API calls.
- Access the owner's Mac.
- Change the integrated stable branch.
- Force-push.
- Rewrite historical evidence.
- Promote a candidate to the accepted baseline.
- Tag or package an official desktop release.
- Begin v6.8.4 follow-up branches.

After targeted stabilization, STOP.

Final engineering status must be one of:

IMPLEMENTATION COMPLETE / OWNER SMOKE PENDING

or

CANDIDATE / BLOCKED

with exact unresolved items.

The owner performs the real hardware and provider-live
acceptance.

Only after acceptance does Cloud-Luna perform the single
full clean uncached qualification of the frozen source.

Luna's qualification is independent.

Historical v6.8.3.5 qualification does not qualify v6.8.4.

Do not invent a successful release merely because the
application builds.

============================================================
16. SOURCE REFERENCES
============================================================

Canonical repository:
https://github.com/tylerboor-gif/LocAI-Studio

Gemini 3.8 Live model:
https://ai.google.dev/gemini-api/docs/models/gemini-3.8-live

Gemini Live API:
https://ai.google.dev/gemini-api/docs/live-api

Gemini Live WebSocket:
https://ai.google.dev/gemini-api/docs/live-api/get-started-websocket

Gemini Live session management:
https://ai.google.dev/gemini-api/docs/live-api/session-management

Gemini Live tool calling:
https://ai.google.dev/gemini-api/docs/live-api/tools

Gemini ephemeral tokens:
https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens

Official Gemini pricing:
https://ai.google.dev/gemini-api/docs/pricing

Official Gemini billing:
https://ai.google.dev/gemini-api/docs/billing

Official Gemini rate limits:
https://ai.google.dev/gemini-api/docs/rate-limits

Qwen local checkpoint:
https://huggingface.co/mlx-community/Qwen3.5-4B-MLX-4bit

MLX-VLM:
https://github.com/Blaizzy/mlx-vlm

Use official current contracts over historical assumptions.
Record material changes in provider documentation.

============================================================
FINAL OWNER DIRECTIVE
============================================================

We are giving TAI a real local brain.

The local model must be responsive enough to converse,
intelligent enough to use existing LocAI capabilities,
and disciplined enough to know when to delegate.

Free-first should be demonstrated through actual verified
costs and tools, not asserted by prompt.

Gemini Live is an alternative cloud conversational mode,
not a hidden dependency of the local assistant.

Do not unnecessarily rebuild systems that already work.

Preserve the accepted TAI visual experience.

Implement with appropriate engineering judgment, maintain
truthful receipts, deliver stable checkpoints, and stop
before final qualification.

BEGIN GATE 0.