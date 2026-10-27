// LocAI v6.8.5 M1 — LocAI Voice.app speech module (migrated from scripts/tai-speech/TaiSpeechHelper.swift).
//
// The speech logic below was copied from the v6.8.3 helper with only its input/output changed (broker frames instead
// of stdin/stdout). The R2-POLICY block stays byte-identical to the helper's (tests/live-session/tai-native-build-stall.ts
// enforces it). v6.8.5 Gate B: turn assembly and barge-in moved to VoiceTurnEngine (BargeIn.swift), which feeds that
// same policy one reply at a time instead of one sentence; the legacy helper keeps the v6.8.3 Listener unchanged as the
// LOCAI_TAI_VOICE_PATH=legacy comparison path.
//
// Running as its own LaunchServices app (local.locai.voice) is what lets macOS attribute the microphone to
// "LocAI Voice" instead of Terminal. Studio safety: this never changes the audio device's configuration.

import AVFoundation
import Foundation
import Speech

let PROTOCOL = "locai-tai-speech/1"

/// Set by main.swift to the broker runtime's event sender.
var voiceEventSink: (([String: Any]) -> Void)?
let outQueue = DispatchQueue(label: "locai.voice.out")
func emit(_ type: String, _ fields: [String: Any] = [:]) {
    var body = fields
    body["type"] = type
    body["at"] = Int(Date().timeIntervalSince1970 * 1000)
    outQueue.async { voiceEventSink?(body) }
}
func log(_ s: String) { FileHandle.standardError.write("[locai-voice] \(s)\n".data(using: .utf8)!) }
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

/// Same RMS/200 ms qualification, retained briefly for asynchronous recognition of that utterance.
let interruptionRecognitionWindowMs: Double = 1500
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
/// v6.8.3.1 A-04 (SW-01) — ownership: every mutable property is touched only on the MAIN queue (broker invokes run on
/// main; AVSpeechSynthesizer delivers delegate callbacks on main). That invariant makes the unchecked conformance sound.
/// v6.8.5 Gate B: each spoken sentence reports to the turn engine with the reply it belongs to (see BargeIn.swift).
final class Speaker: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    let synth = AVSpeechSynthesizer()
    var utteranceId: String?
    var text = ""
    var heardUpTo = 0          // character offset fully spoken so far
    var startedAt: Double = 0
    var lastPlaybackEndedAt: Double?
    var stopRequestedAt: Double?
    var stopCause: String?
    var speaking: Bool { utteranceId != nil }
    weak var engine: VoiceTurnEngine?
    private var currentUtterance: AVSpeechUtterance?
    var ambientTurnId: String?
    var ambientStarted: ((String) -> Void)?
    var ambientFinished: ((String, Bool) -> Void)?
    /// v6.8.5.2 Gate D: the next sentence of a reply, held (not spoken) while TAI yields to speech it could not attribute.
    var held: (id: String, text: String, voiceId: String?, rate: Float?, replyId: String?, final: Bool)?

    override init() { super.init(); synth.delegate = self }

    func voices() -> [[String: Any]] {
        AVSpeechSynthesisVoice.speechVoices().map {
            ["id": $0.identifier, "label": $0.name, "locale": $0.language,
             "quality": $0.quality == .premium ? "premium" : $0.quality == .enhanced ? "enhanced" : "default"]
        }
    }

    func speak(id: String, text: String, voiceId: String?, rate: Float?, replyId: String? = nil, final: Bool = false) {
        var selectedVoice: AVSpeechSynthesisVoice?
        if let v = voiceId, !v.isEmpty {
            guard let voice = AVSpeechSynthesisVoice(identifier: v) else {
                emit("error", ["code": "voice-unavailable", "message": "Selected installed voice is unavailable. Choose another voice and restart the session.", "utteranceId": id]); return
            }
            selectedVoice = voice
        }
        if speaking { stop(cause: "superseded") }
        // v6.8.5.2: while TAI yields, the next sentence waits; it is spoken on resume or reported unspoken when dropped.
        if let engine, engine.shouldHold(replyId: replyId ?? id) {
            if let previous = held { emit("ttsEnded", ["utteranceId": previous.id, "completed": false, "heardText": "", "heardMs": 0, "basis": "synthesizer-range", "cause": "superseded"]) }
            held = (id, text, voiceId, rate, replyId, final)
            engine.segmentHeld(utteranceId: id)
            return
        }
        // A later sentence of a reply the owner already talked over is not spoken.
        if let engine, !engine.segmentStarted(utteranceId: id, replyId: replyId, text: text, final: final) {
            emit("ttsEnded", ["utteranceId": id, "completed": false, "heardText": "", "heardMs": 0, "basis": "synthesizer-range", "cause": "barge-in"])
            return
        }
        let u = AVSpeechUtterance(string: text)
        if let voice = selectedVoice { u.voice = voice }
        if let r = rate { u.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, r)) }
        utteranceId = id; self.text = text; heardUpTo = 0; startedAt = nowMs(); stopRequestedAt = nil; stopCause = nil
        if let turn = ambientTurnId { ambientStarted?(turn) }
        currentUtterance = u
        synth.speak(u)
    }

    /// Speak the held sentence (the yield ended without the owner redirecting TAI). Exactly the sentence that was held.
    func resumeHeld() {
        guard let h = held else { return }
        held = nil
        speak(id: h.id, text: h.text, voiceId: h.voiceId, rate: h.rate, replyId: h.replyId, final: h.final)
    }
    /// Report the held sentence as never spoken (Stop, a barge-in, an expired yield or the end of capture).
    @discardableResult
    func dropHeld(cause: String) -> Bool {
        guard let h = held else { return false }
        held = nil
        emit("ttsEnded", ["utteranceId": h.id, "completed": false, "heardText": "", "heardMs": 0, "basis": "synthesizer-range", "cause": cause])
        return true
    }

    /// Idempotent immediate stop. Returns whether anything was audible. A held sentence is dropped too.
    @discardableResult
    func stop(cause: String) -> Bool {
        let droppedHeld = dropHeld(cause: cause)
        guard speaking else { return droppedHeld }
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
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { if currentUtterance === u { finish(completed: true) } }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { if currentUtterance === u { finish(completed: false) } }

    private func finish(completed: Bool) {
        guard let id = utteranceId else { return }
        if completed { heardUpTo = text.count }
        var fields: [String: Any] = ["utteranceId": id, "completed": completed, "heardText": heardText(),
                                     "heardMs": Int(nowMs() - startedAt), "basis": "synthesizer-range"]
        if let asked = stopRequestedAt { fields["stopLatencyMs"] = Int(nowMs() - asked); fields["cause"] = stopCause ?? "stop" }
        utteranceId = nil; currentUtterance = nil; lastPlaybackEndedAt = nowMs()
        if !completed { engine?.stopAcknowledged(cause: stopCause) }   // the audible stop, timed from the barge-in decision
        engine?.segmentEnded(utteranceId: id, completed: completed)
        if let turn = ambientTurnId { ambientFinished?(turn, completed) }
        emit("ttsEnded", fields)
    }
}

