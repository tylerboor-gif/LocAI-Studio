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

**12-22, 6:07 PM [T].** After round two and a second opinion:

| # | Ruling | Settles |
|---|---|---|
| T12 | The free Home Screen app comes right after TIA Home. "Yes good with the sequencing" | D33 |
| T13 | The Hub build carries all three asks: review cards, one "needs Ty" event with real notifications, and the model-name list out of `hub.ts` | D35, D42, D45 |
| T14 | The Watch may settle small things. Spending, sending and deleting still need his face | D44 |
| T15 | He agrees with my take on the second opinion, and asked to see calm mode and quick seats | D47 to D54 |
| T16 | 12-23: "Agree with keeping calm mode and quick seats and starting with the bounce on as default" | D47, D48 |
| T17 | 12-23: "Let's make sure the sound over tailscale doesn't mess with my ability to use the continuity mic on the iPhone as a mic while I use TIA on the mac" | D56 |
| T18 | 12-23, Roundtable: his guess is one Interact page with an option that adds more people to the thread, not required. "Options grow and recede based on selections. Bloops." If there's a better layout, mock that up instead | D57 to D60 |
| T19 | 12-23, Gallery: opens on the time-spine timeline, with a Randomize toggle. Only a Redo button, on the entry or once it's open, that sends a picture (no project files or other saved things yet) to the Generate stage with its prompt | D61 to D63 |
| T20 | 12-23: her brains need their settings on the phone (temperature, effort, thinking, tools) | D64 |
| T21 | 12-23, a phone First Light: "a shorter and more targeted TIA-Centric adaptation, maybe 15-20 seconds of play time so connections have time to be established in the background" | D65, D66 |
| T22 | 12-23: v6.8.8.12 (Hub) is closing, v6.8.8.13 is TIA Home. "We'll look to start connecting this when .13 lands" | D45 |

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

**D22. Altitude. [S]** She is the interface. At rest she's a planet on the bottom edge, under the thumb. She rises to talk and sets when he's reading. Up and down moves through her (Today, her, the thread). Sideways turns her to face the other worlds: Generate and Interact (D36).

**D23. Two typefaces with meaning. [S]** Her words are set in New York, Apple's serif. Everything the app says is in San Francisco. He can always tell her from the software.

**D24. Her colours are kept. [P]** The same state colours as the desktop (`horizonBus.ts:123`): red listening, violet thinking, gold speaking. State is also carried by motion, words and touch, never colour alone.

**D25. Every gesture has a button. [S]** Hold, swipe and pull are shortcuts only.

### Building and shipping it

**D26. Native SwiftUI and Metal, iOS 27 and up. [S]** One user, so no old versions to support.

**D27. Built in the cloud, installed through TestFlight. [S; deferred by T2, see D33]** Needs Apple's Developer Program, $99 a year. Without it the app stops opening after 7 days and can't have notifications [W]. GitHub's Xcode 27 machines build it and send it to TestFlight, so nothing runs on his Mac and he never opens Xcode. GitHub lists $0.062 a minute for Mac machines [W, secondary source]. A TestFlight build lasts 90 days.

**D28. Same repository, own folder and own checks. [S]** `ios/` beside LocAI, so both sides share one written contract. App pushes don't start the CI Mac's lane.

**D29. Version handshake. [S]** LocAI ships almost daily. The two sides compare versions on connect. An older app loses a feature and says so; it never breaks silently.

**D30. A yes is a hold. [S]** Consequential buttons fill while held for about a second; a short press does nothing. Tested in the prototype.

**D31. The prototype is a web page. [S]** So it opens on his Mac and his iPhone with nothing to install. Her body is ported from LocAI's real code (graph, clusters, core, state timings, ring). It has no sound, microphone, camera or buzzes: a web page inside Claude can't use them.

**D32. Today's rules on paying don't change. [P, S]** LocAI refuses to press Pay on a web page and Ty does it himself. The parking moment shows the v6.9 goal, not today's behaviour.

