# v6.8.6 — corrective handoff (after FAIL qualification)

**Status: E8 decided; corrective frozen at `c73301b`. Requalification NOT RUN (pending: one full, uncached grid run on that SHA).** Not qualified. Not RELEASED.

The FAIL report at `4c90cb2` (QUALIFICATION_REPORT.md, FINAL_QUALIFICATION.md) is **superseded for the next candidate** and kept as historical evidence. Its grid receipts are in `evidence/`.

## Current: E8 decision, leak rule and NOT RUN (frozen `c73301b`)

| Field | Value |
|---|---|
| Frozen source SHA | `c73301b042eee50e2b88888178e812479495c4c1` |
| Parent | `6493547` (the BLOCKED handoff below) |
| Tree | `5e01808a5163d84c8ee7f646018e18ed5f32cbcc` |
| Product/test source fingerprint | `e9f037ea8164717d38fab97d292d53f43501349b0cb9426b887b82c86b510463` (1,332 blobs) |
| Version | 6.8.6 |

Reproduce the fingerprint at the frozen SHA: `git ls-tree -r c73301b -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum`.

### E8 decision: harness-rule defect

- **Ambient.swift is not changed. E8's expectation (`discardedMusic: 1`) is not changed.**
- Reason: the ambient privacy contract (the header of `scripts/tai-native/Voice/Ambient.swift`) forbids an unaddressed utterance's words, partials or text from leaving LocAI Voice. A fixed, enumerated label the engine emits is not utterance content. `ambientDiscarded.reason = "music"` is such a label, and the engine emits it only for an addressed utterance gated by music, by design.
- The defect was the leak rule. It scanned every string field for the scripted words, so the label `music` counted as a leak. The rule was too broad. The engine was not leaking.
- This is option (a) from the BLOCKED list below.

### Leak rule (`tests/support/voice-ambient/scenarios.swift`)

- **Free text** (`text`, `partial`, `transcript`, and any string field not on the allowlist) is scanned for words of unaddressed utterances, exactly as before.
- **Fixed labels** are checked against their declared sets. Anything outside the set is a leak:
  - `ambientEngagement.reason`: `wake`, `maximum`, `playback-cancelled`, `playback-completed`, `inactivity`, `owner`, `stopped`, `recognition-timeout`, `bare-wake-timeout`.
  - `ambientDiscarded.reason`: `music`.
- **Turn ids** must be `ambient-u<number>`. **Event types** must be one of `ambientEngagement`, `ambientWake`, `ambientDiscarded`, `ambientEndRequested`, `final`.
- The labels were read from every `emit(...)` call in `Ambient.swift`.
- **Negative controls** (synthetic events, since the engine emits neither shape): `N1-unaddressed-word-in-free-text-fails` and `N2-fixed-label-outside-set-fails`. Each is correct only when the rule catches it.
- The `Step` enum cases are the F3 set in `1bdda6c`. No change here.

### NOT RUN is a failure (`tests/support/evidence.ts`, sims, consumers)

- `notRun(opts, reason)` and `provesRan(opts, ran, reason, check)` record a failed assertion with the reason, for example `NOT RUN: Swift toolchain missing: LOCAI_SWIFTC not set, and no swiftc on PATH`. The file then exits 1. A check whose simulation did not run never executes.
- Converted: `live-session/tai-ambient`, `tai-voice-bargein`, `tai-voice-yield`, `v686-mic`, `v686-shortcuts`, `v686-iphone-senses`, `tai-senses` (both Swift compile checks).
- The five sim CLIs (`ambient-sim`, `bargein-sim`, `voice-input-sim`, `shortcuts-sim`, `screen-geometry-sim`) exit 1 on NOT RUN. They exited 0 before.
- Before this corrective, `live-session/tai-ambient` printed NOT RUN and still counted as PASS. That was the gap the grid's PASS hid.
- `tests/artifact-contracts/sim-not-run-fails-the-file.ts` proves it: a NOT RUN fails the file and names the reason; a skipped check never runs; a ran simulation passes; the five CLIs exit 1; no live-session file logs NOT RUN and moves on.

### Focused verification (frozen `c73301b`)

Environment: Linux container (Ubuntu 24.04), Swift 6.0.3 (`swift-6.0.3-RELEASE`, `LOCAI_SWIFTC` set for the toolchain rows). `npm ci --ignore-scripts`, because the `onnxruntime-node` postinstall download was reset by the proxy. Logs: `docs/qualification/v6.8.6/evidence/corrective-e8/`.

