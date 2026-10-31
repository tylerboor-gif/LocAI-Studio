# v6.8.6.1 — builder handoff (Phase 1 complete)

**QUALIFICATION IN PROGRESS (not started) / NOT RELEASED · owner-Mac smoke accepted (round 3) · OWNER-MAC PENDING: the four items in OWNER_MAC_SMOKE.md**

Plan: `LocAI_v6_8_6_1_SCRIBE_MINUTES_TAI_VOICE_PILOT_BUILD_PLAN_2026-10-27.md` (owner upload). Logical branch `feat/v6.8.6.1-scribe-voice`; git ref **`claude/nifty-cerf-p7z76x`** (D-01). Baseline `9b9152c` (v6.8.6, requalified PASS). Version 6.8.6.1.

## What was built

| Gate | Summary | Focused tests |
|---|---|---|
| 0 | Baseline, inventory, Swift 6.2 pin | — |
| A | LocAI Voice scribe mode (`Scribe.swift`, Listener scribe mode, broker ops, fixture twin, scribe-sim) | `v6861-scribe-capture.ts` |
| B | Scribe session, TAI's transcript storage and retention | `v6861-scribe-session.ts` |
| C | Rolling notes and final minutes with deterministic grounding | `v6861-minutes-pipeline.ts` |
| D | Delivery (Project, Notes lane, Markdown), scribing visual, strip, TRANSCRIBING row, minutes pill and window, settings | `v6861-minutes-delivery.ts`, `v6861-scribe-ui.tsx`, `tai-companion.tsx` |
| E/F | Qwen3-TTS sibling worker, managed runtime setup, generated playback with Apple fallback, engine selector | `v6861-tts-*.ts`, `v6861-managed-setup.ts`, `v6861-dev-startup.ts`, `v6861-voice-engines.tsx` |
| D2 | Voice Calibration voice studio | `v6861-voice-studio.tsx` |
| S | Temporary smoke panel; owner-Mac rounds 1–3; Voice Studio Preview repair | evidence in `smoke/`, `SMOKE_ROUND2.md`, `VOICE_STUDIO_RCA.md` |
| H | Panel removed; version 6.8.6.1; release manifest; docs | `v6861-closeout.ts` |

The decisions (D-01 to D-32) and the owner-Mac rounds are in [PROGRESS.md](PROGRESS.md). The claims are in [CLAIM_MATRIX.md](CLAIM_MATRIX.md). What the owner still has to check is in [OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md). The qualifier's steps are in [QUALIFIER_RUNBOOK.md](QUALIFIER_RUNBOOK.md), and the speed measurements and options are in [QUALIFICATION_SPEED_OPTIONS.md](QUALIFICATION_SPEED_OPTIONS.md). The changelog is `docs/V6_8_6_1_CHANGELOG.md`.

## Gate H verification (builder, Linux container; exact commands)

These are typecheck, production build, the focused files and the Linux Swift simulations only. The builder did not run the grid, `npm test` or `npm run test:all`.

| Command | Result |
|---|---|
| `node scripts/check-version.mjs` | `check-version: 6.8.6.1 ✓` |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 |
| `LOCAI_SWIFTC=<swift-6.2>/usr/bin/swiftc node scripts/run-suites.mjs --suite live-session v6861` | 13 files PASS (scribe-sim compiled and ran the real `Scribe.swift`: 20 scenarios) |
| `node scripts/run-suites.mjs --suite mounted-ui v6861` | 3 files PASS |
| `… --suite mounted-ui tai-companion`, `app-root`, `v6853`, `v685`, `v686-`, `taui`, `tai-void`, `product-truth` | PASS |
| `… --suite live-session v686-`, `tai-voice`, `tai-ambient` | PASS (two v686 assertions this build had made stale were updated with reasons: D-31) |
| `… --suite bench-integrity manifest`, `release`, `suites`, `v6842`, `owner-plan` | PASS |
| `npm run lint` (information) | 279 errors / 205 warnings vs baseline 273 / 204 (D-32) |

## VERIFY items (owner-Mac or unknowable from the cloud)

- The four items in OWNER_MAC_SMOKE.md: a meeting of 20 minutes or more; conversation in the new voice; engine switching; reduced motion.
- **Apple Notes delivery.** The owner's "TAI Save to Notes" shortcut is not set up yet, so the button is disabled with the recipe.
- **Recognizer rollover for 3–4 hour meetings (D-07)** and the `.audioTimeRange` attribute (D-09). The wall-clock interval (D-30) covers a missing audio clock.
- **The round-3 redundant pill** was not reproduced from the evidence. Two safeguards now make a repeat impossible by construction (51ffc0e): `scribeStopped` is handled once per meeting, and the conversation shows one pill per meeting.

## Frozen identity

| Field | Value |
|---|---|
| Frozen source SHA | `6282b9a5bce040bd2451cf979975e076266d13d3` |
| Tree | `d2a0ff345825532bbbf20a5fa82ebf9d46df2844` |
| Product/test source fingerprint | `940e7471392677ab40f09f4dfb81899d2786954e14160fd3a5b927f99e4177c8` (1,384 blobs) |
| Qualification head | the single commit right after the freeze, which adds this record and changes only this file; its SHA is in the builder's final message |

The fingerprint can be reproduced on either commit:

```
git ls-tree -r HEAD -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum
```

Whole bench-integrity suite (19 files) PASS on the frozen commit, as a version-contract check. It is not the release grid.
