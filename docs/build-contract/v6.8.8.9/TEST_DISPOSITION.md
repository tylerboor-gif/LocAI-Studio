# v6.8.8.9 session 9: test disposition (rule 19)

No test file was deleted. Each test below was rewritten because the code it pinned changed. Pushes carry the skip marker; no CI run yet.

## Gate 0 (`b5630b42`)

- `scripts/probe/ci-model-integration.test.mjs`: the close-9 probe's four detail steps also keep detail on a pass; the list of such probes grew.
- `scripts/probe/gate-m.test.mjs`, `scripts/probe/probe.test.mjs`: each run has its own receipt key and outbox file (it ends with the run's stamp).
- `scripts/probe/replay-qwen-sampling.test.mjs`, `replay-qwen-wordings.test.mjs`: the wording's rule is now in the live turn's own system message (the measure is the live request).
- `tests/live-session/v6888-s10-gate-a.ts`, `v6888-s6-gate-d.ts`: the `in_app` tool gained an optional `app` field.
- `tests/live-session/v6889-s8-gate-0-docs.ts`: a PDF edit is answered first by `PDF_OFFER_LINE`, not the old cannot-change line.
- `tests/mounted-ui/v6883-gate-e.tsx`: every sleep row says who started the pass.
- `tests/mounted-ui/v6889-s3-gate-d4-ui.tsx`: Preview hands the parts to the preview pane; nothing renders in the transcript.

## Lane H (`1a6e0b10`)

- `scripts/probe/turn-1.test.mjs`, `turn-1-parts.test.mjs`: `hear-me` is the last step of `turn-1`.

## Lane C (`b81185a5`)

- `tests/live-session/v6863-r3-corrections.tsx`, `tests/mounted-ui/tai-void-composer.tsx`, `v6886-s5b-errand-pill.tsx`: Check Readiness and Start an errand left the composer (readiness is a card in Settings > This Mac; the errand pill is Today's).
- `tests/mounted-ui/v6886-s2b-sleep-history.tsx`, `v6886-s2b-today-owed.tsx`, `v6886-s3-today.tsx`: Today shows today only.
- `tests/mounted-ui/v6883-corrective-g2.tsx`, `v6883-gate-c.tsx`, `v6889-s6-gate-m-ui.tsx`: Activity days sit in `.tai-activity-rows` and fold by day.

## Lane S (`80fd8532`, `b431c43a`)

- `tests/live-session/v6862-capability-contract.ts`, `v6882-gate-a.ts`: the private cloud's card reads `fm serve`; its switch off is "switched off", not "needs setting up".
- `tests/live-session/v6889-s7-gate-q.ts`: the Governor's model advice returns as a tool behind a switch (off by default).
- `tests/mounted-ui/v6861-voice-engines.tsx`, `v6887-s4-her-day-ui.tsx`: Hey TIA and quiet hours moved to Abilities > Controls > Microphone.
- `tests/mounted-ui/v688-gate-c.tsx`, `v688-u1.tsx`, `v688-k2-capability-rows-layout.ts`, `tests/support/capability-rows-layout/entry.tsx`: Abilities opens on Controls; the other areas are unchanged.
- `tests/mounted-ui/v6887-s4-hands-ui.tsx`, `v6888-s3-gate-c-everyday.tsx`: an event and a reminder have the Asks first / On her own pill.

## Lane K (`31d3f15a`)

- `tests/mounted-ui/v6872-insights-health.tsx`, `v6872-insights-skills.tsx`, `v6872-insights-turns.tsx`, `v6872-insights-workbench.tsx`: results per brain; the run controls are the page's run card; the Turns tab filters by brain chips; the replay trial card is in Workbench.
- `tests/mounted-ui/v6886-s6c-k5-skills-not-run.tsx`, `v6888-s6-gate-t-stored-failure.tsx`: the Skills tab shows results from the one run hook.
- `tests/mounted-ui/v6887-s1-replay-list.tsx`, `v6888-s1-run-line.tsx`, `v6888-s2-short-pill.tsx`, `v6889-s1-gate-d-ui.tsx`, `v6889-s2-gate-b-ui.tsx`: the replay and its pills moved to Workbench's trial card.
- `tests/mounted-ui/v6887-s3-run-anyway-pills.tsx`, `v6887-s4-checkup-rows.tsx`, `v6889-s2-gate-g-ui.tsx`: the private-cloud and on-this-Mac checks are the run card with that brain picked.

## Across the lanes (`b5a292f5`) and the Governor tool (`bb949a87`)

- `scripts/probe/replay-who-answered.test.mjs`, `scripts/tai-store/feels-fast.test.mjs`: the export and the turns CSV name the local model that answered (Gemma no longer reads "Qwen").
- `tests/mounted-ui/tai-model-cards.tsx`: one more reader of the tint table, the Check-up's brain pick; the Controls bar wears no brain's tint.
- `tests/live-session/v6887-s1-turn-tools.ts`: `model_advice` is one of her tools while his switch is on.
- `tests/storage-integrity/governor-evidence-integrity.tsx`: the Governor import guard names the advice tool's own imports, file by file, and checks it reaches no routing or Hub code.
