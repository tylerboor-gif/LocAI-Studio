# Current maintenance continuation — October 25

Gate F1 is now implemented: current established-config lint **325 errors / 205 warnings → 321 / 205**, with four bounded repairs and focused evidence. [Inventory, rules, files and limits](gate-f/README.md). #56 remains open. The historical verification matrix/authorized closure receipts below remain valid; do not repeat closures. Gate C was owner-accepted. #71's newest stage-alignment amendment, #63 whole-room findings and #53 representative performance evidence remain open. See [the final builder handoff](HANDOFF.md). Additional issue comments were initially blocked by automatic approval review, then posted after the owner explicitly authorized GitHub notes. Exact comment receipts are linked from the handoff; all four remain OPEN.

---

# v6.8.5.4 verification-only maintenance matrix

The owner explicitly reports these items user-verified and authorizes closing corresponding GitHub issues if source checks pass. This supersedes the pasted plan's default no-automatic-closure rule. These are existing fixes, not new UI acceptance or independent release qualification.

| Issue | Disposition | Source and current focused evidence |
|---|---|---|
| #25 | VERIFIED ALREADY FIXED | EvidenceDisclosure.tsx uses a button, explicit ▸/▾, aria-expanded/controls and hidden content, without a browser-native summary marker. decision-lab.tsx mounted toggle/candidate checks PASS. Owner browser verification supplied in this request. |
| #61 | VERIFIED ALREADY FIXED | ExportButton includes portal menu in outside-press containment and returns focus; conversationExport maps complete messages/evidence. export-button-portal.tsx PASS: one real menu action/download filename, all three formats, multiple seats, failed/stopped status, receipts and truthful failure. Owner download/parity verification supplied. |
| #24 | VERIFIED ALREADY FIXED / stale financial defect NOT REPRODUCED | Existing compact workspace-create styles retain coarse-pointer targets; v6831-controls.tsx PASS. roundtable-presentation-scope.tsx PASS confirms session-local presentation with preserved receipts across navigation. No budget/economic correction invented. Owner visual verification supplied. |
| #54 | VERIFIED ALREADY FIXED | TaiNativeRail text uses tn-pre wrapping/overflow containment in 68-tai-native.css; acceptanceStore retains results outside component lifetime. tai-rail-rehome.tsx PASS confirms On/Off, Diagnostics/Tuning ownership and retained session controls; v6853-tai-host-lifecycle.tsx PASS confirms one app-wide host. Owner rail verification supplied. #65/#66 remain separate. |

Source: 4c38da57464949bcb59abad70e4d9e6f3c2cc6d2. Final 6/6 mounted receipts are in evidence/final-mounted. No speculative patches to these maintenance fixes. #63 remains open for whole-room findings; #53 needs representative measurement; #56 lint inventory/reduction remains pending. GitHub closure outcomes are recorded after push.

## GitHub outcome

After handoff 21ae2aa was pushed and remote-verified, #25, #61, #24 and #54 were closed as completed with issue-specific evidence comments. API responses confirm CLOSED / completed; exact comment links in evidence/issue-closures.json. No other issue was closed.
