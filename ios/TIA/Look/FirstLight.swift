import AudioToolbox
import AVFAudio
import SwiftUI
import TIAKit

/// First Light in the app: when it plays, what is over her while it does, and what it sounds like. The film itself is TIAKit's (Film.swift) and is turned by her body's own frames, so the
/// line to the Mac and everything else go on under it.
@MainActor @Observable final class FirstLightShow {
  /// Nil: it is not playing. Until `landing` it has the screen; then Now is there, with `line` in the place of its own.
  private(set) var view: FilmView?
  @ObservationIgnored private var player: FilmPlayer?
  private static let kept = "first-light"
  /// By itself once a day, and not when he asked for less motion.
  static func due(calm: Bool) -> Bool { !calm && !UIAccessibility.isReduceMotionEnabled && UserDefaults.standard.string(forKey: kept) != FirstLight.day() }
  /// `fetch`: one of the Mac's own files, by its address there. `asked`: he wants to see it again; then it is heard with the ring switch on silent too.
  func play(body: BodyEngine, asked: Bool, home: @escaping @MainActor () -> FilmHome, fetch: @escaping @Sendable (String) async -> Data?) {
    guard !UIAccessibility.isReduceMotionEnabled else { return }
    quiet(); UserDefaults.standard.set(FirstLight.day(), forKey: Self.kept); view = FilmView()
    player = FilmPlayer(body: body, sound: FilmTones(asked: asked, fetch: fetch), asked: asked, home: { MainActor.assumeIsolated { home() } }, onView: { [weak self] v in MainActor.assumeIsolated { self?.view = v } }, onEnd: { [weak self] in MainActor.assumeIsolated { self?.view = nil; self?.player = nil } })
  }
  func skip() { player?.skip() }
  /// Over at once, without a tail of sound: her own voice may be next, or the app is put away.
  func quiet() { player?.stop(now: true) }
  var playing: Bool { view != nil }
}

/// The word of the state she shows, the signal bars, and the way past. A tap anywhere skips.
struct FirstLightOverlay: View {
  let show: FirstLightShow
  var body: some View {
    if let v = show.view {
      ZStack { if !v.landing {
        GeometryReader { g in ZStack(alignment: .topLeading) {
          Color.clear.contentShape(.rect).onTapGesture { show.skip() }.accessibilityHidden(true)
          Text(v.word).font(.system(size: 25, weight: .medium, design: .serif)).foregroundStyle(.white).shadow(color: .black, radius: 8).frame(width: g.size.width).position(x: g.size.width / 2, y: v.wordY + 15).contentTransition(.opacity).animation(.easeOut(duration: 0.18), value: v.word).allowsHitTesting(false).accessibilityHidden(true)
          if v.bars.on > 0 { Bars(b: v.bars).allowsHitTesting(false).accessibilityHidden(true) }
        } }.ignoresSafeArea()
        VStack { HStack { Spacer(); Button("Skip") { show.skip() }.font(.subheadline.weight(.medium)).foregroundStyle(.white).padding(.horizontal, 16).frame(minHeight: 44).background(Color(red: 0.38, green: 0.47, blue: 0.75).opacity(0.34), in: .capsule).buttonStyle(.plain).accessibilityLabel("Skip First Light").accessibilityIdentifier("skip") }; Spacer() }.padding(.trailing, 20).padding(.top, 6)
      } }.allowsHitTesting(!v.landing).transition(.opacity)
    }
  }
  private struct Bars: View {
    let b: FilmBars
    var body: some View {
      let k = b.width / 28
      ForEach(0..<4, id: \.self) { i in let tall = [4, 8.4, 12.8, 17.2][i] * k; RoundedRectangle(cornerRadius: 2.2 * k).fill(Color(red: 0.42, green: 0.62, blue: 1)).shadow(color: Color(red: 0.42, green: 0.62, blue: 1), radius: 5).frame(width: 4.4 * k, height: tall).position(x: b.x + ([2, 8.6, 15.2, 21.8][i] + 2.2) * k, y: b.y + 20 * k - tall / 2).opacity(b.on * b.lit[i]) }
    }
  }
}
/// Her line, as far as she has said it. All of it is laid out from the start, so nothing moves.
struct FilmLine: View {
  let line: String, said: Int
  var body: some View { let at = line.index(line.startIndex, offsetBy: min(said, line.count)); (Text(line[..<at]).foregroundStyle(Color.ink) + Text(line[at...]).foregroundStyle(.clear)).font(.system(.largeTitle, design: .serif)).fixedSize(horizontal: false, vertical: true).accessibilityLabel(line) }
}

