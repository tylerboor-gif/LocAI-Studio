# LocAI Studio v6.3.0 — Changelog

## Generative workflows

- Added multi-output Result Stage with selected result, filmstrip, Compare, keyboard navigation, Save Selected, Save All-to-folder, and ZIP fallback.
- Added local Result Set identity while keeping every output an ordinary independent Gallery entry.
- Added persistent Edit Sessions as lightweight parent/child lineage over ordinary entries; normal quick Image → Image remains intact.
- Evolved Collection-backed references into first-class local Reference Sets with role guidance and no Files dependency.
- Added Video Composer beside the existing video pages for start/end frames, Reference Sets, preset voices, audio state, prompt-optional media composition, and supported combinations.
- Added a dedicated Continue page using the xAI whole-video extension endpoint. Bridge remains pinned start/end generation; Capture Frame remains local extraction.

## xAI correctness and provenance

- Made Image 2.0 and Video 1.5 the current defaults while retaining active Quality, Speed, and classic Video choices.
- Added seven zero-cost Imagine Wire Lab cases and an extension serialization assertion.
- Repaired optional xAI Files TTL ordering, 30-day expiry tracking, full pagination, and remote reconciliation. Local Gallery bytes remain authoritative.
- Extended archive/ZIP metadata for Result Sets, Edit Sessions, Reference Sets/guidance, image quality, video composition/input roles, audio/voices, and continuation lineage.
- Fixed ZIP per-result provenance so each file carries its own result index and total count.
- Replaced opaque xAI Gallery button codes with human-facing Quick Edit, Edit Session, Animate, Continue, Video Start/End, Multi Edit, Video Reference, and Reference Set actions.
- Replaced the invisible full-width Tips target with compact explicit Tips UI and corrected stale xAI capability copy.

## Provider audit and low-risk fixes

- Audited GPT, Gemini, and Kimi generative surfaces against current official documentation; gaps are recorded without broad transport rewrites.
- Corrected Gemini Veo REST image serialization to `inlineData`, verified first/last-frame and reference field placement, and limited references to three documented `asset` entries.
- Removed the unsupported Veo `style` reference claim and added a 3/3 zero-network Veo wire test.

## Compiler and release engineering

- Removed ES2022-only `.at()` use from the ES2020 target and corrected the Image 2.0 Auto-quality type path.
- Added an explicit cloud recovery/resume ledger, frequent Git checkpoints, deterministic gates, and clean release-package verification.
- ESLint baseline debt remains explicitly documented; no broad React lint migration was folded into this product release.
