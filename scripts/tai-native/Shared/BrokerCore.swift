// LocAI v6.8.5 M1 — shared broker core for LocAI Voice.app and LocAI Senses.app.
//
// Protocol v1 (docs/architecture/TAI_BROKER_PROTOCOL.md): newline-delimited JSON over a Unix domain socket the
// LocAI launcher owns. The app is the CLIENT: it connects, proves it read the per-launch 0600 token file, sends
// `hello` and `capabilities`, then serves `invoke`/`cancel` and answers `ping`. Frames are capped at 1 MiB.
// Every invoke ends in exactly one `result` or `error`, and every one of those carries a receipt.
//
// Honest limit: any process running as the owner can also reach the socket; the boundary is the user account.
//
// v6.8.8.13 session 1 (A1): LocAI Vault speaks the same frames over the pipes its launcher started it with (`runPiped`), so there is
// no socket for another process to reach. Its launcher sends the launch token as the first frame, never on a command line.
//
// No top-level statements here (only main.swift may have them). Foundation + Darwin only.

import Foundation
import Darwin

let BROKER_PROTOCOL = "locai-broker/1"
let BROKER_MAX_FRAME = 1 << 20
let BROKER_BUILD_ID = "6.8.5-m1"

func brokerNowMs() -> Double { Date().timeIntervalSince1970 * 1000 }
func brokerLog(_ s: String) { FileHandle.standardError.write("[locai-broker] \(s)\n".data(using: .utf8)!) }

/// macOS build string such as "25F84" (kern.osversion). Capabilities, never OS versions, drive LocAI;
/// the build is recorded on receipts so benchmark records stay comparable across macOS upgrades.
func brokerOSBuild() -> String {
    var size = 0
    guard sysctlbyname("kern.osversion", nil, &size, nil, 0) == 0, size > 0 else { return "unknown" }
    var buf = [CChar](repeating: 0, count: size)
    guard sysctlbyname("kern.osversion", &buf, &size, nil, 0) == 0 else { return "unknown" }
    return String(cString: buf)
}
func brokerOSVersion() -> String {
    let v = ProcessInfo.processInfo.operatingSystemVersion
    return "\(v.majorVersion).\(v.minorVersion).\(v.patchVersion)"
}

// ── resources (telemetry and benchmark fingerprint; VERIFY on the owner's Mac) ─────────────────────
/// This app's resident memory in bytes (mach task_info).
func brokerResidentBytes() -> UInt64 {
    var info = mach_task_basic_info()
    var count = mach_msg_type_number_t(MemoryLayout<mach_task_basic_info>.size / MemoryLayout<natural_t>.size)
    let kr = withUnsafeMutablePointer(to: &info) { ptr in
        ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(MACH_TASK_BASIC_INFO), $0, &count) }
    }
    return kr == KERN_SUCCESS ? info.resident_size : 0
}
/// System memory pressure as macOS reports it (kern.memorystatus_vm_pressure_level).
func brokerMemoryPressure() -> String {
    var level: Int32 = 0
    var size = MemoryLayout<Int32>.size
    guard sysctlbyname("kern.memorystatus_vm_pressure_level", &level, &size, nil, 0) == 0 else { return "unknown" }
    switch level {
    case 1: return "normal"
    case 2: return "warning"
    case 4: return "critical"
    default: return "unknown-\(level)"
    }
}
func brokerThermalState() -> String {
    switch ProcessInfo.processInfo.thermalState {
    case .nominal: return "nominal"
    case .fair: return "fair"
    case .serious: return "serious"
    case .critical: return "critical"
    @unknown default: return "unknown"
    }
}
func brokerSysctlString(_ name: String) -> String {
    var size = 0
    guard sysctlbyname(name, nil, &size, nil, 0) == 0, size > 0 else { return "unknown" }
    var buf = [CChar](repeating: 0, count: size)
    guard sysctlbyname(name, &buf, &size, nil, 0) == 0 else { return "unknown" }
    return String(cString: buf)
}

