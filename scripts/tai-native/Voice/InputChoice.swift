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
