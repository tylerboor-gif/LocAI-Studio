import Foundation

// First Light, as the web phone app plays it (src/pocket/firstLight.ts): out of a black hole her points fall together and become her, her states ride the build into the last chord, and
// she sinks to the edge of the screen and says her line. It is her own body from the first frame to the last, so nothing is swapped where it ends. No screen and no sound in this file.
// What it waits for is real: at 1.2 seconds it holds until the line to the Mac is there; after six seconds of that, or at once when the Mac's door is shut, she comes together in grey
// and says so in words. She has no recording of that, and no other voice stands in for hers.

struct FilmPoint { var x, y, z, seen: Double; /** how much nearer it looks; 0: by its depth */ var near: Double; init(_ x: Double = 0, _ y: Double = 0, _ z: Double = 0, _ s: Double = 1, _ n: Double = 0) { self.x = x; self.y = y; self.z = z; seen = s; near = n } }
/// One frame. The numbers are hers as she is drawn; the closures put her points, web and colours, and what else is on the screen, somewhere else.
struct FilmFrame {
  var x, y, r, yaw: Double, pitch = -0.18, look: LookNumbers, level = 0.0, hot = 0.0, life = true, mix = 0.30, floor = 0.0, net = 1.0, size = 1.0, core = 1.0, body = 1.0, eye = 0.0, dust = 1.0, night = 1.0
  var hole = 0.0, clock = 0.0, tilt = 0.2, roll = 0.0, pull = 0.0
  var node: ((Int, inout FilmPoint) -> Void)?, edge: ((Int, Int) -> Double)?, color: ((Int, SIMD3<Float>) -> SIMD3<Float>)?
  typealias Dot = (Double, Double, Double, SIMD3<Float>, Double) -> Void
  typealias Stroke = (SIMD2<Double>, SIMD2<Double>, SIMD3<Float>, Double) -> Void
  var extra: ((Dot, Stroke, SIMD3<Double>, Double) -> Void)?
}
/// Four signal bars just outside her ring.
public struct FilmBars: Equatable, Sendable { public var on = 0.0, x = 0.0, y = 0.0, width = 0.0, lit = [0.22, 0.22, 0.22, 0.22]; public init() {} }
struct FilmMoment { var frame: FilmFrame, bars: FilmBars }

// MARK: its music

public enum FilmNote: Equatable, Sendable {
  case note(String, Double, pan: Double, for: Double), thump(Double), air(Double, band: Bool, Double, Double, Double, rise: Double, q: Double), hush(Double), click(Double), voice
}
public struct FilmEvent: Equatable, Sendable { public var at: Double, what: FilmNote }

private func cl(_ x: Double, _ a: Double = 0, _ b: Double = 1) -> Double { min(b, max(a, x)) }
private func sm(_ a: Double, _ b: Double, _ x: Double) -> Double { let k = cl((x - a) / (b - a)); return k * k * (3 - 2 * k) }
private func mix(_ a: Double, _ b: Double, _ k: Double) -> Double { a + (b - a) * k }
private func mix(_ a: SIMD3<Float>, _ b: SIMD3<Float>, _ k: Double) -> SIMD3<Float> { a + (b - a) * Float(k) }
private func outCubic(_ x: Double) -> Double { 1 - pow(1 - cl(x), 3) }
private func io(_ x: Double) -> Double { let k = cl(x); return k < 0.5 ? 4 * k * k * k : 1 - pow(-2 * k + 2, 3) / 2 }
private func kick(_ T: Double, _ t: Double, _ k: Double) -> Double { T < t ? 0 : exp(-(T - t) * k) }
private func blend(_ a: LookNumbers, _ b: LookNumbers, _ k: Double) -> LookNumbers { let q = Float(k); return LookNumbers(tint: a.tint + (b.tint - a.tint) * q, energy: a.energy + (b.energy - a.energy) * q, beam: a.beam + (b.beam - a.beam) * q, width: a.width + (b.width - a.width) * q, osc: a.osc + (b.osc - a.osc) * q, breath: a.breath + (b.breath - a.breath) * q) }