struct BrokerArgs {
    let socket: String
    let tokenFile: String
    let app: String
    static func parse(_ argv: [String]) -> BrokerArgs? {
        var map: [String: String] = [:]
        var i = 1
        while i < argv.count {
            let k = argv[i]
            if k.hasPrefix("--"), i + 1 < argv.count { map[String(k.dropFirst(2))] = argv[i + 1]; i += 2 } else { i += 1 }
        }
        guard let s = map["socket"], let t = map["token-file"], let a = map["app"] else { return nil }
        return BrokerArgs(socket: s, tokenFile: t, app: a)
    }
}

// ── socket ───────────────────────────────────────────────────────────────────────────────────────
func brokerConnectUnix(_ path: String) -> Int32? {
    let fd = socket(AF_UNIX, SOCK_STREAM, 0)
    guard fd >= 0 else { return nil }
    var one: Int32 = 1
    _ = setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
    var addr = sockaddr_un()
    addr.sun_family = sa_family_t(AF_UNIX)
    let bytes = Array(path.utf8)
    let capacity = MemoryLayout.size(ofValue: addr.sun_path)
    guard bytes.count < capacity else { close(fd); return nil }
    withUnsafeMutableBytes(of: &addr.sun_path) { raw in
        for (i, b) in bytes.enumerated() { raw[i] = b }
        raw[bytes.count] = 0
    }
    addr.sun_len = UInt8(MemoryLayout<sockaddr_un>.size)
    let len = socklen_t(MemoryLayout<sockaddr_un>.size)
    let rc = withUnsafePointer(to: &addr) { p in
        p.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.connect(fd, $0, len) }
    }
    guard rc == 0 else { close(fd); return nil }
    return fd
}

/// One connection: a serial write queue and one blocking reader thread that splits frames on "\n".
final class BrokerConnection: @unchecked Sendable {
    /// Read from and written to: one socket, or the two ends of a pair of pipes (LocAI Vault).
    let fd: Int32
    let writeFd: Int32
    let maxFrame: Int
    private let writeQueue = DispatchQueue(label: "locai.broker.write")
    private var closed = false

    init(fd: Int32) { self.fd = fd; self.writeFd = fd; self.maxFrame = BROKER_MAX_FRAME }
    init(readFd: Int32, writeFd: Int32, maxFrame: Int) { self.fd = readFd; self.writeFd = writeFd; self.maxFrame = maxFrame }

    func send(_ obj: [String: Any]) {
        guard JSONSerialization.isValidJSONObject(obj),
              var data = try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys]) else {
            brokerLog("dropped a frame that is not valid JSON"); return
        }
        if data.count >= maxFrame {
            // Never exceed the frame cap: replace an oversize frame with a typed error for the same call.
            var err: [String: Any] = ["t": "error", "code": "frame-too-large", "message": "Result exceeded the 1 MiB frame cap; use the exchange directory."]
            if let id = obj["id"] { err["id"] = id }
            guard let d = try? JSONSerialization.data(withJSONObject: err, options: [.sortedKeys]) else { return }
            data = d
        }
        data.append(0x0A)
        let frame = data
        writeQueue.async { [self] in
            if closed { return }
            frame.withUnsafeBytes { raw in
                guard let base = raw.baseAddress else { return }
                var off = 0
                while off < raw.count {
                    let n = Darwin.write(writeFd, base + off, raw.count - off)
                    if n <= 0 { if errno == EINTR { continue }; closed = true; return }
                    off += n
                }
            }
        }
    }

    /// Flush pending writes (used before exit).
    func drain() { writeQueue.sync {} }

    /// v6.8.8.9 s6 (0.1): `onPing` runs on the reader thread itself (never the main queue), so an app whose main thread is
    /// busy starting audio still answers the launcher's heartbeat. Every other frame goes to the main queue as before.
    func startReading(onPing: (([String: Any]) -> Void)? = nil, onFrame: @escaping ([String: Any]) -> Void, onClose: @escaping () -> Void) {
        let fd = self.fd, maxFrame = self.maxFrame
        let thread = Thread {
            var pending = Data()
            var searched = 0   // bytes of `pending` already known to hold no "\n", so a long frame is searched once, not at every read
            var buf = [UInt8](repeating: 0, count: 65536)
            readLoop: while true {
                let n = buf.withUnsafeMutableBytes { Darwin.read(fd, $0.baseAddress, 65536) }
                if n < 0 && errno == EINTR { continue }
                if n <= 0 { break }
                pending.append(contentsOf: buf[0..<n])
                while let nl = pending[(pending.startIndex + searched)...].firstIndex(of: 0x0A) {
                    let line = pending.subdata(in: pending.startIndex..<nl)
                    pending.removeSubrange(pending.startIndex...nl)
                    searched = 0
                    if line.isEmpty { continue }
                    if var obj = (try? JSONSerialization.jsonObject(with: line)) as? [String: Any] {
                        if let onPing = onPing, (obj["t"] as? String) == "ping" { onPing(obj); continue }
                        // v6.8.7.4 round 3 (K4): when the frame arrived, so a call's receipt can say how long it waited
                        // for this app's main thread before its work began.
                        obj["_arrivedMs"] = brokerNowMs()
                        DispatchQueue.main.async { onFrame(obj) }
                    }
                }
                searched = pending.count
                if pending.count > maxFrame { brokerLog("inbound frame over \(maxFrame >> 20) MiB; closing"); break readLoop }
            }
            DispatchQueue.main.async { onClose() }
        }
        thread.stackSize = 1 << 20
        thread.start()
    }
}

