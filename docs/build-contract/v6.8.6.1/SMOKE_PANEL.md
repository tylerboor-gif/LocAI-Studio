> **Runtime corrective:** owner weights are confirmed present. Follow [RUNTIME_REPAIR.md](RUNTIME_REPAIR.md) first. Do not repeat model downloads or remove cache contents. The earlier generic setup/download steps below are superseded for this owner.

# v6.8.6.1 owner-Mac smoke — STOP gate

The builder is waiting here. No qualification, merge or release is authorized.
**Gate H starts only after you separately accept the owner smoke results.**

## On your Mac

1. Finish/stop current TAI sessions. In your LocAI Studio folder:
   ```sh
   git status --short
   git fetch origin claude/nifty-cerf-p7z76x
   git switch claude/nifty-cerf-p7z76x
   git pull --ff-only origin claude/nifty-cerf-p7z76x
   git rev-parse HEAD
   ```
   Keep any local changes safe before switching. The SHA must match the builder's
   final Gate S checkpoint. Do not switch to or merge main.
2. Install the normal app dependencies with `npm ci` (install scripts enabled).
   Build/check the native apps:
   ```sh
   npm run tai:native-build
   npm run tai:native-check
   ```
   If either fails, paste the entire command output and stop there. Swift/SDK
   diagnostics are Mac evidence; Linux simulations cannot replace this build.
3. TTS uses a separate Python environment, preserving your Qwen 3.5 environment:
   ```sh
   python3 -m venv ~/locai-tts/.venv
   ~/locai-tts/.venv/bin/pip install mlx-audio==0.5.9
   ~/locai-tts/.venv/bin/python -c 'import importlib.metadata; print(importlib.metadata.version("mlx-audio"))'
   ```
   Expected version: `0.5.9`. If already installed there, just check the version.
   If you keep it elsewhere, set `LOCAI_TTS_PYTHON` to that environment's Python
   before starting LocAI. No fixture variables should be set on the Mac.
4. Start LocAI as usual (`npm run dev`). In **Hub → Test Lab**, open the settings
   rail, then **v6.8.6.1 Smoke (temporary)**. Pin the rail if convenient.
   The app still says **6.8.6**: the version bump belongs to Gate H after acceptance.
5. Open **TAI Tuning → Voice calibration → TAI’s voice studio**. Refresh models.
   Download **Base 1.7B 8-bit** for your saved/cloned voice, **VoiceDesign 1.7B
   8-bit** for design, and **CustomVoice 1.7B 4-bit** for presets. Each download
   needs its own displayed model/size confirmation and shows progress. Sizes
   come from current Hub metadata (or disk); "size unknown" is explicit.
   No weight download occurred in the cloud build.
6. Keep a safe copy of `~/tts-test/designs/try2/audio_000.wav`, e.g.
   `~/Documents/TAI Voice/tai_ref.wav`. Import that WAV in the studio. Exact text:
   > Yo dawg, it's TAI. I have been looking forward to this. What are we getting into today?

   Name it, import, select it under **Clone and lock**, and press **Lock in**.
   Type a different shared preview sentence and **Play clone**. Preview sound
   goes through LocAI Voice, not a browser audio player. End an active voice
   session before preview/design; the controls explain that requirement.
7. Create the reserved **TAI Save to Notes** shortcut in your TAI folder:
   Receive Text from Nowhere → if no input, Stop and Respond → Create Note using
   Shortcut Input → Stop and Output `Saved`. Enable Provide Output in Details.
   The first Markdown line becomes the note title. This only copies minutes.

## Run and record

Click **Run all checks** to collect the initial diagnostics. It does not silently
start the microphone, download models, send Notes or accept manual checks.
Use each row's **Run** after doing its task, then mark **Pass / Fail / Unknown /
Needs owner look** for what you actually observed. Raw diagnostics expand in-place.