public enum FirstLight {
  static let yaw = 0.4, sink = 1.25, lis = 3.35, loo = 4.10, thi = 4.85, doc = 5.65, mob = 6.95, dre = 7.95, che = 8.95, spe = 9.80
  static let words: [(String, Double)] = [("", 0), ("Listening", lis), ("Looking", loo), ("Thinking", thi), ("Document work", doc), ("Answering your phone", mob), ("Dreaming", dre), ("Checking", che), ("Speaking", spe)]
  /// `hold`: here it waits for the Mac. `formed`: she is together. `go`: she sinks. `say`: her line. `down`: the same sinking when nobody answers.
  public static let hold = 1.2, formed = 3.30, go = spe + 0.75, say = go + 0.30, giveUp = 6.0, down = 2.7, landed = go + sink, skip = 0.95
  static let falls = 1.25, full = 3.15, shut = loo + 0.36, hush = spe - 0.17, unit = 130 * 1.22, stars = 230
  static let noSignal: [(String, Double)] = [("No ", 0), ("signal, ", 0.14), ("boss. ", 0.30), ("I’m ", 0.75), ("slower ", 0.87), ("on ", 0.99), ("my ", 1.08), ("own, ", 1.20), ("but ", 1.50), ("I’ve ", 1.62), ("got ", 1.74), ("your ", 1.86), ("day.", 1.98)]
  /// Her built-in line (welcomeClips.ts), and when she is speaking in it.
  static let line: [(String, Double)] = [("Welcome ", 0.44), ("back, ", 0.80), ("boss. ", 1.07), ("What ", 2.26), ("are ", 2.42), ("we ", 2.50), ("working ", 2.58), ("on ", 2.82), ("today?", 2.95)], lineSeconds = 3.72
  public static func silentMouth(_ x: Double) -> Double { x > 0.44 && x < 1.5 || x > 2.26 && x < 3.33 ? 0.4 + 0.5 * abs(sin(x * 17)) : 0 }
  /// The recordings, by the names the Mac gives them (scripts/remote/first-light-files.mjs), and whose they are.
  public static let path = "/remote/audio/first-light/", credit = "Piano: Salamander Grand Piano V3 (Yamaha C5) by Alexander Holm, CC BY 3.0."

