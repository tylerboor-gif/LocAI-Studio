// LocAI v6.8.6 Gate A — module "shortcuts" in LocAI Senses.app: thin broker glue over ShortcutsRunner (Foundation-only,
// Linux-simulated by scripts/tai-native/shortcuts-sim.mjs).
//
//   list    {folder?: "TAI", all?: bool}           → {names, folderMissing}
//   run     {name, inputText?, deadlineMs?}        → stream {type:"heartbeat", elapsedMs} every second, then
//                                                    {outcome, text, exitCode, ms, outputBytes, outputKind, stderr, …}
//   cancel  {}                                     → stops the running shortcut (SIGTERM, then SIGKILL after 2 s)
//   open    {name?}                                → Shortcuts at that shortcut, or the app for a new one
//
// Who may run what is decided in LocAI's TypeScript run path (owner approval, TAI-only), never by this module or by
// a model. Only one shortcut runs at a time; a second run gets `busy`. The executable is /usr/bin/shortcuts unless
// LOCAI_SHORTCUTS_EXECUTABLE names another absolute executable (simulations and fixtures); the manifest says which.

import Foundation

final class ShortcutsModule: BrokerModule {
    let id = "shortcuts"
    let version = "1"
    private let runner: ShortcutsRunner
    private let overridden: Bool
    private var runCall: BrokerCall?

    init() {
        let override = ProcessInfo.processInfo.environment["LOCAI_SHORTCUTS_EXECUTABLE"].flatMap { p -> String? in
            p.hasPrefix("/") && FileManager.default.isExecutableFile(atPath: p) ? p : nil
        }
        overridden = override != nil
        runner = ShortcutsRunner(executable: override ?? SHORTCUTS_EXECUTABLE, exchangeDir: sensesExchangeDir)
    }

    private func readiness() -> (String, String) {
        if !runner.executablePresent { return ("shortcuts-cli-missing", "The shortcuts command was not found at \(runner.executable).") }
        switch runner.lastFolderMissing {
        case .some(true): return ("folder-missing", "There is no Shortcuts folder named TAI yet.")
        case .some(false): return ("ready", "")
        case .none: return ("unknown", "Shortcuts has not been listed yet.")
        }
    }

    func manifest() -> [String: Any] {
        let (state, reason) = readiness()
        return ["id": id, "version": version, "operations": ["list", "run", "cancel", "open"], "readiness": state, "readinessReason": reason,
                "permission": "not-required", "osGating": ["minimum": "26.0"], "busy": runner.busy,
                "executable": overridden ? "override" : "system", "maxInputChars": SHORTCUTS_MAX_INPUT_CHARS,
                "maxDeadlineMs": SHORTCUTS_MAX_DEADLINE_MS, "heartbeatMs": SHORTCUTS_HEARTBEAT_MS,
                "exchangeLeftovers": shortcutsLeftoverCount(sensesExchangeDir)]
    }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "list":
            let folder = (call.args["folder"] as? String).flatMap { shortcutsValidName($0) ? $0 : nil } ?? "TAI"
            runner.list(folder: folder, all: (call.args["all"] as? Bool) == true) { r in
                if r.ok { call.finish(r.dictionary(), receiptExtra: ["count": r.names.count, "folderMissing": r.folderMissing]) }
                else { call.fail("list-failed", r.detail.isEmpty ? "Shortcuts could not be listed." : String(r.detail.prefix(SHORTCUTS_STDERR_LIMIT)), .unavailable) }
            }
        case "run":
            guard let name = call.args["name"] as? String, shortcutsValidName(name) else { call.fail("invalid", "run needs a shortcut name.", .invalid); return }
            let input = call.args["inputText"] as? String
            let deadline = (call.args["deadlineMs"] as? Int) ?? (call.args["deadlineMs"] as? Double).map { Int($0) } ?? SHORTCUTS_DEFAULT_DEADLINE_MS
            runCall = call
            call.onCancel = { [weak self] in self?.runner.cancel() }   // LocAI cancelled the call (owner Stop or watchdog)
            runner.run(name: name, input: input, deadlineMs: deadline, onHeartbeat: { ms in call.chunk(["type": "heartbeat", "elapsedMs": ms]) }) { [weak self] r in
                if self?.runCall === call { self?.runCall = nil }
                switch r.outcome {
                case .busy: call.fail("busy", r.detail, .refused)
                case .invalid: call.fail("invalid", r.detail, .invalid)
                case .launchFailed: call.fail("launch-failed", r.detail, .unavailable)
                case .cancelled where call.cancelled: break   // the broker already answered the cancel
                default:
                    let cls: BrokerResultClass = r.outcome == .ok || r.outcome == .nonText ? .ok : r.outcome == .timedOut ? .deadline : r.outcome == .cancelled ? .cancelled : .error
                    call.finish(r.dictionary(), cls, receiptExtra: ["outcome": r.outcome.rawValue, "outputBytes": r.outputBytes, "heartbeats": r.heartbeats])
                }
            }
        case "cancel":
            let had = runner.cancel()
            call.finish(["cancelled": had])
        case "open":
            runner.open(name: call.args["name"] as? String) { ok, how, detail in
                if ok { call.finish(["opened": true, "how": how]) } else { call.fail("open-failed", detail.isEmpty ? "Shortcuts could not be opened." : String(detail.prefix(400)), .unavailable) }
            }
        default:
            call.fail("unknown-op", "shortcuts has no operation \(call.op).", .invalid)
        }
    }

    func shutdown() { runner.cancel() }
}