| Command | Exit | Result |
|---|---|---|
| `npm run tai:ambient-sim` (toolchain) | 0 | 44 rows correct: 42 engine scenarios (E8 now correct) and N1, N2 |
| `npm run tai:ambient-sim` (no toolchain) | 1 | `NOT RUN — Swift toolchain missing: LOCAI_SWIFTC not set, and no swiftc on PATH` |
| `run-suites --suite live-session tai-ambient` (toolchain) | 0 | all production assertions pass, including `v685.m9.ambient_engine_scenarios` |
| same (no toolchain) | 1 | `FAIL v685.m9.ambient_engine_scenarios — NOT RUN: Swift toolchain missing` |
| `live-session tai-voice-bargein` / `tai-voice-yield` / `v686-mic` / `v686-iphone-senses` / `tai-senses` (toolchain) | 0 | all pass |
| `live-session v686-shortcuts` (toolchain) | 1 | **pre-existing FAIL**: `A22-rtf-output-is-plain-text` (21 of 22 rows correct). The same row fails at `348faa7` with the same toolchain (`head-shortcuts-sim-A22.txt`). Not caused by this corrective and not changed here. |
| the six sim consumers (no toolchain) | 1 each | each FAILs with the NOT RUN reason |
| `run-suites --suite artifact-contracts sim-not-run` | 0 | 3 assertions PASS |
| `npm run check:version` | 0 | `check-version: 6.8.6 ✓` |
| `npm run typecheck` | 0 | |
| `npm run build` | 0 | built |

Before the fix, at `348faa7` with the `Step` enum restored (the file did not compile without it): 41 correct, E8 WRONG with `LEAKED music` (`head-ambient-sim-before-leak-rule.txt`).

### Requalification handoff (current; not run in this session)

- **Verdict:** requalification is not run. The corrective source is frozen at `c73301b`. The next session runs **one full, uncached grid from the start** on that SHA.
- Why a full run: product source changed after the last full run (`src/utils/tai/appleContext.ts`, `src/utils/governor/apple.ts`, `src/utils/tai/brains/appleBrain.ts`), and the test harness changed (`scenarios.swift`, `evidence.ts`, the five sims, the live-session consumers). Earlier passes do not carry over.
- The FAIL reports at `4c90cb2` keep their supersession banners and stay as historical evidence. The new run goes in a new report.
- Expect a NOT RUN to count as a failure in the grid. Set `LOCAI_SWIFTC` to a Swift toolchain, or the Swift-dependent files FAIL.
- Open item for the reviewer: `v686-shortcuts` (A22) is a pre-existing FAIL on this Linux toolchain. Decide whether that is a product defect, a Linux-only harness difference, or a harness fix, before the grid is read.
- `npm run lint` remains informational debt, as before.

## History

### Corrective source commit (`1bdda6c`)

| Field | Value |
|---|---|
| Corrective source commit | `1bdda6c9d8e290e498a04aa88ec2c2c0dc44abe1` |
| Parent (qualified FAIL evidence) | `4c90cb276dc65b3fcd583aa45d480cde79bdf2fc` (source `b49b58a…`) |
| Tree | `42985bed1eeb90484690bfb2416c59a74b7268f8` |
| Source fingerprint (same command as HANDOFF.md) | `042d73df61e18416d5d5f07bf66c2594c6d5c6c81bae19aa507e8fd6131d98a0` (1,331 blobs) |
| Version | 6.8.6 (unchanged) |

### Changed files (`git diff --stat 4c90cb2 1bdda6c`)

| File | Change | Rationale |
|---|---|---|
| `src/utils/tai/appleContext.ts` (new) | Holds the Apple context-window state: `APPLE_CONTEXT`, `APPLE_PROMPT_BUDGET_CHARS`, `noteAppleContextTokens`, `appleContextTokens`, `appleContextBasis`, `applePromptBudgetChars`. Code moved verbatim. | F1: authority-neutral home for shared state, one copy. |
| `src/utils/governor/apple.ts` | The state block is replaced by an import plus a re-export from `appleContext`. The adapter's logic and public names are unchanged. | F1: Governor consumes the same state; its API is preserved. |
| `src/utils/tai/brains/appleBrain.ts` | Imports `noteAppleContextTokens` from `../appleContext`. | F1: production TAI no longer imports the Governor adapter. |
| `tests/storage-integrity/tai-model-config.ts` | Expected card list gains `macgpt` in its real position. New MacGPT checks added in the same proof block: mode mapping, cloud family, no sections or defaults, "Never chosen automatically" note, OpenAI and text egress disclosure, no pixels, and the other cards' mode mapping. | F2. Strict existing assertions kept. |
| `tests/support/voice-ambient/scenarios.swift` | `Step` gains `playbackStart`, `playbackEnd(Bool)`, `replyEnd`, `echo(Bool)`, `reset`. | F3 (compile only). |

Not changed: the governor boundary assertion (`v681.gov.no_production_authority`), `AmbientEngine` / `Ambient.swift`, every other scenario, production Governor permissions, voice routing, Continuity, Mirroring, Desk View, cloud routing, owner shortcuts, the final iPhone microphone corrective, and version.

### Focused commands (run on `1bdda6c`, `LOCAI_SWIFTC` set to the verified Swift 6.2 toolchain)

