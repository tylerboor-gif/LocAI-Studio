# v6.8.8.13 session 3: report

Kickoff: [SESSION_3](SESSION_3.md). Plan: [PLAN](PLAN.md). Branch `claude/stoic-wright-a45yj5`, from session 2's tip `53a3169a`. `package.json` stays 6.8.8.12. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

**CI:** run [51660801347](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51660801347) on `d15ac882` was red on 2 test files, both fixed: a page without a cookie stopped the new key card, and an older test expected a web errand from a Gemini model that has no computer use. The fix's run [51663689270](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51663689270) on `7c1daabf`: **green**. Together they cover every change here.

**Swift:** one file changed, `Vault/VaultRules.swift`, by one slot. Only LocAI Vault is rebuilt. The change was compiled with Swift 6.2 here, and all 39 scenarios of LocAI Vault's simulation pass. The CI Mac built it and passed the same simulation.

| Item | State | Where |
|---|---|---|
| Start gate; the kickoff saved | DONE | `4cb1273a` |
| 0.1 `xai-mgmt` slot | DONE | `scripts/tai-native/Vault/VaultRules.swift:14`, `scripts/tai-native/vault-rules.mjs:17` |
| 0.2 Mac TIA's spend is tracked, never limited | DONE | `src/utils/tai/brains/paidBrain.ts:60`, `src/utils/tai/brains/paidBrain.ts:113`, `src/utils/tai/browser/computerUse.ts:145` |
| 0.3 Close on Thought keeps the neuron | DONE | `src/components/TaiThought.tsx:31`, `src/components/TaiDelivery.tsx:33` |
| 0.4 Why a tab read saw what it saw | DONE | `src/utils/tai/senses/desktopBridge.ts:121` |
| 0.5 Your ruling on Zero-egress and the phone | DONE | `docs/build-contract/v6.8.8.13/PLAN.md:24` |
| A1 Findings, minutes and choices on the Mac | DONE | `scripts/tai-store/browser-store.mjs:25`, `src/utils/tai/macStore.ts:41`, `src/utils/tai/macStore.ts:92` |
| A2 TIA Home | DONE | `scripts/tai-home/home.mjs:1`, `scripts/tai-home/service.mjs:33`, `src/utils/tai/home/homeMind.ts:78` |
| A2 One mind at a time | DONE | `scripts/tai-home/service.mjs:117`, `scripts/tai-home/lock.mjs:16`, `src/utils/tai/home/windowHold.ts:26` |
| A2 Launcher addresses | DONE | `src/utils/launcherBase.ts:12` |
| A2 The Mac stays awake on wall power | DONE; not proven on a Mac | `scripts/tai-home/stayAwake.mjs:9` |
| B1 LocAI Vault's routes | DONE | `scripts/locai-vault-service.mjs:49` |
| B2 Calls through LocAI Vault; moving the keys | DONE; not proven on a real Keychain | `src/utils/vaultClient.ts:131`, `src/utils/vaultMigration.ts:53`, `src/components/VaultKeysCard.tsx:11`, `src/main.tsx:14` |
| The rebuild check for your Mac | DONE; it runs only there | `scripts/tai-native/vault-proof.mjs:39` |

## What was measured here

A real browser, a real launcher and LocAI Vault's stand-in, with made-up keys:

- Eight keys moved in about 3 seconds. The browser's storage and cookie were then empty of keys, and only the provider's stand-in ever saw one.
- TIA Home started 18 to 20 seconds after the window closed, and answered a typed turn. Opening LocAI again took her back in half a second.
- TIA Home is ready in about 1 second and uses about 140 MB.

## Where the kickoff and the facts differed

- **"Track-only" had two gaps of its own.** A paid turn you stopped was on no record at all, and a web errand that broke off was booked at $0. And none of TIA's paid calls were in the Global Ledger, only on the chip. All three are fixed; past calls still on record are added too, so the Global Ledger will show more for the last weeks than it did.
- **A web errand with Gemini could not work with the model the card starts on.** Hydrogen and Carbon have no computer use. Hydrogen's errand failed before it was sent; Carbon's went out with no browser and could still answer as if it had looked. Now she says which model can do it. Argon and Neon can.
- **`caffeinate -s` alone, not `-i`.** `-i` would also hold on the battery. `-s` holds on wall power only, which is what D50 asks.
- **One place cannot hold two keys.** LocAI Vault keeps one key a provider. Your other Alibaba regions' keys and the free Gemini Live key stay in Chrome, and the card says so.
- **"Reversible" has a limit.** LocAI Vault never gives a key back, by design. To go back, disconnect the provider and paste the key again. The card says to keep your own copy.
- **The rebuild check changes the build on purpose.** Building the same sources again gives the same program, which macOS already knows, so it would have proved nothing.

