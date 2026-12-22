# TIA for iPhone: running record of decisions

Started 2026-12-22, designed against LocAI `main` at `8a6c6a45` (v6.8.8.10). This is a design, not a build. No app code exists yet.

Marks: **[T]** Ty said it. **[P]** read in LocAI's code. **[W]** read in a public source on 2026-12-22. **[S]** my proposal, waiting for Ty. **[U]** not proven.

## What Ty asked for, 12-22 [T]

1. TIA first. Generate and Interact come next.
2. Rethink everything for taps, and find the traps.
3. Use the Tailscale pairing, unless the phone can call providers itself.
4. The phone's camera and microphone become her eyes and ears.
5. No re-entering provider keys.
6. Every brain pathway she has today works.
7. Memory, sleep and dreaming persist whichever way he reaches her.
8. Both can run at once, within reason. "Less of a separate app and more of a second way for me to reach TIA."
9. Keep this record. 10. Nothing off the table. 11. A codemap for outside reviewers. 12. Save server-side, nothing on his Mac, and stop for review once the core design for TIA works.

LocAI's design rules don't apply here [T]. The app is designed from the ground up.

## Ty's rulings, 12-22, 3:28 PM [T]

He tried the first prototype on his phone and his Mac. "Your design matches what I was thinking exactly: One TIA, two bodies."

| # | Ruling | Settles |
|---|---|---|
| T1 | The phone is an **iPhone 16 Pro Max** | D10, D19. The prototype's screen is now that size, 440 by 956 points |
| T2 | **Not the $99 yet.** "TIA would really need to earn it." **Never the App Store:** "TIA is mine lol" | D27 is replaced by D33 |
| T3 | **TIA Home is a necessary step** toward turning LocAI into an app. It comes before v6.9, but not before the Hub build | D2, order: v6.8.8.11, Hub build, TIA Home, v6.9 |
| T4 | Answers from Mail, Reminders and Contacts may show on the phone. "Yes 100% necessary for a personal assistant" | D6 |
| T5 | The companion's settings use the names and options from v6.8.8.11 | D34 |
| T6 | Pressing the shutter is enough of a yes | D11 |
| T7 | He may approve spending from the phone, the way it's designed: exact terms, a hold, then Face ID | D7 |
| T8 | An approval that needs him raises a system notification | D16, D35 |
| T9 | Stop on the phone and Stop on the Mac should become independent. Today's single Stop is fine for the beta | D15 |
| T10 | LocAI staying open in Chrome all day is fine for now. Tauri, Electron or something else is **his to decide, still open** | D2 |
| T11 | Generate and Interact: "One TIA, universal composer." Start with one thing only, the provider. Whatever takes up composer or stage space grows into it organically ("bloop"). Switching provider or model brings all its changes with it, as LocAI does today | D36 to D40 |

## What the code says today [P]

| Finding | Where | What it means |
|---|---|---|
| Her whole mind runs inside the open Chrome tab: controller, router, seats, tools, dispatcher | `src/utils/tai/host.ts`, `sessionController.ts`, `TaiAppHost.tsx:268` | Close the tab and she cannot think, on any device |
| The phone page today drops off typed text and gets one finished reply. No stream, no history, no pictures, no sound | `scripts/remote/remote-tai.mjs:30-42`, `src/utils/tai/remote/remoteRelay.ts` | A real app needs a live channel |
| Provider keys sit in Chrome's localStorage; xAI's sits in a cookie. The launcher has none of them | `src/utils/providerConnections.ts:78-93`, `src/hooks/useStorage.ts:6-17` | Nothing outside that tab can use them |
| Memory, sleep, triggers, activity, errands and transcripts already live in the launcher | `scripts/tai-store/*.mjs`, `scripts/tai-standing/` | Her memory is already independent of the tab |
| Realtime voices already use short-lived tokens the launcher mints | `locai-tai-services.mjs:1279`, `locai-gemini-live-broker.mjs:30` | The phone can hold those calls without a key |
| Her Pocket voice is made as 24 kHz sound in the launcher, then handed to the Mac's speaker | `locai-pocket-service.mjs`, `locai-tai-services.mjs:866-880` | The sound could go to a phone, but no route sends it |
| A single-use, hash-checked, two-minute picture slot exists, with a way to hand in a picture | `scripts/tai-native/services.mjs:372-386` | The phone's camera can use the same slot |
| The phone only sees approvals its own messages caused | `remote-tai.mjs` `visibleTo` | An approval raised on the Mac never reaches the phone |
| The heartbeat, start brief and analyst's ideas stop when the tab closes; ideas and minutes are stored in the browser | `standing/heartbeat.ts`, `analyst/store.ts`, `scribe/minutesDelivery.ts` | "She can" depends on a tab |

## Decisions

### The shape