### Round two, 12-22

**D33. Free first: "TIA in your pocket", a Home Screen app. [T12]** The Mac serves the phone app over the Tailscale address he already uses, and he adds it to the Home Screen from Safari. $0, no Apple account, no App Store, no 7-day expiry. It gets notifications on the Lock Screen and the Watch, the microphone and the camera [W]. The prototype already runs this way, so its look carries over.
*What it can't do [W]:* keep listening or talking once the screen locks, buzz, use the Action or Camera Control buttons, show live progress on the Lock Screen, or think without the Mac.
*When she's earned it:* the $99 app replaces the shell only. Everything built on the Mac (TIA Home, the Link, files, the review card, the composer contract) is kept. The phone's screens are rewritten in Swift.
*The $99 never means the App Store.* TestFlight installs it privately for him.
*To prove first [U]:* a Face ID yes through a passkey on a `ts.net` address inside a Home Screen app. Apple documents Face ID for web sign-in; I found nothing that confirms this exact combination, and one developer reports trouble. **Plan on spending staying on the Mac until the native app** (changed after the second opinion: another project reports passkeys failing from a Home Screen app). A short test on his phone could still win it back.
*Rejected:* free signing from Xcode (dies every 7 days, no notifications) and re-signing tools (the same limits, plus a helper running on his Mac).

**D34. One set of settings, v6.8.8.11's names. [T5, P]** Overview, Permissions & Sources, Hands & Guardrails, Automations & Retention, with the same masters, sources and three answers per source, and the same brain cards. The phone edits the Mac's copy. A fifth room, "This iPhone", holds only what the phone alone needs.

**D35. One "needs Ty" event, every device. [S, from T8]** Today each part of LocAI announces itself differently. In the code I found native notices for timers, due-soon, finished jobs and a few others (`standing/speakUp.ts:14`), but **none for a waiting approval, a Hub job he started himself, or a Hub decision**. No notice has buttons, and clicking one opens Today, not the thing. So: one event with what it is, how urgent, and a link straight to it. The Mac, the phone and the Watch all show it, and answering anywhere clears it everywhere. This belongs in the Hub build, because the Mac needs it too.

**D36. The composer is one living body. [T11, S]** Black inside with a lit edge, like LocAI's composer void. The bar, the controls, the open panel and the pictures on the stage are soft shapes that melt together, so a control buds out of the composer, and opening one makes the composer swell while the stage gives up the room. In Swift it's our own small Metal shader, `VoidEdge.metal` (D52).
*Kept usable:* targets of 42 to 44 points, every label in words, nothing hidden behind a gesture, and with Reduce Motion on, everything jumps into place.

**D37. The Mac describes the composer; the phone draws it. [S]** The phone holds no list of models. Home sends the "composer contract": providers, models, controls, values, defaults, prices. Add a model to LocAI and it's on the phone the same minute, with no app update.
*Proved in part:* the prototype's Interact controls and every price were exported from LocAI's own tables by a script (`spikes/export-composer-data.mjs`), not typed in. The Generate controls live inside LocAI's page components today, so I copied those by hand. The build should move them into tables.

**D38. Who first, then everything. [T11]** Entering a world shows one question and the providers, nothing else. Picking one grows its composer. Switching model drops what the new one lacks and grows what it has, and a value it can't take falls back to that model's default.

**D39. No list of modes. [S]** LocAI's desktop has 10 Grok modes in a menu. On the phone, the mode is whatever is in the composer: nothing is Text → Image, a picture makes it an edit, a picture with a video model is Image → Video. LocAI's name for it still shows at the top.

**D40. She drives the same composer. [S]** Hold her edge in either world and speak. Controls move while he's still talking, she says the price, and she waits for his go. There's no second, voice-only way of doing it.

