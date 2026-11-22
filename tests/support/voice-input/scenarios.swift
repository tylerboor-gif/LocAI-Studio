// LocAI v6.8.6 Gate E — Linux simulation of Voice/InputChoice.swift (assembled by scripts/tai-native/voice-input-sim.mjs).
// Pure decisions only; the Core Audio calls (AudioInputs.swift) are owner-Mac VERIFY items.

func emit(_ o: [String: Any]) { let d = try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys]); print(String(decoding: d, as: UTF8.self)) }
let usb = AudioInputInfo(uid: "usb-1", name: "Studio Interface", transport: "usb ", isDefault: true, channels: 2)
let phone = AudioInputInfo(uid: "cc-1", name: "Ty’s iPhone Microphone", transport: "ccwl", isDefault: false, channels: 1)
let outOnly = AudioInputInfo(uid: "hdmi", name: "Display Audio", transport: "hdmi", isDefault: false, channels: 0)
let all = [usb, phone, outOnly]

func row(_ id: String, _ ok: Bool, _ extra: [String: Any] = [:]) { var r = extra; r["scenario"] = id; r["correct"] = ok; emit(r) }

row("E1-kinds", audioInputKind(transport: "ccwl", name: "x") == "iphone" && audioInputKind(transport: "ccwd", name: "x") == "iphone" && audioInputKind(transport: "????", name: "Ty's iPhone Microphone") == "iphone"
    && audioInputKind(transport: "bltn", name: "MacBook Pro Microphone") == "built-in" && audioInputKind(transport: "usb ", name: "Interface") == "usb" && audioInputKind(transport: "blue", name: "AirPods") == "bluetooth")
row("E2-fourcc", fourCC(0x626c746e) == "bltn" && fourCC(0x75736220) == "usb " && fourCC(0) == "????")
let def = resolveAudioInput(requested: nil, available: all), chosen = resolveAudioInput(requested: "cc-1", available: all), gone = resolveAudioInput(requested: "cc-9", available: all), noIn = resolveAudioInput(requested: "hdmi", available: all)
row("E3-resolution", def.uid == nil && !def.fellBack && def.reason == "system-default" && chosen.uid == "cc-1" && !chosen.fellBack && gone.uid == nil && gone.fellBack && gone.reason == "not-available" && noIn.fellBack,
    ["gone": gone.reason])
let keep = voiceProcessingReport(requestedUID: "cc-1", actualUID: "cc-1", requested: true, enabled: true, error: nil)
let over = voiceProcessingReport(requestedUID: "cc-1", actualUID: "VPAUAggregate-1", requested: true, enabled: true, error: nil)
let failed = voiceProcessingReport(requestedUID: nil, actualUID: "usb-1", requested: true, enabled: false, error: "Error -10875")
let defVP = voiceProcessingReport(requestedUID: nil, actualUID: "VPAUAggregate-1", requested: true, enabled: true, error: nil)
row("E4-voice-processing-override", keep["overridesDevice"] == nil && over["overridesDevice"] as? Bool == true && (over["reason"] as? String ?? "").contains("not used")
    && failed["enabled"] as? Bool == false && (failed["error"] as? String) == "Error -10875" && defVP["overridesDevice"] == nil)
let rows = inputRows(all)
row("E5-rows-only-inputs", rows.count == 2 && rows.first?["kind"] as? String == "usb" && rows.last?["kind"] as? String == "iphone", ["count": rows.count])
row("E6-lost", chosenInputLost(chosenUID: "cc-1", available: [usb]) && !chosenInputLost(chosenUID: "cc-1", available: all) && !chosenInputLost(chosenUID: nil, available: []))
// Owner-Mac round 2: a configuration change while the chosen iPhone mic settles restarts the engine instead of stopping.
row("E7-settling-is-not-loss", configurationChangeAction(chosenUID: "cc-1", available: all, msSinceStart: 300, restartsSoFar: 0) == "restart"
    && configurationChangeAction(chosenUID: "cc-1", available: [usb], msSinceStart: 300, restartsSoFar: 0) == "input-lost"
    && configurationChangeAction(chosenUID: "cc-1", available: all, msSinceStart: 9000, restartsSoFar: 0) == "device-lost"
    && configurationChangeAction(chosenUID: "cc-1", available: all, msSinceStart: 300, restartsSoFar: 3) == "device-lost"
    && configurationChangeAction(chosenUID: nil, available: all, msSinceStart: 300, restartsSoFar: 0) == "restart")
row("E8-start-retries-only-for-a-present-chosen-input", engineStartRetryDelayMs(attempt: 1, chosenUID: "cc-1", available: all) == 500
    && engineStartRetryDelayMs(attempt: 4, chosenUID: "cc-1", available: all) == 2500 && engineStartRetryDelayMs(attempt: 5, chosenUID: "cc-1", available: all) == nil
    && engineStartRetryDelayMs(attempt: 1, chosenUID: nil, available: all) == nil && engineStartRetryDelayMs(attempt: 1, chosenUID: "cc-1", available: [usb]) == nil)
