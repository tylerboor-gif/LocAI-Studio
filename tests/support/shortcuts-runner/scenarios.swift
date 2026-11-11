// LocAI v6.8.6 Gate A — Linux simulation of ShortcutsRunner.swift (assembled by scripts/tai-native/shortcuts-sim.mjs).
// Real child processes: the runner launches scripts/tai-native/fixture-shortcuts.mjs as its `shortcuts` executable.
// argv: <fake shortcuts executable> <exchange dir>. One JSON line per scenario. Not the owner's Mac, not Apple's tool.

let fake = CommandLine.arguments[1]
let exchange = CommandLine.arguments[2]
let q = DispatchQueue(label: "locai.shortcuts-sim")

func emit(_ o: [String: Any]) {
    let d = try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys])
    print(String(decoding: d, as: UTF8.self)); fflush(stdout)
}
func leftovers() -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: exchange)) ?? []).filter { $0.hasPrefix("sc-") } }

/// One run, waited for on the sim thread. `during` runs on the runner queue after `afterMs` (for cancel / busy).
func runOnce(_ runner: ShortcutsRunner, _ name: String, input: String? = nil, deadlineMs: Int = 10_000, afterMs: Int? = nil, during: ((ShortcutsRunner) -> Void)? = nil) -> (ShortcutsRunResult, [Int]) {
    let sem = DispatchSemaphore(value: 0)
    var result = ShortcutsRunResult(outcome: .invalid)
    var beats: [Int] = []
    q.async {
        runner.run(name: name, input: input, deadlineMs: deadlineMs, onHeartbeat: { beats.append($0) }) { r in result = r; sem.signal() }
        if let afterMs, let during { q.asyncAfter(deadline: .now() + .milliseconds(afterMs)) { during(runner) } }
    }
    sem.wait()
    return (result, beats)
}

let runner = ShortcutsRunner(executable: fake, openExecutable: FileManager.default.isExecutableFile(atPath: "/usr/bin/true") ? "/usr/bin/true" : "/bin/true", exchangeDir: exchange, queue: q, heartbeatMs: 250, killGraceMs: 600)
func scenario(_ id: String, _ check: () -> [String: Any]) {
    var row = check()
    let left = leftovers()
    row["scenario"] = id
    row["leftovers"] = left
    if !left.isEmpty { row["correct"] = false }
    emit(row)
}