**D41. Files: preview first, then the file. [S]** She finds it by name in folders he's allowed. Page one arrives as a small picture at once; the file follows over the private link and opens in the iPhone's own viewer. It stays in memory unless he presses Keep. If he asks about it, she reads it at Home and marks the line on the phone.
*Needs:* a route on the phone's listener that hands out single-use tickets, never file paths. LocAI can already read file bytes, up to 25 MB, but only to itself (`locai-doc-service.mjs:234`). Spotlight may find files LocAI isn't allowed to open; those need his yes.

**D42. Reviewing a Hub job: run it, don't picture it. [S]** The Hub packs each finished job into a **review card**: her one-line verdict, the result, what the checks found, who worked on it, what it cost, and the buttons he may press, tied to that exact revision.

| The job made | What the phone shows |
|---|---|
| A web page or app | The real thing, running. LocAI already packs these into one sealed file with no network access (`interactiveArtifact.ts:157`) |
| A document | The document, in the iPhone's viewer |
| A code change | What changed in plain words, the checks, then the changed lines. "Open draft PR" stays on the Mac: it needs a Mac dialog today |
| An answer | The answer |

"Request revision" is spoken. Accept is signed for that revision, so it can't approve a newer one. Buttons keep LocAI's words.
*Limit until the Hub leaves Chrome:* jobs and their files live in the LocAI tab, so the tab must be open to accept or revise. The last review card can still be shown.
*Later:* the checker could save a few pictures or a short clip as it tests. Nothing records any today.

**D43. Seeing the Mac: a stopgap, one window at a time. [S]** Yes, Moonlight and Sunshine over Tailscale would cover the gap today. Sunshine lists macOS 14.2 and up and ships an Apple silicon version [W]; one user reported a rough install on macOS last year [W]. But a whole desktop on a phone is too small to judge work on, so it's the way in when nothing else will do, not how he reviews. Later she can send one window, sharp.

**D44. The Watch settles small things. [T14]** A reminder, an event, a timer: yes, with a double tap. Spending, sending and deleting go to the phone for his face. Double tap is the only hand gesture Apple lets an app answer [W].

**D45. TIA Home is measured. [P]** Her mind starts and takes a turn with no browser. About one LocAI build of five or six sessions. See `TIA_HOME.md`.

**D46. Vocal Shortcuts works on the Mac too. [W]** Apple silicon, System Settings, Accessibility, Speech. The Mac already hears "Hey TIA" while LocAI is open, so its use there is waking LocAI when it isn't.

### After the second opinion, 12-22 evening

Another model reviewed the pack. I checked each point against LocAI's code and current docs. Seven were already in the design. These are the ones that changed it, plus two that neither of us had.

**D47. Quick seats. [S, mocked up for T15]** The provider question still comes first and nothing on it moved. The pool at the bottom, nearest his thumb, now holds two seats: the last one he used and one he pinned. A seat is a model with its settings, so one tap brings back "Imagine Image 2.0, four images, 9:16". He pins from the model panel. The Mac checks an old seat against today's contract, so it can't ask for something a model has lost. *With no history, the pool says "Pick one to start", as before.*

**D48. Calm. [S, mocked up for T15]** One switch, in This iPhone. The same design without the bounce, the shimmer or the bloops, and controls arrive together. It isn't a second look: every shape and place is the same, so nothing has to be relearned. iOS's Reduce Motion still goes further and removes the movement itself. *Idea for later:* after a few weeks she offers it once, and never again if he says no.

**D49. Keys sit behind a signed helper. [S]** macOS ties a saved key to the exact program that saved it. Node is replaced by every update, so it would ask for his password again and again [W]. LocAI's Swift helpers can carry one stable signature, "LocAI Local Code Signing" (`scripts/tai-native/build.mjs:20`), so a helper holds the keys. Two rules: the keys don't move until that signature is in place on his Mac, and the helper answers only TIA Home, or any program on the Mac could ask it for them.

**D50. TIA Home keeps the Mac awake. [P, S]** Nothing in LocAI does that today. If the Mac goes to sleep, she's unreachable, and her overnight dreaming stops too. Home asks macOS not to sleep while it runs on wall power. The screen may still go dark.

