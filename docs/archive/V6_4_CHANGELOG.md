# v6.4.0 changelog — Projects Foundation

See `docs/V6_4_HANDOFF.md` for mechanisms and evidence. Summary by plan section:

- **A** One download per generated image (`resultId` + global claim); animated provider-accent loader;
  pill controls replace 9 browser-default controls; shared `DurationControl` on 4 video surfaces;
  Reference Builder Upload mode, bounded workspace, restored picker, non-wrapping header.
- **B** Model-neutral Project conversations; immutable per-reply provenance with legacy fallback.
- **C** Projects backdrop and multi-provider glyph; identity chip and composer follow the responder.
- **D** Lifetime `Project $x` chip with provider/model breakdown; lost-hop spend bug fixed; ledger
  `projectId`/`model`.
- **E** Pin / On demand / Off sources; manifest with hashes; "full first" retired; exact `read_file`
  contract; retrieval limits in the rail; memory read cap relabelled.
- **F** Cross-chat index + `read_project_chat`, Work Log rows.
- **G** Memory read boundary; authority model; Project-chat Core writes/promotion need the user.
- **H** Digests stale against their named source's live hash.
- **I/J/K** Project Home; artifact references; Roundtable `sourceProjectId`.
- **L** Settings rail measures the top bar; pinned rail reaches the bottom.
- **M** Context inspector.
- **N** `npm run test:v64` (26 tests); version 6.4.0.

v6.4 migration note: Existing selected Project files remain available to models but are no longer automatically injected in full on a conversation's first turn; explicit Pin/Include controls now govern full-body context.