// Owner-Mac round 4 (planner corrective): prepare before reading formats; tap with format nil; converter from the first
// real buffer; a settle restart re-checks the bound device and re-applies the owner's choice only when macOS moved it.
let startPlan = captureStartPlan(selectsDevice: true, voiceProcessing: false)
row("E9-start-order", startPlan == ["selectInput", "prepare", "readFormats", "resetConverter", "installTapNilFormat", "start"]
    && captureStartPlan(selectsDevice: false, voiceProcessing: true) == ["voiceProcessing", "prepare", "readFormats", "resetConverter", "installTapNilFormat", "start"]
    && startPlan.firstIndex(of: "prepare")! < startPlan.firstIndex(of: "readFormats")!, ["plan": startPlan])
let moved = settleRestartPlan(chosenUID: "cc-1", boundUID: "usb-1"), kept = settleRestartPlan(chosenUID: "cc-1", boundUID: "cc-1"), dflt = settleRestartPlan(chosenUID: nil, boundUID: "usb-1")
row("E10-restart-rebinds-only-when-moved", moved == ["removeTap", "reselect", "prepare", "readFormats", "resetConverter", "installTapNilFormat", "start"]
    && kept == ["removeTap", "prepare", "readFormats", "resetConverter", "installTapNilFormat", "start"] && dflt == kept
    && settleRestartPlan(chosenUID: "cc-1", boundUID: nil).contains("reselect"), ["moved": moved])
var cd = CaptureDiag(); cd.requestedUID = "cc-1"; cd.noteBound("selected", "cc-1"); cd.noteBound("prepared", "cc-1")
cd.noteFormats(hwRate: 48000, hwChannels: 1, nodeRate: 48000, nodeChannels: 1)
cd.noteTapBuffer(rate: 48000, channels: 1, peak: 0.0123, rms: 0.004); cd.noteTapBuffer(rate: 48000, channels: 1, peak: 0.002, rms: .nan)
cd.converterBuilds = 1; cd.noteYield(frames: 1365); cd.noteConverterError(String(repeating: "x", count: 500))
let dd = cd.dictionary()
row("E11-capture-diag", dd["tapBuffers"] as? Int == 2 && dd["rawPeakMilli"] as? Double == 12.3 && dd["rawRmsMilli"] as? Double == 4
    && dd["yieldedFrames"] as? Int == 1365 && dd["converterErrors"] as? Int == 1 && (dd["lastConverterError"] as? String)?.count == 300
    && ((dd["firstBufferFormat"] as? [String: Any])?["sampleRate"] as? Double) == 48000 && (dd["bound"] as? [[String: Any]])?.count == 2
    && JSONSerialization.isValidJSONObject(dd), ["diag": "\(dd)".prefix(200)])
// v6.8.7.5 Gate A item 1: echo cancellation on, four tap channels moving, the recognizer hearing nothing. The record
// names where the signal is lost: per-channel levels, the converter as built, convert statuses, the converted level.
var vp = CaptureDiag()
let vpEmpty = vp.dictionary()
vp.voiceProcessing = true
vp.noteTapChannels(rate: 48000, channels: 4, peaks: [0.2, 0.1, 0.0, 0.05], rms: [0.03, 0.01, 0.0, .nan])
vp.noteTapChannels(rate: 48000, channels: 4, peaks: [0.1, 0.3, 0.0, 0.01], rms: [0.02, 0.04, 0.0, 0.002])
vp.noteTapChannels(rate: 48000, channels: 10, peaks: Array(repeating: 0.01, count: 10), rms: Array(repeating: 0.001, count: 10))
vp.noteConverterBuilt(input: ConverterFormatDiag(sampleRate: 48000, channels: 4, interleaved: false, sampleFormat: "float32"),
                      output: ConverterFormatDiag(sampleRate: 16000, channels: 1, interleaved: true, sampleFormat: "int16"),
                      inputLayoutTag: 0, channelMap: [0], downmix: false)