**D51. A quiet line is a dead line. [S]** Moving from Wi-Fi to cellular can leave a connection that looks open and carries nothing. Both sides send a small "still there" message; if none comes back in time, the phone reconnects and resumes where it left off. The timings come from testing on his phone, not from a guess.

**D52. Our own black. [S, changes D36]** Apple's standard glass is made to blur and relight what's behind it [W]. The composer is meant to be a void. So the shape and edge are ours, in Metal, and Apple's glass isn't used for it.

**D53. The request waits; the signing doesn't. [S]** The reviewer wanted approvals to expire in two or three minutes. That's too short for a phone in a pocket. So a request can wait for hours. When he opens it, Home checks the terms again and issues a fresh challenge that lasts two minutes, and that's what he signs. The words on the sheet are written by the phone from the real fields, and signed along with them. **Never a sentence a model wrote.**

**D54. A Hub preview gets its own sealed address. [P, S, changes D42]** My first design loaded the finished app inside the phone's page as text. A page that's properly locked down passes its lock on to anything loaded that way, so the app wouldn't run. I reproduced it in Chrome. What works: Home serves the app from a single-use address with a header that seals it off from everything else, including the phone's credentials. Not yet tried in Safari.

**D55. Her ears depend on where he is. [P, S]** This corrects something I told Ty. His voice already travels from the iPhone to the Mac today, through Apple's Continuity.

| Where | Who does the listening | What travels |
|---|---|---|
| Near the Mac, today | The Mac. The iPhone is only its microphone | Sound, directly. Within 10 metres [W], and with a Mac that has no camera of its own, the phone sits still and locked [W] |
| Anywhere, in the free app | The Mac. The page records and sends sound over Tailscale | Sound |
| Anywhere, in the $99 app | The phone | Words only |

Continuity can't follow him out of the house, and the phone page that can (`scripts/remote/`) carries text only. So the free app needs one new doorway for sound. It's a modest job, because all sound already enters her recogniser in one place (`Voice/VoiceModule.swift:1109`), so the ending rules, the interrupting and the vocabulary all stay the same.
*Prove early [U]:* recording in Home Screen apps has open bug reports on recent iOS. Test it on his phone before building on it. If it's unreliable, he uses the keyboard's own dictation key until the native app.
*Why words are still better in the native app:* not privacy, since either way it only goes to his Mac. It's a weak signal: a few words get through where sound breaks up.

### Round three, 12-23

**D56. One pair of ears. [S, from T17]** At any moment one device listens for her, and Home knows which. The words "sound over Tailscale" sound like something always running. It isn't: it exists only while he's talking inside the phone app.
Three facts shape it. [W: Apple] Opening the iPhone and swiping up already pauses Continuity, and locking it again resumes it, so the phone can't be in his hand and be the Mac's microphone at once. [W: Apple] Tapping Disconnect on the phone is different: the iPhone vanishes from the Mac's list until he plugs in a cable. [P] LocAI reads a paused iPhone microphone as lost and either restarts or falls back to another one (`Voice/InputChoice.swift:168`), and a Mac mini has no other one.
1. The phone app never opens the microphone until he starts talking in it, and lets go the moment he stops. Opening the app, reading, making pictures: the microphone stays shut.
2. His phone's sound goes to Home as its own stream. It never shows up as a microphone on the Mac, and Home never changes which microphone the Mac, LocAI or any other app is using.
3. Before the phone listens, it asks Home. If the Mac is already listening, or a call on the Mac is using this iPhone's microphone, the phone says so and does nothing until he taps "Talk here instead".
4. While the phone has her ears, Home holds the Mac's microphone choice exactly as it was, and treats the paused iPhone as resting, not lost.
5. When he's done, or the phone goes quiet for five seconds, the ears go back to the Mac on their own. Lock the phone and put it down, and Continuity is the Mac's microphone again.
6. She speaks where she's listening, so she never talks into her own ear. The Mac ignores "Hey TIA" while the phone has her, except for "stop".
*Check on his hardware [U]:* six cases, listed in `LINK_PROTOCOL.md`.

