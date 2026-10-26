# Reissue III — corrective candidate ready for owner acceptance

The compiler blocker is resolved and the native turn-boundary defect is reproduced and corrected. Source/tests: **b60d465efda598ed1d48f9cb7c325808a3c5582e**, branch `feat/v6.8.5.4-refinement`, continuing preserved checkpoint **c63ed24**. The later closeout commit changes documentation/evidence only. **Stop for owner visual/native acceptance; no qualification or RELEASE designation.** [Owner plan](OWNER-ACCEPTANCE-III-PLAN.md).

## Native reproduction and smallest correction

The actual existing Foundation-only Swift simulation ran against unchanged checkpoint c63ed24 before modifying native source. In `III-distinct-questions-cumulative-ranges`, the first question closes as `apple-u1` at 900 ms, playback starts at 1,000 ms and completes at 1,300 ms. New questions arrive at 4,000/8,000 ms with cumulative audio ranges [0,5000]/[0,9000] ms. `absorbLateResult()` reopens **apple-u1** as revisions 1/2, and the responder dispatch count stays **1 instead of 3**. Genuine repeated questions with new audio are absorbed under the same ID and also dispatch only once. The delayed same-audio correction correctly dispatches once. [Actual pre-fix facts](evidence/native-iii/before-native.json).

`VoiceTurnEngine` now retains whether reply playback has started for a closed turn. A recognizer range extending more than the existing 50 ms audio-boundary tolerance beyond that answered turn starts a new native turn, even when its start overlaps old audio or the words repeat. An unanswered paused request can still grow under its existing ID. Same-audio corrections remain revisions; the response boundary survives reopening/reclosing a correction and resets for a new turn. Existing energy/echo/barge-in/Stop gates remain authoritative. No browser-created IDs or repeat-response workaround, tuning-default change, consent change or native protocol change.

| Native boundary scenario | Before | After |
|---|---|---|
| Three different questions, completed answers, cumulative ranges | 1 ID / 1 dispatch, FAIL | 3 IDs / 3 dispatches, PASS |
| Three genuine repeats with new cumulative audio | 1 ID / 1 dispatch, FAIL | 3 IDs / 3 dispatches, PASS |
| Delayed correction of the same audio after an answer | 1 ID / 1 dispatch, PASS | 1 ID / 1 dispatch, PASS |
| Same-audio revision followed by a new question | New carry-through guard | 2 IDs / 2 dispatches, PASS |

[Actual post-fix facts](evidence/native-iii/after-native.json) retain scalar event ordering, audio ranges, IDs, final/revision classifications, timing and dispatch counts. Existing fixture transcript text is omitted from the archived old scenario rows. All **44 existing native scenario outcomes** match the pre-fix run; all **7 conversational yield scenarios** pass. The two pre-existing known limits remain explicitly recorded: `Y5-very-quiet-mic-defaults` and `S8-music-in-room-60s`. No calibration/tuning redesign was attempted. The pre-existing S9 paused-utterance, late-final and same-audio revision controls remain passing; stale Stop/disconnect, serialized requests, same-ID dedup and unauthorized image-grant/capture checks pass in the adapter regression.

Changed implementation/test files in this continuation only:

- `scripts/tai-native/Voice/BargeIn.swift`: response boundary plus end-of-audio classification.
- `tests/support/voice-bargein/scenarios.swift`: same-audio revision → new-question control.
- `tests/live-session/tai-voice-bargein.ts`: require all four boundary scenarios.

This is a demonstrated existing native matching defect, not attributed to the prior visual reissue. Native compiler execution is now PASS; **owner-native microphone/audible acceptance remains pending**.

## One bounded official toolchain attempt

The updated active runtime allows `download.swift.org`; the single compiler download succeeded HTTP 200, within the 180-second limit. Official archive: Swift 6.2 RELEASE, Ubuntu 24.04 x86_64, **1,007,380,084 bytes**. Local archive SHA-256: **8e3d63a3371caad495e694414b9b9a22c5f68c6473077406c7296472a41bc077**.

Before extraction or execution, GPG verified the detached official signature over the complete archive: **GOODSIG / VALIDSIG**, signer **52BB7E3DE28A71BE22EC05FFEF80A866B47A981F**, matching the Swift project's published 6.x release fingerprint. The isolated keyring has no web-of-trust certification, as expected; provenance was checked against the official project's fingerprint, not inferred from local GPG trust. Signature verification authenticates the archive contents; the recorded SHA-256 is a local content identity, not a claim of comparison with an independently published SHA-256 manifest. [Exact URLs/provenance](evidence/native-iii/toolchain-provenance.json), [signature receipt](evidence/native-iii/signature-verification.log), [official fingerprint reference](evidence/native-iii/official-key-fingerprints.md), [HTTP response](evidence/native-iii/swift-download.headers).

