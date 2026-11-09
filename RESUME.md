# v6.8.6.6 Ready to Act — resume pointer

**OWNER CHECKPOINT B · candidate = the branch tip of `claude/ecstatic-noether-xbuqcm`** (the commit that carries this file; nothing is pushed after it). Based on `main` `43e88925` (v6.8.6.5). App version 6.8.6.6. Not released, not qualified. State: [BUILD_STATE](BUILD_STATE.md). Plan and reports: [build folder](docs/build-contract/v6.8.6.6/) ([gate reports](docs/build-contract/v6.8.6.6/GATE_REPORTS.md)). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md).

## Status

| Gate | State |
|---|---|
| Desk look + camera picker | Done; picker in Test Lab › Native capabilities › Where TAI looks |
| 1, 2 | Done; Checkpoint A passed |
| 3 Shelf | Done: macOS volume check (fail closed), bounded index (2,000 files: search p50 ~4 ms), hybrid meaning search |
| 4 | 4a Contacts, 4b Shortcuts bound to identity and input, 4c local Mail summaries done; **4d slid** |
| 5 | Done; 5d Qwen3-TTS removed |
| 6 Desk Lab | Done |
| 7 Close | Done: version 6.8.6.6, release notes, `ready-b` |

## Owner Checkpoint B — what Ty does

1. Pull the branch in GitHub Desktop, restart LocAI (`npm run dev`), open it in the browser, then:
   ```bash
   npm run probe -- --stage ready-b
   ```
   It speaks fixed sentences, stops the Pocket worker once on purpose, asks before turning each camera on for 4 s (hold a hand in view), and needs your Language switch on for `shelf-relevance`.
2. Ask the Shelf a question in your own words. Ask TAI about a contact (turn on "Read your contacts" in What TAI can do › Readers first). Run an approved Shortcut through TAI: it asks "Run X with “…”?"; say yes, then check its record in TAI Activity. Check the slash menu and Mini-TAI navigation. Open Test Lab › Desk Lab and track your hands on each camera.
3. Confirm or change the budget below. Then the milestone run and the merge decision.
4. **After the merge, run `bash locai-voice-setup.sh cleanup`** to delete the Qwen voice models yourself (house rule 5).

## Voice limit and regression budget (provisional; `ready-b` judges against it)

- First-audio limit (when Apple takes the first sentence): **stays 1,500 ms**, counted from when the job started.
- Budget: first audio ≤ **600 ms** per sentence; Qwen first text under load p95 ≤ **1,500 ms**; Qwen cancel p95 ≤ **300 ms**; memory recall under load p95 ≤ **400 ms**; Stop → next reply ≤ **1 s**.
- Why: `ready-a` measured 77–257 ms first audio in every normal step and 198 ms recall p95 under load. The limit only decides when Apple takes over, so lowering it buys nothing audible and risks the fallbacks this build removes; tightness belongs in the budget (~2× the worst measured). Qwen first text and cancel had no sample in `ready-a`, so those two are placeholders until `ready-b`.
- Carried into `ready-b` from `ready-a`: steps 6–7 (NOT RUN, probe fixed), Qwen samples (none, probe fixed), `knowing-ready` first reply (facts were cut; reporting fixed, cause unknown), `mail-reader` (`BROKER_EXITED`; fixed in Senses).

## Questions for Ty

1. The budget and limit above: confirm or change.
2. The meaning threshold (`SHELF_MIN_SIMILARITY` 0.55) is provisional for Apple's vectors; `shelf-relevance` reports the real similarities. If it fails `RELEVANCE_BELOW_BAR`, the threshold moves to between the two reported numbers.
3. Shortcuts: macOS gives no fingerprint of a shortcut's definition, so "Run freely" is withdrawn and every run is confirmed with its exact input (also when TAI's model asks to run one). OK, or do you want a named exception?

## Quick lane at the candidate, escalations for the milestone run

Run on `8e25ae9f` (the close commit): `typecheck`, `build`, `preflight.mjs` (PREFLIGHT_METADATA_PASS) and `probe:test` 31/31 pass.
- `npm run test:quick` vs `origin/main`: **E1** `package.json`, `package-lock.json` (version 6.8.6.6), `suites.ts`; **E2** `locai-speech-fallbacks.mjs`, `TaiReadersPanel.tsx`, `TaiTuningWorkspace.tsx`, `TaiVoiceEngines.tsx`, `planIntent.ts`, `governor/laya.ts`; **E3** `consent.mjs`, `activity.mjs`, `TaiLookConsent.tsx`, `activity/client.ts`, `actionRecords.ts`, `declared.ts`, `dispatch.ts`, `pendingActivity.ts`; **E4** 594 s selected (134 protected run, **69 deferred** to the milestone run); **deleted code** `locai-tts-service.mjs`, `locai-tts-runtime.mjs`, `locai-tts-cache.mjs`, `TaiVoiceStudio.tsx`, `ttsClient.ts`, `layaWorker.ts`; **UNCOVERED** probe modules `desk-lab-tracking`, `shelf-relevance`, `shelf-volume` (covered by `ready-b`), `fixture-shortcuts.mjs`, the qualification preview fixture.
- Failures: the Swift simulations report NOT RUN without `swiftc` (`tai-senses`, `v686-mic`, `v6861-tts-playback`, `tai-ambient`, `v6862-apple-tools`). Five real failures were stale expectations (the standing-read list, the Senses module list, the Test Lab pills ×2, one Qwen-era readiness check): fixed in the candidate commit, each file re-run and passing.
- New this build, all passing: `v6866-look-sources`, `-shelf-local`, `-shelf-scale`, `-shelf-meaning`, `-desk-lab`, `-mail-summary`, `-contacts`; rewritten Shortcuts, voice and readers tests pass.
