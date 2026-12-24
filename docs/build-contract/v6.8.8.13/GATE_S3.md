# v6.8.8.13 session 3: report

Kickoff: [SESSION_3](SESSION_3.md). Plan: [PLAN](PLAN.md). Branch `claude/stoic-wright-a45yj5`, from session 2's tip `53a3169a`. `package.json` stays 6.8.8.12. No provider was called; $0. Built and checked on Linux: nothing here is owner-Mac acceptance.

**CI:** CI_PLACEHOLDER

**Swift:** one file changed, `Vault/VaultRules.swift`, by one slot. Only LocAI Vault is rebuilt. The change was compiled with Swift 6.2 here, and all 39 scenarios of LocAI Vault's simulation pass.

| Item | State | Where |
|---|---|---|
| Start gate; the kickoff saved | DONE | `4cb1273a` |
| 0.1 `xai-mgmt` slot | DONE | `scripts/tai-native/Vault/VaultRules.swift:17`, `vault-rules.mjs:18` |
| 0.2 Mac TIA's spend is tracked, never limited | DONE | `src/utils/tai/brains/paidBrain.ts` `paidBudget`, `endedEarly`; `browser/computerUse.ts` |
| 0.3 Close on Thought keeps the neuron | DONE | `src/components/TaiDelivery.tsx`, `TaiThought.tsx` |
| 0.4 Why a tab read saw what it saw | DONE | `src/utils/tai/senses/desktopBridge.ts` `desktopWhy` |
| 0.5 Your ruling on Zero-egress and the phone | DONE | [PLAN](PLAN.md), "Rules for the whole build" |
| A1 Findings, minutes and choices on the Mac | DONE | `scripts/tai-store/browser-store.mjs` `IMPORT_SETS`, `src/utils/tai/macStore.ts` |
| A2 TIA Home | DONE | `scripts/tai-home/`, `src/utils/tai/home/` |
| A2 One mind at a time | DONE | `scripts/tai-home/service.mjs`, `lock.mjs`, `src/utils/tai/home/windowHold.ts` |
| A2 Launcher addresses | DONE | `src/utils/launcherBase.ts` |
| A2 The Mac stays awake on wall power | DONE; not proven on a Mac | `scripts/tai-home/stayAwake.mjs` |
| B1 LocAI Vault's routes | DONE | `scripts/locai-vault-service.mjs` |
| B2 Calls through LocAI Vault; moving the keys | DONE; not proven on a real Keychain | `src/utils/vaultClient.ts`, `vaultMigration.ts`, `src/components/VaultKeysCard.tsx` |
| The rebuild check for your Mac | DONE; it runs only there | `scripts/tai-native/vault-proof.mjs` |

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
REVIEW_PLACEHOLDER

## Not done, not proven

- A key in your real Keychain, and what macOS asks after a rebuild: the check in [RESUME](../../../RESUME.md) comes first.
- TIA Home on a Mac: her real brains, her voice and the Mac staying awake. Here she ran on stand-ins.
- A real message to any provider through LocAI Vault.
- Files over 32 MB cannot go through LocAI Vault (its limit since session 1).
- The window as a view onto TIA Home, and the phone's part of Zero-egress: session 4.

## Tests

TESTS_PLACEHOLDER
