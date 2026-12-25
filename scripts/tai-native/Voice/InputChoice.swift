// LocAI v6.8.6 Gate E — which microphone LocAI Voice captures from. FOUNDATION ONLY (Linux-simulated by
// scripts/tai-native/voice-input-sim.mjs); the Core Audio calls live in AudioInputs.swift (VERIFY on the Mac).
//
// The owner's choice applies to TAI's capture only: LocAI Voice sets the device on its own engine's input unit and
// never changes the macOS system input setting. "System default" (no UID) follows macOS. A chosen device that is not
// available falls back to the system default, and says so; it is never a silent substitution.

import Foundation

struct AudioInputInfo {
    let uid: String
    let name: String
    /// Core Audio transport type as its four-character code ("bltn", "usb ", "blue", "ccwd", "ccwl", "virt", "grup", …).
    let transport: String
    let isDefault: Bool
    let channels: Int
}

/// What kind of microphone this is, for the picker and for "use my iPhone mic". Continuity (iPhone) inputs report the
/// Continuity Capture transport (VERIFY: kAudioDeviceTransportTypeContinuityCaptureWired/Wireless = "ccwd"/"ccwl");
/// the name is a second signal.
func audioInputKind(transport: String, name: String) -> String {
    let n = name.lowercased()
    if transport == "ccwd" || transport == "ccwl" || n.contains("iphone") { return "iphone" }
    switch transport {
    case "bltn": return "built-in"
    case "usb ": return "usb"
    case "blue", "blea": return "bluetooth"
    case "virt": return "virtual"
    case "grup", "agrp": return "aggregate"
    default: return "other"
    }
}

/// Four-character code of a Core Audio UInt32 (big-endian ASCII); "????" when not printable.
func fourCC(_ v: UInt32) -> String {
    let bytes = [UInt8((v >> 24) & 0xff), UInt8((v >> 16) & 0xff), UInt8((v >> 8) & 0xff), UInt8(v & 0xff)]
    guard bytes.allSatisfy({ $0 >= 0x20 && $0 < 0x7f }) else { return "????" }
    return String(decoding: bytes, as: UTF8.self)
}

struct InputResolution {
    /// The device to set on the engine, or nil for the system default (nothing is set).
    let uid: String?
    let fellBack: Bool
    let reason: String   // system-default · selected · not-available
}

func resolveAudioInput(requested: String?, available: [AudioInputInfo]) -> InputResolution {
    guard let requested, !requested.isEmpty else { return InputResolution(uid: nil, fellBack: false, reason: "system-default") }
    if available.contains(where: { $0.uid == requested && $0.channels > 0 }) { return InputResolution(uid: requested, fellBack: false, reason: "selected") }
    return InputResolution(uid: nil, fellBack: true, reason: "not-available")
}

/* v6.8.8 Gate A2 (A2-5) — the echo-cancellation switch, any microphone. Cause (Ty's export, 2026-11-22 18:52 UTC, a
   webcam chosen by name, another microphone the Mac's input, switch on): the old report compared the chosen mic's UID
   with the engine's input AFTER voice processing was on. With voice processing on, the engine reports Apple's own
   device (CADefaultDeviceAggregate-… or BuiltInSpeakerDevice), never the microphone, so every mic chosen by name that
   was not the Mac's input was flagged overridesDevice; LocAI then turned voice processing off again on the same engine
   and re-selected the mic, and the engine stayed on CADefaultDeviceAggregate-… (it may have listened through the Mac's
   input, not the chosen mic). Apple's voice processing listens through the Mac's input. So LocAI decides BEFORE the
   engine is touched: echo cancellation is turned on only when the capture already follows the Mac's input (System
   default, or the chosen mic IS the Mac's input); with a mic chosen by name that is not the Mac's input it is never
   turned on (never on-then-off on one engine) and the report says why with a code. LocAI never changes the Mac's input. */

/// Why echo cancellation was requested but not turned on (a code, for the record and the switch's line).
let VP_NOT_ENABLED_CHOSEN_MIC_NOT_MAC_INPUT = "chosen-mic-not-mac-input"

struct VoiceProcessingPlan: Equatable {
    let turnOn: Bool
    /// nil when turned on or not requested; otherwise a code (VP_NOT_ENABLED_…).
    let notEnabledReason: String?
}

/// Whether to turn Apple voice processing on for this capture route. Only a route that sets a device explicitly (a mic
/// chosen by name that is not the Mac's input) is refused; System default and preferred-is-default follow the Mac's input.
func voiceProcessingPlan(route: CaptureRoute, requested: Bool) -> VoiceProcessingPlan {
    guard requested else { return VoiceProcessingPlan(turnOn: false, notEnabledReason: nil) }
    if route.deviceToSet != nil { return VoiceProcessingPlan(turnOn: false, notEnabledReason: VP_NOT_ENABLED_CHOSEN_MIC_NOT_MAC_INPUT) }
    return VoiceProcessingPlan(turnOn: true, notEnabledReason: nil)
}

/// What micStarted carries as `voiceProcessing`: {requested, enabled}, plus `notEnabledReason` (a code) when LocAI chose
/// not to turn it on, or `error` when turning it on failed. Never presented as working when it is not.
func voiceProcessingReport(requested: Bool, enabled: Bool, notEnabledReason: String?, error: String?) -> [String: Any] {
    var r: [String: Any] = ["requested": requested, "enabled": enabled]
    if let notEnabledReason, requested, !enabled { r["notEnabledReason"] = notEnabledReason }
    if let error { r["error"] = String(error.prefix(300)) }
    return r
}

/* v6.8.8 close (F12). Cause: echo cancellation on, the Blue Yeti the Mac's input (route preferred-is-default, voice
   processing true, 6 channels, converterChannelMap [0]), and her replies still came back as Ty's turns. Her Pocket voice
   played on Speaker.genEngine (VoiceModule.swift ensureGenEngine; ttsStarted playbackRoute "separate"), because the
   start command set playbackRoute to "separate" unless it asked for "listening", and LocAI never asks (only the
   v6.8.6.4 echo-route probe did). Apple's voice processing subtracts what its own I/O unit plays (the listening engine's
   output is its echo reference), so audio from another engine reaches the recognizer uncancelled. The listening route
   was built in v6.8.6.4 Gate 6 and never concluded: foundations-b said LISTENING_ROUTE_NOT_USED (the receipt could not
   tell Apple standing in from LocAI Voice refusing the engine), and foundations-c never recorded a result. Now, unless a
   route is asked for, her generated speech follows the capture: voice processing on → the listening engine; off →
   the separate engine, as before. Decided at each sentence's start, never moved mid-sentence. */

