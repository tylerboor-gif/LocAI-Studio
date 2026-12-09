// LocAI v6.8.8.7 session 4 (Gate H2) — the one AppleScript runner, moved here from Senses/MailModule.swift so Mail's reads
// and the media controls (Senses/MediaModule.swift) run their scripts the same way. It runs one script and says what came
// back: the result, or macOS's error number. What an error means to Ty is each caller's own words (Mail: "Mail isn't open";
// media: "macOS has not allowed LocAI Senses to control Music"). -1743 and -1744: macOS refused Automation for this app;
// -600: the app is not running.
import Foundation

struct AppleScriptOutcome {
    let descriptor: NSAppleEventDescriptor?
    /// macOS's error number when the script failed (nil when it ran).
    let errorNumber: Int?
    /// "prepare" when the source could not be compiled into a script.
    let failure: String?
    var ok: Bool { errorNumber == nil && failure == nil }
    /// macOS refused Automation for LocAI Senses (it asks Ty once per app the first time).
    var automationRefused: Bool { errorNumber == -1743 || errorNumber == -1744 }
    var appNotRunning: Bool { errorNumber == -600 }
}

/// Run one script and return what came back. Callers decide what runs; this never builds a script itself.
func runAppleScript(_ source: String) -> AppleScriptOutcome {
    guard let script = NSAppleScript(source: source) else { return AppleScriptOutcome(descriptor: nil, errorNumber: nil, failure: "prepare") }
    var err: NSDictionary?
    let out = script.executeAndReturnError(&err)
    if let err { return AppleScriptOutcome(descriptor: nil, errorNumber: err[NSAppleScript.errorNumber] as? Int ?? 0, failure: nil) }
    return AppleScriptOutcome(descriptor: out, errorNumber: nil, failure: nil)
}

/// A string as an AppleScript literal (quotes and backslashes escaped).
func appleScriptLiteral(_ s: String) -> String { "\"" + s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\"" }