| Command | Exit | Result |
|---|---|---|
| `node scripts/run-suites.mjs --suite storage-integrity governor-evidence-integrity` | 0 | PASS (F1 boundary assertion passes unchanged) |
| `node scripts/run-suites.mjs --suite storage-integrity tai-model-config` | 0 | PASS (F2) |
| `npm run tai:ambient-sim` | **1** | **42 scenarios: 41 correct, 1 WRONG (E8-music-in-engagement).** Compiles and runs; see BLOCKED below |
| `node scripts/run-suites.mjs --suite live-session tai-ambient` | **1** | 14 assertions PASS; FAIL on `v685.m9.ambient_engine_scenarios` (E8) |
| `node scripts/run-suites.mjs --suite live-session tai-apple` | 0 | 2 files PASS (Apple governor/context regression, incl. the `governor/apple` import path) |
| `node scripts/run-suites.mjs --suite live-session v686` | 0 | 8/8 files PASS (incl. `v686-macos27-readiness`, which proves runtime-reported and fallback budgets through the re-export) |
| `node scripts/check-version.mjs` | 0 | `check-version: 6.8.6 ✓` |
| `npm run typecheck` | 0 | 0 TS errors |
| `npm run build` | 0 | `✓ built in 7.38s` |
| `npm run lint` (information) | 1 | 273 errors / 204 warnings — unchanged from qualification; no lint finding in any touched file. The one-error delta over the 272 baseline is not from this corrective and is not attributable from existing evidence: **informational lint debt**. |

Logs: `docs/qualification/v6.8.6/evidence/corrective/`.

## History — BLOCKED on ambient scenario E8 (resolved above)

Scenario (`tests/support/voice-ambient/scenarios.swift`, added in `4c38da5`, 2026-10-25; it had never compiled, so this is its first execution):

```
E8: .final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .music(0.9, 0.1), .final("private music")
    expect finals ["first question"], wakes 1, discardedMusic 1, counters musicGated 1
```

Observed: `WRONG  finals ["first question"]  counters {addressedTurns:1, musicGated:1, wake.hey-tai:1, wakeQualifiedTurns:1, wakes:1}  LEAKED music`.

What the evidence shows:
- The engine behaves as the expectation describes: the music window gates the follow-up (`musicGated: 1`), and only "first question" is emitted as a final.
- The `LEAKED` flag comes from the harness leak rule: any unaddressed word from the scripted speech that appears in any emitted field counts as a leak. Here the word `music` appears in the emitted `ambientDiscarded` event, whose field is the fixed label `"reason": "music"`, not speech text.
- Expectation `discardedMusic: 1` requires that `ambientDiscarded` event, while the leak rule forbids the same word in an emitted field. The two conflict for this scenario.

Whether this is a harness-rule defect, an expectation defect, or a real privacy leak is the decision for review. I did not change the leak rule, the expectation or the engine. Per the corrective's instructions, this is a stop point.

Also note for the reviewer: the earlier grid's `live-session/tai-ambient.ts` **PASS** did not exercise these scenarios. The assertion printed `NOT RUN` while the sim failed to compile, and the file still counted as PASS. This is a gap in the grid's evidence, not a pass of the ambient scenarios.

## History — requalification handoff at `6493547` (superseded by the current handoff above)

**Verdict: BLOCKED** for final requalification, for one reason: E8 needs a review decision. Everything else in the corrective (F1, F2, the F3 compile fix, the focused suites above, version, typecheck, build) is green on `1bdda6c`.

For the independent requalification of the next candidate:

1. Decide E8 first. Options for the reviewer: (a) the leak check should exclude the fixed `reason` label, with `discardedMusic: 1` kept; (b) the expectation is wrong; (c) a real emission of the word is a defect to fix in the engine. Only after that decision should the candidate be built and requalified.
2. Re-run the full grid on the next source commit uncached (the grid may not be trusted for `live-session/tai-ambient.ts` until it reports the scenarios as executed, not NOT RUN). Consider making a NOT RUN for the ambient scenarios a failure in the grid.
3. Owner-Mac items are unchanged and not re-judged here (see below).

## Owner verification (reported, not simulated)

The owner reports that, after the round-5 correction, live speech and conversation work with the explicitly selected iPhone microphone, with macOS's normal studio input selection preserved. This is **OWNER-REPORTED PASS** for the explicit iPhone microphone route. It is not a simulated test and no new smoke was requested. The qualification executor did not run it personally. The explicit-route item is therefore no longer carried forward as unverified.

Still unverified, and remaining owner checklist items:
- The macOS 27 `#if LOCAI_SDK_27` path: cannot compile on Linux or macOS 26.5.2. **UNKNOWN.**
- `docs/build-contract/v6.8.6/OWNER_MAC_SMOKE.md` items not covered by the Gate S smoke rounds (cloud triggers and speech, shortcut approval and recipes, and the rest of that checklist), as the owner records them.

No merge, tag, release, paid provider call, or owner smoke request was made.
