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
         practiceChromeRequired = "PRACTICE_CHROME_REQUIRED", stepFailed = "HANDS_STEP_FAILED",
         // v6.8.8.8 s10 (H2): a press whose name matched no control, or more than one
         controlNotFound = "CONTROL_NOT_FOUND", controlAmbiguous = "CONTROL_AMBIGUOUS",
         // v6.8.8.9 s5 (H1): typing refused before anything was typed; its details carry the readiness code and the walk's counts
         notReadyForText = "NOT_READY_FOR_TEXT"
}
/// v6.8.8.9 s5 (H1): the readiness codes a typing refusal carries (`ready`), as scripts/tai-native/hands-acts.mjs HANDS_READY_CODES.
let handsReadyCodes = ["no-focused-field", "not-a-text-field", "no-insertion", "no-window", "no-document", "dialog", "sensitive-field", "no-place", "places-many", "walk-out-of-time", "cursor-not-placed"]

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

// ── v6.8.8.8 session 9 (Gates H1 and H2): her hands in his apps. The same values and rules as
// scripts/tai-native/hands-acts.mjs (the page's and the stand-in's), held equal by scripts/tai-native/hands-acts.test.mjs.
// Foundation only: compiled and run on Linux by tests/support/hands-rules/main.swift.

/// What each act needs in this build (v6.8.8.8): read and open are done when asked; type and press follow their pills; s10
/// (H4): send and delete their own card every time; buy is not offered. Current-build policy while Ty gets used to her
/// hands: a later build may let her earn more.
let handsActConsentRule: [String: String] = ["read": "when-asked", "open": "when-asked", "type": "pill", "press": "pill", "send": "card", "delete": "card", "buy": "not-offered"]
/// s10 (H4): his pill for pressing starts on "Ask first".
let handsPressingDefault = "ask"
/// s10 (H4): the safety list of controls by what they do, classed in this order (pay first): the same entries as
/// scripts/tai-native/hands-acts.mjs HANDS_CONTROL_SAFETY. A safety list, not a reading of what he means.
let handsControlKinds = ["pay", "send", "delete"]
let handsControlSafety: [String: [String]] = [
    "pay": ["pay", "buy", "purchase", "checkout", "check out", "place order", "order now", "subscribe", "donate", "book now"],
    "send": ["send", "reply", "forward", "post", "publish", "share", "submit"],
    "delete": ["delete", "remove", "erase", "trash", "discard", "wipe", "uninstall", "revert", "dont save", "empty", "clear", "replace", "overwrite", "reset", "sign out", "log out"],
]
/// s10 (H2): at most this many controls are named back when a name matches none or more than one.
let handsPressNamesMax = 5
/// s10 (H3): at most this many enabled buttons are named after a window's text.
let handsReadControlsMax = 25
/// s10 (H4): a control's name as words: accents and case folded, apostrophes dropped, split on what is not a letter or a
/// digit (hands-acts.mjs handsControlWords, held equal).
func handsControlWords(_ name: String) -> [String] {
    var unmarked = String.UnicodeScalarView()
    for u in name.decomposedStringWithCompatibilityMapping.unicodeScalars {
        switch u.properties.generalCategory {
        case .nonspacingMark, .spacingMark, .enclosingMark: continue
        default: unmarked.append(u)
        }
    }
    var words: [String] = [], word = String.UnicodeScalarView()
    for u in String(unmarked).lowercased().unicodeScalars {
        if u == "'" || u == "\u{2019}" { continue }
        switch u.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter, .decimalNumber, .letterNumber, .otherNumber: word.append(u)
        default: if !word.isEmpty { words.append(String(word)); word = String.UnicodeScalarView() }
        }
    }
    if !word.isEmpty { words.append(String(word)) }
    return words
}
/// s10 (H2): a menu path's items ("File › New", "File > New", "File -> New", "File / New"), trimmed, empty ones dropped.
func handsPathItems(_ path: String) -> [String] {
    var t = path
    for sep in ["\u{203A}", "->", ">", "/"] { t = t.replacingOccurrences(of: sep, with: "\u{0}") }
    return t.split(separator: "\u{0}").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
}
/// s10 (H4): which kind a control is ("pay", "send", "delete") or nil: the first kind, in that order, one of whose entries is
/// a run of whole words of its name. s10Z (F7): a menu path is classed by every item of it ("File › Revert To › Last Saved
/// Version" is delete), held equal to hands-acts.mjs.
func handsControlCategory(_ name: String) -> String? {
    let items = handsPathItems(name).map { handsControlWords($0) }
    for kind in handsControlKinds {
        for entry in handsControlSafety[kind] ?? [] {
            let run = handsControlWords(entry)
            guard !run.isEmpty else { continue }
            for words in items where run.count <= words.count {
                for i in 0...(words.count - run.count) where Array(words[i..<(i + run.count)]) == run { return kind }
            }
        }
    }
    return nil
}
/// v6.8.8.10 s1 (Gate B): the kinds his own pill may free (sending, deleting); held equal to hands-acts.mjs HANDS_RELAXABLE.
let handsRelaxable = ["send", "delete"]
/// s10 (H4): what a press needs, in H4's order: "refused" (a sensitive window), "not-offered" (pay), for send or delete
/// "card" (its own card) unless `relaxed` (the kinds his pill set to "On her own") holds that kind, else his pressing pill
/// ("ask" or "free"). Held equal to hands-acts.mjs handsPressConsent.
func handsPressConsent(category: String?, pressing: String, windowSensitive: Bool, relaxed: [String] = []) -> String {
    if windowSensitive { return "refused" }
    if category == "pay" { return "not-offered" }
    if let kind = category, kind == "send" || kind == "delete" { return handsRelaxable.contains(kind) && relaxed.contains(kind) ? "free" : "card" }
    return pressing == "free" ? "free" : "ask"
}
/// s10Z (F2): a place she may put the cursor herself when nothing usable has the focus: a text area or a text field (not a
/// search field: that is for searching, not for his text; never a secure one or one whose names make it sensitive), enabled,
/// offering Accessibility's own insertion at its selection. Pure (hands-acts.mjs handsTypingPlace, held equal).
let handsTypingPlaceRoles = ["AXTextArea", "AXTextField"]
let handsTypingPlaceSubrolesLeftOut = ["AXSearchField", "AXSecureTextField"]
func handsTypingPlace(role: String, subrole: String, identity: String, enabled: Bool, insertable: Bool) -> Bool {
    guard handsTypingPlaceRoles.contains(role), !handsTypingPlaceSubrolesLeftOut.contains(subrole), enabled, insertable else { return false }
    return !handsSensitiveIdentity(identity + " " + subrole)
}
/// s10Z (F2): at most this many places are counted in one window (her line says "more than" past it).
let handsTypingPlacesMax = 9
/// s10Z (F2): her line when the window holds more than one place to type: how many, and that he picks one.
func handsPlacesLine(count: Int, app: String) -> String {
    let n = count > handsTypingPlacesMax ? "more than \(handsTypingPlacesMax)" : "\(count)"
    return "I found \(n) places to type in the \(app) window. Click the one you want, then ask again. Nothing was typed."
}
/// H2.2: at most this many characters go in at one step (one Accessibility insertion at the selection).
let handsTypeStepMaxChars = 2000
/// H1.2: the window's visible text she is given, at most this many characters.
let handsReadMaxChars = 6000
/// H2.4: the apps on his never-touch list from the start (Passwords, Keychain Access, System Settings, Terminal), by bundle
/// id. s9A (B7, Ty 12-13: "the never-touch list is his"): each can be paused or taken off like one he added, and restored;
/// the page sends the ones he paused or took off (`pausedSeeds`). With none sent, all four hold.
let handsNeverTouchSeeds = ["com.apple.Passwords", "com.apple.keychainaccess", "com.apple.systempreferences", "com.apple.Terminal"]
/// The names of a field that make it sensitive: its subtree is left out, and a window holding one is not typed in.
let handsSensitiveNames = ["password", "passcode", "credit card", "card number", "security code", "cvv", "captcha", "verification code", "one-time code", "otp"]

