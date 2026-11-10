> November 10 update: owner hands-a now verifies macOS 27.2.1 and the existing native helpers/model availability. A later owner observation verifies selected standalone CLT/SDK 27.2 and Swift 6.4.2. Those supersede prior OS/toolchain NOT RUN rows only; image/profile/AX/runtime acceptance remains gated. See OWNER_REVIEW_2026-11-10.md and CORRECTIVE_R2.md.

# Gate 0 focused recovery

Historical milestone receipt is unchanged: source
`2f0dd9b9d0f189a9d09977586434d3311c2eb8c3`, run
[42722652635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635),
411 executed / 404 PASS / 7 FAIL. No full grid was rerun or dispatched here.

Focused reproductions used the merged development baseline plus the independent
Desk Lab slice. Both raw reproduction and recovery output remain in the local
ignored `.locai/` tree, not committed logs. Results below are focused Linux
fixture evidence, not a new qualification of the whole application.

| Inherited failed file | Demonstrated cause / correction | Focused result |
| --- | --- | --- |
| `tests/mounted-ui/app-root.tsx` | Current release badge omitted qualification and smoke disposition. Badge now states development exceptions, original 404/411 FAIL and not released. Test accepts explicitly recorded exceptions without inventing a successful smoke. Historical changes remain accessible. | PASS |
| `tests/mounted-ui/v6863-test-lab-nav.tsx` | Expected lists omitted Desk Lab. Expectations now include its actual stable `tai-desk-lab` ID; test opens its actual mounted view, checks a single selected view and saved navigation. | PASS |
| `tests/live-session/tai-persona-registry.tsx` | Synthetic local Qwen responsiveness prompt missing from inventory. Registered its exact source as read-only; inventory scan and locked-entry protections retained. | PASS |
| `tests/live-session/v6864-gate4-corrections.ts` | Trigger store used a fixed clock; notice wrapper used wall time, so its notice had expired. Pass the same existing injectable clock to the wrapper. Unrelated weather still cannot inherit delete approval; no production expiry rule changed. | PASS |
| `tests/live-session/v6865-keep-ready.ts` | Fake worker `/load` omitted `warmed`, unlike the real worker's successful silent generation contract. Fixture now returns explicit loaded/warmed fields. Crash/receipt/backoff/restart and rewarm assertions unchanged. | PASS |
| `tests/mounted-ui/tai-vision-evidence.tsx` | The scripted launcher returned `{ok:true}` for `/tai/triggers/notices`, so the trigger wrapper failed before source choice. Return the actual empty `{notices:[]}` shape; all look/hash/cancel assertions remain. | PASS; returns to blocking status |
| `tests/mounted-ui/tai-vision-turn-evidence.tsx` | Same missing trigger-notice fixture contract; fixed without changing capture/confirmation/retention assertions. Exact original-byte retention and deletion pass. | PASS; returns to blocking status |

These are focused fixture recoveries of all seven inherited files. Historical
404/411 remains unchanged; actual Mac vision/runtime and dependent Hands native
contracts are unqualified. Neither held test was deleted or suppressed; both
return to blocking status. Owner exceptions remain first-reply Apple fallback
and the large-Gmail deadline; neither becomes a PASS from these fixtures.

## macOS 27.2 capability matrix

| Capability | Source / cloud observation | Owner runtime |
| --- | --- | --- |
| OS, Xcode/SDK, signing and permissions | Linux; no Swift compiler. Hosted native workflow selects macos-15 / installed Xcode 26. | NOT RUN; `os-check` required |
| AFM context size | `appleRuntimeContextSize()` is SDK-27 opt-in; the bridge labels unavailable values `verify-on-mac`. | NOT RUN |
| AFM image input / native dynamic profiles | Current Apple bridge has text/tool operations; no approved-image or native-profile integration. Must verify actual SDK/runtime APIs before Gate 1 implementation. | NOT RUN / not wired |
| AX and OCR / selected window | Existing screen capture and Vision modules are present. Selected-site AX availability and complete observation identity/freshness contract are unproven. | NOT RUN |
| Camera / gestures | Existing native `handPose.track`; new recognizer and actions fixture-tested locally. No Swift changed. | NOT RUN; `desk-gestures` probe prepared |
| Mail / Contacts / Shortcuts | Existing source and grants retained. Bounded real-account reads, new OS permissions and Shortcut creation not exercised. | NOT RUN |
| Pocket/Qwen / Stop / contention | Recovery fixtures passed; owner voices/models untouched. | NOT RUN; existing `os-check` / voice probes needed |

Gate 0 remains IN PROGRESS. The owner selected `parkrdu.com`; a read-only HEAD request was blocked by cloud
policy (CONNECT 403). No site flow or AX behavior was inferred. Dedicated
browser/profile remains open. Performance budgets await owner measurements.
Proposed named follow-up: **Shortcut Creation Pilot**, after platform/vision
prerequisites, with a bounded supported workflow. Owner scheduling remains open;
existing execution is not creation.
Gates 1–5 and 8–9 remain pending. Gate 7 has a bounded fake-site host rehearsal and runnable hands-a; its full exit and Checkpoint A remain incomplete. Gate 6 has the owner-reported failure corrected in fixtures and streamed browser checks, with live acceptance still NOT RUN. See HANDS_REHEARSAL.md.