// ── recognition + capture ─────────────────────────────────────────────────────────────────────────
/// A main-queue timer the turn engine can cancel.
final class MainQueueTimer: VoiceTimer {
    let work: DispatchWorkItem
    init(_ ms: Int, _ body: @escaping () -> Void) {
        work = DispatchWorkItem(block: body)
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(ms), execute: work)
    }
    func cancel() { work.cancel() }
}

/// v6.8.3.1 A-04 (SW-01) — ownership: mutable state is MAIN-queue confined. The audio tap runs on a real-time thread
/// and only reads its own buffer, then hops to main through a weak capture; the results task hops to main likewise.
/// v6.8.5 Gate B: turn assembly and barge-in live in VoiceTurnEngine (BargeIn.swift); this class only captures audio.
final class Listener: @unchecked Sendable {
    let engine = AVAudioEngine()
    var analyzer: SpeechAnalyzer?
    var transcriber: SpeechTranscriber?
    var input: AsyncStream<AnalyzerInput>.Continuation?
    var resultsTask: Task<Void, Never>?
    var converter: AVAudioConverter?
    var running = false
    /// v6.8.6 Gate E: the input LocAI Voice set on its own engine (nil = the system default) and the echo-cancellation test.
    var chosenInputUID: String?
    var voiceProcessingOn = false
    /// Owner-Mac round 2: the configuration-change observer's token (a block observer is NOT removed by
    /// removeObserver(self), so earlier captures' observers used to pile up and stop later ones), when this capture
    /// started, and how many settling restarts it has used.
    var configObserver: NSObjectProtocol?
    var startedAt = Date()
    var settleRestarts = 0
    /// Owner-Mac round 3: buffers handed to SpeechAnalyzer this capture, and format changes seen at the tap. The iPhone
    /// microphone delivered a different format once it was running, the converter built at start failed on every
    /// buffer, and TAI heard nothing (level 0, no words) while the phone's microphone stayed on.
    var yieldedBuffers = 0
    var formatChanges = 0
    /// Owner-Mac round 4: buffers are converted only while a tap is installed for a capture; the converter is built
    /// from the tap's first real buffer (a nil converter means "build it from the next buffer").
    var tapActive = false
    /// Round-4 capture diagnostics (InputChoice.swift CaptureDiag; scalars only), guarded: the tap thread writes them.
    private let diagLock = NSLock()
    private var diag = CaptureDiag()
    func withDiag(_ f: (inout CaptureDiag) -> Void) { diagLock.lock(); f(&diag); diagLock.unlock() }
    func diagnostics() -> [String: Any] { diagLock.lock(); defer { diagLock.unlock() }; return diag.dictionary() }
    private var captureEpoch = 0
    var captureDeadline: DispatchWorkItem?
    var diagnosticsEnabled = false
    var diagnosticCount = 0
    /// v6.8.5 voice closure: the capture's device layout and the recognizer's, as scalars (TAI Tuning, levels op).
    var deviceLayout: InputLayout?
    var analyzerLayout: InputLayout?
    /// v6.8.5 M9: when set, this capture is ambient listening (AmbientEngine), not a live session (VoiceTurnEngine).
    var ambient: AmbientEngine?
    let ambientTotals = AmbientTotals()
    var soundGate: SoundGate?
    lazy var turns: VoiceTurnEngine = {
        let t = VoiceTurnEngine(now: nowMs, schedule: { ms, body in MainQueueTimer(ms, body) }, emit: { type, fields in emit(type, fields) })
        t.trace = { [weak self] reason, playback, recognized, count, echo, age, emitted in
            self?.traceInterruption(reason, playback: playback, recognized: recognized, count: count, echo: echo, energyAge: age, emitted: emitted)
        }
        return t
    }()

