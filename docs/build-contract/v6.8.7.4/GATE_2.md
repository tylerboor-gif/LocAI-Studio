# v6.8.7.4 Gate 2 — Qwen stops re-reading

**Linux-verified only.** Whether Qwen's reading time reaches the 1.5 s target is for Ty's `onit-a` receipt to say.
The audit this gate acts on: [INSTRUCTION_AUDIT](INSTRUCTION_AUDIT.md).

## Why only half the prompt was reused (the diagnosis)

Qwen's runner (mlx-vlm 0.7.8) can reuse a prompt only from a saved checkpoint, and it saves one every 512 tokens. Reuse
stops at the first token that differs from last time. The prompt used to be: a working-mode line (first, and it changes
on a keyword like "plan"), the persona with the capability list in its middle (it changes when something becomes ready
or not), then the date and time (changes every minute), about 1,150–1,300 tokens in. Rounded down to a checkpoint, that
is the 1,024 `onit-0` showed; 512 when a capability flipped; 0 on a look. Warm-up read a made-up text, so the first turn
was cold. Nothing cached the reply itself, so each turn re-read from the last 512 mark.

## What changed

| Part | Now | Where |
|---|---|---|
| One layout, three layers | **Fixed** (identity, rules, where the brain runs, one list of what LocAI can do, boundaries), then **slow** (personality, Ty's style, the handover note). Everything **per turn** (working line, date and time to the minute, "not available right now", senses, the look instruction, a host read) opens the final message under "LocAI note for this turn (from LocAI, not the owner's words):", then memories and host data as labelled data, then "The owner asks: …". The system message and the earlier conversation are identical from turn to turn. | `qwenPrompt.ts`, `persona.ts`, `capabilities/capabilityList.ts`, `qwenResponder.ts` |
| Apple | Same order. "Not available now" moved out of the session instructions, so a readiness flip no longer reopens Apple's session; a rewritten note never reopens it mid-conversation. | `brains/appleBrain.ts` |
| The trim | Fixed text 4,889 → 2,955 characters on an everything-on fixture (3,375 with the slow layer). A rule left only where code enforces it (table below). | `persona.ts`, `behaviorContract.ts`, `personaFacts.ts` |
| Warm reads | At warm-up Qwen reads the real fixed and slow text (`prime`). After each reply, in idle time, he reads the conversation exactly as the next turn will send it. A real turn always wins: a warm read stops at the next 128-token chunk. Same content is not read twice. | `scripts/locai-qwen-worker.py`, `scripts/locai-qwen-service.mjs`, `qwenResponder.ts` |
| History | When over budget it drops to 70% in one step, whole turns from the front, and keeps that cut point, so the kept history stays the same prefix. | `qwenPrompt.ts` `qwenHistory` |
| Bugs fixed on the way | After a cache hit the rest of a prompt read could not be cancelled (now it can, behind a load check). The launcher dropped the summary pin on look requests. Apple was re-sent his own older replies as turns he had not seen. | worker, service, `appleBrain.ts` |
| The check-up | It can be handed Qwen's real prompt. `onit-a-checkup-layouts` runs it in the old layout and the new one in one receipt and names any skill that dropped. | `scripts/tai-native/evals*`, `legacyQwenPrompt.ts`, `persona.ts` `qwenCheckupInstructions` |
| Registry | Every sender the audit found missing is registered, with its layer. | `governor/instructions.ts` |

## Rules that left Qwen's prompt, and the code that enforces each

| Rule | Enforced by |
|---|---|
| "You can't act, send or buy by yourself"; "Tools remain off inside the model" | `brains/manifests.ts` (`tools: false`), the worker accepts text only, `capabilities/dispatch.ts` and `policy.ts` refuse spend |
| "Never emit thinking or tool markup" (Qwen only; kept for Grok, Gemini, the cloud lanes) | worker `enable_thinking=False`, its visible-text filter, `qwenResponder.ts` rejects what remains |
| "If the owner interrupts…" (Qwen and Apple; kept for realtime voice) | cancel and supersede in `qwenResponder.ts`, `interruptionPolicy.ts` |
| "Acknowledge only actions actually performed" | `actionTruth.ts` `withActionTruth` |
| "…after the owner says yes" on each capability; doubled approval lines | `capabilities/dispatch.ts`, `policy.ts` |
| Browser "read only… never pays or sends" notes | `commitRules.ts` `classifyStep` |

## Duplicates and contradictions

Fixed: the authority and truthfulness lines said four to six times (D1–D8, D21); the Governor "JSON only" contract
wrapped in "directly and briefly" and a date line (C1); the macOS 27 Swift conversation wording that duplicated and
contradicted the TypeScript line (C3, D19: one Swift string changed, not compiled here); C2, C5, C6, C11.
**Still open at this gate** (listed in the audit, not changed in this gate): C4, C7, C8, C9, C10 and the remaining duplicates
D9–D18, D20. None sits in Qwen's fixed text. *Settled at the close:* C4 and C8 were fixed at Checkpoint A (see
[CHECKPOINT_A_CORRECTIVES](CHECKPOINT_A_CORRECTIVES.md), decision I); the rest are carried, each with where it goes, in
[INSTRUCTION_AUDIT](INSTRUCTION_AUDIT.md#gate-7-resolution-2026-11-17-the-close) and [CLOSEOUT](CLOSEOUT.md#carried).

## Not delivered, and why

- **Finer checkpoints.** A checkpoint is a whole copy of the cache under a 1 GB cap; what a copy costs could not be
  established without a Mac, and a finer setting could leave less of the prompt covered. Defaults kept (512, 8). The
  settings exist (`LOCAI_QWEN_APC_CHECKPOINT_INTERVAL`, `…_ENTRIES`) and the probe reports what ran.
- **Picture turns.** The cache is keyed on the picture itself and a reused start must contain it, so the text prefix
  cannot be reused on a look with this runner. `onit-a-qwen-picture-cache` reports NOT RUN
  `PICTURE_CACHE_NOT_SUPPORTED`. Picture turns are unchanged.

## Only a Mac can prove

That the warm read and a real turn tokenise the same (first-turn cached tokens about equal the primed length); that
later turns are cached and read within 1.5 s; that a turn arriving mid warm-read waits less than one chunk; that the
Swift check-up change compiles and Qwen really receives the handed-over prompt; that the trimmed prompt scores at least
what the old one does (`onit-a-checkup-layouts`).
