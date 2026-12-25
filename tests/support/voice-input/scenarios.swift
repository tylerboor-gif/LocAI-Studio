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
/* v6.8.8 Gate A2 (A2-5) — a CHANGED expectation, not a weakened test. This row used to assert overridesDevice when the
   engine's input after voice processing was not the chosen mic. With voice processing on, the engine always reports
   Apple's own device (CADefaultDeviceAggregate-… or BuiltInSpeakerDevice), never the mic, so that flag fired for every
   mic chosen by name that was not the Mac's input (Ty's export, 2026-11-22 18:52 UTC), and LocAI then turned voice
   processing on and off again on one engine. Apple's voice processing listens through the Mac's input; so now a mic
   chosen by name that is not the Mac's input never turns it on, and the report says why with a code. System default and
   a chosen mic that IS the Mac's input turn it on as before; a failure still carries its error. */
let vpRouteExplicit = CaptureRoute(preferredUID: "cc-1", deviceToSet: "cc-1", effective: "explicit")
let vpRouteDefault = CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "system-default")
let vpRouteMacInput = CaptureRoute(preferredUID: "usb-1", deviceToSet: nil, effective: "preferred-is-default")
let skipPlan = voiceProcessingPlan(route: vpRouteExplicit, requested: true)
let skipped = voiceProcessingReport(requested: true, enabled: false, notEnabledReason: skipPlan.notEnabledReason, error: nil)
let onDefault = voiceProcessingReport(requested: true, enabled: true, notEnabledReason: voiceProcessingPlan(route: vpRouteDefault, requested: true).notEnabledReason, error: nil)
let failed = voiceProcessingReport(requested: true, enabled: false, notEnabledReason: nil, error: "Error -10875")
let notAsked = voiceProcessingReport(requested: false, enabled: false, notEnabledReason: voiceProcessingPlan(route: vpRouteExplicit, requested: false).notEnabledReason, error: nil)
row("E4-voice-processing-override", skipPlan == VoiceProcessingPlan(turnOn: false, notEnabledReason: "chosen-mic-not-mac-input")
    && voiceProcessingPlan(route: vpRouteDefault, requested: true) == VoiceProcessingPlan(turnOn: true, notEnabledReason: nil)
    && voiceProcessingPlan(route: vpRouteMacInput, requested: true) == VoiceProcessingPlan(turnOn: true, notEnabledReason: nil)
    && voiceProcessingPlan(route: vpRouteExplicit, requested: false) == VoiceProcessingPlan(turnOn: false, notEnabledReason: nil)
    && skipped["requested"] as? Bool == true && skipped["enabled"] as? Bool == false && skipped["notEnabledReason"] as? String == "chosen-mic-not-mac-input"
    && skipped["overridesDevice"] == nil && skipped["reason"] == nil && skipped["error"] == nil && skipped.count == 3
    && onDefault["enabled"] as? Bool == true && onDefault["notEnabledReason"] == nil && onDefault["overridesDevice"] == nil
    && failed["enabled"] as? Bool == false && (failed["error"] as? String) == "Error -10875" && failed["notEnabledReason"] == nil
    && notAsked.count == 2 && notAsked["requested"] as? Bool == false, ["skipped": skipped["notEnabledReason"] as? String ?? ""])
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
/* v6.8.8 Gate A2 (A2-4): which tap channel feeds the recognizer. Cause (Ty's export, 2026-11-22 18:49 UTC): 6 equal, loud
   channels in a discrete layout, a converter left to choose mapped none ([-1]) and the recognizer heard silence. LocAI
   now always picks one channel and sets the map itself; never an average. Levels are RMS on the 0…1 scale. */
func feed(_ p: inout RecognizerChannelPicker, _ channels: Int, _ rms: [Double], _ times: Int) -> Int {
    var c = p.channel
    for _ in 0..<times { c = p.note(channels: channels, rms: rms) }
    return c
}
var monoPick = RecognizerChannelPicker()
row("E16-channel-mono", feed(&monoPick, 1, [0.03], 1) == 0 && monoPick.pick == "mono" && monoPick.settled
    && feed(&monoPick, 1, [0], 40) == 0 && monoPick.repicks == 0 && recognizerChannelMap(inputChannels: 1, outputChannels: 1, channel: 0) == [0])
// A stereo USB mic (Ty's Blue Yeti): both sides carry the same voice; ties resolve to channel 0 from the first buffer.
var yeti = RecognizerChannelPicker()
let yetiFirst = feed(&yeti, 2, [0.0641, 0.0641], 1), yetiFirstPick = yeti.pick
row("E17-channel-stereo-equal", yetiFirst == 0 && yetiFirstPick == "provisional-loudest" && feed(&yeti, 2, [0.0641, 0.0641], RECOGNIZER_CHANNEL_SETTLE_BUFFERS - 1) == 0
    && yeti.settled && yeti.pick == "loudest" && recognizerChannelMap(inputChannels: 2, outputChannels: 1, channel: yeti.channel) == [0], ["pick": yeti.pick])
