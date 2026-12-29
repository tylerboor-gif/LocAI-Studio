import Foundation

// Her body: the same planet the desktop and the web app draw (src/pocket/tiaBody.ts, src/components/tai/taiModel.ts). This is the geometry of one frame; Metal draws it.

public enum Look: String, Sendable, CaseIterable { case rest, listening, processing, deliberating, speaking, interrupted, dreaming, needs, alone }
struct LookNumbers { var tint: SIMD3<Float>, energy: Float, beam: Float, width: Float, osc: Float, breath: Float }
extension Look {
  var numbers: LookNumbers {
    switch self {
    case .rest: .init(tint: [0.42, 0.62, 1], energy: 0.08, beam: 0.12, width: 1, osc: 0.04, breath: 5.6)
    case .listening: .init(tint: [1, 0.16, 0.2], energy: 0.22, beam: 0.2, width: 0.85, osc: 0.3, breath: 3.4)
    case .processing: .init(tint: [0.75, 0.4, 1], energy: 0.7, beam: 1.2, width: 1.1, osc: 0.2, breath: 1.9)
    case .deliberating: .init(tint: [0.28, 0.66, 1], energy: 0.6, beam: 0.32, width: 1.3, osc: 0.08, breath: 4.8)
    case .speaking: .init(tint: [1, 0.72, 0.2], energy: 0.45, beam: 0.5, width: 1, osc: 0.06, breath: 2.6)
    case .interrupted: .init(tint: [1, 0.48, 0.15], energy: 0.3, beam: 0.35, width: 1, osc: 0.4, breath: 2)
    case .dreaming: .init(tint: [0.58, 0.5, 1], energy: 0.12, beam: 0.05, width: 1.4, osc: 0.03, breath: 9)
    case .needs: .init(tint: [1, 0.72, 0.2], energy: 0.16, beam: 0.4, width: 1.2, osc: 0.05, breath: 4.2)
    case .alone: .init(tint: [0.52, 0.57, 0.68], energy: 0.02, beam: 0.04, width: 0.7, osc: 0.03, breath: 7.4)
    }
  }
}
/// Where she sits on each screen: centre and radius, in points.
public enum Altitude: Sendable {
  case now, talk, thread, yes, list, pair, world
  public func at(_ w: Float, _ h: Float) -> SIMD3<Float> {
    switch self {
    case .now: [w / 2, h * 0.94, min(w * 0.76, h * 0.38)]
    case .talk: [w / 2, h * 0.305, min(w * 0.335, h * 0.165)]
    case .thread: [w / 2, h + w * 1.02 - 76, w * 1.02]
    case .yes: [w / 2, h * 0.175, min(w * 0.23, h * 0.105)]
    case .list: [w / 2, h + w * 0.9 - 74, w * 0.9]
    case .pair: [w / 2, h * 0.27, min(w * 0.3, h * 0.14)]
    case .world: [w / 2, h + w * 1.02 - max(60, min(90, h * 0.092)), w * 1.02]
    }
  }
}

