// v6.8.7 corrective R2 — Foundation-only Hands rules, compiled on Linux by tests/support/hands-rules/main.swift.
import Foundation

/// Owner input by polling "seconds since the last HID event" per group. LocAI Senses parks main in dispatchMain() and
/// never runs NSApplication, so NSEvent global monitors install but never deliver. Input happened when a reading is
/// smaller than the previous one. The readings come from the HID system state: TAI's own Accessibility actions post no
/// HID events, so an executor step leaves both readings growing and never counts as owner input.
struct HandsInputPoll {
    private var lastKey: Double?, lastPointer: Double?
    mutating func sample(key: Double, pointer: Double) -> (key: Bool, pointer: Bool) {
        defer { lastKey = key; lastPointer = pointer }
        return (lastKey.map { key < $0 } ?? false, lastPointer.map { pointer < $0 } ?? false)
    }
}

/// A plain rectangle so the matching arithmetic runs without CoreGraphics.
struct HandsFrame { let x: Double, y: Double, w: Double, h: Double }
/// Largest edge/size difference in points between two frames.
func handsFrameDifference(_ a: HandsFrame, _ b: HandsFrame) -> Double { max(abs(a.x - b.x), abs(a.y - b.y), abs(a.w - b.w), abs(a.h - b.h)) }

/// Why one AX window did or did not match the selected ScreenCaptureKit window. Numbers only; no titles leave here.
struct HandsWindowMatch {
    var axWindows = 0, idQueried = 0, idMatches = 0, frameMatches = 0, titleMatches = 0, bothMatches = 0
    var scTitlePresent = false, minFrameDiff = Double.infinity
    /// One candidate. `windowId` is nil when the private id call failed for it.
    mutating func consider(windowId: UInt32?, selectedId: UInt32, frame: HandsFrame?, selectedFrame: HandsFrame, title: String?, selectedTitle: String) {
        axWindows += 1
        if let windowId { idQueried += 1; if windowId == selectedId { idMatches += 1 } }
        var frameOK = false
        if let frame { let d = handsFrameDifference(frame, selectedFrame); minFrameDiff = min(minFrameDiff, d); frameOK = d < 2 }
        let titleOK = title == selectedTitle
        if frameOK { frameMatches += 1 }; if titleOK { titleMatches += 1 }; if frameOK && titleOK { bothMatches += 1 }
    }
    /// "window-id" when the id call worked; the frame-and-title fallback only when it failed for every window.
    var method: String? {
        if idQueried > 0 { return idMatches == 1 ? "window-id" : nil }
        return bothMatches == 1 ? "frame-title" : nil
    }
    var diagnostics: [String: Any] {
        // Typed first: inside an [String: Any] literal the ternary's -1 would become an Int (found on the Mac fixture run).
        let diff: Double = minFrameDiff.isFinite ? (minFrameDiff * 10).rounded() / 10 : -1
        return ["failure": HandsFailure.windowMatch.rawValue, "axWindows": axWindows, "idMatches": idMatches, "idCallFailed": idQueried == 0,
         "frameMatches": frameMatches, "titleMatches": titleMatches, "scTitlePresent": scTitlePresent,
         "minFrameDiffPt": diff]
    }
}

/// The failing step, as a fixed code. Kept in the same order as src/utils/tai/hands/diagnostics.ts HANDS_FAILURES.
enum HandsFailure: String {
    case windowMatch = "WINDOW_MATCH", chromeWebAreaMissing = "CHROME_WEB_AREA_MISSING", treeTruncated = "TREE_TRUNCATED",
         sensitiveField = "SENSITIVE_FIELD", monitorSilent = "MONITOR_SILENT", staleObservation = "STALE_OBSERVATION",
         axActionRefused = "AX_ACTION_REFUSED", verifyMismatch = "VERIFY_MISMATCH",
         // v6.8.7 R3
         ownerInputPause = "OWNER_INPUT_PAUSE", ownerInputWaitTimeout = "OWNER_INPUT_WAIT_TIMEOUT",
         practiceChromeRequired = "PRACTICE_CHROME_REQUIRED", stepFailed = "HANDS_STEP_FAILED"
}

/// v6.8.7 R3: the practice Chrome instance is the one started with LocAI's own profile folder. Pure: arguments in, facts out.
let handsPracticeProfileSuffix = "/.locai/hands/chrome-profile"
func handsPracticeChrome(arguments: [String]) -> (practiceProfile: Bool, launchedWithFlag: Bool) {
    let profile = arguments.contains { arg in
        guard arg.hasPrefix("--user-data-dir=") else { return false }
        var path = String(arg.dropFirst("--user-data-dir=".count)); while path.hasSuffix("/") { path.removeLast() }
        return path.hasSuffix(handsPracticeProfileSuffix)
    }
    return (profile, arguments.contains("--force-renderer-accessibility"))
}
/// v6.8.7 R3: execution starts only after the owner has let go: no input for `quietMs`, within `limitMs`.
func handsQuietEnough(secondsSinceInput: Double, quietMs: Double = 750) -> Bool { secondsSinceInput * 1000 >= quietMs }
