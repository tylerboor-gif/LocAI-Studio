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
