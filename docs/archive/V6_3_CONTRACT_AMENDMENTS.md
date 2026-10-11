# LocAI v6.3 — Contract Amendments

## v6.3.1 additions (10 September 2026)

- System Favorites membership and star state are one contract; related writes are atomic. Reason: independent flags previously diverged while changing ordinary collections.
- New archive `originSurface` and saved prompt scope name the exact initiating UI tab, with legacy history fallback. Reason: Composer shares transport modes but must not share unrelated tab history/prompts.
- New Reference Sets are target-model-neutral Collection recipes; consumers enforce capacity. Reason: reusable ingredients should not be coupled to one old R2V model.
- Capture Frame is a contextual local tool, removed from permanent Generate navigation. Reason: frame extraction is an action on media, not another provider generation mode.
- Google’s current Flash Lite video-image and Omni 1.1 documentation supersede the older blanket limitations. See V6_3_1_HANDOFF.md for sources, pricing uncertainty and intentionally bounded UI. Reason: current official contract outranks stale capability text, without expanding the agreed Omni workspace.

These amendments extend, rather than replace, the v6.2 contracts.

## A11 — Local media is authoritative; provider files are cache

Gallery/archive bytes are the durable source of truth. A provider file id is expiring optimization metadata. Missing, expired, unverifiable, or partially reconciled remote ids must fall back to the ordered local bytes and must never delete or rename the local entries.

**Reason:** provider Files lifetimes and listing state are not durable enough to define a local creative library.

## A12 — Workflow relationships do not create shadow asset stores

Result Sets group ordinary outputs; Edit Sessions add parent/session lineage to ordinary entries; Reference Sets evolve the existing Collection-backed local object. None creates a parallel media database or provider-side conversation dependency.

**Reason:** one authoritative archive keeps import/export, repair, deletion, and restart reconstruction comprehensible.

## A13 — Provider-visible prompt and hidden guidance are separate provenance

If LocAI adds semantic Reference Set guidance, preserve the user's visible prompt unchanged and store the generated guidance separately. Reproduction metadata may expose the composed provider instruction, but UI must never pretend helper text was typed by the user.

**Reason:** reproducibility and authorship are both lost when hidden prompt augmentation overwrites visible intent.

## A14 — Continue, Bridge, and Capture Frame are distinct actions

- **Continue:** send the whole prior video to the provider's extension endpoint.
- **Bridge:** pin a start and end frame and ask the generation endpoint to interpolate.
- **Capture Frame:** extract a local still; it is not continuation.

Labels, routing, archive metadata, and redo behavior must preserve this distinction.

**Reason:** the old “continue” label sometimes performed last-frame image-to-video, which described a similar creative intent but a different provider operation and provenance chain.

## A15 — Deterministic wire proof precedes paid smoke

New request combinations receive a pure serializer and representative shape tests before a paid request is suggested. A passing shape test proves LocAI's body construction, not provider entitlement or production acceptance.

**Reason:** multimodal requests are expensive and provider documentation can disagree with itself.

## A16 — Current default does not erase active legacy workflows

Current Image 2.0 and Video 1.5 receive the default badge. Quality, Speed, and classic Video remain selectable while the provider still supports them, especially where a legacy model owns a unique endpoint such as Continue.

**Reason:** “newest default” and “only supported model” are different facts.
