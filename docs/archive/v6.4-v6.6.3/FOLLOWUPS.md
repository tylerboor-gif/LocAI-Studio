# v6.4.8 scope notes

Release blockers are tracked in BUILD_STATE.md, not deferred to another version. The full v6.5 book benchmark, autonomous repair and general artifact runtime remain intentionally deferred by the supplied plan. Existing historical follow-ups below have not been reopened or re-researched.

# v6.4.2 follow-ups

Non-blocking discoveries, parked rather than pursued (§0).

1. **Qwen3.8 per-region Web Search (closed limitation D13).** First-party sources conflict;
   it remains `unknown`, fails hard requirements and exposes no control. Do not reopen without
   conclusive current first-party evidence from both the model and capability pages.
2. **Pricing still to retrieve** — GLM-Image per image, CogVideoX video, Qwen Image `qima_*` USD
   tiers, Wan 3.0 per second. Each is modelled as `basis` with a `null` rate today, so spend
   reports Unknown rather than $0. Retrieval turns them on without a schema change.
3. **GLM-5.3-Flash exact context** (1M vs 1,310,720) — profile carries max output only.
4. **Legacy Alibaba config values.** A v6.4.1 profile storing `International`/`China` is
   preserved verbatim and shows as an incomplete connection, prompting the user to pick a
   real region. No silent mapping was applied because `International` maps to Singapore,
   the most expensive region, and guessing that on a user's behalf is a billing decision.
5. **Memory `delete`/`rename` scope checks outside Projects.** Carried from v6.4 follow-ups;
   Hub now gates deletion outside the run tier at the consent layer, but the underlying
   `resolveScope` contract for Roundtable/run scopes is unchanged.
6. **Ledger `usd <= 0` rows.** Telemetry now records zero-cost executions that the ledger
   still filters. If a $0 spend row is ever wanted in the Spend view, the filter in
   `recordLedger` is the single place to change.
7. **Artifact registration for Project-generated images** — carried from v6.4.
8. **Live owner smoke for new providers.** Confirm Z.ai streaming/tool response shapes and Alibaba's
   workspace-scoped API behavior. Alibaba creative filing now uses exact URLs observed in authenticated
   responses rather than a derived result-host allowlist. Do not speculate from user network location.

## From v6.4.3

- **`repoRel` symlink comment is inaccurate** (`scripts/dev-local.mjs`). It says
  `resolve()` has "already followed" a symlink target; `resolve` is lexical and
  follows nothing. The `/repo/*` bridge therefore contains by string prefix, not
  realpath. The v6.4.3 job workspace does it correctly (`containedPath`), and the
  repo bridge is gated by explicit human approval per write, so this is not an
  open hole — but the two should use one containment helper.
- **Workspace run output is captured, not streamed.** A long build reports only
  at completion. Streaming would need a progress channel the Hub does not have.
- **General artifact collection/runtime.** v6.4.3.1 registers only the concrete
  workspace path from a passed declared artifact check. Discovering undeclared
  outputs, rendering arbitrary artifact types and autonomous repair/replanning
  remain v6.5 work.

## From v6.4.4.1

- **Owner runtime certification.** Run the free shell/navigation lap first. Only
  after it passes, run one cheapest GLM Image and then one cheapest Qwen Image
  canary. Neither provider workflow is claimed live-green by deterministic tests.
- **`headerAside` ownership.** The prop is not involved in the recovered loop or
  listed shell geometry defects. Its legacy inline cast remains a separate,
  non-blocking cleanup; do not reopen the redundant secondary page-heading system
  as part of this recovery release.

## From v6.4.5

- **Qwen Edit Sessions.** The existing `EditSessionWorkspace` directly imports
  xAI models, source limits, prices and `generateImage`/`generateMultiImageEdit`.
  Adding Qwen there is not a narrow submitter swap, so v6.4.5 keeps Qwen's
  explicit I2I/Result Set/Redo workflow and leaves a provider-neutral session
  adapter for a later deliberate build.
- **Z.ai hosted image editing.** The integrated hosted GLM-Image contract remains
  text-only. Do not infer I2I support from the open model family.
- **Wan and CogVideoX runtime certification.** Deterministic request, archive and
  restore contracts pass; no paid live canary was run. Their creative rates also
  remain Unknown until first-party rate evidence is available.

## From v6.4.6

- **Optional semantic Project index.** Deep Work v1 intentionally stops at deterministic lexical search. If generalized later, Project vectors must use a namespace isolated from Gallery and require explicit opt-in.
- **OCR and high-fidelity document rendering.** Scanned PDFs are preserved and flagged `no-text`; DOCX rendering is semantic, not Word-layout fidelity. OCR, comments/tracked changes and embedded-object rendering are future document work.
- **Streaming workspace verification output.** Safe scripts currently report when complete. A progress channel can be added without weakening the allowlist/timeout/realpath boundary.
- **General artifact discovery.** v6.4.6 registers outputs named by passed deterministic checks. Undeclared artifact discovery and autonomous repair/replanning remain outside this release.
- **Owner-run lowercase behold.** The static SVG benchmark is configured and structurally checked but deliberately not executed during the no-paid-calls build session.

## From v6.4.7

Recorded, not built (plan §22):

- Projects management/Account surface — workspace-specific future design.
- Compare management/Account surface — comparison-specific future design.
- Active Project retrieval-source UX when switching files mid-chat — earmark for
  the Projects redesign; current message syntax/context remains sufficient.
- Study the Design Sprint stance's structured verdict parsing, visual note and
  telemetry subtext as a possible future stance-output framework. Explicitly not
  inspected or reworked in v6.4.7.
- Advanced DOCX fidelity gaps exposed by real manuscripts — evaluate only if
  `docx-preview` or the current parser fails an owner document.
- Scanned-PDF OCR as a future selectable local/advanced processing option.
- Full v6.5 multi-agent book proofreading/editorial benchmark.
- Future artifact runtime / interactive Behold targets beyond editorial.
- Broader provider/account ops redesign.

### Noted while working in v6.4.7

- `24-v647.css` already carries the Task Inspector drawer, Recommendation Engine
  elevation and Squad filter styles for v6.4.8. They are inert until those
  components adopt the class names, so v6.4.8 is a component change, not a fresh
  CSS pass.
- The prepared-search seam takes an injectable `loadIndex` so staleness and
  mixed-path behaviour can be proven without IndexedDB. Production passes nothing
  and gets the real loader. Worth keeping when the seam is extended.
