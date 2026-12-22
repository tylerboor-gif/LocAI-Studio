# TIA for iPhone: codemap

For reviewers. Everything under `ios/` is **planned**, not written. Paths under `src/` and `scripts/` exist on LocAI `main` at `8a6c6a45` unless marked new.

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
      Now/ Talk/ Thread/ Look/ Yes/ Today/ Memory/ Where/ Pair/
      Style/                   Type (SF, New York), Colour, Haptics, Motion
  Extensions/
    Notify/                    Opens the sealed alert
    Live/                      Lock Screen, Dynamic Island, widget, control
    Share/                     "Send to TIA" from any app
  Intents/                     Ask TIA, Talk to TIA, Show TIA (App Shortcuts only, no Siri tools)
  Tests/                       Link replay, consent, turn ending, screens (snapshots)
contracts/tia-link/            schema.json, recorded sessions, generators for TypeScript and Swift
```

### Prototype to app

| In the prototype | In the app |
|---|---|
| `tia.js` graph, states, ring | `TIACore/Body`, `TIABody.metal` |
| `app.js` `ALT` | `Altitude` |
| `app.js` `VIEWS.now` … `VIEWS.pair` | `TIAUI/Now` … `TIAUI/Pair` |
| `app.js` `MOMENTS` | UI tests, one per moment |
| `style.css` colour variables | `Style/Colour`, night and day |

## The Mac side (LocAI changes)

| New or changed | Why | Touches |
|---|---|---|
| **TIA Home** (new process) | Her mind without Chrome | `src/utils/tai/host.ts`, `sessionController.ts`, `brains/*`, `memory/withMemory.ts`, `capabilities/dispatch.ts` move behind adapters for storage, sound, pictures and `/launcher` calls |
| **Key vault** (new) | Keys out of Chrome and into the macOS Keychain | `providerConnections.ts:78`, `useStorage.ts:6` (the xAI cookie), `useStorage.ts:661`, `geminiLiveProfiles.ts:1`, Vite's provider proxies |
| **Link server** | The live channel | `scripts/remote/remote-tai.mjs`; replaces the queue in `remoteRelay.ts` |
| **Session feed** (new) | Reducer events leave the page | `sessionProtocol.ts:843`, `:936` |
| **One approvals bus** | Any request, any device | `dispatch.ts:158`, `triggers.mjs:342`, `booking.mjs:56`, `appHands.ts:278` |
| **Stop, scoped** | Phone Stop leaves the Mac alone | `remote-tai.mjs` `stopSeq`, `remoteRelay.ts` stop loop |
| **Voice floor** (new) | One mouth | `locai-tai-services.mjs:866` |
| **Sound out** (new, fallback) | Her voice as audio for a slow phone | `locai-pocket-service.mjs`, `locai-tai-services.mjs:667` |
| **Alerts** (new) | Push, sealed | Beside `Senses/NotifyModule.swift` |
| **Stores that move** | Ideas and minutes are browser-only today | `analyst/store.ts`, `scribe/minutesDelivery.ts`, `library/taiLibrary.ts` |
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
