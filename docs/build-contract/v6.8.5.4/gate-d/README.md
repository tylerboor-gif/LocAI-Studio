# Gate D — compact linked-ticket context

**Implemented / focused verification PASS / owner visual review pending / #63 partially addressed and remains OPEN.** No whole-room synthesis or new GitHub publishing authority.

Source confirmed that HandoffBanner placed title, egress, attachments and actions in a permanently expanded strip, and reported “Attached as diagnosis” even if the mutation returned zero. Roundtable selects only the last nonempty speaker-attributed transcript reply; it does not compile the room's findings.

The shared component now uses a compact disclosure: **29.188 px collapsed** in the actual Roundtable browser checks. The linked number/title remains the summary; opening it exposes the complete title, link/status, egress, attachment context, latest-reply diagnosis and Unlink. Expanded content is bounded and scrollable. Missing links remain explicit; absent attachment metadata directs the owner to the canonical tickets instead of inventing a zero count. The component subscribes to the canonical ticket store, so title/status refreshes are reflected without a second database.

Pending unsent drafts remain visible with Preview, Replace / Append / Dismiss. Roundtable now wires Unlink into both live association and saved conversation ticket IDs; it preserves the transcript and the pending draft, which stays reachable even after unlinking. Interact's existing Unlink also retains its pending seed. Projects/Interact return the same existing mutation count to the shared component; their provider/session behavior is unchanged.

“Add latest reply as diagnosis” uses only the actual latest reply. Confirmation names how many linked tickets received local evidence, distinguishes partial/unavailable links and catches failures without claiming success. Old success does not follow a different reply or ticket set. The operation remains the existing local diagnosis mutation; there is no automatic model call, synthesis, GitHub write, budget change or conversation rewrite.

## Focused evidence

`node scripts/run-suites.mjs --suite mounted-ui v6854-ticket-context --no-cache --report-dir /workspace/artifacts/LocAI-v6854/gate-d-final` — **1 file PASS, exit 0**. Two mounted behavioral scenarios:

- Real HandoffBanner + canonical ticket mutations: long title, one/multiple/missing tickets, pending choices, no writes on mount, latest raw reply only, partial count, zero result, thrown failure, no-reply disabled state, title refresh and stale-success suppression.
- Actual RoundtableWorkspace: last of two different speakers is attached with its provider; Unlink removes persisted ticket IDs while retaining both transcript messages; no generation call.

The final integrated focused run also protects app-wide host lifetime, navigation/session continuity and Roundtable presentation scope. These are builder checks, not release qualification.

## Owner-review browser evidence

[Light, 1440 pinned](screenshots/light-1440-collapsed.png) · [Dark, 1100 pinned](screenshots/dark-1100-collapsed.png) · [800 unpinned](screenshots/light-800-collapsed.png) · [Expanded context](screenshots/dark-expanded.png) · [Pending draft](screenshots/light-pending.png).

Actual production Roundtable with disposable seeded conversations and fixture GitHub **reads**. Both themes: 1440 / 1100 with settings pinned, 800 with settings unpinned. The collapsed context remains 29.188 px high at available pane widths **574 / 234 / 206 px**. Keyboard Enter opens the native disclosure; long title and #63 link are inspectable. A real Work Queue handoff with two tickets preserves an existing unsent draft; Unlink retains the pending seed; Append combines it without sending. **Zero launcher POSTs and page errors**. [Full receipts](evidence/browser.json), harness and log beside it.

Earlier browser attempts are preserved externally under `/workspace/artifacts/LocAI-v6854/gate-d-browser*.log`: the initially permanent action row was too tall in a very narrow pane, so actions joined the disclosure. The inherited Roundtable layout squeezes the transcript almost to zero at 800 px with both settings and its internal panel open; reduced motion also intentionally forces the settings rail pinned. A crowded topbar can cover the pin there. The supported narrow capture unpins through the existing control at desktop width before narrowing, with ordinary motion preference. This gate does **not** claim that inherited 800-pinned full workspace layout fixed; broader Roundtable/shell responsive work is separate. The compact context itself is readable at 206 px, and its expanded region is bounded.

Changed production files: HandoffBanner.tsx, RoundtableWorkspace.tsx, ProjectWorkspace.tsx, App.tsx and 29-v662.css. New regression: tests/mounted-ui/v6854-ticket-context.tsx. Whole-room evidence-aware findings, agreement/dissent compilation, approval preview and publishing remain explicitly deferred; #63 must stay open.
