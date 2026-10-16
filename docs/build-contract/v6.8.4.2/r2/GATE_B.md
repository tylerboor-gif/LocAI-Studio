# v6.8.4.2 R2 — Gate B release-note regression

The original numeric-only span selector skipped `v6.8.4.2 R1` and selected the next numeric-only visible headline, `v6.0.0`. It also expected the older v6.8.4.1 current-description text.

The corrected mount regression recognizes a numeric package version with an optional corrective suffix, then strictly requires package version `APP_VERSION`, suffix `R1`, the exact `v6.8.4.2 R1` current heading, its own R1 description and real change list. Historical disclosure and historical content assertions remain intact. Production release notes, their order and every historical entry remain byte-for-byte unchanged; R2 is the corrective engineering designation, not a package-version bump or a rewrite of the accepted R1 heading.

Focused uncached result: `tests/mounted-ui/app-root.tsx` PASS, 1 executed / 1 passed / zero failed, skipped, reused, unknown or not-run. Raw report: `/workspace/artifacts/LocAI-v6.8.4.2-R2-engineering/gate-b-after/`.

Original independent qualification remains FAIL (257 / 254 / 3). Gate A is pushed at `154b89908ae6703e696a619c48d1c9e6cf4b9b3b`. Gate C remains pending at this checkpoint. No full grid, source promotion, provider call or release tag.