    // Explicit opt-in, bounded scalar facts only. No words, transcript, credentials or microphone content.
    func traceInterruption(_ reason: String, playback: Bool, recognized: Bool, count: Int, echo: Bool, energyAge: Double?, emitted: Bool) {
        guard diagnosticsEnabled, diagnosticCount < 128 else { return }
        diagnosticCount += 1
        emit("interruptionDiagnostic", ["reason": reason, "playbackActive": playback, "recognitionReceived": recognized,
             "wordCount": count, "echoRejected": echo, "energyQualified": energyAge != nil,
             "energyAgeMs": energyAge.map { Int(max(0, $0)) } ?? -1, "interruptionEmitted": emitted])
        if diagnosticCount >= 128 { diagnosticsEnabled = false }
    }
    weak var speaker: Speaker? {
        didSet {
            speaker?.engine = turns
            speaker?.ambientStarted = { [weak self] turn in self?.ambient?.playbackStarted(turnId: turn) }
            speaker?.ambientFinished = { [weak self] turn, completed in self?.ambient?.playbackFinished(turnId: turn, completed: completed) }
            turns.stopSpeech = { [weak self] cause in self?.speaker?.stop(cause: cause) ?? false }
            // v6.8.5.2 Gate D: a sentence held while TAI yields is spoken on resume, or reported unspoken when dropped.
            turns.resumeHeld = { [weak self] in self?.speaker?.resumeHeld() }
            turns.dropHeld = { [weak self] cause in self?.speaker?.dropHeld(cause: cause) }
        }
    }

