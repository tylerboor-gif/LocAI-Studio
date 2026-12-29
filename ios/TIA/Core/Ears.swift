import AVFAudio
import TIAKit

/// This iPhone's microphone and speaker for a talk (TalkSound). iOS takes her own voice out of what the microphone hears.
@MainActor final class Ears: TalkSound {
  private let engine = AVAudioEngine(), voice = AVAudioPlayerNode()
  private var rate = 0.0, tapped = false, waiting: [(id: Int, loud: Double)] = [], next = 0, whenDone: [@MainActor () -> Void] = [], told: NSObjectProtocol?, lost: (@MainActor () -> Void)?, opening = 0
  var level: Double { waiting.first?.loud ?? 0 }

  private func session() throws {
    let s = AVAudioSession.sharedInstance()
    try s.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP]); try s.setActive(true)
  }
  func openMic(give: @escaping @MainActor (Data, Double) -> Void, lost: @escaping @MainActor () -> Void) async throws {
    opening += 1; let mine = opening
    let may = await AVAudioApplication.requestRecordPermission(); guard mine == opening else { return }   // it was shut while iOS asked
    guard may else { throw MicError("TIA may not use the microphone. Allow it in Settings › Apps › TIA.", denied: true) }
    do {
      try session(); self.lost = lost
      if told == nil {
        told = NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] n in
          guard (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue else { return }; MainActor.assumeIsolated { self?.lost?() }
        }
      }
      let input = engine.inputNode; if !engine.isRunning { try? input.setVoiceProcessingEnabled(true) }
      let f = input.outputFormat(forBus: 0); guard f.sampleRate > 0, f.channelCount > 0, let pieces = Pieces(from: f, give: { d, l in Task { @MainActor in give(d, l) } }) else { throw MicError("This iPhone gave no microphone.") }
      if tapped { input.removeTap(onBus: 0) }
      Self.tap(input, f, pieces); tapped = true
      if !engine.isRunning { engine.prepare(); try engine.start() }
    } catch let e as MicError { throw e } catch { throw MicError("The microphone did not open: \(error.localizedDescription)") }
  }
  /// The tap runs on the audio thread, so it is made where nothing belongs to the main one.
  nonisolated private static func tap(_ n: AVAudioInputNode, _ f: AVAudioFormat, _ p: Pieces) { n.installTap(onBus: 0, bufferSize: AVAudioFrameCount(f.sampleRate / 10), format: f) { b, _ in p.push(b) } }
  /// Shut means shut: iOS's own orange dot goes out too. Her voice, if she is speaking, goes on without it.
  func closeMic() {
    opening += 1; lost = nil; guard tapped else { return }; engine.inputNode.removeTap(onBus: 0); tapped = false; engine.stop(); try? engine.inputNode.setVoiceProcessingEnabled(false)
    let done = whenDone; quiet(); done.forEach { $0() }; try? AVAudioSession.sharedInstance().setCategory(.playback)
  }

  func play(_ pcm: Data, rate r: Double) -> Bool {
    let n = pcm.count / 2; guard n > 0, let f = AVAudioFormat(standardFormatWithSampleRate: r, channels: 1), let b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(n)), let out = b.floatChannelData?[0] else { return false }
    b.frameLength = AVAudioFrameCount(n); var sum: Float = 0
    pcm.withUnsafeBytes { raw in for i in 0..<n { let v = Float(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: i * 2, as: Int16.self))) / 32768; out[i] = v; sum += v * v } }
    do {
      if voice.engine == nil { engine.attach(voice) }
      if rate != r { voice.stop(); engine.disconnectNodeOutput(voice); engine.connect(voice, to: engine.mainMixerNode, format: f); rate = r }
      if !engine.isRunning { if tapped { try session() } else { try AVAudioSession.sharedInstance().setCategory(.playback); try AVAudioSession.sharedInstance().setActive(true) }; engine.prepare(); try engine.start() }
    } catch { return false }
    next += 1; let id = next; waiting.append((id, min(1, Double((sum / Float(n)).squareRoot()) * 4)))
    voice.scheduleBuffer(b, completionCallbackType: .dataPlayedBack) { [weak self] _ in Task { @MainActor in self?.heard(id) } }
    if !voice.isPlaying { voice.play() }
    return true
  }
  private func heard(_ id: Int) { waiting.removeAll { $0.id <= id }; if waiting.isEmpty { let f = whenDone; whenDone = []; f.forEach { $0() } } }
  func whenHeard(_ f: @escaping @MainActor () -> Void) { if waiting.isEmpty { f() } else { whenDone.append(f) } }
  func quiet() { whenDone = []; waiting = []; if voice.engine != nil { voice.stop() } }
  func close() {
    quiet(); closeMic(); if let t = told { NotificationCenter.default.removeObserver(t); told = nil }
    engine.stop(); try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}

/// Whatever the microphone gives, as tenths of a second of 16 kHz, one channel, 16 bits. Only the audio thread uses it.
private final class Pieces: @unchecked Sendable {
  private let to = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!, mono: AVAudioFormat, change: AVAudioConverter, give: @Sendable (Data, Double) -> Void
  private var held = [Int16]()
  init?(from f: AVAudioFormat, give: @escaping @Sendable (Data, Double) -> Void) {
    guard let m = AVAudioFormat(standardFormatWithSampleRate: f.sampleRate, channels: 1), let c = AVAudioConverter(from: m, to: to) else { return nil }; mono = m; change = c; self.give = give
  }
  func push(_ b: AVAudioPCMBuffer) {
    // With voice processing there can be several channels; the first is the one that was cleaned.
    guard let from = b.floatChannelData?[0], let one = AVAudioPCMBuffer(pcmFormat: mono, frameCapacity: b.frameLength), let into = one.floatChannelData?[0] else { return }
    let step = b.format.isInterleaved ? Int(b.format.channelCount) : 1; for i in 0..<Int(b.frameLength) { into[i] = from[i * step] }; one.frameLength = b.frameLength
    guard let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: AVAudioFrameCount(Double(b.frameLength) * 16000 / mono.sampleRate) + 64) else { return }
    var given = false; change.convert(to: out, error: nil) { _, s in if given { s.pointee = .noDataNow; return nil }; given = true; s.pointee = .haveData; return one }
    guard let p = out.int16ChannelData?[0] else { return }; held.append(contentsOf: UnsafeBufferPointer(start: p, count: Int(out.frameLength)))
    while held.count >= 1600 {
      let piece = Array(held[..<1600]); held.removeFirst(1600)
      let loud = (piece.reduce(0.0) { $0 + Double($1) * Double($1) } / 1600).squareRoot() / 32768
      give(piece.withUnsafeBytes { Data($0) }, loud)
    }
  }
}