/// Where her generated (Pocket) speech plays. "separate" is Speaker.genEngine; "listening" is the capture engine with
/// voice processing on; "follow-voice-processing" (no route asked) is listening while voice processing is on, else separate.
let PLAYBACK_ROUTE_SEPARATE = "separate"
let PLAYBACK_ROUTE_LISTENING = "listening"
let PLAYBACK_ROUTE_FOLLOW = "follow-voice-processing"
/// Why the listening engine was not used although voice processing was asked for or followed (ttsStarted routeRefused).
let PLAYBACK_REFUSED_VP_OFF = "voice-processing-off"
let PLAYBACK_REFUSED_ENGINE_STOPPED = "listening-engine-stopped"
/// What her sentence does when the listening engine stops or is replaced, and the ttsEnded cause when it ends.
let PLAYBACK_AT_ENGINE_END_STOP = "end-sentence"
let PLAYBACK_AT_ENGINE_END_PLAY_ON = "play-on"
let PLAYBACK_AT_ENGINE_END_NOTHING = "nothing-playing"
let PLAYBACK_END_CAPTURE_ENDED = "capture-ended"

/// The start command's playbackRoute: "listening" or "separate" when asked for by name (the echo-route probe), otherwise follow.
func playbackRouteRequest(_ raw: String?) -> String {
    raw == PLAYBACK_ROUTE_LISTENING ? PLAYBACK_ROUTE_LISTENING : raw == PLAYBACK_ROUTE_SEPARATE ? PLAYBACK_ROUTE_SEPARATE : PLAYBACK_ROUTE_FOLLOW
}

struct PlaybackRouteChoice: Equatable {
    let route: String
    /// nil when the listening engine was used or not wanted; otherwise a PLAYBACK_REFUSED_… code.
    let refused: String?
}

/// The engine for one generated sentence, at its start. voiceProcessingOn: the capture engine runs with voice processing on
/// (it is the only engine Speaker may play on); listeningRunning: that engine is running now.
func generatedPlaybackRoute(requested: String, voiceProcessingOn: Bool, listeningRunning: Bool) -> PlaybackRouteChoice {
    if requested == PLAYBACK_ROUTE_SEPARATE { return PlaybackRouteChoice(route: PLAYBACK_ROUTE_SEPARATE, refused: nil) }
    if voiceProcessingOn && listeningRunning { return PlaybackRouteChoice(route: PLAYBACK_ROUTE_LISTENING, refused: nil) }
    // Following, with voice processing off: nothing changes and nothing was refused.
    if !voiceProcessingOn { return PlaybackRouteChoice(route: PLAYBACK_ROUTE_SEPARATE, refused: requested == PLAYBACK_ROUTE_LISTENING ? PLAYBACK_REFUSED_VP_OFF : nil) }
    return PlaybackRouteChoice(route: PLAYBACK_ROUTE_SEPARATE, refused: PLAYBACK_REFUSED_ENGINE_STOPPED)
}

/// The listening engine is about to stop or be replaced (the capture ends, a recovery opens a fresh graph, macOS changed
/// the audio setup and stopped it). A sentence playing on it ends now (ttsEnded cause "capture-ended", with the heard
/// estimate): the engine that renders it is going, and it is never moved mid-sentence. A sentence on the separate engine
/// plays on. sentenceRoute: the route of the sentence playing now, nil when none is.
func playbackAtListeningEngineEnd(sentenceRoute: String?) -> String {
    guard let sentenceRoute else { return PLAYBACK_AT_ENGINE_END_NOTHING }
    return sentenceRoute == PLAYBACK_ROUTE_LISTENING ? PLAYBACK_AT_ENGINE_END_STOP : PLAYBACK_AT_ENGINE_END_PLAY_ON
}

/// The picker's rows: System default first, then each available input by its real name.
func inputRows(_ inputs: [AudioInputInfo]) -> [[String: Any]] {
    inputs.filter { $0.channels > 0 }.map { ["uid": $0.uid, "name": $0.name, "kind": audioInputKind(transport: $0.transport, name: $0.name), "transport": $0.transport, "isDefault": $0.isDefault, "channels": $0.channels] }
}

/// When the device list changes mid-capture: is the chosen device gone (fall back once to the system default)?
func chosenInputLost(chosenUID: String?, available: [AudioInputInfo]) -> Bool {
    guard let chosenUID else { return false }
    return !available.contains { $0.uid == chosenUID }
}

/* Owner-Mac round 2 (2026-10-27): choosing the iPhone microphone failed with "device not running" ('stop') after two
   configuration-change events. Selecting a device on the engine, and a Continuity microphone connecting, both post
   AVAudioEngineConfigurationChange; LocAI treated every one as "device lost" and stopped the capture it was starting. */

/// How long after a capture starts a configuration change is treated as the chosen device settling, not as a loss.
let INPUT_SETTLE_MS = 4000

/// What to do with an AVAudioEngineConfigurationChange: the chosen device really went away → "input-lost" (fall back
/// once, as before); a change while the capture is still settling with its device present → "restart" the engine;
/// otherwise → "device-lost" (the pre-6.8.6 behaviour: stop and let LocAI restart).
/// v6.8.8.13 s1 (A5, D56): while the phone has her ears, nothing is lost and nothing is opened: "remote-resting".
func configurationChangeAction(chosenUID: String?, available: [AudioInputInfo], msSinceStart: Int, restartsSoFar: Int, remoteEarsHeld: Bool = false) -> String {
    if remoteEarsHeld { return INPUT_REMOTE_RESTING }
    if chosenInputLost(chosenUID: chosenUID, available: available) { return "input-lost" }
    if msSinceStart <= INPUT_SETTLE_MS && restartsSoFar < 3 { return "restart" }
    return "device-lost"
}