// Stereo with only one side live (a mono mic on input 2 of a two-input interface): that side, from the first buffer.
var oneSide = RecognizerChannelPicker()
let oneSideFirst = feed(&oneSide, 2, [0.0, 0.03], 1)
row("E18-channel-stereo-one-side-live", oneSideFirst == 1 && feed(&oneSide, 2, [0.0001, 0.03], RECOGNIZER_CHANNEL_SETTLE_BUFFERS) == 1
    && oneSide.settled && oneSide.pick == "loudest" && recognizerChannelMap(inputChannels: 2, outputChannels: 1, channel: oneSide.channel) == [1])
// Voice processing: 4 and 6 channels in Core Audio's discrete-in-order layout, every channel the same processed voice
// (Ty's 14:42 and 18:49 exports). The map is LocAI's [0], never the converter's [-1]; no special case for voice processing.
var vp4 = RecognizerChannelPicker(), vp6 = RecognizerChannelPicker()
let vp4ch = feed(&vp4, 4, Array(repeating: 0.0641, count: 4), RECOGNIZER_CHANNEL_SETTLE_BUFFERS)
let vp6ch = feed(&vp6, 6, Array(repeating: 0.0641, count: 6), RECOGNIZER_CHANNEL_SETTLE_BUFFERS)
let vp6map = recognizerChannelMap(inputChannels: 6, outputChannels: 1, channel: vp6ch)
row("E19-channel-voice-processing-discrete-4-and-6", vp4ch == 0 && vp6ch == 0 && vp4.pick == "loudest" && vp6.pick == "loudest"
    && recognizerChannelMap(inputChannels: 4, outputChannels: 1, channel: vp4ch) == [0] && vp6map == [0] && !vp6map.contains(-1)
    && feed(&vp6, 6, Array(repeating: 0.0641, count: 6), 100) == 0 && vp6.repicks == 0, ["map": vp6map])
// An 8-input interface with the one live mic on input 3 (counting from 1), which is channel INDEX 2; the other seven
// inputs carry only their noise floor (below the silence floor). Fed from the first buffer, settled, never averaged: the
// map names one source channel (an average over 8 would lose most of the mic's level). A start in a silent room settles
// on channel 0 and the first words on input 3 re-pick it.
let interfaceRms: [Double] = [0.0001, 0.0002, 0.025, 0.0001, 0.0, 0.0001, 0.0, 0.0002]
var interface8 = RecognizerChannelPicker()
let i8first = feed(&interface8, 8, interfaceRms, 1), i8firstPick = interface8.pick
let i8settled = feed(&interface8, 8, interfaceRms, RECOGNIZER_CHANNEL_SETTLE_BUFFERS)
var quietStart = RecognizerChannelPicker()
let quietSettled = feed(&quietStart, 8, Array(repeating: 0.0, count: 8), RECOGNIZER_CHANNEL_SETTLE_BUFFERS), quietPick = quietStart.pick
let quietThenVoice = feed(&quietStart, 8, interfaceRms, RECOGNIZER_CHANNEL_SILENT_BUFFERS)
let i8monoMap: [Int] = recognizerChannelMap(inputChannels: 8, outputChannels: 1, channel: i8settled)
let i8stereoMap: [Int] = recognizerChannelMap(inputChannels: 8, outputChannels: 2, channel: i8settled)
row("E20-channel-8-input-mic-on-input-3", i8first == 2 && i8firstPick == "provisional-loudest" && i8settled == 2 && interface8.pick == "loudest"
    && i8monoMap == [2] && i8stereoMap == [2, 2]
    && quietSettled == 0 && quietPick == "first-all-silent" && quietThenVoice == 2 && quietStart.repicks == 1 && quietStart.pick == "repick-silent-channel",
    ["inputIndex": i8settled])
// The fed channel falls silent while another moves: one re-pick after RECOGNIZER_CHANNEL_SILENT_BUFFERS buffers, not before;
// a silent room (nothing moving) never re-picks.
var drop = RecognizerChannelPicker()
let dropSettled = feed(&drop, 2, [0.03, 0.0002], RECOGNIZER_CHANNEL_SETTLE_BUFFERS)
let dropAlmost = feed(&drop, 2, [0.0001, 0.03], RECOGNIZER_CHANNEL_SILENT_BUFFERS - 1), dropAlmostRepicks = drop.repicks
let dropAfter = feed(&drop, 2, [0.0001, 0.03], 1)
let dropBothMove = feed(&drop, 2, [0.02, 0.03], 5), dropRoomSilent = feed(&drop, 2, [0.0, 0.0], 60)
row("E21-channel-repick-once-when-fed-channel-falls-silent", dropSettled == 0 && dropAlmost == 0 && dropAlmostRepicks == 0 && dropAfter == 1
    && drop.repicks == 1 && drop.pick == "repick-silent-channel" && dropBothMove == 1 && dropRoomSilent == 1 && drop.repicks == 1, ["repicks": drop.repicks])
