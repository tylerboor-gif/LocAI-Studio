# v6.6.6.1 — Bootstrap Closure

**Finalization pass (recovery):** six source-audited release blockers closed; the machine appendix grew from 33 to 43 claims so none can pass again. See the bottom of this file.

**Qualification:** the run recorded in `docs/qualification/v6.6.6.1-qualification.json` · RELEASE · gate PASS · 44/44 plan claims accounted · 37 lanes proven · 0 contradicted · 2 OWNER_SMOKE · 1 LIVE_CANARY (optional).
Baseline: supplied `LocAI-studio_v6.6.6.zip` (SHA-256 `4c83b90d…`). Plan: `docs/LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md` (SHA-256 `e59fd6258540bf6c3f3bbd9057e57853faf7cddc512d8ee0aa0255faae99515e`, 44 claims). Full record: `docs/qualification/v6.6.6.1-qualification.md`.

## The build plan is the machine authority (§3)
- `bench/planClaims.ts`: deterministic fenced-YAML subset parser, no dependency, refuses unsupported syntax by plan line. Parser completeness is verified by an independent `- id:` recount.
- Frozen Plan Receipt (`Plan stale — replan required`) and Build Input Receipt (source fingerprint + starting version + plan SHA + claim-manifest SHA), minted at approval; execution stops on drift.
- The hand-maintained `REQUIRED_PLAN_CLAIMS` list is retired from the active path and preserved for historical v6.6.6 runs.

## Evidence comes from assertions (§4)
- `productionRefs` evidence-minting removed. Suites emit assertion packets via `LOCAI_EVIDENCE_FILE`; only passed assertions with an evidence kind count. Exit code decides pass/fail, never what was proved.
- Seven integrity gates. A profile that skips any owner of a required claim stays a checkpoint. Contained candidates' checks never leak evidence into the outer run.

## Planner Output Contract (§5)
- Live `a - b` defect fixed: the paid reply and receipt survive every failure path; schema validation before state transition; priced owner-only `Retry planning`; exactly one Lead turn per invocation.
- Provider-native structured output resolved from the real transport (none reachable on the Hub route) → strict JSON + deterministic recovery for fenced/prose/wrapped/bare shapes. Never invents a plan.
- Unknown role → Lead substitution is structural and visible (`requestedRoleId`, `RoleSubstitution[]`, Plan Review notice).

## Build From Plan (§6–§7, §11–§12)
- First-class Hub input: plan parsed and frozen at attach (and staged for disk). Lead receives path, SHA and literal claim ids. Many-to-many claim→task coverage; `Approve Plan` unavailable while a required claim is unmapped (gate recomputed, not cached).
- A Build From Plan job is not Complete when tasks settle: qualify (same launcher/grader as any Bench run) → red routes to Send to Hub for Fix → green permits the candidate package (`/heal/package` over existing export/diff, sidecar bound to receipt, claim manifest, final run). `completeBuildFromPlan` is the only path to done.

## Test Bench ↔ Hub loop (§8–§10)
- Arbitrary Candidate intake through the existing bounded staging; run lifecycle with tokens and polled status (a refused gate is `done`, not `failed`); Send to Hub for Fix carries failing assertions with source refs, commands, regression class and lineage; Mark as Baseline Candidate nominates, never promotes.
- One page title; structural-glass report from tokens; wider/full-height with internal scroll.

## Build Crew (§13, §A11)
- Master + three persisted children; master never rewrites a child; legacy `failover` normalised once (load and creation) and derived thereafter; children operable while off, not `aria-disabled`.

## Standalone identity (§A10)
- `bindJobToProject` is the one transition; Standalone is an explicit durable state that survives remount/reload and leaks no Project scope; rail renders Standalone and `job` output.

## Audio / GPT-Audio-1.5 (§14–§17, §20–§21, §A1, §A2)
- `AudioClipSource`: waveform, playback, scrub, handles, direct times, Play Selection stops at end. Injected-decoder materialization → frame-exact PCM16 WAV written into the contained workspace with two-sided hash verification. Real MP3/AAC decode is OWNER_SMOKE.
- One `audioWorkerPreflight` before fetch: derivative, range, 30s–3m tablature policy enforced, exact proven worker, Chat Completions only for GPT-Audio (negative guard, zero fetches).
- `gpt-audio-1.5` lives in `HUB_ONLY_MODELS`, consumed by Hub and Squad; Planner set derives from it; Interact/Projects/Roundtable never see it.

## Self-build golden fixture (§19) and single authority (§22)
- Real staged ZIP → frozen `BUILD_PLAN.md` → production planner → BIR → real `workspace_edit` → real `npm test` fails then passes → bench runner + grader RELEASE from the fixture's own packets → export + sidecar → original byte-identical; same job/workspace/ledger/receipt resume after interruption.
- `qualificationSummaryFrom` is the only counter: Releases derives from the promoted manifest in code; promotion and the renderer emit the manifest only.

