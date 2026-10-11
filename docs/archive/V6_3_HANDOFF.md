# LocAI Studio v6.3.0 — Handoff

## Baseline and identity

This build was recovered in the cloud from `LocAI_v6_3_checkpoint_02.zip`, SHA-256 `c4a6e035eb2fd6ba3448210e9f72b3c86ef48f67e853a1489ca53a6d49fb286a`. The archive had no Git metadata, so a fresh isolated history begins at `932da25`. The supplied source ZIP remains unmodified and v6.2.1 was not used as a fallback.

## What to read

1. `V6_3_CHANGELOG.md`
2. `V6_3_PROVIDER_TRUTH.md`
3. `V6_3_TEST_MATRIX.md`
4. `V6_3_KNOWN_LIMITATIONS.md`
5. `V6_3_HIDDEN_LIMITS.md`
6. `V6_3_CONTRACT_AMENDMENTS.md`
7. `V6_3_RESUME_LEDGER.md`

## Release posture

- The implementation is xAI-first. GPT/Gemini/Kimi were audited; only the narrow Veo request-envelope defect was changed.
- No paid provider request was used as a debugger or release proof.
- Result Sets, Edit Sessions, and Reference Sets remain metadata/grouping over the existing local archive model.
- Local media bytes are authoritative; xAI Files is optional expiring cache.
- Normal Image → Image and existing proven xAI request paths were preserved.

## Required first user-side pass

Run the final commands recorded in `V6_3_TEST_MATRIX.md`, then use its paid verification order with deliberately small inputs. Treat mixed Video Composer as the last xAI paid case, not the first.

## Resume rule

Resume from the current v6.3 tree/commit and `V6_3_RESUME_LEDGER.md`. Do not replay checkpoint 02 or restart from v6.2.1 unless the finished v6.3 tree and all v6.3 checkpoints are unavailable.
