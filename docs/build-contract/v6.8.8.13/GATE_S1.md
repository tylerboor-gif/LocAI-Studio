# v6.8.8.13 session 1: report

Kickoff: [SESSION_1](SESSION_1.md). Plan: [PLAN](PLAN.md). Branch `claude/stoic-wright-a45yj5`, from `main` at `4a4e4ff5`. `package.json` stays 6.8.8.12. No provider was called; $0. Built and checked on Linux and, by CI, on the sandbox Mac: nothing here is owner-Mac acceptance.

**CI: green.** Run [51625025894](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51625025894) on `f674b8e2`, first try, 13 minutes: 13 checks pass, 0 fail, 1 not run (the quick lane's own verdict, below).

- **All five Mac apps compiled and were signed on the CI Mac.** It had no LocAI Vault before this run. The signature there is ad-hoc; yours is LocAI Local Code Signing.
- **Quick lane: 618 of 618 test files passed.** Its verdict is still ESCALATED (E1), which is neither pass nor fail: two lists in `src/utils/bench/suites.ts` changed, and 7 more files wait for the milestone grid, which is yours to start.
- **Simulations on that Mac:** barge-in 149 scenarios (2 known limits), LocAI Vault 41, voice input 49, ambient 44, shortcuts 22, LocAI Browser 32 of 32.
- LocAIEvals was not compiled: it needs the full Xcode.

| Item | State | Where |
|---|---|---|
| Start gate; archive branch from `4a4e4ff5` | DONE | `archive/build-contracts-to-v6.8.8.12` |
| 0.1 Trim, links | DONE; 13 files out, 17 links rewritten | `71b6c717` |
| 0.2 The `grok.com` script | DONE; and Google's fonts, see below | `scripts/grok-pwa-shared.mjs:223`, `index.html:8`, `public/fonts/` |
| 0.3 Zero-egress | DONE; ten real gaps closed, see below | `src/utils/egressDoor.ts:47`, `scripts/zero-egress.mjs:25`, `src/utils/inferenceBroker.ts:257` |
| A1.1 Rules, Swift and JS | DONE | `scripts/tai-native/Vault/VaultRules.swift:65`, `:97`, `:111`, `vault-rules.mjs` |
| A1.2 Keychain, proxy, the app | DONE; the Keychain itself is not proven here | `VaultKeychain.swift:33`, `VaultNet.swift:71`, `VaultModule.swift:33`, `Shared/BrokerCore.swift:338` |
| A1.3 Launcher, stand-in, simulation | DONE; no key was moved | `vault-client.mjs:56`, `fixture-vault.mjs`, `vault-sim.mjs:100`, `build.mjs:42` |
| A2 LocAI's own tab; the old words | DONE | `DesktopBridgeRules.swift:67`, `DesktopBridgeModule.swift:202`, `:78`, `desktop-bridge.mjs:89` |
| A3 Media's first permission | DONE | `MediaModule.swift:65`, `:186`, `AutomationGrants.swift:10`, `media-limits.mjs:25` |
| A4 Her own words interrupting her | DONE | `Voice/BargeIn.swift:394`, `:207`, `:226` |
| A5.1 One pair of ears (D56) | DONE | `Voice/InputChoice.swift:235`, `:170`, `VoiceModule.swift:1064`, `:1084`, `:1136` |
| A5.2 The phone's sound | DONE | `VoiceModule.swift:1178`, `:1148` |

## Where the kickoff and the facts differed

- **The script came from the server, not the page.** `index.html` never named `grok.com`. The old Grok builder's plug-in wrote the script into every page it served. The same page head also asked Google for two typefaces on every load, whatever Zero-egress said. LocAI now serves the same font files itself.
- **`BrokerCore` used a socket, not pipes.** So LocAI Vault got a way of its own to talk over pipes. The other apps keep their socket.
- **A rebuild can cost you a password prompt.** LocAI signs its own apps, without an Apple team. As far as I know, macOS then ties a saved key to the exact build that saved it, whatever the signature's name. So LocAI Vault is rebuilt only when its own code changes, not with every change to the build script or macOS. **Session 3 should prove this with a made-up key before it moves a real one.**
- **Zero-egress was a promise about TIA only.** Your kickoff asks that no provider call at all leaves the Mac, so it now holds for all of LocAI: Interact, Projects, Roundtable, Compare, the Hub, model lists.
- **`asrPeakMilli` 0 is not exactly zero sound.** It means under half a thousandth. The rule uses the same rounding.
- **A second "LocAI tab" check already existed on the page,** by port. The Mac side now gets the port too, so your own page on another `localhost` port is still read.

## Zero-egress: what got out before

An audit read every way out. With Zero-egress on, these still left the Mac. Each is closed and tested.

1. TIA's nightly sleep could send conversations to Apple's private cloud, with no page open.
2. A picture question after Zero-egress was switched on mid-conversation.
3. A live cloud voice kept listening after it was switched on. It now ends.
4. The polish of meeting minutes.
5. "Summarize" with a web address.
6. A page or a search opened in your browser, and Music's online search. "Play …" now plays from your library only.
7. Booking on the real airport site.
8. The idle look at GitHub issues.
9. A damaged settings file read as "off". It now reads as on, and says so.
10. The page could keep an old copy of the setting when the launcher was slow to answer.

Not covered: a picture or clip LocAI's Gallery shows from its web address, a link you click, GitHub and CI you start yourself, npm installs, and replies to your paired phone.

## LocAI Vault, in short

- A key goes in once and never comes back out. LocAI is told only that there is one, and its last four characters (only for a key of 16 or more).
- It sends a key only to that provider's own addresses, over https. A redirect to any other address ends the call. That includes the provider's second address (Kimi, Z.ai), which is stricter than the kickoff.
- If a provider's answer repeats the key, the key is cut out.
- No page can reach it, and no other program can join a running one. A program running as you could start its own copy and make a provider call with it, though it could not read a key.
- A request or an answer is at most 32 MB; a streamed answer has no limit.
- **xAI's account page is left out.** It uses `management-api.x.ai` and a key of its own, which are not on your list. **Ty, 24 December: leave it out.** Session 3 must not move that key: it stays in Chrome, and the account page keeps calling xAI from there.

## One pair of ears

- While the phone has her ears, the Mac's microphone is closed and your choice of microphone is kept. An iPhone that disappears then is "resting".
- When the ears come back, your microphone opens at once. An iPhone may take a few seconds to wake, so it is tried for 30 seconds before it counts as lost.
- "Hey TIA" stops while the phone has her, and starts again after, unless you turned it off or its time ran out.
- Minutes and the phone never share the ears. A page cannot use any of this; only the launcher can, for a paired phone.
- A phone conversation started while the Mac was idle ends when the ears go back.

## What stops her, after A4

Loud speech works as before. When your voice is under the energy gate, the words alone no longer stop her if the microphone measured nothing, or if they are mostly what she said in the last 3 seconds. "Stop", "wait", "hold on" and her name still do. One limit, not new: a whole phrase such as "stop the kettle" that arrives at once while she is saying those words is refused, but the recognizer normally gives "stop" first, and that stops her.

## Tests

New: 10 files. Changed: 19 older ones, each with its reason in [TEST_DISPOSITION](../../TEST_DISPOSITION.md). None deleted.

- All 29 pass here, as do the three simulations. LocAI Vault's runs the real program on Linux, against a server on the same machine.
- LocAI Voice's and LocAI Senses' changed code was also type-checked here against stand-ins for Apple's frameworks. The CI Mac then compiled them for real.
- Zero-egress: 352 older files that name the changed code were run by the agent that built it. Boot check: 63 views, 0 problems.
- The push check lists 446 files. The kickoff asked for no sweep that size, so the rest are the CI Mac's.
- **What the tests and reviews caught in this session's code, all fixed:** a redirected request lost its body; "wait" misheard from her own words still cut her off; a quick stop and start would have been refused; giving the ears back on a Mac with no microphone could have crashed LocAI Voice; one import made a test hang for ever.
- E1 for the milestone grid: `src/utils/bench/suites.ts` (two lists).

## Not done, not proven

- A key in your real Keychain, and what macOS asks after a rebuild.
- Everything in [RESUME](../../../RESUME.md)'s check.
- The phone's sound with a phone: that is v6.8.8.14. The six D56 checks on your hardware wait for it.
- No key has moved. Chrome still holds them until session 3.
- `public/__grok/` keeps the old builder's icons and install page. They load nothing from outside.
- One label for session 2: the launcher's "Native components ready" line says `vault`, not LocAI Vault (`scripts/native-preflight.mjs:3`). Found after the push; it changes nothing else.