vp.noteConvertStatus(0); vp.noteConvertStatus(0); vp.noteConvertStatus(1); vp.noteConvertStatus(3); vp.noteConvertStatus(9)
vp.noteConverted(frames: 1365, peak: 0, rms: 0, inputRms: 0.03)            // silent output while the input moves
vp.noteConverted(frames: 1365, peak: 0.0001, rms: 0.0001, inputRms: 0.0002) // both quiet: not counted
vp.noteConverted(frames: 1365, peak: 0.25, rms: 0.0204, inputRms: 0.03)     // real output
vp.noteConverted(frames: 0, peak: 0, rms: 0, inputRms: 0.03)               // zero frames: counted apart
let vd = vp.dictionary()
let statusCounts = vd["convertStatusCounts"] as? [String: Int]
let convIn = vd["converterInput"] as? [String: Any], convOut = vd["converterOutput"] as? [String: Any]
row("E11b-capture-diag-converter", vpEmpty["voiceProcessing"] as? Bool == false && vpEmpty["converterInput"] is NSNull && vpEmpty["lastConvertStatus"] is NSNull
    && (vpEmpty["channelRmsMilli"] as? [Double]) == []
    && vd["voiceProcessing"] as? Bool == true
    && (vd["latestBufferFormat"] as? [String: Any])?["channels"] as? Int == 10
    && (vd["channelPeakMilli"] as? [Double]) == [200, 300, 10, 50, 10, 10, 10, 10]
    && (vd["channelRmsMilli"] as? [Double]) == [30, 40, 1, 2, 1, 1, 1, 1]
    && convIn?["channels"] as? Int == 4 && convIn?["sampleFormat"] as? String == "float32" && convIn?["interleaved"] as? Bool == false
    && convOut?["sampleRate"] as? Double == 16000 && convOut?["channels"] as? Int == 1
    && vd["converterInputLayoutTag"] as? Int == 0 && (vd["converterChannelMap"] as? [Int]) == [0] && vd["converterDownmix"] as? Bool == false
    && vp.converterBuilds == 1
    && vd["lastConvertStatus"] as? Int == 9
    && statusCounts == ["haveData": 2, "inputRanDry": 1, "endOfStream": 0, "error": 1, "other": 1]
    && vd["outPeakMilli"] as? Double == 250 && vd["outRmsMilli"] as? Double == 20.4
    && vd["zeroFrameOutputs"] as? Int == 1 && vd["silentOutputWhileInputMoves"] as? Int == 1 && vd["silenceEpsilonMilli"] as? Double == 0.5
    && dd["voiceProcessing"] as? Bool == false && dd["silentOutputWhileInputMoves"] as? Int == 0
    && JSONSerialization.isValidJSONObject(vd), ["diag": "\(vd)".prefix(200)])
// Owner-Mac round 5 (final corrective): route before engine; default-matched preferred mic uses the proven default path.
let phoneDefault = AudioInputInfo(uid: "cc-1", name: "Ty’s iPhone Microphone", transport: "ccwl", isDefault: true, channels: 1)
let r1 = resolveCaptureRoute(requested: "cc-1", available: [usb, phoneDefault], systemDefaultUID: "cc-1")
let r2 = resolveCaptureRoute(requested: nil, available: all, systemDefaultUID: "usb-1")
let r3 = resolveCaptureRoute(requested: "cc-1", available: all, systemDefaultUID: "usb-1")
let r4 = resolveCaptureRoute(requested: "cc-9", available: all, systemDefaultUID: "usb-1")
row("E12-routes", r1 == CaptureRoute(preferredUID: "cc-1", deviceToSet: nil, effective: "preferred-is-default")
    && r2 == CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "system-default")
    && r3 == CaptureRoute(preferredUID: "cc-1", deviceToSet: "cc-1", effective: "explicit")
    && r4.effective == "unavailable" && r4.deviceToSet == nil && r4.preferredUID == "cc-9"
    && resolveCaptureRoute(requested: "hdmi", available: all, systemDefaultUID: "hdmi").effective == "unavailable", ["r1": r1.effective, "r3": r3.effective])
row("E13-explicit-format-validation", inputFormatDecision(hwRate: 48000, hwChannels: 1, nodeRate: 44100, nodeChannels: 1) == "align-rate"
    && inputFormatDecision(hwRate: 48000, hwChannels: 1, nodeRate: 48000, nodeChannels: 1) == "ok"
    && inputFormatDecision(hwRate: 0, hwChannels: 1, nodeRate: 44100, nodeChannels: 1) == "no-hardware-format"
    && inputFormatDecision(hwRate: .nan, hwChannels: 1, nodeRate: 44100, nodeChannels: 1) == "no-hardware-format"
    && !inputFormatValid(hwRate: 48000, hwChannels: 1, nodeRate: 44100, nodeChannels: 1) && inputFormatValid(hwRate: 44100, hwChannels: 1, nodeRate: 44100, nodeChannels: 1))
var started = CaptureDiag(); started.noteBound("started", "cc-1")
let notYet = started.dictionary()["streaming"] as? Bool
started.noteTapBuffer(rate: 48000, channels: 1, peak: 0.01, rms: 0.002)
let tapOnly = started.dictionary()["streaming"] as? Bool
started.noteYield(frames: 1365)
row("E14-streaming-only-with-pcm", notYet == false && tapOnly == false && started.dictionary()["streaming"] as? Bool == true)
row("E15-recovery-is-bounded-and-same-device", silentInputAction(recoveriesUsed: 0) == "recover" && silentInputAction(recoveriesUsed: 1) == "report" && silentInputAction(recoveriesUsed: 5) == "report"
    && routeNeedsReroute(r1, systemDefaultUID: "usb-1") && !routeNeedsReroute(r1, systemDefaultUID: "cc-1") && !routeNeedsReroute(r2, systemDefaultUID: "usb-1") && !routeNeedsReroute(r3, systemDefaultUID: "cc-1")
    && MAX_REROUTES == 2
    && resolveCaptureRoute(requested: r1.preferredUID, available: all, systemDefaultUID: "usb-1") == CaptureRoute(preferredUID: "cc-1", deviceToSet: "cc-1", effective: "explicit")
    && resolveCaptureRoute(requested: r1.preferredUID, available: [usb], systemDefaultUID: "usb-1").effective == "unavailable")