**D1. One TIA, two ways to reach her. [S, from T8]** The Mac is *Home*: her mind, memory, sleep, tools and keys. The phone is a second body: ears, eyes, voice, hands-on approvals, and a small travelling mind for when Home can't be reached. There is never a second memory.
*Rejected:* porting her brain to Swift. It would be 378 files to rewrite and then two TIAs that drift apart.

**D2. Her mind moves out of the Chrome tab into "TIA Home". [S, needs Ty]** A background process on the Mac, started by the launcher, runs the same TypeScript. The Chrome page and the iPhone app both become windows onto it. 52 of the 378 files mention browser-only features by a plain text search that also counts comments; the stores are already in the launcher.
This is a LocAI build of its own, and it helps the desktop too: she keeps thinking, checking in and running errands with the browser closed.
*Bridge:* the first app builds can talk to today's open tab through the same channel, so the app isn't blocked. The channel is designed so the phone can't tell which is behind it.
*Rejected:* a hidden browser window kept open for her. It works tomorrow and rots after that (house rule 21).

**D3. One live channel, "TIA Link". [S]** A WebSocket on the existing remote listener (port 8891), never the main launcher. Home sends numbered events; the phone sends intents, each with its own id. If the signal drops, the phone says the last number it saw and gets the rest. Nothing runs twice.

**D4. Tailscale stays; later it moves inside the app. [S]** First builds use the Tailscale app Ty already paired. The target is Tailscale's own TailscaleKit built into the app, so there is no VPN to switch on and Nord can stay on: iOS allows one VPN at a time. [W: libtailscale `swift/`; no ready-made binary, it must be built from source.] Risk: added app size and Go runtime memory [U].

### Keys, money, privacy

**D5. No key ever goes to the phone. [S, answers T3 and T5]** Can the iPhone call providers itself? Yes, technically. But the keys would have to live on the phone, spend would skip LocAI's ledger, and Zero-egress wouldn't govern it. So the Mac makes the calls and the phone gets the results. Ty types zero keys.
*Needs on the Mac:* keys move from Chrome into the macOS Keychain, held by the launcher. TIA Home needs that anyway.
*Exception:* Grok and Gemini Live. For speed the phone opens the voice call itself, with a single-use token Home mints. Tools still run at Home.

**D6. The phone counts as Ty's own device. [S, needs Ty]** Today Mail, Reminders, Contacts and the Shelf may not leave the Mac. Answers built from them may show on his paired phone, over his private network. They are not stored in the travel pack unless he turns that on.

**D7. Approvals are signed by the phone. [S]** Pairing makes two keys inside the iPhone's Secure Enclave: one proves the phone on every connection, one works only after Face ID and signs a yes over the exact terms. Changed terms void it. A stolen token alone approves nothing. Send, delete and spend always need Face ID; adding an event or a reminder can be a plain tap.
Any of his devices can answer any request, first answer wins.

**D8. Lost phone. [S]** Remove it on the Mac and the next contact wipes the travel pack. The phone also locks itself behind Face ID, blurs in the app switcher, and keeps nothing in iCloud backup.

### Her senses on the phone

**D9. Ears: on the phone. [S]** Apple's on-device recogniser turns speech to text on the iPhone. Only words cross the network, so it works on weak signal and no recording leaves the phone. LocAI's turn-ending rules (`Voice/BargeIn.swift`) are mostly plain Swift and can move across.

