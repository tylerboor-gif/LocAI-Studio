# v6.8.3.4 recovered build closeout — CANDIDATE / BLOCKED

Recovered and continued the existing build without restarting. Gates A–D are implemented, committed and have targeted/browser evidence. The one authorized complete qualification failed; engineering stopped, with no correction or repeat grid afterward. No merge, release tag, issue closure or official RELEASE.

| Check | Actual result |
|---|---|
| Attempted frozen source | `ff03fbbd71f85de925f623a9b0473a52831ec160` |
| Frozen tree | `e6044642abc30312ae89602bec482e95747a47ef` |
| Version / typecheck / production build | PASS — v6.8.3.4 |
| Complete uncached grid | **223 executed / 222 passed / 1 failed / 0 skipped / 0 reused / 0 unknown / 0 not run** |
| Full-grid executions | **1**, process exit **1**, wall time 367 seconds |
| Clean source | Clean before and after; all **972** tracked non-documentation files unchanged through execution |
| Source provenance | Existing feature branch above integrated v6.8.3.3 stable head `e4581437fc5fc24e5cc5dd5d851cedf13b95057b`; no ancestry rewrite |
| Dependency equivalence | All dependency/lock records unchanged except root package version metadata |
| Paid provider / owner Mac access | **0 / none** |
| Owner v6.8.3.4 / provider-live acceptance | PENDING; deterministic fixtures do not earn these gates |

Exact command:

```bash
LOCAI_QUALIFICATION_ARTIFACT_DIR=/tmp/locai-v634-final-generated-artifacts \
node scripts/run-suites.mjs --release current --full --no-cache --report \
  --report-dir /tmp/locai-v634-final-grid
```

Executed from detached `/tmp/LocAI-v6.8.3.4-final-qualified`. Logs, start marker, source identity and generated census/pricing outputs stayed outside that checkout. The runner's guard and selection/fingerprint logic were unchanged. Complete byte-for-byte receipts, stderr, environment, source identity, prechecks and generated outputs are in [final-grid](final-grid/), hashed in [archive-sha256.json](final-grid/archive-sha256.json). [summary.json](final-grid/summary.json), [done.json](final-grid/done.json) and [source-verification.json](final-grid/source-verification.json) record the failed disposition. No historical evidence was replaced. The prior v6.8.3.3 216/216 result remains tied only to `94815e9` and does not qualify this source.

## Exact blocker and verified cause

Failed file: [`tests/provider-wire/economics-optimization-off.ts`](../../../../../tests/provider-wire/economics-optimization-off.ts), assertion `v6832.b.golden_matches_baseline_all_optimizer_states`.

Actual stderr:

```text
optimizer state "off" diverged from the v6.8.3.1 standard path:
$.rates.0.m: "claude-haiku-5-5" ≠ "claude-opus-5-5"
```

The frozen golden `tests/provider-wire/fixtures/economics-v6831-golden.json` retains its original SHA-256 `d1edb5af09de2ef563ec1247901d7cc6e14937a5c7592f18be60efd3b3fb1757`; its hash assertion passed. [`tests/support/economicsBattery.ts`](../../../../../tests/support/economicsBattery.ts) line 176 captures **every current** `EXACT_MODEL_CONTRACTS` entry and each price mode into `out.rates`. Haiku was added first in [`src/data/exactModelContracts.ts`](../../../../../src/data/exactModelContracts.ts), so the current inventory/order differs from the historical inventory whose first record is Opus. The comparison fails at that first model-ID difference.

This inventory mismatch is verified. It does **not** prove that every later captured fact matches: the first failed comparison aborts that assertion's remaining optimizer-state iterations. Other assertion groups in the same file passed, including Hub execution under off/failing/advisory, canonical Ledger projection, explicit/nonblocking eligibility, settlement economics and one-row-per-economic-request. Preserve those original results without converting the failed file into PASS.