/// v6.8.8.6 session 6B (C6): how long, from now, until capture is settled: words handed to the recognizer from then on can
/// no longer be lost to a settle restart, because configurationChangeAction restarts only within INPUT_SETTLE_MS of the
/// last (re)start and at most 3 times. 0 = settled now. Listener.armSettled asks again after a restart moved the clock.
func captureSettleWaitMs(msSinceStart: Int, restartsSoFar: Int) -> Int {
    restartsSoFar >= 3 ? 0 : max(0, INPUT_SETTLE_MS + 1 - msSinceStart)
}

/* v6.8.8.8 s8 (Gate V1). Ty's two runs of 12-12: first audio at the recognizer 2,395 and 3,005 ms after he asked, "listening"
   at 6,482 and 6,905 ms, and no configuration change and no restart in either: the wait above (INPUT_SETTLE_MS after the
   engine started) was paid whole for a restart that never came. A settle restart is only ever taken in answer to
   AVAudioEngineConfigurationChange (configurationChangeAction); C6's (12-06: voice processing binding the built-in path,
   the format changing after start) came while the capture was starting, and words were lost because "listening" was then
   shown at engine start, before any audio reached the recognizer. The analyzer and the open turn are not reset by a settle
   restart (observeConfiguration re-taps or reopens the input only), so words already handed to the recognizer survive one.
   So the guard waits on the event, not the clock: "listening" once the first audio reaches the recognizer when macOS has
   not changed this capture's setup; once it has (a configuration change was seen), the settle wait as before. The settle
   window, the restart rule and INPUT_SETTLE_MS are unchanged. What this gives up: a configuration change that first comes
   after "listening" restarts the input while he may be speaking (only the restart's own gap is not heard); it is counted
   (CaptureDiag restartsAfterListening, with firstWordBeforeLastRestart, in turn-1's receipt), never hidden. */
/// How long, from now, until "listening" may be shown: 0 with no configuration change seen in this capture, else captureSettleWaitMs.
func listeningWaitMs(msSinceStart: Int, restartsSoFar: Int, configChanges: Int) -> Int {
    configChanges == 0 ? 0 : captureSettleWaitMs(msSinceStart: msSinceStart, restartsSoFar: restartsSoFar)
}

/// Whether to try engine.start() again, and after how long. Only an owner-chosen input that is still present gets
/// retries (a Continuity microphone can take a few seconds to start running); at most 5 attempts, about 6 s in all.
func engineStartRetryDelayMs(attempt: Int, chosenUID: String?, available: [AudioInputInfo]) -> Int? {
    guard let chosenUID, available.contains(where: { $0.uid == chosenUID }), attempt < 5 else { return nil }
    return [500, 1000, 1500, 2500][min(attempt - 1, 3)]
}

/* ── v6.8.8.13 session 1 (A5): one pair of ears (D56). scripts/tai-native/remote-ears.mjs has the reasons and is this block's twin; the
   voice-input simulation holds the two equal. While Ty talks to her in the iPhone app the phone has her ears: its sound comes in as
   a stream of its own and the Mac's microphone rests. A resting microphone is never a lost one: opening the iPhone pauses it
   as the Mac's own (Continuity) microphone, which LocAI read as a microphone gone, and fell back to another. */
let REMOTE_EARS_TIMEOUT_MS = 12_000
let REMOTE_RETURN_RETRY_MS = 1_000
let REMOTE_RETURN_GRACE_MS = 30_000
let REMOTE_AUDIO_RATE = 16_000
let REMOTE_AUDIO_CHANNELS = 1
let REMOTE_AUDIO_MAX_CHUNK_BYTES = 64 * 1024
let REMOTE_AUDIO_TAIL_MS = 1_000
/// What a change of the Mac's audio setup is while the phone has her ears.
let INPUT_REMOTE_RESTING = "remote-resting"
let REMOTE_PROBLEMS: [String: String] = [
    "not-held": "The phone does not have her ears, so its sound is not taken.",
    "not-started": "The phone has not started sending sound.",
    "bad-format": "Her ears take 16 kHz sound, one channel.",
    "bad-chunk": "That is not a piece of 16-bit sound.",
    "chunk-too-large": "A piece of sound is at most 64 KB.",
    "out-of-order": "That piece of sound came late or twice.",
    "scribing": "LocAI Voice is taking minutes with the Mac's microphone, so the phone cannot have her ears now.",
    "recognizer-not-ready": "LocAI Voice could not start listening to the phone.",
    "remote-ears-held": "The phone has her ears.",
]
/// What the Mac was doing when the phone took her ears ("ambient": listening for "Hey TIA").
enum MacListening: String { case idle, conversation, ambient }

/// Who has her ears, and what the Mac goes back to. Times are the caller's clock, in ms. Pure state; it opens and closes nothing.
struct RemoteEars {
    private(set) var remoteEarsHeld = false
    private(set) var reason = ""
    private(set) var macWas: MacListening = .idle
    private(set) var streaming = false
    private var since: Double = 0
    /// The last sign of life from the phone: taking the ears, a start, an accepted piece of sound, an end.
    private var lastSign: Double = 0
    private var lastSeq = 0, chunks = 0, missed = 0