// MARK: - its sound

/// A recorded grand, one low thump, moving air, and her own recorded line (src/pocket/firstLightSound.ts). The recordings are LocAI's: they come from the Mac once, and are kept here for a day
/// it cannot be reached. What did not come is not played, and nothing stands in for it: not another piano, and never another voice. LocAI before v6.9 has none, and the film is then silent.
final class FilmTones: FilmSound, @unchecked Sendable {
  private struct Take { var l: [Float], r: [Float], rate: Double, on: Int, gain: Float, mono: Bool }
  private struct Track { var music: AVAudioPCMBuffer, near: AVAudioPCMBuffer, start: Double }
  private static let hz = 44_100.0, format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 2)!
  // Written before `running` is said on the main thread, and only read after it.
  private var bank: [String: Take] = [:], tracks: [FilmPart: Track] = [:], line: AVAudioPCMBuffer?, loud: [Double] = [], notes: [String: AVAudioPCMBuffer] = [:]
  private let engine = AVAudioEngine(), music = AVAudioMixerNode(), all = AVAudioMixerNode(), room = AVAudioUnitReverb(), limit = AVAudioUnitEffect(audioComponentDescription: AudioComponentDescription(componentType: kAudioUnitType_Effect, componentSubType: kAudioUnitSubType_PeakLimiter, componentManufacturer: kAudioUnitManufacturer_Apple, componentFlags: 0, componentFlagsMask: 0))
  private var players: [AVAudioPlayerNode] = [], voices: [AVAudioPlayerNode] = [], turn = 0, over = false, ours: AVAudioSession.Category
  private(set) var running = false, settled = false
  var spoken: Double? { running ? line.map { Double($0.frameLength) / $0.format.sampleRate } : nil }
  func mouth(_ x: Double) -> Double { let i = max(0, Int(x * 50)); return i < loud.count ? loud[i] : 0 }

  init(asked: Bool, fetch: @escaping @Sendable (String) async -> Data?) {
    ours = asked ? .playback : .ambient   // by itself it keeps to the ring switch and lets his music go on
    Task.detached(priority: .userInitiated) { [self] in
      await load(fetch); let ready = !bank.isEmpty && prepare()
      await MainActor.run { settled = true; if ready, !over, start() { running = true } else { bank = [:]; tracks = [:]; notes = [:] } }
    }
  }
  private static let folder = URL.cachesDirectory.appending(path: "first-light")
  private func load(_ fetch: @escaping @Sendable (String) async -> Data?) async {
    try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
    @Sendable func file(_ n: String) async -> URL? {
      let u = Self.folder.appending(path: "\(n).mp3"); if FileManager.default.fileExists(atPath: u.path()) { return u }
      guard let d = await fetch("\(FirstLight.path)\(n).mp3"), d.count > 500, d.count < 2_000_000, (try? d.write(to: u, options: .atomic)) != nil else { return nil }
      if (try? AVAudioFile(forReading: u)) == nil { try? FileManager.default.removeItem(at: u); return nil }; return u
    }
    let names = FirstLight.recordings; guard let first = names.first, await file(first) != nil else { return }   // the Mac has none of them, or is not there
    var here: [(String, URL)] = []
    await withTaskGroup(of: (String, URL?).self) { g in var left = names[...]; for _ in 0..<6 { if let n = left.popFirst() { g.addTask { (n, await file(n)) } } }; while let (n, u) = await g.next() { if let u { here.append((n, u)) }; if let m = left.popFirst() { g.addTask { (m, await file(m)) } } } }
    if over { return }
    var peaks: [Character: [Float]] = [:]
    for (n, u) in here {
      guard let f = try? AVAudioFile(forReading: u), let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(min(f.length, 30 * 48_000))), (try? f.read(into: b)) != nil, b.frameLength > 0, let c = b.floatChannelData else { continue }
      let count = Int(b.frameLength), l = Array(UnsafeBufferPointer(start: c[0], count: count)), mono = b.format.channelCount == 1
      if n == "voice" { line = b; let w = max(1, Int(b.format.sampleRate / 50)); let e = stride(from: 0, to: count, by: w).map { i in Double((l[i..<min(count, i + w)].reduce(0) { $0 + $1 * $1 } / Float(w)).squareRoot()) }, m = e.max() ?? 1; loud = e.map { min(1, $0 / max(m, 1e-6) * 1.3) }; continue }
      let peak = l.reduce(0) { max($0, abs($1)) }, on = l.firstIndex { abs($0) >= peak * 0.015 } ?? 0; peaks[n.last!, default: []].append(peak)
      bank[n] = Take(l: l, r: mono ? l : Array(UnsafeBufferPointer(start: c[1], count: count)), rate: b.format.sampleRate, on: max(0, on - Int(b.format.sampleRate * 0.0015)), gain: 1, mono: mono)
    }
    for (layer, p) in peaks { let s = p.sorted(), g = 0.72 / max(s[s.count / 2], 1e-6); for n in bank.keys where n.last == layer { bank[n]!.gain = g } }
  }

  // MARK: written out before it is played
  private final class Sheet { var l: [Float], r: [Float]; init(_ s: Double) { let n = Int(s * FilmTones.hz); l = .init(repeating: 0, count: n); r = l }
    func buffer(_ scale: Float) -> AVAudioPCMBuffer? {
      guard let b = AVAudioPCMBuffer(pcmFormat: FilmTones.format, frameCapacity: AVAudioFrameCount(l.count)), let c = b.floatChannelData else { return nil }; b.frameLength = AVAudioFrameCount(l.count)
      // Loud peaks are rounded off, never cut.
      func soft(_ x: Float) -> Float { let a = abs(x); return a < 0.6 ? x : (x < 0 ? -1 : 1) * (0.6 + 0.34 * tanh((a - 0.6) / 0.34)) }; for i in l.indices { c[0][i] = soft(l[i] * scale); c[1][i] = soft(r[i] * scale) }; return b
    }
  }
  private func write(_ n: FilmNote, at t: Double, music m: Sheet, near: Sheet) {
    let hz = Self.hz, a = Int(t * hz)
    switch n {
    case .note(let name, let v, let pan, let long):
      let want = FirstLight.recording(name, v); guard let s = bank[want.name] ?? bank["\(want.key)_8"] ?? bank["\(want.key)_4"] else { return }
      let step = pow(2, Double(FirstLight.midi(name) - want.key) / 12) * s.rate / hz, g = Float(pow(v, 1.5) * 0.8) * s.gain, count = min(Int((long + 1.6) * hz), m.l.count - a, Int(Double(s.l.count - s.on - 2) / step)), held = Int(long * hz), fade = Float(exp(-1 / (0.3 * hz))), p = Float(max(-1, min(1, pan))); guard count > 0 else { return }
      let x = (s.mono ? (p + 1) / 2 : p <= 0 ? p + 1 : p) * .pi / 2, c = cos(x), d = sin(x)
      m.l.withUnsafeMutableBufferPointer { ml in m.r.withUnsafeMutableBufferPointer { mr in s.l.withUnsafeBufferPointer { sl in s.r.withUnsafeBufferPointer { sr in
        var at = Double(s.on), e = g
        for i in 0..<count { let k = Int(at), f = Float(at - Double(k)), L = (sl[k] + (sl[k + 1] - sl[k]) * f) * e, R = (sr[k] + (sr[k + 1] - sr[k]) * f) * e; if s.mono { ml[a + i] += L * c; mr[a + i] += L * d } else if p <= 0 { ml[a + i] += L + R * c; mr[a + i] += R * d } else { ml[a + i] += L * c; mr[a + i] += R + L * d }; at += step; if i > held { e *= fade } }
      } } } }
    case .thump(let v):
      var phase = 0.0; for i in 0..<min(Int(0.6 * hz), near.l.count - a) { let u = Double(i) / hz, f = u < 0.16 ? 82 * pow(36.0 / 82, u / 0.16) : 36, top = 0.7 * v, g = u < 0.01 ? 0.0001 * pow(top / 0.0001, u / 0.01) : u < 0.5 ? top * pow(0.0001 / top, (u - 0.01) / 0.49) : 0.0001, y = Float(sin(phase) * g); phase += 2 * .pi * f / hz; near.l[a + i] += y; near.r[a + i] += y }
      write(.air(0.12, band: false, 500, 120, 0.22 * v, rise: 0.05, q: 0.8), at: t, music: m, near: near)
    case .air(let d, let band, let f0, let f1, let v, let rise, let q):
      var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0, b0 = 0.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0; let up = d * rise, Q = band ? q : pow(10, q / 20)
      for i in 0..<min(Int((d + 0.05) * hz), m.l.count - a) {
        let u = Double(i) / hz
        if i % 64 == 0 { let w = 2 * .pi * f0 * pow(f1 / f0, min(1, u / d)) / hz, al = sin(w) / (2 * Q), c = cos(w), n = 1 + al; if band { b0 = al / n; b1 = 0; b2 = -al / n } else { b0 = (1 - c) / 2 / n; b1 = (1 - c) / n; b2 = b0 }; a1 = -2 * c / n; a2 = (1 - al) / n }
        let x = Double.random(in: -1...1), y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y
        let g = u < up ? 0.0001 * pow(v / 0.0001, u / up) : u < d ? v * pow(0.0001 / v, (u - up) / max(d - up, 1e-6)) : 0.0001, o = Float(y * g); m.l[a + i] += o; m.r[a + i] += o
      }
    case .click(let v): write(.air(0.03, band: true, 2600, 2300, 0.7 * v, rise: 0.1, q: 2.5), at: t, music: m, near: near); write(.air(0.04, band: true, 1300, 1100, 0.6 * v, rise: 0.1, q: 2.5), at: t + 0.085, music: m, near: near)
    case .hush, .voice: break
    }
  }
  private func track(_ s: [FilmEvent], from: Double, to: Double = 1e9, long: Double) -> Track? {
    let m = Sheet(long), near = Sheet(long), part = s.filter { $0.at >= from - 1e-6 && $0.at < to - 1e-6 }; for e in part { if over { return nil }; write(e.what, at: e.at - from, music: m, near: near) }
    // The piano holds its breath before the last chord, and leans back while she speaks.
    var g: Float = 1, hold: ClosedRange<Int>?, lean: ClosedRange<Int>?; for e in part { let a = Int((e.at - from) * Self.hz); if case .hush(let d) = e.what { hold = a...a + Int((d - 0.005) * Self.hz) }; if case .voice = e.what, let v = line { lean = a + 4410...a + Int((Double(v.frameLength) / v.format.sampleRate - 0.1) * Self.hz) } }
    if hold != nil || lean != nil { let quick = Float(1 - exp(-1 / (0.035 * Self.hz))), down = Float(1 - exp(-1 / (0.25 * Self.hz))), up = Float(1 - exp(-1 / (0.5 * Self.hz))); for i in m.l.indices { if let h = hold, i == h.upperBound { g = 1 } else if hold?.contains(i) == true { g -= g * quick } else if let l = lean { if l.contains(i) { g += (0.5 - g) * down } else if i > l.upperBound { g += (1 - g) * up } }; m.l[i] *= g; m.r[i] *= g } }
    guard let a = m.buffer(0.62), let b = near.buffer(0.62) else { return nil }; return Track(music: a, near: b, start: from)
  }
  private static func key(_ n: FilmNote) -> String { "\(n)" }
  private func sheet(_ n: FilmNote) { let near: Bool = { if case .thump = n { return true }; return false }(), m = Sheet(near ? 0.7 : 6.7), d = Sheet(near ? 0.7 : 0.01); write(n, at: 0, music: m, near: d); notes[Self.key(n)] = (near ? d : m).buffer(0.62) }
  private func prepare() -> Bool {
    let F = FirstLight.self; tracks[.opening] = track(F.score, from: 0, to: F.hold, long: 8.5); tracks[.rest] = track(F.score, from: F.hold, long: 17); tracks[.alone] = track(F.hushed, from: 0, long: 9.6); for n in F.figure + [F.pulse, F.low] { sheet(n) }; return !over && tracks.count == 3
  }
  private func start() -> Bool {
    do {
      let s = AVAudioSession.sharedInstance(); guard s.category != .playAndRecord || ours == .playback else { return false }; try s.setCategory(ours); try s.setActive(true)
      for n in [music, all, room, limit] as [AVAudioNode] { engine.attach(n) }; room.loadFactoryPreset(.mediumHall); room.wetDryMix = 22
      engine.connect(music, to: room, format: Self.format); engine.connect(room, to: all, format: Self.format); engine.connect(all, to: limit, format: Self.format); engine.connect(limit, to: engine.mainMixerNode, format: Self.format)
      for i in 0..<16 { let p = AVAudioPlayerNode(); engine.attach(p); engine.connect(p, to: i % 2 == 0 ? music : all, format: Self.format); players.append(p) }
      if let line { let p = AVAudioPlayerNode(); engine.attach(p); engine.connect(p, to: all, format: line.format); p.volume = 0.93; voices = [p] }
      engine.prepare(); try engine.start(); return true
    } catch { return false }
  }
  // MARK: played
  /// `late`: seconds of it that are past; below zero: it is not time yet.
  private func put(_ b: AVAudioPCMBuffer, _ p: AVAudioPlayerNode, late: Double) {
    let hz = b.format.sampleRate, skip = Int(max(0, late) * hz), n = Int(b.frameLength) - skip; guard engine.isRunning, n > 0 else { return }; var c = b
    if skip > 0 { guard let s = AVAudioPCMBuffer(pcmFormat: b.format, frameCapacity: AVAudioFrameCount(n)), let to = s.floatChannelData, let from = b.floatChannelData else { return }; for k in 0..<Int(b.format.channelCount) { to[k].update(from: from[k] + skip, count: n) }; s.frameLength = AVAudioFrameCount(n); c = s }
    p.stop(); p.scheduleBuffer(c, at: late < 0 ? AVAudioTime(sampleTime: AVAudioFramePosition(-late * hz), atRate: hz) : nil); p.play()
  }
  private func pair() -> (AVAudioPlayerNode, AVAudioPlayerNode) { defer { turn = (turn + 1) % 4 }; return (players[8 + turn * 2], players[9 + turn * 2]) }
  func play(_ p: FilmPart, from: Double) {
    guard running, let t = tracks[p] else { return }; let i = p == .opening ? 0 : p == .rest ? 2 : 4; put(t.music, players[i], late: from - t.start); put(t.near, players[i + 1], late: from - t.start)
    if p == .rest, let line, let v = voices.first { put(line, v, late: from - FirstLight.say) }
  }
  /// The figure it plays while it waits for the Mac.
  func one(_ n: FilmNote) {
    guard running, let s = notes[Self.key(n)] else { return }; let (a, b) = pair(); if case .thump = n { put(s, b, late: 0) } else { put(s, a, late: 0) }
  }
  func stop() { for p in players + voices { p.stop() } }
  func close(now: Bool) {
    guard !over else { if now { end() }; return }; over = true; guard running else { return }; if now { return end() }
    Task { @MainActor [self] in for i in 1...22 { try? await Task.sleep(for: .milliseconds(100)); if !running { return }; all.outputVolume = exp(-Float(i) * 0.1 / 0.45) }; end() }
  }
  private func end() {
    guard running else { return }; running = false; stop(); engine.stop(); bank = [:]; tracks = [:]; notes = [:]
    let s = AVAudioSession.sharedInstance(); if s.category == ours { try? s.setActive(false, options: .notifyOthersOnDeactivation) }   // a talk has set its own by now: that is never touched
  }
}