// ── calls and modules ────────────────────────────────────────────────────────────────────────────
/// Result classes a receipt may carry. A refusal by Apple's guardrails is its own class (M3), never "error".
enum BrokerResultClass: String {
    case ok, cancelled, deadline, refused, unavailable, denied, invalid, error
    case guardrail = "guardrail-refusal"
}

/// One in-flight invoke. Every path ends in exactly one terminal frame (result or error) with a receipt.
final class BrokerCall: @unchecked Sendable {
    let id: String
    let module: String
    let op: String
    let args: [String: Any]
    let deadlineMs: Double
    let startedAt = brokerNowMs()
    /// K4: when the invoke frame arrived on the reader thread (nil when unknown).
    var arrivedAt: Double?
    private weak var runtime: BrokerRuntime?
    private var seq = 0
    private(set) var finished = false
    private(set) var cancelled = false
    var onCancel: (() -> Void)?

    init(id: String, module: String, op: String, args: [String: Any], deadlineMs: Double, runtime: BrokerRuntime) {
        self.id = id; self.module = module; self.op = op; self.args = args; self.deadlineMs = deadlineMs; self.runtime = runtime
    }

    func receipt(_ resultClass: BrokerResultClass, extra: [String: Any] = [:]) -> [String: Any] {
        let end = brokerNowMs()
        var r: [String: Any] = ["callId": id, "module": module, "op": op, "startedAt": Int(startedAt), "endedAt": Int(end),
                                "ms": Int(end - startedAt), "osBuild": brokerOSBuild(), "resultClass": resultClass.rawValue,
                                "app": runtime?.app ?? "unknown", "build": BROKER_BUILD_ID, "metering": "not-metered"]
        // K4: the time this call waited for the app's main thread before its work began (the rest of `ms` is the work).
        if let a = arrivedAt { r["queuedMs"] = Int(max(0, startedAt - a)) }
        if let consent = args["consentRef"] as? String { r["consentRef"] = consent } else { r["consentRef"] = NSNull() }
        for (k, v) in extra { r[k] = v }
        return r
    }

    /// Stream one chunk (main queue). Ignored after the call finished.
    func chunk(_ value: [String: Any]) {
        guard !finished else { return }
        seq += 1
        runtime?.connection?.send(["t": "stream", "id": id, "seq": seq, "chunk": value])
    }

    func finish(_ result: [String: Any], _ resultClass: BrokerResultClass = .ok, receiptExtra: [String: Any] = [:]) {
        guard !finished else { return }
        finished = true
        runtime?.connection?.send(["t": "result", "id": id, "result": result, "receipt": receipt(resultClass, extra: receiptExtra)])
        runtime?.forget(id)
    }

