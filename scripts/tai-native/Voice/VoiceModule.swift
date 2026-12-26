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
/// v6.8.8.1 B9 (decision 3.3, F11): the analyzer's own audio clock while a live capture runs (ms of audio handed to it since
/// the microphone started), so her playback and Ty's words are on one clock. Set by the listener; nil when not capturing.
var micAudioClockMs: (() -> Int?)? = nil
func emit(_ type: String, _ fields: [String: Any] = [:]) {
    var body = fields
    if (type == "ttsStarted" || type == "ttsEnded"), body["micAudioMs"] == nil, let ms = micAudioClockMs?() { body["micAudioMs"] = ms }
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
    /// v6.8.6.1 Gate F: generated speech (Qwen3-TTS audio the launcher streams in), on Voice.app's own output engine, so
    /// LocAI Voice stays the one playback owner. The sentence playing now, a held generated sentence with its audio, the
    /// sentences already ended (late chunks are dropped), and how heard text is known for the current utterance.
    let genEngine = AVAudioEngine()
    let genNode = AVAudioPlayerNode()
    /// v6.8.6.3 Gate A (§3.2b): TAI's speed for generated speech: time-stretched with the pitch kept (AVAudioUnitTimePitch
    /// changes tempo independently of pitch). 1.0 leaves the audio untouched. Set per sentence from playAudio's `speed`.
    let genPitch = AVAudioUnitTimePitch()
    var genFormat: AVAudioFormat?
    /// v6.8.6.4 Gate 6 (echo experiment): where generated speech plays. "separate" (default) is genEngine above;
    /// "listening" plays through the listening engine, so Apple's voice processing can subtract audio it rendered itself.
    /// The suspected cause of TAI hearing himself is VERIFY, not fact: the probe kit compares the two routes. "listening"
    /// is used only while that engine is running with voice processing on; otherwise playback stays separate, and every
    /// ttsStarted says which route actually played.
    /// v6.8.8 close (F12): with no route asked for (InputChoice.swift playbackRouteRequest), her generated speech follows
    /// the capture: voice processing on → the listening engine, off → separate (generatedPlaybackRoute, per sentence).
    var playbackRoute = PLAYBACK_ROUTE_FOLLOW
    var listeningEngine: (() -> AVAudioEngine?)?
    /// v6.8.8 close (F12): each generated sentence's route and refusal, for the capture record (codes only).
    var routeNoted: ((String, String?) -> Void)?
    private var genHost: AVAudioEngine?
    private(set) var genRouteUsed = "separate"
    /// Owner Stop B (echo experiment fix): why the listening route was NOT used when it was asked for, on each ttsStarted:
    /// "voice-processing-off" (no listening engine with voice processing on) or "listening-engine-stopped". nil otherwise.
    private(set) var genRouteRefused: String?
    /// v6.8.6.4 Gate 6: which engine produced the audio of the current sentence (from playAudio), for honest receipts.
    var genEngineId = "qwen3-tts", genEngineLabel = "Qwen3-TTS"
    var generated: GeneratedSentence?
    var heldGen: (sentence: GeneratedSentence, buffers: [AVAudioPCMBuffer])?
    var endedGenerated = EndedSentences()
    var genProgress: DispatchSourceTimer?
    var heardBasis = "synthesizer-range"

    override init() { super.init(); synth.delegate = self; genEngine.attach(genNode); genEngine.attach(genPitch) }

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
        /* v6.8.8.1 B11 (F12 for Apple's own voices). Cause: with echo cancellation on, F12 moved her Pocket voice onto the
           capture engine, but an Apple voice still went through AVSpeechSynthesizer.speak, which plays on the system output
           outside that engine, so the canceller never saw it. Now, when the capture engine runs with voice processing and no
           other route was asked for, the sentence is rendered to buffers (AVSpeechSynthesizer.write) and played as generated
           speech on that engine: the hold, barge-in, progress and the end go through the generated path exactly as for
           Pocket (so the segment is registered once, there). Off: nothing changes. */
        if playbackRoute != PLAYBACK_ROUTE_SEPARATE, listeningEngine?() != nil {
            let u = AVSpeechUtterance(string: text)
            if let voice = selectedVoice { u.voice = voice }
            if let r = rate { u.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, r)) }
            renderApple(u, id: id, text: text, replyId: replyId, final: final)
            return
        }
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
        if let g = heldGen { heldGen = nil; beginGenerated(g.sentence, buffers: g.buffers); return }
        guard let h = held else { return }
        held = nil
        speak(id: h.id, text: h.text, voiceId: h.voiceId, rate: h.rate, replyId: h.replyId, final: h.final)
    }
    /// Report the held sentence as never spoken (Stop, a barge-in, an expired yield or the end of capture).
    @discardableResult
    func dropHeld(cause: String) -> Bool {
        if let g = heldGen {
            heldGen = nil; endedGenerated.add(g.sentence.id)
            emit("ttsEnded", ["utteranceId": g.sentence.id, "completed": false, "heardText": "", "heardMs": 0, "basis": "proportional-estimate", "cause": cause])
            return true
        }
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
        if let g = generated {   // generated speech stops at once; heard text is the estimate at this moment
            heardUpTo = max(heardUpTo, g.heardChars())
            genNode.stop()
            finish(completed: false)
            return true
        }
        return synth.stopSpeaking(at: .immediate)
    }

    // ── v6.8.6.1 Gate F: generated speech ─────────────────────────────────────────────────────────────
    /// One chunk of one generated sentence. The first chunk carries the sentence text and goes through the same reply
    /// rules as speak() (hold while yielding, refuse after a barge-in); later chunks append to it in order.
    func playGenerated(id: String, text: String?, replyId: String?, final: Bool, sampleRate: Double, pcm: Data, seq: Int, last: Bool, failed: Bool = false, speed: Float = 1) {
        if endedGenerated.contains(id) { return }
        if text != nil { genPitch.rate = max(0.75, min(1.5, speed)) }   // a sentence's first chunk sets its speed
        if failed { stop(cause: "synthesis-failed"); endedGenerated.add(id); return }
        playGeneratedBuffer(id: id, text: text, replyId: replyId, final: final, sampleRate: sampleRate, buffer: pcm.isEmpty ? nil : pcmBuffer(pcm, sampleRate: sampleRate), seq: seq, last: last)
    }
    /// v6.8.8.1 B11: an Apple voice's sentence rendered to buffers on a writer of its own, each buffer handed to the generated
    /// path in order (mono float, its own rate); the empty buffer the writer ends with marks the last chunk.
    private var appleWriter: AVSpeechSynthesizer?
    private func renderApple(_ u: AVSpeechUtterance, id: String, text: String, replyId: String?, final: Bool) {
        let writer = AVSpeechSynthesizer(); appleWriter = writer
        var seq = 0, rate = 0.0
        let voiceId = u.voice?.identifier ?? "", voiceLabel = u.voice?.name ?? "System default"
        writer.write(u) { [weak self] buffer in
            guard let pcm = buffer as? AVAudioPCMBuffer else { return }
            let mono = pcm.frameLength > 0 ? monoFloat(pcm) : nil
            DispatchQueue.main.async {
                guard let self, !self.endedGenerated.contains(id) else { return }
                seq += 1
                if let m = mono, rate == 0 { rate = m.format.sampleRate }
                let first = seq == 1
                if first { self.genPitch.rate = 1 }   // the voice's own rate is already in the rendered sound
                self.playGeneratedBuffer(id: id, text: first ? text : nil, replyId: replyId, final: final, sampleRate: rate > 0 ? rate : 22050, buffer: mono, seq: seq, last: pcm.frameLength == 0,
                                         voice: first ? (voiceId, voiceLabel) : nil)
                if pcm.frameLength == 0, self.appleWriter === writer { self.appleWriter = nil }
            }
        }
    }
    private func playGeneratedBuffer(id: String, text: String?, replyId: String?, final: Bool, sampleRate: Double, buffer: AVAudioPCMBuffer?, seq: Int, last: Bool, voice: (String, String)? = nil) {
        let frames = buffer.map { Int($0.frameLength) } ?? 0
        if var h = heldGen, h.sentence.id == id {
            if h.sentence.accept(seq: seq, samples: frames, last: last), let b = buffer { h.buffers.append(b) }
            heldGen = h; return
        }
        if var g = generated, g.id == id {
            guard g.accept(seq: seq, samples: frames, last: last) else { emit("ttsChunkRefused", ["utteranceId": id, "seq": seq]); return }
            generated = g
            if let b = buffer { schedule(b, id: id) }
            if g.complete { finish(completed: true) }
            return
        }
        guard let text, !text.isEmpty else { return }
        var s = GeneratedSentence(id: id, text: text, replyId: replyId, final: final, sampleRate: sampleRate)
        if let v = voice { s.voiceId = v.0; s.voiceLabel = v.1 }
        guard s.accept(seq: seq, samples: frames, last: last) else { emit("ttsChunkRefused", ["utteranceId": id, "seq": seq]); return }
        if speaking { stop(cause: "superseded") }
        if let engine, engine.shouldHold(replyId: replyId ?? id) {
            _ = dropHeld(cause: "superseded")
            heldGen = (s, buffer.map { [$0] } ?? [])
            engine.segmentHeld(utteranceId: id)
            return
        }
        beginGenerated(s, buffers: buffer.map { [$0] } ?? [])
    }
    private func beginGenerated(_ s: GeneratedSentence, buffers: [AVAudioPCMBuffer]) {
        if let engine, !engine.segmentStarted(utteranceId: s.id, replyId: s.replyId, text: s.text, final: s.final) {
            endedGenerated.add(s.id)
            emit("ttsEnded", ["utteranceId": s.id, "completed": false, "heardText": "", "heardMs": 0, "basis": "proportional-estimate", "cause": "barge-in"])
            return
        }
        guard ensureGenEngine(sampleRate: s.sampleRate) else {
            endedGenerated.add(s.id)
            emit("error", ["code": "playback-output", "message": "LocAI Voice could not open its audio output for generated speech.", "utteranceId": s.id])
            emit("ttsEnded", ["utteranceId": s.id, "completed": false, "heardText": "", "heardMs": 0, "basis": "proportional-estimate", "cause": "output-unavailable"])
            return
        }
        utteranceId = s.id; text = s.text; heardUpTo = 0; startedAt = nowMs(); stopRequestedAt = nil; stopCause = nil
        heardBasis = "proportional-estimate"; generated = s; currentUtterance = nil
        if let turn = ambientTurnId { ambientStarted?(turn) }
        for b in buffers { schedule(b, id: s.id) }
        genNode.play()
        routeNoted?(genRouteUsed, genRouteRefused)
        emit("ttsStarted", ["utteranceId": s.id, "voiceId": s.voiceId ?? genEngineId, "voiceLabel": s.voiceLabel ?? genEngineLabel, "generated": true, "appleRendered": s.voiceId != nil, "speed": Double(genPitch.rate), "playbackRoute": genRouteUsed, "routeRequested": playbackRoute, "routeRefused": genRouteRefused ?? NSNull()])
        startGenProgress()
        if s.complete { finish(completed: true) }
    }
    private func ensureGenEngine(sampleRate: Double) -> Bool {
        // v6.8.6.4 Gate 6: pick the host engine for this sentence; move the player and time-pitch nodes when it changes.
        // v6.8.8 close (F12): the choice is InputChoice.swift generatedPlaybackRoute. listeningEngine is nil unless the
        // capture engine runs with voice processing on; with no route asked for, her sentence plays there while it runs.
        let listening = playbackRoute == PLAYBACK_ROUTE_SEPARATE ? nil : listeningEngine?()
        let choice = generatedPlaybackRoute(requested: playbackRoute, voiceProcessingOn: listening != nil, listeningRunning: listening?.isRunning == true)
        let host: AVAudioEngine = (choice.route == PLAYBACK_ROUTE_LISTENING ? listening : nil) ?? genEngine
        genRouteRefused = choice.refused
        if genHost !== host {
            if let old = genHost {
                genNode.stop()
                old.disconnectNodeOutput(genNode); old.disconnectNodeOutput(genPitch)
                old.detach(genNode); old.detach(genPitch)
            } else {
                genEngine.detach(genNode); genEngine.detach(genPitch)
            }
            host.attach(genNode); host.attach(genPitch)
            genHost = host; genFormat = nil
        }
        genRouteUsed = host === genEngine ? "separate" : "listening"
        if genFormat?.sampleRate != sampleRate || !host.isRunning {
            guard let f = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: sampleRate, channels: 1, interleaved: false) else { return false }
            if genFormat?.sampleRate != sampleRate {
                host.disconnectNodeOutput(genNode); host.disconnectNodeOutput(genPitch)
                host.connect(genNode, to: genPitch, format: f); host.connect(genPitch, to: host.mainMixerNode, format: f); genFormat = f
            }
            if !host.isRunning { host.prepare(); do { try host.start() } catch { return false } }
        }
        return true
    }
    /// v6.8.8 close (F12): the capture engine is about to stop or be replaced (InputChoice.swift playbackAtListeningEngineEnd).
    /// Her sentence playing on it ends now, reported as ttsEnded cause "capture-ended" with the heard estimate; it is never
    /// moved mid-sentence, and her next sentence picks its route again. A sentence on the separate engine plays on.
    /// Returns whether a sentence was ended. Main queue only.
    @discardableResult
    func listeningEngineEnding(_ ending: AVAudioEngine) -> Bool {
        guard let g = generated, utteranceId == g.id else { return false }
        let route = (genHost === ending && ending !== genEngine) ? PLAYBACK_ROUTE_LISTENING : PLAYBACK_ROUTE_SEPARATE
        guard playbackAtListeningEngineEnd(sentenceRoute: route) == PLAYBACK_AT_ENGINE_END_STOP else { return false }
        heardUpTo = max(heardUpTo, g.heardChars())
        stopRequestedAt = nowMs(); stopCause = PLAYBACK_END_CAPTURE_ENDED
        genNode.stop()
        finish(completed: false)
        return true
    }
    private func pcmBuffer(_ pcm: Data, sampleRate: Double) -> AVAudioPCMBuffer? {
        let frames = pcm.count / 2
        guard frames > 0, let f = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: sampleRate, channels: 1, interleaved: false),
              let b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(frames)), let out = b.floatChannelData?[0] else { return nil }
        pcm.withUnsafeBytes { (raw: UnsafeRawBufferPointer) in
            for i in 0..<frames { out[i] = Float(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: i * 2, as: Int16.self))) / 32768 }
        }
        b.frameLength = AVAudioFrameCount(frames)
        return b
    }
    private func schedule(_ b: AVAudioPCMBuffer, id: String) {
        let frames = Int(b.frameLength)
        genNode.scheduleBuffer(b, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self, var g = self.generated, g.id == id else { return }
                g.playedSamples += frames; self.generated = g
                if g.complete { self.finish(completed: true) }
            }
        }
    }
    private func startGenProgress() {
        genProgress?.cancel()
        let t = DispatchSource.makeTimerSource(queue: .main)
        t.schedule(deadline: .now() + .milliseconds(200), repeating: .milliseconds(200))
        t.setEventHandler { [weak self] in
            guard let self, let id = self.utteranceId, var g = self.generated, g.id == id else { return }
            if let nt = self.genNode.lastRenderTime, let pt = self.genNode.playerTime(forNodeTime: nt), pt.sampleTime > 0 { g.positionSamples = max(g.positionSamples, min(Int(pt.sampleTime), g.receivedSamples)) }   // v6.8.8.1 B10: progress only
            self.generated = g
            let chars = g.heardChars()
            guard chars > self.heardUpTo else { return }
            self.heardUpTo = chars
            emit("ttsProgress", ["utteranceId": id, "heardText": self.heardText(), "heardMs": Int(nowMs() - self.startedAt), "basis": "proportional-estimate"])
        }
        genProgress = t; t.resume()
    }

    func heardText() -> String { String(text.prefix(heardUpTo)) }

    func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) {
        guard let id = utteranceId else { return }
        emit("ttsStarted", ["utteranceId": id, "voiceId": u.voice?.identifier ?? "", "voiceLabel": u.voice?.name ?? "System default", "rate": Double(u.rate)])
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
        if generated != nil { genNode.stop(); generated = nil; endedGenerated.add(id); genProgress?.cancel(); genProgress = nil }
        var fields: [String: Any] = ["utteranceId": id, "completed": completed, "heardText": heardText(),
                                     "heardMs": Int(nowMs() - startedAt), "basis": heardBasis]
        heardBasis = "synthesizer-range"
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
    /// Owner-Mac round 5: a FRESH engine for every capture graph (openInputGraph): an input node made for one device
    /// keeps that device's formats, so a graph is never reused across microphones.
    private(set) var engine = AVAudioEngine()
    /// Round 5: how this capture reaches the owner's preferred microphone (InputChoice.swift CaptureRoute), and the
    /// bounded recoveries / re-routes it has used. streamingClaimed: micStreaming was emitted for this graph.
    var route = CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "system-default")
    var recoveries = 0
    var reroutes = 0
    var streamingClaimed = false
    var analyzer: SpeechAnalyzer?
    var transcriber: SpeechTranscriber?
    var input: AsyncStream<AnalyzerInput>.Continuation?
    var resultsTask: Task<Void, Never>?
    var converter: AVAudioConverter?
    /// v6.8.8 Gate A2 (A2-4): the tap channel that feeds the recognizer (InputChoice.swift RecognizerChannelPicker; tap
    /// thread), the channel the current converter maps, and the capture the picker's re-pick count belongs to.
    var channelPicker = RecognizerChannelPicker()
    var converterChannel = -1
    var channelPickerEpoch = -1
    /// v6.8.8 Gate A2 (A2-5): why the last reopenInput failed ({code, message, route, capture}), so the caller can say it.
    var reopenFailure: [String: Any]? = nil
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
    func captureTiming() -> [String: Any] { diagLock.lock(); defer { diagLock.unlock() }; return diag.timing() }
    /// v6.8.8.8 s8 (V1): configuration changes macOS posted for this capture so far.
    func configChangesNow() -> Int { diagLock.lock(); defer { diagLock.unlock() }; return diag.configChanges }
    /// v6.8.8.6 session 6B (C6): captureSettled was sent for this capture; the pending check that sends it.
    var settledClaimed = false
    var settleCheck: DispatchWorkItem?
    /// C6: the page shows "listening" only once capture is settled — PCM reaches the recognizer and no settle restart can
    /// follow (InputChoice.swift captureSettleWaitMs; since v6.8.8.8 s8 V1 only once macOS changed the capture's setup,
    /// listeningWaitMs) — so his first words are not lost to a restart. Asked again when a
    /// restart moved the clock. Main queue. Its timing goes to the voice log and with the event (numbers only).
    func armSettled() {
        guard running, !settledClaimed else { return }
        settleCheck?.cancel()
        let epoch = captureEpoch
        // v6.8.8.8 s8 (V1): on the event, not the clock: at once with no configuration change seen in this capture, else the
        // settle wait as before (InputChoice.swift listeningWaitMs).
        let wait = listeningWaitMs(msSinceStart: Int(Date().timeIntervalSince(startedAt) * 1000), restartsSoFar: settleRestarts, configChanges: configChangesNow())
        let item = DispatchWorkItem { [weak self] in
            guard let self, self.captureEpoch == epoch, self.running, !self.settledClaimed else { return }
            if listeningWaitMs(msSinceStart: Int(Date().timeIntervalSince(self.startedAt) * 1000), restartsSoFar: self.settleRestarts, configChanges: self.configChangesNow()) > 0 { self.armSettled(); return }
            self.settledClaimed = true; self.settleCheck = nil
            let t = nowMs()
            self.withDiag { $0.noteSettled(nowMs: t) }
            let timing = self.captureTiming()
            self.turns.noteCaptureTiming(timing)
            emit("captureSettled", ["timing": timing])
        }
        settleCheck = item
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(wait), execute: item)
    }
    private var captureEpoch = 0
    /* v6.8.8.8 s8 (Gate V5): the names he is likely to say, given to this capture's recognizer (SpeechVocabulary.swift):
       his approved shortcuts (sent with the start), his apps, and his Music library's playlists, artists and albums when his
       pill is on (s9 Y5: read by LocAI Senses, passed on by the page with the start; LocAI Voice reads no library). Read off
       the main queue; the capture never waits for it. The voice log and the `vocabulary` event carry how many names each
       source gave, never a name. */
    var vocabularyAsk = VocabularyAsk()
    func giveVocabulary(to analyzer: SpeechAnalyzer, epoch: Int) {
        let ask = vocabularyAsk
        Task.detached(priority: .utility) { [weak self] in
            let apps = cachedApplicationNames()
            let v = speechVocabulary(shortcuts: ask.shortcuts, apps: apps, playlists: ask.playlists, artists: ask.artists, albums: ask.albums)
            let given = await giveSpeechVocabulary(analyzer, names: v.names)
            var facts: [String: Any] = ["names": v.names.count, "given": given.given, "compiled": speechVocabularyCompiled(), "musicAsked": ask.music]
            for (source, n) in v.counts { facts[source] = n }
            if let e = given.error { facts["error"] = e }
            if let loaded = ask.loaded { facts["shortcutsLoaded"] = loaded }
            if !ask.leftOut.isEmpty { facts["shortcutsLeftOut"] = ask.leftOut }   // s9A (E4): counts only
            let report = facts
            DispatchQueue.main.async {
                guard let self, self.captureEpoch == epoch else { return }
                self.turns.noteVocabulary(report)
                emit("vocabulary", report)
            }
        }
    }
    var captureDeadline: DispatchWorkItem?
    /// v6.8.8.6 session 5B R1: a live conversation's quiet limit (no speech from him, no reply from her), seconds.
    static let defaultIdleSeconds = 300
    static func clampIdle(_ s: Int) -> Int { max(30, min(s, 3600)) }
    var idleLimitSeconds: Int?
    var idleDeadline: DispatchWorkItem?
    /// R1: something happened in the conversation (his words were recognized, or her reply began, played or ended): the
    /// quiet stretch starts again from now. Main queue only. A live capture only; ambient and scribe keep their own caps.
    func noteActivity() {
        guard running, let secs = idleLimitSeconds else { return }
        idleDeadline?.cancel()
        let epoch = captureEpoch
        let w = DispatchWorkItem { [weak self] in
            guard let self, self.captureEpoch == epoch, self.running else { return }
            emit("listeningIdle", ["idleSec": secs])
            Task { await self.stop(reason: "idle") }
        }
        idleDeadline = w
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(secs), execute: w)
    }
    var diagnosticsEnabled = false
    var diagnosticCount = 0
    /// v6.8.5 voice closure: the capture's device layout and the recognizer's, as scalars (TAI Tuning, levels op).
    var deviceLayout: InputLayout?
    var analyzerLayout: InputLayout?
    /// v6.8.5 M9: when set, this capture is ambient listening (AmbientEngine), not a live session (VoiceTurnEngine).
    var ambient: AmbientEngine?
    let ambientTotals = AmbientTotals()
    /// v6.8.6.1 Gate A: when set, this capture is scribe mode (ScribeEngine, Scribe.swift): listen-only meeting capture.
    /// Results become timestamped transcript segments, never turns; barge-in and ambient wake are off. scribeFrames is the
    /// audio clock (analyzer frames delivered), scribeOffsetSec the audio already covered by earlier analyzers (rollover).
    var scribe: ScribeEngine?
    var scribeFrames: Double = 0
    var liveAudioSec: Double = 0   // v6.8.8.1 B9: seconds of audio handed to the live analyzer since its start
    var scribeRate: Double = 16000
    var scribeOffsetSec: Double = 0
    var scribeRollovers = 0
    var scribeStopping = false
    var scribeWarning: DispatchWorkItem?
    var scribeLocale: Locale?
    var soundGate: SoundGate?
    /// v6.8.8.4 A4: the Smart Turn trial's recorder while the trial is on (TurnTrial.swift); nil otherwise (the default).
    var turnTrial: TurnTrialRecorder?
    /// v6.8.8.6 session 3 (Gate C1): the last 8 s for Smart Turn in the close, in memory only (never written; the
    /// recorder's writeClip is not called on it). Present only while Ty's switch is on and the launcher can score.
    var smartRing: TurnTrialRecorder?
    /// v6.8.8.9 s8 (A3): while his switch "listens when the words look unsure" is on, the last 30 s of exactly what the
    /// recognizer hears (16 kHz mono), in memory only; at each turn close the input up to the close is kept for that turn,
    /// one turn at a time (the next close replaces it). Handed to the launcher only when it asks for that turn (`turnClip`),
    /// then dropped; `turnClipDrop` drops it at the reply's end. Never written to disk here.
    var clipRing: TurnTrialRecorder?
    var keptClip: (turnId: String, samples: [Int16])?
    static let clipSeconds = 30
    /* v6.8.8.13 session 1 (A5, D56): one pair of ears. While the phone has her ears the Mac's microphone rests and the phone's sound goes
       to the same recognizer, turn engine and words to expect (InputChoice.swift RemoteEars is every rule; this only opens and
       closes). Main queue only, as the rest of this class. */
    var remoteEars = RemoteEars()
    /// This capture was started for the phone: it has no microphone of the Mac's, and none is asked for.
    var remoteOnly = false
    /// A conversation whose microphone is closed for the phone; its analyzer, turns and chosen microphone stay as they are.
    var localResting = false
    /// Starts under way, before `running` (one stopped while it waited for a microphone may overlap the next): ears taken meanwhile are
    /// given at the end of the start.
    private var starts = 0
    var starting: Bool { starts > 0 }
    var startingScribe = false
    /// The end of the ambient capture that made way for the phone: whatever starts next waits for it.
    var makingWay: Task<Void, Never>?
    var captureTarget: AVAudioFormat?
    /// How ambient listening was last started, to start it the same way when the ears come back.
    var ambientStart: (() async -> Void)?
    private var remoteWatch: DispatchWorkItem?
    private var remoteReturns = 0
    lazy var turns: VoiceTurnEngine = {
        let t = VoiceTurnEngine(now: nowMs, schedule: { ms, body in MainQueueTimer(ms, body) }, emit: { type, fields in emit(type, fields) })
        t.audioClock = { micAudioClockMs?().map { Double($0) / 1000 } }   // v6.8.8.4 A6: her sound on the recognizer's clock
        t.onClose = { [weak self] id, at in self?.turnTrial?.writeClip(turnId: id, at: at); if let r = self?.clipRing { self?.keptClip = (id, r.snapshot()) } }   // s8 (A3)
        t.smartAudio = { [weak self] in self?.smartRing?.snapshot() }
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

    func start(localeId: String, maxSeconds: Int, idleSeconds: Int = Listener.defaultIdleSeconds, ambientWake: [[String]]? = nil, inputUID: String? = nil, voiceProcessing: Bool = false, scribeMode: Bool = false, askedAt: Double? = nil) async {
        let enteredMs = nowMs(), askedAtMs = askedAt ?? enteredMs   // v6.8.8.6 session 6B (C6): the session was asked for
        guard !running else { emit("error", ["code": "already-capturing", "message": "Microphone already captured by this helper"]); return }
        // A5: started while the phone has her ears, a conversation listens to the phone: no microphone, and no permission for one.
        let remote = remoteEars.remoteEarsHeld
        if remote && (scribeMode || ambientWake != nil) { emit("error", ["code": "remote-ears-held", "message": REMOTE_PROBLEMS["remote-ears-held"] ?? ""]); return }
        starts += 1; startingScribe = scribeMode
        defer { starts -= 1; startingScribe = false }
        guard SpeechTranscriber.isAvailable else { emit("error", ["code": "transcriber-unavailable", "message": "SpeechTranscriber is not available on this Mac"]); return }
        if !remote { switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: emit("permission", ["microphone": "granted"])
        case .notDetermined:
            emit("permission", ["microphone": "requested"])
            let ok = await AVCaptureDevice.requestAccess(for: .audio)
            emit("permission", ["microphone": ok ? "granted" : "denied"])
            // v6.8.8 Gate A2 (A2-5): a start that cannot start says why, with a code (the permission event alone was silent).
            if !ok { emit("error", ["code": "microphone-denied", "message": "LocAI Voice is not allowed to use the microphone. Allow it in System Settings › Privacy & Security › Microphone, then start again."]); return }
        default:
            emit("permission", ["microphone": "denied"])
            emit("error", ["code": "microphone-denied", "message": "LocAI Voice is not allowed to use the microphone. Allow it in System Settings › Privacy & Security › Microphone, then start again."]); return
        } }
        let permissionMs = nowMs()
        guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: localeId)) else {
            emit("error", ["code": "locale-unsupported", "message": "\(localeId) is not supported by SpeechTranscriber"]); return
        }
        let installed = await SpeechTranscriber.installedLocales
        guard installed.contains(where: { $0.identifier(.bcp47) == locale.identifier(.bcp47) }) else {
            emit("error", ["code": "locale-not-installed", "message": "\(locale.identifier) speech assets are not installed; LocAI does not download them"]); return
        }
        // v6.8.6.1: scribe mode also asks for per-run audio time ranges (VERIFY on SDK 26.5); live sessions are unchanged.
        let t = makeTranscriber(locale: locale, scribe: scribeMode)
        let a = SpeechAnalyzer(modules: [t])
        guard let target = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [t]) else {
            emit("error", ["code": "no-format", "message": "No analyzer audio format"]); return
        }
        let formatMs = nowMs()
        let (stream, cont) = AsyncStream.makeStream(of: AnalyzerInput.self)
        do { try await a.start(inputSequence: stream) } catch {
            emit("error", ["code": "analyzer-start", "message": "\(error)"]); return
        }
        let analyzerMs = nowMs()
        captureEpoch += 1
        let epoch = captureEpoch
        transcriber = t; analyzer = a; input = cont
        liveAudioSec = 0; micAudioClockMs = { [weak self] in self.map { Int(($0.liveAudioSec * 1000).rounded()) } }   // v6.8.8.1 B9
        scribeLocale = locale; scribeOffsetSec = 0; scribeFrames = 0; scribeRollovers = 0; scribeRate = target.sampleRate > 0 ? target.sampleRate : 16000
        resultsTask = readResults(t, epoch: epoch, offsetSec: 0)
        if !scribeMode { giveVocabulary(to: a, epoch: epoch) }   // v6.8.8.8 s8 (Gate V5): in the background; the start waits on nothing
        captureTarget = target; remoteOnly = remote; localResting = false
        if remote { beginRemoteCapture(target: target, locale: locale, idleSeconds: idleSeconds, askedAtMs: askedAtMs); return }   // A5
        // Owner-Mac round 5 (final corrective): the capture ROUTE is decided before any engine exists (InputChoice.swift
        // resolveCaptureRoute). A preferred microphone that IS macOS's current default input uses the proven default path
        // with no device override; only a non-default preferred microphone is set explicitly, on a fresh engine. The
        // macOS system input setting is never changed.
        let available = audioInputDevices().map { $0.info }
        var route = resolveCaptureRoute(requested: inputUID, available: available, systemDefaultUID: systemDefaultInputUID())
        if route.effective == "unavailable" {
            // Said, never silent: the preference is kept (TAI tries it again at the next start) and this capture uses the
            // system default, reported as a fallback.
            emit("inputFallback", ["requested": inputUID ?? "", "reason": "not-available"])
            route = CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "system-default")
        }
        self.route = route; chosenInputUID = route.preferredUID
        recoveries = 0; reroutes = 0
        withDiag { d in
            d = CaptureDiag(); d.requestedUID = inputUID; d.route = route.effective
            d.askedAtMs = askedAtMs; d.noteStage("helper", nowMs: enteredMs); d.noteStage("permission", nowMs: permissionMs)
            d.noteStage("format", nowMs: formatMs); d.noteStage("analyzer", nowMs: analyzerMs)
        }
        settledClaimed = false; settleCheck?.cancel(); settleCheck = nil
        let graph = openInputGraph(route: route, voiceProcessing: voiceProcessing, target: target)
        if let failure = graph.failure { emit("error", failure); await stop(reason: "error"); return }
        let graphMs = nowMs(); withDiag { $0.noteStage("graph", nowMs: graphMs) }
        let inFormat = engine.inputNode.outputFormat(forBus: 0)
        let actualInput = engineInputUID(engine)
        let inputReport: [String: Any] = ["requested": inputUID ?? NSNull(), "uid": actualInput ?? NSNull(), "name": available.first(where: { $0.uid == actualInput })?.name ?? NSNull(),
                                          "reason": inputUID == nil || inputUID?.isEmpty == true ? "system-default" : route.preferredUID == nil ? "not-available" : "selected",
                                          "route": route.effective, "error": graph.inputError ?? NSNull(), "systemDefault": route.deviceToSet == nil]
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
            // Her last words come back as late as his do: heard within the same window after she stops, they are hers and
            // never wake her (v6.9 S1, A1).
            a.echo = { [weak self] heard in
                guard let speaker = self?.speaker, let end = speaker.lastPlaybackEndedAt,
                      nowMs() - end <= interruptionRecognitionWindowMs else { return false }
                return looksLikeEcho(heard, spoken: speaker.text)
            }
            ambient = a
            soundGate = try? SoundGate(format: inFormat) { [weak a] music, speech in a?.sound(music: music, speech: speech) }
            emit("ambientArmed", ["wakePhrases": tuning.wakePhrases.map { $0.joined(separator: " ") }, "soundGate": soundGate != nil])
        }
        if scribeMode {
            // v6.8.6.1 Gate A: no SoundGate, no ambient engine, no barge-in. The wall clock starts here.
            let s = ScribeEngine(wallStartMs: nowMs(), now: nowMs, schedule: { ms, body in MainQueueTimer(ms, body) }, emit: { [weak self] type, fields in
                emit(type, fields)
                if type == "scribeStopRequested" { let why = fields["reason"] as? String == "cancel" ? "cancel" : "phrase"; Task { @MainActor in await self?.stop(reason: why) } }
            })
            scribe = s; scribeStopping = false
        }
        // Owner-Mac round 2: a chosen Continuity (iPhone) microphone may not be running yet ('stop'); retry while it is
        // still present (InputChoice.swift engineStartRetryDelayMs), then give up with the error as before.
        var attempt = 0
        while true {
            do { try engine.start(); break } catch {
                attempt += 1
                if let waitMs = engineStartRetryDelayMs(attempt: attempt, chosenUID: route.deviceToSet, available: audioInputDevices().map { $0.info }) {
                    emit("inputSettling", ["attempt": attempt, "waitMs": waitMs, "message": "\(error)"])
                    try? await Task.sleep(nanoseconds: UInt64(waitMs) * 1_000_000)
                    if captureEpoch != epoch { return }   // stopped while waiting
                    continue
                }
                emit("error", ["code": "engine-start", "message": "\(error)", "attempts": attempt]); await stop(reason: "error"); return
            }
        }
        startedAt = Date(); settleRestarts = 0
        observeConfiguration(target: target)
        running = true
        DispatchQueue.main.async { [weak self] in if self?.remoteEars.remoteEarsHeld == true { self?.restForRemote() } }   // A5: taken while it was starting
        let startedInput = engineInputUID(engine), engineMs = nowMs()
        withDiag { $0.noteBound("started", startedInput); $0.noteStage("engine", nowMs: engineMs) }
        // "Engine started" is not "streaming": micStreaming follows once real PCM reaches the recognizer (onBuffer).
        emit("micStarted", ["sampleRate": inFormat.sampleRate, "channels": Int(inFormat.channelCount),
                            "analyzerSampleRate": target.sampleRate, "locale": locale.identifier(.bcp47),
                            "interleaved": device.interleaved, "sampleFormat": device.sampleFormat,
                            "analyzerChannels": heard.channels, "analyzerSampleFormat": heard.sampleFormat, "input": inputReport, "voiceProcessing": graph.vpReport, "startAttempts": attempt + 1, "capture": diagnostics(),
                            "settles": true])   // C6: "listening" waits for captureSettled
        // Owner-Mac round 3/5: never a silent session — one recovery on a fresh graph, then the plain "no audio" message.
        watchForSilence(epoch: epoch, target: target)
        // v6.8.8.6 session 5B R1: a conversation never ends on a clock that runs from its start (tai-mxc8s1ad: "timeout"
        // 301 s after mic.started, mid-conversation). A live capture ends only after `idleSeconds` with no speech from him
        // and no reply from her (noteActivity re-arms it). Ambient listening keeps its 30-minute clamp; scribe mode its own cap.
        // The cap of an ambient or scribe capture (the scribe block below reports it); a live capture has none.
        let cap = scribeMode ? ScribeLimits.clamp(maxSeconds) : max(10, min(maxSeconds, 1800))
        if !scribeMode && ambient == nil {
            idleLimitSeconds = Listener.clampIdle(idleSeconds)
            noteActivity()
        } else {
            idleLimitSeconds = nil
            let deadline = DispatchWorkItem { [weak self] in Task { await self?.stop(reason: self?.scribe != nil ? "cap" : "timeout") } }
            captureDeadline = deadline
            DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(cap), execute: deadline)
        }
        if let s = scribe {
            if let at = ScribeLimits.warnAt(cap) {
                let warn = DispatchWorkItem { emit("scribeWarning", ["kind": "cap-approaching", "remainingSec": ScribeLimits.warnBeforeSeconds, "capSec": cap]) }
                scribeWarning = warn
                DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(at), execute: warn)
            }
            emit("scribeStarted", ["wallStart": s.wallStartMs, "capSec": cap, "locale": locale.identifier(.bcp47), "input": inputReport])
        }
    }

    func makeTranscriber(locale: Locale, scribe: Bool) -> SpeechTranscriber {
        // v6.8.8.1 B9 (F11): live captures ask for each word's audio range too, so a final says where speech began.
        SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults], attributeOptions: speechAttributeOptions())
    }

    /// One analyzer's results. Scribe results carry the audio already covered by earlier analyzers (offsetSec), so segment
    /// times and numbering stay continuous across a rollover.
    func readResults(_ t: SpeechTranscriber, epoch: Int, offsetSec: Double) -> Task<Void, Never> {
        Task { [weak self] in
            do {
                for try await r in t.results {
                    self?.withDiag { $0.recognizerResults += 1 }   // round 4: how many results the recognizer produced
                    let text = String(r.text.characters)
                    let (start, end) = audioRangeSeconds(r)
                    let least = r.isFinal ? leastConfidence(r) : nil   // s8 (A4)
                    DispatchQueue.main.async {
                        guard let self, self.captureEpoch == epoch, self.running || self.scribeStopping else { return }
                        if let s = self.scribe { s.result(text: text, isFinal: r.isFinal, audioStart: start.map { $0 + offsetSec }, audioEnd: end.map { $0 + offsetSec }) }   // scribe: segments, never turns
                        else if let a = self.ambient { a.result(text: text, isFinal: r.isFinal, audioStart: start, audioEnd: end) }   // ambient: only addressed words leave
                        else {
                            self.turns.result(text: text, isFinal: r.isFinal, audioStart: start, audioEnd: end); self.noteActivity()   // R1: he spoke
                            // v6.8.8.9 s8 (A4): the transcriber's least confidence for a final result's words (a number only, no words).
                            if let least, least.isFinite { emit("wordsConfidence", ["confidence": (least * 1000).rounded() / 1000]) }
                            // C6: where his first recognised word began, against the last capture restart (the voice log).
                            if let start, text.contains(where: { !$0.isWhitespace }) {
                                var first = false; let ms = Int((start * 1000).rounded())
                                self.withDiag { first = $0.noteFirstWord(audioMs: ms) }
                                if first { self.turns.noteCaptureTiming(self.captureTiming()) }
                            }
                        }
                    }
                }
            } catch {
                guard let self, self.captureEpoch == epoch else { return }
                if await self.rollOverScribeAnalyzer(epoch: epoch, why: "recognizer-restarted") { return }
                emit("error", ["code": "results", "message": "\(error)"])
                await self.stop(reason: "error")
            }
        }
    }

    /// v6.8.6.1 Gate A (VERIFY): a long scribe session whose recognizer fails is rolled over to a fresh analyzer without
    /// dropping audio: the new analyzer's stream takes the next buffer, the clock and numbering continue, and the gap is an
    /// interruption segment. Bounded (3 per session). Live and ambient captures never roll over.
    @MainActor func rollOverScribeAnalyzer(epoch: Int, why: String) async -> Bool {
        guard let s = scribe, running, !scribeStopping, captureEpoch == epoch, scribeRollovers < 3, let locale = scribeLocale else { return false }
        scribeRollovers += 1
        let t = makeTranscriber(locale: locale, scribe: true)
        let a = SpeechAnalyzer(modules: [t])
        let (stream, cont) = AsyncStream.makeStream(of: AnalyzerInput.self)
        do { try await a.start(inputSequence: stream) } catch { return false }
        let offset = scribeFrames / scribeRate
        s.interruption(reason: "rollover", atSec: offset)
        let old = input
        input = cont; analyzer = a; transcriber = t; scribeOffsetSec = offset   // the next buffer goes to the new analyzer
        old?.finish()
        resultsTask = readResults(t, epoch: epoch, offsetSec: offset)
        emit("scribeRollover", ["atSec": Int(offset), "count": scribeRollovers, "why": why])
        return true
    }

    struct InputGraph { var failure: [String: Any]? = nil; var inputError: String? = nil; var vpReport: [String: Any] = [:] }

    /// Owner-Mac round 5: one capture graph for a resolved route, on a FRESH engine. An explicit device is set before
    /// anything reads the node, its binding is checked, and the node's rate is aligned to the hardware and validated
    /// (an input node cannot resample: a stale rate meant a tap that never fired). Then the tap goes on with format
    /// nil. A failure is typed and explained; nothing here claims audio is flowing.
    func openInputGraph(route: CaptureRoute, voiceProcessing: Bool, target: AVAudioFormat) -> InputGraph {
        engine = AVAudioEngine()
        converter = nil; tapActive = false; streamingClaimed = false; yieldedBuffers = 0; formatChanges = 0
        // A2-4: every graph settles its recognizer channel again; re-picks are bounded per capture, not per graph.
        converterChannel = -1
        if channelPickerEpoch != captureEpoch { channelPicker = RecognizerChannelPicker(); channelPickerEpoch = captureEpoch } else { channelPicker.newGraph() }
        var g = InputGraph()
        let fail = { (code: String, message: String) -> InputGraph in
            InputGraph(failure: ["code": code, "message": message, "route": route.effective, "capture": self.diagnostics()], inputError: g.inputError, vpReport: g.vpReport)
        }
        if let uid = route.deviceToSet {
            g.inputError = selectEngineInput(engine, uid: uid)
            let bound = engineInputUID(engine)
            withDiag { $0.noteBound("selected", bound) }
            if g.inputError != nil || bound != uid {
                return fail("input-not-bound", "LocAI could not switch its capture to the chosen microphone (\(g.inputError ?? "macOS kept another device")). Choose System default, or make it your Mac's input in System Settings → Sound, then start again.")
            }
        } else {
            let bound = engineInputUID(engine)
            withDiag { $0.noteBound("selected", bound) }
        }
        // Echo-cancellation test (Gate E): after the device, before formats are read (voice processing may change them).
        // v6.8.8 Gate A2 (A2-5): decided from the route before the engine is touched (InputChoice.swift voiceProcessingPlan).
        // Apple's voice processing listens through the Mac's input, so with a mic chosen by name that is not the Mac's
        // input it is never turned on (never on-then-off on one engine) and the report carries notEnabledReason.
        let vpPlan = voiceProcessingPlan(route: route, requested: voiceProcessing)
        var vpError: String? = nil
        if vpPlan.turnOn {
            vpError = setVoiceProcessing(engine, true)
            // Gate A (item 1): which input the engine reports once voice processing is on (Apple's own device, by design).
            let vpBound = engineInputUID(engine); withDiag { $0.noteBound("voice-processing", vpBound) }
        }
        voiceProcessingOn = vpPlan.turnOn && vpError == nil
        // v6.8.8 close (F12): with voice processing on, her generated speech plays on this engine (the listening route), so
        // its output path is made before the engine starts: AVAudioEngine connects nodes on a running engine only upstream
        // of a mixer, and reading mainMixerNode makes the main mixer and connects it to the output node.
        if voiceProcessingOn { _ = engine.mainMixerNode }
        g.vpReport = voiceProcessingReport(requested: voiceProcessing, enabled: voiceProcessingOn, notEnabledReason: vpPlan.notEnabledReason, error: vpError)
        let vpNow = voiceProcessingOn, vpReason = vpPlan.notEnabledReason
        // As this graph really runs it; the capture's reason code survives a recovery graph (which passes the on/off state).
        withDiag { d in d.voiceProcessing = vpNow; d.voiceProcessingNotEnabledReason = vpNow ? nil : (vpReason ?? d.voiceProcessingNotEnabledReason) }
        let node = engine.inputNode
        if route.deviceToSet != nil && !voiceProcessingOn {
            let hw = node.inputFormat(forBus: 0), out = node.outputFormat(forBus: 0)
            switch inputFormatDecision(hwRate: hw.sampleRate, hwChannels: Int(hw.channelCount), nodeRate: out.sampleRate, nodeChannels: Int(out.channelCount)) {
            case "align-rate": if let e = alignInputClientRate(engine) { g.inputError = e }
            case "no-hardware-format": return fail("input-format-unsupported", "The chosen microphone reports no usable audio format, so LocAI cannot listen to it. Choose another microphone or System default.")
            default: break
            }
        }
        // Prepare FIRST (round 4), then read the hardware and node formats the tap will really get.
        engine.prepare()
        let hwFormat = node.inputFormat(forBus: 0), inFormat = node.outputFormat(forBus: 0)
        let preparedInput = engineInputUID(engine)
        withDiag { d in
            d.noteBound("prepared", preparedInput)
            d.noteFormats(hwRate: hwFormat.sampleRate, hwChannels: Int(hwFormat.channelCount), nodeRate: inFormat.sampleRate, nodeChannels: Int(inFormat.channelCount))
        }
        if route.deviceToSet != nil && !voiceProcessingOn
            && !inputFormatValid(hwRate: hwFormat.sampleRate, hwChannels: Int(hwFormat.channelCount), nodeRate: inFormat.sampleRate, nodeChannels: Int(inFormat.channelCount)) {
            return fail("input-format-unsupported", "The chosen microphone runs at \(Int(hwFormat.sampleRate)) Hz but LocAI's input stayed at \(Int(inFormat.sampleRate)) Hz, so it would hear nothing. Choose System default, or make this microphone your Mac's input in System Settings → Sound, then start again.")
        }
        // format: nil — the tap always delivers the node's current output format; the converter is built from the
        // tap's first actual buffer (onBuffer).
        tapActive = true
        node.installTap(onBus: 0, bufferSize: 4096, format: nil) { [weak self] buffer, _ in self?.onBuffer(buffer, target: target) }
        return g
    }

    /// v6.8.8 close (F12): before this capture's engine stops or is replaced, her sentence playing on it ends (Speaker
    /// listeningEngineEnding; counted in the capture record as playbackEndedByCapture). Main queue only.
    func endPlaybackOnEngine() {
        if speaker?.listeningEngineEnding(engine) == true { withDiag { $0.playbackEndedByCapture += 1 } }
    }

    /// Owner-Mac round 5: tear the input graph down and open a fresh one for the SAME preferred microphone, re-resolved
    /// now (if it has become macOS's default, the proven default path). Never another physical microphone; the analyzer,
    /// turn engine and session stay as they are. Bounded by the callers (silence: once; re-route: MAX_REROUTES).
    func reopenInput(target: AVAudioFormat, why: String) -> Bool {
        if let o = configObserver { NotificationCenter.default.removeObserver(o); configObserver = nil }
        endPlaybackOnEngine()   // F12: her sentence on the old engine ends before it stops
        tapActive = false
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        let next = resolveCaptureRoute(requested: route.preferredUID, available: audioInputDevices().map { $0.info }, systemDefaultUID: systemDefaultInputUID())
        // v6.8.8 Gate A2 (A2-5): a failed reopen keeps its reason (it used to return false and drop openInputGraph's failure).
        reopenFailure = nil
        if next.effective == "unavailable" {
            reopenFailure = ["code": "input-not-available", "message": "The chosen microphone is no longer available, so LocAI stopped listening. Choose another microphone or System default, then start again.", "route": next.effective, "capture": diagnostics()]
        }
        guard next.effective != "unavailable" else { return false }
        route = next
        withDiag { $0.route = next.effective }
        let g = openInputGraph(route: next, voiceProcessing: voiceProcessingOn, target: target)
        if let failure = g.failure { reopenFailure = failure; return false }
        do { try engine.start() } catch {
            reopenFailure = ["code": "engine-start", "message": "LocAI could not restart the microphone (\(error)). Start again, or choose System default.", "route": next.effective, "capture": diagnostics()]
            return false
        }
        startedAt = Date(); settleRestarts = 0
        observeConfiguration(target: target)
        let bound = engineInputUID(engine), audioMs = Int((liveAudioSec * 1000).rounded()), t = nowMs()
        withDiag { $0.noteBound("reopened-\(why)", bound); $0.noteRestart(nowMs: t, audioMs: audioMs) }   // C6
        emit("inputRecovered", ["why": why, "route": next.effective])
        return true
    }

    /// One configuration-change observer at a time, registered once the engine runs (round 2).
    func observeConfiguration(target: AVAudioFormat) {
        if let old = configObserver { NotificationCenter.default.removeObserver(old) }
        configObserver = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            guard let self else { return }
            // A5 (D56): while the phone has her ears the Mac's microphone rests: an iPhone that goes away as the Mac's microphone
            // is not lost, and no other microphone is opened in its place. The chosen one is opened again when the ears come back.
            if self.remoteEars.remoteEarsHeld || self.localResting {
                let inputs = audioInputDevices().map { $0.info }
                let action = configurationChangeAction(chosenUID: self.chosenInputUID, available: inputs, msSinceStart: 0, restartsSoFar: 0, remoteEarsHeld: true)
                emit("remoteResting", ["action": action, "present": !chosenInputLost(chosenUID: self.chosenInputUID, available: inputs)])
                return
            }
            // F12: macOS stopped the engine for the new audio setup; her sentence on it cannot finish there.
            if !self.engine.isRunning { self.endPlaybackOnEngine() }
            let boundNow = engineInputUID(self.engine)
            self.withDiag { d in d.configChanges += 1; d.noteBound("config-\(d.configChanges)", boundNow) }
            // Round 5: a default-matched route stops capturing the preferred microphone when macOS moves its default
            // elsewhere; re-route to the SAME microphone (bounded), never follow the new default.
            if routeNeedsReroute(self.route, systemDefaultUID: systemDefaultInputUID()), self.reroutes < MAX_REROUTES {
                self.reroutes += 1; self.withDiag { $0.reroutes += 1 }
                if self.reopenInput(target: target, why: "default-moved") { return }
            }
            let action = configurationChangeAction(chosenUID: self.chosenInputUID, available: audioInputDevices().map { $0.info },
                                                   msSinceStart: Int(Date().timeIntervalSince(self.startedAt) * 1000), restartsSoFar: self.settleRestarts)
            // v6.8.8 Gate A2 (A2-5): a settle restart that fails says why (an error event with code and message) before the stop.
            var restartFailure: [String: Any]? = nil
            if action == "restart" {
                self.settleRestarts += 1
                // An explicit route gets a fresh, validated graph (round 5); the default route re-taps in place
                // (round 4, InputChoice.swift settleRestartPlan) with format nil and a converter from the next buffer.
                if self.route.deviceToSet != nil {
                    if self.reopenInput(target: target, why: "settle") { return }
                    restartFailure = self.reopenFailure ?? ["code": "input-restart-failed", "message": "LocAI could not restart the microphone after macOS changed its audio setup. Start again, or choose System default."]
                } else {
                    let node = self.engine.inputNode
                    var started = false, startError: String? = nil, hw = node.inputFormat(forBus: 0), out = node.outputFormat(forBus: 0)
                    for step in settleRestartPlan(chosenUID: nil, boundUID: boundNow) {
                        switch step {
                        case "removeTap": node.removeTap(onBus: 0)
                        case "prepare": self.engine.prepare()
                        case "readFormats": hw = node.inputFormat(forBus: 0); out = node.outputFormat(forBus: 0)
                        case "resetConverter": self.converter = nil
                        case "installTapNilFormat": node.installTap(onBus: 0, bufferSize: 4096, format: nil) { [weak self] buffer, _ in self?.onBuffer(buffer, target: target) }
                        case "start": do { try self.engine.start(); started = true } catch { startError = "\(error)" }
                        default: break
                        }
                    }
                    let boundAfter = engineInputUID(self.engine)
                    self.withDiag { d in
                        d.noteBound("restarted-\(d.configChanges)", boundAfter)
                        d.noteFormats(hwRate: hw.sampleRate, hwChannels: Int(hw.channelCount), nodeRate: out.sampleRate, nodeChannels: Int(out.channelCount))
                    }
                    if started {
                        let audioMs = Int((self.liveAudioSec * 1000).rounded()), t = nowMs()
                        self.withDiag { $0.noteRestart(nowMs: t, audioMs: audioMs) }   // C6
                        emit("inputSettled", ["restarts": self.settleRestarts, "boundUID": boundAfter ?? NSNull(), "chosenUID": self.chosenInputUID ?? NSNull(),
                                              "hwInputFormat": ["sampleRate": hw.sampleRate, "channels": Int(hw.channelCount)],
                                              "nodeOutputFormat": ["sampleRate": out.sampleRate, "channels": Int(out.channelCount)]]); return
                    }
                    restartFailure = ["code": "engine-start", "message": "LocAI could not restart the microphone after macOS changed its audio setup (\(startError ?? "it did not start")). Start again, or choose System default.",
                                      "route": self.route.effective, "capture": self.diagnostics()]
                }
            }
            // v6.8.6 Gate E: say whether the owner's chosen microphone is the one that went away (LocAI falls back once).
            if action == "input-lost", let chosen = self.chosenInputUID { emit("inputLost", ["uid": chosen]) }
            // v6.8.6.1: scribing survives a lost microphone. The v6.8.6 fallback rule (the system default, said once) is
            // applied in place, the gap is a timed interruption segment, and the meeting goes on.
            if let s = self.scribe {
                s.interruption(reason: "device-lost", atSec: self.scribeFrames / self.scribeRate)
                let preferred = self.route.preferredUID
                self.route = CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "system-default")
                if self.reopenInput(target: target, why: "scribe-device-lost") {
                    emit("scribeInterrupted", ["reason": "device-lost", "recovered": true, "fallback": preferred != nil ? "system-default" : NSNull()]); return
                }
                emit("scribeInterrupted", ["reason": "device-lost", "recovered": false])
            }
            if let failure = restartFailure { emit("error", failure) }   // the same event start failures use (code, message)
            emit("deviceChanged", [:])
            Task { await self.stop(reason: "device-lost") }
        }
    }

    /// Owner-Mac round 3/5: 5 s after a (re)start with no audio at the recognizer, one recovery on a fresh graph for the
    /// same preferred microphone; if that also stays silent, the plain "no audio" message. Never a loop.
    func watchForSilence(epoch: Int, target: AVAudioFormat) {
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(5)) { [weak self] in
            guard let self, self.running, self.captureEpoch == epoch, self.yieldedBuffers == 0, !self.localResting else { return }   // A5: a resting microphone is meant to be silent
            if silentInputAction(recoveriesUsed: self.recoveries) == "recover" {
                self.recoveries += 1; self.withDiag { $0.recoveries += 1 }
                if self.reopenInput(target: target, why: "silent") { self.watchForSilence(epoch: epoch, target: target); return }
            }
            self.withDiag { $0.inputSilentFired = true }
            emit("error", ["code": "input-silent", "message": "The microphone is connected but LocAI received no audio from it. Choose another microphone or System default, then start again.",
                           "route": self.route.effective, "recoveries": self.recoveries, "formatChanges": self.formatChanges, "settleRestarts": self.settleRestarts, "capture": self.diagnostics()])
        }
    }

    // ── v6.8.8.13 session 1 (A5, D56): one pair of ears ──
    /// The phone takes her ears. A conversation's microphone closes and everything else of it stays; ambient listening stops until they
    /// come back. The Mac's own input is never touched, and which microphone he chose is kept.
    func holdForRemote(reason: String) -> [String: Any] {
        let newly = !remoteEars.remoteEarsHeld
        remoteEars.hold(reason: reason, macWas: ambient != nil ? .ambient : running || starting ? .conversation : .idle, nowMs: nowMs())
        if newly { remoteReturns += 1; restForRemote(); armRemoteWatch() }
        let facts = remoteEars.facts(nowMs: nowMs())
        if newly { emit("remoteEars", facts) }
        return facts
    }
    func restForRemote() {
        if ambient != nil { remoteEars.macIs(.ambient); makingWay = Task { @MainActor in await self.stop(reason: "remote-ears") }; return }
        guard running, scribe == nil, !remoteOnly, !localResting else { return }
        remoteEars.macIs(.conversation)
        localResting = true
        endPlaybackOnEngine()
        tapActive = false
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        converter = nil; converterChannel = -1
    }
    /// The ears go back to the Mac, as they were: at once when asked, or after REMOTE_EARS_TIMEOUT_MS with no sign of the phone.
    func releaseFromRemote(cause: String) -> [String: Any] {
        let at = nowMs()
        var facts = remoteEars.facts(nowMs: at)
        let next = remoteEars.release(captureRunning: running)
        facts["held"] = false; facts["next"] = next
        guard next != "not-held" else { return facts }
        remoteWatch?.cancel(); remoteWatch = nil
        remoteReturns += 1
        facts["cause"] = cause
        emit("remoteEars", facts)
        switch next {
        case "resume": openAfterRemote(releasedAt: at, turn: remoteReturns, first: true)
        case "stop": Task { @MainActor in await self.stop(reason: "remote-ears-released") }
        case "restart-ambient":
            let again = ambientStart, before = makingWay
            Task { @MainActor in
                await before?.value
                if self.running { await self.stop(reason: "remote-ears-released") }
                await again?()
            }
        default: break
        }
        return facts
    }
    /// The conversation's own microphone again: the one he chose, on a fresh graph (reopenInput). An iPhone may take seconds to be the
    /// Mac's microphone again, so it is tried for a while before the rule for a lost microphone applies.
    private func openAfterRemote(releasedAt: Double, turn: Int, first: Bool) {
        guard running, localResting, remoteReturns == turn, let target = captureTarget else { return }
        // A Mac mini whose only microphone is his iPhone has none until it is back: nothing is opened on no device.
        let present = inputPresent(preferredUID: route.preferredUID, available: audioInputDevices().map { $0.info })
        if !present { reopenFailure = ["code": "input-not-available", "message": "The microphone is not available, so LocAI stopped listening. Choose another microphone or System default, then start again.", "route": route.effective, "capture": diagnostics()] }
        let opened = present && reopenInput(target: target, why: "remote-ears-released"), epoch = captureEpoch
        switch remoteReturnAction(msSinceRelease: Int(nowMs() - releasedAt), opened: opened) {
        case "listening":
            localResting = false
            emit("remoteEarsReturned", ["afterMs": Int(nowMs() - releasedAt), "route": route.effective])
            watchForSilence(epoch: epoch, target: target)
        case "retry":
            if first { emit("remoteEarsWaiting", ["uid": route.preferredUID ?? NSNull(), "forMs": REMOTE_RETURN_GRACE_MS]) }
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(REMOTE_RETURN_RETRY_MS)) { [weak self] in
                guard let self, self.captureEpoch == epoch else { return }
                self.openAfterRemote(releasedAt: releasedAt, turn: turn, first: false)
            }
        default:
            localResting = false
            if let chosen = chosenInputUID { emit("inputLost", ["uid": chosen]) }
            if let failure = reopenFailure { emit("error", failure) }
            emit("deviceChanged", [:])
            Task { await self.stop(reason: "device-lost") }
        }
    }
    /// The dead-line watch: it looks again when the ears could first go back, and gives them back if nothing has come since.
    private func armRemoteWatch() {
        remoteWatch?.cancel(); remoteWatch = nil
        guard let ms = remoteEars.msUntilRelease(nowMs: nowMs()) else { return }
        let w = DispatchWorkItem { [weak self] in
            guard let self, let left = self.remoteEars.msUntilRelease(nowMs: nowMs()) else { return }
            if left == 0 { _ = self.releaseFromRemote(cause: "timeout") } else { self.armRemoteWatch() }
        }
        remoteWatch = w
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(max(50, ms)), execute: w)
    }
    /// A capture that hears the phone only: the recognizer, his words to expect and the turn engine as in any conversation; no engine, no
    /// tap and no microphone.
    func beginRemoteCapture(target: AVAudioFormat, locale: Locale, idleSeconds: Int, askedAtMs: Double) {
        route = CaptureRoute(preferredUID: nil, deviceToSet: nil, effective: "remote"); chosenInputUID = nil
        recoveries = 0; reroutes = 0; voiceProcessingOn = false; tapActive = false
        converter = nil; converterChannel = -1; streamingClaimed = false; yieldedBuffers = 0; formatChanges = 0
        channelPicker = RecognizerChannelPicker(); channelPickerEpoch = captureEpoch
        withDiag { d in d = CaptureDiag(); d.route = "remote"; d.askedAtMs = askedAtMs }
        settledClaimed = false; settleCheck?.cancel(); settleCheck = nil
        let device = InputLayout(sampleRate: Double(REMOTE_AUDIO_RATE), channels: REMOTE_AUDIO_CHANNELS, interleaved: false, sampleFormat: "int16"), heard = layout(target)
        turns.newTurn(); turns.resetCounters()
        deviceLayout = device; analyzerLayout = heard
        turns.noteCapture(device: device, analyzer: heard)
        startedAt = Date(); settleRestarts = 0
        running = true
        emit("micStarted", ["sampleRate": device.sampleRate, "channels": device.channels, "analyzerSampleRate": target.sampleRate, "locale": locale.identifier(.bcp47),
                            "interleaved": device.interleaved, "sampleFormat": device.sampleFormat, "analyzerChannels": heard.channels, "analyzerSampleFormat": heard.sampleFormat,
                            "input": ["requested": NSNull(), "uid": NSNull(), "name": NSNull(), "reason": "remote", "route": "remote", "error": NSNull(), "systemDefault": false] as [String: Any],
                            "voiceProcessing": voiceProcessingReport(requested: false, enabled: false, notEnabledReason: nil, error: nil), "startAttempts": 1, "capture": diagnostics(), "settles": true, "remote": true])
        DispatchQueue.main.async { [weak self] in
            guard let self, self.remoteOnly else { return }
            // Given back while it was starting: there is nobody to hear.
            if !self.remoteEars.remoteEarsHeld { Task { @MainActor in await self.stop(reason: "remote-ears-released") }; return }
            self.idleLimitSeconds = Listener.clampIdle(idleSeconds); self.noteActivity()
        }
    }
    func startRemoteAudio(sampleRate: Double, channels: Int) -> String? {
        guard running, captureTarget != nil else { return "recognizer-not-ready" }
        return remoteEars.startAudio(sampleRate: sampleRate, channels: channels, nowMs: nowMs())
    }
    /// One piece of the phone's sound: 16 kHz mono 16-bit, straight into the recognizer's own path (onBuffer), a tenth of a second at a
    /// time as a microphone gives it. In memory only, never written.
    func remoteAudio(seq: Int, pcm: Data) -> String? {
        guard running, let target = captureTarget else { return remoteEars.remoteEarsHeld ? "not-started" : "not-held" }
        if let why = remoteEars.chunk(seq: seq, bytes: pcm.count, nowMs: nowMs()) { return why }
        let step = REMOTE_AUDIO_RATE / 10 * 2
        var at = pcm.startIndex
        while at < pcm.endIndex {
            let end = min(at + step, pcm.endIndex)
            if let b = Listener.remoteBuffer(pcm.subdata(in: at..<end)) { onBuffer(b, target: target, remote: true) }
            at = end
        }
        emit("remoteAudioAck", ["kind": "remoteAudioAck", "seq": seq])
        return nil
    }
    func endRemoteAudio() -> String? {
        if let why = remoteEars.endAudio(nowMs: nowMs()) { return why }
        feedSilence(ms: REMOTE_AUDIO_TAIL_MS)
        return nil
    }
    static func remoteBuffer(_ pcm: Data) -> AVAudioPCMBuffer? {
        let frames = pcm.count / 2
        guard frames > 0, let f = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: Double(REMOTE_AUDIO_RATE), channels: AVAudioChannelCount(REMOTE_AUDIO_CHANNELS), interleaved: false),
              let b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(frames)), let out = b.int16ChannelData?[0] else { return nil }
        pcm.withUnsafeBytes { (raw: UnsafeRawBufferPointer) in
            for i in 0..<frames { out[i] = Int16(littleEndian: raw.loadUnaligned(fromByteOffset: i * 2, as: Int16.self)) }
        }
        b.frameLength = AVAudioFrameCount(frames)
        return b
    }
    /// Silence straight to the recognizer, on its audio clock (never measured as his level): it gives a sentence's last words only once
    /// more sound comes, and the phone sends none after he is done.
    private func feedSilence(ms: Int) {
        guard running, let target = captureTarget, target.sampleRate > 0 else { return }
        let frames = AVAudioFrameCount(target.sampleRate * Double(ms) / 1000)
        guard let b = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: frames) else { return }
        b.frameLength = frames
        for part in UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList) { if let d = part.mData { memset(d, 0, Int(part.mDataByteSize)) } }
        input?.yield(AnalyzerInput(buffer: b))
        liveAudioSec += Double(frames) / target.sampleRate
    }

    func onBuffer(_ buffer: AVAudioPCMBuffer, target: AVAudioFormat, remote: Bool = false) {
        // v6.8.5 voice closure: every device channel is measured (DC removed, any layout) for diagnostics only…
        let device = levels(of: buffer)
        let durationMs = buffer.format.sampleRate > 0 ? Double(buffer.frameLength) / buffer.format.sampleRate * 1000 : nil
        if buffer.floatChannelData != nil { soundGate?.analyze(buffer) }   // ambient sound classifier: unchanged input
        let rawPeak = Double(device.map { $0.peak }.max() ?? 0), rawRms = Double(device.map { $0.rms }.max() ?? 0)
        let chPeaks = device.map { Double($0.peak) }, chRms = device.map { Double($0.rms) }   // ≤ 8 scalars, no extra pass
        // v6.8.8 Gate A2 (A2-4): the one tap channel that feeds the recognizer, from these same levels (InputChoice.swift).
        let bufferChannels = Int(buffer.format.channelCount)
        let fedChannel = channelPicker.note(channels: bufferChannels, rms: chRms)
        let fedPick = channelPicker.pick, fedRepicks = channelPicker.repicks
        withDiag { d in
            d.noteTapBuffer(rate: buffer.format.sampleRate, channels: bufferChannels, peak: rawPeak, rms: rawRms)
            d.noteTapChannels(rate: buffer.format.sampleRate, channels: bufferChannels, peaks: chPeaks, rms: chRms)
            d.noteRecognizerChannel(fedChannel, pick: fedPick, repicks: fedRepicks)
        }
        guard remote || tapActive else { return }   // A5: only the holder's sound goes further
        // Owner-Mac round 4: the converter comes from the tap's actual buffer format: built on the first buffer, and after
        // a reset (settle restart). The comparison stays only as a cheap guard. A2-4: it is rebuilt when the pick changes.
        let converter: AVAudioConverter
        if let existing = self.converter, existing.inputFormat == buffer.format, converterChannel == fedChannel { converter = existing }
        else {
            guard buffer.format.sampleRate > 0, let built = AVAudioConverter(from: buffer.format, to: target) else {
                withDiag { $0.noteConverterError("No converter from \(buffer.format.sampleRate) Hz × \(buffer.format.channelCount) to the analyzer format") }; return
            }
            // v6.8.8 Gate A2 (A2-4): LocAI always sets the channel map; the converter never chooses. Left to itself it
            // mapped no channel ([-1]) for a discrete layout of more than two channels and the recognizer heard silence.
            built.channelMap = recognizerChannelMap(inputChannels: bufferChannels, outputChannels: Int(target.channelCount), channel: fedChannel).map { NSNumber(value: $0) }
            converterChannel = fedChannel
            if let previous = self.converter, previous.inputFormat != buffer.format {
                formatChanges += 1
                let rate = buffer.format.sampleRate, ch = Int(buffer.format.channelCount)
                DispatchQueue.main.async { emit("inputFormatChanged", ["sampleRate": rate, "channels": ch]) }
            }
            converter = built; self.converter = built
            // Gate A item 1: the converter exactly as built (formats, the input's channel layout tag, channelMap, downmix).
            let inL = layout(built.inputFormat), outL = layout(built.outputFormat)
            let inDiag = ConverterFormatDiag(sampleRate: inL.sampleRate, channels: inL.channels, interleaved: inL.interleaved, sampleFormat: inL.sampleFormat)
            let outDiag = ConverterFormatDiag(sampleRate: outL.sampleRate, channels: outL.channels, interleaved: outL.interleaved, sampleFormat: outL.sampleFormat)
            let tag = built.inputFormat.channelLayout.map { Int($0.layoutTag) } ?? 0
            let map = built.channelMap.map { $0.intValue }, downmix = built.downmix
            withDiag { $0.noteConverterBuilt(input: inDiag, output: outDiag, inputLayoutTag: tag, channelMap: map, downmix: downmix) }
        }
        let ratio = target.sampleRate / buffer.format.sampleRate
        guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 32) else { return }
        var supplied = false, err: NSError?
        let convertStatus = converter.convert(to: out, error: &err) { _, status in
            if supplied { status.pointee = .noDataNow; return nil }
            supplied = true; status.pointee = .haveData; return buffer
        }
        let statusRaw = convertStatus.rawValue
        if let err { withDiag { d in d.noteConvertStatus(statusRaw); d.noteConverterError(err.localizedDescription) }; return }
        // …and the barge-in gate measures the very buffer handed to SpeechAnalyzer, so the gate and the recognizer hear
        // one signal (before this, the gate read channel 0 of the device buffer). Gate A item 1: the same levels also
        // go to the capture record (converted level, zero-frame outputs, silent output while the input moves).
        let outLevels = out.frameLength > 0 ? levels(of: out) : []
        let outPeak = Double(outLevels.map { $0.peak }.max() ?? 0), outRms = Double(outLevels.map { $0.rms }.max() ?? 0)
        let outFrameCount = Int(out.frameLength)
        withDiag { d in d.noteConvertStatus(statusRaw); d.noteConverted(frames: outFrameCount, peak: outPeak, rms: outRms, inputRms: rawRms) }
        guard out.frameLength > 0 else { return }
        // v6.8.8.4 A4: the trial keeps the last eight seconds of exactly what the recognizer hears (16 kHz mono only).
        if let trial = turnTrial, Int(out.format.sampleRate) == trial.rate, out.format.channelCount == 1 {
            let n = Int(out.frameLength)
            if let p = out.int16ChannelData?[0] { trial.append(int16: p, count: n) } else if let p = out.floatChannelData?[0] { trial.append(float: p, count: n) }
        }
        if let ring = clipRing, Int(out.format.sampleRate) == ring.rate, out.format.channelCount == 1 {   // s8 (A3): the same input
            let n = Int(out.frameLength)
            if let p = out.int16ChannelData?[0] { ring.append(int16: p, count: n) } else if let p = out.floatChannelData?[0] { ring.append(float: p, count: n) }
        }
        if let ring = smartRing, Int(out.format.sampleRate) == ring.rate, out.format.channelCount == 1 {   // Gate C1: the same input
            let n = Int(out.frameLength)
            if let p = out.int16ChannelData?[0] { ring.append(int16: p, count: n) } else if let p = out.floatChannelData?[0] { ring.append(float: p, count: n) }
        }
        let heard = combinedLevel(outLevels)
        let channels = device.map { $0.rms }, dc = device.map { $0.dc }
        let outFrames = Double(out.frameLength), outRate = out.format.sampleRate
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            if outRate > 0 { self.liveAudioSec += outFrames / outRate }   // v6.8.8.1 B9: the analyzer's audio clock
            if let s = self.scribe {   // v6.8.6.1: scribe keeps the audio clock and gap levels; no barge-in energy
                self.scribeFrames += outFrames
                s.level(milli: Double(heard) * 1000, atSec: self.scribeFrames / self.scribeRate)
            } else if self.ambient == nil { self.turns.energy(heard, durationMs: durationMs, channels: channels, channelDc: dc) }
        }
        input?.yield(AnalyzerInput(buffer: out))
        yieldedBuffers += 1
        let frames = Int(out.frameLength)
        let yieldMs = nowMs()
        withDiag { $0.noteYield(frames: frames, nowMs: yieldMs) }
        // Round 5: "streaming" only now — real PCM reached the recognizer — once per graph.
        if !streamingClaimed {
            streamingClaimed = true
            let routeNow = route.effective
            DispatchQueue.main.async { [weak self] in emit("micStreaming", ["route": routeNow]); self?.armSettled() }
        }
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
        // v6.8.8 close (F12): her sentence on this engine ends before the engine stops (stop may run off the main queue).
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in DispatchQueue.main.async { self.endPlaybackOnEngine(); c.resume() } }
        if let s = scribe {
            guard !scribeStopping else { return }
            scribeStopping = true
            scribeWarning?.cancel(); scribeWarning = nil
            if reason != "cancel" {
                // Let the recognizer finish the words already heard, so the last sentence before "that's a wrap" is kept.
                tapActive = false
                engine.inputNode.removeTap(onBus: 0)
                engine.stop()
                input?.finish(); input = nil; micAudioClockMs = nil
                if let a = analyzer { try? await a.finalizeAndFinishThroughEndOfInput() }
                await resultsTask?.value
                await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in DispatchQueue.main.async { c.resume() } }
            }
            var done = s.finish(atSec: scribeFrames / scribeRate)
            done["reason"] = reason; done["discarded"] = reason == "cancel"
            emit("scribeStopped", done)
        }
        running = false; captureEpoch += 1
        diagnosticsEnabled = false
        captureDeadline?.cancel(); settleCheck?.cancel(); settleCheck = nil; idleDeadline?.cancel(); idleDeadline = nil; idleLimitSeconds = nil; turns.reset()
        ambient?.reset(); soundGate?.stop(); soundGate = nil
        tapActive = false   // round 4: no converter is rebuilt for a capture that has ended
        if !remoteOnly {   // A5: a capture of the phone's sound opened no microphone, and none is opened to close it
            engine.inputNode.removeTap(onBus: 0)
            engine.stop()
        }
        remoteOnly = false; localResting = false; captureTarget = nil
        DispatchQueue.main.async { [weak self] in
            self?.remoteEars.recognizerStopped()
            if reason != "remote-ears" { self?.remoteEars.macIs(.idle) }   // he ended it: nothing to go back to
        }
        NotificationCenter.default.removeObserver(self)
        if let o = configObserver { NotificationCenter.default.removeObserver(o); configObserver = nil }
        input?.finish(); input = nil; micAudioClockMs = nil
        if let a = analyzer { try? await a.finalizeAndFinishThroughEndOfInput() }
        resultsTask?.cancel(); resultsTask = nil
        analyzer = nil; transcriber = nil; converter = nil
        let wasAmbient = ambient != nil, wasScribe = scribe != nil
        DispatchQueue.main.async { [weak self] in if !wasAmbient && !wasScribe { self?.turns.closeTurn() } }   // an ambient turn in progress is dropped, not sent
        ambient = nil; scribe = nil; scribeStopping = false
        emit("micStopped", ["reason": reason, "ambient": wasAmbient, "scribe": wasScribe])
    }
}