    func facts(nowMs: Double) -> [String: Any] {
        ["held": remoteEarsHeld, "reason": reason, "heldMs": remoteEarsHeld ? Int(max(0, nowMs - since).rounded()) : 0, "streaming": streaming, "chunks": chunks, "missed": missed, "macWas": macWas.rawValue]
    }
    /// The phone takes her ears. Taking them again is a sign of life and changes nothing the Mac was doing.
    mutating func hold(reason: String, macWas: MacListening, nowMs: Double) {
        if !remoteEarsHeld { self = RemoteEars(); remoteEarsHeld = true; since = nowMs; self.macWas = macWas }
        self.reason = reason; lastSign = nowMs
    }
    /// The Mac's own capture ended (or began) while the phone holds her ears: what it goes back to changes with it.
    mutating func macIs(_ what: MacListening) { if remoteEarsHeld { macWas = what } }
    /// The recognizer stopped: sound needs a new start.
    mutating func recognizerStopped() { streaming = false }
    /// How long until the ears go back by themselves; 0 is now; nil when the phone does not have them.
    func msUntilRelease(nowMs: Double) -> Int? { remoteEarsHeld ? max(0, Int((Double(REMOTE_EARS_TIMEOUT_MS) - (nowMs - lastSign)).rounded())) : nil }
    /// The ears go back. What the Mac does next: "resume" its conversation, "restart-ambient", "stop" a capture that was only the
    /// phone's, or "nothing"; "not-held" when the phone did not have them.
    mutating func release(captureRunning: Bool) -> String {
        guard remoteEarsHeld else { return "not-held" }
        let was = macWas
        self = RemoteEars()
        switch was {
        case .ambient: return "restart-ambient"
        case .conversation: return captureRunning ? "resume" : "nothing"
        case .idle: return captureRunning ? "stop" : "nothing"
        }
    }
    /// Each answers nil, or why not (a REMOTE_PROBLEMS code).
    mutating func startAudio(sampleRate: Double, channels: Int, nowMs: Double) -> String? {
        guard remoteEarsHeld else { return "not-held" }
        guard sampleRate == Double(REMOTE_AUDIO_RATE), channels == REMOTE_AUDIO_CHANNELS else { return "bad-format" }
        streaming = true; lastSeq = 0; lastSign = nowMs
        return nil
    }
    mutating func chunk(seq: Int, bytes: Int, nowMs: Double) -> String? {
        guard remoteEarsHeld else { return "not-held" }
        guard streaming else { return "not-started" }
        guard seq >= 1, bytes > 0, bytes % 2 == 0 else { return "bad-chunk" }
        guard bytes <= REMOTE_AUDIO_MAX_CHUNK_BYTES else { return "chunk-too-large" }
        guard seq > lastSeq else { return "out-of-order" }
        missed += seq - lastSeq - 1; lastSeq = seq; chunks += 1; lastSign = nowMs
        return nil
    }
    mutating func endAudio(nowMs: Double) -> String? {
        guard remoteEarsHeld else { return "not-held" }
        guard streaming else { return "not-started" }
        streaming = false; lastSign = nowMs
        return nil
    }
}
/// Whether there is a microphone to open: the one he chose, or for System default any at all. Pure.
func inputPresent(preferredUID: String?, available: [AudioInputInfo]) -> Bool { available.contains { $0.channels > 0 && (preferredUID == nil || $0.uid == preferredUID) } }
/// After the ears came back: his microphone is open again ("listening"), tried again in a moment ("retry"), or after all gone
/// ("input-lost", the rule for a lost microphone as ever). Pure.
func remoteReturnAction(msSinceRelease: Int, opened: Bool) -> String { opened ? "listening" : msSinceRelease < REMOTE_RETURN_GRACE_MS ? "retry" : "input-lost" }

/* ── Owner-Mac round 4 (planner corrective, 2026-10-27) ─────────────────────────────────────────────────────────────
   The iPhone microphone held the phone's mic but TAI heard nothing (level 0). A tap delivers buffers in the format it
   was INSTALLED with, so the round-3 converter rebuild could never fire; the tap itself was installed with a format
   read right after the device switch, before the engine was prepared — possibly still the PREVIOUS device's format.
   The ordering below is the corrective; LocAI Voice follows these plans step by step (VERIFY on the owner's Mac). */

/// The order Listener.start sets up a capture. The device (and echo test) come first, then `prepare` so the input unit
/// has really switched, then both formats are read, then the tap is installed with format nil (the node's current
/// output format) and the converter is left to the first real buffer.
func captureStartPlan(selectsDevice: Bool, voiceProcessing: Bool) -> [String] {
    (selectsDevice ? ["selectInput"] : []) + (voiceProcessing ? ["voiceProcessing"] : [])
        + ["prepare", "readFormats", "resetConverter", "installTapNilFormat", "start"]
}

/// A configuration change while the capture settles: take the tap off, find out which device the input unit is bound
/// to now and re-apply the owner's choice if macOS moved it, prepare, re-tap with format nil, let the next buffer
/// rebuild the converter, and start again.
func settleRestartPlan(chosenUID: String?, boundUID: String?) -> [String] {
    ["removeTap"] + (chosenUID != nil && boundUID != chosenUID ? ["reselect"] : [])
        + ["prepare", "readFormats", "resetConverter", "installTapNilFormat", "start"]
}