scenario("A1-success-text") {
    let (r, _) = runOnce(runner, "sim-ok", input: "hello")
    return ["correct": r.outcome == .ok && r.text == "ok:5" && r.exitCode == 0 && r.outputKind == .text, "outcome": r.outcome.rawValue, "text": r.text ?? NSNull(), "ms": r.ms]
}
scenario("A2-utf8-roundtrip") {
    let s = "café ☕ 東京 — “quotes”\nsecond line"
    let (r, _) = runOnce(runner, "sim-echo", input: s)
    return ["correct": r.outcome == .ok && r.text == s && r.outputBytes == Data(s.utf8).count, "outcome": r.outcome.rawValue, "outputBytes": r.outputBytes]
}
scenario("A3-empty-output") {
    let (a, _) = runOnce(runner, "sim-empty"), (b, _) = runOnce(runner, "sim-no-output")
    return ["correct": a.outcome == .empty && b.outcome == .empty && a.text == nil && b.text == nil, "outcomes": [a.outcome.rawValue, b.outcome.rawValue]]
}
scenario("A4-nonzero-exit-keeps-stderr") {
    let (r, _) = runOnce(runner, "sim-nonzero")
    return ["correct": r.outcome == .nonzeroExit && r.exitCode == 1 && r.stderr.contains("not supported on this Mac") && r.text == nil, "outcome": r.outcome.rawValue, "exitCode": Int(r.exitCode ?? -1)]
}
scenario("A5-unknown-shortcut-is-nonzero") {
    let (r, _) = runOnce(runner, "No Such Shortcut")
    return ["correct": r.outcome == .nonzeroExit && r.stderr.contains("Couldn’t find shortcut"), "outcome": r.outcome.rawValue]
}
scenario("A6-hang-hits-deadline") {
    let (r, beats) = runOnce(runner, "sim-hang", deadlineMs: 1200)
    return ["correct": r.outcome == .timedOut && r.ms >= 1200 && r.ms < 4000 && !r.killed && beats.count >= 3 && r.text == nil, "outcome": r.outcome.rawValue, "ms": r.ms, "heartbeats": beats.count, "killed": r.killed]
}
scenario("A7-sigterm-ignored-then-sigkill") {
    let (r, _) = runOnce(runner, "sim-stubborn", deadlineMs: 800)
    return ["correct": r.outcome == .timedOut && r.killed && r.ms >= 800 + 600 && r.ms < 5000, "outcome": r.outcome.rawValue, "ms": r.ms, "killed": r.killed]
}
scenario("A8-cancel") {
    let (r, _) = runOnce(runner, "sim-hang", deadlineMs: 20_000, afterMs: 700) { $0.cancel() }
    return ["correct": r.outcome == .cancelled && r.ms >= 700 && r.ms < 3000 && !runner.busy, "outcome": r.outcome.rawValue, "ms": r.ms]
}
scenario("A9-heartbeat-cadence") {
    setenv("LOCAI_FAKE_SHORTCUTS_SLOW_MS", "2000", 1)
    let (r, beats) = runOnce(runner, "sim-ok-slow")
    unsetenv("LOCAI_FAKE_SHORTCUTS_SLOW_MS")
    let gaps = zip(beats.dropFirst(), beats).map { $0 - $1 }
    let steady = gaps.allSatisfy { $0 >= 150 && $0 <= 400 }
    return ["correct": r.outcome == .ok && r.text == "slow ok" && beats.count >= 6 && beats.count <= 10 && steady && r.heartbeats == beats.count, "heartbeats": beats.count, "gapsMs": gaps, "firstMs": beats.first ?? -1]
}
scenario("A10-busy-second-run") {
    var second = ShortcutsRunResult(outcome: .invalid)
    let (first, _) = runOnce(runner, "sim-hang", deadlineMs: 20_000, afterMs: 300) { r in
        r.run(name: "sim-ok", input: nil, deadlineMs: 5000, onHeartbeat: { _ in }) { second = $0 }
        q.asyncAfter(deadline: .now() + .milliseconds(200)) { r.cancel() }
    }
    return ["correct": second.outcome == .busy && first.outcome == .cancelled, "second": second.outcome.rawValue, "first": first.outcome.rawValue]
}
scenario("A11-non-text-reported-by-size") {
    let (r, _) = runOnce(runner, "sim-non-text")
    return ["correct": r.outcome == .nonText && r.outputKind == .nonText && r.outputBytes == 16 && r.text == nil, "outcome": r.outcome.rawValue, "outputBytes": r.outputBytes]
}
scenario("A12-non-utf8-is-typed") {
    let (r, _) = runOnce(runner, "sim-non-utf8")
    return ["correct": r.outcome == .nonUTF8 && r.text == nil, "outcome": r.outcome.rawValue]
}
scenario("A13-stderr-bounded") {
    let (r, _) = runOnce(runner, "sim-stderr-flood")
    return ["correct": r.outcome == .nonzeroExit && Data(r.stderr.utf8).count <= SHORTCUTS_STDERR_LIMIT + 3 && r.stderr.hasSuffix("…"), "stderrBytes": Data(r.stderr.utf8).count]
}
scenario("A14-input-bound") {
    let (over, _) = runOnce(runner, "sim-ok", input: String(repeating: "x", count: SHORTCUTS_MAX_INPUT_CHARS + 1))
    let (at, _) = runOnce(runner, "sim-ok", input: String(repeating: "x", count: SHORTCUTS_MAX_INPUT_CHARS))
    return ["correct": over.outcome == .invalid && at.outcome == .ok && at.text == "ok:\(SHORTCUTS_MAX_INPUT_CHARS)", "over": over.outcome.rawValue, "at": at.outcome.rawValue]
}
scenario("A15-launch-failure") {
    let missing = ShortcutsRunner(executable: "/nonexistent/shortcuts", exchangeDir: exchange, queue: q)
    let (r, _) = runOnce(missing, "sim-ok", input: "x")
    return ["correct": r.outcome == .launchFailed && !missing.executablePresent, "outcome": r.outcome.rawValue]
}
scenario("A16-invalid-name") {
    let (r, _) = runOnce(runner, "bad\nname")
    return ["correct": r.outcome == .invalid, "outcome": r.outcome.rawValue]
}
func listOnce(_ folder: String, all: Bool = false) -> ShortcutsListResult {
    let sem = DispatchSemaphore(value: 0); var out = ShortcutsListResult()
    q.async { runner.list(folder: folder, all: all) { out = $0; sem.signal() } }
    sem.wait(); return out
}
scenario("A17-list-folder") {
    let r = listOnce("TAI")
    return ["correct": r.ok && !r.folderMissing && r.names.contains("TAI Cloud") && r.names.contains("TAI ChatGPT") && runner.lastFolderMissing == false, "names": r.names]
}
scenario("A18-folder-missing-is-not-an-error") {
    setenv("LOCAI_FAKE_SHORTCUTS_NO_FOLDER", "1", 1)
    let r = listOnce("TAI")
    unsetenv("LOCAI_FAKE_SHORTCUTS_NO_FOLDER")
    return ["correct": r.ok && r.folderMissing && r.names.isEmpty && runner.lastFolderMissing == true, "folderMissing": r.folderMissing]
}
scenario("A19-list-all") {
    let r = listOnce("TAI", all: true)
    return ["correct": r.ok && r.names.contains("Other Shortcut") && r.names.contains("TAI Cloud"), "count": r.names.count]
}
scenario("A20-open") {
    let sem = DispatchSemaphore(value: 0); var a: (Bool, String) = (false, ""), b: (Bool, String) = (false, "")
    q.async { runner.open(name: "sim-ok") { ok, how, _ in a = (ok, how); runner.open(name: nil) { ok, how, _ in b = (ok, how); sem.signal() } } }
    sem.wait()
    return ["correct": a.0 && a.1 == "view" && b.0 && b.1 == "create-url", "view": a.1, "create": b.1]
}
scenario("A21-run-waits-for-a-stopping-run") {
    var second = ShortcutsRunResult(outcome: .invalid), third = ShortcutsRunResult(outcome: .invalid)
    let sem = DispatchSemaphore(value: 0)
    let (first, _) = runOnce(runner, "sim-stubborn", deadlineMs: 20_000, afterMs: 300) { r in
        r.cancel()
        r.run(name: "sim-ok", input: "ab", deadlineMs: 5000, onHeartbeat: { _ in }) { second = $0; sem.signal() }
        r.run(name: "sim-ok", input: nil, deadlineMs: 5000, onHeartbeat: { _ in }) { third = $0 }
    }
    sem.wait()
    return ["correct": first.outcome == .cancelled && first.killed && second.outcome == .ok && second.text == "ok:2" && third.outcome == .busy, "first": first.outcome.rawValue, "second": second.outcome.rawValue, "third": third.outcome.rawValue]
}
// Owner-Mac round 2: "Use Model" answers arrive as RTF (the fake writes the macOS 26.5.2 shape). TAI gets the words.
scenario("A22-rtf-output-is-plain-text") {
    let (r, _) = runOnce(runner, "sim-rtf", input: "PCC test complete.")
    let direct = shortcutsPlainText(fromRTF: "{\\rtf1\\ansi{\\fonttbl\\f0 Helvetica;}{\\*\\expandedcolortbl;;}\\f0\\fs24 \\cf0 PCC test complete.}")
    let want = "Caf\u{00E9} \u{2019}s {ok}\nPCC test complete."
    return ["correct": r.outcome == .ok && r.outputKind == .text && r.text == want && direct == "PCC test complete.", "outcome": r.outcome.rawValue, "text": r.text ?? NSNull(), "direct": direct]
}