Minimal recommendation for separately authorized corrective work: keep the immutable golden and its hash; make the historical battery compare the exact baseline model identities in the golden's original order, while separately proving added models and their rates/unknown restrictions against the authorized vendor packet and relevant optimizer states. Do not simply regenerate the golden, change pricing/authority, reorder defaults as a superficial fix, or delete assertions. Investigate any subsequent differences revealed by targeted execution. **No such correction was performed here, and no second grid is authorized by this checkpoint.**

## Implemented gates and evidence

| Gate | Source checkpoint | Targeted result | Main change / evidence |
|---|---|---|---|
| A | `1cd0e37` plus `d6cf6c5` basic/Composer restriction | 7/7 clean-source; follow-up 1/1 affected file | Exact Haiku/Lite capabilities, rates/provenance, wire and receipt truth. [Checkpoint](../gate-a/README.md); final independent packet/source review approved. |
| B | `0556d34` | 6/6 clean-source | Scoped local behavior snapshot and actual capture/playback facts in the same renderer. [Checkpoint and screenshots](../gate-b/README.md). |
| C | `6e175e5` | 3/3 clean-source | Real Gallery artwork/metadata/radial/footer, unsent exact-source handoff, persisted collections/Favorites/editor and additive display date. [Checkpoint and screenshots](../gate-c/README.md). |
| D | `258ee40` | 4/4 clean-source | Reproduced Task/Artifact overlap, exclusive ownership and focus/keyboard/close correction, retained pinned bounds. [Before/after checkpoint](../gate-d/README.md). |

Targeted counts overlap and are not a substitute for the failed full grid. Development failures remain in gate `development/` archives. Final qualification confirms all seven newly added intake/behavior/Gallery/inspector files passed on `ff03fbb`; the single historical economics comparison remains the blocker.

The version freeze also corrected current-release assertions, preserved old versioned notes/plan hashes, and replaced an all-unknown Haiku research fixture with an explicit unregistered fixture. The positive Haiku witness correctly uses frozen canonical pricing while provider-API pricing remains unobserved and research packets stay unqualified. Two existing report writers now accept a strictly external output root; this changes setup only, not assertions or the runner guard. See [setup rationale](CLEAN_TREE_QUALIFICATION_SETUP.md).

69 non-documentation files changed relative to the stable baseline; the precise paths are in [changed-files.json](final-grid/changed-files.json). They cover canonical model/pricing readers and existing senders, TAI session/visual preferences, Gallery/App routing and display projection, bounded Hub inspectors, version/release manifest and relevant tests/report setup. Governor implementations, budget authorization/dispatch authority, accepted Tesseract workflow, historical financial records and dependency definitions remain intact.

## Delivery and remaining gates

Branch: `feat/v6.8.3.4-capability-tai-radial-hub`. Final delivery adds only evidence/documentation above the frozen source; all 972 non-documentation files must match the attempted source. The integrated stable branch remains named `v6.8.3.2` at `e4581437fc5fc24e5cc5dd5d851cedf13b95057b`, preserving the owner-accepted v6.8.3.3 baseline and PR #34/#40/#42 history. This candidate was not integrated into that stable branch.

No new PR was opened after qualification failed. GitHub REST metadata access also still returns `Forbidden`; authenticated Git push works. Review the [pushed branch](https://github.com/tylerboor-gif/LocAI-Studio/tree/feat/v6.8.3.4-capability-tai-radial-hub) or [baseline comparison](https://github.com/tylerboor-gif/LocAI-Studio/compare/v6.8.3.2...feat/v6.8.3.4-capability-tai-radial-hub). Do not merge until the blocker and separately required acceptance/disposition are resolved.

Outstanding: the exact economics snapshot blocker; owner Mac visual/audio and real Gallery/Hub smoke; separately consented provider-live entitlement/behavior/billing decisions; required final qualification after a separately authorized correction. #33 image-drop and #43 event horizon remain explicitly separate pre-v6.8.4 follow-ups; no additional feature work was folded in. See [owner smoke checklist](../../../V6_8_3_4_OWNER_SMOKE.md) and [issue status](../../../V6_8_3_4_ISSUE_STATUS.md).

**STOPPED. Await owner direction for the bounded blocker; do not restart, requalify, merge or declare RELEASE from this failed attempt.**
