# TIA for iPhone: codemap

For reviewers. Everything under `ios/` is **planned**, not written. Paths under `src/` and `scripts/` exist on LocAI `main` at `8a6c6a45` unless marked new. Settings names come from v6.8.8.11 at `06328105`.

## The picture

```
 iPhone app                          Mac: "Home"                                   Outside
┌───────────────────────┐  TIA Link  ┌──────────────────────────────────┐
│ TIABody    (Metal)    │◄══════════►│ Link server     127.0.0.1:8891   │
│ Screens    (SwiftUI)  │  private   │ TIA Home        her mind (new)   │──► Apple private cloud
│ Ears       (Speech)   │  Tailscale │   controller · router · seats    │──► Claude, Gemini (keys here)
│ Voice      (Pocket)   │  network   │   dispatcher · tools             │──► the web, in her browser
│ Eyes       (Camera)   │            │ Launcher stores                  │
│ Consent    (Face ID)  │            │   memory · sleep · activity      │
│ Travel     (on-phone) │            │ Senses · Voice · Browser apps    │
└──────────┬────────────┘            └───────────────┬──────────────────┘
           │ only when Home is out of reach          │ sealed alerts
           └──► Apple private cloud                  └──► Apple push ──► iPhone
           │ live voice, single-use pass
           └──► Grok Realtime, Gemini Live
```

## The app (planned)

```
ios/
  project.yml                  Xcode project as text, so cloud builders on Linux can edit it (XcodeGen)
  App/
    TIAApp.swift               Start-up, scenes, lock
    AppModel.swift             One observable state: link, thread, today, visual, floor
    Info.plist, entitlements
  Packages/
    TIACore/                   Pure Swift. Builds and tests on Linux. No Apple UI frameworks
      Link/                    Envelope, LinkClient (state machine), Outbox, Resume, Handshake
      Model/                   Thread, Turn, Approval, Today, Brain, Control (generated from the schema)
      Consent/                 CanonicalJSON, Digest
      Turn/                    TurnEnding, BargeIn             ← scripts/tai-native/Voice/BargeIn.swift
      Travel/                  TravelPack, HeldRequests, Handover
      Composer/                Contract, Values (snap to what a model accepts), Mode, Price
      Review/                  ReviewCard, Verdict
      Body/                    TIAGraph, VisualState, Altitude ← src/components/tai/taiModel.ts:152, horizon/horizonBus.ts:85
    TIAKit/                    Apple-only services behind small protocols
      Transport/               WebSocketTransport; TailscaleTransport (later)
      Keys/                    SecureKeys (device key, consent key), Keychain
      Ears/                    Listener (SpeechAnalyzer), AudioSession, EchoControl
      Voice/                   PocketVoice, StreamedVoice (fallback), Player
      Eyes/                    Camera, LookSlot
      Mind/                    AwayMind (private cloud), AloneMind (on-device)
      Senses/                  Place, PhoneCalendar, Timers
    TIAUI/
      Body/                    TIABodyView.swift, TIABody.metal
      Now/ Talk/ Thread/ Look/ Yes/ Today/ Memory/ Where/ Abilities/ Pair/
      Worlds/                  WorldView, ProviderDrops, StageFrames, ChatStage
      Composer/                LivingComposer, Bud, Panel, VoidEdge.metal    ← the prototype's studio.js and goo.js
      Review/                  ReviewCardView, SealedWebView, DocumentView, DiffView
      Files/                   FileView (Quick Look), Highlight
      Style/                   Type (SF, New York), Colour, Haptics, Motion
  Extensions/
    Notify/                    Opens the sealed alert
    Live/                      Lock Screen, Dynamic Island, widget, control
    Share/                     "Send to TIA" from any app
  Watch/                       WatchApp: Now, SmallYes, Talk, crown and double tap
  Intents/                     Ask TIA, Talk to TIA, Show TIA (App Shortcuts only, no Siri tools)
  Tests/                       Link replay, consent, turn ending, screens (snapshots)
contracts/tia-link/            schema.json, recorded sessions, generators for TypeScript and Swift
```

### The free version, first

