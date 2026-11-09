// LocAI v6.8.6 Gate A — ShortcutsRunner: runs Apple's `shortcuts` command for LocAI Senses (module "shortcuts").
//
// FOUNDATION ONLY. This file compiles with the Linux Swift toolchain, so its process behaviour (success, empty output,
// non-zero exit, hang/deadline, cancel, heartbeat cadence, busy, temp-file cleanup, non-UTF-8 output) is exercised by a
// real child process in scripts/tai-native/shortcuts-sim.mjs, not only by a TypeScript fixture. ShortcutsModule.swift
// is the thin broker glue around it.
//
// One run at a time (one more may wait for a run that is already stopping). Input goes to a private 0600 file in LocAI Senses' 0700 exchange directory; the answer comes
// back through an output file; both are deleted on every path. A heartbeat fires every second while the process is
// alive. A deadline or a cancel sends SIGTERM, then SIGKILL after a grace period. stderr is kept, bounded to 4 KB
// (LocAI's TypeScript adapter redacts it). Non-text output is reported by size, never interpreted.
//
// VERIFY on the owner's Mac: the `shortcuts` flags used here (`run <name> -i <file> -o <file>`, `list --folders`,
// `list --folder-name <f>` with a `-f <f>` fallback, `view <name>`) and the `shortcuts://create-shortcut` URL.

import Foundation
#if canImport(Glibc)
import Glibc
#elseif canImport(Darwin)
import Darwin
#endif

let SHORTCUTS_EXECUTABLE = "/usr/bin/shortcuts"
let SHORTCUTS_OPEN_EXECUTABLE = "/usr/bin/open"
let SHORTCUTS_DEFAULT_DEADLINE_MS = 120_000
let SHORTCUTS_MAX_DEADLINE_MS = 300_000
/// The input bound; it is the cloud lanes' prompt budget (promptBudgetChars). The PCC context size is unknown.
let SHORTCUTS_MAX_INPUT_CHARS = 24_000
let SHORTCUTS_STDERR_LIMIT = 4096
let SHORTCUTS_HEARTBEAT_MS = 1000
let SHORTCUTS_KILL_GRACE_MS = 2000
let SHORTCUTS_LIST_DEADLINE_MS = 15_000

enum ShortcutsOutputKind: String { case text, nonText = "non-text", empty }

/// How one run ended. `ok` and `non-text` completed; every other value is a distinct, typed failure.
enum ShortcutsOutcome: String {
    case ok, nonText = "non-text", empty, nonUTF8 = "non-utf8", nonzeroExit = "nonzero-exit", timedOut = "timed-out"
    case cancelled, launchFailed = "launch-failed", busy, invalid
}

struct ShortcutsRunResult {
    var outcome: ShortcutsOutcome
    var text: String? = nil
    var exitCode: Int32? = nil
    var ms: Int = 0
    var outputBytes: Int = 0
    var outputKind: ShortcutsOutputKind = .empty
    var stderr: String = ""
    var heartbeats: Int = 0
    /// SIGTERM was not enough and the process had to be killed.
    var killed: Bool = false
    var detail: String = ""

    func dictionary() -> [String: Any] {
        var d: [String: Any] = ["outcome": outcome.rawValue, "ms": ms, "outputBytes": outputBytes, "outputKind": outputKind.rawValue,
                                "stderr": stderr, "heartbeats": heartbeats, "killed": killed]
        d["text"] = text ?? NSNull()
        d["exitCode"] = exitCode.map { Int($0) } ?? NSNull()
        if !detail.isEmpty { d["detail"] = detail }
        return d
    }
}