struct SeededRandom { var a: UInt32; mutating func next() -> Double { a = a &+ 0x6d2b79f5; var t = a; t = (t ^ (t >> 15)) &* (t | 1); t ^= t &+ ((t ^ (t >> 7)) &* (t | 61)); return Double(t ^ (t >> 14)) / 4_294_967_296 } }
public struct TIAGraph: Sendable {
  public let n: Int, pos: [SIMD3<Double>], phase: [Double], cluster: [Int], edges: [(Int, Int)], adj: [[Int]]
  static let colours: [SIMD3<Float>] = [[0.3, 0.95, 0.85], [1, 0.4, 0.72], [0.35, 0.62, 1], [0.68, 0.52, 1], [1, 0.72, 0.12]]
  static let seeds: [SIMD3<Double>] = [[1, 0.3, 0], [-0.3, 0.8, 0.5], [-0.8, -0.2, 0.6], [0.1, -0.8, -0.6], [0.5, 0.1, -0.9]].map { $0 / ($0 * $0).sum().squareRoot() }
  public init(_ n: Int = 240, radius: Double = 130, seed: UInt32 = 0x7a1) {
    var r = SeededRandom(a: seed), pos: [SIMD3<Double>] = [], phase: [Double] = [], cluster: [Int] = []
    for i in 0..<n {
      let y = 1 - 2 * (Double(i) + 0.5) / Double(n), q = (1 - y * y).squareRoot(), th = Double(i) * 2.399963, jr = 1 + (r.next() - 0.5) * 0.12
      let p = SIMD3(cos(th) * q * 1.1, y * 0.94, sin(th) * q * 1.1), l = (p * p).sum().squareRoot()
      pos.append(p * radius * jr); phase.append(r.next() * .pi * 2)
      let d = p / l; cluster.append(Self.seeds.indices.max { (d * Self.seeds[$0]).sum() < (d * Self.seeds[$1]).sum() }!)
    }
    var seen = Set<Int>(), edges: [(Int, Int)] = [], adj = [[Int]](repeating: [], count: n)
    for i in 0..<n {
      let near = (0..<n).filter { $0 != i }.map { j -> (Double, Int) in let v = pos[i] - pos[j]; return ((v * v).sum(), j) }.sorted { $0.0 < $1.0 }.prefix(3)
      for (_, j) in near where seen.insert(min(i, j) * n + max(i, j)).inserted { edges.append((i, j)); adj[i].append(j); adj[j].append(i) }
    }
    self.n = n; self.pos = pos; self.phase = phase; self.cluster = cluster; self.edges = edges; self.adj = adj
  }
  func hops(from s: Int) -> [Int] { var d = [Int](repeating: -1, count: n), q = [s], h = 0; d[s] = 0; while h < q.count { let u = q[h]; h += 1; for w in adj[u] where d[w] < 0 { d[w] = d[u] + 1; q.append(w) } }; return d }
}
func icosahedron(_ r: Float, subdivide: Bool) -> (v: [SIMD3<Float>], e: [(Int, Int)]) {
  let t = (1 + Float(5).squareRoot()) / 2
  var v: [SIMD3<Float>] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
  var f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  var middle: [Int: Int] = [:]
  func mid(_ a: Int, _ b: Int) -> Int { let k = min(a, b) * 1000 + max(a, b); if let m = middle[k] { return m }; middle[k] = v.count; v.append((v[a] + v[b]) / 2); return v.count - 1 }
  if subdivide { f = f.flatMap { c -> [[Int]] in let x = mid(c[0], c[1]), y = mid(c[1], c[2]), z = mid(c[2], c[0]); return [[c[0], x, z], [c[1], y, x], [c[2], z, y], [x, y, z]] } }
  var seen = Set<Int>(), e: [(Int, Int)] = []
  for c in f { for (p, q) in [(c[0], c[1]), (c[1], c[2]), (c[2], c[0])] where seen.insert(min(p, q) * 1000 + max(p, q)).inserted { e.append((min(p, q), max(p, q))) } }
  return (v.map { $0 / ($0 * $0).sum().squareRoot() * r }, e)
}

/// As the shaders read them (BodyShaders.swift). Each is 4-byte floats without a gap.
public struct BodyLine { public var ab: SIMD4<Float>, col: SIMD4<Float> }
public struct BodyPoint { public var ps: SIMD4<Float>, col: SIMD4<Float> }
public struct BodySky { public var res: SIMD2<Float>, c: SIMD2<Float>, tint: SIMD4<Float>, a: SIMD4<Float>, b: SIMD4<Float>, d: SIMD4<Float> }

public final class BodyEngine {
  static let radius: Float = 130, shell: Float = 1.22, camera: Float = 420
  public let graph = TIAGraph()
  public private(set) var lines: [BodyLine] = [], points: [BodyPoint] = [], sky = BodySky(res: [1, 1], c: .zero, tint: .zero, a: .zero, b: .zero, d: .zero), lineWidth: Float = 0.8
  public private(set) var look = Look.alone, altitude = Altitude.pair
  public var reduced = false, calm = false
  private let outer = icosahedron(40, subdivide: true), inner = icosahedron(22, subdivide: false), dust: [(SIMD3<Float>, Float, Float)]
  private let pos: [SIMD3<Float>], phase: [Float]
  private var flash: [Float], pulses: [(a: Int, b: Int, t: Float, s: Float, hops: Int)] = [], ripples: [(d: [Int], t: Float)] = [], arcs: [(a: Int, b: Int, t: Float, l: Float, s: Float)] = []
  private var at = SIMD3<Float>(0, 0, 100), speed = SIMD3<Float>.zero, to = SIMD3<Float>(0, 0, 100), size = SIMD2<Float>(1, 1), placed = false
  private var t: Float = 0, yaw: Float = 0.4, beat: Float = 0, day: Float = 0, dayTo: Float = 0, hot: Float = 0, hotTo: Float = 0, level: Float = 0, levelTo: Float = 0, cur = Look.rest.numbers
  /// Coming online: 0 she is scattered stars, 1 she is herself.
  private var born: Float = 1, bornSpeed: Float = 0

