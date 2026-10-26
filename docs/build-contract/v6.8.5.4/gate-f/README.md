# Gate F — bounded maintenance

Builder verification only. No complete grid or final qualification. Current configuration, no overrides or suppressions.

`npx eslint src --format json --output-file <receipt>` exits **1** before and after. **325 errors / 205 warnings → 321 errors / 205 warnings**, across **131 → 129 files with findings**. Exact file counts and rule distributions: [lint-summary.json](evidence/lint-summary.json). Full inventories and exit receipts are preserved beside it. Historical 346/194 → 295/194 was not substituted for the current baseline.

Four repairs in three modules:

- RoleIconPicker: filter ASCII control code points explicitly, retaining markup stripping, trim and two-code-point limit. Unicode glyphs remain intact.
- localArtifactRef: explicitly reject control code points and percent escapes; preserve path normalization, URL/absolute/traversal refusal.
- referenceSpec: retain the original error as `cause` through both preparation and numbered-reference errors, without changing messages or recovery paths. `Object.assign(new Error(message), { cause })` supports the project's ES2020 type target without changing compiler configuration.

`tests/storage-integrity/v6854-sanitizers.ts` PASS (exit 0): every ASCII control boundary, DEL, markup, non-BMP glyphs, traversal/URL escapes, and a real IndexedDB reference through a failing fixture fetch, preserving both nested causes. No provider/network call escapes the fixture. Raw focused evidence is copied into this gate's evidence directory.

Remaining lint is **NOT PASS**: primarily inherited React effect/ref/purity/immutability debt, plus the remaining mechanical rules in the inventory. No native, financial, provider-critical or ESLint configuration changes were made for debt reduction. #56 remains open.

Verification-only #25/#61/#24/#54 were already owner-verified, source-checked, tested and closed under explicit owner authority. Preserve [the maintenance matrix](../MAINTENANCE.md) and [closure receipts](../evidence/issue-closures.json); no duplicate closures. #63's whole-room findings remain deferred. #53 requires representative owner performance evidence.
