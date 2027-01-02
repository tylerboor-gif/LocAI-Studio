// LocAI v6.8.3 Gate B — TAI local speech helper (macOS 26+, Apple Silicon).
//
// One supervised child of the LocAI launcher. Newline-delimited JSON on stdin (commands) and stdout
// (events); diagnostics on stderr. It hears and speaks on THIS Mac only: SpeechAnalyzer/SpeechTranscriber
// for recognition, AVSpeechSynthesizer for speech. No network, no files written, no shell, no arbitrary text
// becomes a command — every command is one of a fixed set of verbs with validated fields.
//
// Ported from the owner's 2026-10-10 preflight (live STT 44.1 kHz → analyzer format, AVSpeechSynthesizer,
// stopSpeaking(at: .immediate)) and extended with the v6.8.3 deliverables that preflight did not prove:
// barge-in by sustained voice energy + a non-echo transcript (not only the word "stop"), echo rejection,
// cumulative turns, heard-text from spoken character ranges, bounded capture time and device-change handling.
//
// Build: scripts/tai-speech/build.sh (swiftc, Swift 5 language mode, embedded Info.plist, ad-hoc signature).

import AVFoundation
import Foundation
import Speech

let PROTOCOL = "locai-tai-speech/1"

// ── output ────────────────────────────────────────────────────────────────────────────────────────
let outQueue = DispatchQueue(label: "locai.tai.out")
func emit(_ type: String, _ fields: [String: Any] = [:]) {
    var body = fields
    body["type"] = type
    body["at"] = Int(Date().timeIntervalSince1970 * 1000)
    outQueue.async {
        guard let data = try? JSONSerialization.data(withJSONObject: body, options: [.sortedKeys]),
              let line = String(data: data, encoding: .utf8) else { return }
        FileHandle.standardOutput.write((line + "\n").data(using: .utf8)!)
    }
}
func log(_ s: String) { FileHandle.standardError.write("[tai-speech] \(s)\n".data(using: .utf8)!) }
func nowMs() -> Double { Date().timeIntervalSince1970 * 1000 }

// R2-POLICY-BEGIN
// ── text helpers (echo rejection) ─────────────────────────────────────────────────────────────────
func words(_ s: String) -> [String] {
    s.lowercased().components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }
}
/// Ordered phrase evidence, not a bag of common words. Bounded to the current utterance.
/// This is echo rejection, not acoustic echo cancellation; native acceptance is still required.
func isStopCommand(_ text: String) -> Bool {
    let w = words(text)
    return w == ["stop"] || w == ["stop", "please"] || w == ["please", "stop"]
}
func looksLikeEcho(_ heard: String, spoken: String) -> Bool {
    let h = Array(words(heard).suffix(128)), s = Array(words(spoken).suffix(1024))
    guard !h.isEmpty, h.count <= s.count else { return false }
    // A short exact sequence, or a longer sequence with at most one recognizer substitution.
    // Shared words in a different order are not evidence of echo.
    let allowance = h.count >= 5 ? 1 : 0
    for start in 0...(s.count - h.count) {
        var mismatches = 0
        for i in h.indices {
            if h[i] != s[start + i] { mismatches += 1 }
            if mismatches > allowance { break }
        }
        if mismatches <= allowance { return true }
    }
    return false
}

/// Same RMS/200 ms qualification, retained for asynchronous recognition of that utterance.
/// v6.9 S1 (A1). Cause: on Ty's Mac (12-24) SpeechAnalyzer's words came 2,731 ms after the sound that qualified, and 1,500 ms
/// had already thrown that sound away ("energy-expired"). How late words may come is this window; how long he counts as
/// speaking after his last words is the next one, and that has not changed.
let interruptionRecognitionWindowMs: Double = 3500
/// How recent the recognizer's last words must be for him to count as speaking now, or for a sound that qualifies after
/// them to be the same utterance. Words cannot come before their own sound, so this side never waits on a late recognizer.
let recentRecognitionMs: Double = 1500
func interruptionDecision(enabled: Bool, playback: Bool, wordCount: Int, stopCommand: Bool, echo: Bool, energyAgeMs: Double?) -> String {
    if !enabled { return "disabled" }
    if !playback { return "playback-inactive" }
    if echo && !stopCommand { return "echo" }
    if !stopCommand && wordCount < 2 { return "too-few-words" }
    guard let age = energyAgeMs else { return "energy-not-qualified" }
    if age < 0 || age > interruptionRecognitionWindowMs { return "energy-expired" }
    return stopCommand ? "interrupt-stop" : "interrupt-speech"
}
// R2-POLICY-END

