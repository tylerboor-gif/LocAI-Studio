# TIA for iPhone: how it works

Plain English, for Ty and anyone he asks for a second opinion. Tap through the design first: https://claude.ai/artifact/GxuFgyN4MgyogWHD7egG86 (private to Ty until he shares it).

**Status: a design, round three.** There is no app yet. The prototype is a web page that has been tried on an iPhone 16 Pro Max.

## The idea in one paragraph

There is one TIA. She lives on your Mac: her mind, memory, sleep, tools and your keys. The iPhone is a second body for her, with its own ears, eyes and voice. When you talk to the phone, the phone hears you, the Mac thinks, and the phone answers in her voice. When the Mac can't be reached, the phone can think a little by itself and catches her up later.

## What happens when you talk to her

1. **The phone hears you.** In the $99 app, Apple's speech recogniser runs on the phone and turns your voice into words. In the free app, the phone records and your Mac does the listening, much as it does today when you use the iPhone as its microphone.
2. **The words go home.** They travel over your private Tailscale network. A few words get through on a weak signal. Sound, in the free app, needs a better one.
3. **The Mac thinks.** The same routing and the same brains as today: Apple's model, the private cloud, Cloud Pro, Qwen, Gemma, Claude or Gemini on your keys.
4. **The answer streams back** sentence by sentence, with where it came from.
5. **The phone speaks it** in her own Pocket voice, made on the phone.
6. **You can cut in.** The phone hears you, stops her at once, and tells the Mac how much you actually heard.

## Your questions

**Can my iPhone make API calls itself?** Yes, it could. I don't think it should. The keys would have to live on the phone, the spending would skip LocAI's ledger, and Zero-egress couldn't stop it. The Mac makes the calls and the phone shows the results. The one exception is Grok and Gemini Live, where the phone opens the voice call itself for speed, using a single-use pass the Mac hands it.

**Do I have to re-enter my keys?** No. You type none. But they do need to move: today they sit inside Chrome, where only the LocAI tab can read them. They should live in your Mac's Keychain, so she can use them with the browser closed.

**What about her Mac senses?** iPhone apps aren't allowed to read or press things in other apps, so there's no Accessibility ladder there. Her hands stay on the Mac, and you can send them to work from the phone. The phone adds a camera, a microphone, and one new sense: where you are.

**Do memory, sleep and dreaming carry over?** Yes, because they never move. They stay on the Mac. What you tell her while away is handed over when you're back, and she learns from it that night.

**Can both run at once?** Yes. One conversation, two windows. She speaks in one place at a time. A 16 GB Mac holds one local model at a time, so two requests to Qwen take turns, and she says so.

**Does LocAI need to be running?** Yes, for almost everything. That's the biggest finding, next.

## Round two: your questions

**Can the Mac hear a trained phrase too?** Yes. Vocal Shortcuts works on any Apple silicon Mac: System Settings, Accessibility, Speech, Vocal Shortcuts. You say the phrase three times and it runs a shortcut. The Mac already hears "Hey TIA" while LocAI is open, so its best job there is opening LocAI when it isn't.

**Any way onto the phone without the $99?** Yes, and it's a good one: a Home Screen app, served by your own Mac over Tailscale. You open a link in Safari once and add it to your Home Screen. Free, private, no App Store. You get talking, typing, the camera, notifications on your Lock Screen and Watch, Generate, Interact, files and Hub review.

| | Free Home Screen app | The $99 app |
|---|---|---|
| Talk, type, show, approve | Yes, while the screen is on | Yes, and with the screen locked |
| Notifications | Yes | Yes, with live progress |
| "Hey TIA", Action button, Camera Control | No, or by a workaround | Yes |
| Her voice | Made on the Mac, played on the phone | Made on the phone |
| Her ears | The phone records, the Mac listens | The phone listens |
| Approve spending | On the Mac, unless a test proves Face ID works | Yes, with Face ID |
| Without the Mac | No | Travelling light, or on her own |
| Buzzes | No | Yes |
| Watch | Notifications only | Her own Watch app |