// Re-picks stop at the bound (MAX_CHANNEL_REPICKS per capture); a new graph settles again but keeps the capture's count.
var flip = RecognizerChannelPicker()
let onA: [Double] = [0.03, 0.0, 0.0], onB: [Double] = [0.0, 0.03, 0.0]
var flips: [Int] = [feed(&flip, 3, onA, RECOGNIZER_CHANNEL_SETTLE_BUFFERS)]
for i in 0..<5 { flips.append(feed(&flip, 3, i % 2 == 0 ? onB : onA, RECOGNIZER_CHANNEL_SILENT_BUFFERS)) }
let flipRepicks = flip.repicks
flip.newGraph()
let afterGraph = feed(&flip, 3, onA, RECOGNIZER_CHANNEL_SETTLE_BUFFERS), afterGraphPick = flip.pick
let afterGraphHeld = feed(&flip, 3, onB, RECOGNIZER_CHANNEL_SILENT_BUFFERS * 3)
row("E22-channel-repicks-stop-at-bound", MAX_CHANNEL_REPICKS == 3 && flips == [0, 1, 0, 1, 1, 1] && flipRepicks == 3
    && afterGraph == 0 && afterGraphPick == "loudest" && afterGraphHeld == 0 && flip.repicks == 3, ["flips": flips])
// The capture record: which channel feeds the recognizer, how it was picked, the re-picks, and why echo cancellation was
// requested but not on. Numbers and codes only.
var chDiag = CaptureDiag()
let chEmpty = chDiag.dictionary()
chDiag.noteRecognizerChannel(2, pick: "repick-silent-channel", repicks: 1)
chDiag.voiceProcessingNotEnabledReason = skipPlan.notEnabledReason
let chD = chDiag.dictionary()
row("E23-capture-record-channel-and-echo-reason", chEmpty["recognizerChannel"] is NSNull && chEmpty["recognizerChannelPick"] is NSNull && chEmpty["channelRepicks"] as? Int == 0
    && chEmpty["voiceProcessingNotEnabledReason"] is NSNull
    && chD["recognizerChannel"] as? Int == 2 && chD["recognizerChannelPick"] as? String == "repick-silent-channel" && chD["channelRepicks"] as? Int == 1
    && chD["voiceProcessingNotEnabledReason"] as? String == "chosen-mic-not-mac-input" && JSONSerialization.isValidJSONObject(chD), ["recognizerChannel": chDiag.recognizerChannel ?? -1])
/* v6.8.8 close (F12): where her generated (Pocket) speech plays. Cause (the closing check's run a, the Blue Yeti the Mac's
   input, echo cancellation requested and on): her voice played on LocAI Voice's separate engine and came back as Ty's
   turns; Apple's voice processing subtracts only what its own I/O unit plays. With no route asked for she now follows the
   capture: voice processing on → the listening engine; off → separate, as before. A route asked for by name (the
   echo-route probe) is kept. When the listening engine stops or is replaced while she speaks, that sentence ends
   ("capture-ended") and is never moved mid-sentence; a sentence on the separate engine plays on. */
