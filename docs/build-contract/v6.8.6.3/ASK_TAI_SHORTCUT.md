# Ask TAI — iPhone Shortcut, Siri, Action button and Apple Watch (Gate F setup recipe)

**Status: built and tested on Linux against the real launcher; NOT verified on your iPhone, Watch or with Siri.** Every step marked **VERIFY** depends on Apple's or Tailscale's behaviour on your devices, and its result is an owner acceptance check (STAGE3_HANDOFF.md, F.1–F.5). Action names are the iOS 18 / iOS 26 Shortcuts names as best known; if one is named differently on your phone, tell me the name you see.

## What it does

You say "Ask TAI" (Siri, the Action button, the Watch or the Shortcuts widget), speak or type a question, and hear or see TAI's short answer. The shortcut sends your words to Remote TAI's **Ask** endpoint on your Mac, over your private tailnet (Tailscale Serve, the setup you already have). TAI answers on the Mac through its normal typed path, under the same rules as the Remote TAI page:

- Only your Tailscale identity, **and** only with a paired credential, can use it. Remove it on the Mac to revoke it at once.
- Anything that needs your approval (for example, adding a calendar event) is **never approved by the shortcut**. The reply is "Waiting for your approval in TAI: …" with a link. Open the link on the iPhone (the Remote TAI page) to see the exact event and approve or decline.
- The reply is short (a few sentences). The full answer is behind the link.
- No microphone, screen or camera on the Mac is used. Nothing goes to the public internet (no Funnel).

## Before you start

1. On the Mac: **Test Lab → Native capabilities → Remote access** is **On** and "This window answers: Yes" (LocAI open on the Mac mini).
2. Your private Serve is running (you kept it: `tailscale serve status` shows `https://<your-mac>.<tailnet>.ts.net` → `http://127.0.0.1:8891`).
3. On the iPhone, the Tailscale app is **connected**. **VERIFY:** Shortcuts' "Get Contents of URL" reaches the `*.ts.net` name while Tailscale is connected (Safari already does).

## 1. Get a credential for the shortcut (once)

The shortcut gets its **own** paired credential, so you can revoke it without unpairing your phone's browser.

1. On the Mac: Remote access → **Pair a device**. Note the 8-character code.
2. On the iPhone, open your Remote TAI page (`https://<your-mac>.<tailnet>.ts.net/remote/`) → **Devices and remote access** → **Pair the Ask TAI shortcut**.
3. Enter the code. Leave the name as "Ask TAI shortcut" (or choose one) and press **Pair**.
4. The page shows the credential **once**. Press **Copy**, then **Done**. The browser does not keep it.
5. The Mac now lists "Ask TAI shortcut" under Devices.

## 2. Build the shortcut "Ask TAI"

In the Shortcuts app: **+** (new shortcut), name it **Ask TAI**, then add these actions in order.

1. **Ask for Input**. Input type: **Text**. Prompt: `What should I ask TAI?`
   (With Siri or the Watch this listens for your words; on screen you can type or tap the keyboard microphone.)
2. **Text**. Paste the credential you copied. Rename this action's output to `TAI credential` (tap the output, then **Rename**).
3. **Get Contents of URL**
   - URL: `https://<your-mac>.<tailnet>.ts.net/remote/api/ask` (your Mac's Serve name).
   - Show More → **Method: POST**.
   - **Headers:** add `Authorization` with the value `Bearer ` (with a space), followed by the **TAI credential** variable.
   - **Request Body: JSON**. Add a field: key `text`, type Text, value **Provided Input** (the output of step 1).
4. **Get Dictionary Value**. Get **Value** for key `reply` in **Contents of URL**.
5. **Show Result** with the **Dictionary Value**. Siri speaks it; on the screen it is shown.
6. Optional (iPhone only), to open approvals quickly:
   - **Get Dictionary Value**: key `status` in **Contents of URL**.
   - **If** *Dictionary Value* **is** `waiting-approval`: **Get Dictionary Value** for key `link` in Contents of URL, then **Open URLs**.
   - **End If**.

Optional, for safe retries: add a field `requestId` with any 8–64 letters, digits, `-` or `_` unique to each ask. An identical `requestId` within ten minutes returns the same turn and is never run twice.

**Never share this shortcut** (an iCloud link to it would carry the credential). If it is ever shared or the phone is lost, remove "Ask TAI shortcut" on the Mac: Remote access → Devices → Remove.

## 3. Test it (the Mac shows the ping)

Duplicate the shortcut as **Ask TAI – test**. In the copy, replace the JSON body with one field: key `ping`, type **Boolean**, value **True**. Run it.

- **Pass:** it shows "TAI here. Your Ask TAI shortcut reached your Mac." and on the Mac, Remote access shows "Ask TAI shortcut · Last test ping … from Ask TAI shortcut".
- "…but LocAI is not open there" means the request arrived but no LocAI window is answering on the Mac.
- An error page or a timeout means the phone did not reach the Mac (Tailscale not connected, or the Serve name is wrong).
- `This device is not paired` means the credential is wrong or was removed.

## 4. Run it from Siri, the Action button, the Watch and widgets

- **Siri (iPhone):** "Hey Siri, Ask TAI". Siri asks "What should I ask TAI?", then speaks the reply. **VERIFY:** that Siri runs it while the iPhone is locked. If Siri asks you to unlock, that is iOS's rule for this action.
- **Action button** (iPhone 15 Pro and later): Settings → **Action Button** → swipe to **Shortcut** → choose **Ask TAI**.
- **Apple Watch:** in Shortcuts on the iPhone, open Ask TAI → info (ⓘ) → turn on **Show on Apple Watch**. Run it from the Shortcuts app on the Watch, a complication, or "Hey Siri, Ask TAI" on the Watch.
  - **VERIFY (most uncertain):** a Watch-run "Get Contents of URL" reaches your tailnet. This is expected to work when the Watch is connected through your iPhone (which runs Tailscale). It is **not expected to work** on the Watch's own Wi-Fi or cellular away from the iPhone, because the Watch does not run Tailscale. If it fails on the Watch, report what it says. LocAI cannot change that.
- **Widgets:** add a Shortcuts widget to the Home Screen and choose Ask TAI.

## Replies you may see

| `status` | Reply (spoken) | What it means |
|---|---|---|
| `answered` | TAI's first sentences, plus "(The full answer is in the link.)" when cut | Done |
| `waiting-approval` | "Waiting for your approval in TAI: <action>. Open the link to approve or decline." | Nothing has happened yet. Open the link on the iPhone. |
| `working` | "TAI is still working on it. Open the link for the full answer." | Took longer than ~25 s; the answer appears behind the link |
| `mac-offline` | "LocAI is not open on your Mac…" | Open LocAI on the Mac |
| `busy` / `rate` | "TAI is still working on earlier messages." / "Too many Ask TAI requests…" | Wait a moment |
| `refused` / `failed` | The reason | TAI did not or could not do it |

## What was and wasn't verified

- **Verified here (Linux, real launcher, fixture TAI):** the endpoint's identity, credential, revocation, rate limit, replay key, short reply, link, pending-approval behaviour (an Ask TAI calendar request waits for approval on the Remote TAI page and is never approved by the shortcut), and the ping shown to the Mac. See `tests/live-session/v6863-ask-tai.ts`.
- **Not verified (owner checks):** that Shortcuts reaches the tailnet; header and JSON handling in your Shortcuts version; Siri when locked; the Action button; the Watch path; widgets.
