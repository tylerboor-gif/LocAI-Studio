# Cloud-Sol — LocAI v6.8.5.2 Corrective Continuation & Final Engineering Delivery

**OWNER AUTHORIZATION: RESUME AND COMPLETE EXISTING BUILD**

Repository: `tylerboor-gif/LocAI-Studio`

Existing Opus branch: `claude/inspiring-shannon-zuwzac`

**Exact starting checkpoint:**
`41d5ad8379d17c76444c8b0107b07d4116a1f603`

Qualified predecessor: v6.8.5.1, commit `369e2685ccb26a1496aad0306d8410f8ff8d94cd`

Target version: **6.8.5.2**

## Mission

Opus completed and pushed Gates A, B, C, D and initial E1. He exhausted his available session budget during the owner visual correction hold.

**Your assignment is to complete the existing build, not rebuild it.**

Preserve all working implementations, earlier passing regressions, screenshots, receipts and claim identifiers.

The owner has reviewed E1 and identified specific corrections.

You are authorized to implement these corrections, complete Gates E2/E3 and Gate F, and deliver a frozen engineering candidate for independent qualification by Cloud-Luna.

**No full qualification grid. No merge to main. No RELEASE designation.**

---

# CHUNK I — CLOUD-SOL IMPLEMENTATION

## 1. Resume safely from Opus

Read only the relevant existing handoff and source:

- `docs/build-contract/v6.8.5.2/HANDOFF.md`
- `docs/build-contract/v6.8.5.2/GATE_A_MATRIX.md`
- `docs/build-contract/V6_8_5_2_QUALIFICATION_CLAIM_DELTA.md`
- Existing Gate E1 visual evidence and measurements
- Relevant source components for the corrections below

Verify that checkpoint `41d5ad8` is available and is descended from the qualified v6.8.5.1 baseline.

Work in an isolated branch from that checkpoint, unless your environment explicitly permits continuing Opus's branch.

Do not overwrite or force-push Opus's history.

Avoid broad architectural rediscovery, dependency changes, unrelated cleanup or repeat testing of already-qualified unaffected functionality.

## 2. Universal Composer controls

### Voice selection pill

Add a compact **Voice** pill to the Universal Composer control row.

Use the existing voice discovery, selected transport, voice preferences and session state in `TestLab.tsx`.

Requirements:

- Display the currently selected voice.
- Allow choosing supported voices for the selected transport.
- Preserve existing persisted voice preferences.
- Respect session-bound voice changes.
- Do not duplicate voice-selection state.
- Do not create or reconnect a provider session merely by opening the menu.
- Show unavailable/unsupported options truthfully.

### Check Readiness pill

Replace the composer-specific **Check Names / Refresh Names** pill with **Check Readiness**.

Wire this to the existing `probe(mode)` readiness infrastructure in `TestLab.tsx`, using the currently selected transport.

Report readiness and meaningful failure reasons.

Do not start sessions, spend money, or modify consent when checking readiness.

Preserve the existing model-name refresh capability elsewhere if other workflows still depend on it. This replacement is scoped to the TAI composer.

## 3. Universal Composer geometry

The owner wants the main composer **wider and lower** in the TAI Companion stage.

Current long prompts risk pushing or shrinking TAI's Event Horizon.

Implementation requirements:

- Position the composer toward the bottom of the available stage.
- Increase its width on desktop without violating responsive bounds.
- Keep TAI's stage/Event Horizon dimensions stable while typing.
- Permit bounded multiline expansion.
- After the maximum editor height, scroll internally.
- Do not recenter or reposition TAI when text wraps.
- Preserve the exact canonical draft, commands, routing, keyboard behavior and consent semantics.

Test 42-character, 300-character and 1,000-character prompts, including multiline text and constrained viewport widths.

**Acceptance:** typing or wrapping must not change the Event Horizon's measured rectangle.

## 4. CRITICAL — Genuine honeycomb deformation in Lit mode

**Confirmed root cause:**

`src/surface/tier.ts` maps:

