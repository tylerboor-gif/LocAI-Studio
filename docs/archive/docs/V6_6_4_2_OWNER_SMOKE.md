# v6.6.4.2 owner smokes (builder ran none of these)

**A — Project files / self-heal unblocker ($0):** Mission Control → ＋ New job, with a real Project that has files selected. Straight away — before touching anything — the in-scope count must equal that Project's file count and every chip must be lit with the actual filenames. (A *fresh* draft reading “0 files in scope” is the v6.6.4.1 regression; it is what this patch fixes.) Then: switch Project and watch the inventory swap; press **none** and confirm it stays none through a Project switch; tick a subset, create the job, confirm the job's source list is exactly that subset. This is the first smoke — it unblocks self-heal testing.

**A2 — dynamic vs frozen scope ($0):** leave a fresh draft open, add a file to that Project from another space, come back. The new file should join the scope (the draft stored “all project sources”, not a snapshot). Now untick one chip — the scope is frozen to what you ticked — and add another Project file: it must **not** join. Both behaviours are intended; they are how “all” and “a subset” differ.

**B — Role Preset ($0):** Squad → ＋ New role preset. The card should read as a mini-form: Name + compact icon preview, then Provider/Model/Kind/Ceiling, May write, Brief, Cancel/Save inside the card. The icon catalog must not be a permanent glyph tower — it opens on demand. Visual result: **OWNER VISUAL UNVERIFIED**.

**C — Roundtable ($0):** only one Send to Hub exists, and it lives in Files. Hover still explains exact bytes, sha256, no conversation text, and that opening the draft sends nothing.

**D — Work Queue ($0):** open a Provider route menu. Disconnected providers are disabled (still labelled “(not connected)”) and are not an ordinary clickable route. Opening the menu does not call a provider.

**E — Build Crew fail-closed + reconcile ($0, optional):** wedge storage, let a worker change a file in a contained code job. The worker must stop. Now **reload the app** and open Build Crew: the waiting task shows “Continuity unproven”, **Resume with…** is disabled, and Auto says it is blocked by the same check — because the durable ledger predates the change and cannot vouch for what is in the workspace. Press **Reconcile workspace**: it reads the contained copy, reports how many files it adopted and at which fingerprint, and only then does Resume light up. If storage is still broken the reconcile must fail and adopt nothing. Ask me still never auto-calls.
