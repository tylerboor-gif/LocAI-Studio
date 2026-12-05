# Gate R (session 1): her settings rail, in Ty's order

Kickoff: [SESSION_1](SESSION_1.md), section "Gate R". Branch `claude/trusting-bardeen-2ywdhk`.

**Nothing in this gate has run on the CI Mac yet.** The session's last push runs it. Gate R's push carries `[skip ci]`. Everything below was run in the container only.

Cost for Ty: paid $0. Private-cloud calls 0.

## Items

### The rail order

The rail (`TaiStage` in `TaiCompanion.tsx`) now reads, top to bottom:
1. Working mode.
2. Conversation style, and the interrupt control.
3. The brain cards (`data-taui-session="cards"`): the countdown and the mode selector.
4. The selected card's parameters (`TaiModelSettings`). The heading is an h4, "<card title> · parameters". Help text sits under each control. Restore defaults is a quiet Button.
5. The start part (`data-taui-session="start"`): the cost and privacy lines in the disclosure, including "macOS recognizes and speaks…", then consent, start, voices, probe, spend and error.
6. "Conversations and history · Activity" (`data-taui-session="history"`).
7. Brains (Local brain, Deep brain), then "How TIA is set up".
8. One Tools section. `TaiModelTools` (the old "Model tools" block) renders first inside it, through a new `modelTools` prop.
9. Wake phrases, Shortcuts, Readiness, session usage.

The stacked `TaiConversation` uses the same order. The Brains block has the class `taui-session-brains`, not "cards": the design lint bans "card" in TIA class names.

### Voice lines

New `cardVoiceLine` in `src/utils/tai/modelConfig.ts`. For the four her-voice cards (Apple Intelligence, Qwen, Apple + Private Cloud, MacGPT) the card says the voice that will speak:
- Her saved Pocket voice: "Name (Pocket)". Then " · an Apple voice stands in while it warms", only while the stand-in setting is on.
- An Apple voice: "Name (Apple)".
- No voice set: "System voice (Apple)".
- Qwen adds ", or text only".
- The name falls back to the last part of an id, so `com.apple.voice.compact.en-US.Samantha` shows Samantha. (Added after the test agent's report.)
- Grok and Gemini keep their own text.

Other words: the VoicePill label for local modes is "TIA’s voice". `CARD_MODES` labels are "Her voice", "Spoken", "Text only". "The voice is chosen below." is gone. `TaiSetupCard` says "Your choice, set above;".

### The three folds

They were in the Tuning workspace in `TaiAppHost.tsx`, not on the rail (see Q3). "Voice reliability" and "Vision" are now DetailPills (popovers). "Rehearsal sessions" is a plain section with its heading and content shown. The `TaiAppHost.tsx: 3` entry under `tiaFolds` in `scripts/design-rules-allowlist.json` is removed. The design lint passes.

### No behaviour change

No stored key or effect changed. Only the order, labels and where blocks render.

## Fixed tests

Rule 19 rewrites, rows in `docs/TEST_DISPOSITION.md`:
- `tests/mounted-ui/v6883-corrective-g2b.tsx`: the old order pin is replaced by the Gate R order.
- `tests/mounted-ui/tai-model-cards.tsx`: model tools moved into Tools; the heading is an h4.
- `tests/mounted-ui/v688-gate-a-setup-card.tsx`: "set above".
- `tests/mounted-ui/tai-vision-evidence.tsx`: Vision is a DetailPill.

New:
- `tests/mounted-ui/v6886-gate-r-rail-order.tsx`: 8 per-card order proofs (Apple Intelligence, Qwen, Apple + Private Cloud, MacGPT, Grok, Gemini Free, Gemini Paid, Notes only) and one voice-line proof.
- `tests/live-session/v6886-gate-r-card-voice-line.ts`: 5 pure proofs of `cardVoiceLine`.

## Tests run

In the container only:
- 66 files run by the test agent, all pass.
- `npx tsc -b`: clean.
- The design-rules check passes, and its test passes 8 of 8.

## Done when

Each point of the kickoff is met:
- **The rail in Ty's order for every card.** Met. `v6886-gate-r-rail-order.tsx` mounts it for all eight cards.
- **Voice lines true.** Met. `cardVoiceLine` in `modelConfig.ts`; the pure proofs are in `v6886-gate-r-card-voice-line.ts` and one mounted proof is in the rail-order test.
- **Help under its control.** Met. `TaiModelSettings.tsx`, under each control; the stacked conversation follows the same order.
- **The three folds gone, allowlist lowered.** Met. `TaiAppHost.tsx` and `scripts/design-rules-allowlist.json` (3 to 0 for that file).
- **Shared blocks.** Met. DetailPill, Button and the shared Tools section.
- **No behaviour or key change.** Met. Only order, labels and render places moved.
- **A mounted test of the order per card.** Met. `tests/mounted-ui/v6886-gate-r-rail-order.tsx`.

## Questions for Ty

Each has the builder's default. Nothing waited on them.
- Q1: Apple Intelligence and MacGPT keep a "Model tools" fact row (a dt) inside the merged Tools section. Default: keep. It says which tools that brain has.
- Q2: Notes only shows one line, "Notes only: no model, nothing to configure.", where the parameters go. Default: keep.
- Q3: the kickoff said the `TaiAppHost` folds were on the rail. They were on the Tuning page. Default: converted anyway, which lowers the count as asked.

## Not proven

- How it looks on Ty's Mac. He looks at the rail at the end of the session; that list goes in RESUME.
- Nothing here has run on the CI Mac. It runs once, at the session's end.