struct ShortcutsListResult {
    var names: [String] = []
    var folderMissing = false
    var ok = true
    var detail = ""
    var ms = 0
    /// v6.8.6.6 Gate 4b: each shortcut's stable identifier (`shortcuts list --show-identifiers`), name → UUID. Empty when
    /// macOS did not give them; then no approval can be bound to the shortcut's identity (asked every run).
    var ids: [String: String] = [:]
    func dictionary() -> [String: Any] { ["names": names, "folderMissing": folderMissing, "ok": ok, "detail": detail, "ms": ms, "ids": ids] }
}
/// "Name (UUID)" lines → name → UUID. VERIFY on the owner's Mac (macOS 26): the CLI prints the identifier in parentheses.
func shortcutIdentifiers(_ text: String) -> [String: String] {
    var out: [String: String] = [:]
    let re = try? NSRegularExpression(pattern: "^(.*) \\(([0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12})\\)$")
    for line in text.split(separator: "\n").map(String.init) {
        let ns = line as NSString
        if let m = re?.firstMatch(in: line, range: NSRange(location: 0, length: ns.length)), m.numberOfRanges == 3 { out[ns.substring(with: m.range(at: 1))] = ns.substring(with: m.range(at: 2)).uppercased() }
    }
    return out
}

/// Bounded, thread-safe byte collector for a pipe.
final class ShortcutsPipeBuffer: @unchecked Sendable {
    private let lock = NSLock()
    private var data = Data()
    private(set) var truncated = false
    let limit: Int
    init(limit: Int) { self.limit = limit }
    func append(_ d: Data) {
        lock.lock(); defer { lock.unlock() }
        let room = limit - data.count
        if room <= 0 { if !d.isEmpty { truncated = true }; return }
        if d.count > room { data.append(d.prefix(room)); truncated = true } else { data.append(d) }
    }
    func text() -> String {
        lock.lock(); defer { lock.unlock() }
        let s = String(decoding: data, as: UTF8.self)
        return truncated ? s + "…" : s
    }
}

/// What the output file holds. Decodable UTF-8 is text (or empty when it is only whitespace); bytes with a NUL or a
/// known media signature are non-text; anything else is undecodable text (a typed failure).
func shortcutsClassifyOutput(_ data: Data?) -> (kind: ShortcutsOutputKind, text: String?, nonUTF8: Bool) {
    guard let data, !data.isEmpty else { return (.empty, nil, false) }
    let bytes = [UInt8](data.prefix(16))
    let magic: [[UInt8]] = [[0x89, 0x50, 0x4E, 0x47], [0xFF, 0xD8, 0xFF], [0x47, 0x49, 0x46, 0x38], [0x25, 0x50, 0x44, 0x46], [0x50, 0x4B, 0x03, 0x04]]
    let isMedia = magic.contains { m in bytes.count >= m.count && Array(bytes.prefix(m.count)) == m } || (bytes.count >= 8 && Array(bytes[4..<8]) == [0x66, 0x74, 0x79, 0x70])
    if isMedia || data.contains(0) { return (.nonText, nil, false) }
    guard let s = String(data: data, encoding: .utf8) else { return (.empty, nil, true) }
    if s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return (.empty, nil, false) }
    // Owner-Mac round 2: "Use Model" hands back rich text, and `shortcuts run -o` writes it as RTF. TAI needs the words.
    if s.hasPrefix("{\\rtf") {
        let plain = shortcutsPlainText(fromRTF: s)
        return plain.isEmpty ? (.empty, nil, false) : (.text, plain, false)
    }
    return (.text, s, false)
}

/// One Windows-1252 byte as a scalar. Explicit rather than `String(data:encoding: .windowsCP1252)`: swift-corelibs
/// Foundation on Linux has no Windows-1252 decoder and returns nil, which silently dropped every \'hh (A22, v6.8.6).
func windows1252Scalar(_ b: UInt8) -> Unicode.Scalar {
    let high: [UInt32] = [0x20AC, 0x81, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8D, 0x017D, 0x8F,
                          0x90, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x9D, 0x017E, 0x0178]
    return Unicode.Scalar(b >= 0x80 && b < 0xA0 ? high[Int(b - 0x80)] : UInt32(b))!
}

