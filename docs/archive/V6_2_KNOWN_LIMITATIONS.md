## v6.2.1 update — 9 September 2026

Current v6.2.1 limitations are in [V6_2_1_HANDOFF.md](V6_2_1_HANDOFF.md). Full dependency-backed compilation now passes. Ollama Scribe is implemented as an optional bounded worker; Windows local launch, live inference and visual/performance verification remain untested. Earlier limitations below describe v6.2.

---

# LocAI v6.2 — Known Limitations

1. **Full dependency-backed production build was not executable in the build sandbox** because npm registry DNS was unavailable. See `V6_2_TEST_MATRIX.md`; local `npm ci && npm run typecheck && npm run build` is the release gate.
2. **Gemini Google Search exact dollars are account-state dependent.** The response can expose search-query count, but not whether the shared monthly free allowance has been exhausted. Trace records query count and possible fee; a strict hard ceiling cannot guarantee that hosted-search spend in advance.
3. **Some provider-hosted tools can incur service fees that are not perfectly reconstructable from a streamed response.** v6.2 records known units/fees and marks insufficient evidence `unknown` rather than zero. This is intentionally conservative.
4. **Legacy lifetime/session spend chips are not yet a complete replacement for Request Trace.** New trace receipts are the more authoritative audit surface. For example, OpenAI semantic embeddings are traced, but the old provider lifetime float is not yet a universal receipt-driven ledger.
5. **Ollama is not yet a normal Hub role/provider choice.** v6.2 ships the adapter, launcher, discovery, receipt and Diagnostics smoke path. Hub assignment belongs with the next Projects/Hub runtime redesign rather than an extra v6.2 UI branch.
6. **Forge/unComfy remain present.** Their engines are candidates for retirement, but their bespoke local-generation UX/backend work is intentionally preserved until it can be extracted/reused rather than deleted.
7. **Roundtable Full Files remains expensive by design.** It is now explicit opt-in. Selecting it can still multiply context across seats/rounds; the UI warns about that.
8. **Project first/changed-file context still uses its established full-then-index policy.** Unlike Roundtable, a single Project responder does not multiply the same context across multiple independent seats; further optimization is deferred until traces provide real evidence.
9. **Provider billing ambiguity after a dropped connection cannot be solved locally.** Under a hard ceiling, v6.2 conservatively retains the request reservation when the network outcome is ambiguous. Trace marks billing `unknown`.
10. **xAI stable prompt-cache routing for Grok 4.6 is a deferred optimization.** Accounting integrity came before cache optimization.
11. **Sora 2/Videos API is scheduled to shut down September 24, 2026.** The UI retains the sunset notice; no replacement workflow was added in this corrective release.