## TIA Home, in short

- She is in an open LocAI window, or in TIA Home when none is open. A window always wins.
- In TIA Home run her heartbeat, timers, automations and speaking up, and typed turns through the launcher.
- What needs a window says so: a card that asks for your yes, a LocAI page, a Project. She never says you declined something you were never asked.
- She opens no microphone there, and typed answers come back as text.
- She does not start until LocAI has been opened once in Chrome on this version, so that her settings can come over first.
- Your paired phone still reaches her only while LocAI is open, as before. Your paid model is a choice made in a window and is not used in TIA Home.
- The switch: TIA › Settings › System & Remote › "Keep going when LocAI is closed". It starts on.

## What the tests and reviews caught in this session's code, all fixed

1. A window that opened while a typed turn was waiting could have left her in both places.
2. Findings still in Chrome could have been lost if their copy had failed once.
3. A choice made after such a failure would have been undone at the next start.
4. A dismissed finding could have come back while the launcher was away.
5. Several launchers reaching for a dead lock could all have taken it.
6. A page closed in its first second kept TIA Home from starting for two and a half minutes.
7. With the launcher away, a new key could still have been saved in Chrome after the move.
8. A second Alibaba region's key would have replaced the first one's only copy in the Keychain, and Disconnect would have removed the wrong one.

An independent review then tried to break the key move and found nine more:

9. After a pull that changes LocAI Vault, every provider would have stopped until the launcher restarted, for good if that build failed. Now the LocAI Vault that is running, or the one on disk, keeps working.
10. TIA Home, started before any window on a new `.locai` folder, would have marked your settings as copied with none in it. **That would have turned Zero-egress off.** Now only a window makes that copy.
11. If the launcher crashed during a call, a real charge would have been booked as nothing and a batch could have been sent twice.
12. A second LocAI tab did not hear of the move: Log out there missed the Keychain, and a key pasted there went to Chrome.
13. A pasted key could have gone into a LocAI Vault that macOS would not know after its next rebuild.
14. A voice preview that never left the Mac was booked as spend.
15. A request over 32 MB failed without saying why. LocAI says so before sending now.
16. If LocAI Vault stopped in the middle of an answer, the page waited forever.
17. Zero-egress turned on while a call was waiting for LocAI Vault did not stop that call.

It then checked those fixes. All nine hold; it found four loose ends in them, closed as well: an old LocAI Vault is now replaced once the new one is built; a call cut off when the network drops is never booked as unsent; a LocAI Vault that dies while starting costs nothing; and the words about a missing signing certificate say how to put it back.

## Not done, not proven

- A key in your real Keychain, and what macOS asks after a rebuild: the check in [RESUME](../../../RESUME.md) comes first.
- TIA Home on a Mac: her real brains, her voice and the Mac staying awake. Here she ran on stand-ins.
- A real message to any provider through LocAI Vault.
- Once a key is in the Keychain, one request can carry 32 MB at most (LocAI Vault's limit since session 1). It matters for a Video Edit clip above about 24 MB.
- The window as a view onto TIA Home, and the phone's part of Zero-egress: session 4.

## Tests

New: 14 test files and one stand-in for the launcher, each in [TEST_DISPOSITION](../../TEST_DISPOSITION.md) with what it holds. Run here, by your rule only the new ones and those the change touches directly: the new files, about 100 older ones that use the changed code, and 55 that read the source as text. All pass but two that need a Swift compiler on the PATH; the CI Mac runs those. The push's full list of related files (672) is the CI Mac's, not run here.

One check did not run on the CI Mac, because Chromium could not be installed there: the job lease's lock in two browser pages. It was run here on the final code and passes.

Also run here: the typecheck, the design check, the artifact check, the boot check (56 views, 0 problems), and LocAI Vault's 39 scenarios against the real Swift. For the milestone grid: `src/utils/bench/suites.ts` and `vite.config.ts` (E1), and `src/utils/tai/home/homeMind.ts`, which `scripts/tai-home/home.test.mjs` runs as a process of its own, where the lane's map does not see it.