let followReq = playbackRouteRequest(nil)
let vpOnRunning = generatedPlaybackRoute(requested: followReq, voiceProcessingOn: true, listeningRunning: true)
let vpOffFollow = generatedPlaybackRoute(requested: followReq, voiceProcessingOn: false, listeningRunning: false)
let vpOnStopped = generatedPlaybackRoute(requested: followReq, voiceProcessingOn: true, listeningRunning: false)
let probeSeparate = generatedPlaybackRoute(requested: playbackRouteRequest("separate"), voiceProcessingOn: true, listeningRunning: true)
let probeListening = generatedPlaybackRoute(requested: playbackRouteRequest("listening"), voiceProcessingOn: true, listeningRunning: true)
let probeListeningVpOff = generatedPlaybackRoute(requested: playbackRouteRequest("listening"), voiceProcessingOn: false, listeningRunning: false)
var routeDiag = CaptureDiag()
let routeEmpty = routeDiag.dictionary()
routeDiag.notePlaybackRoute(vpOnRunning.route, refused: vpOnRunning.refused)
routeDiag.notePlaybackRoute(vpOnRunning.route, refused: vpOnRunning.refused)
routeDiag.playbackEndedByCapture += 1   // macOS stopped the listening engine while her second sentence played on it
routeDiag.notePlaybackRoute(vpOnStopped.route, refused: vpOnStopped.refused)   // her next sentence, before it restarts
let routeD = routeDiag.dictionary()
row("E24-her-voice-plays-where-echo-is-cancelled", followReq == "follow-voice-processing" && playbackRouteRequest("other") == "follow-voice-processing"
    && vpOnRunning == PlaybackRouteChoice(route: "listening", refused: nil)
    && vpOffFollow == PlaybackRouteChoice(route: "separate", refused: nil)
    && vpOnStopped == PlaybackRouteChoice(route: "separate", refused: "listening-engine-stopped")
    && probeSeparate == PlaybackRouteChoice(route: "separate", refused: nil)
    && probeListening == PlaybackRouteChoice(route: "listening", refused: nil)
    && probeListeningVpOff == PlaybackRouteChoice(route: "separate", refused: "voice-processing-off")
    && playbackAtListeningEngineEnd(sentenceRoute: "listening") == "end-sentence" && playbackAtListeningEngineEnd(sentenceRoute: "separate") == "play-on"
    && playbackAtListeningEngineEnd(sentenceRoute: nil) == "nothing-playing" && PLAYBACK_END_CAPTURE_ENDED == "capture-ended"
    && routeEmpty["playbackRouteLast"] is NSNull && routeEmpty["playbackRouteListening"] as? Int == 0 && routeEmpty["playbackRouteSeparate"] as? Int == 0
    && routeEmpty["playbackRouteRefused"] is NSNull && routeEmpty["playbackEndedByCapture"] as? Int == 0
    && routeD["playbackRouteLast"] as? String == "separate" && routeD["playbackRouteListening"] as? Int == 2 && routeD["playbackRouteSeparate"] as? Int == 1
    && routeD["playbackRouteRefused"] as? String == "listening-engine-stopped" && routeD["playbackEndedByCapture"] as? Int == 1
    && JSONSerialization.isValidJSONObject(routeD), ["on": vpOnRunning.route, "off": vpOffFollow.route])
/* Ty's decision 3.4: the picker's first values stay (8-buffer settle, 16-buffer silence, 3 re-picks). The closing check's
   runs settled before Ty spoke in a and c ("first-all-silent") and b ("loudest", channel 0), and none needed a re-pick
   (channelRepicks 0; outRmsMilli 74.1, 34.5, 49; recognizerResults 29, 31, 28): no run exercised a re-pick, so no
   number supports another value. What a first-all-silent start needs to find a mic on input 3 (channel index 2):
   RECOGNIZER_CHANNEL_SILENT_BUFFERS buffers in a row in which channel 0 stays below the silence floor while input 3 is
   above it; a buffer in which no channel is above the floor (a pause) starts that count again. */
var pausePick = RecognizerChannelPicker()
let pauseSettled = feed(&pausePick, 8, Array(repeating: 0.0, count: 8), RECOGNIZER_CHANNEL_SETTLE_BUFFERS), pauseSettledPick = pausePick.pick
let beforePause = feed(&pausePick, 8, interfaceRms, RECOGNIZER_CHANNEL_SILENT_BUFFERS - 6)
let duringPause = feed(&pausePick, 8, Array(repeating: 0.0, count: 8), 1)
let afterPauseAlmost = feed(&pausePick, 8, interfaceRms, RECOGNIZER_CHANNEL_SILENT_BUFFERS - 1), afterPauseAlmostRepicks = pausePick.repicks
let afterPause = feed(&pausePick, 8, interfaceRms, 1)
row("E25-channel-first-all-silent-finds-input-3-after-a-pause", pauseSettled == 0 && pauseSettledPick == "first-all-silent"
    && beforePause == 0 && duringPause == 0 && afterPauseAlmost == 0 && afterPauseAlmostRepicks == 0
    && afterPause == 2 && pausePick.repicks == 1 && pausePick.pick == "repick-silent-channel", ["inputIndex": afterPause])

/* v6.8.8.8 s8 (Gate V1): "listening" on the event, not the clock. With no configuration change seen in the capture it may
   be shown at once (the first audio has reached the recognizer when armSettled is asked); once macOS changed the capture's
   setup, the settle wait as before (captureSettleWaitMs, unchanged: INPUT_SETTLE_MS after the last (re)start, none after
   three restarts). A restart that ends after "listening" is counted (restartsAfterListening), and the capture says which
   rule showed "listening" (listeningAtFirstAudio). Ty's 12-12 shape: first audio 2,395 ms after he asked, the engine
   about 100 ms before it, no configuration change: 0 ms to wait (was about 4,000). */
