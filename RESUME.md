# v6.8.8.13 session 3 is built: do the Keychain check first

> **Swift: only `LocAI Vault.app` is rebuilt.** It takes about 4 seconds and holds no macOS privacy permission, so macOS asks for none. LocAI Voice, LocAI Senses, LocAI Browser and the Shape helper are not touched.

**CI is green:** run [51663689270](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/51663689270) on `7c1daabf`. You can begin.

## First, before you move a real key (2 minutes)

This shows whether LocAI Vault can still use your keys after it is rebuilt.

1. Pull `claude/stoic-wright-a45yj5` in GitHub Desktop.
2. Quit LocAI's launcher.
3. In Terminal, in LocAI's folder, run this one line:

```bash
node scripts/tai-native/vault-proof.mjs
```

It saves a **made-up** key, rebuilds LocAI Vault, lets the new build use that key once, then removes it and puts everything back. It tells you in words what happened. It makes one call to a provider with the made-up key, which is refused; it costs nothing.

- **macOS asks for your login password:** type it and press **Always Allow**. Expect the same question once for each key after an update that changes LocAI Vault.
- **It says the new build could not use the key:** do not move your keys. Send me what it printed.

## The check (10 minutes, about 10 cents)

Start the launcher and open LocAI in Chrome.

| Minutes | Do | Expect |
|---|---|---|
| 0 to 1 | Accounts › Connections › "Move keys to Mac Keychain (LocAI Vault)": press **Check LocAI Vault** | "A made-up key was saved and removed. LocAI Vault works." |
| 1 to 4 | Keep your own copy of each key: LocAI cannot show one again. Press **Move** | Each provider reads "Keychain · ••••1234". "Not moved" says why, and that key keeps working from Chrome |
| 4 to 5 | Look for keys left in Chrome, with the line below | `[]`. A second Alibaba region's key or the free Gemini Live key, if you have one, is still named: see below |
| 5 to 6 | Send one short message each to Claude, Grok and Gemini. Open Accounts | All three answer. xAI's balance shows |
| 6 to 8 | TIA › Settings › System & Remote: "Keep going when LocAI is closed" is on. Close every LocAI tab, wait 30 seconds, and run the two lines below | `"holder":"home"`, then an answer from TIA, with no tab open |
| 8 to 9 | Open LocAI again. Click TIA's neuron, then **Close** on the Thought | Only the card closes. The neuron stays and opens it again |
| 9 to 10 | TIA with Claude as her paid model: "On example.com, find the More information link and tell me where it goes." | She asks first, then her browser window opens and she reads the page |

For minute 4, paste this in Chrome's Console (View › Developer › JavaScript Console). `[]` means no key is left:

```js
[...Object.entries(localStorage), ...document.cookie.split('; ').map(c => c.split('='))].filter(([, v]) => /\b(sk-|xai-|AIza|AQ\.)[\w-]{20,}|\b[0-9a-f]{32}\.\w{16}\b/.test(v)).map(([name]) => name)
```

For minute 6, run these in Terminal. The first says who has her (`"holder":"home"`); the second is a message to her:

```bash
curl -s http://127.0.0.1:8890/tai/home/status -H 'X-LocAI-Client: locai-app'
```

```bash
curl -s http://127.0.0.1:8890/tai/home/turn -H 'X-LocAI-Client: locai-app' -H 'Content-Type: application/json' -d '{"text":"What time is it?"}'
```

## Know before you go on

- **TIA's spending is counted, never limited,** in Mac TIA. Her paid calls are now in the Hub's Global Ledger too, past ones included, so its totals go up.
- **To undo the move:** disconnect the provider and paste its key again.
- **LocAI Vault keeps one key a provider.** A second Alibaba region's key and the free Gemini Live key stay in Chrome.
- **Once a key is in the Keychain,** one request can carry 32 MB at most: a Video Edit clip of about 24 MB. LocAI says so before sending.
- **With LocAI closed,** TIA answers in text, opens no microphone, and does nothing that needs your yes on a card. Your paid model and Projects are used only from an open window. Your phone still needs LocAI open, until session 4.
- **Web errands with Gemini** need Argon or Neon. She now says so with the other two.

## Status and links

- Report: [GATE_S3](docs/build-contract/v6.8.8.13/GATE_S3.md). Earlier: [GATE_S2](docs/build-contract/v6.8.8.13/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.13/GATE_S1.md). Plan: [PLAN](docs/build-contract/v6.8.8.13/PLAN.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Next: session 4's kickoff (the window as a view onto TIA Home; the phone's part of Zero-egress).

## Questions for Ty

None open. Your two answers of 24 December are built (xAI's account-page key) and written into the plan (Zero-egress and the phone).
