// LocAI v6.8.5 voice closure — signal levels for the barge-in gate. Foundation only (no AVFoundation), so it also
// compiles and runs off the Mac (tests/support/voice-bargein/).
//
// Owner Mac loop C round 3 (October 18, 2026, Blue Yeti Pro over USB, headphones): 87 of 87 interruption attempts
// were refused as "well under the threshold", their loudest buffers in the 0–5 thousandths RMS bucket, and not one of
// the owner's 8+ spoken turns ever produced an `owner.levelMilli` count, although the recognizer transcribed every one.
// Until this change the gate measured `buffer.floatChannelData[0]` of the DEVICE buffer: channel 0 only, read as if it
// were non-interleaved Float32, and DC included. SpeechAnalyzer hears something else: the AVAudioConverter output.
// The gate now measures the converted buffer that is handed to SpeechAnalyzer (one signal for both), with the DC offset
// removed and integer formats scaled, and keeps each device channel's level as a scalar diagnostic only.

import Foundation

/// The level of one buffer of one channel: RMS with the DC offset removed (what changes when someone speaks), the DC
/// offset itself, and the largest absolute sample. All in full-scale units (1.0 = 0 dBFS).
struct ChannelLevel: Equatable {
    var rms: Float
    var dc: Float
    var peak: Float
    static let silent = ChannelLevel(rms: 0, dc: 0, peak: 0)
}

/// Reads `frames` samples starting at `base`, `stride` apart (stride = channel count for interleaved data, 1 otherwise),
/// each multiplied by `scale` (1 for Float32; 1/32768 for Int16; 1/2147483648 for Int32).
func channelLevel<T>(_ base: UnsafePointer<T>, frames: Int, stride: Int, toFloat: (T) -> Float) -> ChannelLevel {
    guard frames > 0, stride > 0 else { return .silent }
    var sum: Double = 0, sumSq: Double = 0, peak: Float = 0
    var i = 0
    for _ in 0..<frames {
        let x = toFloat(base[i])
        let v = x.isFinite ? x : 0
        sum += Double(v); sumSq += Double(v) * Double(v)
        peak = max(peak, abs(v))
        i += stride
    }
    let n = Double(frames), mean = sum / n
    let variance = max(0, sumSq / n - mean * mean)          // E[x²] − E[x]²: the AC power
    return ChannelLevel(rms: Float(variance.squareRoot()), dc: Float(mean), peak: peak)
}

func floatLevel(_ p: UnsafePointer<Float>, frames: Int, stride: Int = 1) -> ChannelLevel { channelLevel(p, frames: frames, stride: stride) { $0 } }
func int16Level(_ p: UnsafePointer<Int16>, frames: Int, stride: Int = 1) -> ChannelLevel { channelLevel(p, frames: frames, stride: stride) { Float($0) / 32768 } }
func int32Level(_ p: UnsafePointer<Int32>, frames: Int, stride: Int = 1) -> ChannelLevel { channelLevel(p, frames: frames, stride: stride) { Float(Double($0) / 2147483648) } }

/// How a capture buffer is laid out, as reported by AVAudioFormat (scalars only).
struct InputLayout: Equatable {
    var sampleRate: Double
    var channels: Int
    var interleaved: Bool
    var sampleFormat: String      // "float32" · "int16" · "int32" · "float64" · "other"
    var dictionary: [String: Any] { ["sampleRate": sampleRate, "channels": channels, "interleaved": interleaved, "sampleFormat": sampleFormat] }
    static func == (a: InputLayout, b: InputLayout) -> Bool {
        a.sampleRate == b.sampleRate && a.channels == b.channels && a.interleaved == b.interleaved && a.sampleFormat == b.sampleFormat
    }
}

/// Every channel of a buffer. For interleaved data `base` is the single interleaved block; otherwise `channel(c)` gives
/// the start of channel c. At most `maxChannels` are measured (diagnostics are bounded).
let meterMaxChannels = 8
func allChannelLevels<T>(channels: Int, interleaved: Bool, frames: Int, channel: (Int) -> UnsafePointer<T>?, toFloat: (T) -> Float) -> [ChannelLevel] {
    let n = max(0, min(channels, meterMaxChannels))
    guard n > 0, frames > 0 else { return [] }
    if interleaved {
        guard let base = channel(0) else { return [] }
        return (0..<n).map { c in channelLevel(base + c, frames: frames, stride: channels, toFloat: toFloat) }
    }
    return (0..<n).map { c in channel(c).map { channelLevel($0, frames: frames, stride: 1, toFloat: toFloat) } ?? .silent }
}

/// The level of the signal the recognizer hears. The analyzer format is normally one channel; if it is ever more than
/// one, the channels are combined by power (mean of squares), which is what "the loudness of this buffer" means for a
/// multi-channel recognizer input. Never the loudest channel alone (that would let one noisy channel open the gate).
func combinedLevel(_ levels: [ChannelLevel]) -> Float {
    guard !levels.isEmpty else { return 0 }
    let power = levels.reduce(Float(0)) { $0 + $1.rms * $1.rms } / Float(levels.count)
    return power.squareRoot()
}
