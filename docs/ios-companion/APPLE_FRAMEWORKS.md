# What Apple gives an app, and what TIA would do with it

For Ty's iPhone 16 Pro Max on iOS 27, and an Apple Watch on watchOS 27. **[W]** checked in a public source on 2026-12-22, linked. **[K]** general knowledge, to confirm at build time. "Free" means it works with a free Apple account; "Paid" needs the $99 programme.

The Mac's Accessibility ladder has no iPhone equivalent: iOS never lets one app read or press things in another. What the phone gives back is senses the Mac doesn't have.

## iPhone

| Apple gives | What TIA does with it | |
|---|---|---|
| **Foundation Models.** The on-device model, now with pictures and tools, and any other model behind the same interface ([Apple](https://developer.apple.com/wwdc26/guides/ios/)) | Her mind when there's no signal. Reads a photo without sending it anywhere | [W] Free |
| **Private Cloud Compute for apps.** For members of the App Store Small Business Program under 2 million downloads ([Apple](https://developer.apple.com/wwdc25/guides/ios/)) | "Travelling light" without the Mac | [W] Paid. Whether Apple grants it to an app that never ships is unknown |
| **App Intents.** Siri, Shortcuts, the Action button, Lock Screen buttons | "Ask TIA", from anywhere | [W] |
| **Vocal Shortcuts.** Train any phrase; three repeats | "Hey TIA" with the app closed. [Works on an Apple silicon Mac too](https://support.apple.com/guide/mac-help/mchlf4548bb6) | [W] Free |
| **Live Activities.** They also show [in the Mac's menu bar](https://developer.apple.com/macos/whats-new) and on the Watch | One progress card she updates once, seen on all three | [W] |
| **Camera Control.** The physical button on your 16 Pro Max, with an app's own slider ([Apple](https://developer.apple.com/tutorials/data/documentation/avfoundation/enhancing-your-app-experience-with-the-camera-control.md)) | Half press to aim, press to show her, slide to choose which brain looks | [W] |
| **AirPods as a shutter.** iOS 26 lets a stem press trigger an app's camera ([Apple](https://developer.apple.com/videos/play/wwdc2025/253/)) | Show her something with the phone propped up | [W] |
| **AirPods head motion.** Nod and shake | Yes and no without a word, for small things only | [K] |
| **LiDAR and ARKit** | "Will this sofa fit?" She measures the room. No Mac can | [K] |
| **Vision.** Text, barcodes, people, objects, on the phone | Reads a label before any model is asked. Same family as the Mac's | [W] for text and barcodes |
| **SpeechAnalyzer** | Her ears: speech to text on the phone. Native app only; in the free app the Mac listens (D55) | [K] |
| **Location** | "Where did I park?" Only when asked | [K] |
| **AlarmKit** | Real alarms that ring through silent mode | [K] |
| **HomeKit, HealthKit** | Lights and locks. Sleep and steps, if you ever want her to know | [K] |
| **Secure Enclave and Face ID** | Your yes, signed by hardware that never gives up the key | [K] Free |
| **Core AI and Core ML** | Her Pocket voice, made on the phone. Public tests on a 17 Pro Max ran 2.5 and 7.8 times faster than speech ([model card](https://huggingface.co/rahulrachuri/pocket-tts-coreai)); yours is one year older, so unproven | [W] |
| **GlassEffectContainer.** Shapes that blend as they get close ([Apple](https://developer.apple.com/documentation/swiftui/glasseffectcontainer.md)) | Not for the composer. Apple's standard glass blurs and relights what's behind it, and ours is a black void, so we draw it ourselves (D52) | [W] Free |

**What doesn't cross over:** SHARP, the browser she drives, Mail, Spotlight, Music on the Mac, pressing and typing in apps. Those stay at Home and run when you ask from the phone.

## Apple Watch

| Apple gives | What TIA does with it | |
|---|---|---|
| **Double tap.** An app may put it on its main button ([Apple](https://developer.apple.com/documentation/swiftui/view/handgestureshortcut(_:isenabled:).md)) | Yes. Or talk. Always the one obvious thing on screen | [W] |
| **Wrist flick and single tap** | Apple keeps these: flick dismisses, tap works widgets. The [only gesture an app can answer is the double tap](https://developer.apple.com/forums/thread/765831). She behaves well with both, and can't redefine them | [W] |
| **Digital Crown** | Turn through Today. Turn a value while she's setting something | [K] |
| **Motion sensors, while an app session runs** | The interesting one for your Desk Lab: wrist turn as a dial for the Mac, a raised hand as "stop talking". Needs its own trained recogniser, and costs battery | [K] An experiment, not a promise |
| **Foundation Models, Vision and Core AI on the watch** ([Apple](https://developer.apple.com/videos/play/wwdc2026/8014/)) | Short answers with the phone left at home. Needs a network connection | [W] |
| **Live Activities and the Smart Stack** | Her progress card, already on your wrist, with no extra work | [W] |

**The wrist's rule.** It may settle small things: a reminder, an event, a timer. Spending, sending and deleting need your face, so she hands them to the phone.