  public init() {
    pos = graph.pos.map { SIMD3<Float>($0) }; phase = graph.phase.map(Float.init); flash = .init(repeating: 0, count: graph.n)
    var r = SeededRandom(a: 77)
    dust = (0..<160).map { _ in let a = Float(r.next()) * 6.283, y = Float(r.next()) * 2 - 1, q = 175 + Float(r.next()) * 260, s = (1 - y * y).squareRoot(); return (SIMD3(cos(a) * s * q, y * q * 0.8, sin(a) * s * q), 0.5 + Float(r.next()) * 1.3, 0.10 + Float(r.next()) * 0.22) }
  }
  public func resize(_ w: Float, _ h: Float) { size = [max(1, w), max(1, h)]; sit() }
  public func sit(_ a: Altitude) { altitude = a; sit() }
  private func sit() { to = altitude.at(size.x, size.y); if !placed || reduced, size.x > 1 { placed = true; at = to; speed = .zero } }
  public func wear(_ l: Look) { look = l }
  public func set(day d: Bool) { dayTo = d ? 1 : 0; if t == 0 { day = dayTo } }
  /// The microphone is open on this phone: the red mark at twelve o'clock.
  public func set(hot h: Bool) { hotTo = h ? 1 : 0 }
  public func set(level l: Double) { levelTo = Float(l) }
  /// Something reached her: it runs through her network once.
  public func ripple() { guard !reduced else { return }; ripples.append((graph.hops(from: .random(in: 0..<graph.n)), 0)); if ripples.count > 4 { ripples.removeFirst() } }
  public func comeOnline() { guard !reduced else { return }; born = 0; bornSpeed = 1 / 2.2 }
  public var comingOnline: Bool { born < 1 }
  /// She stands still enough for half the frames, or one a second.
  public var resting: Bool { (look == .rest || look == .needs || look == .alone) && !moving && born >= 1 && ripples.isEmpty }
  public var moving: Bool { abs(speed.x) + abs(speed.y) + abs(speed.z) > 1 || abs(to.z - at.z) + abs(to.y - at.y) > 0.5 }
  public var place: SIMD3<Float> { at }