/// Scalars describing one capture (no audio, no words), read by the smoke check and the `levels` operation.
struct CaptureDiag {
    var requestedUID: String? = nil
    /// Which device the input unit was bound to at each stage: selected, prepared, started, config-1, config-2, …
    var bound: [(stage: String, uid: String?)] = []
    var hwFormat: (rate: Double, channels: Int)? = nil
    var nodeFormat: (rate: Double, channels: Int)? = nil
    var firstBufferFormat: (rate: Double, channels: Int)? = nil
    var tapBuffers = 0
    var rawPeakMilli: Double = 0
    var rawRmsMilli: Double = 0
    var converterBuilds = 0
    var converterOutputFrames = 0
    var converterErrors = 0
    var lastConverterError: String? = nil
    var yieldedBuffers = 0
    var yieldedFrames = 0
    var recognizerResults = 0
    var inputSilentFired = false
    var configChanges = 0
    /// Round 5: the capture route ("system-default" · "preferred-is-default" · "explicit"), in-place recoveries and
    /// re-routes used, and whether real PCM reached the recognizer (streaming is claimed only then).
    var route: String? = nil
    var recoveries = 0
    var reroutes = 0
    var streaming = false
    /* v6.8.7.5 Gate A item 1 (diagnostics only): with echo cancellation on, Ty's device channels moved and the recognizer
       heard 0. These scalars name where the signal is lost: the graph's voice processing, every tap channel's level, the
       converter exactly as built (formats, channel layout tag, channelMap, downmix), each convert status, and the level of
       what was actually handed to the recognizer. Numbers and short codes only: no audio, no words. */
    var voiceProcessing = false
    var latestBufferFormat: (rate: Double, channels: Int)? = nil
    /// Per tap channel (at most `captureDiagMaxChannels`), the loudest RMS and peak seen this capture, per mille.
    var channelRmsMilli: [Double] = []
    var channelPeakMilli: [Double] = []
    var converterInput: ConverterFormatDiag? = nil
    var converterOutput: ConverterFormatDiag? = nil
    var converterInputLayoutTag = 0
    var converterChannelMap: [Int] = []
    var converterDownmix = false
    /// The last AVAudioConverterOutputStatus raw value (0 haveData · 1 inputRanDry · 2 endOfStream · 3 error) and a count per status.
    var lastConvertStatus: Int? = nil
    var convertStatusCounts: [Int] = [0, 0, 0, 0, 0]   // haveData, inputRanDry, endOfStream, error, other
    /// The converted buffer handed to the recognizer: its loudest peak and RMS this capture (per mille, all channels).
    var outPeakMilli: Double = 0
    var outRmsMilli: Double = 0
    var zeroFrameOutputs = 0
    /// Converted RMS below `captureSilenceEpsilon` while the loudest raw tap channel was above it: "the converter outputs silence".
    var silentOutputWhileInputMoves = 0
    /* v6.8.8 Gate A2: which tap channel feeds the recognizer (A2-4, RecognizerChannelPicker: the converter's channel map
       is always set by LocAI), how that pick was made (a RECOGNIZER_CHANNEL_… code), the re-picks used this capture, and
       why echo cancellation was requested but not turned on (A2-5, a VP_NOT_ENABLED_… code). Numbers and codes only. */
    var recognizerChannel: Int? = nil
    var recognizerChannelPick: String? = nil
    var channelRepicks = 0
    var voiceProcessingNotEnabledReason: String? = nil
    /* v6.8.8 close (F12): where her generated sentences played during this capture (a PLAYBACK_ROUTE_… code for the
       last one, and a count per route), the last refusal (a PLAYBACK_REFUSED_… code), and how many of her sentences
       ended because the listening engine stopped or was replaced. Counts and codes only. */
    var playbackRouteLast: String? = nil
    var playbackRouteListening = 0
    var playbackRouteSeparate = 0
    var playbackRouteRefused: String? = nil
    var playbackEndedByCapture = 0
    /* v6.8.8.6 session 6B (C6): the start's timing on the Mac's clock, in ms since the session was asked for (the page's
       askedAt, else the start command reaching LocAI Voice). stagesMs: when each start stage ended; firstFrameMs: the first
       PCM handed to the recognizer; restartsMs: each capture restart (settle re-tap or reopen) when it ended;
       lastRestartAudioMs: the recognizer's audio clock at the last restart's end; firstWordAudioMs: where his first
       recognised word began on that clock; settledMs: capture settled ("listening" may be shown). Numbers only. */
    var askedAtMs: Double? = nil
    var stagesMs: [(stage: String, ms: Int)] = []
    var firstFrameMs: Int? = nil
    var restartsMs: [Int] = []
    var lastRestartAudioMs: Int? = nil
    var firstWordAudioMs: Int? = nil
    var settledMs: Int? = nil
    /// v6.8.8.8 s8 (V1): restarts that ended after "listening" was shown (the risk the event-led wait takes, counted), and
    /// whether "listening" came at the first audio (no configuration change seen) rather than after the settle window.
    var restartsAfterListening = 0
    var listeningAtFirstAudio: Bool? = nil

    func sinceAsked(_ nowMs: Double) -> Int? { askedAtMs.map { max(0, Int((nowMs - $0).rounded())) } }
    mutating func noteStage(_ stage: String, nowMs: Double) { if stagesMs.count < 12, let ms = sinceAsked(nowMs) { stagesMs.append((stage, ms)) } }
    mutating func noteRestart(nowMs: Double, audioMs: Int) {
        if restartsMs.count < 16, let ms = sinceAsked(nowMs) { restartsMs.append(ms) }
        lastRestartAudioMs = audioMs
        if settledMs != nil { restartsAfterListening += 1 }   // V1
    }
    /// The first recognised word of the session only; true when this call recorded it.
    mutating func noteFirstWord(audioMs: Int) -> Bool { guard firstWordAudioMs == nil else { return false }; firstWordAudioMs = audioMs; return true }
    mutating func noteSettled(nowMs: Double) { if settledMs == nil { settledMs = sinceAsked(nowMs); listeningAtFirstAudio = configChanges == 0 } }
    var restartsFirst10s: Int { restartsMs.filter { $0 <= 10_000 }.count }
    /// Whether his first recognised word began before the last restart ended (nil until a word; false with no restart).
    var firstWordBeforeLastRestart: Bool? {
        guard let w = firstWordAudioMs else { return nil }
        guard let r = lastRestartAudioMs else { return false }
        return w < r
    }
    func timing() -> [String: Any] {
        let opt: (Int?) -> Any = { v in v.map { $0 as Any } ?? NSNull() }
        var stages: [String: Int] = [:]
        for s in stagesMs where stages[s.stage] == nil { stages[s.stage] = s.ms }
        return ["askedAt": askedAtMs.map { Int($0.rounded()) as Any } ?? NSNull(), "stagesMs": stages,
                "askToFirstFrameMs": opt(firstFrameMs), "askToSettledMs": opt(settledMs), "restartsMs": restartsMs,
                "restartsFirst10s": restartsFirst10s, "lastRestartAudioMs": opt(lastRestartAudioMs), "firstWordAudioMs": opt(firstWordAudioMs),
                "firstWordBeforeLastRestart": firstWordBeforeLastRestart.map { $0 as Any } ?? NSNull(),
                "restartsAfterListening": restartsAfterListening, "listeningAtFirstAudio": listeningAtFirstAudio.map { $0 as Any } ?? NSNull(), "configChanges": configChanges]
    }

    mutating func notePlaybackRoute(_ route: String, refused: String?) {
        playbackRouteLast = route
        if route == PLAYBACK_ROUTE_LISTENING { playbackRouteListening += 1 } else { playbackRouteSeparate += 1 }
        if let refused { playbackRouteRefused = refused }
    }