She earns the $99 by you using the free one and hitting its walls. And paying never puts her on the App Store: Apple's TestFlight installs her on your phone alone.

**How big is moving her into the background?** About one LocAI build, five or six sessions. I packed up her mind and started it with no browser: it woke in 0.36 seconds and took a turn. Her heartbeat isn't a background process today, only a timer in the tab. The detail is in `TIA_HOME.md`.

**What does Apple give us on iPhone and Watch?** `APPLE_FRAMEWORKS.md` has the list. The best new senses are the depth sensor (she can measure a room), Camera Control (press to show her something), and location. On the Watch, the double tap is the only hand gesture Apple lets an app own.

**How does she hand me a file?** Preview first. Page one arrives as a small picture at once, then the real file streams in behind it over your private network and opens in the iPhone's own viewer. She can mark the line she's quoting. Nothing stays on the phone unless you press Keep.

**How do I review a Hub job?** You run it. A finished web job already packs down to one sealed file, so your phone can use the real thing, not look at a picture of it. Documents open as documents. Code shows what changed in words first. You say what's wrong out loud, and your Accept counts for that exact version only.

**Would a desktop view do for now?** Yes, as a stopgap, and Moonlight with Sunshine over Tailscale is the right kind of tool. It's fine for reaching in and pressing something. It's poor for judging work, because a whole desktop on a phone is tiny.

## Generate and Interact

One composer, everywhere. It starts with one question: who?

1. **Pick someone.** The others are pulled back in, and that provider's real controls bud out of the composer.
2. **Tap a control.** The composer swells to hold it. The stage gives up the room, then takes it back.
3. **Watch the stage.** Change the shape and the frame changes with it. Ask for four pictures and one frame divides into four, like a cell.
4. **Switch model.** Controls it lacks go back in. New ones grow. A setting it can't take goes to its default.
5. **Use what you made.** "Make it move" drops the picture into the composer, and the composer becomes a video composer. If that provider has no video model, she asks who should do it.
6. **Come back to a seat.** The pool at the bottom remembers your last model and one you pinned, settings and all. One tap.
7. **Or just tell her.** Hold her edge and speak. She moves the same controls while you talk, tells you the price, and waits for your go.

When the bounce stops being fun, turn on Calm. Same design, no overshoot, no sound.

The phone keeps no list of models. Your Mac sends it, so a model you add to LocAI is on your phone the same minute.

## The Roundtable

It's in the middle of the same question. Tap it, tap who you want in, and they melt into the table. Sit down, and everyone is a bead on the composer's edge.

- **Touch a bead** and that person's settings grow. Everyone else shrinks to a dot.
- **Leave a setting open and touch the next bead.** The same setting moves across, so you can walk "thinking" round the whole table.
- **Copy to all** (or "Copy to 4") gives everyone else the same value. It's only there when someone else can take it, it turns into "Copied", and it names anyone who can't.
- **The ring of dots** is the room: how they behave, turns each, the spend target, who the Producer is.
- **When they talk,** whoever has the floor is open and the rest fold to two lines. After that: Sum it up, Another turn, or Send to Hub.
- **Pin a table** and it comes back in one tap. Or say the whole thing out loud and she sets it.

## The Gallery

Tap the little picture beside "Generate". It opens on the timeline, with the time spine on the right: pull the bead to fly back. Randomize shuffles on every press. Open a picture and there's one button, Redo, which puts it back on the Generate stage with its words, model and shape. Or hold a picture on the wall and Redo buds out of it. Want something specific? Ask her.

## Her brains' settings

Pick a brain and its own settings bud at the bottom of the same screen. A pair of brains gets a bead each. Only what LocAI really offers for that brain is there; Grok Realtime has none, and it says so.

