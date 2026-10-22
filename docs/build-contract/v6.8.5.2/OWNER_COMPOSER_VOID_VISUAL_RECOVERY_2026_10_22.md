# LocAI v6.8.5.2 — Composer Void Visual Acceptance Recovery

**OWNER-AUTHORIZED CORRECTIVE IMPLEMENTATION — CLOUD-SOL**

Repository: `tylerboor-gif/LocAI-Studio`

Engineering branch: `fix/v6.8.5.2-e1-owner-corrections`

Last frozen product source: `95ba22fd9e90abeb8f153c816d1394e52393c76b`

Last recorded engineering documentation checkpoint: `edd42cdbc6ced3955c98bacaded23b4a493a3e72`

Qualified predecessor: v6.8.5.1, `369e2685ccb26a1496aad0306d8410f8ff8d94cd`

Target: **v6.8.5.2 — Gate E owner acceptance**

## Scope and source of truth

Gate E1/E2/E3 has been declared engineering-complete, but repeated owner-Mac reviews have **not accepted its visual presentation**.

This is a bounded corrective implementation. Preserve all completed Gates A–D, functioning native Senses, model configuration, local vision, interruption handling, Governor authority, previous tests and evidence.

**Approved visual reference:**

[GitHub — Composer-only visual specification](https://github.com/tylerboor-gif/LocAI-Studio/blob/evidence/v6.8.5.2-composer-void-visual-reference/docs/build-contract/v6.8.5.2/evidence/composer-void/APPROVED_VISUAL_REFERENCE.md)

Original approved light/dark image SHA-256:

`37d082d48e2ed158042131f28866dcca0448af8fa0faac9feb2d3e2f12ef2a97`

The PNG is the **composer design target only**. Its illustration of TAI, the stage, sidebar, surrounding lighting, and other graphics must NOT be interpreted as authorization to redesign those systems.

Obtain the owner's original PNG and place its exact verified bytes at the intended Git path if made available. Do not generate a replacement and claim image parity.

---

# CHUNK I — CLOUD-SOL IMPLEMENTATION

## 1. The fundamental appearance: a hole beneath the webpage

The Universal Composer must no longer look like a black rectangular card floating over LocAI.

It should appear as an opening in the honeycomb surface, exposing a completely black layer beneath it.

The visual geometry is an elongated, gently rounded capsule/rounded rectangle—not a perfect ellipse.

**Required:**

- Pure black `#000000` interior in both themes.
- A clean readable editor and controls inside the opening.
- An unmistakable impression that the backdrop terminates at the opening and the composer exists underneath.
- Thin localized deformation of actual background hex geometry.
- Restrained illuminated aperture edge, visible in both themes.
- TAI remains the dominant visual presence.

Do not introduce a duplicate renderer, canvas, generalized animation engine, or new design system.

## 2. Composer-only spaghettification

**Source RCA already established:**

- `src/surface/voidField.ts` currently defaults to a 44px distortion band and 22px displacement.
- `voidLattice.ts` computes bounded lattice displacement.
- `renderer.canvas.ts` draws a Lit-mode local patch.
- `field.glsl.ts` owns the Living shader equivalent.
- The existing attenuation/rim treatment does not produce the approved visual result at normal owner-Mac scale.

**Target behavior:**

Only the hexagonal cells immediately touching the composer should deform.

The effect should resemble a very thin strip of material being drawn underneath the aperture's rim.

- Keep deformation to roughly the **first adjacent hexagon row**, not a large radial field.
- Start with a tightly bounded, cell-relative transition corresponding to approximately 12–24 CSS px at the current owner viewport.
- Prefer a pronounced inward pinch at the edge and rapid return to untouched geometry, rather than a faint effect spread across a wide region.
- Hex segments must terminate or fade as they enter the opening.
- Outside that narrow band, the lattice should remain in its original position and brightness.
- Preserve the existing single-pass WebGL and bounded cached Canvas2D paths.

The numbers above are initial engineering bounds, not proof of visual success. Scale against actual hex cell size.

**Lighting:** A thin, restrained neutral lip and immediate adjacent highlights should create believable depth.

In light mode, the lip may catch pale warm/cool reflected light. In dark mode, sufficient cool-white/blue illumination should prevent the opening from disappearing, but **no strong continuous photon ring**.

Do not produce a second gravitational distortion competing with TAI.

**Lit mode is the primary acceptance target.** Living and static/reduced-motion behavior must remain correct and truthful.

## 3. Fix the composer footer structure

**Confirmed smoking gun:** `LabComposer.tsx` currently renders `.taui-composer-bar` and `.taui-composer-status` as separate DOM blocks.

The CSS gives the status block a separate fixed 34px row.

That structure contradicts the requested layout.

Replace it with **one unified horizontal footer**:

`Destinations | Voice · Lee | Check Readiness | compact passive status | eligible action`

Requirements:

- One row at the owner's normal desktop viewport.
- Consistent pill height, alignment, typography and spacing.
- Controls grouped on the left, compact status toward the right.
- No reserved empty action slots.
- No separate full-width explanatory status row.
- No passive status popover covering TAI.
- No resizing when checking readiness, changing models or loading voices.
- The voice pill displays human-readable loading/loaded/unavailable states.
- Extra-long status information is handled truthfully in existing details/diagnostics rather than pushing the composer outward.

**Remove the misleading subtext disclosure.**

The current `<details><summary>…</summary></details>` has no expandable content. Remove that structure and use normal accessible status text.

Do not replace it with another fake caret or inert control.

## 4. Restore sensible proportions

The current Full Composer maximum width is 740px. The owner finds it undersized at the normal desktop viewport; earlier near-full-stage versions were excessively wide.

Use **approximately 840px as the roomy-desktop target**, while bounding actual width by available center-stage space.

- Preserve the qualified experiment-pane width.
- Maintain the accepted lower position.
- Keep TAI's Event Horizon size and stage placement unaffected.
- Editor input can grow vertically within a bounded limit and then scroll internally.
- The toolbar/status footer stays stable when content changes.
- No massive empty black area.
- Do not enlarge the composer to compensate for bad control layout.

Mini uses the **same composer architecture and visual language**, with compact controls appropriate to its smaller footprint.

At constrained widths, shorten labels and status intelligently rather than allowing accidental orphan rows.

## 5. Restore Mini TAI hover and click reactions

**Verified RCA:**

`TaiCompanion.tsx` mounts a transparent `.tai-dock-summon` button over the Mini orb.

The actual TAI scene receives pointer events on its underlying host in `taiScene.ts`.

The overlay intercepts those pointer events, starving the existing visual hover and click reactions.

Fix that event-target conflict.

Required outcome:

- Hovering Mini TAI visibly triggers his existing hover response.
- Hover alone does **not** summon the composer.
- Clicking Mini TAI triggers the expected visual reaction **and** opens the composer.
- Intentional keyboard summon and accessible naming continue working.
- Dragging does not cause accidental summons.
- No duplicate scene, synthetic double activation, provider call or financial action.

Preserve TAI's existing ripple, particle, node highlighting and focus semantics.

This is a presentation/input regression, not permission to change his intelligence or session controller.

## 6. Preserve completed E2/E3 functionality

Do not reopen already working functionality unless directly affected by these corrections.

Maintain:

- One canonical Full/Mini composer draft.
- Correct destinations, slash routing and unsent-plan semantics.
- Actual selected-transport readiness probing.
- Existing voice preference persistence.
- Click-to-summon and Escape/focus behavior.
- No hover-triggered Mini opening.
- No unauthorized sending or session creation.
- Stable Event Horizon geometry.
- Proper reduced-motion/static fallback.

## 7. Verification must prove the owner-visible result

Execute focused affected regressions only. No full qualification grid.

Add or update specific tests for:

1. Buttons and status physically sharing one footer row in Full and Mini.
2. No empty disclosure caret.
3. Stable composer rectangles across readiness, model switching and voice discovery.
4. Event Horizon geometry unchanged by long prompts.
5. Mini pointer hover reaching the real visualization.
6. Mini click causing both visual response and deliberate composer summon.
7. Thin-band geometry and no deformation outside its bounded region.
8. No extra renderer, cloud calls, spending or consent changes.

Provide genuine rendered application screenshots of both composers in **Lit/light and Lit/dark**, showing the approved localized edge treatment at normal display scale.

Include a close-up, but do not rely on pixel-difference images or magnified views to prove perceptibility.

The effect must look convincing in the normal full-stage screenshot.

Record source identity, actual visible measurements, test exit codes and remaining limits honestly.

## 8. Completion boundary

Push a durable final corrective Gate E checkpoint.

Deliver:

- Exact source SHA and branch.
- Focused test receipts.
- Updated Gate E handoff.
- Full/Mini light/dark rendered visual evidence.
- Original reference-image hash verification if its bytes were received.
- Owner-Mac smoke instructions.
- Complete remaining Gate F task inventory.

**STOP FOR OWNER VISUAL ACCEPTANCE.**

Do not independently declare the appearance accepted.

No dependency upgrades, unrelated UI redesign, paid provider smoke, release promotion or full qualification grid.

---

# CHUNK II — CLOUD-LUNA GATE F & INDEPENDENT QUALIFICATION

**Future assignment, activated only after the owner approves the corrected Gate E.**

Luna takes the accepted source and performs:

1. Mechanical version bump to `6.8.5.2`, including package/lockfile authority and source version constants.
2. Accurate release notes, current-state documents and engineering handoff.
3. Qualification manifest and existing 17-suite claim reconciliation, preserving all historical evidence.
4. Exact candidate SHA/tree/fingerprint freeze.
5. One full uncached independent qualification campaign using the **existing bounded parallel grid runner**.
6. Per-file receipts, source/provenance records, raw logs, checksumed archive and issue-register closeout.

**Failure rule:** On failure, stop scheduling new tests, preserve completed evidence and report to owner/planner. Do not independently repair application features or tests.

After separately authorized correction, re-run failed and affected tests and resume outstanding coverage. Do not restart an already completed unaffected grid.

No `main` promotion, tag or RELEASE declaration without explicit owner signoff.

---

## Non-negotiable acceptance

**The owner must look at the finished composer and perceive an opening UNDER the page, with only the nearest row of hexagons being pulled into it.**

That criterion is more important than a shader test proving that displacement occurred.

The approved image is a composer-only design reference. TAI's existing appearance, senses, personality, memory and authority remain untouched.

**Deliver the design. Preserve the machinery.**