let v1NoChange = listeningWaitMs(msSinceStart: 100, restartsSoFar: 0, configChanges: 0)
let v1Changed = listeningWaitMs(msSinceStart: 100, restartsSoFar: 0, configChanges: 1)
let v1ChangedLate = listeningWaitMs(msSinceStart: 4_500, restartsSoFar: 1, configChanges: 2)
let v1ThreeRestarts = listeningWaitMs(msSinceStart: 100, restartsSoFar: 3, configChanges: 3)
var v1Diag = CaptureDiag(); v1Diag.askedAtMs = 1_000
v1Diag.noteRestart(nowMs: 2_000, audioMs: 0)            // before "listening": not counted after it
v1Diag.noteSettled(nowMs: 3_395)
let v1AtFirstAudio = v1Diag.listeningAtFirstAudio
v1Diag.noteRestart(nowMs: 4_000, audioMs: 500)          // after "listening": counted
var v1Changing = CaptureDiag(); v1Changing.askedAtMs = 1_000; v1Changing.configChanges = 1; v1Changing.noteSettled(nowMs: 7_000)
let v1Timing = v1Diag.timing()
row("V1-listening-at-first-audio-unless-macos-changed-the-setup", v1NoChange == 0 && v1Changed == captureSettleWaitMs(msSinceStart: 100, restartsSoFar: 0) && v1Changed == INPUT_SETTLE_MS + 1 - 100
    && v1ChangedLate == 0 && v1ThreeRestarts == 0 && v1AtFirstAudio == true && v1Changing.listeningAtFirstAudio == false
    && v1Diag.restartsAfterListening == 1 && (v1Timing["restartsAfterListening"] as? Int) == 1 && (v1Timing["listeningAtFirstAudio"] as? Bool) == true
    && (v1Timing["askToSettledMs"] as? Int) == 2_395 && (v1Timing["configChanges"] as? Int) == 0,
    ["noChangeWaitMs": v1NoChange, "changedWaitMs": v1Changed, "restartsAfterListening": v1Diag.restartsAfterListening])

/* ── v6.8.8.13 session 1 (A5, D56): one pair of ears. While the phone has her ears the Mac's microphone rests and is never lost; the
   ears go back when asked or after 12 s with no sign of the phone. Scripted clock (ms); no audio. The steps printed with
   D56-parity are replayed over scripts/tai-native/remote-ears.mjs by tests/live-session/v68813-s1-one-pair-of-ears.ts. */
func earsIn(_ was: MacListening, at now: Double = 1_000) -> RemoteEars { var e = RemoteEars(); e.hold(reason: "phone", macWas: was, nowMs: now); return e }
func isHeld(_ e: RemoteEars, _ was: MacListening, _ reason: String, _ heldMs: Int, at now: Double) -> Bool {
    let f = e.facts(nowMs: now)
    return e.remoteEarsHeld && e.macWas == was && f["held"] as? Bool == true && f["macWas"] as? String == was.rawValue && f["reason"] as? String == reason && f["heldMs"] as? Int == heldMs
}
let never = RemoteEars()
row("D56-hold-from-idle", !never.remoteEarsHeld && never.msUntilRelease(nowMs: 0) == nil && never.facts(nowMs: 9_000)["heldMs"] as? Int == 0
    && isHeld(earsIn(.idle), .idle, "phone", 500, at: 1_500) && !earsIn(.idle).streaming && earsIn(.idle).msUntilRelease(nowMs: 1_000) == 12_000)
row("D56-hold-from-conversation", isHeld(earsIn(.conversation), .conversation, "phone", 0, at: 1_000))
row("D56-hold-from-ambient", isHeld(earsIn(.ambient), .ambient, "phone", 0, at: 1_000))
var twice = earsIn(.conversation)
let twiceStart = twice.startAudio(sampleRate: 16_000, channels: 1, nowMs: 1_100), twiceChunk = twice.chunk(seq: 1, bytes: 320, nowMs: 1_200)
twice.hold(reason: "again", macWas: .idle, nowMs: 5_000)
row("D56-held-twice-changes-nothing-the-mac-was-doing", twiceStart == nil && twiceChunk == nil && isHeld(twice, .conversation, "again", 5_000, at: 6_000)
    && twice.streaming && twice.facts(nowMs: 6_000)["chunks"] as? Int == 1 && twice.msUntilRelease(nowMs: 5_000) == 12_000)

let lists = [all, [usb], [outOnly], []]
var resting = true
for list in lists { for uid in ["cc-1", nil] as [String?] { for ms in [0, 300, 4_000, 9_000, 600_000] { for restarts in [0, 3, 9] {
    if configurationChangeAction(chosenUID: uid, available: list, msSinceStart: ms, restartsSoFar: restarts, remoteEarsHeld: true) != "remote-resting" { resting = false }
} } } }
row("D56-held-every-setup-change-is-resting", resting && INPUT_REMOTE_RESTING == "remote-resting")
var unchanged = true
for list in lists { for uid in ["cc-1", nil] as [String?] { for ms in [0, 300, 4_000, 9_000] { for restarts in [0, 3] {
    let lost = chosenInputLost(chosenUID: uid, available: list)
    let want = lost ? "input-lost" : ms <= INPUT_SETTLE_MS && restarts < 3 ? "restart" : "device-lost"
    if configurationChangeAction(chosenUID: uid, available: list, msSinceStart: ms, restartsSoFar: restarts, remoteEarsHeld: false) != want
        || configurationChangeAction(chosenUID: uid, available: list, msSinceStart: ms, restartsSoFar: restarts) != want { unchanged = false }
} } } }
row("D56-not-held-setup-changes-as-before", unchanged)