    mutating func noteRecognizerChannel(_ channel: Int, pick: String, repicks: Int) {
        recognizerChannel = channel; recognizerChannelPick = pick; channelRepicks = repicks
    }

    mutating func noteBound(_ stage: String, _ uid: String?) { if bound.count < 16 { bound.append((stage, uid)) } }
    mutating func noteFormats(hwRate: Double, hwChannels: Int, nodeRate: Double, nodeChannels: Int) {
        hwFormat = (hwRate, hwChannels); nodeFormat = (nodeRate, nodeChannels)
    }
    /// One tap buffer: its own format and its loudest channel before any conversion (0…1 scale → per mille).
    mutating func noteTapBuffer(rate: Double, channels: Int, peak: Double, rms: Double) {
        tapBuffers += 1
        if firstBufferFormat == nil { firstBufferFormat = (rate, channels) }
        if peak.isFinite { rawPeakMilli = max(rawPeakMilli, peak * 1000) }
        if rms.isFinite { rawRmsMilli = max(rawRmsMilli, rms * 1000) }
    }
    mutating func noteConverterError(_ message: String) { converterErrors += 1; lastConverterError = String(message.prefix(300)) }
    mutating func noteYield(frames: Int, nowMs: Double? = nil) {
        converterOutputFrames += frames; yieldedBuffers += 1; yieldedFrames += frames
        if frames > 0 { streaming = true; if firstFrameMs == nil, let t = nowMs { firstFrameMs = sinceAsked(t) } }   // C6
    }

    /// The latest tap buffer's format and each channel's level (0…1 scale; reuses the levels onBuffer already measured).
    mutating func noteTapChannels(rate: Double, channels: Int, peaks: [Double], rms: [Double]) {
        latestBufferFormat = (rate, channels)
        let n = min(max(peaks.count, rms.count), captureDiagMaxChannels)
        while channelPeakMilli.count < n { channelPeakMilli.append(0) }
        while channelRmsMilli.count < n { channelRmsMilli.append(0) }
        for c in 0..<n {
            if c < peaks.count, peaks[c].isFinite { channelPeakMilli[c] = max(channelPeakMilli[c], peaks[c] * 1000) }
            if c < rms.count, rms[c].isFinite { channelRmsMilli[c] = max(channelRmsMilli[c], rms[c] * 1000) }
        }
    }
    /// The converter as built: input and output formats, the input's channel layout tag (0: none), channelMap, downmix.
    mutating func noteConverterBuilt(input: ConverterFormatDiag, output: ConverterFormatDiag, inputLayoutTag: Int, channelMap: [Int], downmix: Bool) {
        converterBuilds += 1
        converterInput = input; converterOutput = output
        converterInputLayoutTag = inputLayoutTag; converterChannelMap = Array(channelMap.prefix(16)); converterDownmix = downmix
    }
    /// One convert(to:error:withInputFrom:) call's AVAudioConverterOutputStatus raw value.
    mutating func noteConvertStatus(_ raw: Int) {
        lastConvertStatus = raw
        convertStatusCounts[(0...3).contains(raw) ? raw : 4] += 1
    }
    /// One converted buffer (0…1 scale): zero frames are counted; otherwise its level, and whether it was silent while
    /// the device input moved.
    mutating func noteConverted(frames: Int, peak: Double, rms: Double, inputRms: Double) {
        guard frames > 0 else { zeroFrameOutputs += 1; return }
        if peak.isFinite { outPeakMilli = max(outPeakMilli, peak * 1000) }
        if rms.isFinite { outRmsMilli = max(outRmsMilli, rms * 1000) }
        let outSilent = !rms.isFinite || rms < captureSilenceEpsilon
        if outSilent && inputRms.isFinite && inputRms > captureSilenceEpsilon { silentOutputWhileInputMoves += 1 }
    }

    func dictionary() -> [String: Any] {
        let fmt: ((rate: Double, channels: Int)?) -> Any = { f in f.map { ["sampleRate": $0.rate, "channels": $0.channels] as [String: Any] } ?? NSNull() }
        let milli: (Double) -> Double = { ($0 * 10).rounded() / 10 }
        let counts = convertStatusCounts
        let convIn: Any = converterInput.map { $0.dictionary as Any } ?? NSNull()
        let convOut: Any = converterOutput.map { $0.dictionary as Any } ?? NSNull()
        let lastStatus: Any = lastConvertStatus.map { $0 as Any } ?? NSNull()
        let statusCounts: [String: Int] = ["haveData": counts[0], "inputRanDry": counts[1], "endOfStream": counts[2], "error": counts[3], "other": counts[4]]
        let extra: [String: Any] = [
            "voiceProcessing": voiceProcessing, "latestBufferFormat": fmt(latestBufferFormat),
            "channelRmsMilli": channelRmsMilli.map(milli), "channelPeakMilli": channelPeakMilli.map(milli),
            "converterInput": convIn, "converterOutput": convOut,
            "converterInputLayoutTag": converterInputLayoutTag, "converterChannelMap": converterChannelMap, "converterDownmix": converterDownmix,
            "lastConvertStatus": lastStatus, "convertStatusCounts": statusCounts,
            "outPeakMilli": milli(outPeakMilli), "outRmsMilli": milli(outRmsMilli), "zeroFrameOutputs": zeroFrameOutputs,
            "silentOutputWhileInputMoves": silentOutputWhileInputMoves, "silenceEpsilonMilli": captureSilenceEpsilon * 1000]
        var d: [String: Any] = ["requestedUID": requestedUID ?? NSNull(), "bound": bound.map { ["stage": $0.stage, "uid": $0.uid ?? NSNull()] as [String: Any] },
                "hwInputFormat": fmt(hwFormat), "nodeOutputFormat": fmt(nodeFormat), "firstBufferFormat": fmt(firstBufferFormat),
                "tapBuffers": tapBuffers, "rawPeakMilli": (rawPeakMilli * 10).rounded() / 10, "rawRmsMilli": (rawRmsMilli * 10).rounded() / 10,
                "converterBuilds": converterBuilds, "converterOutputFrames": converterOutputFrames, "converterErrors": converterErrors,
                "lastConverterError": lastConverterError ?? NSNull(), "yieldedBuffers": yieldedBuffers, "yieldedFrames": yieldedFrames,
                "recognizerResults": recognizerResults, "inputSilentFired": inputSilentFired, "configChanges": configChanges,
                "route": route ?? NSNull(), "recoveries": recoveries, "reroutes": reroutes, "streaming": streaming]
        for (k, v) in extra { d[k] = v }
        d["recognizerChannel"] = recognizerChannel.map { $0 as Any } ?? NSNull()
        d["recognizerChannelPick"] = recognizerChannelPick.map { $0 as Any } ?? NSNull()
        d["channelRepicks"] = channelRepicks
        d["voiceProcessingNotEnabledReason"] = voiceProcessingNotEnabledReason.map { $0 as Any } ?? NSNull()
        d["playbackRouteLast"] = playbackRouteLast.map { $0 as Any } ?? NSNull()
        d["playbackRouteListening"] = playbackRouteListening
        d["playbackRouteSeparate"] = playbackRouteSeparate
        d["playbackRouteRefused"] = playbackRouteRefused.map { $0 as Any } ?? NSNull()
        d["playbackEndedByCapture"] = playbackEndedByCapture
        d["timing"] = timing()   // v6.8.8.6 session 6B (C6)
        return d
    }
}

