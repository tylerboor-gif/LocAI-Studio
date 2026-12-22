# TIA for iPhone: how it works

Plain English, for Ty and anyone he asks for a second opinion. Tap through the design first: https://claude.ai/artifact/GxuFgyN4MgyogWHD7egG86 (private to Ty until he shares it).

**Status: a design.** There is no app yet. Nothing here has run on an iPhone.

## The idea in one paragraph

There is one TIA. She lives on your Mac: her mind, memory, sleep, tools and your keys. The iPhone is a second body for her, with its own ears, eyes and voice. When you talk to the phone, the phone hears you, the Mac thinks, and the phone answers in her voice. When the Mac can't be reached, the phone can think a little by itself and catches her up later.

## What happens when you talk to her

1. **The phone hears you.** Apple's speech recogniser runs on the phone and turns your voice into words. No recording leaves it.
2. **The words go home.** They travel over your private Tailscale network. It's a few words, so a weak signal is fine.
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
- **Today** is a swipe down, the conversation a swipe up. Each has a button too. Sideways is empty on purpose: that's where Generate and Interact go.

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
2. **Free installs die after 7 days** and can't have notifications. The $99 a year Developer Program fixes both.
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
12. **The Mac has to be awake and logged in.** After a power cut, nothing comes back until someone logs in. The phone can't wake it.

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

**Now (the design).** Stay on your Mac if you like; the prototype runs in the browser. It's worth opening on your phone as well, because reach and size only make sense in your hand. Open the link in Safari on the iPhone, signed in to claude.ai. This chat is also in the Claude app on your phone. The prototype has no sound, no real microphone or camera, and no buzzes: those need the real app.

**Later (the real app).** You install Apple's free TestFlight app once. Each new build appears there and you tap Update. No cables, no Xcode, nothing on your Mac. GitHub's Mac machines do the building.

**Exporting.** Everything is in the GitHub branch `design/tia-ios-companion`, folder `docs/ios-companion/`. The codemap and this file are written so another model or person can review them cold.

## The order I'd build it in

| Phase | What you'd hold in your hand | Needs |
|---|---|---|
| 1. Hello | The live thread, Today, and approvals on your phone, talking to the open tab | Developer Program |
| 2. Voice | Talking to her, in her voice, cutting in, "Bring it here" | Phase 1 |
| 3. TIA Home | Nothing new on the phone, but it all works with Chrome closed | A LocAI build; can run beside 1 and 2 |
| 4. Pocket and eyes | Camera, notifications, lock screen, Siri, Action button | Phases 1 and 3 |
| 5. Travelling light | She still works with the Mac off | Apple's private cloud approval |
| Then | Generate and Interact, as worlds beside her | |

## What I'm least sure of

- **Her voice on your phone.** Public tests on an iPhone 17 Pro Max run her voice model 2.5 to 7.8 times faster than speech. Yours may differ. If it's too slow, the Mac sends the sound.
- **The size of TIA Home.** Of 378 files, 52 mention browser-only features by a plain text search. That counts comments too, so the real number needs a proper look.
- **Tailscale inside the app.** Tailscale publishes the code but no ready-made download, so we'd build it ourselves.
- **Apple saying yes** to the private cloud for an app only you use.
