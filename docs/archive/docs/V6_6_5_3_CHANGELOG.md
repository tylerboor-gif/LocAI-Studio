# LocAI Studio v6.6.5.3

Final corrective closure over v6.6.5.2 plus the reusable qualification substrate.

## UI contract

Interact rail is provider + current title + + New Chat. The leftover Chat page row is gone. Image options moved under the prompt as `Image: Auto ▾`. Ticket diagnosis is a glass card. Picker and chips use shared control tokens.

## Wire

The everyday topbar Ticket path now calls `deliverHandoff` so diagnosis policy, model, ceiling and tool flags attach to the destination conversation. That policy governs the send and its tool continuations, then clears. Include vs local-only for ticket attachments is explicit.

## Qualification

`src/utils/bench/` is the reusable Test Bench substrate. Releases shows a Qualification summary. Full manifest: `docs/qualification/`.
