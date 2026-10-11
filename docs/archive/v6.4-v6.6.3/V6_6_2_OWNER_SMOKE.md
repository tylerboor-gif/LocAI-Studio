# v6.6.2 owner smokes (builder did not run these)

1. **Lifecycle:** New job → Team → Plan → tick a dependency on a task (the flow
   strip redraws; tick a cycle and see the warning) → **Save Plan** → confirm no
   Lead spend was added and the job is back at Approve → Approve & run.
2. **Delete active scratch:** New job → delete it from the rail → blank composer,
   nothing highlighted, stage Draft.
3. **Archive** a disposable completed job (not the historic Behold run) → it moves
   to Archive → open it → artifact, Verification, Lineage and Diagnostics still work
   → Unarchive.
4. **Artifact stage:** Open artifact → switch Artifact / WBS / Timeline / Log →
   ✕ Close (and Esc) → Inspect files / Verification / Lineage drawer → Esc.
   On an accepted artifact: Create revision → new linked job; original stays Accepted.
5. **Diagnostics:** open → Dismiss (no download) → Safe → Full.
6. **Viewport:** Hub Team, Hub Board, Accounts, Projects fill the window with no
   dead band; Generate still scrolls as before.
