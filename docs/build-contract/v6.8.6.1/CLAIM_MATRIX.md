# v6.8.6.1 — claim matrix

Each claim → its focused tests (Linux simulation or fixtures, $0) → its owner-Mac evidence (`smoke/`) or what is pending.

| Claim | What it means | Focused tests | Owner-Mac |
|---|---|---|---|
| `v6861.scribe_capture` | LocAI Voice scribe mode: segments with wall-clock times, throttled tail, control phrases (recognizer spellings, trailing stop) never transcribed, cancel confirmation, gaps, caps | `live-session/v6861-scribe-capture.ts` (real `Scribe.swift` via scribe-sim, 20 scenarios; fixture twin through the launcher) | Rounds 2–3: scripted meetings captured; round 3 stop phrase. 20-min meeting PENDING |
| `v6861.scribe_session` | Start by phrase/tap; no conversation while scribing; one capture at a time; finish once per meeting; discard-only test captures | `live-session/v6861-scribe-session.ts`, `mounted-ui/v6861-scribe-ui.tsx` | Round 3 accepted |
| `v6861.transcript_retention` | Transcripts only, in TAI's storage, 30 days default; tombstone on minutes | `mounted-ui/v6861-scribe-ui.tsx` | Round 1 check 5 (scoped clock) |
| `v6861.minutes_pipeline` | Rolling notes (transcript or wall clock), final Qwen within its 768-token limit, grounding (owners/dates only when said), transcript-quoted fallback, polish guard, control phrases dropped | `live-session/v6861-minutes-pipeline.ts` (incl. owner rounds 1–2 regressions) | Round 3 minutes (`smoke/round-3-2fe8dc7-minutes.md`): Qwen final, Dana/Morgan grounded |
| `v6861.minutes_no_invention` | Source-grounded action items and dates survive the optional model polish; no invented owner, deadline or dropped source item is accepted | `live-session/v6861-minutes-pipeline.ts` | Round 3's grounded minutes accepted; future 20-minute meeting remains PENDING |
| `v6861.minutes_delivery` | Project file, minutes pill → window (Copy, Notes, Export, move), full transcript inline | `live-session/v6861-minutes-delivery.ts`, `mounted-ui/v6861-scribe-ui.tsx` | Round 3 accepted (Notes shortcut not set up: disabled with recipe) |
| `v6861.notes_lane` | "TAI Save to Notes" reserved lane, never an owner tool | `live-session/v6861-minutes-delivery.ts` | Notes delivery PENDING (shortcut) |
| `v6861.minutes_settings` | Listening & minutes settings persist | `mounted-ui/v6861-scribe-ui.tsx` | — |
| `v6861.scribing_visual` | Scribing state: own profile/tint, resting cadence, pulses on heard words, strip only while capturing, TRANSCRIBING row | `mounted-ui/v6861-scribe-ui.tsx`, `mounted-ui/tai-companion.tsx` | Round 3 (smooth) accepted; reduced motion PENDING |
| `v6861.tts_host` | Managed runtime setup; loader-aligned cache discovery (links anywhere); preview path (unknown discovery attempts the worker; chunked under the 256 KiB call cap) | `live-session/v6861-tts-{host,runtime,discovery,cache-resolution,preview-path}.ts`, `v6861-managed-setup.ts`, `v6861-dev-startup.ts` | Preview speaks (060924d); round 2 check 7 Pass |
| `v6861.tts_playback` | Generated speech through LocAI Voice, barge-in parity, held sentence resume, Apple fallback, engine selector | `live-session/v6861-tts-playback.ts`, `mounted-ui/v6861-voice-engines.tsx` | Round 2 check 8 (fallback) Pass; conversation in the new voice PENDING |
| `v6861.voice_studio` | Presets, design → save → lock → clone, import, preview | `mounted-ui/v6861-voice-studio.tsx` | Round 2 check 9: owner "maybe" (cadence differs) |
| `v6861.closeout` | Smoke panel and hooks removed; evidence kept | `live-session/v6861-closeout.ts` | — |
| `v6861.tai_library` | TAI's canonical local library persists/retains meeting transcript evidence subject to the configured transcript limit, separate from the enduring minutes artifact | `storage-integrity/v6861-tai-library.ts` | Native owner review remains scoped to recorded smoke and the pending longer meeting |