## First Light

Seventeen seconds from one far star to her on your screen. The star is your Mac, the thread is the connection, the heartbeat is her waking. A slow step makes the film wait; no Mac, and she says so instead of pretending. Tap to hurry her.

## Your iPhone as the Mac's microphone

Nothing here touches that. The phone app opens its microphone only while you're talking in it, and asks first if your Mac is already listening through this iPhone. One thing is Apple's doing, not ours: unlocking the phone and swiping up pauses it as the Mac's microphone, and locking it again brings it back. Never tap Disconnect on the phone, because then it takes a cable to pair them again.

## The one big thing to fix first: her mind lives in a browser tab

Today her entire mind runs inside the open LocAI tab in Chrome. Close the tab and there is no TIA, on any device. The Mac's background service keeps her memory and sleep, but it can't think.

I'm proposing **TIA Home**: her mind moves into a background process on the Mac. The Chrome page and the iPhone app both become windows onto it. You'd feel it on the desktop too: she'd keep checking in, running errands and doing timers with the browser closed.

It's a real build, not a tweak. The first app builds can talk to the open tab in the meantime, so the two can move side by side.

## The screens

She is the interface. There are no tabs.

- **Resting:** she sits on the bottom edge like a planet, under your thumb. Above her: a greeting, at most one thing that needs you, and what's next.
- **Talking:** she rises to the middle. Red is listening, violet is thinking, gold is speaking, the same as your desktop.
- **Reading and typing:** she sinks below the message box so the words get the room.
- **Showing her something:** her ring becomes the lens. A label says where the picture will go before you press.
- **Giving a yes:** the exact terms, then hold and Face ID.
- **Today** is a swipe down, the conversation a swipe up. Each has a button too. Swipe sideways and she turns to face Generate or Interact.

Her words are in a serif typeface and the app's words are in Apple's standard one, so you always know who's talking.

## When things go wrong

| What happened | What she does |
|---|---|
| Signal drops mid-answer | Picks up from the last word when it's back. Nothing runs twice |
| Mac unreachable, internet fine | "Travelling light": Apple's private cloud, asked from the phone, with a small pack of your day and her core memories. Anything needing the Mac waits in a visible list |
| No signal at all | Apple's on-device model. Your day, timers, alarms, and an honest "I can't know that" |
| She's mid check-up or asleep | Says so, and offers a cloud brain |
| Price or terms change after your yes | The yes is void. She asks again |
| You approve on two devices | First one counts. The other clears |
| The app is older than LocAI | A line saying what won't work until you update. Never a silent failure |
| Phone lost | Remove it on the Mac. It wipes itself on next contact, and Face ID guards it until then |

## Things you didn't list that would have bitten us

**Apple's rules**
1. **An iPhone app can't listen for "Hey TIA" in the background.** Apple's own Vocal Shortcuts feature can run a shortcut from any phrase you train, so we use that, plus Siri and the Action button.
2. **Free installs from Xcode die after 7 days** and can't have notifications. The free Home Screen app has neither problem.
3. **One VPN at a time.** If Nord is on, Tailscale is off, and TIA is gone. The fix is building Tailscale into the app itself. Later step, planned for now.
4. **A new Siri feature that breaks an old one.** Adding Apple's newest Siri "tools" to an app switches off its ordinary Siri phrases. We skip the new kind.
5. **Apple can close a background app whenever it likes.** So nothing important may depend on the phone staying awake.
6. **Apple has to grant the private cloud to an app.** It's free for small developers, but you apply for it. If they say no, travelling light falls back to the on-device model.

**Living in two places**