  /// 'C#5' as its key on the piano.
  public static func midi(_ n: String) -> Int {
    let c = Array(n); guard let first = c.first, let base = ["C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11][first] else { return 60 }
    let sharp = c.count > 1 && c[1] == "#", flat = c.count > 1 && c[1] == "b"; guard let o = Int(String(c.dropFirst(sharp || flat ? 2 : 1))) else { return 60 }; return 12 * (o + 1) + base + (sharp ? 1 : flat ? -1 : 0)
  }
  /// Every third key is recorded, softly and firmly.
  public static func recording(_ n: String, _ v: Double) -> (name: String, key: Int) { let k = min(99, max(24, 21 + 3 * Int(jsRound(Double(midi(n) - 21) / 3)))); return ("\(k)_\(v < 0.42 ? 4 : 8)", k) }

  private static func pan(_ n: String) -> Double { cl(Double(midi(n) - 69) / 40, -0.45, 0.45) }
  private static func run(_ t0: Double, _ t1: Double, _ s: String, _ v0: Double, _ v1: Double) -> [FilmEvent] { let ns = s.split(separator: " ").map(String.init); return ns.enumerated().map { i, n in let k = Double(i) / Double(ns.count); return FilmEvent(at: t0 + (t1 - t0) * k, what: .note(n, mix(v0, v1, k) * (i % 3 != 0 ? 0.84 : 1), pan: pan(n), for: 2.2)) } }
  private static func bar(_ t0: Double, _ t1: Double, _ low: String, _ up: String, _ ns: String, _ v0: Double, _ v1: Double) -> [FilmEvent] { [low, up].enumerated().map { i, n in FilmEvent(at: t0 + Double(i) * 0.01, what: .note(n, (v0 + 0.08) * (i != 0 ? 0.8 : 1), pan: pan(n), for: 2)) } + run(t0, t1, ns, v0, v1) }
  public static let score: [FilmEvent] = {
    func note(_ t: Double, _ n: String, _ v: Double, _ p: Double, _ d: Double) -> FilmEvent { FilmEvent(at: t, what: .note(n, v, pan: p, for: d)) }
    func thump(_ t: Double, _ v: Double) -> FilmEvent { FilmEvent(at: t, what: .thump(v)) }
    var s = [note(0.02, "D1", 0.75, 0, 5), note(0.02, "D2", 0.55, -0.1, 5), FilmEvent(at: hold, what: .air(lis - hold, band: false, 160, 1300, 0.15, rise: 0.92, q: 0.5)), thump(0.75, 0.5), thump(1.45, 0.6), thump(2.1, 0.7), thump(2.7, 0.8)]
    s += run(0.4, lis, "A4 D5 A4 E5 A4 F5 A4 D5 A4 E5 A4 F5 D5 A5", 0.34, 0.50)
    s += bar(lis, loo, "E2", "E3", "G4 C5 E5 G5", 0.48, 0.52) + [thump(lis, 0.5)]
    s += bar(loo, thi, "F2", "F3", "A4 C5 F5 A5", 0.52, 0.56) + [thump(loo, 0.5), FilmEvent(at: shut, what: .click(0.8))]
    s += bar(thi, doc, "G2", "G3", "Bb4 D5 G5 Bb5 G5 D5", 0.56, 0.62) + [thump(thi, 0.6)]
    s += bar(doc, mob, "A2", "A3", "A4 C#5 E5 A5 E5 C#5 E5 A5 C#6 E6", 0.60, 0.68) + [thump(doc, 0.6)]
    s += bar(mob, dre, "Bb2", "Bb3", "Bb4 D5 F5 Bb5 D6 Bb5 F5 Bb5 D6", 0.66, 0.74) + [thump(mob, 0.7)]
    s += bar(dre, che, "C3", "C4", "C5 E5 G5 C6 E6 C6 G5 C6 E6 G6", 0.72, 0.82) + [thump(dre, 0.75)]
    s += bar(che, hush, "C#3", "C#4", "A4 C#5 G5 A5 C#6 A5 C#6 G6 A6 C#6 G6 A6", 0.80, 0.98) + [thump(che, 0.85), FilmEvent(at: dre, what: .air(hush - dre, band: true, 300, 3600, 0.16, rise: 0.97, q: 0.7)), FilmEvent(at: hush, what: .hush(spe - hush - 0.01))]
    s += ["D2", "A2", "D3", "F#3", "A3", "D4", "F#4", "A4", "D5", "F#5", "A5", "D6", "F#6"].enumerated().map { i, n in note(spe + Double(i) * 0.026, n, 1 - Double(i) * 0.03, Double(i - 6) * 0.09, 5) }
    s += [thump(spe, 1.1), FilmEvent(at: spe, what: .air(1.8, band: false, 5200, 220, 0.22, rise: 0.02, q: 0.8))]
    s += ["F#6", "D6", "A5", "D6", "A5", "F#5", "A5", "F#5", "D5"].enumerated().map { i, n in note(spe + 0.9 + Double(i) * 0.2, n, 0.40 - Double(i) * 0.02, Double(i % 3 - 1) * 0.3, 3) }
    return s + [FilmEvent(at: say, what: .voice)]
  }()
  /// While it waits, the piano keeps its figure going, quietly.
  static let waiting = ["A4", "D5", "A4", "E5", "A4", "F5", "A4", "E5"]
  public static let figure: [FilmNote] = waiting.enumerated().map { i, n in .note(n, i % 2 == 0 ? 0.30 : 0.40, pan: i % 2 == 0 ? -0.15 : 0.2, for: 2) }, pulse = FilmNote.thump(0.45), low = FilmNote.note("D2", 0.5, pan: -0.1, for: 5)
  /// Nobody answers: no fanfare.
  public static let hushed: [FilmEvent] = ([(0.05, "D3", 0.50, -0.2, 4), (0.35, "A4", 0.46, -0.1, 3), (0.95, "F5", 0.46, 0.1, 3), (1.55, "E5", 0.44, 0.1, 3), (2.15, "D5", 0.44, 0, 4), (down, "D2", 0.46, -0.2, 5), (down + 0.04, "A3", 0.40, 0, 4), (down + 0.08, "F4", 0.38, 0.1, 4)] as [(Double, String, Double, Double, Double)]).map { FilmEvent(at: $0.0, what: .note($0.1, $0.2, pan: $0.3, for: $0.4)) }
  /// Every recording that may be played, and her line.
  public static let recordings: [String] = {
    var s = Set<String>(); for e in score + hushed { if case .note(let n, let v, _, _) = e.what { s.insert(recording(n, v).name) } }; for n in waiting + ["D2"] { s.insert(recording(n, 0.3).name); s.insert(recording(n, 0.45).name) }
    s.remove("\(recording("D2", 0.3).key)_4"); return s.sorted() + ["voice"]
  }()

  /// By itself once a day, on his own calendar.
  public static func day(_ d: Date = Date(), _ c: Calendar = .current) -> String { let p = c.dateComponents([.year, .month, .day], from: d); return String(format: "%04d-%02d-%02d", p.year ?? 0, p.month ?? 0, p.day ?? 0) }
}

// MARK: - the take

final class FilmTake {
  private struct Star { var rho, a, h, on: Double, c: SIMD3<Float>, b: Double }
  private struct Out { var x = 0.0, y = 0.0, z = 0.0, seen = 1.0 }
  static let green = SIMD3<Float>(0.18, 0.92, 0.54), blue = SIMD3<Float>(0.42, 0.62, 1), paper = SIMD3<Float>(1, 0.82, 0.52)
  private static func look(_ t: SIMD3<Float>, _ energy: Float, _ beam: Float, _ width: Float, _ osc: Float, _ breath: Float) -> LookNumbers { .init(tint: t, energy: energy, beam: beam, width: width, osc: osc, breath: breath) }
  /// How she looks in each part. Looking, document work, a turn from this phone and checking are the desktop's looks; the phone itself has none of them.
  static let parts = [look([1, 0.80, 0.52], 0.12, 0.3, 0.8, 0.02, 2.6), Look.listening.numbers, look([0.25, 0.88, 0.62], 0.10, 0.80, 0.55, 0.02, 5.6), Look.processing.numbers, look(paper, 0.30, 0.42, 1.15, 0.12, 5.4), look(blue, 0.45, 0.5, 1.1, 0.06, 2.6), Look.dreaming.numbers, look(green, 0.35, 0.85, 1.15, 0.08, 3.2), Look.speaking.numbers]
  /// DRAFT in dots of five by seven, and where each stands.
  static let dots: [(Double, Double, Double)] = {
    let glyphs = [[30, 17, 17, 17, 17, 17, 30], [30, 17, 17, 30, 20, 18, 17], [14, 17, 17, 31, 17, 17, 17], [31, 16, 16, 30, 16, 16, 16], [31, 4, 4, 4, 4, 4, 4]]
    var o: [(Double, Double, Double)] = []; for (l, g) in glyphs.enumerated() { for (r, m) in g.enumerated() { for c in 0..<5 where m & 1 << (4 - c) != 0 { let k = l * 6 + c; o.append((Double(k - 14) * 236 / 28, Double(3 - r) * 236 / 28, Double(k) / 28)) } } }; return o
  }()
  private static let dreams: [SIMD3<Float>] = [[0.28, 0.07, 0.92], [0.10, 0.16, 1], [0.04, 0.72, 0.95], [0.95, 0.10, 0.62], [1, 0.28, 0.20], [1, 0.55, 0.14]]
  private static func hue(_ u: Double) -> SIMD3<Float> { let x = (u - u.rounded(.down)) * 6, i = min(5, Int(x)), k = x - Double(i); return mix(dreams[i], dreams[(i + 1) % 6], k * k * (3 - 2 * k)) }

