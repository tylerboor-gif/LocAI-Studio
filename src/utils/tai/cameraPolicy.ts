// ── cameraPolicy.ts (v6.8.5 M6, v6.8.5.1) — TAI cannot use the camera on his own ──
// Defined once here for TypeScript and once as TAI_CAMERA_USE in scripts/tai-native/Senses/ImageSources.swift; a test
// asserts they agree (and that the fixture twin agrees). Enforced in LocAI Senses (camera still() refuses anything but
// the two owner purposes, frames() refuses) and in the launcher (camera calls need a per-use grant whose purpose is
// taken from the grant, never from the caller). No brain, router output, tool, persona fact, selector option, setting
// or Hub worker reaches the camera. The two exceptions are owner clicks, each one still: the Acceptance panel's camera
// smoke (read by Vision) and, from v6.8.5.1, Test Lab → Look (shown once to the local Qwen model, then discarded).
export const TAI_CAMERA_USE = false as const;
export const CAMERA_SMOKE_PURPOSE = 'owner-smoke' as const;
/** v6.8.5.1 (#59) — the owner's Look click. Mirrors CAMERA_LOOK_PURPOSE in ImageSources.swift and the fixture twin. */
export const CAMERA_LOOK_PURPOSE = 'owner-look' as const;
/** What the UI shows wherever the camera appears. */
export const CAMERA_STATUS_TEXT = 'Built, not enabled for TAI on his own. Only your camera smoke (Test Lab → Acceptance) or your Look click (Test Lab → Look) takes one still, which is discarded after use.';