// ── speech synthesis ──────────────────────────────────────────────────────────────────────────────
/// v6.8.3.1 A-04 (SW-01) — ownership: every mutable property is touched only on the MAIN queue (commands are
/// dispatched to main by the stdin thread; AVSpeechSynthesizer delivers delegate callbacks on main). That invariant
/// is what makes the unchecked conformance sound; it replaces implicit cross-thread capture the compiler warned about.
final class Speaker: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    let synth = AVSpeechSynthesizer()
    var utteranceId: String?
    var text = ""
    var heardUpTo = 0          // character offset fully spoken so far
    var startedAt: Double = 0
    var stopRequestedAt: Double?
    var stopCause: String?
    var speaking: Bool { utteranceId != nil }

    override init() { super.init(); synth.delegate = self }

    func voices() -> [[String: Any]] {
        AVSpeechSynthesisVoice.speechVoices().map {
            ["id": $0.identifier, "label": $0.name, "locale": $0.language,
             "quality": $0.quality == .premium ? "premium" : $0.quality == .enhanced ? "enhanced" : "default"]
        }
    }

    func speak(id: String, text: String, voiceId: String?, rate: Float?) {
        var selectedVoice: AVSpeechSynthesisVoice?
        if let v = voiceId, !v.isEmpty {
            guard let voice = AVSpeechSynthesisVoice(identifier: v) else {
                emit("error", ["code": "voice-unavailable", "message": "Selected installed voice is unavailable. Choose another voice and restart the session.", "utteranceId": id]); return
            }
            selectedVoice = voice
        }
        if speaking { stop(cause: "superseded") }
        let u = AVSpeechUtterance(string: text)
        if let voice = selectedVoice { u.voice = voice }
        if let r = rate { u.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, r)) }
        utteranceId = id; self.text = text; heardUpTo = 0; startedAt = nowMs(); stopRequestedAt = nil; stopCause = nil
        synth.speak(u)
    }

    /// Idempotent immediate stop. Returns whether anything was audible.
    @discardableResult
    func stop(cause: String) -> Bool {
        guard speaking else { return false }
        stopRequestedAt = nowMs(); stopCause = cause
        return synth.stopSpeaking(at: .immediate)
    }

    func heardText() -> String { String(text.prefix(heardUpTo)) }

    func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) {
        guard let id = utteranceId else { return }
        emit("ttsStarted", ["utteranceId": id, "voiceId": u.voice?.identifier ?? "", "voiceLabel": u.voice?.name ?? "System default"])
    }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString r: NSRange, utterance u: AVSpeechUtterance) {
        guard let id = utteranceId else { return }
        heardUpTo = max(heardUpTo, r.location)   // words before the one now starting are fully heard
        emit("ttsProgress", ["utteranceId": id, "heardText": heardText(), "heardMs": Int(nowMs() - startedAt), "basis": "synthesizer-range"])
    }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { finish(completed: true) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { finish(completed: false) }

    private func finish(completed: Bool) {
        guard let id = utteranceId else { return }
        if completed { heardUpTo = text.count }
        var fields: [String: Any] = ["utteranceId": id, "completed": completed, "heardText": heardText(),
                                     "heardMs": Int(nowMs() - startedAt), "basis": "synthesizer-range"]
        if let asked = stopRequestedAt { fields["stopLatencyMs"] = Int(nowMs() - asked); fields["cause"] = stopCause ?? "stop" }
        utteranceId = nil
        emit("ttsEnded", fields)
    }
}

// ── recognition + capture ─────────────────────────────────────────────────────────────────────────
/// v6.8.3.1 A-04 (SW-01) — ownership: mutable state is MAIN-queue confined. The audio tap runs on a real-time thread
/// and only reads its own buffer, then hops to main through a weak capture; the results task hops to main likewise.
final class Listener: @unchecked Sendable {
    let engine = AVAudioEngine()
    var analyzer: SpeechAnalyzer?
    var transcriber: SpeechTranscriber?
    var input: AsyncStream<AnalyzerInput>.Continuation?
    var resultsTask: Task<Void, Never>?
    var converter: AVAudioConverter?
    var running = false
    var captureDeadline: DispatchWorkItem?
    // turn assembly
    var turnSeq = 0
    var turnId = ""
    var finalized = ""
    var volatile = ""
    var lastResultAt: Double = 0
    var turnTimer: DispatchWorkItem?
    var turnHeard = false
    var turnDuringPlayback = false
    var turnBargeConfirmed = false
    var turnPlaybackText = ""
    var turnPlaybackId: String?
    // barge-in
    var noiseFloor: Float = 0.005
    var loudSince: Double?
    var energyPlaybackId: String?
    var qualifiedEnergyAt: Double?
    var diagnosticsEnabled = false
    var diagnosticCount = 0