The initial key URL used a nonexistent repository path (404); GitHub metadata located the official `swiftlang/swift-org-website` key bundle. No second compiler download, community fork or arbitrary release binary was used. The toolchain exists only under `/workspace/.locai-swift` and was used solely for the existing Foundation simulations. No Mac, application install, global compiler or environment configuration was modified. The 1 GB archive/toolchain is not committed.

## Targeted verification only

Command executed with `LOCAI_SWIFTC=/workspace/.locai-swift/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc`:

```sh
node scripts/run-suites.mjs --suite live-session tai-voice-bargein v6853-speech-turn-integrity tai-ambient v6854-ambient-continuation --report --report-dir /workspace/artifacts/LocAI-v6854/reissue-iii-native-attempt/targeted
```

**4 files executed / 4 PASS**, zero reused/skipped/failed/unknown/not-run. Native barge-in and ambient simulations actually compiled and executed, using Swift 6.2 with the existing harness's `-swift-version 5` mode. [Runner receipt](evidence/native-iii/targeted/summary.json), [command output](evidence/native-iii/targeted.log). These targeted development receipts retain the honest precommit HEAD/dirty metadata; they are not a clean-source qualification claim. [Committed source identity](evidence/native-iii/source-identity.json): source commit b60d465, tree `3e23f17042aee01ea7e54a98295b6bcc6cfdb390`, digest `8798e3878ebb51e32545e3dad9fe462ce3c8ad29dc67fce448ebee75b6382884`, 1,307 entries; builder evidence only.

Completed Research Target and Google Search source, tests and browser investigations were **not repeated or changed**. `git diff c63ed24 -- src package.json package-lock.json` is empty. Their passing targeted checks, typecheck and production build are preserved in the [previous report](HANDOFF-BLOCKED-c63ed24.md) and [acceptance-III evidence](evidence/acceptance-iii/). No new frontend build was needed for this Swift-only runtime correction. Their earlier compiler blocker text is historical and superseded here. Prior raw owner research bytes were unavailable: the research example remains a labeled reconstructed format fixture; Google evidence remains exact retained public provider output, not an owner's live replay.

Review screenshots: [Research summary](evidence/acceptance-iii/browser-after/light-390-research.png), [full evidence inspector](evidence/acceptance-iii/browser-after/light-1440-full-evidence.png), [dark Google activity](evidence/acceptance-iii/browser-after/dark-1440-search.png).

## Narrow reproduction on the owner's existing Mac

No compiler installation or Mac upgrade is needed if the existing `xcrun` toolchain works. From this branch's repository root:

```sh
LOCAI_SWIFTC="$(xcrun --find swiftc)" node --input-type=module - <<'JS'
import {runSim} from './scripts/tai-native/bargein-sim.mjs';
const r = runSim();
console.log(JSON.stringify({ran:r.ran, compiler:r.compiler, reason:r.reason,
  output:r.output, turnBoundaries:r.turnBoundaries}, null, 2));
process.exitCode = r.ran && r.turnBoundaries.length === 4 &&
  r.turnBoundaries.every(x => x.correct) ? 0 : 1;
JS
```

Expected: `ran: true`; all four `correct: true`; dispatch/unique-ID counts **3, 3, 1, 2**, with cumulative incoming ranges and completed-playback events between questions. Running this narrow simulation at original checkpoint c63ed24 instead produces **1, 1, 1** across its three scenarios, with the first two `correct: false`. This command does not open a microphone, call a provider or modify an installed helper. It exits 1 for a compile failure, missing toolchain or incorrect boundary.

Owner acceptance: use the corrected native helper through the existing Mac build/start workflow, ambient **off**, one uninterrupted session. Ask three ordinary questions after each answer ends. Expect **three separate user turns and three audible answers**. Then repeat the same words as a genuine new question and try a mid-sentence pause: repeats must receive a new answer, while the paused request stays one request without duplicate captures/requests. Cloud Foundation simulations cannot certify the real microphone, Apple's recognizer or audible playback. Review Research Target and Google presentation using the unchanged UI candidate as needed.

**No full grid, final qualification, paid calls, version bump, merge, tag or release.** Version authorities remain 6.8.5.3; #53 remains deferred/open, #56 remains unresolved. Financial, registry, provider routing, consent, Event Horizon and composer authorities are untouched. Complete corrective implementation is now delivered; stop for owner acceptance.