```
pocket/                        Served by the remote listener, added to the Home Screen. $0 (D33)
  index.html, manifest, service worker (Web Push)
  body/  tia.js, goo.js        as they are in the prototype
  link/  client                generated from the same contract as the Swift one
```

It replaces today's text page, `scripts/remote/remote-page.mjs`.

### Prototype to app

| In the prototype | In the app |
|---|---|
| `tia.js` graph, states, ring | `TIACore/Body`, `TIABody.metal` |
| `app.js` `ALT` | `Altitude` |
| `app.js` `VIEWS.now` … `VIEWS.pair` | `TIAUI/Now` … `TIAUI/Pair` |
| `app.js`, `more.js` moments | UI tests, one per moment |
| `goo.js` shapes and springs | `VoidEdge.metal`. Not Apple's glass (D52) |
| `studio.js` `layout()` | `LivingComposer`: state in, positions out |
| `data.js` | The composer contract, sent by Home |
| `art.js` | Nothing. It only paints the sample pictures |
| `style.css` colour variables | `Style/Colour`, night and day |

## Round three: where each piece comes from

| On the phone | LocAI today (v6.8.8.12 branch, `6cb878fd`) | Prototype |
|---|---|---|
| Table, seats, room | `src/utils/roundtable.ts` (`RoundtableConfig`, `SeatParams`, `STANCE_PRESETS`), `src/components/RoundtableRail.tsx`, `RoundtableWorkspace.tsx` | `rim.js` |
| The run itself | `RoundtableWorkspace.tsx:546` `runDebate`. **Has to move into its own runner** | `rim.js` `discuss` |
| Spend target | `src/utils/spendPosture.ts`, `roundtableAdmission.ts` | `rim.js` `roomCtls` |
| Brief for the Hub | `src/components/RoundtableBrief.tsx`, `briefFromRoundtable` | `rim.js` `panel` |
| Gallery, shuffle, spine | `src/pages/Gallery.tsx`, `src/utils/galleryShuffle.ts`, `galleryIndex.ts` `spineModel`, `galleryLock.ts` | `gallery.js` |
| Redo | `Gallery.tsx` `onRedo`, `App.tsx` `handleRedo` | `studio.js` `redo` |
| Brain settings | `src/utils/tai/modelConfig.ts` `controlsFor`, `src/utils/tai/brains/paidChoice.ts`, `src/components/TaiModelSettings.tsx` | `rim.js` `brainCtls` |
| One pair of ears | `scripts/tai-native/Voice/InputChoice.swift:168`, `VoiceModule.swift:1109` | `third.js` `ears` |
| First Light | New. Uses her real body | `film.js`, `third.js` |

In the native app the rim is one more view on `ComposerModel`; First Light is a Metal view that hands over to `TIABody`.

## The Mac side (LocAI changes)

