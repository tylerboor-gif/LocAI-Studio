# v6.8.8.9 session 4: gate report

Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift changed in this session. Kickoff [SESSION_4](SESSION_4.md) (saved unchanged, with the first line Ty asked repeated); plan [PLAN](PLAN.md) (replaced by Ty's plan of 12-14, sent mid-session; only the session list changed: session 4 is "a second local model, and her hands in Notes", sessions 5 and 6 renumbered). No model download, no private-cloud or paid call from the container.

Two things Ty sent mid-session:

- On 0.2: the cause was named: "Speech helper did not answer (ready) within 8 s" (`appleSpeechAdapter` `waitFor`, `READY_TIMEOUT_MS` 8 s).
- The line "do not push until the last run is read" is withdrawn. Push each gate as soon as its code and tests are committed and its push check is clean. Never wait on a run. A Sonnet agent reads each run. "Ready" is a green run on the last code commit. A run not started 10 minutes after a push: tell Ty "the CI Mac isn't answering".

**Gate H is NOT STARTED.** The builder reached the context line the kickoff sets at 65%, so Gate H and the PAUSE open session 5.

## Gate 0: the check, the replay that stops, her temperature

| Item | Status | Where |
|---|---|---|
| 0.1 The check stops cancelling itself | DONE | `.github/workflows/sandbox-ci.yml` `cancel-in-progress: false` |
| 0.2 The replay that stopped at the second conversation | DONE | `appleSpeechAdapter.ts` `connect` (`helperSkipped = replaySilent()`); `VOICE_SLOW_START_LINE`; the reason code below |
| 0.2 The run's reason is a code in the receipt | DONE | `typedTurn` code; `speedScript.ts` failed progress code; the replay row's `failCode` (`failCodeOf`); probe `replay.mjs` `lastRun`; `replayVerdict` `RUN_FAILED_<code>` |
| 0.3 Her temperature is 0.3 | DONE | `scripts/local-models.json` qwen `sampling.temperature` 0.3; `modelConfig.ts` `DEFAULT_VALUES.qwen` and the controls read `DEFAULT_LOCAL_MODEL.sampling` |

**0.1: does the lane still read right when a push waited and was replaced?** Yes. A push replaced while it waits is cancelled before it starts (conclusion `cancelled`). `ci-last-failed.mjs` excludes cancelled runs from the finished ones, so a skipped push is neither a base nor "the last finished run". The lane's base is `LOCAI_QUICK_GREEN_BASE`, the last finished run whose lane covered the branch (`ci-quick-lane.mjs` `quickLaneBase`); it wins over the push's own "before". So the skipped push's commits sit inside base..HEAD and are covered. Only when the run history cannot be read does the lane fall back to the push's "before", as before; that case would miss a skipped push. Observed: run 49444527808 (Gate D, `6cb89203`) waited "pending" behind run 49439318818 (Gate 0, `ba2f10fb`, in progress) and did not cancel it.

**0.2: the cause (Ty's addendum).** One of the 15 conversations' LocAI Voice helper start took over 8 s (memory pressure; 15.3 s was seen that day). The run failed at the first sentence after that. The fix is not a longer wait:

- A silent replay starts neither the helper nor the microphone. No launch, hello or ready wait, no replyEnd or stop commands. The session records `voiceStart { skipped: 'replay-silent' }`.
- A spoken start that misses "ready" sends hello once more and waits again. Then it fails with `VOICE_SLOW_START_LINE`: "My voice was slow to start: LocAI Voice did not say it was ready within 8 s, nor on a second try. Typing to me still works." Code `VOICE_SLOW_START`.
- The session record carries `voiceStart { ms, tries }` (`TaiSessionV1.voiceStart`). Echo, barge-in and turn-ending are unchanged.
- Reason codes: `typedTurn` returns `START_FAILED`, the session error's code, `NOT_TAKEN`, `STILL_STARTING`, `NEEDS_OWN_START` or `NOTHING_TO_SEND`. The speed script's failed progress code is `TIA_NOT_OPEN`, `SAY_THREW` or the host's code. The replay row's `failCode` is A-Z, 0-9 and `_` up to 40 characters, else `UNKNOWN`. `replayVerdict` reads `RUN_FAILED_<code>` (old rows read `RUN_FAILED`).

**0.3: the temperature.** A saved qwen section that is exactly 0.6, 0.95, 512 (the carried old default) reads as not his. Any other saved value is kept. `saveModelSection` writes only the sections he saved. On the slider: 0 gives the same words every time. Under W1 on his 12-14 run: 0 scored 27 of 30, 0.3 scored 26, 0.6 scored 24 and 24.

Tests: `tests/live-session/v6889-s4-gate-0.ts` (6 proofs; case b uses `node:test` `mock.timers`, about 10 ms). Rule 19 rewrites: `tai-model-config.ts`, `tai-model-config-wire.ts`, `v6889-s1-gate-a.ts`.

Push check (Gate 0): 267 files, 256 pass, 9 NOT RUN (Swift). One mounted test (`v6882-ui-notes.tsx`) failed once under parallel load and passed alone. `npx tsc -b` and `preflight.mjs` pass.

## Gate D: documents, the faults of his first try

| Item | Status | Where |
|---|---|---|
| D1 A document result is LocAI's to say | DONE | `turn/deepTools.ts` `runDocument`: `documentSaidLine`, `documentDoneLine`, `documentAddLine`, `firstSentence`, `tailChars` |
| D2 Writing off is asked for, once | DONE | `documents/writeAsk.ts` (`writeOffLine(folder)`); the card `tai_documents_folder` in `TaiRetrievalApprovals.tsx` |
| D3 The worker is ready before she needs it | DONE | `scripts/locai-doc-service.mjs` `POST /tai/docs/warm`; `withDocuments` calls it; route `documentWorker { ok, already, ms, startMs }` |
| D4 No web label on a document turn | DONE | `withDocuments` `labelFilter` and `withoutLabels` |
| D5 She is seen working | DONE | `whileWorking` captions: "Reading <name>", "Writing the copy", "Writing <name>", "Writing the PDF" |

**D1.** A failure is LocAI's line and the brain is not asked again. A success is LocAI's line and the card. If she said nothing before her call she is asked once for one sentence, said before LocAI's line, which ends the reply. LocAI's line is marked as the reply's own tail only (`tailChars`), never the whole. The test agent found a fault here: on the paid seat the seat's own "... is answering." lead came first. Fixed.

**D2.** On `DOCUMENTS_WRITE_OFF` LocAI says what is needed and shows the card. The folder is a Shelf file's or draft's own folder; an attached file's is his save folder (the save-folder consent scope); with none known he types one. On yes: `nativeConsentArm('documents-write', { standing: true, scopes: [folder] })` and the `files.documents` switch on (Abilities' own action), then the same operation is posted again. On no: "Nothing was written." The route records `route.document.asked` as yes, no or failed.

**D3: the finding about the 11 s.** `DOCUMENTS_WRITE_OFF` is decided before the worker starts, so the 11 s between her call and the refusal on 12-14 was not the worker's start. The turn's first read (an attached file) did start the worker cold before the brain was asked. It is not proven what the 11 s was.

**D4: where the label came from.** No LocAI text on a document turn writes a source label. The only model-facing text that names [W1] is `WEB_INSTRUCTION`, sent with web passages on a look-up turn. Her replies are given back in the conversation's history with their markers, and the answer LocAI asked for after the refused write carried one. Now there is no brain call after a failure. And on a document turn with no web passages on its route, labels are left out of her streamed and returned text. A look-up on the same turn keeps its labels.

Tests: `tests/live-session/v6889-s4-gate-d.ts` 15 of 15; rule 19 rewrite `v6889-s3-gate-d3.ts` 10 of 10. Push check (Gate D): 217 files, 209 pass, 5 NOT RUN (Swift), 3 browser entries skipped; `npx tsc -b` and `preflight.mjs` pass.

## Gates G and S: a second local model, and the selector in two rows

| Item | Status | Where |
|---|---|---|
| G1 Profile `gemma4-e4b` | DONE | `scripts/local-models.json` |
| G2 His choice picks the profile | DONE | `brains/localModels.ts` `DEEP_BRAIN_KEY`, `LOCAL_MODEL_KEY`; `qwenResponder.ts` prepare; `scripts/locai-qwen-service.mjs` |
| G3 Everything the local seat has is the profile's | DONE for what is listed below; the rest of the text is NOT DONE, owed to session 5 | below |
| G4 What Gemma may not support is found at load | DONE | `scripts/locai-qwen-worker.py` probes; `missingFeaturesLine` |
| G5 The measure runs for any profile | DONE | `probe.mjs --model <key>`; `replay-readers-lib.mjs` `modelBody`, `leaveAsFound`, `measuredModel` |
| S1 Two rows | DONE | `TaiModelSettings.tsx`: `[data-tai-deep-row="cloud"]`, `[data-tai-deep-row="local"]` |
| S2 The tools switch names the model | DONE | under row two |
| S3 A tint per local model | DONE, screenshot NOT taken | `brainAccent.ts`; below |

Code `140861ea`; fix `ff87034f`; tests and fixes `a4b78330`.

**G1.** Key `gemma4-e4b`, id `mlx-community/gemma-4-e4b-it-4bit`, label "Gemma 4 E4B", folder `~/locai-models/gemma-4-e4b-it-4bit`, Qwen's Python, runtime and version, the config values from his Mac, `toolParser` empty. `contextTokens`, `maxOutputTokens` and `memoryGb` are null. The worker states the context it finds (`stated_context`: `text_config.max_position_embeddings` or `max_position_embeddings` from `config.json`, within the `ceilings` of 16384). The output limit is the ceiling, 768. Memory is left to the measure. Thinking false, pictures true, sampling 0.3 and 0.95, tint `gemma`.

**G2.** The stored Deep brain value is a profile key; a stored `qwen` reads as `qwen3.5-4b`. `LOCAL_MODEL_KEY` remembers the last local choice. `prepare` launches `{ profile: key }` and accepts only that profile's identity. The service takes the profile in the launch body; another profile means `stop('switch-model')` then start; an unknown or empty key is refused with 422 `profile-unknown`. Status carries `configured.profiles`. The host releases a kept worker of another profile when he chooses.

**G3: what became the profile's.** The responder label and `model.requested` (the turn record's model); the tools switch (one per profile; Qwen keeps `locai:tai:qwen-tools:v1`; the label reads "<label> uses her tools (trial)"); the loading line ("Loading <label>."); the replay seat and run line (`replaySeat`); the use row (`PrivateCloudUse`); the quota chip; the context window (`budget.localContextTokens`); the readiness card's limits; the kept worker (`keptLocalModel`); the local seat's readiness (`localSeatReadyOf`, by key); the deep-now line. W1's wording stays the local seat's (`LIVE_TOOL_WORDING.local`). A stored turn that says `qwen` still reads (`localLabelOf` maps `qwen`).

