# v6.8.8.13 session 1 is built: rebuild the Mac apps, then a 10-minute check

> **SWIFT CHANGED. This is the only time in v6.8.8.13.**
> - **New:** LocAI Vault.app. It asks macOS for no permission.
> - **Rebuilt:** LocAI Voice, LocAI Senses, LocAI Browser and the Shape helper.
> - macOS may ask once more for the **microphone** (LocAI Voice) and for **Automation** (LocAI Senses: Chrome, Finder, Music). Choose Allow.
> - The build must say `Signing: LocAI Local Code Signing`. If it says `ad-hoc`, stop and tell me: macOS would ask again after every build.

**CI is green:** run [51625025894](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51625025894) on `f674b8e2`. All five Mac apps compiled there and all 618 test files it ran passed. 7 more files wait for the milestone grid (yours to start, not now). You can begin.

## Before you start

1. Pull `claude/stoic-wright-a45yj5` in GitHub Desktop.
2. In Terminal, in the LocAI folder, build and check the apps (3 to 5 minutes, mostly waiting):

   ```bash
   npm run tai:native-check
   ```

   Expect `PASS`, a line for LocAI Vault, and the signing line above. It saves a made-up key in your Keychain and removes it. Your own keys are not touched.
3. Restart LocAI's launcher and reload the page.

Cost: a few cents, for one long spoken answer.

## The check

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | In Chrome, open DevTools › Network, reload LocAI, and filter by `grok.com`, then by `google` | Nothing in either list. LocAI looks the same |
| 1 to 3 | Open a second Chrome **window** with any article. Go back to LocAI and ask TIA "What page do I have open?" (its switch, "Your active browser tab", must be on) | She names the article, not LocAI. If macOS asks about Chrome, you have 30 seconds to choose Allow |
| 3 to 4 | Ask TIA to play something in Music | If macOS asks, choose Allow. She waits for you instead of timing out |
| 4 to 8 | TIA › Companion › **Apple + Paid Cloud**, Sonnet 5.6 or Opus 5.6, with your Blue microphone and the Mac's speakers. Ask for a long answer ("Explain how a piano is tuned, in detail") and stay quiet | She speaks to the end without stopping herself |
| 8 to 9 | Ask again. While she speaks, say "Stop" | She stops at once |
| 9 to 10 | Turn **Zero-egress** on (TIA › Abilities › Overview) and send any message in Claude › Interact. Then turn it off | It is refused with one plain sentence. Nothing is sent or charged |

If she still stops herself, tell me the time. Her record of the conversation now says why each interruption was let through or refused.

## Know before you go on

- **Zero-egress now covers all of LocAI,** not only TIA: Interact, Projects, Roundtable, the Hub and the model lists too. A Hub job that is running when you switch it on is refused its next call.
- **Your keys are still in Chrome.** LocAI Vault is ready, but nothing uses it before session 3.
- **Your other `localhost` pages** are still read as pages. Only LocAI's own port is skipped.

## Status and links

- Report: [GATE_S1](docs/build-contract/v6.8.8.13/GATE_S1.md). Plan: [PLAN](docs/build-contract/v6.8.8.13/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Next: session 2's kickoff. Session 3 moves the keys. Before it moves a real one, it should save a made-up key, rebuild LocAI Vault, and see whether macOS asks for your password.

## Questions for Ty

1. **xAI's account page** (balance, API keys) uses `management-api.x.ai` with a key of its own. Your list for LocAI Vault leaves it out, so that key would stay in Chrome. Add it? It is one line of Swift, so it is best decided before you rebuild.
2. **Automations.** One may still open a web page when its "allow cloud" is off, as before. Refuse that too?
3. **Your paired phone.** With Zero-egress on, may TIA's replies still reach it? Today they do. It matters for v6.8.8.14.
4. From before: Grok 4.7 under Hard stop holds $3.00 a call. Keep that, or hold a likely cost? And should TIA's Claude start on Sonnet 5.6 (same price)?
