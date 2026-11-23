# v6.8.8 "TIA" (CLOSED · Linux-checked · Swift compiled and Swift-only tests run on the sandbox Mac CI · NOT RELEASED · NOT QUALIFIED · Ty's final check pending)

Branch `claude/zealous-lamport-joay5y`; **the candidate is the branch tip** named in the session report. Version 6.8.8 (`package.json`, `src/types.ts`). Nothing here is accepted on Ty's Mac, except the probe receipts named in the reports. The milestone grid has not been run on this build.

- **What it is:** TIA (she/her) as the assistant's name wherever she is shown or spoken to Ty; TIA as analyst (proposals on Today, model facts); memory that learns only from Ty; one typed routing decision per turn with an `about_ty` field; one Apple session per conversation with turn profiles; echo and microphone fixes (one recognizer channel, echo cancellation with any mic); the Hub's save as one record per job; the Hub and settings-rail cosmetics; probe kit truth. Gate by gate: [CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md).
- **After Ty's closing check (11-22, 11-23):** F1 to F16 found. Fixed: F1, F2, F3 (partly), F6 to F9, F11, F12 (built, not proven on the Mac), F13, F14, F15 (framing), F16. Named and carried: F4, F5, F10. Causes: [GATE_A2](docs/build-contract/v6.8.8/GATE_A2.md#after-the-closing-check).
- **Not run, by Ty's choice (11-22):** Gate 0's voice-started job and every Gate 0 or Gate 0b look that needs a running Hub job; carried to the later Hub build. The Desk Lab correctives moved to the iPhone scan track (11-21); the desk stages are not run in v6.8.8.
- **Carried to v6.8.8.1:** see CLOSEOUT, "Carried to v6.8.8.1".
- **Known failing, not from this build:** `tests/hub-execution/v6875-gate8.ts` "planning the Hub refuses…" is in `KNOWN_FAILING`, bisected to `1bc1a817`. It fails wherever it runs. A Hub change, for the later Hub build.
- **Repository:** build folders v6.8.6 to v6.8.7.5 and v6.8.8's superseded gate reports are on the archive branch `archive/build-contracts-to-v6.8.8` (house rule 16). `docs/build-contract/v6.8.8/` keeps the plan, Amendment 1, GATE_A, GATE_A2 and CLOSEOUT. The hygiene allowlist has no folder limits.
- **Verification at close:** `npm run check:artifacts`, `node scripts/preflight.mjs` (`PREFLIGHT_METADATA_PASS`), `npm run check:version` (6.8.8). The final test and CI results of the candidate are named in the session report.

## History

The older text of this file (every v6.8.8 gate record, v6.8.7.5 and earlier builds) is kept on the archive branch at the same path, as of `13e5f28a`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/BUILD_STATE.md
