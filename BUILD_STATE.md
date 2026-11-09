# LocAI v6.8.6.6 Ready to Act — build state NOT RELEASED

**Status: IN PROGRESS · OWNER CHECKPOINT A · NOT RELEASED · NOT QUALIFIED.** Branch `claude/ecstatic-noether-xbuqcm` from `main` `43e88925768c43ef7c37bbc89512d259e109144e` (v6.8.6.5 Knowing II, merged as an owner-review development baseline with named exceptions: [RCA](docs/build-contract/v6.8.6.5/OWNER_EXCEPTION_RCA_2026-11-08.md); its failed milestone verdict, 397/403 on `fadbdd9`, stands unchanged).

Plan: [v6.8.6.6 build plan](docs/build-contract/v6.8.6.6/LocAI_v6_8_6_6_READY_TO_ACT_BUILD_PLAN_2026-11-09.md). Reports: [GATE_REPORTS.md](docs/build-contract/v6.8.6.6/GATE_REPORTS.md). Permanent rules: [HOUSE_RULES](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| Owner addition: desk look | Done | `c6a24cad`; `v6866-desk-look.ts` 5/5 |
| 1 One voice in charge, TAI yields | Code done; Mac numbers pending (`ready-a`) | `64602f3c`, `ec069d93`; `v6866-voice-receipts.ts` 3/3, `v6866-background-yield.ts` 4/4, `probe:test` 31/31 |
| 2 Action records and identities | Done | `94c55ac0` (A03), `025dde60` (R64-07); `v6866-action-records.ts` 7/7, `v6866-mail-identity.ts` 2/2 |
| Owner Checkpoint A | Waiting for Ty | `ready-a` stage; voice limit and regression budget are Ty's |
| 3 Shelf | Not started | |
| 4 Useful workflow | Not started | |
| 5 Fixes and cleanup | 5a/5b/5c/5e done; 5d not started | `c9d73acf`, `8846ce90`, `8e260b22`; `v6866-gate5-fixes.tsx` 4/4, `v6866-mini-navigation.tsx` 1/1 |
| 6 Desk Lab | Not started (cut first) | |
| 7 Close | Not started | |

**Held tests:** #102 `tai-vision-evidence.tsx` (Stop step fixed as selector drift; now fails later, cause unknown) and `tai-vision-turn-evidence.tsx`; the two Qwen saved-voice tests stay held until Gate 5d.

**Stored data added:** `locai:tai:action-records:v1` (browser storage: action intents and outcomes, ≤ 500, no message bodies); `locai.tai.lookPreferredDesk` (the chosen desk camera). Mail grants may now hold `acct:<Mail account id>` entries beside the older kinds.

**Rollback:** reverting to `main` keeps all stored data readable by the older build (action records and the desk preference are ignored; `acct:` Mail grants are dropped by the older ledger's kind filter, so Mail reading would need switching on again).