- Living → WebGL
- Lit → Canvas2D
- Calm → static Canvas2D

`SurfaceField.tsx` currently reports live void deformation only for the Living/WebGL tier.

The existing WebGL warp therefore does not operate in the owner's preferred **Lit** mode.

The owner uses Lit because Living's ambient animation is excessively active.

### Required corrective implementation

Preserve the existing single Surface Field renderer architecture.

For Lit, extend the existing `renderer.canvas.ts` path to draw the honeycomb geometry with a bounded displacement around the active composer.

**Implementation specification:**

Use the existing `voidField.ts` geometry and its signed-distance/falloff parameters.

Within the composer perimeter band, compute displaced hexagonal lattice geometry and draw the affected edges as Canvas2D paths.

The remainder of the background continues using the existing efficient tiled lattice.

Ensure the original undistorted hexagon lines are not simultaneously painted through the deformed region.

The displacement must transition continuously to the untouched background at the perimeter of the effect.

Cache or precompute the affected local geometry when the composer is opened, moved, resized or dismissed.

Do not recompute the field on each keystroke or animate the full canvas continuously merely to maintain the void.

Preserve existing Lit pointer lighting, fallback behavior and performance limits.

**Prohibited shortcuts:**

- Changing the user's Lit setting to Living.
- Adding another full-screen canvas or WebGL context.
- Painting a fake decorative honeycomb ring.
- Using expensive per-pixel JavaScript distortion.
- Disabling GPU-busy, reduced-motion or frame watchdog protections.

### Visual requirements

Both Full and Mini composers must:

- Have a pure black `#000000` interior in both themes.
- Genuinely bend the surrounding honeycomb.
- Have a subtle, clearly visible neutral illuminated rim.
- Appear recessed into the surface, not floating on a glass card.
- Avoid provider accent colors.

The deformation should be **less pronounced than around TAI himself**, but unmistakably present.

Living retains its existing shader path.

Lit gains the new bounded Canvas2D geometry deformation.

Calm/reduced-motion retains an honest static carved opening; do not create moving effects merely to satisfy visual appearance.

GPU-busy fallback and accessibility behavior must remain truthful.

## 5. Edge illumination

The current CSS defines rim and lip shadows, but the owner reports insufficient visible depth.

Refine `71-v6852-void.css` using restrained neutral lighting.

Provide readable contrast in light and dark modes without changing the black interior.

Avoid bloom, blur-heavy effects, excessive white outlines or provider-colored decoration.

Test the actual composite against both background palettes rather than only inspecting the CSS values.

## 6. Model settings rail typography

The owner's screenshot demonstrates a cramped layout in the Qwen settings panel.

Confirmed source:

`70-v6852-tai-models.css`

Current `.taui-model-truth` uses a two-column definition layout unsuitable for narrow rails.

Change the Thinking, Context Window, and Top-K/min-P/repetition-penalty sections to vertically stacked entries:

- Setting title and Fixed/Unwired status together.
- Actual setting/value beneath where appropriate.
- Readable description on a separate line.
- Adequate line height and spacing.
- No narrow column crushing or word-by-word wrapping.

Keep the rail compact, scrollable and consistent with LocAI's existing design system.

Do not alter the meaning of any model capability or create controls for unsupported parameters.

## 7. Theme decision — already investigated

The planner has verified that LocAI currently follows macOS light/dark appearance through `prefers-color-scheme`.

A manual application-wide theme override is not presently established in the inspected implementation.

**Do not spend time auditing or implementing a new global theme system in this build.**

It is deferred to a separately scoped UI enhancement.

Nevertheless, the Void Composer must look correct in both system-provided themes and remain black in both.

## 8. macOS 27 continuity — preserve, do not expand

The original v6.8.5 contract already implemented versioned brain and native Senses interfaces intended to accommodate macOS 27.

A planner source audit, including the missing future-proofing addendum, is preserved in GitHub issue #69.

Do not commission another macOS 27 architecture investigation in this build.

Do not regress:

- Versioned Brain/Capability/ImageSource contracts.
- Apple `SystemLanguageModel.default`.
- OS-managed model identity/readiness.
- Native broker protocol and consent.
- Existing Apple/Qwen hybrid routing.

Do not introduce macOS 27-only APIs or require an OS upgrade for v6.8.5.2.

A separate compatibility check will occur when the owner upgrades macOS.

## 9. Owner visual checkpoint

After implementing the corrections above:

Push one durable corrective checkpoint.

Provide genuine application screenshots/evidence for:

- Full Void in Lit/light.
- Full Void in Lit/dark.
- Mini Void in Lit/light.
- Mini Void in Lit/dark.
- Deformation enabled versus disabled at identical geometry.
- 1,000-character prompt with unchanged Event Horizon dimensions.
- Corrected model settings rail.
- Voice and Check Readiness composer pills.
- Static reduced-motion presentation.

Include actual measurements where possible.

**STOP for owner visual acceptance.**

Do not begin a large additional visual styling pass without owner feedback.

## 10. Complete Gates E2, E3 and F after visual approval

After owner approval, complete remaining E2/E3 behavior and final engineering closeout.

Preserve one Universal Composer implementation and one session/permission/financial authority path.

Complete all necessary version changes:

- `package.json` → `6.8.5.2`
- Release manifest and qualification registrations
- Relevant source/version constants
- In-app release notes/history
- Build-state and resume pointers
- v6.8.5.2 engineering handoff
- Claim-to-test mapping
- Issue #69 implementation evidence and status
- Final source fingerprint and SHA

Do not rewrite older versions' immutable qualification evidence.

Status must remain **ENGINEERING CANDIDATE / NOT INDEPENDENTLY QUALIFIED**.

## 11. Engineering regression policy

Use focused tests and directly affected regressions only.

Verify at minimum:

- New Lit deformation geometry and bounds.
- No duplicate lattice/renderer.
- Light/dark black interior.
- Mini/full ownership and focus.
- Reduced-motion behavior.
- Composer control wiring.
- No spend or session side effects from readiness/voice menus.
- Long-prompt geometry stability.
- Narrow-rail readability.
- Version consistency, typecheck and production build.

Preserve all existing passing evidence from Gates A–D.

If a failure occurs, diagnose and correct only the affected implementation and tests. Do not run the entire qualification grid.

Document any inherited lint debt separately.

### Final Cloud-Sol delivery

Provide:

1. Exact pushed final branch and commit.
2. Fully version-bumped v6.8.5.2 source.
3. Complete build contract and release notes.
4. Focused test results and receipts.
5. Updated owner-Mac smoke instructions.
6. Open issues and unverified claims.
7. A concise independent-qualification handoff for Luna.

No merge, tag, RELEASE promotion or paid provider smoke without separate owner approval.

---

# CHUNK II — CLOUD-LUNA INDEPENDENT QUALIFICATION

**Future assignment only. Cloud-Sol must not execute this full grid.**

Once the owner accepts the visual/native corrections and freezes the candidate, Luna will:

- Verify exact candidate SHA, source ancestry and release manifest.
- Run the complete release grid uncached using bounded parallel-suite execution.
- Preserve each passing suite/file's original evidence.
- Stop scheduling additional tests on the first failure.
- Return failure details for owner/planner investigation.
- Never independently rewrite tests or production code.
- Resume incomplete coverage after approved corrections, rerunning only failed and demonstrably affected tests.
- Reconcile all claims, financial/Governor invariants and owner-Mac exceptions.
- Deliver PASS/BLOCKED/FAIL with original receipts and checksums.

Only after independent qualification and owner signoff may v6.8.5.2 be considered for promotion to `main`.

---

## Final instruction

**Resume from `41d5ad8`. Preserve the substantial completed work. Fix the owner-observed E1 problems. Finish E2/E3/F. Deliver an independently qualifiable v6.8.5.2 candidate.**

Spend implementation effort on verified gaps, not rediscovering requirements.

No unnecessary rework, no surprise architectural expansion, no full-grid repeats and no unearned release declaration.