**v6.8.5.2 — E1 OWNER REVIEW ROUND 2: TARGETED VISUAL CORRECTIONS**

Sol, I reviewed the corrective checkpoint on my actual Mac. Much closer, but **E1 is not yet owner accepted**.

Preserve the current branch, completed gates, passing evidence and source checkpoint. This is a bounded correction to the existing composer implementation—not authorization to reopen architecture or rewrite completed functionality.

**1. Correct composer width and experiment pane geometry**

The main composer is now too wide and compresses the left-hand TAI experiment pane.

- Restore the experiment pane's previous usable width and typography from the qualified v6.8.5.1 layout.
- Shorten the main composer horizontally to a balanced width centered beneath TAI.
- Retain its improved lower positioning.
- The composer must never determine or reduce the experiment pane's minimum width.
- Avoid compensating by shrinking the Event Horizon or forcing Living mode.

The intended relationship is a dominant TAI, a readable experiment pane, and a substantial—but subordinate—composer.

**2. Eliminate content-driven composer resizing**

Clicking Check Readiness currently expands the composer.

Switching models also expands it to accommodate additional explanatory text and destination controls.

This is undesirable.

- Keep the composer shell's height stable across readiness checks and model selection.
- Display readiness outcomes in a compact anchored popover or another non-layout-shifting feedback surface.
- Do not add growing informational rows inside the composer.
- Preserve the existing bounded multiline input growth and internal scrolling.
- Long prompts must not alter TAI's geometry.

**3. Consolidate composer controls**

Use one consistent compact control row containing:

- Destinations
- Voice selection
- Check Readiness
- A contextual Open Destination action ONLY when a valid destination exists and opening it is appropriate

Remove redundant, disabled or barely visible destination actions.

Keep model/route information concise. Lengthy routing explanations belong in the model settings rail or an on-demand detail view, not as extra composer-height content.

Maintain the same control hierarchy in Mini TAI wherever practical.

**4. Correct the Voice pill loading presentation**

The initial voice-loading state currently exposes an awkward, oversized identifier that disrupts the layout.

Use a compact, stable-width presentation:

- `Voice · Loading…` while discovering voices.
- `Voice · Lee` or another human-readable selected voice name after discovery.
- Graceful `Voice unavailable` state on failure.
- Show long technical voice identifiers in details/tooltips, never as the primary pill label.

Discovery and menu opening must not change composer dimensions or initiate provider sessions.

**5. Remove duplicated sidebar actions**

Voice selection and Check Readiness now belong in the Universal Composer.

Remove their duplicate action controls from the TAI intelligence sidebar.

Preserve model cards, generation parameters, necessary session diagnostics and advanced voice-tuning controls in their appropriate locations.

Do not remove the underlying functionality or readiness reporting.

**6. Redesign the composer distortion as a LOCAL EVENT HORIZON**

The current deformation is visible but too broad and subtle, and visually competes with TAI's much larger gravitational field.

The intended effect is different:

- Hexagonal cells immediately adjacent to or intersecting the composer's opening bend and compress along its perimeter.
- The cells appear to fall behind the rim into the black void.
- The deformation is restricted to approximately the nearest one or two hexagon rows, with smooth falloff.
- Preserve ordinary honeycomb geometry beyond that narrow perimeter.
- Add a restrained, clearly perceptible neutral edge-light treatment, visible in light mode as well as dark.
- Maintain the absolute-black composer interior in both themes.
- No broad radial gravitational ripple around the composer.
- No exaggerated bright border, glow bloom, glass effect or provider-colored tint.

Use the existing `voidField`/`voidLattice` geometry and Lit Canvas2D cache, plus the existing Living shader path. Retune the deformation envelope and behavior rather than adding another renderer.

The effect must apply to both the main and Mini composers and must not interfere with TAI's own visual field.

Lit remains my preferred mode. Do not promote Lit to Living to obtain this effect.

**7. Evidence and stop**

Provide revised real-app captures showing:

- Restored experiment pane width and corrected main composer proportions.
- Before/after readiness and model changes with unchanged composer dimensions.
- Full and Mini control rows.
- Correct Voice loading, loaded and unavailable states.
- Lit-mode local hex deformation ON/OFF, in light and dark modes.
- Reduced-motion fallback and preserved stable Event Horizon.

Preserve the previously disclosed raw-pixel diagnostic limitation. Do not turn incomplete evidence into PASS.

Run only directly affected regression tests, typecheck and build as necessary. Do not repeat the full grid.

Push a durable corrective checkpoint and return to the **E1 owner visual hold**.

Do not proceed to E2/E3/F, version bump or Luna qualification until I approve the result.