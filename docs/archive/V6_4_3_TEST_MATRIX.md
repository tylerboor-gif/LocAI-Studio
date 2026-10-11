# v6.4.3 test matrix

All `$0`: no network, no paid provider, no browser. `test:v643` runs a bundled
suite plus a Node-side workspace suite that exercises real temporary directories
and real symlinks.

| Plan item | Coverage | Where |
|---|---|---|
| §4 Alibaba mediation — every region resolves to its exact host | every approved region asserted | v643 |
| §4 refusals — unknown region, malformed/short/long workspace, traversal, encoded traversal, encoded separator, path outside allowed families, wrong prefix, host-lookalike workspace | 13 refusal cases | v643 |
| §4 client no longer dials the workspace host | base is same-origin, upstream retained for diagnostics | v643 |
| §4 unusable workspace is not "connected" | `configComplete` requires a resolvable deployment | v643 |
| §5 function-call recognition, args parsing, output shape | pure | v643 |
| §5 **two sequential tool calls**, executed | real sender against a scripted transport | v643 |
| §5 statelessness — each round re-sends prior exchanges | asserted on request bodies | v643 |
| §5 tool error → model recovery | throwing tool becomes a result | v643 |
| §5 ceiling → terminal request, tools withheld, non-empty answer | 7 calls for 6 rounds | v643 |
| §5 no tool runner → reported, not emitted as an answer | v643 |
| §5/§23 tool discipline: malformed, misnamed, duplicate, unsupported dropped | v643 |
| §9 exact per-model DeepSeek pricing; unknown id → Unknown | incl. V4 Pro ≫ Flash | v643 |
| §9 peak/off-peak windows, weekend off-peak | v643 |
| §6 no Chat mount can fall through to xAI | every mount declares `provider` | v643 |
| §8 transient vs answer classification; failure text carries provider/family/status/id/retry | v643 |
| §8 new transports use the shared gateway, not private fetches | v643 |
| §8/E12 **401 authentication vs 403 authorization**, provider code outranks status | v643 |
| §10 Generate and Interact never move each other | v643 |
| §10 one click restores the remembered child; dead route falls back | v643 |
| §12 landing offers the six destinations, routed via the app switcher | v643 |
| §13 one pill geometry; count field and label share it | v643 |
| §14 GPT Image Edit source stage ordering, provider contract unchanged | v643 |
| §16 models from the registry; both Wan and both Qwen Image models reachable | v643 |
| §16.4 Wan uses shared DurationControl over 2–30; CogVideoX keeps 5/10 | v643 |
| §16.5/§16.6 progressive source wells; single lifecycle pill | v643 |
| §17 one rail height authority; duplicate calc removed; opaque pinned surface | v643 |
| §18 Account connect/manage routes to the one credential store; local diagnostics | v643 |
| §19 outcomes at task boundaries only; **no Direct Chat outcome** | v643 |
| §19 no synthesized quality signal — `firstPass` is derived, callers cannot pass it | v643 |
| §20 call volume is confidence only; performance needs real outcomes; absent fields skipped | v643 |
| §21 incumbent profiles composed from registries; Unknown stays Unknown | v643 |
| §22 creative services refused as crew roles, with the reason | v643 |
| §25 traversal cannot leave the workspace | workspace |
| §25 **symlink escape refused** — directory and file links, read/write/delete/move | workspace |
| §26 daemon scripts refused; allowlist enforced; lists never overlap | workspace |
| §27 self-dependency, cycle, missing dependency; diamond is valid | v643 |
| §27 repairs persisted and shown before approval | v643 |
| §28 only executable checks become verification; a plan cannot smuggle a command | v643 |
| §28 no declared checks → no verification claim | v643 |

**Preserved suites, run unchanged:** `test:v64` (26 v6.4 + 8 v6.4.1),
`test:v642` (54), `test:regression` (12 groups), `test:v631` (17),
`test:imagine-wire` (7), `test:xai-files`, `test:veo-wire` (3).