  private let n: Int, late: [Double], dir: [SIMD3<Double>], sky: [Star]; let projected: Int
  private unowned let body: BodyEngine
  init(_ b: BodyEngine) {
    body = b; let g = b.graph, count = g.n; n = count; var r1 = SeededRandom(a: 41), r2 = SeededRandom(a: 907)
    late = (0..<count).map { _ in Double(Float(r1.next())) }; dir = g.pos.map { $0 / ($0 * $0).sum().squareRoot() }
    sky = (0..<count + FirstLight.stars).map { i in
      let rho = 1.7 + pow(r2.next(), 1.25) * (i < count ? 2.2 : 3.4), a = r2.next() * 6.283, h = (r2.next() - 0.5) * 0.10, on = FirstLight.falls + r2.next() * (FirstLight.full - FirstLight.falls - 0.62), c = TIAGraph.colours[i < count ? g.cluster[i] : Int(r2.next() * 5)]; return Star(rho: rho, a: a, h: h, on: on, c: c, b: 0.5 + r2.next() * 0.5)
    }
    projected = max(0, g.cluster.firstIndex(of: 2) ?? 0)
  }
  func hero() -> SIMD3<Double> { let W = Double(body.size.x), H = Double(body.size.y); return [W / 2, H * 0.40, min(W * 0.37, H * 0.18)] }
  /// Down to where she sits on Now, into the hour he has.
  func sink(_ f: inout FilmFrame, _ k: Double) { let p = SIMD3<Double>(Altitude.now.at(body.size.x, body.size.y)); f.x = mix(f.x, p.x, k); f.y = mix(f.y, p.y, k); f.r = mix(f.r, p.z, k); f.floor = p.z > 200 ? k : 0; f.night = 1 - k }
  private static func shape(_ d: SIMD3<Double>, _ t: Double) -> Double { var q = 0.0; for (c, l) in TIAGraph.seeds.enumerated() { let k = max(0, (d * l).sum()); q += k * k * k * sin(t * 0.46 + Double(c) * 2.1) }; return cl(q * 0.72 + 0.38 * sin(d.y * 2.6 + t * 0.37) * cos(d.x * 2.2 - t * 0.29), -1, 1) }
  /// A star on the disc, in her own view. Light from behind the hole bends round it, as in the picture under it.
  private static func orbit(_ p: Star, _ T: Double, _ held: Double, _ v: inout Out, _ s: Double, _ c: Double, _ sr: Double, _ cr: Double) -> Double {
    let q = cl((T - p.on) / 0.62), rho = mix(p.rho, 0.55, q * q), a = p.a + (T + held) * 6.4 * pow(p.rho, -1.5) + 5.2 * q * q * q, x = cos(a) * rho, z = c * sin(a) * rho, y = -s * sin(a) * rho + p.h * rho; var X = x, Y = y, hid = false; let R = (x * x + y * y).squareRoot()
    if z < 0 { let m = (R + (R * R + 4 * min(1.3, -z * 0.75)).squareRoot()) / 2, k = m / max(R, 1e-3); X *= k; Y *= k; if m < 1.02 { hid = true } }
    v = Out(x: (X * cr + Y * sr) * FirstLight.unit, y: (-X * sr + Y * cr) * FirstLight.unit, z: z * 40, seen: hid ? 0 : 1); return q
  }
  private static func near(_ z: Double) -> Double { 420 / (420 - min(z, 250)) }