    // Explicit opt-in, bounded scalar facts only. No words, transcript, credentials or microphone content.
    func traceInterruption(_ reason: String, playback: Bool, recognized: Bool, count: Int, echo: Bool, energyAge: Double?, emitted: Bool) {
        guard diagnosticsEnabled, diagnosticCount < 128 else { return }
        diagnosticCount += 1
        emit("interruptionDiagnostic", ["reason": reason, "playbackActive": playback, "recognitionReceived": recognized,
             "wordCount": count, "echoRejected": echo, "energyQualified": energyAge != nil,
             "energyAgeMs": energyAge.map { Int(max(0, $0)) } ?? -1, "interruptionEmitted": emitted])
        if diagnosticCount >= 128 { diagnosticsEnabled = false }
    }
    var bargeEnabled = true
    weak var speaker: Speaker?

    func newTurn() { turnSeq += 1; turnId = "apple-u\(turnSeq)"; finalized = ""; volatile = ""; turnHeard = false; turnDuringPlayback = false; turnBargeConfirmed = false; turnPlaybackText = ""; turnPlaybackId = nil }

    func start(localeId: String, maxSeconds: Int) async {
        guard !running else { emit("error", ["code": "already-capturing", "message": "Microphone already captured by this helper"]); return }
        guard SpeechTranscriber.isAvailable else { emit("error", ["code": "transcriber-unavailable", "message": "SpeechTranscriber is not available on this Mac"]); return }
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: emit("permission", ["microphone": "granted"])
        case .notDetermined:
            emit("permission", ["microphone": "requested"])
            let ok = await AVCaptureDevice.requestAccess(for: .audio)
            emit("permission", ["microphone": ok ? "granted" : "denied"])
            if !ok { return }
        default: emit("permission", ["microphone": "denied"]); return
        }
        guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: localeId)) else {
            emit("error", ["code": "locale-unsupported", "message": "\(localeId) is not supported by SpeechTranscriber"]); return
        }
        let installed = await SpeechTranscriber.installedLocales
        guard installed.contains(where: { $0.identifier(.bcp47) == locale.identifier(.bcp47) }) else {
            emit("error", ["code": "locale-not-installed", "message": "\(locale.identifier) speech assets are not installed; LocAI does not download them"]); return
        }
        let t = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults], attributeOptions: [])
        let a = SpeechAnalyzer(modules: [t])
        guard let target = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [t]) else {
            emit("error", ["code": "no-format", "message": "No analyzer audio format"]); return
        }
        let (stream, cont) = AsyncStream.makeStream(of: AnalyzerInput.self)
        do { try await a.start(inputSequence: stream) } catch {
            emit("error", ["code": "analyzer-start", "message": "\(error)"]); return
        }
        transcriber = t; analyzer = a; input = cont
        resultsTask = Task { [weak self] in
            do {
                for try await r in t.results {
                    let text = String(r.text.characters)
                    DispatchQueue.main.async { self?.onResult(text: text, isFinal: r.isFinal) }
                }
            } catch { emit("error", ["code": "results", "message": "\(error)"]) }
        }
        let node = engine.inputNode
        let inFormat = node.outputFormat(forBus: 0)
        converter = AVAudioConverter(from: inFormat, to: target)
        newTurn()
        node.installTap(onBus: 0, bufferSize: 4096, format: inFormat) { [weak self] buffer, _ in self?.onBuffer(buffer, target: target) }
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            emit("deviceChanged", [:])
            Task { await self?.stop(reason: "device-lost") }
        }
        do { try engine.start() } catch {
            emit("error", ["code": "engine-start", "message": "\(error)"]); await stop(reason: "error"); return
        }
        running = true
        emit("micStarted", ["sampleRate": inFormat.sampleRate, "channels": Int(inFormat.channelCount),
                            "analyzerSampleRate": target.sampleRate, "locale": locale.identifier(.bcp47)])
        let deadline = DispatchWorkItem { [weak self] in Task { await self?.stop(reason: "timeout") } }
        captureDeadline = deadline
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(max(10, min(maxSeconds, 1800))), execute: deadline)
    }

    func onBuffer(_ buffer: AVAudioPCMBuffer, target: AVAudioFormat) {
        // energy gate for barge-in (computed on the device buffer before conversion)
        if let ch = buffer.floatChannelData?[0] {
            var sum: Float = 0
            for i in 0..<Int(buffer.frameLength) { sum += ch[i] * ch[i] }
            let rms = (sum / Float(max(1, buffer.frameLength))).squareRoot()
            DispatchQueue.main.async { [weak self] in self?.onEnergy(rms) }
        }
        guard let converter else { return }
        let ratio = target.sampleRate / buffer.format.sampleRate
        guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 32) else { return }
        var supplied = false, err: NSError?
        converter.convert(to: out, error: &err) { _, status in
            if supplied { status.pointee = .noDataNow; return nil }
            supplied = true; status.pointee = .haveData; return buffer
        }
        if err == nil, out.frameLength > 0 { input?.yield(AnalyzerInput(buffer: out)) }
    }

    func onEnergy(_ rms: Float) {
        let now = nowMs()
        guard let sp = speaker, sp.speaking, let id = sp.utteranceId else {
            noiseFloor = noiseFloor * 0.95 + rms * 0.05; loudSince = nil; return
        }
        if energyPlaybackId != id { energyPlaybackId = id; qualifiedEnergyAt = nil; loudSince = nil }
        let threshold = max(noiseFloor * 3, 0.02)
        if rms > threshold {
            if loudSince == nil { loudSince = now }
            if let since = loudSince, now - since >= 200 {
                let first = (qualifiedEnergyAt ?? -1) < since
                qualifiedEnergyAt = now
                if first {
                    traceInterruption("energy-qualified", playback: true, recognized: false, count: 0, echo: false, energyAge: 0, emitted: false)
                    // Recognition can also arrive before the energy window qualifies. Join both facts,
                    // without promoting a provisional result unless the original echo/word/energy gates pass.
                    let candidate = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ")
                    if turnPlaybackId == id, !candidate.isEmpty, now - lastResultAt <= recentRecognitionMs {
                        maybeBargeIn(text: candidate, echo: !isStopCommand(candidate) && looksLikeEcho(candidate, spoken: turnPlaybackText))
                    }
                }
            }
        } else { loudSince = nil } // retain qualified evidence; ASR is asynchronous, silence is not retroactive cancellation
    }

    @discardableResult func maybeBargeIn(text: String, echo: Bool) -> String {
        let sp = speaker, playback = sp?.speaking ?? false, at = nowMs()
        let age = energyPlaybackId == sp?.utteranceId ? qualifiedEnergyAt.map { at - $0 } : nil
        let keyword = isStopCommand(text), count = words(text).count
        let decision = sp?.stopRequestedAt != nil ? "stop-already-requested" : interruptionDecision(enabled: bargeEnabled, playback: playback, wordCount: count, stopCommand: keyword, echo: echo, energyAgeMs: age)
        let interrupt = decision == "interrupt-stop" || decision == "interrupt-speech"
        traceInterruption(decision, playback: playback, recognized: true, count: count, echo: echo, energyAge: age, emitted: interrupt)
        if interrupt, let sp {
            turnBargeConfirmed = true
            let interruptedUtterance = sp.utteranceId ?? ""
            sp.stop(cause: keyword ? "keyword" : "speech")
            emit("bargeIn", ["cause": keyword ? "keyword" : "speech", "detectedAt": Int(at), "utteranceId": interruptedUtterance])
            qualifiedEnergyAt = nil
        }
        return decision
    }

    func onResult(text: String, isFinal: Bool) {
        lastResultAt = nowMs()
        if isFinal { finalized = [finalized, text].filter { !$0.isEmpty }.joined(separator: " "); volatile = "" } else { volatile = text }
        let cumulative = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ")
        guard !cumulative.isEmpty else { return }
        if let sp = speaker, sp.speaking { turnDuringPlayback = true; turnPlaybackText = sp.text; turnPlaybackId = sp.utteranceId }
        let echo = turnDuringPlayback && !isStopCommand(cumulative) && looksLikeEcho(cumulative, spoken: turnPlaybackText)
        maybeBargeIn(text: cumulative, echo: echo)
        if echo {
            emit("echoSuppressed", ["turnId": turnId, "chars": cumulative.count]); return
        }
        if !turnHeard { turnHeard = true; emit("speechStarted", ["turnId": turnId]) }
        emit("partial", ["turnId": turnId, "text": cumulative, "cumulative": true])
        turnTimer?.cancel()
        let t = DispatchWorkItem { [weak self] in self?.closeTurn() }
        turnTimer = t
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(isFinal ? 900 : 1600), execute: t)
    }

    func closeTurn() {
        let text = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ").trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        // A delayed recognition final must not bypass the confirmed barge-in boundary merely
        // because synthesis finished between the partial and this timer callback.
        if turnDuringPlayback && !turnBargeConfirmed {
            emit("echoSuppressed", ["turnId": turnId, "chars": text.count, "reason": "playback-turn-without-confirmed-interruption"])
            newTurn(); return
        }
        emit("final", ["turnId": turnId, "text": text])
        newTurn()
    }

    func stop(reason: String) async {
        guard running || analyzer != nil else { return }
        running = false
        loudSince = nil; qualifiedEnergyAt = nil; energyPlaybackId = nil; diagnosticsEnabled = false
        captureDeadline?.cancel(); turnTimer?.cancel()
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        NotificationCenter.default.removeObserver(self)
        input?.finish(); input = nil
        if let a = analyzer { try? await a.finalizeAndFinishThroughEndOfInput() }
        resultsTask?.cancel(); resultsTask = nil
        analyzer = nil; transcriber = nil; converter = nil
        DispatchQueue.main.async { [weak self] in self?.closeTurn() }
        emit("micStopped", ["reason": reason])
    }
}

