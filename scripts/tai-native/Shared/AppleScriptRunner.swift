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

// ── v6.8.8.8 session 8 (Gate X1): a script LocAI can end ──
// Cause (Ty's first spoken run, 12-12): `NSAppleScript.executeAndReturnError` waits in-process for Music's reply and cannot
// be cancelled; a play of an album not on this Mac held LocAI Senses' media queue for Music's 120-second Apple Event timeout,
// and the play queued behind it started minutes later. `runOsaScript` runs one script as a child `/usr/bin/osascript`, the
// script written on its stdin (never put on a command line, so nothing he said is ever read by a shell), with a wall-clock
// deadline after which the child is ended: SIGTERM, then SIGKILL after a grace. The caller holds the run and can end it
// sooner (a newer command, or Stop). Media uses it (MediaModule.swift); Mail keeps `runAppleScript`.

/// What a script run as a child returned.
struct OsaOutcome {
    /// What the script returned, as osascript prints it (a text result without quotes), its last newline removed.
    let text: String
    /// macOS's error number from osascript's error line ("… (-1743)"), when the script failed.
    let errorNumber: Int?
    /// "launch" when osascript could not be started.
    let failure: String?
    /// The wall-clock deadline ended it.
    let timedOut: Bool
    /// LocAI ended it before its deadline (a newer command, or Stop).
    let stopped: Bool
    var automationRefused: Bool { errorNumber == -1743 || errorNumber == -1744 }
    /// -1712: an Apple Event inside the script passed its own `with timeout`.
    var eventTimedOut: Bool { errorNumber == -1712 }
}

/// The error number osascript prints at the end of its error line, e.g. "execution error: … (-1743)". Pure.
func osaErrorNumber(_ stderr: String) -> Int? {
    let line = stderr.trimmingCharacters(in: .whitespacesAndNewlines)
    guard line.hasSuffix(")"), let open = line.range(of: "(", options: .backwards) else { return nil }
    return Int(line[open.upperBound..<line.index(before: line.endIndex)])
}

/// One running script. `end` is safe from any thread and more than once; the first reason given is kept.
final class OsaRun: @unchecked Sendable {
    fileprivate let process = Process()
    private let lock = NSLock()
    private var endedBy: String?
    fileprivate var reason: String? { lock.lock(); defer { lock.unlock() }; return endedBy }
    /// End it now: SIGTERM, then SIGKILL after `graceMs` if it is still running. `why`: "deadline" or "stopped".
    func end(_ why: String, graceMs: Int) {
        lock.lock(); if endedBy == nil { endedBy = why }; lock.unlock()
        guard process.isRunning else { return }
        let proc = process, pid = proc.processIdentifier
        proc.terminate()
        DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(graceMs)) {
            if proc.isRunning { kill(pid, SIGKILL) }
        }
    }
}

/// Run one script as a child `/usr/bin/osascript`, ended at `deadlineMs`. `done` is called once, on the main queue.
@discardableResult
func runOsaScript(_ source: String, deadlineMs: Int, graceMs: Int, done: @escaping (OsaOutcome) -> Void) -> OsaRun {
    let run = OsaRun(), p = run.process
    p.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
    p.arguments = ["-"]
    let input = Pipe(), output = Pipe(), errors = Pipe()
    p.standardInput = input; p.standardOutput = output; p.standardError = errors
    let reply: (OsaOutcome) -> Void = { o in DispatchQueue.main.async { done(o) } }
    do { try p.run() } catch {
        reply(OsaOutcome(text: "", errorNumber: nil, failure: "launch", timedOut: false, stopped: false)); return run
    }
    let deadline = DispatchWorkItem { run.end("deadline", graceMs: graceMs) }
    DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(deadlineMs), execute: deadline)
    DispatchQueue.global(qos: .userInitiated).async {
        // SIGPIPE is ignored by the broker (BrokerCore), so a child ended before it read its stdin cannot end LocAI Senses.
        try? input.fileHandleForWriting.write(contentsOf: Data(source.utf8))
        try? input.fileHandleForWriting.close()
        let errBox = OsaErrBox(), g = DispatchGroup()
        g.enter()
        DispatchQueue.global().async { errBox.set(errors.fileHandleForReading.readDataToEndOfFile()); g.leave() }
        let out = output.fileHandleForReading.readDataToEndOfFile()
        g.wait()
        p.waitUntilExit()
        deadline.cancel()
        let why = run.reason
        var text = String(decoding: out, as: UTF8.self)
        if text.hasSuffix("\n") { text.removeLast() }
        let failed = p.terminationReason == .exit && p.terminationStatus != 0
        reply(OsaOutcome(text: why == nil ? text : "", errorNumber: failed && why == nil ? (osaErrorNumber(String(decoding: errBox.get(), as: UTF8.self)) ?? 0) : nil,
                         failure: nil, timedOut: why == "deadline", stopped: why == "stopped"))
    }
    return run
}

/// stderr's bytes, read on another thread.
private final class OsaErrBox: @unchecked Sendable {
    private let lock = NSLock(); private var data = Data()
    func set(_ d: Data) { lock.lock(); data = d; lock.unlock() }
    func get() -> Data { lock.lock(); defer { lock.unlock() }; return data }
}