/// VERIFY (SDK 26.5): SpeechTranscriber.Result exposes `range: CMTimeRange` (SpeechModuleResult). The only place it is read;
/// if it does not compile, return (nil, nil) here and the engine falls back to matching the words of the closed turn.
/// v6.8.8.9 s8 (A4): the result's attributes: its audio range, and (when the SDK spells it as build.mjs proved) its confidence.
@available(macOS 26.0, *)
func speechAttributeOptions() -> Set<SpeechTranscriber.ResultAttributeOption> {
    #if LOCAI_SPEECH_CONFIDENCE
    return [.audioTimeRange, .transcriptionConfidence]
    #else
    return [.audioTimeRange]
    #endif
}
/// A4: the least confidence of a final result's words (0…1), or nil when the SDK gives none.
@available(macOS 26.0, *)
func leastConfidence(_ r: SpeechTranscriber.Result) -> Double? {
    #if LOCAI_SPEECH_CONFIDENCE
    var least: Double? = nil
    for run in r.text.runs { if let c = run[AttributeScopes.SpeechAttributes.ConfidenceAttribute.self] { least = min(least ?? c, c) } }
    return least
    #else
    return nil
    #endif
}
func audioRangeSeconds(_ r: SpeechTranscriber.Result) -> (Double?, Double?) {
    var start = r.range.start.seconds
    let end = r.range.end.seconds
    #if LOCAI_SPEECH_TIME_RANGE
    // v6.8.8.1 B9 (F11): where speech began is the first word's own audio range; the result's range can start earlier.
    for run in r.text.runs { if let tr = run[AttributeScopes.SpeechAttributes.TimeRangeAttribute.self] { let s = tr.start.seconds; if s.isFinite { start = s }; break } }
    #endif
    return (start.isFinite ? start : nil, end.isFinite ? end : nil)
}