// ── command loop ──────────────────────────────────────────────────────────────────────────────────
let speaker = Speaker()
let listener = Listener()
listener.speaker = speaker

func handle(_ cmd: [String: Any]) {
    let verb = cmd["cmd"] as? String ?? ""
    switch verb {
    case "hello":
        Task {
            let installed = await SpeechTranscriber.installedLocales.map { $0.identifier(.bcp47) }
            emit("ready", ["protocol": PROTOCOL, "transcriberAvailable": SpeechTranscriber.isAvailable,
                           "installedLocales": installed, "os": ProcessInfo.processInfo.operatingSystemVersionString,
                           "microphone": { switch AVCaptureDevice.authorizationStatus(for: .audio) {
                               case .authorized: return "granted"; case .notDetermined: return "not-requested"; default: return "denied" } }()])
        }
    case "voices": emit("voices", ["voices": speaker.voices()])
    case "start":
        let locale = (cmd["locale"] as? String).flatMap { $0.count <= 20 ? $0 : nil } ?? "en-US"
        let maxSeconds = cmd["maxSeconds"] as? Int ?? 300
        Task { @MainActor in await listener.start(localeId: locale, maxSeconds: maxSeconds) }
    case "stop": Task { @MainActor in await listener.stop(reason: "stop") }
    case "speak":
        guard let id = cmd["utteranceId"] as? String, id.count <= 80, let text = cmd["text"] as? String, !text.isEmpty, text.count <= 4000 else {
            emit("error", ["code": "bad-speak", "message": "speak needs utteranceId and 1–4000 characters"]); return
        }
        speaker.speak(id: id, text: text, voiceId: cmd["voiceId"] as? String, rate: (cmd["rate"] as? Double).map { Float($0) })
    case "interrupt":
        let had = speaker.stop(cause: (cmd["cause"] as? String) == "stop-control" ? "stop-control" : "interrupt")
        emit("interruptAck", ["wasSpeaking": had])
    case "interruptionDiagnostics":
        listener.diagnosticsEnabled = (cmd["enabled"] as? Bool) == true
        listener.diagnosticCount = 0
        emit("interruptionDiagnostics", ["enabled": listener.diagnosticsEnabled, "maxEvents": 128])
    case "bargeIn": listener.bargeEnabled = (cmd["enabled"] as? Bool) ?? true
    case "shutdown":
        speaker.stop(cause: "shutdown")
        Task { @MainActor in await listener.stop(reason: "shutdown"); outQueue.sync {}; exit(0) }
    default:
        emit("error", ["code": "unknown-command", "message": "Unsupported verb"])
    }
}

Thread {
    while let line = readLine(strippingNewline: true) {
        guard line.utf8.count <= 16_384, let data = line.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            emit("error", ["code": "bad-json", "message": "Commands are one JSON object per line"]); continue
        }
        DispatchQueue.main.async { handle(obj) }
    }
    // stdin closed: the launcher went away. Release the microphone and exit; never keep listening orphaned.
    DispatchQueue.main.async {
        speaker.stop(cause: "parent-exit")
        Task { @MainActor in await listener.stop(reason: "parent-exit"); outQueue.sync {}; exit(0) }
    }
}.start()

log("ready for commands (\(PROTOCOL))")
dispatchMain()
