/** Reconstructed FORMAT fixture from owner-described headings, not exact provider/owner response bytes.
 * Values are test proposals, not verified Kimi capability/pricing facts. */
export const RESEARCH_TARGET_ID='kimi-k3.1-owner-format-fixture';
export const GEMINI_RESEARCH_FORMAT=`# Official-documentation evidence for ${RESEARCH_TARGET_ID}
Provider: kimi

| Field Name | Resolved Value / Documentation Finding | Verification Status | Official Source URL & Notes |
| :--- | :--- | :--- | :--- |
| \`modalities.input\` | Text and images | Verified (researcher claim) | [Documentation](https://platform.moonshot.ai/docs/guide/kimi-k2-5-quickstart) — neighboring version must be checked |
| \`limits.context\` | 1,048,576 tokens | Verified | https://platform.moonshot.ai/docs/guide/kimi-k3-1 |
| \`reasoning.effortLevels\` | low, medium, high | Documentation finding | https://platform.moonshot.ai/docs/api/chat |
| \`tools.functionCalling\` | Supported | PASS | https://platform.moonshot.ai/docs/guide/tool-use |
| \`transport.restrictions\` | OpenAI-compatible chat; streaming | Proposed | https://platform.moonshot.ai/docs/api/chat |
| \`pricing.input\` | Unknown | Unresolved | No current official rate located |
| \`lifecycle.deprecation\` | No deprecation notice found | Unverified | https://platform.moonshot.ai/docs |

## Draft integration contract
\`\`\`json
{"model":"${RESEARCH_TARGET_ID}","provider":"kimi","facts":{"temperature":{"value":"0–1","status":"model proposal"}}}
\`\`\`

## Alleged independent V&V
- [x] PASS capability parity
- [x] PASS independent verification
These statements are model narration, not LocAI receipts.

## Source notes and unresolved findings
The input-modality source names a neighboring model; verify applicability to the exact target.
${'Long-form integration and source notes remain part of the original response.\n'.repeat(180)}
End of original format fixture.`;
