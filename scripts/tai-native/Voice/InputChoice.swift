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

/// After enabling Apple voice processing, did the engine keep the chosen device? Voice processing may replace the
/// input with its own aggregate device (VERIFY); then that combination is reported, never presented as working.
func voiceProcessingReport(requestedUID: String?, actualUID: String?, requested: Bool, enabled: Bool, error: String?) -> [String: Any] {
    var r: [String: Any] = ["requested": requested, "enabled": enabled]
    if let error { r["error"] = String(error.prefix(300)) }
    if requested && enabled, let requestedUID, actualUID != requestedUID {
        r["overridesDevice"] = true
        r["reason"] = "Echo cancellation replaced the chosen microphone on this Mac, so this combination is not used."
    }
    return r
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
func configurationChangeAction(chosenUID: String?, available: [AudioInputInfo], msSinceStart: Int, restartsSoFar: Int) -> String {
    if chosenInputLost(chosenUID: chosenUID, available: available) { return "input-lost" }
    if msSinceStart <= INPUT_SETTLE_MS && restartsSoFar < 3 { return "restart" }
    return "device-lost"
}

/// Whether to try engine.start() again, and after how long. Only an owner-chosen input that is still present gets
/// retries (a Continuity microphone can take a few seconds to start running); at most 5 attempts, about 6 s in all.
func engineStartRetryDelayMs(attempt: Int, chosenUID: String?, available: [AudioInputInfo]) -> Int? {
    guard let chosenUID, available.contains(where: { $0.uid == chosenUID }), attempt < 5 else { return nil }
    return [500, 1000, 1500, 2500][min(attempt - 1, 3)]
}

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
    mutating func noteYield(frames: Int) { converterOutputFrames += frames; yieldedBuffers += 1; yieldedFrames += frames; if frames > 0 { streaming = true } }

    func dictionary() -> [String: Any] {
        let fmt: ((rate: Double, channels: Int)?) -> Any = { f in f.map { ["sampleRate": $0.rate, "channels": $0.channels] as [String: Any] } ?? NSNull() }
        return ["requestedUID": requestedUID ?? NSNull(), "bound": bound.map { ["stage": $0.stage, "uid": $0.uid ?? NSNull()] as [String: Any] },
                "hwInputFormat": fmt(hwFormat), "nodeOutputFormat": fmt(nodeFormat), "firstBufferFormat": fmt(firstBufferFormat),
                "tapBuffers": tapBuffers, "rawPeakMilli": (rawPeakMilli * 10).rounded() / 10, "rawRmsMilli": (rawRmsMilli * 10).rounded() / 10,
                "converterBuilds": converterBuilds, "converterOutputFrames": converterOutputFrames, "converterErrors": converterErrors,
                "lastConverterError": lastConverterError ?? NSNull(), "yieldedBuffers": yieldedBuffers, "yieldedFrames": yieldedFrames,
                "recognizerResults": recognizerResults, "inputSilentFired": inputSilentFired, "configChanges": configChanges,
                "route": route ?? NSNull(), "recoveries": recoveries, "reroutes": reroutes, "streaming": streaming]
    }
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