/// v6.8.8.1 B11: a rendered speech buffer as one channel of float samples at its own rate (what the generated path plays).
func monoFloat(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    let rate = b.format.sampleRate
    if b.format.commonFormat == .pcmFormatFloat32, b.format.channelCount == 1, !b.format.isInterleaved { return b }
    guard rate > 0, let f = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: rate, channels: 1, interleaved: false),
          let converter = AVAudioConverter(from: b.format, to: f), let out = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: b.frameLength) else { return nil }
    var given = false, err: NSError?
    _ = converter.convert(to: out, error: &err) { _, status in
        if given { status.pointee = .noDataNow; return nil }
        given = true; status.pointee = .haveData; return b
    }
    return err == nil && out.frameLength > 0 ? out : nil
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
    init() {
        listener.speaker = speaker
        let l = listener
        speaker.listeningEngine = { [weak l] in guard let l, l.voiceProcessingOn else { return nil }; return l.engine }
        // v6.8.8 close (F12): her sentences' routes go into the running capture's record.
        speaker.routeNoted = { [weak l] route, refused in
            guard let l, l.running else { return }
            l.withDiag { $0.notePlaybackRoute(route, refused: refused) }
        }
    }

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "protocol": PROTOCOL,
         "operations": ["hello", "voices", "inputs", "start", "stop", "speak", "playAudio", "replyEnd", "turnBoundary", "interrupt", "bargeIn", "bargeInStats", "voiceLog", "turnTrial", "smartTurn", "turnScore", "turnClips", "turnClip", "turnClipDrop", "ambientStats", "interruptionDiagnostics", "tuning", "levels", "interruptionPolicy", "scribeStart", "scribeStop", "scribeCancel", "scribeStatus", "holdForRemote", "releaseFromRemote", "remoteAudioStart", "remoteAudioChunk", "remoteAudioEnd"],
         "readiness": SpeechTranscriber.isAvailable ? "ready" : "unavailable",
         "readinessReason": SpeechTranscriber.isAvailable ? "" : "SpeechTranscriber is not available on this Mac",
         "permission": ["microphone": microphoneState()], "osGating": ["minimum": "26.0"]]
    }

    /// A5: a refusal of the phone's sound, in REMOTE_PROBLEMS' words.
    private func refuse(_ call: BrokerCall, _ code: String) { call.fail(code, REMOTE_PROBLEMS[code] ?? "LocAI Voice refused that.", code == "recognizer-not-ready" ? .unavailable : .refused) }

    func invoke(_ call: BrokerCall) {
        let cmd = call.args
        switch call.op {
        case "hello":
            Task {
                let installed = await SpeechTranscriber.installedLocales.map { $0.identifier(.bcp47) }
                emit("ready", ["protocol": PROTOCOL, "transcriberAvailable": SpeechTranscriber.isAvailable,
                               "installedLocales": installed, "os": ProcessInfo.processInfo.operatingSystemVersionString,
                               "microphone": microphoneState(), "identity": Bundle.main.bundleIdentifier ?? "unbundled",
                               "turnBoundary": 1])   // K1: this build takes LocAI's turn boundaries
            }
        case "voices":
            let roster = speaker.voices(); emit("voices", ["voices": roster]); call.finish(["voices": roster]); return
        // v6.8.6 Gate E: the inputs TAI can capture from (names, kinds, which one macOS uses by default). Reads only.
        case "inputs":
            call.finish(["inputs": inputRows(audioInputDevices().map { $0.info }), "systemDefault": systemDefaultInputUID() ?? NSNull(),
                         "chosen": listener.chosenInputUID ?? NSNull(), "voiceProcessing": listener.voiceProcessingOn]); return
        case "start":
            let locale = (cmd["locale"] as? String).flatMap { $0.count <= 20 ? $0 : nil } ?? "en-US"
            let maxSeconds = cmd["maxSeconds"] as? Int ?? 300
            let idleSeconds = cmd["idleSeconds"] as? Int ?? Listener.defaultIdleSeconds   // R1: a live conversation's quiet limit
            // v6.8.5 M9: {ambient: {wakePhrases: ["hey tai", "tai"]}} — the launcher allows it only while the owner armed it.
            let wake: [[String]]? = (cmd["ambient"] as? [String: Any]).map { a in
                ((a["wakePhrases"] as? [String]) ?? []).prefix(5).map { words(String($0.prefix(40))) }.filter { !$0.isEmpty && $0 != ["ty"] }   // the owner's name alone never wakes TAI (Gate D)
            }
            let l = listener
            // v6.8.6 Gate E: the owner's microphone (UID) and the echo-cancellation test; both apply at this capture start.
            let inputUID = (cmd["inputUID"] as? String).flatMap { $0.count <= 200 && !$0.isEmpty ? $0 : nil }
            let vp = (cmd["voiceProcessing"] as? Bool) == true
            // v6.8.6.4 Gate 6 (echo experiment): which engine plays generated speech during this capture.
            // v6.8.8 close (F12): a route asked for by name is kept (the echo-route probe); otherwise she follows the capture.
            speaker.playbackRoute = playbackRouteRequest(cmd["playbackRoute"] as? String)
            // v6.8.8.6 session 6B (C6): when the page asked for the session (wall-clock ms on this Mac), for the start's timing.
            let askedAt = (cmd["askedAt"] as? Double) ?? (cmd["askedAt"] as? Int).map(Double.init)
            // v6.8.8.8 s8 (Gate V5): his approved shortcuts' names and (s9 Y5) his Music library's top names, for the words to expect.
            let vocabulary = VocabularyAsk.from(cmd["vocabulary"])
            // v6.8.8.9 s7 (V3): the number his next turn takes (the launcher passes a whole number from 1 to 1,000,000 only).
            let turnFrom = (cmd["turnFrom"] as? Int) ?? (cmd["turnFrom"] as? Double).map { Int($0) }
            // A5: listening for "Hey TIA" stops while the phone has her ears, and starts again like this when they come back.
            // It never outlives the time he allowed, nor an off of his while the phone had them ("stop" below).
            let until = Date().addingTimeInterval(Double(maxSeconds))
            if !l.remoteEars.remoteEarsHeld {   // a conversation the phone starts does not forget what the Mac was doing
                l.ambientStart = wake == nil ? nil : { [weak l] in
                    let left = Int(until.timeIntervalSinceNow)
                    if left >= 10 { await l?.start(localeId: locale, maxSeconds: left, idleSeconds: idleSeconds, ambientWake: wake, inputUID: inputUID, voiceProcessing: vp) }
                }
            }
            Task { @MainActor in if let n = turnFrom, n >= 1, n <= 1_000_000 { l.turns.numberFrom(n) }; l.vocabularyAsk = vocabulary; await l.makingWay?.value; await l.start(localeId: locale, maxSeconds: maxSeconds, idleSeconds: idleSeconds, ambientWake: wake, inputUID: inputUID, voiceProcessing: vp, askedAt: askedAt) }
        case "stop":
            let l = listener
            l.ambientStart = nil; l.remoteEars.macIs(.idle)   // A5: what he stopped is not started again when the ears come back
            Task { @MainActor in await l.stop(reason: "stop") }
        // v6.8.6.1 Gate A: scribe mode (listen-only meeting capture), the third mode of the same Listener. One capture at a
        // time: a capture already running is refused by Listener.start ("already-capturing").
        case "scribeStart":
            let locale = (cmd["locale"] as? String).flatMap { $0.count <= 20 ? $0 : nil } ?? "en-US"
            let maxSeconds = ScribeLimits.clamp(cmd["maxSeconds"] as? Int)
            let inputUID = (cmd["inputUID"] as? String).flatMap { $0.count <= 200 && !$0.isEmpty ? $0 : nil }
            let l = listener
            Task { @MainActor in await l.start(localeId: locale, maxSeconds: maxSeconds, inputUID: inputUID, scribeMode: true) }
        case "scribeStop", "scribeCancel":
            guard listener.scribe != nil else { call.fail("not-scribing", "LocAI Voice is not taking minutes.", .invalid); return }
            let l = listener, why = call.op == "scribeCancel" ? "cancel" : "stop"
            Task { @MainActor in await l.stop(reason: why) }
        // v6.8.8.13 session 1 (A5, D56): the phone takes her ears and gives them back, and its sound (InputChoice.swift RemoteEars). The
        // launcher asks for these on the phone's behalf; nothing here opens another microphone or changes the Mac's input.
        case "holdForRemote":
            guard listener.scribe == nil, !listener.startingScribe else { refuse(call, "scribing"); return }
            let why = String(((cmd["reason"] as? String) ?? "").filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == " " }.prefix(60))
            call.finish(listener.holdForRemote(reason: why)); return
        case "releaseFromRemote":
            call.finish(listener.releaseFromRemote(cause: "released")); return
        case "remoteAudioStart":
            let rate = (cmd["sampleRate"] as? Double) ?? (cmd["sampleRate"] as? Int).map(Double.init) ?? 0, channels = (cmd["channels"] as? Int) ?? 0
            var trial = listener.remoteEars   // refused before a recognizer is started for it
            if let code = trial.startAudio(sampleRate: rate, channels: channels, nowMs: nowMs()) { refuse(call, code); return }
            let locale = (cmd["locale"] as? String).flatMap { $0.count <= 20 ? $0 : nil } ?? "en-US"
            let l = listener
            Task { @MainActor in
                await l.makingWay?.value
                if !l.running && !l.starting { await l.start(localeId: locale, maxSeconds: 300) }
                if let code = l.startRemoteAudio(sampleRate: rate, channels: channels) { self.refuse(call, code); return }
                call.finish(["started": true, "sampleRate": REMOTE_AUDIO_RATE, "channels": REMOTE_AUDIO_CHANNELS, "maxChunkBytes": REMOTE_AUDIO_MAX_CHUNK_BYTES, "timeoutMs": REMOTE_EARS_TIMEOUT_MS])
            }
            return
        case "remoteAudioChunk":
            let seq = (cmd["seq"] as? Int) ?? 0, text = (cmd["pcmBase64"] as? String) ?? ""
            guard text.utf8.count <= (REMOTE_AUDIO_MAX_CHUNK_BYTES + 2) / 3 * 4 else { refuse(call, "chunk-too-large"); return }
            if let code = listener.remoteAudio(seq: seq, pcm: Data(base64Encoded: text) ?? Data()) { refuse(call, code); return }
            call.finish(["accepted": true, "seq": seq]); return
        case "remoteAudioEnd":
            if let code = listener.endRemoteAudio() { refuse(call, code); return }
            call.finish(["ended": true]); return
        case "scribeStatus":
            guard let s = listener.scribe else { call.finish(["scribing": false]); return }
            var out = s.status(); out["scribing"] = true; out["audioSec"] = Int(listener.scribeFrames / listener.scribeRate)
            call.finish(out); return
        case "speak":
            guard let uid = cmd["utteranceId"] as? String, uid.count <= 80, let text = cmd["text"] as? String, !text.isEmpty, text.count <= 4000 else {
                emit("error", ["code": "bad-speak", "message": "speak needs utteranceId and 1–4000 characters"])
                call.fail("bad-speak", "speak needs utteranceId and 1–4000 characters", .invalid); return
            }
            let reply = (cmd["replyId"] as? String).flatMap { $0.count <= 80 ? $0 : nil }
            speaker.ambientTurnId = cmd["ambientTurnId"] as? String
            speaker.speak(id: uid, text: text, voiceId: cmd["voiceId"] as? String, rate: (cmd["rate"] as? Double).map { Float($0) },
                          replyId: reply, final: (cmd["final"] as? Bool) == true)
            let l = listener; DispatchQueue.main.async { l.noteActivity() }   // R1: her reply is activity
        // v6.8.6.1 Gate F: one chunk of a generated (Qwen3-TTS) sentence from the launcher; LocAI Voice plays it and reports
        // the same playback facts as speak. The first chunk carries the sentence text; "last" closes the sentence.
        case "playAudio":
            guard let uid = cmd["utteranceId"] as? String, uid.count <= 80, let seq = cmd["seq"] as? Int, seq >= 1 else {
                call.fail("bad-play", "playAudio needs utteranceId and seq", .invalid); return
            }
            let rate = (cmd["sampleRate"] as? Double) ?? (cmd["sampleRate"] as? Int).map(Double.init) ?? 24000
            let pcm = (cmd["pcm16"] as? String).flatMap { Data(base64Encoded: $0) } ?? Data()
            guard (8000...48000).contains(rate), pcm.count <= 4 * 1024 * 1024 else { call.fail("bad-play", "playAudio: sample rate 8–48 kHz, chunk at most 4 MB", .invalid); return }
            let text = (cmd["text"] as? String).flatMap { $0.count <= 4000 ? $0 : nil }
            if text != nil { speaker.ambientTurnId = cmd["ambientTurnId"] as? String }
            // v6.8.6.4 Gate 6: the launcher names the engine that synthesized this audio (Pocket or Qwen); first chunk only.
            if text != nil {
                switch cmd["engine"] as? String {
                case "pocket": speaker.genEngineId = "pocket-tts"; speaker.genEngineLabel = "Kyutai Pocket TTS"
                default: speaker.genEngineId = "qwen3-tts"; speaker.genEngineLabel = "Qwen3-TTS"
                }
            }
            speaker.playGenerated(id: uid, text: text, replyId: (cmd["replyId"] as? String).flatMap { $0.count <= 80 ? $0 : nil }, final: (cmd["final"] as? Bool) == true,
                                  sampleRate: rate, pcm: pcm, seq: seq, last: (cmd["last"] as? Bool) == true, failed: (cmd["failed"] as? Bool) == true,
                                  speed: Float((cmd["speed"] as? Double) ?? 1))
            let l = listener; DispatchQueue.main.async { l.noteActivity() }   // R1: her reply is activity
        // v6.8.7.4 round 3 (K1): LocAI names a turn's end (its reply began, or LocAI closed it); see VoiceTurnEngine.turnBoundary.
        case "turnBoundary":
            guard let id = cmd["turnId"] as? String, id.count <= 80 else { call.fail("bad-turn", "turnBoundary needs a short turnId", .invalid); return }
            listener.turns.turnBoundary(turnId: id, why: (cmd["why"] as? String) == "closed" ? "closed" : "answered")
            let l = listener; DispatchQueue.main.async { l.noteActivity() }   // R1: his turn closed or her reply began
        case "replyEnd":
            if let reply = cmd["replyId"] as? String, reply.count <= 80 { listener.turns.replyEnded(replyId: reply) }
            do { let l = listener; DispatchQueue.main.async { l.noteActivity() } }   // R1: her reply ended: the quiet stretch starts now
            if let turn = cmd["ambientTurnId"] as? String, turn.count <= 80 { listener.ambient?.replyEnded(turnId: turn) }
        case "ambientStats":
            let stats: [String: Any] = listener.ambient?.stats() ?? ["counters": [String: Int](), "sinceVoiceStarted": listener.ambientTotals.counts, "armed": false,
                                                                      "basis": "scalar counts from LocAI Voice ambient listening; no words or audio"]
            call.finish(stats); return
        // v6.8.8.4 A1: the turn engine's own event log after the reader's last seq (times and counts; no words, no audio).
        // v6.8.8.4 A4: the Smart Turn trial on (a folder under .locai/tai/turn-trial only) or off. Off by default.
        case "turnTrial":
            if (cmd["enabled"] as? Bool) == true, let d = cmd["dir"] as? String, d.hasSuffix("/.locai/tai/turn-trial") {
                listener.turnTrial = TurnTrialRecorder(dir: URL(fileURLWithPath: d))
            } else { listener.turnTrial = nil }
            call.finish(["enabled": listener.turnTrial != nil]); return
        // v6.8.8.6 session 3 (Gate C1): Ty's Smart Turn switch, and whether the launcher can score. Off: no ring, no ask.
        case "smartTurn":
            let on = (cmd["enabled"] as? Bool) == true, able = (cmd["available"] as? Bool) == true
            let why = String(((cmd["reason"] as? String) ?? "not-loaded").filter { $0.isLetter || $0.isNumber || $0 == "-" }.prefix(40))
            listener.turns.smartTurn = !on ? .off : able ? .on : .unavailable(why)
            if on && able { if listener.smartRing == nil { listener.smartRing = TurnTrialRecorder(dir: URL(fileURLWithPath: "/dev/null")) } } else { listener.smartRing = nil }
            call.finish(["enabled": on, "available": on && able, "waitMs": VoiceTurnEngine.smartTurnWaitMs, "holdMs": VoiceTurnEngine.smartTurnHoldMs]); return
        // v6.8.8.9 s8 (A3): his switch "listens when the words look unsure": the 30 s ring on (kept in memory) or off (dropped).
        case "turnClips":
            if (cmd["enabled"] as? Bool) == true { if listener.clipRing == nil { listener.clipRing = TurnTrialRecorder(dir: URL(fileURLWithPath: "/dev/null"), seconds: Listener.clipSeconds) } }
            else { listener.clipRing = nil; listener.keptClip = nil }
            call.finish(["enabled": listener.clipRing != nil, "seconds": Listener.clipSeconds]); return
        // A3: the clip of one turn, its last `ms` (his turn's length as the page knows it, plus half a second), once: handed
        // over as a 16 kHz mono 16-bit WAV and dropped here.
        case "turnClip":
            guard let id = cmd["turnId"] as? String, id.count <= 80 else { call.fail("invalid", "turnClip needs turnId", .invalid); return }
            guard let kept = listener.keptClip, kept.turnId == id else { call.fail("not-found", "No clip is kept for that turn.", .invalid); return }
            let ms = max(500, min(Listener.clipSeconds * 1000, ((cmd["ms"] as? Int) ?? Listener.clipSeconds * 1000) + 500))
            let samples = Array(kept.samples.suffix(ms * 16))
            listener.keptClip = nil
            guard !samples.isEmpty else { call.fail("empty", "The kept clip is empty.", .invalid); return }
            call.finish(["format": "wav", "data": TurnTrialRecorder.wav(samples, rate: 16000).base64EncodedString(), "ms": samples.count / 16]); return
        case "turnClipDrop":
            listener.keptClip = nil
            call.finish(["dropped": true]); return
        // Gate C1: the launcher's answer to one `turnScoreAsk`: P(complete), or why it could not score.
        case "turnScore":
            guard let ask = cmd["askId"] as? String, ask.count <= 80 else { call.fail("invalid", "turnScore needs askId", .invalid); return }
            let p = (cmd["complete"] as? Double) ?? (cmd["complete"] as? Int).map(Double.init)
            let err = (cmd["error"] as? String).map { String($0.prefix(40)) }
            listener.turns.smartTurnAnswered(askId: ask, complete: p.flatMap { (0.0...1.0).contains($0) ? $0 : nil }, error: p == nil ? (err ?? "no-score") : err)
            call.finish(["accepted": true]); return
        case "voiceLog":
            call.finish(listener.turns.eventLogSnapshot(afterSeq: (cmd["afterSeq"] as? Int) ?? 0)); return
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
            out["capturing"] = listener.running && listener.ambient == nil && listener.scribe == nil
            out["scribe"] = listener.scribe != nil
            out["remoteEars"] = listener.remoteEars.facts(nowMs: nowMs())   // A5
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
