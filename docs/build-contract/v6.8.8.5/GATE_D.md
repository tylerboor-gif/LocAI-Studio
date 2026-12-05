# Gate D (session 4): discovery for every provider, quiet notices, Antigravity honestly offered

Code: `5a7316f2`. Tests, rule-19 rewrites and one fix: `3abdab52` (an empty first list is no baseline). CI: run 47393113667 green (161 files). Nothing here was tried on Ty's Mac. Kickoff: [SESSION_4](SESSION_4.md). Previous gate report: [GATE_G](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.5/docs/build-contract/v6.8.8.5/GATE_G.md).

## What was asked

Find new models for DeepSeek, Z.ai and Alibaba, not only the four providers that had it. Make TIA's new-model notices honest. Offer Antigravity to Gemini seats with truthful words. Say what is now true of the audit's Gate D claims.

## D1: scheduled discovery for three more providers

The scheduled new-model check now reads:

- **DeepSeek:** `GET /deepseek/v1/models`. The path comes from the console preset. A live answer has not been seen yet.
- **Z.ai:** `GET /zai/api/paas/v4/models`. This address is unverified. If it answers 404, 405 or 501, LocAI records "Z.ai offers no model list at this address". That counts as answered, not as a failure, and the next look is at the normal interval.
- **Alibaba:** the profile manager's paged read moved into `fetchAlibabaCatalog` and runs for the active profile. With no active profile it is skipped. A rejected page records nothing.

A provider with no key is skipped.

A provider's first list is a **baseline**. Its ids go on the New models page as backlog and are never fresh, so Ty is not flooded the first time a provider is read. An empty first list is no baseline (fix in `3abdab52`): the next list that has models is the first real one. A later list that brings a new id is news.

## D2: TIA says a new model once, and only if it was said

- A notice counts as said only when it was spoken or put on the board. A line dropped by Stop is not said, and it is offered again at the next look.
- Two looks while one line is still being spoken give one offer, not two.
- The line names DeepSeek, Z.ai and Alibaba by company, like the others.

## D3: Antigravity on a Gemini seat

- **Offered to any Gemini seat.** LocAI sends the agent's own id, not the seat's model, so the seat's model does not matter.
- **Honest label:** "cost not capped — asks for your approval of unknown cost before its first run". Its two missing capabilities (no network allowlist LocAI sets, no binary file input) are shown beside the choice.
- **No bypass found.** The unknown-cost approval already blocks the first run, and a test shows a first run without it is refused before any request.
- **Spend** goes to the seat's Gemini key and wallet, and the job's limit applies.
- **One-time account check:** `GET /gemini/v1beta/models/antigravity-preview-09-2026`. The endpoint is assumed: Google lists the agent on its models page, but a live answer was not seen. It informs and never blocks. A 200 is cached per key. A 403 is cached with its code. A network failure is not cached.
- **A remote lane, switched off.** Antigravity is listed in the lane list as disabled, with its reason. It is never chosen as a lane and is not in the remote-verified lists.

### Open question for Ty (the builder adds it to RESUME)

Antigravity's tokens are priced at the seat's model rates. The model the agent actually runs is not reported back. So the figure may be off. Default: keep it, and say so on the receipt. Ty can say otherwise.

## What is true now of the audit's Gate D claims

- "Alibaba is left out of the scheduled new-model check": **fixed.** It is read for the active profile.
- "DeepSeek and Z.ai have no discovery": **fixed in code.** Both are read. DeepSeek's live answer and Z.ai's address are not yet seen live.
- "Antigravity is missing from the remote-lane allowlist": **not a gap.** Antigravity lacks two capabilities a remote lane needs, so it stays out of the allowlist on purpose. It is listed as switched off, with its reason, and is offered as a Gemini seat's environment instead.

## The carried rewrite of session 3 Gate U

`tests/mounted-ui/hub-toolbar-consolidation.tsx` failed because Gate U (`b01c9640`) gave a blocked job a "Needs you" pill. Session 3's CI never ran that file, so the rewrite was missed. Bisected to `b01c9640`. It passes on main. The proof keeps its intent: one job-state pill, and the Needs-you pill is the second pill. Listed in `docs/TEST_DISPOSITION.md`.

## Tests

- New: `tests/model-discovery/v6885-s4-gate-d.tsx` (the three reads, the baseline), `tests/live-session/v6885-s4-gate-d-notice.ts` (said once, dropped is offered again), `tests/provider-wire/v6885-s4-gate-d-antigravity.ts` (offer, label, approval block, account check, lane switched off).
- Rule-19 rewrites in 10 files, because a first read is now a baseline and the lane list has a fourth row. Each seeds a first read, then does what it did before. No proof weakened. Details in `docs/TEST_DISPOSITION.md`, "Gate D (rule 19)".

## Cost for Ty

Paid $0. The new reads are free list calls on Ty's own keys. Private-cloud calls 0.

## CI result

Full run 47393113667 on `3abdab52` green (quick lane 161 files). Nothing verified on Ty's Mac.
