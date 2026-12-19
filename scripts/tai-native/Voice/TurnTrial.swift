// LocAI v6.8.8.4 Gate A4 — the Smart Turn trial's recorder. Foundation only (it compiles off the Mac, for the tests).
//
// A measured trial, off by default, on Ty's Mac only: while it is on, LocAI Voice keeps the last eight seconds of the
// input it hands the recognizer (16 kHz mono) in memory, and at each turn close writes that clip to
// .locai/tai/turn-trial/<close time>-<turn id>.wav. `npm run turn:trial` scores each clip with the open-source Smart Turn
// model on the Mac, compares it with what Ty actually did next (LocAI Voice's event log), prints counts, and deletes the
// clips. Nothing here is posted or committed (house rules 1 and 8); the folder is 0700 and each clip 0600. Wiring a turn
// model into the close is v6.8.8.5 at the earliest, and only on the trial's numbers.
import Foundation

final class TurnTrialRecorder {
    static let seconds = 8
    let rate: Int
    let dir: URL
    private var ring: [Int16]
    private var next = 0
    private var filled = 0
    private let lock = NSLock()
    private(set) var written = 0

    init(dir: URL, rate: Int = 16000, seconds: Int = TurnTrialRecorder.seconds) {
        self.dir = dir
        self.rate = rate
        ring = [Int16](repeating: 0, count: max(1, seconds) * rate)
    }

    /// Mono 16-bit samples at `rate`, in order.
    func append(int16 p: UnsafePointer<Int16>, count: Int) {
        lock.lock(); defer { lock.unlock() }
        for i in 0..<count { ring[next] = p[i]; next = (next + 1) % ring.count }
        filled = min(ring.count, filled + count)
    }

    /// Mono float samples (−1…1) at `rate`, in order.
    func append(float p: UnsafePointer<Float>, count: Int) {
        lock.lock(); defer { lock.unlock() }
        for i in 0..<count {
            let v = max(-1, min(1, p[i]))
            ring[next] = Int16(v * 32767)
            next = (next + 1) % ring.count
        }
        filled = min(ring.count, filled + count)
    }

    /// The kept input, oldest first (at most `seconds`).
    func snapshot() -> [Int16] {
        lock.lock(); defer { lock.unlock() }
        if filled < ring.count { return Array(ring[0..<filled]) }
        return Array(ring[next...] + ring[..<next])
    }

    /// v6.8.8.9 s8 (A3): the last `ms` of the kept input (at most what is kept), oldest first.
    func snapshot(lastMs ms: Int) -> [Int16] {
        let all = snapshot(), want = max(0, min(all.count, ms * rate / 1000))
        return Array(all.suffix(want))
    }

    /// One clip for one close. The name carries the close time (ms) and the turn id, which the script matches to the
    /// event log; no words.
    @discardableResult
    func writeClip(turnId: String, at: Double) -> Bool {
        let samples = snapshot()
        guard !samples.isEmpty else { return false }
        let safe = String(turnId.filter { $0.isLetter || $0.isNumber || $0 == "-" }.prefix(40))
        let url = dir.appendingPathComponent("\(Int(at))-\(safe).wav")
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            try TurnTrialRecorder.wav(samples, rate: rate).write(to: url, options: .atomic)
            try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
            written += 1
            return true
        } catch { return false }
    }

    /// A 16-bit PCM mono WAV file's bytes.
    static func wav(_ samples: [Int16], rate: Int) -> Data {
        var d = Data()
        func u32(_ v: UInt32) { var x = v.littleEndian; withUnsafeBytes(of: &x) { d.append(contentsOf: $0) } }
        func u16(_ v: UInt16) { var x = v.littleEndian; withUnsafeBytes(of: &x) { d.append(contentsOf: $0) } }
        let bytes = UInt32(samples.count * 2)
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + bytes); d.append(contentsOf: Array("WAVE".utf8))
        d.append(contentsOf: Array("fmt ".utf8)); u32(16); u16(1); u16(1); u32(UInt32(rate)); u32(UInt32(rate * 2)); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(bytes)
        for s in samples { u16(UInt16(bitPattern: s)) }
        return d
    }
}