func released(_ was: MacListening, running: Bool) -> (String, Bool) { var e = earsIn(was); let next = e.release(captureRunning: running); return (next, !e.remoteEarsHeld && e.macWas == .idle && !e.streaming && e.msUntilRelease(nowMs: 1_000) == nil) }
func releases(_ was: MacListening, _ running: Bool, _ next: String) -> Bool { let r = released(was, running: running); return r.0 == next && r.1 }
row("D56-release-conversation", releases(.conversation, true, "resume") && releases(.conversation, false, "nothing"))
row("D56-release-ambient", releases(.ambient, true, "restart-ambient") && releases(.ambient, false, "restart-ambient"))
row("D56-release-idle", releases(.idle, true, "stop") && releases(.idle, false, "nothing"))
var notHeld = RemoteEars(); let notHeldRunning = notHeld.release(captureRunning: true), notHeldStopped = notHeld.release(captureRunning: false)
var once = earsIn(.conversation); _ = once.release(captureRunning: true); let second = once.release(captureRunning: true)
row("D56-release-not-held", notHeldRunning == "not-held" && notHeldStopped == "not-held" && second == "not-held")
var ended = earsIn(.conversation); ended.macIs(.idle)
let endedNext = ended.release(captureRunning: false)
var endedThenPhone = earsIn(.ambient); endedThenPhone.macIs(.idle)
let endedPhoneNext = endedThenPhone.release(captureRunning: true)
var idleMac = RemoteEars(); idleMac.macIs(.ambient)
row("D56-release-after-he-ended-it", endedNext == "nothing" && endedPhoneNext == "stop" && idleMac.macWas == .idle)

var watch = earsIn(.conversation)
row("D56-watch-holds-at-11999-releases-at-12000", REMOTE_EARS_TIMEOUT_MS == 12_000 && watch.msUntilRelease(nowMs: 12_999) == 1 && watch.msUntilRelease(nowMs: 13_000) == 0 && watch.msUntilRelease(nowMs: 90_000) == 0)
watch.hold(reason: "phone", macWas: .conversation, nowMs: 10_000)
let afterHold = watch.msUntilRelease(nowMs: 10_000)
_ = watch.startAudio(sampleRate: 16_000, channels: 1, nowMs: 20_000)
let afterStart = watch.msUntilRelease(nowMs: 20_000)
_ = watch.chunk(seq: 1, bytes: 2, nowMs: 30_000)
let afterChunk = watch.msUntilRelease(nowMs: 30_000)
_ = watch.endAudio(nowMs: 40_000)
let afterEnd = watch.msUntilRelease(nowMs: 40_000)
row("D56-watch-signs-of-life", afterHold == 12_000 && afterStart == 12_000 && afterChunk == 12_000 && afterEnd == 12_000 && watch.msUntilRelease(nowMs: 52_000) == 0)
var silent = earsIn(.conversation)
_ = silent.startAudio(sampleRate: 16_000, channels: 1, nowMs: 2_000); _ = silent.chunk(seq: 5, bytes: 2, nowMs: 3_000)
let refusals = [silent.chunk(seq: 5, bytes: 2, nowMs: 9_000), silent.chunk(seq: 0, bytes: 2, nowMs: 9_000), silent.chunk(seq: 6, bytes: 3, nowMs: 9_000), silent.chunk(seq: 6, bytes: 65_538, nowMs: 9_000), silent.startAudio(sampleRate: 8_000, channels: 1, nowMs: 9_000)]
row("D56-watch-a-refused-piece-is-no-sign", refusals == ["out-of-order", "bad-chunk", "bad-chunk", "chunk-too-large", "bad-format"] && silent.msUntilRelease(nowMs: 9_000) == 6_000)