    /// `details`: fixed codes and numbers only (never source text), carried in the receipt as `diagnostics`.
    func fail(_ code: String, _ message: String, _ resultClass: BrokerResultClass = .error, details: [String: Any] = [:]) {
        guard !finished else { return }
        finished = true
        runtime?.connection?.send(["t": "error", "id": id, "code": code, "message": message, "receipt": receipt(resultClass, extra: details.isEmpty ? [:] : ["diagnostics": details])])
        runtime?.forget(id)
    }

    func cancel(reason: String) {
        guard !finished else { return }
        cancelled = true
        onCancel?()
        if reason == "deadline" { fail("deadline", "The call passed its deadline and was cancelled.", .deadline) }
        else { fail("cancelled", "Cancelled by LocAI.", .cancelled) }
    }
}

protocol BrokerModule: AnyObject {
    var id: String { get }
    var version: String { get }
    /// id, version, operations, readiness, permission state and OS gating. Readiness is exact, never guessed.
    func manifest() -> [String: Any]
    /// Must end the call with finish/fail, possibly later. Runs on the main queue.
    func invoke(_ call: BrokerCall)
    /// Release resources before the app exits.
    func shutdown()
}

/// v6.8.8.9 s6 (0.1): how often the main queue writes the time it last ran (scripts/tai-native/heartbeat.mjs `MAIN_TICK_MS`;
/// a test holds the two equal).
let BROKER_MAIN_TICK_MS = 250

/// v6.8.8.9 s6 (0.1): what the reader thread needs to answer a ping without the main thread: when the launcher last pinged,
/// when the main queue last ran, and how many calls are in flight. Written on the main queue and the reader thread, read on
/// both, always under the lock.
final class BrokerLiveness: @unchecked Sendable {
    private let lock = NSLock()
    private var lastPingMs = brokerNowMs()
    private var lastMainMs = brokerNowMs()
    private var inFlightCount = 0
    func pinged() { lock.lock(); lastPingMs = brokerNowMs(); lock.unlock() }
    func mainRan() { lock.lock(); lastMainMs = brokerNowMs(); lock.unlock() }
    func setInFlight(_ n: Int) { lock.lock(); inFlightCount = n; lock.unlock() }
    func sinceLastPingMs() -> Double { lock.lock(); defer { lock.unlock() }; return brokerNowMs() - lastPingMs }
    /// How long since the main queue last ran, in ms (0 or more).
    func mainLagMs() -> Int { lock.lock(); defer { lock.unlock() }; return max(0, Int(brokerNowMs() - lastMainMs)) }
    func inFlight() -> Int { lock.lock(); defer { lock.unlock() }; return inFlightCount }
}

/// The app runtime: connect, handshake, dispatch, heartbeat watchdog. Call state is main-queue confined; the heartbeat's
/// answer (BrokerLiveness) is not.
final class BrokerRuntime: @unchecked Sendable {
    let app: String
    let modules: [BrokerModule]
    private(set) var connection: BrokerConnection?
    private var calls: [String: BrokerCall] = [:] { didSet { liveness.setInFlight(calls.count) } }
    let liveness = BrokerLiveness()
    private var welcomed = false
    static let maxInFlight = 32

    init(app: String, modules: [BrokerModule]) { self.app = app; self.modules = modules }

    func forget(_ id: String) { calls[id] = nil }

    /// Send an unsolicited module event (for example a speech partial).
    func event(_ module: String, _ body: [String: Any]) { connection?.send(["t": "event", "module": module, "event": body]) }

    func capabilitiesFrame() -> [String: Any] { ["t": "capabilities", "app": app, "modules": modules.map { $0.manifest() }] }

    func run(_ args: BrokerArgs) -> Never {
        start(args)
        dispatchMain()
    }

    /// v6.8.7.1: connect, say hello and start serving without taking over the main thread, for an app that runs its own
    /// AppKit loop (LocAI Browser: NSApplication.run). Frames and timers still arrive on the main queue.
    func start(_ args: BrokerArgs) {
        signal(SIGPIPE, SIG_IGN)
        guard let token = try? String(contentsOfFile: args.tokenFile, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines), !token.isEmpty else {
            brokerLog("token file unreadable; exiting"); exit(2)
        }
        guard let fd = brokerConnectUnix(args.socket) else { brokerLog("cannot connect to \(args.socket); exiting"); exit(3) }
        serve(BrokerConnection(fd: fd), token: token)
    }