/// The visible text of an RTF document (Foundation only, so it is Linux-simulated): destinations such as the font and
/// colour tables are skipped; \par / \line become newlines, \tab a tab; \'hh is Windows-1252; \uN is Unicode (its
/// \ucN fallback characters are dropped); \{ \} \\ are literal. Formatting is discarded.
func shortcutsPlainText(fromRTF rtf: String) -> String {
    let skipWords: Set<String> = ["fonttbl", "colortbl", "expandedcolortbl", "stylesheet", "info", "pict", "header", "footer", "listtable", "listoverridetable", "generator"]
    let chars = Array(rtf.unicodeScalars)
    var out = String.UnicodeScalarView()
    var skipStack: [Bool] = [], skip = false, ucSkip = 1, pendingSkip = 0
    var bytes: [UInt8] = []
    func flushBytes() {
        guard !bytes.isEmpty else { return }
        if !skip { for b in bytes { out.append(windows1252Scalar(b)) } }
        bytes.removeAll()
    }
    func emitChar(_ c: Unicode.Scalar) {
        if pendingSkip > 0 { pendingSkip -= 1; return }
        flushBytes(); if !skip { out.append(c) }
    }
    var i = 0
    while i < chars.count {
        let c = chars[i]
        switch c {
        case "{": flushBytes(); skipStack.append(skip); i += 1
        case "}": flushBytes(); skip = skipStack.popLast() ?? false; i += 1
        case "\r", "\n": i += 1
        case "\\":
            guard i + 1 < chars.count else { i += 1; continue }
            let n = chars[i + 1]
            if n == "{" || n == "}" || n == "\\" { emitChar(n); i += 2 }
            else if n == "'" {
                let hex = i + 3 < chars.count ? String(String.UnicodeScalarView([chars[i + 2], chars[i + 3]])) : ""
                if pendingSkip > 0 { pendingSkip -= 1 } else if let b = UInt8(hex, radix: 16) { bytes.append(b) }
                i += 4
            } else if n == "*" { skip = true; i += 2 }
            else if n == "\n" || n == "\r" { emitChar("\n"); i += 2 }
            else if n == "~" { emitChar("\u{00A0}"); i += 2 }
            else if n == "_" { emitChar("-"); i += 2 }
            else if CharacterSet.letters.contains(n) {
                var j = i + 1, word = String.UnicodeScalarView()
                while j < chars.count, CharacterSet.letters.contains(chars[j]), chars[j].isASCII { word.append(chars[j]); j += 1 }
                var num = String.UnicodeScalarView()
                if j < chars.count, chars[j] == "-" { num.append(chars[j]); j += 1 }
                while j < chars.count, CharacterSet.decimalDigits.contains(chars[j]), chars[j].isASCII { num.append(chars[j]); j += 1 }
                if j < chars.count, chars[j] == " " { j += 1 }
                let w = String(word), value = Int(String(num))
                switch w {
                case "par", "line", "row": emitChar("\n")
                case "tab", "cell": emitChar("\t")
                case "uc": ucSkip = max(0, value ?? 1)
                case "u":
                    if let v = value, let scalar = Unicode.Scalar(UInt32(v < 0 ? v + 65536 : v)) { emitChar(scalar); pendingSkip = ucSkip }
                default: if skipWords.contains(w) { skip = true }
                }
                i = j
            } else { i += 2 }
        default: emitChar(c); i += 1
        }
    }
    flushBytes()
    return String(out).trimmingCharacters(in: .whitespacesAndNewlines)
}

/// A shortcut name LocAI will pass to the command: 1–255 characters, no control characters. Arguments go straight to
/// the process (no shell), so quoting is never involved.
func shortcutsValidName(_ name: String) -> Bool {
    !name.isEmpty && name.count <= 255 && !name.unicodeScalars.contains { CharacterSet.controlCharacters.contains($0) }
}

