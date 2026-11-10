# Owner probe and follow-up — November 10, 2026

[Issue #101 receipt](https://github.com/tylerboor-gif/LocAI-Studio/issues/101#issuecomment-6769402013)
for `c7ce3fd042da3c4e347c0bf7e8ee6aefe6896d56`, tree
`b0ec8ed778b5a21253af838bce5717f069749a52`, stage `hands-a`:
**VERIFIED / VALID · 9 PASS / 2 FAIL / 1 NOT RUN**. Original receipt is unchanged.
The run finished at 9:05 AM America/New_York. Verification checked schema, source,
tree, payload and probe-list hashes against the posted comment.

## Findings

- macOS 27.2.1 (26B131), M2 Pro; SDK 26.5, Swift 6.3. Native build/check passed.
  This confirms the running OS and existing bridge, not SDK-27 image/profile APIs.
- Microphone/camera/screen/calendar/reminders granted. Contacts not yet requested;
  Automation is asked on first use. Apple model is available.
- Nine deterministic safeguard files passed on the Mac.
- Gestures: swipes, Expand, pointer safety, confidence-loss safety and restart
  passed; ordinary-motion rejection and middle-finger Stop failed. Keep FAIL.
- Rehearsal: exact terms, Stop/resume, revisions, gesture takeover, confirmation
  and restart passed. Login/CAPTCHA handoff and uncertainty recovery failed.
- Native Hands/model gates remain NOT RUN / NATIVE_MODEL_GATES_PENDING.

## Direct owner changes

All supported poses and motion gestures need test cards. Fine-tune swipes against
ordinary-motion false positives. Improve middle recognition while refusing
pointer ambiguity. Preserve accepted Expand and add a deliberate inward two-hand
Collapse that returns from the enlarged camera without stopping it.

Move rehearsal to TAI Activity within its existing board layout. Integrate fake
attempts and their outcomes into the actual Activity history, clearly simulated.
Provide Start Simulation and an in-app guided flow; terminal probe questions
must not be the workflow. Repair handoff and uncertainty paths and retain exact
approval, durable intent, Stop, stale-target and duplicate protections.

## Work boundary

Continue the authorized .7 corrective and deterministic Gate 2/4/5/7 work. Do not
call Checkpoint A accepted or proceed to a real booking. SDK 27 API availability,
scoped native AX execution, real-model comparisons and Mac contention still need
proof. Main remains `d6603f984cf3991a61c6c18b35b6b515eb170ab7`; the historical
411 executed / 404 PASS / 7 FAIL record and owner exceptions remain unchanged.

## Later owner-observed toolchain discovery — PASS

The owner subsequently verified the Mac mini's selected standalone **Command
Line Tools for Xcode 27.2**: macOS 27.2.1, developer directory
`/Library/Developer/CommandLineTools`, Apple Swift **6.4.2**, target
`arm64-apple-macosx27.2.0`, macOS SDK **27.2**. This is owner-observed Gate 0
Toolchain Discovery PASS, not a replacement of the earlier SDK-26.5 receipt and
not proof that full Xcode is installed or selected.

Source inspection confirms `scripts/tai-native/build.mjs` fingerprints OS build,
SDK version and Swift version. SDK/compiler changes already invalidate the native
bundle stamp and rebuild the helpers. Recheck only its focused SDK/compiler
fixtures and the next source-bound native build/check on the updated owner
machine. Hosted macos-15/Xcode-26 is not proof of Swift-6.4.2/SDK-27.2 compilation.
No Swift source is changed by this UI/gesture corrective; helper compilation on
the updated toolchain remains separately gated until its receipt arrives.

Do not infer AFM image input, dynamic profiles, context APIs or new Vision runtime
capabilities from SDK installation. The SDK-27 compile feature flag remains off
by default; targeted native/runtime checks remain required. Preserve all existing
passing evidence, owner failures and the historical grid. No full-grid rerun.
