# Gate S — STOP for owner-Mac testing

E/F: `bb0a3e4181874ac423568757a8e7cbf12995ef40`.
D2: `11422e9c0c2f42713df06d8385297821025c33b7`.
Panel/instructions: `e555f28c576be3f8d6d008c6136f95c3eae91663`.
Layout checkpoint: `388c2cea3f27c29b4ba4dabfa004cbf54ff01206`.
Final Gate S SHA is the commit containing this revision (`git log -1 --format=%H
-- docs/build-contract/v6.8.6.1/S_CHECKPOINT.md`), also reported to the owner.

Implemented: all 11 temporary owner checks; Run all/per-check/Copy/Save; raw
scalar diagnostics; three-minute script; 10+2 minute CPU/RSS/render sampling;
forced Apple fallback; explicit owner answers and privacy negative controls.
The retention test clock can age ONLY its new `v6861-smoke-*` transcript.
Real transcripts, minutes and Project files are preserved and compared.

Browser review is complete, including Gate D screenshots. Final fixes stay within the new surfaces: flat studio action
rows, bounded long names, a full-width studio below 600px while that view is open,
Qwen-only hiding Apple default, automatic Both after a saved voice across reloads,
persisted idle timeout applied on speech, and a bounded scribe footer with a
readable Stop. Narrow scribing prioritizes its strip/Stop over next-session
pickers. Existing v6.8.6 capture/device corrections were not changed.

Focused checks (Linux simulation/fixtures, never Mac acceptance):
- `node scripts/run-suites.mjs --suite live-session v6861-smoke-panel v6861-tts`:
  all 3 files / 18 evidence rows pass. Playback includes simulated spoken Stop
  with a native bargeIn receipt, generated hold/resume, pending-audio cancellation
  and all fallbacks. Swift 6.2 playback simulation: 6/6.
- `--suite mounted-ui v6861-smoke-panel v6861-voice-engines v6861-voice-studio`:
  all 3 files / 5 rows pass.
- Dependency checks: live-session `v6861-scribe-session` (5 rows),
  storage-integrity `v6861-tai-library` (5), mounted-ui `v6861-scribe-ui` (8)
  all pass. Earlier E/F/D2 dependency results stay in their checkpoint files.
- Final targeted playback, engine UI and host repeats pass after their last
  changes. The host test runs the real Python HTTP layer with fake runtime/Hub,
  covering auth, validation, model metadata, download progress, delete/busy,
  chunks/metrics, cancel, unload and shutdown without weights or network.
- `npm run typecheck`, Python compile, JS syntax and `git diff --check`: pass.
- `screens/index.json`: 91 real-browser captures; both themes × 1440/800/390,
  Full/Mini, studio sections, minutes, preview, settings, badges, smoke and reduced
  motion. All six page records have zero page errors and no page/studio overflow.
  Some software-WebGL captures use the existing still-network fallback; these
  are labelled browser evidence, never animated-state or Mac power acceptance.

## Next step — owner only

Follow [MANAGED_SETUP.md](MANAGED_SETUP.md) and the smoke panel. Use the normal
LocAI workflow; native freshness/builds are automatic. In Voice Studio, approve
one-time voice engine setup if needed, then preview existing installed voices.
No owner Python commands, shell exports, duplicate model downloads or repeated
manual native build/check steps. Paste the smoke JSON and in-app errors here.
Actual Mac setup, native compilation and audible synthesis remain pending.

STOP. After separately authorized acceptance/results, fix only demonstrated
failures (at most two smoke rounds), then H. H removes the panel and temporary
resource/tail/retention hooks, bumps 6.8.6 → 6.8.6.1, does release closeout and
prepares the qualifier handoff. No full grid, qualification, merge, tag, release,
paid calls or model weights occurred here. `main` remains `9b9152c`.
