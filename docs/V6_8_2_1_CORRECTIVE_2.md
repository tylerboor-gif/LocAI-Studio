# v6.8.2.1 corrective-2 — Roundtable Kimi-Web cascade (owner live run, Oct 8 09:42 PM)

Base: owner-uploaded `LocAI-studio_v6_8_2_1.zip` (sha256 7888592d…), tag `baseline-reissue`. Version unchanged (6.8.2.1).

| Defect | Root cause | Fix | Proof |
|---|---|---|---|
| Kimi K3 receipt "model price Unknown" | Kimi reported 10,752 `cache_write_tokens`; LocAI's K3 row had no cache-write rate, so `frontierUsageCost` refused the whole receipt | First-party K3 cache-write rates (5 min $3.00, 1 h $6.00 / 1M; owner-supplied platform.kimi.ai copy, 2026-10-08) in `utils/kimi.ts` → pricing registry → canonical rates | Replay: Kimi receipt = (155×3 + 10,752×3 + 3,487×15)/1M |
| GLM + Claude refused "unbounded, unauthorized billing" | Bounded-exposure status checked the REQUESTED hosted tools, not the transmitted request; Kimi's Web was withheld, so the plain request was wrongly unbounded | Decided after withholding, on the transmitted request | Unreported-usage variant fails with only this fix reverted, passes with it |
| "Check this provider's key in Accounts · class credential-required" | `unauthori[sz]ed` in the credential regex matched "unauthorized billing" | Spend-guarantee refusals classify as `cost-uncertainty`; copy says it is not a key problem | Classification test |

Evidence: `docs/qualification/v6.8.2.1-c2-baseline-comparison/` (uploaded baseline FAILS; corrected PASSES; broker-fix-reverted fails only the variant that isolates it).

Suites at the corrective commit (`docs/qualification/v6.8.2.1-c2-logs/`): pricing, hub-execution, surface-parity, recovery-review, ui-honesty, bench-integrity PASS.
**Pre-existing failures in the uploaded reissue (identical on its baseline) — RESOLVED in the audit follow-up (stale tests aligned; dropped release note restored; see CORRECTIVE_2_AUDIT.md). Final grid at f4edbdb: 16/16 + build green.** Original note:
provider-wire `execution-environments.ts` (4 assertions: "Completed action identity differs…"), mounted-ui `app-root.tsx`
(release-notes label) and `draft-header-pill.tsx` (tooltip). The uploaded reissue is therefore not suite-green.

Notes: the admission bound prices cache writes at the higher of input/5 min/1 h write rates, so Kimi K3 input is now bounded at
$6/M (conservative; LocAI never requests the 1 h TTL). A genuinely unbounded, unauthorized charge from one seat still stops
later seats under a shared hard ceiling — per-seat ceilings would be an owner policy decision. Owner smoke: re-run the same
Roundtable (Grok, GPT, Kimi + Web, GLM, Claude, $1.00) once.