**G3: what still says Qwen by name (owed to session 5).** About 40 files in `src` carry "Qwen" in text. Largest counts: `Releases.tsx` 52, `registry.ts` 39, `hybridBrain.ts` 34, `suites.ts` 13, `taiReadiness.ts` 12, `acceptance.ts` 11, `localBrain.ts` 10, `deepSeat.ts` 10, `qwenResponder.ts` 9, `App.tsx` 9, `insights/verdicts.ts` 8, `deepBrainNames.ts` 8, `governor/qwen.ts` 8. This session did not sort them into those the seat shows (which must become the profile's) and those that are Qwen's own (the Alibaba Qwen space, the Governor's Qwen, release notes). That sorting is owed. It is not done and not claimed.

**G4.** The worker's own probes at load apply to any profile: `prefillAbort`, `prefixCache`, `warmAbort`, the tools parser (`load_tool_parser`) and `visionCheck`. The selector says what is missing in one line (`missingFeaturesLine`): "<label> loaded without her tools (no tool-call parser for this model), a kept start (no prefix cache), stopping mid-read, pictures." Thinking is passed as the template's `enable_thinking` False (not probed, as for Qwen).

**G5.** The receipt carries `modelProfile` (its place in `local-models.json`, 1 is first). The step's title names the model. The step name `replay-qwen` is kept.

**S1.** Row one, "Private cloud" and "Cloud Pro". Row two, one choice per installed profile from the launcher's status (until that is read: the one chosen). Labels are whole; the segments wrap.

**S3: the tints.** Qwen 'qwen' is `#7c5cff` (kept). Gemma 'gemma' is rose `#e0457b` (dark `#f472a4`). The other candidate tried was amber `#c98a0b`. **The screenshot for Ty was NOT taken this session. It is owed.** The choice of rose is made without Ty seeing either.

**Faults the tests found, and their fixes.**

1. Two segments looked selected across the two rows: `ui` `Segmented` selected the first for a value that matched none. Now it selects none.
2. An empty profile key was taken for the default. Fixed.
3. The probe library read `local-models.json` through `import.meta.url`, which broke 7 bundled tests. Fixed.

Tests: `tests/live-session/v6889-s4-gate-g.ts` (9); `tests/mounted-ui/v6889-s4-gate-s-ui.tsx` (4; its layout check is coded but skipped in linkedom). Rule 19 rewrites: `v6882-gate-b.ts`, `v6889-s1-gate-c.ts`, `v6888-s9-gate-p.ts`, `v6889-s2-gate-e.ts`, `v6889-s1-gate-c-ui.tsx`, `v6889-s2-gate-e-ui.tsx`, `v6888-s9-gate-p-ui.tsx`, `v6888-s10-gate-p-ui.tsx`, `v6886-s3-gate-c-cards.tsx`. Push check (Gates G and S, on `a4b78330`): 229 files, 226 pass, 3 NOT RUN (Swift: `tai-senses.ts`, `v686-iphone-senses.ts`, `v687-hands-rules.ts`); all 55 mounted-ui files pass; `npx tsc -b` and `preflight.mjs` pass.

## Gate A: her first turn after she loads

| Item | Status | Where |
|---|---|---|
| A1 The stable start is read as soon as the worker is ready | DONE | the launcher keeps the last pinned stable start per profile (memory only); a new worker of that profile reads it with `pin: true` the moment it is ready (`pinAtReady`; `primeStats.atReady`), before any conversation |
| A2 A turn mid-read does not start over | DONE | `scripts/locai-qwen-worker.py` `yield_prime`, `PIN_WAIT_S` |

**A1.** It covers the measured case: the probe had just restarted her. On a fresh LocAI start the first conversation's own warm read still reads it (the page builds the stable start).

**A2: how.** A turn that arrives while the pinned stable start is being read waits for that read (`prime.pinning`). It does not cancel it and does not start over. `PIN_WAIT_S` is 30 s; after that the worker stops the read as before. `pin_start` runs before the lock is released. An unpinned read is still stopped by a turn. Health reports `prime.waitedForPin` and `lastPinWaitMs`.

**A2: the worst case.** The wait is the read's remaining time, at most its whole time, bounded at 30 s. The whole time measured on 12-14: the first turn read 3,166 tokens in 11.1 s cold, so about 11,100 ms. The bound is 30,000 ms.

Tests: `tests/live-session/v6889-s4-gate-a.ts` 3 of 3, with `tests/support/qwen-worker-pin-fixture.py` (the real worker `serve()` with a stand-in runtime; the real `createQwenService`). Push check (Gate A, on `038f7c74`): 15 of 15 files pass; `npx tsc -b` and `preflight.mjs` pass.

## Gate H: NOT STARTED

Her hands in Notes (H1 to H3, Swift) and the PAUSE open session 5. Nothing in H was written. LocAI Senses was not rebuilt, so macOS will not ask Ty to allow anything yet.

## Pushes

| Gate | Code | Tests or fixes |
|---|---|---|
| 0 | `ba2f10fb` | in the same push |
| D | `6cb89203` | in the same push |
| G and S | `140861ea` | `ff87034f` (fix), `a4b78330` (tests and fixes) |
| A | `70f4c440` | `038f7c74` |

The code tip is `038f7c74`.

## CI (rule 20)

A Sonnet agent read each run when it finished.

| Run | On | Gate | State when last seen |
|---|---|---|---|
| 49439318818 | `ba2f10fb` | 0 | green: 288 of 288 files; queued about 30 minutes before the CI Mac took it, then about 15 minutes |
| 49444527808 | `6cb89203` | D | waited behind the one above without cancelling it; replaced by the next push before it started (as 0.1 intends); its commit is covered by the next run |
| 49445385001 | `a4b78330` | D, G and S | green: 351 files planned from `ba2f10fb`, nothing carried |
| 49445866972 | `038f7c74` | A | green: 50 of 50 files planned from `a4b78330`, nothing carried |

Ready: run 49445866972 green on `038f7c74`, the last code commit. Gate H opens session 5.

## Questions for Ty (none blocking)

1. Gemma's tint is rose (`#e0457b`); amber (`#c98a0b`) was the other. You have not seen either: the screenshot is owed.
2. The list of remaining "Qwen" texts (G3) is owed, sorted into seat-facing and Qwen's own.