**D57. The Roundtable is the middle drop. [S, from T18]** He guessed right: it's the Interact page with more people in it, not a second place. The provider question becomes three by three, with Roundtable in the centre and the eight around it. Tap the centre and the eight form a ring; the ones he taps slide in and melt into it. A chat with one person grows a "+ Someone" bud that leads to the same ring.
*New work:* I found no way to hand an Interact chat to a Roundtable today. Projects have one (`ProjectWorkspace.tsx`, "Send to Roundtable").

**D58. The rim: one bead each, one open at a time. [S]** Counted from LocAI's own tables, a table of eight has 46 settings and 27 tool switches. Listing them is what makes the desktop hard to shrink. So whoever has settings of their own is a bead on the composer's edge: each seat, and the room. Touch a bead and its controls grow; every other bead shrinks to a dot. Touch it again and they go back in.
Two shortcuts carry most of the work. Leave a setting open and touch another bead, and that same setting moves across to the next person. "Copy to all" gives the open value to every seat that can take it, and names the ones that can't. (12-23: it said "Everyone" and showed even when nobody else had the setting; Ty caught it. Now it says how many it reaches, appears only when it would change something, and turns into "Copied".)

**D59. The room asks for what it needs. [S]** LocAI's rule is that a preset may state what it needs but never arrange it (`src/utils/roundtable.ts`, `StancePreset`). So "Editorial review + launch" grows an amber bud, "Needs a Producer", and it goes away once he's picked one. All eight presets, with LocAI's names and descriptions.
*On the phone:* model, thinking, temperature, tools and core memories per seat; behaviour, turns each, spend target with Advisory or Hard Stop, Producer, history, files, table brief, tool continuations, LocAI Source, propose edits and unknown prices for the room. *Left on the Mac:* writing your own preset, editorial lens assignments, code-execution destinations, MCP servers, the file log, and freezing a self-build contract.

**D60. Reading a table on a phone. [S]** Eight long answers is the harder half of this. Whoever has the floor is open; when they finish, they fold to two lines. Tap to open one again. When the floor comes back there are three buds: Sum it up (she reads the whole table and says it in a breath), Another turn, and Send to Hub, which shows LocAI's own brief (what you want, how you'll know, what's still open).
A table can be pinned like a quick seat: everyone, their settings and the room, back in one tap. Or he says it: "Get Claude, GPT and Gemini round the table. Devil's advocate, two turns each, hard stop at a dollar."

**D61. The Gallery opens on time. [T19, P]** Days, newest first, and the time spine down the right edge, under the thumb. Its bead stretches to show the date while he pulls it. Randomize behaves exactly as v6.8.8.10 built it (`src/utils/galleryShuffle.ts`): a new shuffle on every press, and pictures made since the last one wait at the top. It sits behind Generate: the last picture he made is a small button beside the title, like the camera app's.

**D62. Redo is the only button. [T19, S]** It's on the open picture. Holding a picture on the wall buds the same button straight out of it, so the wall isn't covered in buttons. The picture lands on the Generate stage with its prompt, model and shape, as if he'd just made it. Nothing is sent. Change something, press send to make it again, or tap the picture for Make it move and Change it, so everything else is one step on. Pictures only for now; clips play and say so.
*If the model has since been retired:* Home answers with the closest one it still has and says which. The phone never guesses.

**D63. No filters. She's the filter. [S]** LocAI's Gallery has search, dates, providers, modes, collections and stars. On the phone he says "just the boats" and the rest of the wall steps aside. LocAI's own search already matches the words of a prompt by meaning, with a small model on the Mac (`src/utils/embeddings.ts`, local by default). It knows what he asked for, not what's in the picture; looking at the pictures themselves would be new.
*The lock carries over:* if the Gallery has its PIN on the Mac, the phone asks for his face, and Home sends nothing before that.

