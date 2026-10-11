# v6.4.4.1 — Triage Recovery

> Historical release record. v6.4.5 preserves this synchronous transport and
> adds the subsequently owner-verified `n` 1–6 contract; current truth is in
> `V6_4_5_PROVIDER_TRUTH.md`.

This is a narrow recovery release over the supplied v6.4.4 tree. It does not add
provider capability or begin v6.5.

## Runtime and navigation

- Removed the duplicate `generateRail` external store that accepted a freshly
  allocated React node on every render and synchronously notified `App` again.
- Put Z.ai Image/Video and Alibaba Image/Video on the mature
  `FloatingCommandBar` → `ControlsSlotProvider` portal already used by working
  Generate pages. All four remain real routes with settings in the composer and
  pinned rail.
- Kept same-provider child navigation/no-op behavior and all v6.4.4 provider
  transports intact.

## Shared shell authorities

- Generate, Interact and Accounts now render from separate remembered provider
  identities. Connections is neutral and cannot overwrite Account memory;
  Projects remains responder-driven.
- `--settings-rail-w` is the one physical rail width. The reserved grid track
  derives from it, and `minmax(0, 1fr)` prevents the center from forcing itself
  under the fixed rail. Routes with no rail hide the pinned overlay too.
- DeepSeek, Z.ai and Alibaba Account pages no longer inherit generation-only
  bottom padding; their existing inner surface fills and scrolls the usable
  center height.
- The single sidebar marker derives vertical position from measured row geometry
  and horizontal position from the sidebar gutter, so child indentation cannot
  move it. A collapsed active provider parent becomes the target.
- Provider parents remain modestly stronger than children in the final cascade.
  Quick Ask remains topbar-centered and no longer carries its obsolete 8px
  in-flow margin.

## Preserved v6.4.3.2/v6.4.4 logic

- exact-URL result-asset authority and staged provider errors;
- strict synchronous Qwen Image transport with no undocumented `n` field;
- canonical `HistoryEntry.outputUrl` and durable provider request metadata;
- Unknown/estimated spend semantics with no invented `$0`;
- bounded results, provider-accent loading and compact error detail;
- Wan/CogVideo mode validation; `file`/`link` remain deferred.

## Release truth

v6.4.4's deterministic/type/build checks were green, but the build failed owner
runtime testing on first mount of the new Generate routes. This release records
that failure explicitly. No paid provider call or broad autonomous browser smoke
was performed for v6.4.4.1. The owner smoke card is the remaining runtime gate.