  public func step(_ dt: Float) {
    let n = graph.n
    if !reduced { t += dt * (calm ? 0.4 : 1) }
    let pull: Float = calm ? 150 : 95, drag: Float = calm ? 24.5 : 17.5
    if reduced { at = to; speed = .zero } else { let k = max(1, Int((dt / 0.012).rounded(.up))), h = dt / Float(k); for _ in 0..<k { speed += (pull * (to - at) - drag * speed) * h; at += speed * h } }
    let q: Float = reduced ? 1 : 1 - exp(-dt * 4.5), L = look.numbers
    cur.energy += (L.energy - cur.energy) * q; cur.beam += (L.beam - cur.beam) * q; cur.width += (L.width - cur.width) * q; cur.osc += (L.osc - cur.osc) * q; cur.breath += (L.breath - cur.breath) * q; cur.tint += (L.tint - cur.tint) * q
    day += (dayTo - day) * (reduced ? 1 : 1 - exp(-dt * 6)); hot += (hotTo - hot) * (reduced ? 1 : 1 - exp(-dt * 8)); level = reduced ? 0 : level + (levelTo - level) * (1 - exp(-dt * 14))
    if born < 1 { born = min(1, born + dt * bornSpeed) }
    let form = 1 - pow(1 - born, 3), breath = 0.5 + 0.5 * cos(t * 6.283 / cur.breath), e = cur.energy + level * 0.8, tint = cur.tint
    if !reduced {
      yaw += dt * (0.10 + 0.10 * e + (1 - form) * 1.6); beat += dt; let every = 0.22 / (1 + e * 4)
      while beat > every { beat -= every; if pulses.count < 60 { let a = Int.random(in: 0..<n); if let b = graph.adj[a].randomElement() { pulses.append((a, b, 0, 1 + .random(in: 0..<0.9) + e, 5)) } } }
      if !calm, Float.random(in: 0..<1) < dt * (0.15 + 5 * max(0, e - 0.3)), arcs.count < 8 { let a = Int.random(in: 0..<n); var b = a; for _ in 0..<4 { b = graph.adj[b].randomElement() ?? b }; if a != b { arcs.append((a, b, 0, 0.1 + .random(in: 0..<0.22), .random(in: 0..<99))); flash[a] = 1; flash[b] = 1 } }
      for i in ripples.indices { ripples[i].t += dt; let f = ripples[i].t * 11; for k in 0..<n where ripples[i].d[k] >= 0 { let g = abs(Float(ripples[i].d[k]) - f); if g < 1.4 { flash[k] = max(flash[k], (1 - g / 1.4) * 0.9) } } }
      ripples.removeAll { $0.t > 1.8 }
      let fade = exp(-dt * 3.2); for i in 0..<n { flash[i] *= fade }
    }
    draw(dt, form: form, e: e, breath: breath, tint: tint)
  }