/// At most this many tap channels are kept in the capture record (the meter measures at most 8).
let captureDiagMaxChannels = 8
/// Below this RMS (0…1 scale; 0.5 per mille, about −66 dBFS) a buffer counts as silent; above it the input "moves".
let captureSilenceEpsilon = 0.0005

/// One AVAudioFormat as scalars (the converter's input or output, as built). Foundation only.
struct ConverterFormatDiag: Equatable {
    var sampleRate: Double
    var channels: Int
    var interleaved: Bool
    var sampleFormat: String      // "float32" · "int16" · "int32" · "float64" · "other"
    var dictionary: [String: Any] { ["sampleRate": sampleRate, "channels": channels, "interleaved": interleaved, "sampleFormat": sampleFormat] }
}

/* ── Owner-Mac round 5 (final iPhone microphone corrective, 2026-10-27) ─────────────────────────────────────────────
   Evidence: with the iPhone as macOS's default input and TAI on System default, TAI heard and conversed (67 tap buffers,
   107,148 frames, 21 results). With the iPhone chosen explicitly: the right device stayed bound, but the hardware ran at
   48 kHz while the input node still reported 44.1 kHz, and the tap never fired once. An AVAudioEngine input node cannot
   resample, so a node format left over from the previous device delivers nothing. The route is now decided before any
   engine exists; every capture graph is a fresh engine; an explicit device's node rate is aligned to the hardware and
   validated before the tap; and "streaming" is only claimed once real buffers reach the recognizer. */

/// How a capture reaches the owner's preferred microphone.
/// `effective`: "system-default" (no preference: follow macOS), "preferred-is-default" (the preferred microphone IS
/// macOS's current default input: use the proven default path, no device override), "explicit" (set the device on a
/// fresh engine), or "unavailable" (the preferred microphone is not connected).
struct CaptureRoute: Equatable {
    let preferredUID: String?
    let deviceToSet: String?
    let effective: String
}

func resolveCaptureRoute(requested: String?, available: [AudioInputInfo], systemDefaultUID: String?) -> CaptureRoute {
    guard let requested, !requested.isEmpty else { return CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "system-default") }
    guard available.contains(where: { $0.uid == requested && $0.channels > 0 }) else { return CaptureRoute(preferredUID: requested, deviceToSet: nil, effective: "unavailable") }
    if requested == systemDefaultUID { return CaptureRoute(preferredUID: requested, deviceToSet: nil, effective: "preferred-is-default") }
    return CaptureRoute(preferredUID: requested, deviceToSet: requested, effective: "explicit")
}

/// A default-matched route captures the preferred microphone only while macOS keeps it as the default input. When the
/// default moves elsewhere, the capture must be re-routed to the SAME preferred microphone (never follow the new default).
func routeNeedsReroute(_ route: CaptureRoute, systemDefaultUID: String?) -> Bool {
    route.effective == "preferred-is-default" && systemDefaultUID != route.preferredUID
}
let MAX_REROUTES = 2

/// After an explicit device is set on a fresh engine: "ok" when the node already runs at the hardware rate, "align-rate"
/// when the node still reports another rate (set the input unit's client rate to the hardware's), "no-hardware-format"
/// when the device reports no usable format.
func inputFormatDecision(hwRate: Double, hwChannels: Int, nodeRate: Double, nodeChannels: Int) -> String {
    guard hwRate.isFinite, hwRate > 0, hwChannels > 0 else { return "no-hardware-format" }
    return nodeRate == hwRate && nodeChannels > 0 ? "ok" : "align-rate"
}
/// The graph may only start when the node's rate equals the hardware's (an input node cannot resample).
func inputFormatValid(hwRate: Double, hwChannels: Int, nodeRate: Double, nodeChannels: Int) -> Bool {
    inputFormatDecision(hwRate: hwRate, hwChannels: hwChannels, nodeRate: nodeRate, nodeChannels: nodeChannels) == "ok"
}

/// No audio reached the recognizer (the 5-second watchdog): one recovery on a fresh graph for the same preferred
/// microphone, then the plain "no audio" message. Never a loop.
func silentInputAction(recoveriesUsed: Int) -> String { recoveriesUsed < 1 ? "recover" : "report" }

/* ── v6.8.8 Gate A2 (A2-4): what the recognizer hears, from any microphone ──────────────────────────────────────────
   Cause (Ty's export, 2026-11-22 18:49 UTC; the same as his 4-channel failure at 14:42): with voice processing on, the
   tap gave 6 channels at 44.1 kHz in Core Audio's discrete-in-order layout (tag 9633798), every channel loud and equal
   (RMS 64.1 per mille), yet converterChannelMap was [-1], outRmsMilli 0, silentOutputWhileInputMoves 100 and
   recognizerResults 0. onBuffer built AVAudioConverter(from:to:) and set no channel map; for a discrete layout of more
   than two channels the converter mapped NO channel into the mono output and handed the recognizer silence (with 2
   channels it chose [0] and worked). The corrective: LocAI always sets the converter's channel map itself, from the
   channel this picker chooses; the converter never chooses. One channel is fed, never an average (one live mic on an
   8-input interface would lose most of its level in an average). With voice processing every channel carries the same
   processed voice, so it needs no special case. */