**D64. A brain's settings grow from the brain. [T20, P]** They were missing. I'd drawn the cards and not what's inside them. Each card now grows what LocAI really offers for it, with its names, ranges and defaults (`src/utils/tai/modelConfig.ts`, `src/utils/tai/brains/paidChoice.ts`). A pair of brains gets a bead each, deep one first. Changes are the Mac's own saved settings, and each says when it takes effect: her next reply, or her next session.

| Brain | Settings |
|---|---|
| Apple on-device | Temperature, maximum response tokens, content guardrails |
| Qwen 3.5 4B, Gemma 4 E4B | Temperature, Top-P, Top-K, maximum output tokens. Each keeps its own |
| Apple + Private Cloud | Apple's on-device ones. Apple sets its cloud's own |
| Apple + Paid Cloud | Claude or Gemini, model, effort or thinking, output, that model's own tools, Fast mode where it exists |
| Gemini Live | Model, thinking level (Live 1 only), when speech starts and ends, silence, padding |
| Grok Realtime, Notes only | None. LocAI offers none for them |
| MacGPT | One sharing switch, in LocAI's own card. Not drawn yet |

Her own tools aren't a brain's setting. They're the same whoever's thinking, and live in Abilities. Every brain has a "Her tools" bud that goes there.

**D65. First Light on the phone is hers, and it's true. [T21, S]** The desktop film is a tour of LocAI's worlds. The phone doesn't have those worlds, so it tells the one story it does have: she comes from home to your hand. Seventeen and a half seconds, drawn and played in code, ending in her real body (`tia.js`), at her real place on the resting screen.

| Seconds | What you see | What's really happening |
|---|---|---|
| 0 to 3 | One star, then the sky switches on around it | Looking for the Mac |
| 3 to 6 | A line of light leaves it and reaches you, and you ride it in | The Mac answered, the phone proves it's his |
| 6 to 10 | A molten heart. Three beats. Every star is dragged into orbit | Her mind says hello, his day arrives |
| 10 to 12 | A horizon closes past you, down to a point. Silence | |
| 12.3 | One flash, and she springs open. Five notes run through her net in five colours | |
| 15 | A drop falls from her and becomes the two buttons. "Welcome back, boss." | |

If a step is slow the film waits inside that act: more stars, another heartbeat. If the Mac can't be reached, no fanfare: she comes up pale and says so. It keeps the desktop film's rules: code only, no stand-in voice, and the drop waits 2.7 seconds for the last chord.
*Not in it yet:* her voice. The line is shown, not spoken, until his recording of her is added.

**D66. When it plays. [S, for Ty]** I expect the connection to take a second or two, not seventeen, though that's unmeasured until .13. A film on every open would be in his way within days. Default: the first open of the day, and after pairing. Other opens go straight to her. A tap hurries it: she's on screen about four seconds later. Calm and Reduce Motion get three quiet seconds with no flash.

