// LocAI v6.8.5 M9 — speech-versus-music gating for ambient listening: Apple's built-in sound classifier
// (SoundAnalysis) runs on the same microphone buffers, on its own queue, and reports music and speech confidence per
// 1.5 s window to AmbientEngine. It reads the buffers it is given and never touches the audio device.
import AVFoundation
import Foundation
import SoundAnalysis

/// VERIFY (macOS 26): SNClassifySoundRequest(classifierIdentifier: .version1) and its "speech" / "music" labels.
func makeSoundRequest() throws -> SNClassifySoundRequest {
    let r = try SNClassifySoundRequest(classifierIdentifier: .version1)
    r.windowDuration = CMTime(seconds: 1.5, preferredTimescale: 48000)
    r.overlapFactor = 0.5
    return r
}

final class SoundGate: NSObject, SNResultsObserving, @unchecked Sendable {
    private let analyzer: SNAudioStreamAnalyzer
    private let queue = DispatchQueue(label: "locai.voice.soundgate")
    private var frame: AVAudioFramePosition = 0
    private let onWindow: (Double, Double) -> Void

    init(format: AVAudioFormat, onWindow: @escaping (_ music: Double, _ speech: Double) -> Void) throws {
        analyzer = SNAudioStreamAnalyzer(format: format)
        self.onWindow = onWindow
        super.init()
        try analyzer.add(try makeSoundRequest(), withObserver: self)
    }
    /// Called from the audio tap; the analysis itself runs on the gate's queue.
    func analyze(_ buffer: AVAudioPCMBuffer) {
        let at = frame; frame += AVAudioFramePosition(buffer.frameLength)
        queue.async { [analyzer] in analyzer.analyze(buffer, atAudioFramePosition: at) }
    }
    func request(_ request: SNRequest, didProduce result: SNResult) {
        guard let c = result as? SNClassificationResult else { return }
        let music = c.classification(forIdentifier: "music")?.confidence ?? 0
        let speech = c.classification(forIdentifier: "speech")?.confidence ?? 0
        DispatchQueue.main.async { self.onWindow(music, speech) }
    }
    func request(_ request: SNRequest, didFailWithError error: Error) { emit("soundGateFailed", ["message": "\(error)"]) }
    func stop() { queue.async { [analyzer] in analyzer.completeAnalysis() } }
}