| Check | Owner action and pass condition |
|---|---|
| 1 — build | Source branch/commit agree with this checkpoint, tree clean, native-check passes, Voice + Senses/Shortcuts modules present. |
| 2 — short scribe | Use Blue Yeti in the existing microphone picker. Expand the panel's three-minute script. Say “TAI, take minutes” in a local voice session, or use Start short scribe. The button temporarily sets the rolling interval to one minute. Read blocks at 0:00, 1:05, 2:10; say “TAI, that’s a wrap” at 3:00. Wait for minutes, then Run check 2. Verify wall times, max tail updates ≤2/s, rolling notes, valid minutes, no conversational replies while scribing, correct stop. Dana/Morgan may own only their named assignments; the unnamed “I will” stays Unassigned, and mentioning Priya never assigns her work. Restore rolling interval afterwards. |
| 3 — iPhone | Choose iPhone microphone explicitly, repeat an abbreviated capture and spoken stop. Missing iPhone = Unknown with that fact. Do not count the fixture as Mac input acceptance. |
| 4 — delivery | Inspect minutes card, Open, minutes Project file and project context; Send to Apple Notes, look for the actual note, then Export .md and open it. Mark Pass only after observing each. |
| 5 — retention | Run creates one fixed-text disposable transcript with a 31-day clock, expires ONLY that transcript to a 30-day tombstone, shows the same removed-transcript link label, and compares other transcript, minutes and project-file counts. Your real transcripts are never aged by this test clock. |
| 6 — power/heat | Start scribing with preview closed. Start power sampling. Keep tab visible for 10 minutes, then open preview for 2 minutes. Stop sampling and scribing. Samples every 5s contain renderer draw rate plus launcher, native-app and child model-worker CPU/RSS. Record heat as your own observation. Missing renderer samples or Linux process data = Unknown, never Pass. |
| 7 — TTS | Keep Qwen 3.5 4B loaded using the existing local session/background controls; do not unload it for this check. Speak new text in your imported locked voice, then Run. Record model load, TTFA, RTF, worker resident/MLX peak and the simultaneous model-worker RSS from check 6. Listen for voice consistency and lag. |
| 8 — playback | During a Qwen reply say “stop” mid-sentence. With Conversational policy, say a nearby aside: sentence finishes, next waits, then resumes. End that session. Click Force Apple fallback: a deliberately missing saved voice makes the owner's Apple fallback say the fixed sentence. Run check 8 afterwards and listen before marking Pass. Try echo cancellation off/on in the existing mic toggle; record whether output-engine playback improves it, without assuming so. |
| 9 — design | In studio: description → Play design → Save as voice → select → Lock in → change preview text → Play clone. Listen: new words must retain the designed voice. |
| 10 — visuals | Observe listening-hot → scribing → deliberating (optional Apple Cloud final pass) → speaking. Scribing must look distinct and calm. Try Full, Mini, both themes, narrow window and OS reduced motion. Mark what you actually see. |
| 11 — leftovers | End voice/ambient/scribe capture and stop preview/sampling; Run. No active microphone or playback, pending calls, orphan LocAI workers or temporary audio files. A deliberately warm model worker is owned, not an orphan; idle TTS unload defaults to 10 minutes. |

The panel's scalar observations supplement your listening/visual results; they
cannot automatically judge naturalness, heat, Notes' UI or a consistent cloned voice.
Clicking an owner answer retains the raw result and records `ownerAnswer` separately.

## Paste back

Click **Copy results** and paste the JSON into this chat. If copying fails, use
**Save results** and attach that JSON. Also paste native build/check failures and
any failed check's exact symptom. Include whether the new voice feels natural and
whether simultaneous Qwen/TTS fits your 16 GB Mac. Do not include the WAV/audio.
The report contains fixed labels, counts, times, source/build facts and resource
numbers; no meeting transcript, reference words, audio or credentials.

Builder fixes are limited to what these results show. Re-run only failed checks,
at most two rounds, then escalate unresolved findings to the planner. Explicitly
say whether you accept Gate S after the checks. The temporary panel, scalar hooks
and scoped retention helper are removed in Gate H; their committed evidence stays.
**Full-grid qualification remains a separate session after H.**

## Cloud evidence (not owner acceptance)

- `E_F_CHECKPOINT.md` and `D2_CHECKPOINT.md`: durable implementation/test checkpoints.
- `tests/live-session/v6861-smoke-panel.ts`: all 11 checks over fixtures, scoped
  retention clock and E8 privacy negative controls.
- `tests/mounted-ui/v6861-smoke-panel.tsx`: Run all, owner answers and Copy report.
- `screens/index.json`: real Chromium, actual app/components, scripted fixture
  data; light/dark × 1440/800/390, Full/Mini, preview, studio, settings and badges.
  These screenshots establish browser layout only, never Mac audio acceptance.