/// "done", "ask", "free" or "not-offered" for an act, given his typing pill ("ask" or "free").
func handsActConsent(_ act: String, typing: String) -> String {
    switch handsActConsentRule[act] {
    case "when-asked": return "done"
    case "pill": return typing == "free" ? "free" : "ask"
    case "card": return "card"
    default: return "not-offered"
    }
}
/// Whether an app is one she never touches: a seed he has not paused or taken off, or one he added (by bundle id, any
/// case). The secure-field and sensitive-field rules hold whatever is on the list.
func handsNeverTouch(bundleId: String, added: [String], pausedSeeds: [String] = []) -> Bool {
    let b = bundleId.lowercased()
    guard !b.isEmpty else { return false }
    let seed = handsNeverTouchSeeds.contains { $0.lowercased() == b } && !pausedSeeds.contains { $0.lowercased() == b }
    return seed || added.contains { $0.lowercased() == b }
}
/// s9A (B5): text as it is compared when typing is read back. TextEdit and Notes turn straight quotes into curly ones and
/// "--" into a dash as the text goes in: on both sides "--" becomes one dash, every dash one hyphen, every curly or angled
/// double quote a straight one, every curly single quote an apostrophe, and "…" three dots.
func handsReadBackFold(_ text: String) -> String {
    let t = text.replacingOccurrences(of: "--", with: "\u{2014}").replacingOccurrences(of: "\u{2026}", with: "...")
    var out = ""
    for ch in t {
        switch ch {
        case "\u{201C}", "\u{201D}", "\u{201E}", "\u{201F}", "\u{00AB}", "\u{00BB}", "\u{2033}": out.append("\"")
        case "\u{2018}", "\u{2019}", "\u{201A}", "\u{201B}", "\u{2032}": out.append("'")
        case "\u{2010}", "\u{2011}", "\u{2012}", "\u{2013}", "\u{2014}", "\u{2015}", "\u{2212}": out.append("-")
        default: out.append(ch)
        }
    }
    return out
}
/// s9A (B5): typing is done only when the field now holds the text, both folded alike, and grew by at least its length.
func handsReadBackHolds(before: String, after: String, text: String) -> Bool {
    let b = handsReadBackFold(before), a = handsReadBackFold(after), t = handsReadBackFold(text)
    return !t.isEmpty && a.contains(t) && a.utf16.count >= b.utf16.count + t.utf16.count
}
/// Whether a field's names (label, description, placeholder, subrole) make it sensitive.
func handsSensitiveIdentity(_ identity: String) -> Bool {
    let s = identity.lowercased()
    return s.contains("axsecuretextfield") || handsSensitiveNames.contains { s.contains($0) }
}
/// Why this text is refused ("empty", "card-number", "one-time-code"), or nil: she never types a card number or a code.
func handsTypingRefusal(_ text: String) -> String? {
    if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "empty" }
    // A card number: 13 to 19 digits, spaces or dashes between them, that pass the Luhn check.
    var run: [Int] = [], seps = 0
    func luhn(_ d: [Int]) -> Bool {
        guard d.count >= 13, d.count <= 19 else { return false }
        var sum = 0
        for (i, n) in d.reversed().enumerated() { var x = n; if i % 2 == 1 { x *= 2; if x > 9 { x -= 9 } }; sum += x }
        return sum % 10 == 0
    }
    func anyCard(_ d: [Int]) -> Bool {
        guard d.count >= 13 else { return false }
        for len in 13...min(19, d.count) { for start in 0...(d.count - len) { if luhn(Array(d[start..<(start + len)])) { return true } } }
        return false
    }
    for ch in text {
        if let n = ch.wholeNumberValue, ch.isASCII { run.append(n); seps = 0 }
        else if (ch == " " || ch == "-") && !run.isEmpty && seps == 0 { seps += 1 }
        else { if anyCard(run) { return "card-number" }; run = []; seps = 0 }
    }
    if anyCard(run) { return "card-number" }
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if (4...8).contains(trimmed.count) && trimmed.allSatisfy({ $0.isASCII && $0.isNumber }) { return "one-time-code" }
    return nil
}
