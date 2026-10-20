**LocAI v6.8.5.2 — Final Gate E Corrections and Completion Authorization**

Sol, the owner reviewed your round-two E1 corrections on the actual Mac. Native rebuild and readiness checks are GREEN. The implementation is close, but Gate E's presentation is **not yet accepted**.

**IMPORTANT CHANGE TO YOUR ASSIGNMENT:** You are authorized to finish **E1 corrections, E2 and E3 together**, then deliver a frozen Gate E candidate ready for Cloud-Luna to perform Gate F. Do not stop after another partial E1 checkpoint.

Preserve all Gates A–D implementation, source history, passed tests and receipts. No architectural redesign, new dependencies, full qualification grid or unrelated work.

### 1. Full AND Mini — one coherent control row

Both composers currently display uneven button rows. This is unacceptable presentation.

The source contains two-column grid rules for both Full's narrow-container fallback and Mini's default layout.

Correct both.

- Destinations, Voice and Check Readiness belong on **one evenly aligned horizontal row** at the owner's desktop viewport.
- A contextual primary action appears only when genuinely available.
- All pills have consistent heights, vertical alignment, padding, typography and visual weight.
- No phantom reserved action slots or empty grid cells.
- No single orphaned button on a second row.
- At genuinely constrained widths, use a deliberate responsive layout rather than accidental wrapping.
- Mini uses compact pill labels as needed, but retains the same design language and underlying actions.

**Test actual rendered button rectangles for both presentations.** Do not pass based solely on CSS declarations.

### 2. Full Composer — split the difference on width

The first corrective version was cartoonishly wide. The second became stubby.

Target approximately **680–760 CSS px** at a roomy desktop viewport, bounded by the available central stage. This is a visual target, not permission to compress neighboring panels.

- Preserve the qualified experiment pane's 210–250px width contract.
- Maintain the lower composer position.
- Keep TAI visually dominant.
- Verify the **actual rendered width** on the owner's viewport—not merely the CSS maximum.
- Preserve stable Event Horizon geometry during typing, model selection, readiness and voice discovery.
- Keep multiline input expansion bounded with internal scrolling.

### 3. Readiness and explanatory feedback belong INSIDE the composer

The floating readiness popover currently overlaps TAI. This solves one layout problem by creating another.

Remove floating overlays for passive readiness/status explanations.

Use one reserved, compact inline status/subtext area within the black composer.

Examples:

- `Ready · Apple Intelligence available locally`
- `Checking local model…`
- `Loads locally on Start · No provider call`
- `Unavailable · Native helper not running`

The status area must remain within a stable height allocation. Long explanations can be truncated with accessible detail on demand.

A deliberate Voice choice list or interactive destination menu may still open when requested, but should avoid covering the Event Horizon. Passive status messages should not require a modal-like popover or Close button.

Apply the same principle to Mini. No surprise composer growth.

### 4. Give BOTH openings an actual visible horizon

The underlying geometric machinery exists. The current visual composition still doesn't read as a dimensional opening.

Source findings:

- The Void currently uses a 44px deformation band and 22px displacement.
- Lit draws cached displaced lattice paths.
- The edge treatment is primarily a hairline CSS rim and subtle shadow.
- Existing composer focus rules may compete with the Void's intended shadow treatment.

Correct the final visual result—not just the geometry calculation.

**Desired treatment: localized hexagonal event horizon.**

- Pure `#000000` interior in light and dark.
- The nearest honeycomb cells visibly curve, compress and lose intensity as they approach the opening.
- A restrained, luminous neutral boundary separates the surface from the void.
- Subtle depth and shadow create a convincing recessed aperture.
- No broad gravitational ripple competing with TAI's much larger distortion.
- No excessive bloom, fake decorative hexagon border or floating glass panel.
- The effect must remain legible in **Lit**, the owner's preferred quality setting.
- Full and Mini must share the same visual principle.
- Verify that focus, active, reduced-motion and renderer-fallback selectors do not inadvertently suppress the approved treatment.

Retain the existing single Surface Field architecture, Canvas2D Lit path and WebGL Living path. Do not create another renderer.

### 5. Complete E2 and E3

After the corrections above, finish all remaining Full and Mini Composer requirements from the original build contract.

Full: stable positioning, long drafts, one canonical input state, slash routing, voice/readiness controls, keyboard/focus, responsive sizing and intact Event Horizon.

Mini: click-to-summon, consistent pills, one canonical draft, keyboard/Escape, proper focus return, stable positioning and the same convincing black-void treatment.

No hover opening, duplicate composer authority, unauthorized sends, model calls or financial changes.

### 6. Delivery and next-model handoff

Run only directly affected engineering regressions, typecheck and production build. Preserve historical passed evidence and record new failures honestly.

Push a durable **GATE E COMPLETE — OWNER VISUAL ACCEPTANCE PENDING** candidate containing:

- Completed E1/E2/E3 source.
- Actual browser screenshots for both composers in Lit/light and Lit/dark.
- Screenshot close-ups showing real edge deformation and illumination.
- Actual desktop-width and button-row alignment measurements.
- Readiness and model-switch checks showing stable dimensions.
- Native-owner smoke instructions.
- Updated source identity, fingerprint, evidence and remaining limitations.
- A concise Gate F handoff for Luna with outstanding version/release registration tasks.

**STOP after Gate E delivery for owner review.**

Do not bump/publish/merge `main`, run the full qualification grid or declare release readiness.

**Once I accept Gate E, Cloud-Luna owns Gate F: final version bump, release notes, claim/manifest registration, source freeze and independent qualification.**

Luna may make those explicitly authorized mechanical/version/documentation corrections, but must report any real application or test failure to us rather than attempting feature repairs.

**Your assignment is to finish the composer, not restart the build.**