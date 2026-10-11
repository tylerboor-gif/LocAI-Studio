# LocAI Studio v6.6.3.1 — Completion / Trust-Boundary Triage + Interact-Ready Seams

Baseline v6.6.3. The self-heal architecture is unchanged; these gates close its remaining defects.

- **A · Durable before route** — `submitTicket` routes only after `flushTickets` succeeds. On failure the ticket stays in memory, is marked pending (`isTicketPersistPending`), retries on a 2 s → 30 s schedule (`retryTicketPersistence`, Work Queue “Retry now”), and `requestWorkHandoff` refuses it.
- **B · Hard code gate** — `artifactReviewReadiness` never offers despite-warning acceptance for a code-change whose verification ≠ pass; `acceptDespiteWarning` refuses code-change producers. Owner may still inspect, export, repair, revise, abandon or change the profile.
- **C · Offline Mode** — `guard.cjs` adds a runtime child-executable policy: Node, the package manager, shells whose command lines use allowed tools, and the family derived from the approved profile (`LOCAI_ALLOWED_EXEC`, `profileExecutables`). Everything else fails with `LOCAI_EXEC_BLOCKED`. Profiles carry `networkPolicy: 'offline'` (only value; others refused). The Code workspace panel reports a missing launcher bridge up front. **Offline Mode is LocAI's contained Node/toolchain guard, not an OS sandbox.** Controlled Dependency Access is future work.
- **D · Hub height** — one vertical authority; `.hub-main` is the only centre scroller; board/body take content height; no viewport-derived minimum. (Root cause: v6.6.2's flex-basis-0 board body.)
- **E · Global overlay** — `utils/overlayRoot.ts` + `components/Overlay.tsx`; `HubSheet` and the ticket toast portal to `#locai-overlay-root`. Quick Ask geometry unchanged and pinned by test.
- **F · Durable Roundtable → Hub** — always-visible Send to Hub from `project.files` with a picker (BUILD_PLAN.md preselected); disabled with explanation when there are no files.
- **G · Exact provenance** — `sourceCapture.ts`: roundtable/session/file ids, exact bytes, sha256, capture time. Hub keeps immutable job input files; `list_files`/`read_file` expose them to workers (previously unreadable). Goal carries only a bounded preview.
- **H · Legacy sealing** — `sealLegacyArtifactSnapshots` pins accepted pre-snapshot revisions only when current bytes reproduce the recorded `contentHash`; otherwise `sealStatus: unprovable` (viewer warns) or `no-evidence`. Runs once per project per session when Hub opens.
- **I · WorkContextPacket** — provider/chat-neutral references (tickets, diagnoses, repo identity, attachments, evidence, intent, egress, optional `destinationConversationId`). Egress reports attachments kept locally and not sent.
- **J · Nav paddle retired** — marker element, measurement and CSS removed; collapsed active provider parents use `.is-collapsed-active`.
- **K · Tests** — `npm run test:v6631`: real execution (3: runtime exec refusal, profile network policy, §17 proof) + contracts (8: persistence gate, multi-destination routing/packet/egress/integration metadata/no provider call, audit presets, hard code gate, provenance + worker reads, legacy seal success, mismatch/no-evidence, UI structure pins).
- Stale pins updated: v6.6.0 demo fixture state (`passed`, not self-accepted), v6.5.1 draft-delete authority (`deleteDraftAndSelect`), v6.4.4.1 marker test (now asserts retirement).
- Docs consolidated; pre-v6.6.3.1 material in `docs/archive/`.

## Known limits
- Hub height and overlay placement need the owner's visual smoke.
- Offline Mode is not an OS sandbox. The Windows launcher has no repository bridge.
