# v6.4.2 deterministic test matrix

| Gate | Coverage | Network / paid calls |
|---|---|---|
| `npm run test:v64` | Preserved v6.4 Project authority/isolation/memory/spend contracts plus v6.4.1 shell contracts | None |
| `npm run test:v642` | Provider config, capability/roster truth, request shapes, prices, telemetry, recommendations, navigation, asset mediation and Project/Roundtable/Hub dispatch | None |
| `npm run test:regression` | Twelve older offline regression groups | None |
| `npm run test:v631` | v6.3.1 deterministic contracts | None |
| `npm run test:imagine-wire` | Existing xAI Imagine request shapes | None |
| `npm run test:xai-files` | Optional xAI Files path | None |
| `npm run test:veo-wire` | Existing Veo request shapes | None |
| `npm run typecheck` | TypeScript project graph | None |
| `npm run build` | Version coherence and production bundle | None |

Browser rendering and live provider behavior are explicitly owner-run smoke tests. Broad lint backlog
is not a v6.4.2 release gate.