    /// v6.8.8.13 s1 (A1): serve over standard input and output, for an app its launcher starts as a child (LocAI Vault). The frames
    /// go out on a copy of standard output, and anything that prints goes to standard error, so nothing can be written between
    /// two frames. The first frame in must be the launch token; the app says hello only after it.
    func runPiped(maxFrame: Int) -> Never {
        signal(SIGPIPE, SIG_IGN)
        let out = dup(STDOUT_FILENO)
        guard out >= 0, dup2(STDERR_FILENO, STDOUT_FILENO) >= 0 else { brokerLog("no pipe to answer on; exiting"); exit(3) }
        serve(BrokerConnection(readFd: STDIN_FILENO, writeFd: out, maxFrame: maxFrame), token: nil)
        dispatchMain()
    }
    /// Piped only: the launch token has not come yet, so nothing else is answered.
    private var awaitingToken = false
    private func hello(_ conn: BrokerConnection, token: String) {
        conn.send(["t": "hello", "protocol": BROKER_PROTOCOL, "app": app, "token": token, "pid": Int(getpid()),
                   "build": ["id": BROKER_BUILD_ID, "bundle": Bundle.main.bundleIdentifier ?? "unbundled"],
                   "os": ["version": brokerOSVersion(), "build": brokerOSBuild()]])
    }
    private func serve(_ conn: BrokerConnection, token: String?) {
        connection = conn
        if let token { hello(conn, token: token) } else { awaitingToken = true }
        /* v6.8.8.9 s6 (0.1). Cause (Ty's conversation of 12-18: LocAI Voice ended as `heartbeat` 3.5 s after he began to speak):
           the ping was answered on the main queue, and LocAI Voice's main thread is busy for seconds starting audio, so a busy
           app was read as a dead one. The ping is answered here, on the reader thread, and its pong carries how long since the
           main queue last ran (`mainLagMs`); the launcher ends an app whose main thread has not run for MAIN_STUCK_MS as
           `stuck` (scripts/tai-native/heartbeat.mjs). Only the ping before `welcome` is ignored, as before. */
        conn.startReading(onPing: { [weak self, weak conn] f in
            guard let self = self, let conn = conn else { return }
            self.liveness.pinged()
            conn.send(["t": "pong", "seq": f["seq"] ?? 0, "inFlight": self.liveness.inFlight(), "mainLagMs": self.liveness.mainLagMs()])
        }, onFrame: { [self] in handle($0) }, onClose: { [self] in terminate("launcher-closed") })
        // 0.1: the main queue writes the time it last ran, for the pong's lag.
        let tick = DispatchSource.makeTimerSource(queue: .main)
        tick.schedule(deadline: .now(), repeating: .milliseconds(BROKER_MAIN_TICK_MS))
        tick.setEventHandler { [liveness = self.liveness] in liveness.mainRan() }
        tick.resume()
        mainTick = tick
        // Orphan protection: the launcher pings every second; silence for 10 s means it is gone.
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now() + 2, repeating: 2)
        timer.setEventHandler { [self] in
            if liveness.sinceLastPingMs() > 10_000 { terminate("heartbeat-lost") }
            for call in Array(calls.values) where call.deadlineMs > 0 && brokerNowMs() > call.deadlineMs { call.cancel(reason: "deadline") }
        }
        timer.resume()
        heartbeat = timer
    }
    private var heartbeat: DispatchSourceTimer?
    private var mainTick: DispatchSourceTimer?

    private func handle(_ f: [String: Any]) {
        if awaitingToken {
            guard f["t"] as? String == "auth", let token = f["token"] as? String, token.utf8.count >= 32, let conn = connection else { terminate("no-token"); return }
            awaitingToken = false
            hello(conn, token: token)
            return
        }
        switch f["t"] as? String ?? "" {
        case "welcome":
            guard (f["protocol"] as? String) == BROKER_PROTOCOL else { terminate("version-mismatch"); return }
            welcomed = true
            liveness.pinged()
            connection?.send(capabilitiesFrame())
        case "ping":   // 0.1: answered on the reader thread (above); kept for a connection read without `onPing`
            liveness.pinged()
            connection?.send(["t": "pong", "seq": f["seq"] ?? 0, "inFlight": calls.count, "mainLagMs": liveness.mainLagMs()])
        case "capabilities":
            connection?.send(capabilitiesFrame())
        case "invoke":
            guard welcomed else { return }
            guard let id = f["id"] as? String, id.count <= 80, let mod = f["module"] as? String, let op = f["op"] as? String else {
                connection?.send(["t": "error", "code": "bad-frame", "message": "invoke needs id, module and op"]); return
            }
            let args = f["args"] as? [String: Any] ?? [:]
            let deadline = (f["deadline"] as? Double) ?? (f["deadline"] as? Int).map(Double.init) ?? 0
            let call = BrokerCall(id: id, module: mod, op: op, args: args, deadlineMs: deadline, runtime: self)
            call.arrivedAt = f["_arrivedMs"] as? Double
            if calls[id] != nil { call.fail("duplicate-id", "A call with this id is already running.", .invalid); return }
            if calls.count >= BrokerRuntime.maxInFlight { call.fail("busy", "Too many calls in flight.", .refused); return }
            guard let module = modules.first(where: { $0.id == mod }) else { call.fail("unknown-module", "No module \(mod) in \(app).", .unavailable); return }
            calls[id] = call
            module.invoke(call)
        case "cancel":
            if let id = f["id"] as? String { calls[id]?.cancel(reason: (f["reason"] as? String) ?? "cancel") }
        case "shutdown":
            terminate("shutdown")
        case "error":
            if (f["code"] as? String) == "version-mismatch" || (f["code"] as? String) == "unauthorized" { terminate(f["code"] as? String ?? "refused") }
        default:
            break
        }
    }

    private var terminating = false
    func terminate(_ reason: String) {
        if terminating { return }
        terminating = true
        brokerLog("exiting: \(reason)")
        for call in Array(calls.values) { call.cancel(reason: "shutdown") }
        for m in modules { m.shutdown() }
        connection?.drain()
        // Give modules (for example the microphone) a moment to release, then exit.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { exit(0) }
    }
}

