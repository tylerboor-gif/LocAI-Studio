// ── cameraPolicy.ts (v6.8.5 M6) — TAI cannot use the camera in v6.8.5 ──
// Defined once here for TypeScript and once as TAI_CAMERA_USE in scripts/tai-native/Senses/ImageSources.swift; a test
// asserts they agree (and that the fixture twin agrees). Enforced in LocAI Senses (camera still() refuses anything but
// the owner's smoke, frames() refuses) and in the launcher (camera calls need an owner-smoke grant; the purpose is
// taken from the grant, never from the caller). No brain, router output, tool, persona fact, selector option, setting
// or Hub worker reaches the camera. The single exception is the Acceptance panel's camera smoke, on an owner click.
export const TAI_CAMERA_USE = false as const;
export const CAMERA_SMOKE_PURPOSE = 'owner-smoke' as const;
/** What the UI shows wherever the camera appears. */
export const CAMERA_STATUS_TEXT = 'Built, not enabled for TAI. Only your camera smoke in Test Lab → Acceptance can take one still, which is read and discarded.';