## Owner smoke
See `docs/V6_6_6_1_OWNER_SMOKE.md`. Aesthetics (`bench.visual_contract`) and real browser codec decode (`audio.browser_codec_decode`) are the two OWNER_SMOKE items; the paid guitar canary (`tablature.musical_accuracy`) is optional and last.


---

# Finalization / recovery pass

Six blockers found by the owner's source audit of the first v6.6.6.1 package.
All 33 original claims preserved; 10 narrow claims added (43 total).

1. **Test Bench → Hub carried no evidence.** `Send to Hub for Fix` built a
   `RepairPacket` and discarded it, passing only a prose goal — a bug report,
   not a repair. `HubWorkspaceSeed` now carries `repairPacket`, the frozen
   plan and the failed candidate's contained workspace id; `HubJob` persists
   `repairContext`; the planner receives the claim ids, failing assertion ids
   and source refs; the board shows `Repair of Test Bench run <id>`.
2. **Baseline state was React memory.** Nominations vanished on reload and
   `promoteBaselineCandidate` had no caller. Now a durable store
   (`bench:baselines`) with `Accept as Baseline` as an explicit owner action.
   A later failed candidate still cannot touch the accepted baseline.
3. **Audio CDA fallback was copy, then briefly a fiction.** It is now a real
   path through the existing `requestDependency`/`approveDependency`/
   `acquireDependency` authority. The decode and cut happen inside the
   contained workspace using only the acquired tool, driven through the
   packages' own published API — `new <Class>()`, `await .ready`,
   `decodeFile(Uint8Array) → { channelData, samplesDecoded, sampleRate }`,
   `.free()` — for `@wasm-audio-decoders/flac`, `ogg-opus-decoder` and
   `mpg123-decoder`. An interim version required an invented `decodeToPcm`
   export that no package implements, which would have acquired a real package
   and then refused it; that contract is deleted and a regression forbids its
   return. Formats with no real bounded package have no entry and the product
   says so.
4. **Repair of an external candidate started from nothing.** A failed candidate
   that was not a Build From Plan workspace had no lineage to reuse, so the
   repair job began empty. `/heal/stage-path` now builds the fixed copy from
   the exact file the run qualified, through the existing staging authority,
   and reports rather than pretends when that file has moved.

5. **The accepted baseline could not be used.** `acceptedBaselineSource()`
   existed with no caller. New Run now offers *Use accepted baseline* whenever
   its source is still recorded, so promoting a baseline means something.

6. **Squad forced every recommendation through `modality: 'text'`.** An audio
   task can now be requested directly; the catalog narrows to models that
   accept audio while still requiring text output.

7. **Planner could not see who can hear.** `gpt-audio-1.5` now has a registered
   profile (`modalities.audio: true`), so Squad no longer falls through
   `unknownProfile()`. The planner roster carries per-worker audio capability
   and an audio job names its eligible workers. Execution preflight still
   blocks independently.
8. **Golden fixture hand-wrote the sidecar.** It now calls the production
   `/heal/package` route and asserts what production produced, including
   version truth bumped through the real edit path.
9. **The shipped ZIP was not the qualified tree.** `scripts/release-package.mjs`
   builds from the same normalized file set Test Bench uses for identity,
   recomputes the fingerprint from the archive's own entries, and refuses
   delivery on any difference. `.git`, `node_modules`, `dist` and `.locai` are
   excluded. A matching file count is not accepted as identity.

10. **The shipped ZIP was missing the built app.** `dist` was wrongly treated as
    build debris, contradicting `scripts/heal/exportZip.mjs` ("`dist` IS
    included when packaging") and shipping a package less than half the size of
    the baseline. The archive now ships the built app and refuses a tree with
    no `dist/index.html`; identity still excludes it so a rebuild cannot change
    what was qualified.


---

# Self-build entrance correction (§A13)

ZIP intake was being treated as the canonical entrance for LocAI building
LocAI. It is not. LocAI already registers its running source as the repository
root `LocAI (This Repo)` / `self`, and `healStageRoot` already copies a
registered root into a contained workspace without editing the live repo.

Canonical flow: `LocAI (This Repo)` → registered repo/root intake →
`healStageRoot()` → contained fixed copy → Prepared Repository/index →
Build From Plan → workers operate only on the contained copy → deterministic
verification / Test Bench → candidate package.

The live root is read-only source authority for this workflow. ZIP/folder
intake is unchanged and still required for external projects, unregistered
repositories, portable source and immutable candidate/baseline artifacts; both
entrances converge on the same contained-workspace execution path.

Repair restages the exact failed contained workspace with its frozen plan and
failed evidence — it does not restage `LocAI (This Repo)` and does not ask for
another ZIP. `LocAI (This Repo)` is a valid starting source and never an
accepted baseline, because it is mutable: live root = build input, contained
workspace = execution truth, candidate ZIP/snapshot = release output, accepted
immutable snapshot = future comparison baseline.

New claim `selfbuild.registered_repo_source` proves a registered root is staged
into a contained workspace and the original root comes out untouched. The
golden fixture now enters through a deterministic registered root rather than a
prebuilt ZIP, and still finishes on the production candidate-package path. No
parallel plumbing: `sourceIntake` / `intakePrepared` / `healStageRoot` are
reused. 44 claims.

Also closed in this pass: repair no longer reuses the failed job's id (lineage
by staging, not impersonation); external red runs carry a real executable
`FrozenPlanReceipt` rebuilt from the plan the run recorded and SHA-checked;
accepted baselines freeze a content-addressed immutable snapshot; the CDA
decoder is loaded via its resolved entrypoint rather than a directory import;
the golden fixture calls the one production packager; failing command output
travels with the repair packet; and a whole-file audio source no longer claims
a contained path that was never written.


