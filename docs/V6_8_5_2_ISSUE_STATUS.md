# LocAI v6.8.5.2 issue status

Status at source freeze: **OWNER ACCEPTED WITH DOCUMENTED VISUAL EXCEPTIONS / INDEPENDENT QUALIFICATION CANDIDATE / NOT RELEASED.**

Branch: `fix/v6.8.5.2-gate-f-qualification`. Base delivery: `ec13ce12d7c06d41850c7f082cf1aae0d87a2a9f`; frozen product/test source: `80d6da717fc70f8084eb1d24a10b16806e078bc2`. The new version-bumped source SHA, full-grid result, and evidence checksums are added after qualification without rewriting earlier Gate A–E receipts.

| Area / issue | State | Evidence and remaining work |
| --- | --- | --- |
| v6.8.5.2 TAI conversational vision, approved stills, turn-linked evidence and bounded local retention | Built; required deterministic claims registered | `docs/build-contract/V6_8_5_2_QUALIFICATION_CLAIM_DELTA.md`; tests listed in `docs/V6_8_5_2_CHANGELOG.md`. No new owner-Mac inference acceptance is claimed. |
| Historical v6.8.4.2 handoff checks | **HISTORICAL CLOSED / NOT EXECUTED FOR 6.8.5.2** | Two exact test files, historical manifests, source hashes and prior v6.8.5.1 result/log receipts remain preserved in `docs/qualification/v6.8.5.2/gate-f/TEST_SELECTION_INVENTORY.json`. Old per-file PASS evidence is not counted as fresh 6.8.5.2 PASS or as qualification of v6.8.4.2. |
| Apple/Qwen settings, model cards, tool truth and local interruption/yield | Built; required deterministic claims registered | `tests/live-session/tai-model-config-wire.ts`, `tai-apple-brain.ts`, `tai-voice-yield.ts`, `tests/mounted-ui/tai-model-cards.tsx`, `tests/storage-integrity/tai-model-config.ts`. Native SDK availability and actual owner-Mac audio behavior remain separate. |
| Full/Mini Void Composer (owner-accepted visual exceptions) | Accepted as current implementation; follow-up remains open | The recessed-under-page effect, local hexagonal deformation/edge light, and final proportions remain incomplete. The software-renderer Retry pointer interception is open. Earlier screenshots and diagnostics remain in the composer recovery evidence; this release does not claim exact visual parity. |
| #54 / #60 — TAI presentation and diagnostics | Carry-forward follow-up where applicable | Preserve existing accepted TAI rail/Tuning changes. Native discovery, owner display/GPU behavior, and visual follow-up remain distinct from deterministic tests. |
| #59 — local vision and owner-only camera/screen review | Existing owner observations preserved; new semantic Mac path not claimed accepted | Prior real local readiness, one-shot capture and exact preview observations remain attributed to the earlier build. Owner-Mac grounded answers and the new conversation-linked flow remain unverified here. |
| Ambient listening lifecycle | **OWNER-ACCEPTED DEFERRED VERIFICATION — NOT PASSED, NOT FAILED** | Hey Ty triggered a spoken response; full music rejection, unaddressed speech, consent expiry/disarm, and lifecycle behavior still need owner-Mac verification. |
| Logic Pro coexistence | **OWNER-ACCEPTED DEFERRED VERIFICATION — NOT PASSED, NOT FAILED** | Simultaneous studio recording/production with TAI listening has not been tested; no stability/no-dropout claim. |
| Always on | **OWNER-ACCEPTED DEFERRED VERIFICATION — NOT PASSED, NOT FAILED** | Background presence/reminders have not been verified in actual owner-Mac operation. |
| Qwen memory recall | Partial evidence retained | Owner observed recall; the automated recall check did not complete. |
| M10 speed baselines | Partial evidence retained | Baselines completed; some warm-run measurements are unavailable. |
| Local barge-in | Implemented; reliability limitation retained | Natural interruption works in all three local modes; first-attempt reliability remains imperfect. |

No issue is closed by this document. GitHub #69 remains the v6.8.5.2 status thread; related owner follow-up stays discoverable on the existing TAI voice/tuning issues. Qualification results and archive location are recorded in the Gate F completion section after the authorized full run.
