# v6.4 follow-ups (deferred deliberately)

1. **Memory delete/rename scope checks outside Projects.** `delete` and `rename` have no scope check
   for Roundtable and Hub-run scopes (Projects are guarded in v6.4). Deferred under decision 3; it is
   an access-boundary defect of the same class as the read fix and should be next.
2. **Reconcile promotion/write authority for Chat, Roundtable and Hub** when those designs are revisited.
3. **Hub run manifest** does not list parent-Project entries although reads are permitted; decide
   whether runs should see that index.
4. **Authority controls in Account → Memory** (Project Home only today).
5. **Register Project-generated images as artifacts** (needs the Gallery id returned to the workspace).
6. **Top-bar Projects spend readout** from the active Project without re-rendering App on every store emit.
7. **Backfill provenance** for pre-v6.4 mixed-provider conversations where the Request Trace or
   ledger can prove who answered.
8. **Make `digest` accept a scope-relative name** (the dead branch) or remove it.
9. **Browser-level layout tests** for Reference Builder, the settings rail and Project Home.

## v6.4.1 handoff additions

10. **Begin v6.4.2 section 20 from the completed v6.4.1 tree.** Add Model Profiles/capability
    intelligence before integrating DeepSeek, Z.ai and Alibaba transports; do not restart from v6.4.
11. **Compare participant eligibility.** Its global identity now reflects configured providers. A later
    Compare-specific pass may make each internal pane dynamically disappear by per-mode capability;
    Compare redesign is explicitly deferred from v6.4.1/v6.4.2.
12. **Browser smoke.** Validate consolidated rail behavior at narrow widths, locked-provider overlays,
    Project rail scrolling, Settings rail retreat, Hub stage inspection and zero-provider first launch.