  /// The film at `T`; `held`: how long it has waited, for the stars go on circling.
  func at(_ T: Double, _ held: Double = 0) -> FilmMoment {
    typealias F = FirstLight; let h = hero(), r = h.z; var s = 0; while s < 8, T >= F.words[s + 1].1 { s += 1 }
    let u = T - F.words[s].1, pre = T < F.lis, n = n, sky = sky, late = late, dir = dir
    var f = FilmFrame(x: h.x, y: h.y, r: r * mix(0.34, 1, io(T / 3.1)), yaw: F.yaw, look: blend(Self.parts[max(0, s - 1)], Self.parts[s], s == 8 ? 1 : s != 0 ? sm(0, 0.16, u) : 1))
    var turn = 0.0, hit = 0.0; for i in 1..<9 { turn += (i == 4 || i == 5 ? 0.35 : 0.75) * outCubic((T - F.words[i].1) / 0.5); if i < 8 { hit += kick(T, F.words[i].1, 9) } }
    f.yaw = F.yaw - 5.2 + turn + (T + held) * 0.10 - 1.0 * (1 - sm(0.5, F.lis, T))
    let beat = max(kick(T, 0.75, 4), kick(T, 1.45, 4), kick(T, 2.1, 4), kick(T, 2.7, 4), T <= F.hold && held > 0.9 ? exp(-held.truncatingRemainder(dividingBy: 0.9) * 4) : 0), rise = sm(F.lis, F.spe, T), rest = T >= F.hush && T < F.spe
    f.r *= (1 + 0.04 * hit) * (1 + 0.06 * rise * (T < F.hush ? 1 : 0)); f.r *= (rest ? 1.06 - 0.13 * sm(F.hush, F.spe, T) : 1) * (1 + 0.09 * kick(T, F.spe, 5)); f.look.energy += Float(0.30 * hit + 1.2 * kick(T, F.spe, 2.4) + (pre ? 0.3 * beat : 0))
    // the hole
    let lean = mix(0.13, 0.30, sm(0, 3.1, T)), S1 = sin(lean), C1 = cos(lean), roll = mix(0.34, -0.10, sm(0, 3.2, T)), sr = sin(roll), cr = cos(roll)
    f.clock = (T + held) * 1.3 + 20 + 1.2 * sm(1.5, 3.2, T); f.tilt = lean; f.roll = roll; f.pull = sm(1.95, F.lis - 0.05, T); f.hole = T < F.lis + 0.15 ? sm(-0.1, 0.3, T) * (1 - sm(F.lis - 0.12, F.lis + 0.15, T)) : 0
    // her states
    let mind = sm(F.thi, F.thi + 0.35, T), eye = sm(F.loo, F.loo + 0.16, T) * (1 - sm(F.thi - 0.06, F.thi + 0.10, T)), doc = outCubic((T - F.doc) / 0.42) * (1 - sm(F.mob - 0.16, F.mob + 0.12, T)), dream = sm(F.dre, F.dre + 0.32, T) * (1 - sm(F.che, F.che + 0.45, T)), voice = T >= F.spe, still = rest ? 1 - 0.75 * sm(F.hush, F.hush + 0.08, T) : 1
    if pre { f.look.width *= Float(mix(0.55, 1.05, sm(2, F.lis, T))) }
    f.body = pre ? 0.15 : mix(0.15, 1, sm(F.lis, F.lis + 0.3, T)); f.hot = s == 1 ? 1 : 0; f.level = s == 1 ? 0.35 + 0.65 * abs(sin(T * 21) * sin(T * 8.3)) : 0; f.eye = eye; f.r *= 1 - 0.05 * eye - 0.05 * eye * max(0, 1 - abs(T - F.shut - 0.05) / 0.10)
    let core: Double = voice ? 1 + 0.9 * kick(T, F.spe, 3) : pre ? 0.16 + 0.75 * beat + 0.5 * sm(1.4, 3, T) : 0.45; f.core = core * (1 - 0.92 * doc) * still
    let web = mix(mix(0.55, 0.32, sm(F.lis, F.lis + 0.2, T)), 1, mind); f.net = web * (1 - doc) * (1 - doc) * still * (1 + 0.5 * kick(T, F.spe, 3))
    f.life = T > F.thi && doc < 0.02; f.dust = sm(F.lis, F.thi, T); f.size = 1 + 0.25 * doc
    let band = 1.25 - 2.5 * cl((T - F.che) / (F.hush - F.che - 0.04)), scan = (T - F.doc - 0.18) / 0.72, dots = Self.dots
    if T < F.spe {
      f.node = { i, v in
        if T < F.lis {
          let x0 = v.x, y0 = v.y, z0 = v.z; var o = Out(); let q = Self.orbit(sky[i], T, held, &o, S1, C1, sr, cr), k = sm(0.5, 1, q), N = Self.near(z0); v = FilmPoint(o.x, o.y, o.z, o.seen, 1)
          if k > 0 { v.near = mix(1, N, k); v.x = mix(v.x, x0 * N, k) / v.near; v.y = mix(v.y, y0 * N, k) / v.near; v.z = mix(v.z, z0, k); v.seen = max(v.seen, k) }
          v.seen *= sm(0.05, 0.4, T + late[i] * 0.3) * 0.85; return
        }
        v.seen = mix(mix(0.85, 0.55, sm(F.lis, F.lis + 0.2, T)), 1, sm(F.thi + late[i] * 0.22, F.thi + 0.10 + late[i] * 0.22, T)) * still
        if dream > 0.001 { let q = 1 + dream * Self.shape(dir[i], (T - F.dre) * 6.5 + 3) * 0.36; v.x *= q; v.y *= q; v.z *= q }
        if doc > 0.001 { let p = dots[i % dots.count], m = doc * outCubic((T - F.doc - 0.20 * p.2) / 0.28), N = Self.near(v.z), g = mix(N, 1, m); v.x = mix(v.x * N, p.0, m) / g; v.y = mix(v.y * N, p.1, m) / g; v.z = mix(v.z, 40 - Double(i / dots.count) * 70, m); v.near = g }
      }
    }
    if pre { f.edge = { a, b in let q = min(T - sky[a].on, T - sky[b].on) - 0.60; return q <= 0 ? 0 : cl(q * 4) } }
    f.mix = pre ? 0.10 : s < 3 ? 0.74 : s == 3 ? 0.62 : s == 5 ? 0.45 : s == 8 ? mix(0.12, 0.30, sm(F.go, F.landed, T)) : 0.12
    if T <= F.spe + 0.3 {
      f.color = { i, c0 in
        let d = dir[i]; var c = c0
        if doc > 0.001 { let q = exp(-pow((dots[i % dots.count].2 - scan) / 0.10, 2)); c = mix(c, Self.paper * Float(0.78 + 0.5 * q) + Float(0.35 * q), min(1, doc * 1.2)) }
        if dream > 0.001 { let al = d.x * 0.52 + d.y * 0.78 + d.z * 0.35, w = 0.55 + 0.75 * (0.5 + 0.5 * sin(6.283 * (al * 0.95 - T * 0.5))); c = mix(c, (Self.hue(al * 0.42 - T * 0.34) * 0.85 + 0.15) * Float(w), dream) }
        if s == 7 { let q = exp(-pow((d.y - band) / 0.16, 2)), wake = d.y > band ? exp(-(d.y - band) * 2.2) : 0; c = mix(c, Self.green * 1.2 + Float(q * 0.5), cl(q + wake * 0.75)) }
        return c
      }
    }
    f.extra = { dot, line, C, big in
      func ring(_ R: Double, _ a: Double, _ c: SIMD3<Float>) { var p = SIMD2(C.x + R, C.y); for i in 1...80 { let g = Double(i) / 80 * 6.2832, q = SIMD2(C.x + cos(g) * R, C.y + sin(g) * R); line(p, q, c, a); p = q } }
      if T < F.lis {
        let k = C.z / F.unit; var a = Out(), b = Out()
        for i in sky.indices {
          let o = sky[i], q = Self.orbit(o, T, held, &a, S1, C1, sr, cr); if q >= (i < n ? 0.75 : 1) { continue }; _ = Self.orbit(o, T - 0.045 - 0.04 * q, held, &b, S1, C1, sr, cr); if a.seen == 0 || b.seen == 0 { continue }
          let lit = sm(0.03, 0.4, T) * o.b * (1 - sm(0.7, 1, q)), A = SIMD2(C.x + b.x * k, C.y - b.y * k), B = SIMD2(C.x + a.x * k, C.y - a.y * k), d = A - B
          if (d * d).sum().squareRoot() < C.z * 0.6 { line(A, B, mix(o.c, [1, 0.9, 0.75], 0.25), lit * 0.7) }; if i >= n { dot(B.x, B.y, 3.6 * big, mix(o.c, [1, 0.92, 0.8], 0.35), lit * 0.8) }
        }
      }
      if s == 1 { for i in 0..<3 { let p = (u * 1.5 + Double(i) / 3).truncatingRemainder(dividingBy: 1); ring(C.z * mix(1.75, 1.03, p), 0.55 * sin(p * 3.14) * sm(0, 0.12, u) * (1 - sm(0.6, 0.75, u)), [1, 0.25, 0.3]) } }
      if s == 7, T < F.hush { let Y = C.y - band * C.z * 0.97, w = max(0, 1 - band * band).squareRoot() * C.z; line([C.x - w, Y], [C.x + w, Y], Self.green, 0.5) }
      if T >= F.spe, T < F.spe + 1.3 { let p = (T - F.spe) / 1.3; for (m, c) in [(1.0, SIMD3<Float>(1, 0.5, 0.6)), (1.06, [0.6, 1, 0.85]), (1.12, [0.5, 0.65, 1])] { ring(C.z * (1 + 2 * outCubic(p)) * m, 0.75 * (1 - p), c) } }
    }
    var bars = FilmBars(); bars.on = sm(F.mob, F.mob + 0.1, T) * (1 - sm(F.dre - 0.12, F.dre + 0.05, T)); bars.width = r * 0.34; bars.x = f.x - bars.width / 2; bars.y = f.y - f.r * 1.045 - bars.width * 22 / 28; bars.lit = (0..<4).map { 0.22 + 0.78 * sm(F.mob + 0.08 + Double($0) * 0.11, F.mob + 0.16 + Double($0) * 0.11, T) }
    if T >= F.go { sink(&f, io((T - F.go) / F.sink)) }; return FilmMoment(frame: f, bars: bars)
  }
  /// Nobody answers, `L` seconds ago, when the film stood at `from`: the hole lets go, she comes together in grey, skips her states and settles.
  func alone(_ L: Double, _ from: Double, _ held: Double) -> FilmMoment {
    typealias F = FirstLight; var m = at(min(F.formed, from + L * (F.formed - from) / 2.47), held + L * 0.3); let g = sm(0.1, 1.6, L), s = sm(1.7, F.down + 0.3, L)
    m.frame.look = blend(m.frame.look, Look.alone.numbers, g); m.frame.mix = mix(m.frame.mix, 0.74, g); m.frame.hole *= 1 - sm(0.7, 2.3, L); m.frame.body = mix(m.frame.body, 1, s); m.frame.net = mix(m.frame.net, 1, s); m.frame.dust = s; m.frame.core *= mix(1, 0.45, g); m.frame.life = L > F.down
    if L > F.down { m.frame.node = nil; m.frame.edge = nil }; if L >= F.down { sink(&m.frame, io((L - F.down) / F.sink)) }; return m
  }
  /// He skips, `K` seconds ago, from `from`: she goes to her place on Now, and the stars that still circle fall in on the way.
  func skipping(_ K: Double, _ from: FilmMoment) -> FilmMoment {
    var m = from; let k = io(K / FirstLight.skip), fast = 1 - sm(0, 0.5, K), node = m.frame.node, edge = m.frame.edge, color = m.frame.color, extra = m.frame.extra; sink(&m.frame, k); let own = body.own
    m.frame.look = blend(m.frame.look, own.look, k); m.frame.mix = mix(m.frame.mix, own.mix, k); m.frame.level *= 1 - k; m.frame.hot *= 1 - k; m.frame.hole *= fast; m.frame.eye *= fast; m.frame.net = mix(m.frame.net, 1, k); m.frame.size = mix(m.frame.size, 1, k); m.frame.core = mix(m.frame.core, 1, k); m.frame.body = mix(m.frame.body, 1, k); m.frame.dust = mix(m.frame.dust, 1, k); m.frame.life = k > 0.9; m.bars.on *= fast
    if let node { m.frame.node = k >= 1 ? nil : { i, v in let x0 = v.x, y0 = v.y, z0 = v.z, N0 = Self.near(z0); node(i, &v); let N1 = v.near != 0 ? v.near : Self.near(v.z), N = mix(N1, N0, k); v = FilmPoint(mix(v.x * N1, x0 * N0, k) / N, mix(v.y * N1, y0 * N0, k) / N, mix(v.z, z0, k), mix(v.seen, 1, k), N) } }
    if let edge { m.frame.edge = { mix(edge($0, $1), 1, k) } }; if let color { m.frame.color = { mix(color($0, $1), $1, k) } }
    if let extra { m.frame.extra = fast > 0 ? { dot, line, C, big in extra({ dot($0, $1, $2, $3, $4 * fast) }, { line($0, $1, $2, $3 * fast) }, C, big) } : nil }
    return m
  }
}

// MARK: - playing it

/// What it sounds like (Look/FirstLight.swift). Its three parts begin at film times 0, `hold` and, when nobody answers, 0 of that.
public enum FilmPart: Sendable { case opening, rest, alone }
public protocol FilmSound: AnyObject {
  /// Its recordings are here and it can be heard.
  var running: Bool { get }
  /// Nothing more is to be waited for: it runs, or there is no sound.
  var settled: Bool { get }
  func play(_ p: FilmPart, from: Double)
  func one(_ n: FilmNote); func stop()
  /// How long her line is, once it is known, and how loud she is `x` seconds into it.
  var spoken: Double? { get }
  func mouth(_ x: Double) -> Double
  /// `now`: he is about to talk to her, so not a tail of it is left.
  func close(now: Bool)
}
/// The line to the Mac, as the film sees it. `away`: nobody answers; `shut`: its door says no, so waiting changes nothing.
public enum FilmHome: Sendable { case ready, waiting, away, shut }
/// What is over her while it plays. Until `landing` nothing of Now is shown; then Now, with `line` in the place of its own.
public struct FilmView: Equatable, Sendable { public var landing = false, word = "", wordY = 0.0, bars = FilmBars(), line: String?, said = 0; public init() {} }

/// It is turned by her body's own frames (BodyEngine.step), and waits for nothing else: the line, the screens and the rest of the app go on under it.
public final class FilmPlayer {
  public enum Mode: Sendable { case run, alone, skip }
  public private(set) var view = FilmView(), mode = Mode.run, T = 0.0, held = 0.0, L = 0.0, over = false
  private var K = 0.0, go = false, heard = false, tick = 0, waits: Double, from: (Double) -> FilmMoment
  private let body: BodyEngine, take: FilmTake, home: () -> FilmHome, sound: (any FilmSound)?, onView: (FilmView) -> Void, onEnd: () -> Void
  /// `asked`: he wants to see it again, so it waits up to 2.5 seconds for its sound.
  public init(body: BodyEngine, sound: (any FilmSound)?, asked: Bool, home: @escaping () -> FilmHome, onView: @escaping (FilmView) -> Void, onEnd: @escaping () -> Void) {
    self.body = body; self.sound = sound; self.home = home; self.onView = onView; self.onEnd = onEnd; let t = FilmTake(body); take = t; from = { _ in t.at(0) }; waits = asked && sound != nil ? 2.5 : 0
    body.clear(); body.film = self; body.frame = t.at(0).frame
  }
  private func show(_ m: FilmMoment, landing: Bool, word: String = "", line: [(String, Double)]? = nil, at v: Double = 0) {
    body.frame = m.frame; var n = FilmView(); n.landing = landing; n.word = word; n.bars = m.bars; if m.bars.on == 0 { n.bars = FilmBars() }
    let h = take.hero(); n.wordY = min(Double(body.size.y) - 90, h.y + h.z * 1.22 + 14)
    if let line, v >= -0.45 { n.line = line.map(\.0).joined(); n.said = line.filter { v >= $0.1 }.reduce(0) { $0 + $1.0.count } }
    if n != view { view = n; onView(n) }
  }
  private func listen() {
    guard !heard, waits <= 0, let sound, sound.running else { return }; heard = true
    if mode == .alone { sound.play(.alone, from: L) } else if mode == .run { if T < FirstLight.hold { sound.play(.opening, from: T) }; if go { sound.play(.rest, from: T) } }
  }
  private func lose() { mode = .alone; L = 0; if heard { sound?.stop(); sound?.play(.alone, from: 0) } }
  /// `dt` seconds on. Her body calls it before each frame of hers.
  public func step(_ dt: Double) {
    guard !over else { return }
    if waits > 0, mode == .run { waits = sound?.settled == true ? 0 : waits - dt; show(take.at(0), landing: false); return }
    listen(); switch mode { case .run: run(dt); case .alone: alone(dt); case .skip: skipping(dt) }
  }
  private func run(_ dt: Double) {
    typealias F = FirstLight; let h = home()
    if !go, h == .ready, T >= F.hold - 0.4 { go = true; if heard { sound?.play(.rest, from: T) } }
    if !go, h == .shut { lose(); return alone(0) }   // it will not open by itself: she does not pretend to look
    if !go, T >= F.hold {
      let was = held; held += dt; T = F.hold; func each(_ s: Double) -> Bool { Int(held / s) > Int(was / s) }
      if heard { if each(0.3) { sound?.one(F.figure[tick % 8]); tick += 1 }; if each(0.9) { sound?.one(F.pulse) }; if each(3.6) { sound?.one(F.low) } }
      if held > F.giveUp { lose(); return alone(0) }
    } else {
      let was = T; T = go ? T + dt : min(F.hold, T + dt); func passed(_ t: Double) -> Bool { t > was && t <= T }; let n = body.graph.n
      if passed(F.thi) { body.wave(take.projected) }; if passed(F.thi + 0.3) { body.wave(n - 9, [0.75, 0.4, 1]) }
      if passed(F.spe) { for i in 0..<n { body.spark(i, 1.25) }; body.wave(take.projected, [1, 0.85, 0.5]) }; if passed(F.spe + 0.35) { body.wave(n - 20, [0.35, 0.62, 1]) }
    }
    var m = take.at(min(T, F.landed), held); let v = T - F.say, long = sound?.spoken ?? F.lineSeconds
    if T > F.landed { m.frame.yaw += (T - F.landed) * 0.10 }
    if v > 0 {   // gold until she has said it, then as she is
      let own = body.own, k = sm(long - 0.37, long + 0.38, v), mouth = heard && sound?.running == true && sound?.spoken != nil ? sound!.mouth(v) : F.silentMouth(v)
      m.frame.level = mouth * (1 - k); m.frame.look = blend(m.frame.look, own.look, k); m.frame.look.energy += Float(0.25 * mouth * (1 - k)); m.frame.mix = mix(m.frame.mix, own.mix, k)
    }
    let word = T <= F.hold && held > 0.8 ? (held > 4 ? "Still looking for home" : "Looking for home") : T < F.go - 0.05 ? F.words.last { T >= $0.1 }!.0 : ""
    show(m, landing: T >= F.go + 0.62, word: word, line: T >= F.go + 0.62 && v < long + 0.45 ? F.line : nil, at: v); if T >= F.say + long + 0.5 { stop() }
  }
  private func alone(_ dt: Double) {
    typealias F = FirstLight; L += dt; let l = L >= F.down + 0.62; show(take.alone(L, min(T, F.hold), held), landing: l, line: l ? F.noSignal : nil, at: L - F.down - 0.9)
    if L > F.down + 4.4 || L > F.down + F.sink && home() == .ready { stop() }   // the Mac is there after all: Now says so itself
  }
  private func skipping(_ dt: Double) {
    K += dt; let h = home(), shut = h == .shut || h == .away, l = K >= 0.3; show(take.skipping(K, from(K)), landing: l, line: shut && l ? FirstLight.noSignal : nil, at: K - FirstLight.skip); if K >= FirstLight.skip + (shut ? 3.2 : 0) { stop() }
  }
  /// A tap, or something that needs his yes: she goes straight to her place on Now.
  public func skip() {
    typealias F = FirstLight; guard !over, mode != .skip else { return }; if mode == .run && T >= F.go || mode == .alone && L >= F.down { return stop() }
    let t0 = T, l0 = L, h0 = held, take = take; from = mode == .alone ? { take.alone(l0 + $0, min(t0, F.hold), h0) } : { take.at(t0 < F.lis ? min(F.formed, t0 + $0 * 5) : t0, h0) }; mode = .skip; K = 0; sound?.close(now: false)
  }
  /// It is over, and she is her own again from exactly there. `now`: the app is put away, or he goes on to something else.
  public func stop(now: Bool = false) { guard !over else { return }; over = true; body.film = nil; body.frame = nil; sound?.close(now: now); onEnd() }
}
