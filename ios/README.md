# TIA for iPhone

A native SwiftUI app with TIA at its centre. Her mind, memory, voice, keys and tools stay on the Mac; the app talks to them over TIA Link (Tailscale), with no change needed on the Mac's side.

**Put it on the iPhone:** connect it to the Mac with a cable, then double-click `ios/install.command`. With a free Apple account the app stops opening after 7 days; run it again to renew. The pairing stays.

| Where | What |
|---|---|
| `TIAKit/` | The rules, with no screen: the link, pairing, approvals, prices, her state, her body's geometry. Tested on a Mac or Linux |
| `TIA/` | The app: `Core` (line, key, sound, on-phone model), `Look` (her body in Metal, colours), `Screens` |
| `harness/` | `golden.mjs` writes what LocAI's own code answers; `home.mjs` is a pretend Mac on LocAI's real link |
| `TIAUITests/` | The app in the simulator, paired with that pretend Mac |

**Check it:** `ios/check.sh` (the rules) and, on a Mac with Xcode 26, `ios/ci-app.sh /tmp/tia/out` (the app; needs `npm ci` first). `.github/workflows/ios.yml` runs both on GitHub's own Macs, never on the CI Mac, and keeps logs and pictures for 14 days.

`local.xcconfig` holds the signing team. It is made on the Mac and is not in git.
