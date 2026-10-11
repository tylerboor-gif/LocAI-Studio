# v5.2.8.2 progress gate

**Finished:** 3 Sep 2026. Typecheck + rail-honesty smoke after leftover fixes.

## Overrides from Ty this turn
- Keep Generate image on Claude & Kimi (borrowed image engine — already wired).
- Audit EVERY model per provider, not only the selected one.
- Add mini models: Claude Haiku (tools on), Gemini Flash-Lite / mini.
- Fable 5.1 is a first-class config (prices, thinking always-on, computer/browser).
- Tint Claude toggles; audit other rails (Gemini/Kimi `--accent` now match SPACE_TINT).
- Do not invent a Codex tool.

## Jobs
- [x] J1 GPT continuation: force Responses when previous_response_id; live config; Projects loop too
- [x] J2 Done proposal cards dismiss
- [x] J3 StudioTopBar bounce (attention → `.studio-dest.needs-you`)
- [x] J4 TurnPulse stays live through tool hops
- [x] J5 snapRail on model change + toolsFor(model) on every ToolsSection, including Roundtable
- [x] J6 Holding out of bubble
- [x] J7 Haiku thinking (budget), Gemini flash-lite merge, GPT-5.4 Mini fallback
- [x] J8 Claude `--accent`; Gemini/Kimi accent aligned to SPACE_TINT
- [x] J9 Gemini 2.x hosted tools hidden (cannot share a turn with app tools)
- [x] J10 Docs, version 5.2.8.2, zip
