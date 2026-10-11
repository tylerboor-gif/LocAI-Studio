# LocAI Studio v6.4.1 — Handoff

## Baseline and boundary

Built from the complete supplied `LocAI-studio_v6_4.zip` (SHA-256
`50cabd7c7b49dea0af85423fed0132fb74e82b0c8d016d6dfb9c3ddf4068a713`) in an isolated v6.4.1
tree. The supplied ZIP was not modified. v6.4.2 has not started.

## What changed

The global shell now scales by task destination rather than one topbar tab per provider. Generate,
Interact and Accounts expose provider branches while reusing the existing provider-native pages.
Connections is the central, non-destructive availability/key surface and allows a zero-provider start.

Projects gained durable, independently scrolling navigation; remembered conversation landing; durable
per-turn Work Logs; and an unambiguous provider-ready Send state. Hub gained valid Kimi Responses
function serialization, blocked-run recovery, stale-plan protection, navigable completed stages and
targeted shell fixes. Shared rail pointer/keyboard ownership and touched glass/pill controls were repaired.

## Verification

- `npm run typecheck`: pass
- `npm run build`: pass
- `npm run test:v64`: v6.4 26/26 plus v6.4.1 8/8 pass, deterministic and zero-network
- `npm run test:regression`: 12/12 offline regression groups pass
- paid provider calls: not run
- browser/live-provider smoke: user-owned

Details: `docs/V6_4_1_TEST_RESULTS.txt`, `docs/V6_4_1_CHANGELOG.md`,
`docs/V6_4_1_CONTRACT_AMENDMENTS.md`, and `docs/V6_4_1_KNOWN_LIMITATIONS.md`.

## Resume point

This corrected, completed v6.4.1 tree is the only baseline for the next phase. On `resume`, read `BUILD_STATE.md`
and begin **v6.4.2 section 20**; do not replay v6.4.1.