  private func draw(_ dt: Float, form: Float, e: Float, breath: Float, tint: SIMD3<Float>) {
    let n = graph.n, W = size.x, H = size.y, scale = at.z / Self.shell / Self.radius, cp = cos(Float(-0.18)), sp = sin(Float(-0.18)), big = min(2.2, max(0.55, scale)), mix: Float = look == .rest ? 0.30 : 0.74
    lines.removeAll(keepingCapacity: true); points.removeAll(keepingCapacity: true)
    /// x, y on the screen, how deep, how much nearer it looks
    func project(_ p: SIMD3<Float>, _ c: Float, _ s: Float, _ cp: Float, _ sp: Float) -> SIMD4<Float> {
      let x = p.x * c + p.z * s, z1 = -p.x * s + p.z * c, y = p.y * cp - z1 * sp, z = p.y * sp + z1 * cp, f = Self.camera / (Self.camera - min(z, 250)); return [at.x + x * f * scale, at.y - y * f * scale, z, f]
    }
    // On the edge of the screen she fades into it, so what is under a thumb can be read.
    let fades = at.z > 200
    func floor(_ y: Float) -> Float { fades ? max(0.10, min(1, (H * 0.955 - y) / (H * 0.17))) : 1 }
    func line(_ a: SIMD4<Float>, _ b: SIMD4<Float>, _ c: SIMD3<Float>, _ al: Float) { let al = al * floor((a.y + b.y) / 2); if al >= 0.004 { lines.append(BodyLine(ab: [a.x, a.y, b.x, b.y], col: SIMD4(c, al))) } }
    func dot(_ x: Float, _ y: Float, _ s: Float, _ c: SIMD3<Float>, _ al: Float) { let al = al * floor(y); if al >= 0.004 { points.append(BodyPoint(ps: [x, y, s, 0], col: SIMD4(c, al))) } }
    let cy = cos(yaw), sy = sin(yaw), wobble = 1 + (2 + 14 * min(1.6, e)) * 0.28, swell = 1 + (look == .speaking ? 0.035 * level : 0)
    var px = [SIMD4<Float>](repeating: .zero, count: n)
    for i in 0..<n {
      let m = (1 + (reduced ? 0 : (sin(2.3 * t + phase[i]) * 0.6 + sin(5.7 * t + 1.9 * phase[i]) * 0.4) * wobble / Self.radius * 0.6)) * swell
      px[i] = project(pos[i] * m, cy, sy, cp, sp)
      if form < 1 {   // her stars come in from all over the screen, each a little after another
        let k = max(0, min(1, form * 1.5 - 0.5 * Float(i % 17) / 17)), u = k * k * (3 - 2 * k), far = SIMD2(W * (0.5 + 0.75 * sin(phase[i] * 7.3)), H * (0.5 + 0.62 * cos(phase[i] * 5.1)))
        px[i].x = far.x + (px[i].x - far.x) * u; px[i].y = far.y + (px[i].y - far.y) * u
      }
    }
    func own(_ i: Int) -> SIMD3<Float> { TIAGraph.colours[graph.cluster[i]] * (1 - mix) + tint * mix }
    let web = max(0, form * 2 - 1)
    if web > 0 { for (a, b) in graph.edges { line(px[a], px[b], own(a), web * (0.10 + 0.20 * ((px[a].z + px[b].z) / 4 / Self.radius + 0.5) + 0.45 * max(flash[a], flash[b]))) } }
    for i in 0..<n { let z = px[i].z / Self.radius * 0.5 + 0.5, f = flash[i]; dot(px[i].x, px[i].y, (5.2 + 2.4 * z + 8 * f) * big * px[i].w, own(i) + f * 0.5, 0.34 + 0.58 * z + 0.5 * f) }
    var i = pulses.count
    while i > 0 {
      i -= 1; if !reduced { pulses[i].t += dt * pulses[i].s * 1.6 }
      if pulses[i].t >= 1 { let p = pulses[i]; flash[p.b] = max(flash[p.b], 0.45); if p.hops <= 1 { pulses.remove(at: i); continue }; pulses[i] = (p.b, graph.adj[p.b].filter { $0 != p.a }.randomElement() ?? p.a, 0, p.s, p.hops - 1) }
      let p = pulses[i], a = px[p.a], b = px[p.b]; dot(a.x + (b.x - a.x) * p.t, a.y + (b.y - a.y) * p.t, 5.5 * big, SIMD3(0.45, 0.475, 0.5) + tint * 0.5, 0.9 * web)
    }
    for k in arcs.indices {
      arcs[k].t += dt; let r = arcs[k]; if r.t > r.l { continue }
      let a = px[r.a], b = px[r.b]; var was = a
      for s in 1...10 { let u = Float(s) / 10, j: Float = s < 10 ? 7 * big : 0; let now = SIMD4<Float>(a.x + (b.x - a.x) * u + sin(r.s + Float(s) * 12.9 + t * 60) * j, a.y + (b.y - a.y) * u + cos(r.s * 1.7 + Float(s) * 7.3 + t * 53) * j, 0, 1); line(was, now, tint * 0.5 + 0.5, 0.85 * (1 - r.t / r.l) * web); was = now }
    }
    arcs.removeAll { $0.t > $0.l }
    let deep = max(0, min(1, (235 - at.z) / 60)) * web, spin: Float = reduced ? 1 : look == .speaking ? 1 + 0.12 * sin(8 * t) * (0.4 + level) : 1 + 0.04 * sin(1.3 * t)
    if deep > 0 { for (ico, a, al) in [(outer, yaw * 1.7, Float(0.34)), (inner, -yaw * 2.6, Float(0.5))] { let c = cos(a), s = sin(a), v = ico.v.map { project($0 * spin, c, s, cos(0.4), sin(0.4)) }; for (p, r) in ico.e { line(v[p], v[r], SIMD3(0.189, 0.2835, 0.45) + tint * 0.55, al * deep) } } }
    dot(at.x, at.y, 46 * big * (0.8 + 0.5 * e), tint, deep * (0.30 + 0.35 * level + 0.10 * breath))
    let dark = 1 - day; if dark > 0.3 { let c = cos(yaw * 0.35), s = sin(yaw * 0.35); for (p, z, al) in dust { let v = project(p, c, s, cp, sp); let dx = v.x - at.x, dy = v.y - at.y; if (dx * dx + dy * dy).squareRoot() > at.z * 1.03 { dot(v.x, v.y, z * 1.7 * big, [0.75, 0.83, 1], al * dark) } } }
    lineWidth = max(0.7, 0.8 * min(1.35, big))
    sky = BodySky(res: size, c: [at.x, at.y], tint: SIMD4(tint, breath), a: [at.z, dark, t, cur.beam], b: [cur.width, e, level, hot], d: [reduced ? 0 : cur.osc * (calm ? 0.35 : 1), form, max(0.35, form), 0])
  }
}