---

# Pre-smoke audit pass

Twelve findings from the final source audit, all closed in place.

1. **Repair identity.** The repair job no longer reuses the failed job's id.
   Lineage is carried by staging the exact failed contained workspace (or the
   exact failed candidate file) into the repair job's own workspace, with the
   frozen plan and failed evidence. Planning is BLOCKED until candidate staging
   has succeeded and a real frozen plan with claims is bound — a paid Lead turn
   against an unbound repair job is money burned, so `planningBlockers` refuses
   before any provider call and the board says which binding is missing.
2. **Baseline immutability.** Freezing a directory candidate now verifies the
   live tree still fingerprints to the nominated SHA before archiving, and
   refuses if it drifted. The content-addressed snapshot is persisted and is
   what future Bench runs use.
3. **Root ids end to end.** `self` is the identity and `LocAI (This Repo)` is
   only the display label. The real `rootId` travels intake → snapshot →
   contained source → code job → Build Input Receipt.
4. **Standalone identity.** The durable draft is now the ONLY reader of a job's
   project binding in the composer. Component-local state was a second copy of
   the same fact and won on any path that re-derived it, so an explicit
   Standalone selection could fall back to Project #1 across a rerender or
   remount. It cannot now: `projectId` is derived from the draft whenever one
   exists, and the initial composer scope resolves a standalone draft to no
   project rather than to the first one.
5. **Build Crew layout.** The preference rows are one grid: label, control and
   status pill align in fixed columns, so `On · inactive` no longer floats at a
   different horizontal position from `On`. State behaviour is unchanged.
6. **Audio controls.** `Play Selection` is renamed `Preview Selection` and
   plays only that region. The two full-width range sliders are gone — `Start
   (seconds)` and `Stop (seconds)` express the same contract precisely, sit
   beside each other, and are clamped so they cannot cross. The waveform,
   its drag handles and the highlighted region are unchanged, as is the
   materialization contract underneath.
7. **Test Bench surface.** The page-sized opaque slab is removed. The report is
   structural glass over the hex backdrop, legible in both themes from defined
   tokens, uses the available width and height with internal scrolling, and
   drops the redundant subheader. Proven, Contradicted, Unaccounted, the
   human/provider queue, the release gate and Baseline Candidate now explain
   themselves in focusable tooltips instead of another wall of copy.
8. **Audio CDA fallback** retains the real approved tools and the resolved
   decoder entrypoint; the directory-import regression is covered by a test.
9. **Golden self-build fixture** uses the one shared `/heal/package`
   implementation, and enters through the registered `LocAI (This Repo)` root.
10. **Repair evidence** carries actual failing stdout/stderr alongside claims,
    assertions and source refs.
11. **Audio provenance** never claims a contained path unless those bytes exist.
12. **Documentation truth.** Stale claim counts, run ids and plan SHAs are gone;
    every surface derives the promoted run from
    `docs/qualification/v6.6.6.1-qualification.json`.


---

# Final source-audit items

1. **Baseline freeze worked for ZIP candidates and failed for every directory /
   current-tree candidate.** The route called `packageRelease`, which demands a
   promoted qualification manifest to gate against — but freezing a baseline is
   not a release, so no such manifest exists and the call threw before the
   archive was written. "Accept as Baseline" reported "could not be archived".
   Archiving and verifying-against-a-release are now separate functions:
   `writeCandidateArchive` writes the immutable snapshot with no manifest
   involved, and `packageRelease` is that plus the release gate. The pre-freeze
   candidate-SHA drift check is retained and still runs first. The regression
   exercises the production archiver on a current-tree-shaped candidate — no
   injected fake freeze — and asserts the snapshot is byte-identical in identity
   to the nominated candidate and carries no VCS.

2. **Test Bench height chain and action band.** `hub-bench` used the default
   scrolling `.main-content` and `.bench` never flex-filled its KeepAlive
   mount, so the report terminated partway down the viewport and the outer page
   scrolled. It now follows the same bounded-page principle as Hub: main-content
   does not scroll, the page mount is `min-height: 0`, `.bench` is
   `flex: 1 / min-height: 0 / overflow: hidden`, and `.bench-card--report` owns
   the internal scroll. The leftover page-width opaque action band is gone: the
   `New run` / `Runs (n)` / `Report` controls are a compact sticky glass cluster
   in the upper right of the content frame, using the same structural-glass
   language as the report, legible in both themes, reachable while the report
   scrolls beneath it, with focus rings and tooltips intact and report content
   padded clear of it. Controls and behaviour are otherwise unchanged.