/// Temp files the runner left in the exchange directory (0 unless a run is in progress). The Gate S retained-state check.
func shortcutsLeftoverCount(_ dir: String) -> Int {
    ((try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? []).filter { $0.hasPrefix("sc-") }.count
}

final class ShortcutsRunner: @unchecked Sendable {
    let executable: String
    let openExecutable: String
    let exchangeDir: String
    let heartbeatMs: Int
    let killGraceMs: Int
    /// All state lives on this queue and every callback is delivered on it (the main queue in LocAI Senses).
    let queue: DispatchQueue

    private final class ActiveRun {
        let process = Process()
        let started = Date()
        var inPath: String?
        var outPath = ""
        let stderr = ShortcutsPipeBuffer(limit: SHORTCUTS_STDERR_LIMIT)
        var heartbeat: DispatchSourceTimer?
        var deadline: DispatchWorkItem?
        var kill: DispatchWorkItem?
        var stopReason: ShortcutsOutcome?
        var heartbeats = 0
        var killed = false
        var completion: ((ShortcutsRunResult) -> Void)?
    }
    private var active: ActiveRun?
    private var deferred: (() -> Void)?
    /// The last folder listing's state, for readiness: nil until LocAI has listed once.
    private(set) var lastFolderMissing: Bool?

    var busy: Bool { active != nil }
    var executablePresent: Bool { FileManager.default.isExecutableFile(atPath: executable) }

    init(executable: String = SHORTCUTS_EXECUTABLE, openExecutable: String = SHORTCUTS_OPEN_EXECUTABLE, exchangeDir: String,
         queue: DispatchQueue = .main, heartbeatMs: Int = SHORTCUTS_HEARTBEAT_MS, killGraceMs: Int = SHORTCUTS_KILL_GRACE_MS) {
        self.executable = executable; self.openExecutable = openExecutable; self.exchangeDir = exchangeDir
        self.queue = queue; self.heartbeatMs = heartbeatMs; self.killGraceMs = killGraceMs
    }

    private func elapsedMs(_ since: Date) -> Int { Int(Date().timeIntervalSince(since) * 1000) }
    private func remove(_ path: String?) { if let path { try? FileManager.default.removeItem(atPath: path) } }

    /// Runs one shortcut. Call on `queue`. `onHeartbeat(elapsedMs)` fires every `heartbeatMs` while the process lives.
    func run(name: String, input: String?, deadlineMs: Int, onHeartbeat: @escaping (Int) -> Void, completion: @escaping (ShortcutsRunResult) -> Void) {
        let started = Date()
        if let a = active {
            // A run that is already stopping (cancelled or past its deadline) exits within the kill grace; one new run
            // may wait for it instead of failing busy. Anything more is busy.
            if a.stopReason != nil && deferred == nil {
                deferred = { [weak self] in self?.run(name: name, input: input, deadlineMs: deadlineMs, onHeartbeat: onHeartbeat, completion: completion) }
                return
            }
            completion(ShortcutsRunResult(outcome: .busy, detail: "Another shortcut is running.")); return
        }
        guard shortcutsValidName(name) else { completion(ShortcutsRunResult(outcome: .invalid, detail: "A shortcut name is 1–255 characters with no control characters.")); return }
        if let input, input.count > SHORTCUTS_MAX_INPUT_CHARS {
            completion(ShortcutsRunResult(outcome: .invalid, detail: "The input is \(input.count) characters; the limit is \(SHORTCUTS_MAX_INPUT_CHARS).")); return
        }
        let deadline = max(1, min(deadlineMs, SHORTCUTS_MAX_DEADLINE_MS))
        let r = ActiveRun()
        let id = UUID().uuidString.lowercased()
        r.outPath = (exchangeDir as NSString).appendingPathComponent("sc-out-\(id)")
        if let input {
            let p = (exchangeDir as NSString).appendingPathComponent("sc-in-\(id).txt")
            guard FileManager.default.createFile(atPath: p, contents: Data(input.utf8), attributes: [.posixPermissions: 0o600]) else {
                completion(ShortcutsRunResult(outcome: .launchFailed, ms: elapsedMs(started), detail: "The input could not be written to LocAI Senses' exchange directory.")); return
            }
            r.inPath = p
        }
        r.process.executableURL = URL(fileURLWithPath: executable)
        r.process.arguments = ["run", name] + (r.inPath.map { ["-i", $0] } ?? []) + ["-o", r.outPath]
        r.process.standardInput = FileHandle.nullDevice
        let err = Pipe(), out = Pipe()
        r.process.standardError = err
        r.process.standardOutput = out
        err.fileHandleForReading.readabilityHandler = { [buf = r.stderr] h in buf.append(h.availableData) }
        out.fileHandleForReading.readabilityHandler = { h in _ = h.availableData }   // drained, never kept
        r.completion = completion
        r.process.terminationHandler = { [weak self] _ in self?.queue.async { self?.finished(r, pipes: [err, out]) } }
        do { try r.process.run() } catch {
            err.fileHandleForReading.readabilityHandler = nil; out.fileHandleForReading.readabilityHandler = nil
            remove(r.inPath)
            completion(ShortcutsRunResult(outcome: .launchFailed, ms: elapsedMs(started), detail: "The shortcuts command could not start: \(error)")); return
        }
        active = r
        let hb = DispatchSource.makeTimerSource(queue: queue)
        hb.schedule(deadline: .now() + .milliseconds(heartbeatMs), repeating: .milliseconds(heartbeatMs))
        hb.setEventHandler { [weak self, weak r] in
            guard let self, let r, self.active === r else { return }
            r.heartbeats += 1
            onHeartbeat(self.elapsedMs(r.started))
        }
        hb.resume()
        r.heartbeat = hb
        let d = DispatchWorkItem { [weak self, weak r] in if let self, let r { self.stop(r, .timedOut) } }
        r.deadline = d
        queue.asyncAfter(deadline: .now() + .milliseconds(deadline), execute: d)
    }

    /// Cancels the running shortcut, if any. The completion still arrives (outcome `cancelled`) once it has exited.
    @discardableResult func cancel() -> Bool {
        guard let r = active else { return false }
        stop(r, .cancelled)
        return true
    }

    private func stop(_ r: ActiveRun, _ reason: ShortcutsOutcome) {
        guard active === r, r.stopReason == nil else { return }
        r.stopReason = reason
        r.process.terminate()   // SIGTERM
        let k = DispatchWorkItem { [weak r] in
            guard let r, r.process.isRunning else { return }
            r.killed = true
            kill(r.process.processIdentifier, SIGKILL)
        }
        r.kill = k
        queue.asyncAfter(deadline: .now() + .milliseconds(killGraceMs), execute: k)
    }

    private func finished(_ r: ActiveRun, pipes: [Pipe]) {
        guard active === r else { return }
        active = nil
        r.heartbeat?.cancel(); r.deadline?.cancel(); r.kill?.cancel()
        for p in pipes {
            p.fileHandleForReading.readabilityHandler = nil
            if p === pipes.first { r.stderr.append(p.fileHandleForReading.readDataToEndOfFile()) }
        }
        let data = FileManager.default.contents(atPath: r.outPath)
        remove(r.inPath); remove(r.outPath)
        var result = ShortcutsRunResult(outcome: .ok, exitCode: r.process.terminationStatus, ms: elapsedMs(r.started), outputBytes: data?.count ?? 0,
                                        stderr: r.stderr.text(), heartbeats: r.heartbeats, killed: r.killed)
        if let reason = r.stopReason {
            result.outcome = reason
            result.outputBytes = 0
            result.detail = reason == .timedOut ? "The shortcut passed its deadline and was stopped." : "Cancelled by LocAI."
        } else if r.process.terminationReason == .uncaughtSignal || r.process.terminationStatus != 0 {
            result.outcome = .nonzeroExit
            result.detail = r.process.terminationReason == .uncaughtSignal ? "The shortcuts command was ended by signal \(r.process.terminationStatus)." : "The shortcuts command exited with status \(r.process.terminationStatus)."
        } else {
            let c = shortcutsClassifyOutput(data)
            result.outputKind = c.kind
            if c.nonUTF8 { result.outcome = .nonUTF8; result.outputKind = .text; result.detail = "The output is not valid UTF-8 text." }
            else if c.kind == .empty { result.outcome = .empty; result.detail = "The shortcut produced no output." }
            else if c.kind == .nonText { result.outcome = .nonText; result.detail = "The shortcut produced something that is not text (\(result.outputBytes) bytes)." }
            else { result.text = c.text }
        }
        let done = r.completion; r.completion = nil
        done?(result)
        if let next = deferred { deferred = nil; next() }
    }

    // ── short commands: list, view, open ─────────────────────────────────────────────────────────────
    /// Runs a short command and collects stdout (bounded). Never more than `deadlineMs`.
    func capture(_ exe: String, _ args: [String], deadlineMs: Int = SHORTCUTS_LIST_DEADLINE_MS, completion: @escaping (_ exit: Int32?, _ stdout: String, _ stderr: String, _ timedOut: Bool) -> Void) {
        let p = Process(), out = Pipe(), err = Pipe()
        let o = ShortcutsPipeBuffer(limit: 256 * 1024), e = ShortcutsPipeBuffer(limit: SHORTCUTS_STDERR_LIMIT)
        p.executableURL = URL(fileURLWithPath: exe); p.arguments = args
        p.standardInput = FileHandle.nullDevice; p.standardOutput = out; p.standardError = err
        out.fileHandleForReading.readabilityHandler = { h in o.append(h.availableData) }
        err.fileHandleForReading.readabilityHandler = { h in e.append(h.availableData) }
        var timedOut = false, done = false
        let timer = DispatchWorkItem { if p.isRunning { timedOut = true; p.terminate() } }
        p.terminationHandler = { [queue] proc in
            queue.async {
                guard !done else { return }
                done = true; timer.cancel()
                out.fileHandleForReading.readabilityHandler = nil; err.fileHandleForReading.readabilityHandler = nil
                o.append(out.fileHandleForReading.readDataToEndOfFile()); e.append(err.fileHandleForReading.readDataToEndOfFile())
                completion(timedOut ? nil : proc.terminationStatus, o.text(), e.text(), timedOut)
            }
        }
        do { try p.run() } catch {
            out.fileHandleForReading.readabilityHandler = nil; err.fileHandleForReading.readabilityHandler = nil
            completion(nil, "", "\(error)", false); return
        }
        queue.asyncAfter(deadline: .now() + .milliseconds(deadlineMs), execute: timer)
    }

    private static func lines(_ s: String) -> [String] {
        s.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    /// The shortcuts in one folder (default "TAI"), or every shortcut with `all`. A missing folder is a result
    /// (`folderMissing: true`), never an error.
    func list(folder: String, all: Bool, completion: @escaping (ShortcutsListResult) -> Void) {
        let started = Date()
        let finish: (ShortcutsListResult) -> Void = { [weak self] r in
            var r = r
            r.ms = self?.elapsedMs(started) ?? 0
            if !all && r.ok { self?.lastFolderMissing = r.folderMissing }
            completion(r)
        }
        if all {
            capture(executable, ["list"]) { exit, out, err, timedOut in
                finish(exit == 0 ? ShortcutsListResult(names: Self.lines(out)) : ShortcutsListResult(ok: false, detail: timedOut ? "Listing shortcuts timed out." : err))
            }
            return
        }
        capture(executable, ["list", "--folders"]) { [weak self] exit, out, err, timedOut in
            guard let self else { return }
            guard exit == 0 else { finish(ShortcutsListResult(ok: false, detail: timedOut ? "Listing folders timed out." : err)); return }
            guard Self.lines(out).contains(folder) else { finish(ShortcutsListResult(folderMissing: true)); return }
            self.capture(self.executable, ["list", "--folder-name", folder]) { exit, out, _, _ in
                if exit == 0 {
                    let names = Self.lines(out)
                    self.capture(self.executable, ["list", "--folder-name", folder, "--show-identifiers"]) { exit2, out2, _, _ in
                        var r = ShortcutsListResult(names: names)
                        if exit2 == 0 { r.ids = shortcutIdentifiers(out2).filter { names.contains($0.key) } }
                        finish(r)
                    }
                    return
                }
                self.capture(self.executable, ["list", "-f", folder]) { exit, out, err, timedOut in
                    finish(exit == 0 ? ShortcutsListResult(names: Self.lines(out)) : ShortcutsListResult(ok: false, detail: timedOut ? "Listing the folder timed out." : err))
                }
            }
        }
    }

    /// Opens Shortcuts at one shortcut (`shortcuts view`), or the app for a new shortcut (URL, then the app itself).
    func open(name: String?, completion: @escaping (_ ok: Bool, _ how: String, _ detail: String) -> Void) {
        if let name {
            guard shortcutsValidName(name) else { completion(false, "view", "Invalid shortcut name."); return }
            capture(executable, ["view", name]) { exit, _, err, _ in completion(exit == 0, "view", exit == 0 ? "" : err) }
            return
        }
        capture(openExecutable, ["shortcuts://create-shortcut"]) { [weak self] exit, _, _, _ in
            guard let self else { return }
            if exit == 0 { completion(true, "create-url", ""); return }
            self.capture(self.openExecutable, ["-b", "com.apple.shortcuts"]) { exit, _, err, _ in completion(exit == 0, "app", exit == 0 ? "" : err) }
        }
    }
}