| New or changed | Why | Touches |
|---|---|---|
| **TIA Home** (new process) | Her mind without Chrome | `src/utils/tai/host.ts`, `sessionController.ts`, `brains/*`, `memory/withMemory.ts`, `capabilities/dispatch.ts` move behind adapters for storage, sound, pictures and `/launcher` calls |
| **Key vault** (new) | Keys out of Chrome and into the macOS Keychain, behind a signed Swift helper that answers only TIA Home (D49) | `providerConnections.ts:78`, `useStorage.ts:6` (the xAI cookie), `useStorage.ts:661`, `geminiLiveProfiles.ts:1`, Vite's provider proxies |
| **Link server** | The live channel | `scripts/remote/remote-tai.mjs`; replaces the queue in `remoteRelay.ts` |
| **Session feed** (new) | Reducer events leave the page | `sessionProtocol.ts:843`, `:936` |
| **One approvals bus** | Any request, any device | `dispatch.ts:158`, `triggers.mjs:342`, `booking.mjs:56`, `appHands.ts:278` |
| **Stop, scoped** | Phone Stop leaves the Mac alone | `remote-tai.mjs` `stopSeq`, `remoteRelay.ts` stop loop |
| **Voice floor** (new) | One mouth | `locai-tai-services.mjs:866` |
| **Sound out** (new, fallback) | Her voice as audio for a slow phone | `locai-pocket-service.mjs`, `locai-tai-services.mjs:667` |
| **Alerts** (new) | Push, sealed | Beside `Senses/NotifyModule.swift` |
| **Stores that move** | Ideas and minutes are browser-only today | `analyst/store.ts`, `scribe/minutesDelivery.ts`, `library/taiLibrary.ts` |
| **Composer contract** (new) | The phone draws whatever LocAI has | `modelCapabilities.ts`, `toolCapabilities.ts`, `pricingRegistry.ts`, and Generate's controls, which live in the pages today (`pages/TextToImage.tsx`, `GeminiImage.tsx`, `ProviderImage.tsx` and friends) |
| **Review card** (new) | One record per finished job | `hub.ts` `ArtifactStatus`, `interactiveArtifact.ts:157`, `hubJobStore.ts` |
| **Needs-Ty event** (new) | One notification source | `standing/speakUp.ts:14`, `hubShell.ts:200`, `Senses/NotifyModule.swift` |
| **File tickets** (new) | Hand bytes to the phone safely | `locai-doc-service.mjs:234`, `Senses/SpotlightModule.swift` |
| **Stay awake** (new) | The Mac doesn't sleep while TIA Home runs on wall power (D50) | New; nothing today |
| **Phone sound in** (new, free app) | The page records, the Mac listens (D55) | `Voice/VoiceModule.swift:1025`, `:1109`; `scripts/remote/remote-page.mjs` |
| **Sealed previews** (new) | A finished web job runs from a single-use address (D54) | `interactiveArtifact.ts:132`, `:157`; `remote-tai.mjs` |
| **Sleep gate** | A phone call counts as awake | `scripts/tai-store/sleep.mjs:67` |
| **Phone time zone** | "Tomorrow at nine" | Turn context; calendar and trigger parsing |

## Every brain, from the phone

| Brain | At home | Travelling light | No signal |
|---|---|---|---|
| Apple on-device | Mac's | Phone's | Phone's |
| Private cloud | Through the Mac | From the phone, its own daily limit rules | No |
| Cloud Pro, MacGPT | Through the Mac's Shortcuts | No | No |
| Qwen 3.5 4B, Gemma 4 E4B | On the Mac | No | No |
| Claude, Gemini (paid) | Mac calls, with your keys | No | No |
| Grok Realtime, Gemini Live | Phone's own call, Mac's single-use pass, Mac's tools | No (the pass comes from the Mac) | No |

Both devices' private-cloud use counts against one iCloud allowance, so the phone shows what's left.

## Building it

- Linux builders run `swift test` on `TIACore` in seconds. That's where the risky logic lives.
- GitHub's Xcode 27 machine builds the app, runs the screen tests, saves screenshots to a branch, and sends green builds to TestFlight.
- Path filters keep app pushes off the CI Mac, and LocAI pushes off the app's checks. A change to `contracts/tia-link/` runs both.
- Secrets in GitHub: one App Store Connect key. No provider keys, ever.

## Where I'd like reviewers to push

1. Is TIA Home better as a Node process, or should the page keep the mind and only be kept alive? I chose the process.
2. Is WebSocket through Tailscale Serve sound for hours, across Wi-Fi to cellular changes?
3. Is signing the canonical fields enough to make "what he sees is what he signs" true?
4. Turn-taking: does Apple's `SpeechAnalyzer` with LocAI's ending rules beat Smart Turn on the phone?
5. Is the planet at the bottom better than a plain tab bar after a month of daily use?
6. What did I miss in the list of traps in `HOW_IT_WORKS.md`?
7. The free Home Screen app first, or straight to Swift? I chose free first (D33).
8. Does the living composer stay a pleasure on the hundredth use? What should calm down once he knows it?
9. Is `sandbox` plus a closed content policy enough for running a model-written web app on his phone?

Round three, in particular:
- Is the rim the right answer for eight seats, or does it hide too much? Where would you lose track of what's set?
- The five-second rule that returns her ears to the Mac (D56): too quick on a bad connection?
- Lifting `runDebate` out of its screen: is there a reason it should stay in the page?