/// The `system` module every bundle carries: liveness, a bounded cancellable wait (for cancel/deadline smoke),
/// and an echo for protocol conformance.
final class SystemModule: BrokerModule {
    let id = "system"
    let version = "1"
    private let app: String
    init(app: String) { self.app = app }
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["ping", "wait", "echo", "resources"], "readiness": "ready",
         "permission": "not-required", "osGating": ["minimum": "26.0"], "app": app]
    }
    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "ping":
            call.finish(["pong": true, "app": app, "pid": Int(getpid()), "osBuild": brokerOSBuild(), "osVersion": brokerOSVersion()])
        case "echo":
            call.finish(["echo": call.args["value"] ?? NSNull()])
        case "resources":
            call.finish(["residentBytes": NSNumber(value: brokerResidentBytes()), "memoryPressure": brokerMemoryPressure(),
                         "thermalState": brokerThermalState(), "lowPowerMode": ProcessInfo.processInfo.isLowPowerModeEnabled,
                         "physicalMemoryBytes": NSNumber(value: ProcessInfo.processInfo.physicalMemory), "hardwareModel": brokerSysctlString("hw.model"),
                         "app": app, "osBuild": brokerOSBuild(), "osVersion": brokerOSVersion()])
        case "wait":
            let ms = max(0, min(5000, (call.args["ms"] as? Int) ?? 100))
            let work = DispatchWorkItem { call.finish(["waitedMs": ms]) }
            call.onCancel = { work.cancel() }
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(ms), execute: work)
        default:
            call.fail("unknown-op", "system has no operation \(call.op).", .invalid)
        }
    }
    func shutdown() {}
}