var order = earsIn(.conversation)
let early = order.chunk(seq: 1, bytes: 320, nowMs: 1_000), earlyEnd = order.endAudio(nowMs: 1_000)
_ = order.startAudio(sampleRate: 16_000, channels: 1, nowMs: 1_000)
let o1 = order.chunk(seq: 1, bytes: 320, nowMs: 1_001), o4 = order.chunk(seq: 4, bytes: 320, nowMs: 1_002), o4again = order.chunk(seq: 4, bytes: 320, nowMs: 1_003), o2 = order.chunk(seq: 2, bytes: 320, nowMs: 1_004)
let orderFacts = order.facts(nowMs: 1_004)
row("D56-chunks-in-order-gaps-counted", o1 == nil && o4 == nil && o4again == "out-of-order" && o2 == "out-of-order" && orderFacts["chunks"] as? Int == 2 && orderFacts["missed"] as? Int == 2)
let zeroSeq = order.chunk(seq: 0, bytes: 320, nowMs: 1_005), negative = order.chunk(seq: -1, bytes: 320, nowMs: 1_005), empty = order.chunk(seq: 9, bytes: 0, nowMs: 1_005), odd = order.chunk(seq: 9, bytes: 321, nowMs: 1_005)
let most = order.chunk(seq: 9, bytes: 65_536, nowMs: 1_006), over = order.chunk(seq: 10, bytes: 65_538, nowMs: 1_007)
row("D56-chunks-sizes", zeroSeq == "bad-chunk" && negative == "bad-chunk" && empty == "bad-chunk" && odd == "bad-chunk" && most == nil && over == "chunk-too-large" && REMOTE_AUDIO_MAX_CHUNK_BYTES == 65_536)
let ended1 = order.endAudio(nowMs: 2_000), afterEndChunk = order.chunk(seq: 11, bytes: 320, nowMs: 2_001), endTwice = order.endAudio(nowMs: 2_002)
_ = order.startAudio(sampleRate: 16_000, channels: 1, nowMs: 2_003)
let restarted = order.chunk(seq: 1, bytes: 320, nowMs: 2_004)
order.recognizerStopped()
let afterStop = order.chunk(seq: 2, bytes: 320, nowMs: 2_005)
row("D56-chunks-need-a-start", early == "not-started" && earlyEnd == "not-started" && ended1 == nil && afterEndChunk == "not-started" && endTwice == "not-started" && restarted == nil && afterStop == "not-started")
var gone56 = earsIn(.conversation); _ = gone56.startAudio(sampleRate: 16_000, channels: 1, nowMs: 1_000); _ = gone56.release(captureRunning: true)
var cold = RemoteEars()
row("D56-no-phone-no-sound", gone56.chunk(seq: 1, bytes: 320, nowMs: 1_001) == "not-held" && gone56.endAudio(nowMs: 1_001) == "not-held"
    && cold.startAudio(sampleRate: 16_000, channels: 1, nowMs: 0) == "not-held" && cold.chunk(seq: 1, bytes: 2, nowMs: 0) == "not-held")
var fmt = earsIn(.idle)
let badRate = fmt.startAudio(sampleRate: 48_000, channels: 1, nowMs: 1_000), badRate2 = fmt.startAudio(sampleRate: 0, channels: 1, nowMs: 1_000), badCh = fmt.startAudio(sampleRate: 16_000, channels: 2, nowMs: 1_000), noCh = fmt.startAudio(sampleRate: 16_000, channels: 0, nowMs: 1_000)
let notStreaming = !fmt.streaming
let goodFmt = fmt.startAudio(sampleRate: 16_000, channels: 1, nowMs: 1_000)
row("D56-format-16k-mono-only", [badRate, badRate2, badCh, noCh] == ["bad-format", "bad-format", "bad-format", "bad-format"] && notStreaming && goodFmt == nil && fmt.streaming)
row("D56-return-three-answers", remoteReturnAction(msSinceRelease: 0, opened: true) == "listening" && remoteReturnAction(msSinceRelease: 45_000, opened: true) == "listening"
    && remoteReturnAction(msSinceRelease: 0, opened: false) == "retry" && remoteReturnAction(msSinceRelease: 29_999, opened: false) == "retry"
    && remoteReturnAction(msSinceRelease: 30_000, opened: false) == "input-lost" && REMOTE_RETURN_GRACE_MS == 30_000)

/* Before his microphone is opened again: is there one? A Mac mini whose only microphone is his iPhone has none until it is back. */
let noChannels = AudioInputInfo(uid: "cc-1", name: "Ty’s iPhone Microphone", transport: "ccwl", isDefault: true, channels: 0)
row("D56-a-microphone-to-open", inputPresent(preferredUID: "cc-1", available: all) && !inputPresent(preferredUID: "cc-1", available: [usb]) && !inputPresent(preferredUID: "cc-1", available: [])
    && inputPresent(preferredUID: nil, available: all) && inputPresent(preferredUID: nil, available: [outOnly, phone]) && !inputPresent(preferredUID: nil, available: [])
    && !inputPresent(preferredUID: nil, available: [outOnly]) && !inputPresent(preferredUID: nil, available: [noChannels]) && !inputPresent(preferredUID: "cc-1", available: [usb, noChannels])
    && !inputPresent(preferredUID: "hdmi", available: all))