/// Tap buffers whose levels settle the first pick (about 0.75 s at 4096 frames, 44.1 kHz).
let RECOGNIZER_CHANNEL_SETTLE_BUFFERS = 8
/// Consecutive buffers the fed channel must stay below the silence floor while another channel moves before a re-pick.
let RECOGNIZER_CHANNEL_SILENT_BUFFERS = 16
/// Re-picks allowed per capture after the first pick is settled (never a loop between channels).
let MAX_CHANNEL_REPICKS = 3

/// How the channel feeding the recognizer was picked (the capture record's `recognizerChannelPick`).
let RECOGNIZER_CHANNEL_MONO = "mono"                              // one channel: that one
let RECOGNIZER_CHANNEL_PROVISIONAL_LOUDEST = "provisional-loudest" // before the pick settles: the loudest so far
let RECOGNIZER_CHANNEL_PROVISIONAL_FIRST = "provisional-first"     // before the pick settles, nothing above the floor yet: 0
let RECOGNIZER_CHANNEL_LOUDEST = "loudest"                         // settled: the loudest above the floor over the first buffers
let RECOGNIZER_CHANNEL_FIRST_ALL_SILENT = "first-all-silent"       // settled with nothing above the floor: 0 (a re-pick can follow)
let RECOGNIZER_CHANNEL_REPICK_SILENT = "repick-silent-channel"     // the fed channel fell silent while another moved

/// The loudest level strictly above `floor` (ties: the lowest index), or nil when none is above it.
func loudestChannel(_ levels: [Double], floor: Double) -> Int? {
    var best: Int? = nil, bestLevel = floor
    for (c, v) in levels.enumerated() where v.isFinite && v > bestLevel { best = c; bestLevel = v }
    return best
}

/// The converter's channel map: every output channel takes the picked input channel (a mono output is [k]).
func recognizerChannelMap(inputChannels: Int, outputChannels: Int, channel: Int) -> [Int] {
    let k = max(0, min(channel, max(1, inputChannels) - 1))
    return Array(repeating: k, count: max(1, outputChannels))
}

/// Picks the tap channel that feeds the recognizer from the tap's channel count and each channel's level (RMS, 0…1).
/// Before the pick settles (the first RECOGNIZER_CHANNEL_SETTLE_BUFFERS buffers) it feeds the loudest so far, or channel 0
/// while nothing is above the floor: feeding channel 0 blindly would hand the recognizer silence for the first ~0.75 s
/// whenever the voice is on another input (and lose the first words), while with equal channels (voice processing, a
/// stereo USB mic) ties resolve to channel 0 anyway. Then the pick holds; if the fed channel stays below the silence floor
/// for RECOGNIZER_CHANNEL_SILENT_BUFFERS buffers while another channel moves, it re-picks the loudest of that stretch, at
/// most MAX_CHANNEL_REPICKS times per capture. Levels only: no audio is kept.
struct RecognizerChannelPicker {
    private(set) var channel = 0
    private(set) var pick = RECOGNIZER_CHANNEL_PROVISIONAL_FIRST
    private(set) var repicks = 0
    private(set) var settled = false
    private(set) var channels = 0
    private var buffersSeen = 0
    private var sums: [Double] = []
    private var silentRun = 0
    private var runSums: [Double] = []

    /// A new input graph (or a new channel count) settles its pick again; the capture's re-pick count is kept.
    mutating func newGraph() {
        channel = 0; pick = RECOGNIZER_CHANNEL_PROVISIONAL_FIRST; settled = false; channels = 0
        buffersSeen = 0; sums = []; silentRun = 0; runSums = []
    }

    /// One tap buffer: its channel count and each measured channel's RMS (at most the meter's channels). Returns the
    /// channel to feed the recognizer.
    @discardableResult mutating func note(channels n: Int, rms: [Double], floor: Double = captureSilenceEpsilon) -> Int {
        let count = max(1, n)
        if count != channels { newGraph(); channels = count }   // a new channel count settles again; re-picks are kept
        if count == 1 { channel = 0; pick = RECOGNIZER_CHANNEL_MONO; settled = true; return 0 }
        let measured = min(count, rms.count)
        let lv: [Double] = (0..<measured).map { rms[$0].isFinite ? max(0, rms[$0]) : 0 }
        if !settled {
            while sums.count < lv.count { sums.append(0) }
            for c in 0..<lv.count { sums[c] += lv[c] }
            buffersSeen += 1
            let seen = Double(buffersSeen)
            let loud = loudestChannel(sums.map { $0 / seen }, floor: floor)
            channel = loud ?? 0
            if buffersSeen >= RECOGNIZER_CHANNEL_SETTLE_BUFFERS {
                settled = true
                pick = loud == nil ? RECOGNIZER_CHANNEL_FIRST_ALL_SILENT : RECOGNIZER_CHANNEL_LOUDEST
            } else {
                pick = loud == nil ? RECOGNIZER_CHANNEL_PROVISIONAL_FIRST : RECOGNIZER_CHANNEL_PROVISIONAL_LOUDEST
            }
            return channel
        }
        let fed = channel < lv.count ? lv[channel] : 0
        guard fed < floor, let moving = loudestChannel(lv, floor: floor), moving != channel else {
            silentRun = 0; runSums = []; return channel
        }
        silentRun += 1
        while runSums.count < lv.count { runSums.append(0) }
        for c in 0..<lv.count { runSums[c] += lv[c] }
        if silentRun >= RECOGNIZER_CHANNEL_SILENT_BUFFERS {
            let run = Double(silentRun)
            if repicks < MAX_CHANNEL_REPICKS, let next = loudestChannel(runSums.map { $0 / run }, floor: floor), next != channel {
                channel = next; repicks += 1; pick = RECOGNIZER_CHANNEL_REPICK_SILENT
            }
            silentRun = 0; runSums = []
        }
        return channel
    }
}
