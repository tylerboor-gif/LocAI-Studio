# Upgrading macOS with LocAI installed

This is the plain-steps version. It was written for the move from macOS 26 to macOS 27.2, and it works for any later update. LocAI treats **macOS 26 or later as supported**; it turns on no macOS 27-only feature in v6.8.6.6.

Run everything from the LocAI folder, with LocAI started (`npm run dev`) and open in the browser.

1. **Run `os-check` on macOS 26 (the baseline).**
   ```bash
   npm run probe -- --stage os-check
   ```
   It records the OS build and toolchain, builds the native apps, reads each permission's state without asking, checks Apple's on-device model, checks that the Pocket and Qwen environments import and run (and which device MLX uses), and records the Remote access state. The first run says `NO_BASELINE`: that is expected. It posts nothing without your yes. Start Qwen from the TAI panel first if you want its generation checked too; the probe never starts it.

2. **Upgrade macOS.** Let the Mac restart and finish.

3. **Reinstall the Command Line Tools if prompted.** After a big update macOS often removes them. If `xcode-select -p` shows nothing, or the next `os-check` says `TOOLCHAIN_NEEDS_REINSTALL`, run:
   ```bash
   xcode-select --install
   ```
   Wait for it to finish, then continue. LocAI's native apps rebuild by themselves the first time they start after an OS or toolchain change.

4. **Re-grant any permissions macOS reset.** Open System Settings › Privacy & Security and check Microphone, Camera, Screen & System Audio Recording, Calendars, Reminders, Contacts and Automation. Turn LocAI Voice and LocAI Senses back on wherever they are off. Because the apps are ad-hoc signed, macOS may ask again; say yes. Automation (Mail) is asked only when Mail is first used.

5. **Run `os-check` again and compare.**
   ```bash
   npm run probe -- --stage os-check
   ```
   The last step prints what changed since the run in step 1: each difference with its before and after, for example `os-permissions · metric screenState 2 → 1` (screen recording was reset: go back to step 4). The result says `CHANGED_NO_REGRESSION` or `SAME` when nothing that passed before fails now, and `REGRESSED_SINCE_LAST_RUN` when something does. Timings are not counted as differences. The saved snapshots live in `.locai/probe/os-check/` on your Mac and are never uploaded.

## Reading the permission numbers

`os-permissions` posts one number per permission: 0 unknown · 1 not asked yet · 2 granted · 3 denied · 4 restricted · 5 write only · 6 limited · 7 asked on first use (Automation). A 2 that becomes a 1 or 3 after the upgrade is a reset.

## What each code means

| Code | What to do |
|---|---|
| `OS_BELOW_26` | This Mac is older than the minimum LocAI supports. |
| `TOOLCHAIN_NEEDS_REINSTALL` | Step 3. |
| `NATIVE_APPS_NOT_READY` | Re-grant permissions (step 4), then run again; if it persists, run `npm run tai:native-check`. |
| `POCKET_IMPORT_FAILED`, `QWEN_IMPORT_FAILED` | A Python package no longer loads on the new OS. Re-run `bash locai-voice-setup.sh install` (you run it yourself; LocAI never downloads or replaces voices or models). |
| `MLX_NOT_ON_GPU` | MLX is running on the CPU. Check that the Qwen environment's MLX was installed for this Mac. |
| `POCKET_WARM_FAILED` | The voice worker could not load a voice; see Test Lab › voice engines. |
| `REMOTE_ON_TAILSCALE_NOT_RUNNING` | Remote access is on but Tailscale is not running; open Tailscale and sign in again. |

Apple's on-device model being unavailable (`UNAVAILABLE_…`) is reported as a fact, not a failure: compare it with the baseline.