7. **Double buzzing.** If you're at the Mac, the phone stays quiet.
8. **Stop stops everything today.** Pressing Stop on the phone page also cuts off the Mac. It needs to stop only its own answer.
9. **Requests started on the Mac never reach your phone today.** The phone only sees ones it caused.
10. **Travel.** "Tomorrow at nine" means different things in two time zones. Each message carries the phone's, and she names the place when they differ.
11. **Sleep must not start while you're on a call with her** from the phone.
12. **The Mac has to be awake and logged in.** Nothing in LocAI keeps it awake today, which could cut her overnight dreaming short as well. TIA Home will ask macOS to stay up. After a power cut, nothing comes back until someone logs in. The phone can't wake it.

**From the second opinion**

- **A line that looks open but isn't.** Walking out of Wi-Fi range can leave one. Both sides check, and reconnect.
- **Password prompts after every update.** macOS would keep asking if Node held your keys. A signed helper holds them instead.
- **An approval that dies in your pocket.** The request waits for you. Only the signing step is on a short clock.
- **A finished app that won't run on the phone.** A locked-down page locks whatever is inside it too. Each preview gets its own sealed address.

**Taps instead of clicks**

13. **No hovering.** Anything your desktop shows on hover needs a visible home.
14. **Fat fingers and pockets.** Anything with consequences is a hold, never a tap, and a short hold does nothing.
15. **Your thumb covers the bottom and can't reach the top.** Talk, type and show are all at the bottom.
16. **Sunlight.** A black screen is unreadable outdoors, so there's a daylight look.
17. **Interruptions.** A phone call, AirPods dying, the silent switch: she pauses, says where she was, and never blurts through the speaker when headphones drop out.
18. **Battery and heat.** She drops to a slower animation when the phone is warm or in Low Power Mode, and stops drawing when you can't see her.

**Running a project like this**

19. **LocAI changes daily; apps don't.** Both sides check versions when they connect.
20. **Test builds last 90 days.** TIA should remind you herself before one runs out.
21. **Builders can't see an iPhone.** The cloud build takes screenshots of every screen and saves them to a branch, so a planner can look before you ever install it.

## How you'll review and test it

**Now (the design).** The same link, on your Mac and your phone. The composer makes small water sounds; turn them off with Bloops in the guide. There's no real microphone or camera.

**The free app.** You pull a LocAI build as usual, open the link in Safari, and add it to your Home Screen. Updates arrive with LocAI.

**The $99 app, if she earns it.** You install Apple's free TestFlight app once. Each new build appears there and you tap Update. No cables, no Xcode, nothing on your Mac.

**Exporting.** Everything is in the GitHub branch `design/tia-ios-companion`, folder `docs/ios-companion/`. The codemap and this file are written so another model or person can review them cold.

## The order I'd build it in

| Step | What you'd get | Cost |
|---|---|---|
| v6.8.8.12, the Hub | Closing now. The three things that help the phone are in it | |
| v6.8.8.13, TIA Home | She keeps going with Chrome closed. The live link to the phone comes with it | |
| The free pocket app | TIA first, with Chrome closed or open. Generate, Interact, the Gallery and Hub review while LocAI is open. Then the Roundtable, once its run is lifted out of its screen | $0 |
| v6.9 | As planned | |
| The $99 app | Locked-screen talking, "Hey TIA", her voice on the phone, the Watch, working without the Mac | $99 a year |

## What I'm least sure of

- **Her voice on your phone.** Public tests on an iPhone 17 Pro Max run her voice model 2.5 to 7.8 times faster than speech. Yours may differ. If it's too slow, the Mac sends the sound.
- **Recording in the free app.** There are open bug reports about recording sound in Home Screen apps on recent iOS. It's the first thing to try on your phone.
- **A Face ID yes in the free app.** Others report it failing there. Plan on approving spending at the Mac until the $99 app.
- **The long tail of TIA Home.** She starts and takes a turn without a browser. The real brains, sound and Mac tools still have to be proven that way.
- **Tailscale inside the app.** Tailscale publishes the code but no ready-made download, so we'd build it ourselves.
- **Apple saying yes** to the private cloud for an app only you use.