    func start(localeId: String, maxSeconds: Int, ambientWake: [[String]]? = nil, inputUID: String? = nil, voiceProcessing: Bool = false) async {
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
        captureEpoch += 1
        let epoch = captureEpoch
        transcriber = t; analyzer = a; input = cont
        resultsTask = Task { [weak self] in
            do {
                for try await r in t.results {
                    self?.withDiag { $0.recognizerResults += 1 }   // round 4: how many results the recognizer produced
                    let text = String(r.text.characters)
                    let (start, end) = audioRangeSeconds(r)
                    DispatchQueue.main.async {
                        guard self?.running == true, self?.captureEpoch == epoch else { return }
                        if let a = self?.ambient { a.result(text: text, isFinal: r.isFinal, audioStart: start, audioEnd: end) }   // ambient: only addressed words leave
                        else { self?.turns.result(text: text, isFinal: r.isFinal, audioStart: start, audioEnd: end) }
                    }
                }
            } catch {
                emit("error", ["code": "results", "message": "\(error)"])
                if self?.captureEpoch == epoch { await self?.stop(reason: "error") }
            }
        }
        // v6.8.6 Gate E — TAI's own input (the macOS system input setting is never changed) and the echo-cancellation
        // test, both before the tap format is read (voice processing may change it). VERIFY on the owner's Mac.
        let available = audioInputDevices().map { $0.info }
        let resolution = resolveAudioInput(requested: inputUID, available: available)
        if resolution.fellBack { emit("inputFallback", ["requested": inputUID ?? "", "reason": resolution.reason]) }
        let inputTarget = resolution.uid ?? (chosenInputUID != nil ? systemDefaultInputUID() : nil)   // back to default if a device was set before
        var inputError: String? = nil
        if let inputTarget { inputError = selectEngineInput(engine, uid: inputTarget) }
        var vpError: String? = nil
        if voiceProcessing || voiceProcessingOn { vpError = setVoiceProcessing(engine, voiceProcessing) }
        voiceProcessingOn = voiceProcessing && vpError == nil
        var vpReport = voiceProcessingReport(requestedUID: resolution.uid, actualUID: engineInputUID(engine), requested: voiceProcessing, enabled: voiceProcessingOn, error: vpError)
        if vpReport["overridesDevice"] as? Bool == true {
            // Keep the owner's microphone: the combination is reported and not used.
            _ = setVoiceProcessing(engine, false); voiceProcessingOn = false
            if let uid = resolution.uid { inputError = selectEngineInput(engine, uid: uid) }
            vpReport["enabled"] = false
        }
        chosenInputUID = resolution.uid
        let actualInput = engineInputUID(engine)
        withDiag { d in d = CaptureDiag(); d.requestedUID = inputUID; d.noteBound("selected", actualInput) }
        let inputReport: [String: Any] = ["requested": inputUID ?? NSNull(), "uid": actualInput ?? NSNull(), "name": available.first(where: { $0.uid == actualInput })?.name ?? NSNull(),
                                          "reason": resolution.reason, "error": inputError ?? NSNull(), "systemDefault": resolution.uid == nil]
        // Owner-Mac round 4 (InputChoice.swift captureStartPlan): prepare FIRST, so the input unit has really switched to
        // the selected device, then read the hardware and node formats. Read before prepare, the node could still report
        // the previous device's format, and a tap installed with it heard nothing from an iPhone microphone.
        engine.prepare()
        let node = engine.inputNode
        let hwFormat = node.inputFormat(forBus: 0)
        let inFormat = node.outputFormat(forBus: 0)
        let preparedInput = engineInputUID(engine)
        withDiag { d in
            d.noteBound("prepared", preparedInput)
            d.noteFormats(hwRate: hwFormat.sampleRate, hwChannels: Int(hwFormat.channelCount), nodeRate: inFormat.sampleRate, nodeChannels: Int(inFormat.channelCount))
        }
        converter = nil   // built from the tap's first actual buffer (onBuffer)
        turns.newTurn(); turns.resetCounters()
        let device = layout(inFormat), heard = layout(target)
        deviceLayout = device; analyzerLayout = heard
        turns.noteCapture(device: device, analyzer: heard)
        if let phrases = ambientWake {
            var tuning = AmbientEngine.Tuning()
            if !phrases.isEmpty { tuning.wakePhrases = phrases }
            let a = AmbientEngine(tuning: tuning, totals: ambientTotals, now: nowMs, schedule: { ms, body in MainQueueTimer(ms, body) }, emit: { [weak self] type, fields in
                emit(type, fields)
                if type == "ambientEndRequested", fields["stopCapture"] as? Bool == true {
                    Task { await self?.stop(reason: "stop") }
                }
            })
            a.speaking = { [weak self] in self?.speaker?.speaking ?? false }
            a.echo = { [weak self] heard in
                guard let speaker = self?.speaker, let end = speaker.lastPlaybackEndedAt,
                      nowMs() - end <= interruptionRecognitionWindowMs else { return false }
                return looksLikeEcho(heard, spoken: speaker.text)
            }
            ambient = a
            soundGate = try? SoundGate(format: inFormat) { [weak a] music, speech in a?.sound(music: music, speech: speech) }
            emit("ambientArmed", ["wakePhrases": tuning.wakePhrases.map { $0.joined(separator: " ") }, "soundGate": soundGate != nil])
        }
        // format: nil — the tap always delivers the node's current output format, whatever the device turned out to be.
        tapActive = true
        node.installTap(onBus: 0, bufferSize: 4096, format: nil) { [weak self] buffer, _ in self?.onBuffer(buffer, target: target) }
        // Owner-Mac round 2: a chosen Continuity (iPhone) microphone may not be running yet ('stop'); retry while it is
        // still present (InputChoice.swift engineStartRetryDelayMs), then give up with the error as before.
        var attempt = 0
        while true {
            do { try engine.start(); break } catch {
                attempt += 1
                if let waitMs = engineStartRetryDelayMs(attempt: attempt, chosenUID: resolution.uid, available: audioInputDevices().map { $0.info }) {
                    emit("inputSettling", ["attempt": attempt, "waitMs": waitMs, "message": "\(error)"])
                    try? await Task.sleep(nanoseconds: UInt64(waitMs) * 1_000_000)
                    if captureEpoch != epoch { return }   // stopped while waiting
                    continue
                }
                emit("error", ["code": "engine-start", "message": "\(error)", "attempts": attempt]); await stop(reason: "error"); return
            }
        }
        // Registered only once the engine runs, and one at a time: the device selection above must not count as a loss.
        startedAt = Date(); settleRestarts = 0
        if let old = configObserver { NotificationCenter.default.removeObserver(old) }
        configObserver = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            guard let self else { return }
            let action = configurationChangeAction(chosenUID: self.chosenInputUID, available: audioInputDevices().map { $0.info },
                                                   msSinceStart: Int(Date().timeIntervalSince(self.startedAt) * 1000), restartsSoFar: self.settleRestarts)
            let boundNow = engineInputUID(self.engine)
            self.withDiag { d in d.configChanges += 1; d.noteBound("config-\(d.configChanges)", boundNow) }
            if action == "restart" {
                // Owner-Mac round 4 (InputChoice.swift settleRestartPlan): re-check which device the input unit is bound
                // to, re-apply the owner's choice if macOS moved it, prepare, and re-tap with format nil.
                self.settleRestarts += 1
                let node = self.engine.inputNode
                var started = false, hw = node.inputFormat(forBus: 0), out = node.outputFormat(forBus: 0)
                for step in settleRestartPlan(chosenUID: self.chosenInputUID, boundUID: boundNow) {
                    switch step {
                    case "removeTap": node.removeTap(onBus: 0)
                    case "reselect": if let uid = self.chosenInputUID { _ = selectEngineInput(self.engine, uid: uid) }
                    case "prepare": self.engine.prepare()
                    case "readFormats": hw = node.inputFormat(forBus: 0); out = node.outputFormat(forBus: 0)
                    case "resetConverter": self.converter = nil
                    case "installTapNilFormat": node.installTap(onBus: 0, bufferSize: 4096, format: nil) { [weak self] buffer, _ in self?.onBuffer(buffer, target: target) }
                    case "start": started = (try? self.engine.start()) != nil
                    default: break
                    }
                }
                let boundAfter = engineInputUID(self.engine)
                self.withDiag { d in
                    d.noteBound("restarted-\(d.configChanges)", boundAfter)
                    d.noteFormats(hwRate: hw.sampleRate, hwChannels: Int(hw.channelCount), nodeRate: out.sampleRate, nodeChannels: Int(out.channelCount))
                }
                if started {
                    emit("inputSettled", ["restarts": self.settleRestarts, "boundUID": boundAfter ?? NSNull(), "chosenUID": self.chosenInputUID ?? NSNull(),
                                          "hwInputFormat": ["sampleRate": hw.sampleRate, "channels": Int(hw.channelCount)],
                                          "nodeOutputFormat": ["sampleRate": out.sampleRate, "channels": Int(out.channelCount)]]); return
                }
            }
            // v6.8.6 Gate E: say whether the owner's chosen microphone is the one that went away (LocAI falls back once).
            if action == "input-lost", let chosen = self.chosenInputUID { emit("inputLost", ["uid": chosen]) }
            emit("deviceChanged", [:])
            Task { await self.stop(reason: "device-lost") }
        }
        running = true
        let startedInput = engineInputUID(engine)
        withDiag { $0.noteBound("started", startedInput) }
        emit("micStarted", ["sampleRate": inFormat.sampleRate, "channels": Int(inFormat.channelCount),
                            "analyzerSampleRate": target.sampleRate, "locale": locale.identifier(.bcp47),
                            "interleaved": device.interleaved, "sampleFormat": device.sampleFormat,
                            "analyzerChannels": heard.channels, "analyzerSampleFormat": heard.sampleFormat, "input": inputReport, "voiceProcessing": vpReport, "startAttempts": attempt + 1, "capture": diagnostics()])
        // Owner-Mac round 3: never a silent session. No audio reaching the recognizer 5 s after the start is said plainly.
        yieldedBuffers = 0; formatChanges = 0
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(5)) { [weak self] in
            guard let self, self.running, self.captureEpoch == epoch, self.yieldedBuffers == 0 else { return }
            self.withDiag { $0.inputSilentFired = true }
            emit("error", ["code": "input-silent", "message": "The microphone is connected but LocAI received no audio from it. Choose another microphone or System default, then start again.",
                           "formatChanges": self.formatChanges, "settleRestarts": self.settleRestarts, "capture": self.diagnostics()])
        }
        let deadline = DispatchWorkItem { [weak self] in Task { await self?.stop(reason: "timeout") } }
        captureDeadline = deadline
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(max(10, min(maxSeconds, 1800))), execute: deadline)
    }

    func onBuffer(_ buffer: AVAudioPCMBuffer, target: AVAudioFormat) {
        // v6.8.5 voice closure: every device channel is measured (DC removed, any layout) for diagnostics only…
        let device = levels(of: buffer)
        let durationMs = buffer.format.sampleRate > 0 ? Double(buffer.frameLength) / buffer.format.sampleRate * 1000 : nil
        if buffer.floatChannelData != nil { soundGate?.analyze(buffer) }   // ambient sound classifier: unchanged input
        let rawPeak = Double(device.map { $0.peak }.max() ?? 0), rawRms = Double(device.map { $0.rms }.max() ?? 0)
        withDiag { $0.noteTapBuffer(rate: buffer.format.sampleRate, channels: Int(buffer.format.channelCount), peak: rawPeak, rms: rawRms) }
        guard tapActive else { return }
        // Owner-Mac round 4: the converter comes from the tap's actual buffer format: built on the first buffer, and after
        // a reset (settle restart). The comparison stays only as a cheap guard.
        let converter: AVAudioConverter
        if let existing = self.converter, existing.inputFormat == buffer.format { converter = existing }
        else {
            guard buffer.format.sampleRate > 0, let built = AVAudioConverter(from: buffer.format, to: target) else {
                withDiag { $0.noteConverterError("No converter from \(buffer.format.sampleRate) Hz × \(buffer.format.channelCount) to the analyzer format") }; return
            }
            if self.converter != nil {
                formatChanges += 1
                let rate = buffer.format.sampleRate, ch = Int(buffer.format.channelCount)
                DispatchQueue.main.async { emit("inputFormatChanged", ["sampleRate": rate, "channels": ch]) }
            }
            converter = built; self.converter = built
            withDiag { $0.converterBuilds += 1 }
        }
        let ratio = target.sampleRate / buffer.format.sampleRate
        guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 32) else { return }
        var supplied = false, err: NSError?
        converter.convert(to: out, error: &err) { _, status in
            if supplied { status.pointee = .noDataNow; return nil }
            supplied = true; status.pointee = .haveData; return buffer
        }
        if let err { withDiag { $0.noteConverterError(err.localizedDescription) }; return }
        guard out.frameLength > 0 else { return }
        // …and the barge-in gate measures the very buffer handed to SpeechAnalyzer, so the gate and the recognizer hear
        // one signal (before this, the gate read channel 0 of the device buffer).
        let heard = combinedLevel(levels(of: out))
        let channels = device.map { $0.rms }, dc = device.map { $0.dc }
        DispatchQueue.main.async { [weak self] in if self?.ambient == nil { self?.turns.energy(heard, durationMs: durationMs, channels: channels, channelDc: dc) } }
        input?.yield(AnalyzerInput(buffer: out))
        yieldedBuffers += 1
        let frames = Int(out.frameLength)
        withDiag { $0.noteYield(frames: frames) }
    }

    /// Every channel's level of one buffer, whatever its sample format and layout (scalars; the samples are not kept).
    func levels(of b: AVAudioPCMBuffer) -> [ChannelLevel] {
        let n = Int(b.format.channelCount), frames = Int(b.frameLength), inter = b.format.isInterleaved
        switch b.format.commonFormat {
        case .pcmFormatFloat32:
            guard let d = b.floatChannelData else { return [] }
            return allChannelLevels(channels: n, interleaved: inter, frames: frames, channel: { (c: Int) -> UnsafePointer<Float>? in UnsafePointer(d[c]) }, toFloat: { (x: Float) -> Float in x })
        case .pcmFormatInt16:
            guard let d = b.int16ChannelData else { return [] }
            return allChannelLevels(channels: n, interleaved: inter, frames: frames, channel: { (c: Int) -> UnsafePointer<Int16>? in UnsafePointer(d[c]) }, toFloat: { (x: Int16) -> Float in Float(x) / 32768 })
        case .pcmFormatInt32:
            guard let d = b.int32ChannelData else { return [] }
            return allChannelLevels(channels: n, interleaved: inter, frames: frames, channel: { (c: Int) -> UnsafePointer<Int32>? in UnsafePointer(d[c]) }, toFloat: { (x: Int32) -> Float in Float(Double(x) / 2147483648) })
        default: return []
        }
    }
    func layout(_ f: AVAudioFormat) -> InputLayout {
        let name: String
        switch f.commonFormat { case .pcmFormatFloat32: name = "float32"; case .pcmFormatInt16: name = "int16"; case .pcmFormatInt32: name = "int32"; case .pcmFormatFloat64: name = "float64"; default: name = "other" }
        return InputLayout(sampleRate: f.sampleRate, channels: Int(f.channelCount), interleaved: f.isInterleaved, sampleFormat: name)
    }

    func stop(reason: String) async {
        guard running || analyzer != nil else { return }
        running = false; captureEpoch += 1
        diagnosticsEnabled = false
        captureDeadline?.cancel(); turns.reset()
        ambient?.reset(); soundGate?.stop(); soundGate = nil
        tapActive = false   // round 4: no converter is rebuilt for a capture that has ended
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        NotificationCenter.default.removeObserver(self)
        if let o = configObserver { NotificationCenter.default.removeObserver(o); configObserver = nil }
        input?.finish(); input = nil
        if let a = analyzer { try? await a.finalizeAndFinishThroughEndOfInput() }
        resultsTask?.cancel(); resultsTask = nil
        analyzer = nil; transcriber = nil; converter = nil
        let wasAmbient = ambient != nil
        DispatchQueue.main.async { [weak self] in if !wasAmbient { self?.turns.closeTurn() } }   // an ambient turn in progress is dropped, not sent
        ambient = nil
        emit("micStopped", ["reason": reason, "ambient": wasAmbient])
    }
}