/* One script, answered by Swift here and by the JS twin in the test. */
let d56Steps: [[String: Any]] = [
    ["op": "facts", "now": 0], ["op": "msUntilRelease", "now": 0], ["op": "release", "running": true], ["op": "startAudio", "rate": 16000, "channels": 1, "now": 0],
    ["op": "chunk", "seq": 1, "bytes": 320, "now": 0], ["op": "endAudio", "now": 0], ["op": "macIs", "was": "ambient"],
    ["op": "hold", "reason": "phone", "was": "conversation", "now": 1000], ["op": "chunk", "seq": 1, "bytes": 320, "now": 1100], ["op": "endAudio", "now": 1100],
    ["op": "startAudio", "rate": 44100, "channels": 1, "now": 1200], ["op": "startAudio", "rate": 16000, "channels": 2, "now": 1200], ["op": "startAudio", "rate": 16000, "channels": 1, "now": 1300],
    ["op": "chunk", "seq": 1, "bytes": 3200, "now": 1400], ["op": "chunk", "seq": 1, "bytes": 3200, "now": 1500], ["op": "chunk", "seq": 4, "bytes": 65536, "now": 1600],
    ["op": "chunk", "seq": 5, "bytes": 65538, "now": 1700], ["op": "chunk", "seq": 5, "bytes": 11, "now": 1700], ["op": "chunk", "seq": 0, "bytes": 2, "now": 1700], ["op": "chunk", "seq": 5, "bytes": 0, "now": 1700],
    ["op": "facts", "now": 2000], ["op": "msUntilRelease", "now": 13599], ["op": "msUntilRelease", "now": 13600], ["op": "hold", "reason": "still", "was": "idle", "now": 9000],
    ["op": "facts", "now": 9500], ["op": "msUntilRelease", "now": 9000], ["op": "recognizerStopped"], ["op": "chunk", "seq": 6, "bytes": 2, "now": 9100],
    ["op": "startAudio", "rate": 16000, "channels": 1, "now": 9200], ["op": "chunk", "seq": 1, "bytes": 2, "now": 9300], ["op": "endAudio", "now": 9400], ["op": "msUntilRelease", "now": 9400],
    ["op": "release", "running": true], ["op": "release", "running": true], ["op": "facts", "now": 9500],
    ["op": "hold", "reason": "", "was": "ambient", "now": 10000], ["op": "release", "running": false],
    ["op": "hold", "reason": "p", "was": "idle", "now": 11000], ["op": "release", "running": true],
    ["op": "hold", "reason": "p", "was": "idle", "now": 12000], ["op": "macIs", "was": "conversation"], ["op": "release", "running": false],
    ["op": "hold", "reason": "p", "was": "conversation", "now": 13000], ["op": "macIs", "was": "idle"], ["op": "release", "running": true],
    ["op": "returnAction", "ms": 0, "opened": true], ["op": "returnAction", "ms": 29999, "opened": false], ["op": "returnAction", "ms": 30000, "opened": false], ["op": "returnAction", "ms": 30000, "opened": true],
]
var d56 = RemoteEars()
let d56Answers: [Any] = d56Steps.map { s -> Any in
    let now = Double(s["now"] as? Int ?? 0), why: String?
    switch s["op"] as! String {
    case "hold": d56.hold(reason: s["reason"] as! String, macWas: MacListening(rawValue: s["was"] as! String)!, nowMs: now); return d56.facts(nowMs: now)
    case "macIs": d56.macIs(MacListening(rawValue: s["was"] as! String)!); return d56.macWas.rawValue
    case "recognizerStopped": d56.recognizerStopped(); return d56.streaming
    case "msUntilRelease": if let ms = d56.msUntilRelease(nowMs: now) { return ms }; return NSNull()
    case "facts": return d56.facts(nowMs: now)
    case "release": return d56.release(captureRunning: s["running"] as! Bool)
    case "returnAction": return remoteReturnAction(msSinceRelease: s["ms"] as! Int, opened: s["opened"] as! Bool)
    case "startAudio": why = d56.startAudio(sampleRate: Double(s["rate"] as! Int), channels: s["channels"] as! Int, nowMs: now)
    case "chunk": why = d56.chunk(seq: s["seq"] as! Int, bytes: s["bytes"] as! Int, nowMs: now)
    case "endAudio": why = d56.endAudio(nowMs: now)
    default: return "unknown step"
    }
    if let w = why { return w }
    return NSNull()
}
let d56Constants: [String: Int] = ["REMOTE_EARS_TIMEOUT_MS": REMOTE_EARS_TIMEOUT_MS, "REMOTE_RETURN_RETRY_MS": REMOTE_RETURN_RETRY_MS, "REMOTE_RETURN_GRACE_MS": REMOTE_RETURN_GRACE_MS,
    "REMOTE_AUDIO_RATE": REMOTE_AUDIO_RATE, "REMOTE_AUDIO_CHANNELS": REMOTE_AUDIO_CHANNELS, "REMOTE_AUDIO_MAX_CHUNK_BYTES": REMOTE_AUDIO_MAX_CHUNK_BYTES, "REMOTE_AUDIO_TAIL_MS": REMOTE_AUDIO_TAIL_MS]
row("D56-parity", d56Answers.count == d56Steps.count && !d56Answers.contains { ($0 as? String) == "unknown step" },
    ["steps": d56Steps, "answers": d56Answers, "constants": d56Constants, "problems": REMOTE_PROBLEMS])