**D67. What works the day v6.8.8.13 lands. [P]** TIA Home moves her mind out of Chrome. It doesn't move LocAI's worlds. So talking, typing, memory, approvals, Today, her brains and their settings can work with Chrome closed. Generate, Interact, the Roundtable and the Gallery work while LocAI is open in Chrome, because their work and storage live in that page (`src/utils/idb.ts`; the Roundtable's entire run is one function inside its screen, `RoundtableWorkspace.tsx:546`). Home passes the request to the page. He keeps LocAI open all day (T10), so that's fine to start with, and the phone says so plainly when it isn't open.
*The one real piece of LocAI work:* lift the Roundtable's run out of its screen into its own runner. The phone, TIA and the packaged app all need that. My default: after .13, before the phone's Roundtable.

## Asks for the Hub build [T13: yes to all three]

Three things there pay for themselves twice, on the Mac now and the phone later:
1. The review card (D42), as one record per finished job.
2. One "needs Ty" event (D35), with a real notification that opens the right place.
3. The model-name list moved out of `hub.ts`, so her mind stops dragging the whole Hub along (`TIA_HOME.md`).

**12-23: all three are in the v6.8.8.12 branch [P],** read at `6cb878fd`: `src/utils/hubReviewCard.ts`, `src/utils/needsTy.ts`, `src/utils/modelNames.ts`. Its own report says her mind went from 530 modules to 444 (`docs/build-contract/v6.8.8.12/GATE_S1.md`). TIA Home in v6.8.8.13 starts from there.

## Open for Ty

1. **First Light:** once a day and after pairing (D66), or every open?
2. **Her voice in First Light:** attach `tia-welcome.wav` and it goes in.
3. **Tauri, Electron or something else?** My default: decide after TIA Home, when it's cheap to change.

## Log

- 12-22, midday: read the code (three readers plus my own), Apple's and Tailscale's current rules; decisions D1 to D29 drafted; this branch opened.
- 12-22, afternoon: prototype built, eleven moments. Every flow run with real taps and holds in Chrome: all passed after one fix (an invisible caption layer was covering the camera shutter). Checked at 320, 375, 390 and 430 points wide, night and day. Not checked: a real iPhone, Safari, or how it feels in the hand.
- 12-22, afternoon: `HOW_IT_WORKS.md`, `LINK_PROTOCOL.md` and `CODEMAP.md` written; the file and line references in the codemap checked against `8a6c6a45`. **Stopped for Ty's review.**
- Seen on the way: LocAI's v6.8.8.11 is in progress on `claude/beautiful-dijkstra-5j1qyg`. Nothing here touches it.
- 12-22, evening: Ty's eleven rulings recorded. Her mind packed and started outside a browser (`TIA_HOME.md`). Generate and Interact designed and built into the prototype, with eight new moments; the settings now use v6.8.8.11's names, read from its branch at `06328105`.
- 12-22, evening, tests: every model and control in both worlds checked at four screen sizes (41 models, 131 open panels), plus every new flow and every first-round flow, by real taps, holds and swipes in Chrome. Scripts in `tests/`. Not checked by me: Safari, a real iPhone, the sound, or how it feels in the hand. **Stopped for Ty's review.**
- 12-22, night: Ty found a broken panel ("Bring something in"): a style meant for the Hub screen had leaked into it, and my tests had never opened that panel. Fixed, and `tests/third_round.py` now opens every screen and panel at four sizes and looks for anything that collides, spills or is cut off (247 each). Putting the bug back makes it fail. v6.8.8.11 closed the same evening (PR #130); its last sessions moved Vision Preferences into Permissions, and the prototype follows.
- 12-23, evening: Ty's rulings T16 to T22 recorded. Read the v6.8.8.12 branch at `6cb878fd`; all three asks for the Hub build are in it. Built the Roundtable, the Gallery, her brains' settings, First Light and the microphone rule into the prototype: seven new moments, twenty-six in all.
- 12-23, evening, tests: `tests/fourth_round.py`, 30 of 30: 190 looks at the new screens and panels at each of four sizes, and 26 flows by taps, holds and drags. The three older suites pass again after two of them were brought up to date (a folded section, the moment count). The new checks found and I fixed: panels taller than their room on small phones, a price touching a button, Grok's dot vanishing in daylight. Not checked by me: Safari, a real iPhone, any of the sound, or First Light at full speed (the test machine has no graphics chip). **Stopped for Ty's review.**
- 12-23, 8 PM: Ty asked what the "Everyone" pill meant. It worked but looked dead, and it showed for settings nobody else had. Now "Copy to all" or "Copy to 6", only when it would change something, then "Copied". Found on the way and fixed: sliders let go after the first step of a real drag, since round two, because the panel was rebuilt under the finger; my tests had set values without dragging. On wide windows the chat text now lines up with the composer. All four suites pass again: 22, 25, 13 and 31 checks, now with a real drag among them.