/// VERIFY (SDK 26.5): SpeechTranscriber.Result exposes `range: CMTimeRange` (SpeechModuleResult). The only place it is read;
/// if it does not compile, return (nil, nil) here and the engine falls back to matching the words of the closed turn.
func audioRangeSeconds(_ r: SpeechTranscriber.Result) -> (Double?, Double?) {
    let start = r.range.start.seconds, end = r.range.end.seconds
    return (start.isFinite ? start : nil, end.isFinite ? end : nil)
}

// ── broker module ───────────────────────────────────────────────────────────────────────────────
func microphoneState() -> String {
    switch AVCaptureDevice.authorizationStatus(for: .audio) {
    case .authorized: return "granted"
    case .notDetermined: return "not-requested"
    default: return "denied"
    }
}

/// Module "voice": the same verbs and validation as the v6.8.3 helper. Each invoke is accepted (or refused) at once
/// with a receipt; the speech itself is reported through events exactly as before.
final class VoiceModule: BrokerModule, @unchecked Sendable {
    let id = "voice"
    let version = "1"
    let speaker = Speaker()
    let listener = Listener()
    init() { listener.speaker = speaker }

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "protocol": PROTOCOL,
         "operations": ["hello", "voices", "inputs", "start", "stop", "speak", "replyEnd", "interrupt", "bargeIn", "bargeInStats", "ambientStats", "interruptionDiagnostics", "tuning", "levels", "interruptionPolicy"],
         "readiness": SpeechTranscriber.isAvailable ? "ready" : "unavailable",
         "readinessReason": SpeechTranscriber.isAvailable ? "" : "SpeechTranscriber is not available on this Mac",
         "permission": ["microphone": microphoneState()], "osGating": ["minimum": "26.0"]]
    }

    func invoke(_ call: BrokerCall) {
        let cmd = call.args
        switch call.op {
        case "hello":
            Task {
                let installed = await SpeechTranscriber.installedLocales.map { $0.identifier(.bcp47) }
                emit("ready", ["protocol": PROTOCOL, "transcriberAvailable": SpeechTranscriber.isAvailable,
                               "installedLocales": installed, "os": ProcessInfo.processInfo.operatingSystemVersionString,
                               "microphone": microphoneState(), "identity": Bundle.main.bundleIdentifier ?? "unbundled"])
            }
        case "voices": emit("voices", ["voices": speaker.voices()])
        // v6.8.6 Gate E: the inputs TAI can capture from (names, kinds, which one macOS uses by default). Reads only.
        case "inputs":
            call.finish(["inputs": inputRows(audioInputDevices().map { $0.info }), "systemDefault": systemDefaultInputUID() ?? NSNull(),
                         "chosen": listener.chosenInputUID ?? NSNull(), "voiceProcessing": listener.voiceProcessingOn]); return
        case "start":
            let locale = (cmd["locale"] as? String).flatMap { $0.count <= 20 ? $0 : nil } ?? "en-US"
            let maxSeconds = cmd["maxSeconds"] as? Int ?? 300
            // v6.8.5 M9: {ambient: {wakePhrases: ["hey tai", "tai"]}} — the launcher allows it only while the owner armed it.
            let wake: [[String]]? = (cmd["ambient"] as? [String: Any]).map { a in
                ((a["wakePhrases"] as? [String]) ?? []).prefix(5).map { words(String($0.prefix(40))) }.filter { !$0.isEmpty && $0 != ["ty"] }   // the owner's name alone never wakes TAI (Gate D)
            }
            let l = listener
            // v6.8.6 Gate E: the owner's microphone (UID) and the echo-cancellation test; both apply at this capture start.
            let inputUID = (cmd["inputUID"] as? String).flatMap { $0.count <= 200 && !$0.isEmpty ? $0 : nil }
            let vp = (cmd["voiceProcessing"] as? Bool) == true
            Task { @MainActor in await l.start(localeId: locale, maxSeconds: maxSeconds, ambientWake: wake, inputUID: inputUID, voiceProcessing: vp) }
        case "stop":
            let l = listener
            Task { @MainActor in await l.stop(reason: "stop") }
        case "speak":
            guard let uid = cmd["utteranceId"] as? String, uid.count <= 80, let text = cmd["text"] as? String, !text.isEmpty, text.count <= 4000 else {
                emit("error", ["code": "bad-speak", "message": "speak needs utteranceId and 1–4000 characters"])
                call.fail("bad-speak", "speak needs utteranceId and 1–4000 characters", .invalid); return
            }
            let reply = (cmd["replyId"] as? String).flatMap { $0.count <= 80 ? $0 : nil }
            speaker.ambientTurnId = cmd["ambientTurnId"] as? String
            speaker.speak(id: uid, text: text, voiceId: cmd["voiceId"] as? String, rate: (cmd["rate"] as? Double).map { Float($0) },
                          replyId: reply, final: (cmd["final"] as? Bool) == true)
        case "replyEnd":
            if let reply = cmd["replyId"] as? String, reply.count <= 80 { listener.turns.replyEnded(replyId: reply) }
            if let turn = cmd["ambientTurnId"] as? String, turn.count <= 80 { listener.ambient?.replyEnded(turnId: turn) }
        case "ambientStats":
            let stats: [String: Any] = listener.ambient?.stats() ?? ["counters": [String: Int](), "sinceVoiceStarted": listener.ambientTotals.counts, "armed": false,
                                                                      "basis": "scalar counts from LocAI Voice ambient listening; no words or audio"]
            call.finish(stats); return
        case "bargeInStats":
            let stats = listener.turns.stats()
            emit("bargeInStats", stats)
            call.finish(stats); return
        // v6.8.5 voice closure — TAI Tuning. Read or propose the allowlisted turn-engine values (validated in
        // VoiceTurnEngine.validate; applied at a safe boundary; never restarts capture or changes the device).
        case "tuning":
            if let values = cmd["values"] as? [String: Any] {
                let errors = listener.turns.proposeTuning(values)
                if !errors.isEmpty { call.fail("bad-tuning", errors.joined(separator: "; "), .invalid); return }
            } else if cmd["values"] != nil { call.fail("bad-tuning", "values must be an object", .invalid); return }
            call.finish(listener.turns.tuningState()); return
        // Live meter: what the gate and each device channel measured in the last second. Scalars only.
        case "levels":
            var out = listener.turns.levels()
            out["capturing"] = listener.running && listener.ambient == nil
            out["ambient"] = listener.ambient != nil
            out["yieldedBuffers"] = listener.yieldedBuffers; out["formatChanges"] = listener.formatChanges   // owner-Mac round 3
            out["capture"] = listener.diagnostics()   // owner-Mac round 4: the whole capture record (scalars only)
            if let d = listener.deviceLayout { out["device"] = d.dictionary }
            if let a = listener.analyzerLayout { out["analyzer"] = a.dictionary }
            out["tuningRevision"] = listener.turns.appliedRevision
            call.finish(out); return
        case "interrupt":
            let had = speaker.stop(cause: (cmd["cause"] as? String) == "stop-control" ? "stop-control" : "interrupt")
            emit("interruptAck", ["wasSpeaking": had])
            call.finish(["accepted": true, "wasSpeaking": had]); return
        case "interruptionDiagnostics":
            listener.diagnosticsEnabled = (cmd["enabled"] as? Bool) == true
            listener.diagnosticCount = 0
            emit("interruptionDiagnostics", ["enabled": listener.diagnosticsEnabled, "maxEvents": 128])
        case "bargeIn": listener.turns.bargeEnabled = (cmd["enabled"] as? Bool) ?? true
        // v6.8.5.2 Gate D: the owner's interruption policy for local voice (see VoiceTurnEngine.InterruptionPolicy).
        case "interruptionPolicy":
            guard let raw = cmd["policy"] as? String, let p = VoiceTurnEngine.InterruptionPolicy(rawValue: raw) else {
                call.fail("invalid", "policy must be conversational or immediate", .invalid); return
            }
            listener.turns.policy = p
            call.finish(["accepted": true, "policy": p.rawValue, "maxYieldMs": VoiceTurnEngine.maxYieldMs]); return
        default:
            emit("error", ["code": "unknown-command", "message": "Unsupported verb"])
            call.fail("unknown-op", "voice has no operation \(call.op).", .invalid); return
        }
        call.finish(["accepted": true])
    }

    func shutdown() {
        speaker.stop(cause: "shutdown")
        let l = listener
        Task { @MainActor in await l.stop(reason: "shutdown") }
    }
}