**D10. Voice: hers, made on the phone. [S, U on Ty's iPhone]** Kyutai Pocket already runs on iPhones: public tests on an iPhone 17 Pro Max report 2.5 times faster than speech one way and 7.8 times another [W: pocket-tts-coreai model card]. If Ty's phone is slower, Home sends the sound instead. She never uses another voice in place of her own [T, 12-18].

**D11. Eyes: the shutter is the yes. [S, needs Ty]** The desktop asks for a preview and a confirm. On the phone Ty is already aiming the camera, so the button says where the picture is going ("Show Private Cloud") and pressing it is the consent. One picture, one look, then it's discarded. No live video.

**D12. Hands: mostly at Home. [P, S]** iOS doesn't let any app read or press things in other apps. So typing, pressing, Mail, Music on the Mac and her browser stay at Home and run when he asks from the phone. The phone adds a few of its own: alarms and timers, directions, calling, a ready-to-send message, HomeKit later.

**D13. New sense: where he is. [S]** Only the phone knows. Asked for at the moment it matters ("Where did I park?"), never in the background in the first version.

### Living in two places

**D14. One conversation. [S]** The phone joins the thread he left on the Mac, and each message shows where it came from.

**D15. One mouth. [S]** She speaks on the device he spoke to. If she's talking on the Mac, the phone shows it with "Bring it here". Stop on the phone stops the phone's reply only; today's Stop also cuts off the Mac.

**D16. One notification. [S]** If he's active at the Mac, the phone stays quiet. If he answers on one device, the other clears.

**D17. Memory has one writer. [S, T7]** Home. Away from Home, the phone keeps a dated transcript and hands it over on reconnect; her noticer and her sleep learn from it as if he'd said it at the desk.

**D18. Sleep stays at Home. [P, S]** Phone turns already count as activity. One addition: an open voice call on the phone holds sleep off. The phone shows what she changed overnight, with Undo.

**D19. Three honest states. [S]**
- *Home:* everything works.
- *Travelling light* (internet, no Mac): Apple's private cloud, called from the phone, plus the travel pack: core memories, her note, the next seven days, the recent thread. Anything needing the Mac waits in a visible list.
- *On her own* (no signal): Apple's on-device model and the travel pack.

She says which one she's in. Needs an Apple Intelligence iPhone (15 Pro or newer) [W].

**D20. Time follows the phone. [S]** Each message carries the phone's time zone. When it differs from the Mac's, she names the place: "9:00, Chicago time."

### Reaching her without opening the app

**D21. "Hey TIA" through Apple's Vocal Shortcuts. [W, S]** iOS doesn't let an app listen in the background. Vocal Shortcuts can run a shortcut from any phrase he trains. Also: Siri ("Ask TIA…"), the Action button, a Lock Screen button, a widget, the share sheet, and a Live Activity while she's working.
*Trap:* Apple says adding even one of the new Siri "tool" intents makes an app's ordinary App Shortcuts unavailable to Siri [W: ppc.land quoting Apple]. We ship App Shortcuts and no tool intents.

### Look and feel

**D22. Altitude. [S]** She is the interface. At rest she's a planet on the bottom edge, under the thumb. She rises to talk and sets when he's reading. Up and down moves through her (Today, her, the thread). Sideways is kept for the other worlds: Generate and Interact.

**D23. Two typefaces with meaning. [S]** Her words are set in New York, Apple's serif. Everything the app says is in San Francisco. He can always tell her from the software.

**D24. Her colours are kept. [P]** The same state colours as the desktop (`horizonBus.ts:123`): red listening, violet thinking, gold speaking. State is also carried by motion, words and touch, never colour alone.

**D25. Every gesture has a button. [S]** Hold, swipe and pull are shortcuts only.

### Building and shipping it

**D26. Native SwiftUI and Metal, iOS 27 and up. [S]** One user, so no old versions to support.

**D27. Built in the cloud, installed through TestFlight. [S, needs Ty]** Needs Apple's Developer Program, $99 a year. Without it the app stops opening after 7 days and can't have notifications [W]. GitHub's Xcode 27 machines build it and send it to TestFlight, so nothing runs on his Mac and he never opens Xcode. GitHub lists $0.062 a minute for Mac machines [W, secondary source]. A TestFlight build lasts 90 days.

**D28. Same repository, own folder and own checks. [S]** `ios/` beside LocAI, so both sides share one written contract. App pushes don't start the CI Mac's lane.

**D29. Version handshake. [S]** LocAI ships almost daily. The two sides compare versions on connect. An older app loses a feature and says so; it never breaks silently.

**D30. A yes is a hold. [S]** Consequential buttons fill while held for about a second; a short press does nothing. Tested in the prototype.

**D31. The prototype is a web page. [S]** So it opens on his Mac and his iPhone with nothing to install. Her body is ported from LocAI's real code (graph, clusters, core, state timings, ring). It has no sound, microphone, camera or buzzes: a web page inside Claude can't use them.

**D32. Today's rules on paying don't change. [P, S]** LocAI refuses to press Pay on a web page and Ty does it himself. The parking moment shows the v6.9 goal, not today's behaviour.

## Open for Ty

1. Which iPhone, and which iOS? It decides D10 and D19.
2. D27: yes to the $99 a year?
3. D2: TIA Home as its own LocAI build, and where in the order?
4. D6: does your phone count as home for Mail, Reminders and Contacts?
5. D11: is pressing the shutter enough of a yes?
6. D7: may you approve spending from the phone, or only at the Mac?

## Log

- 12-22, midday: read the code (three readers plus my own), Apple's and Tailscale's current rules; decisions D1 to D29 drafted; this branch opened.
- 12-22, afternoon: prototype built, eleven moments. Every flow run with real taps and holds in Chrome: all passed after one fix (an invisible caption layer was covering the camera shutter). Checked at 320, 375, 390 and 430 points wide, night and day. Not checked: a real iPhone, Safari, or how it feels in the hand.
- 12-22, afternoon: `HOW_IT_WORKS.md`, `LINK_PROTOCOL.md` and `CODEMAP.md` written; the file and line references in the codemap checked against `8a6c6a45`. **Stopped for Ty's review.**
- Seen on the way: LocAI's v6.8.8.11 is in progress on `claude/beautiful-dijkstra-5j1qyg`. Nothing here touches it.
