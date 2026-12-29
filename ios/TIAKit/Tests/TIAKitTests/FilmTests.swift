import Foundation
import Testing
@testable import TIAKit

/// First Light, held to the web app's own (ios/harness/film-golden.mjs writes what it expects).
@Suite(.enabled(if: ProcessInfo.processInfo.environment["TIA_FILM"] != nil, "This LocAI has no First Light on the phone yet (it comes with v6.9)")) struct FilmTests {
  let g: JSON
  init() throws { g = try JSON(data: Data(contentsOf: URL(fileURLWithPath: ProcessInfo.processInfo.environment["TIA_FILM"] ?? ""))) }
  private func tell(_ m: FilmMoment, _ b: BodyEngine) -> [Double] {
    let f = m.frame, l = f.look, at = [0, 7, 101, 239]; var o = [f.x, f.y, f.r, f.yaw, Double(l.tint.x), Double(l.tint.y), Double(l.tint.z), Double(l.energy), Double(l.beam), Double(l.width), Double(l.osc), Double(l.breath), f.level, f.hot, f.life ? 1 : 0, f.mix, f.floor, f.net, f.size, f.core, f.body, f.eye, f.dust, f.night, f.hole, f.clock, f.tilt, f.roll, f.pull, m.bars.on, m.bars.x, m.bars.y, m.bars.width] + m.bars.lit
    for i in at { let p = b.graph.pos[i]; var v = FilmPoint(Double(Float(p.x)), Double(Float(p.y)), Double(Float(p.z))); f.node?(i, &v); o += [v.x, v.y, v.z, v.seen, v.near] }
    for i in at { let c = f.color?(i, [0.2, 0.5, 0.8]) ?? [0.2, 0.5, 0.8]; o += [Double(c.x), Double(c.y), Double(c.z)] }
    for (a, c) in [(0, 3), (7, 20), (100, 140)] { o.append(f.edge?(a, c) ?? 1) }
    var dots = 0.0, lines = 0.0, sum = 0.0; f.extra?({ x, y, s, c, a in dots += 1; sum += (x + y + s) * a + Double(c.x) }, { a, b, c, al in lines += 1; sum += (a.x + b.y) * al + Double(c.z) }, [f.x, f.y, f.r], 1); return o + [dots, lines, sum / 1000]
  }
  @Test func frames() {
    let b = BodyEngine(); b.resize(440, 956); b.wear(.rest); let t = FilmTake(b); var worst = 0.0; #expect(g["frames"].array.count > 100)
    for x in g["frames"].array {
      let T = x["T"].double!, held = x["held"].double!, from = x["from"].double ?? 0, m = x["kind"].string == "at" ? t.at(T, held) : x["kind"].string == "alone" ? t.alone(T, from, held) : t.skipping(T, t.at(from)), mine = tell(m, b), theirs = x["v"].array.map { $0.double ?? .nan }
      #expect(mine.count == theirs.count); for (i, (p, q)) in zip(mine, theirs).enumerated() { let off = abs(p - q) / max(1, abs(q)); worst = max(worst, off); if !(off < 2e-3) { Issue.record("\(x["kind"].string!) T \(T) held \(held) value \(i): \(p), not \(q)") } }
    }
    print("worst", worst)
  }
  @Test func music() {
    func told(_ e: FilmEvent) -> [JSON] { func r(_ x: Double) -> JSON { .number((x * 1e6).rounded() / 1e6) }
      switch e.what { case .note(let n, let v, let p, let d): return [r(e.at), "note", .string(n), r(v), r(p), r(d)]; case .thump(let v): return [r(e.at), "thump", r(v)]; case .air(let d, let b, let f0, let f1, let v, let rise, let q): return [r(e.at), "air", r(d), b ? "bandpass" : "lowpass", r(f0), r(f1), r(v), r(rise), r(q)]; case .hush(let d): return [r(e.at), "hush", r(d)]; case .click(let v): return [r(e.at), "click", r(v)]; case .voice: return [r(e.at), "voice"] } }
    for (name, mine) in [("score", FirstLight.score), ("hushed", FirstLight.hushed)] {
      let theirs = g[name].array.map { $0.array.map { x in x.double.map { .number(($0 * 1e6).rounded() / 1e6) } ?? x } }, ours = mine.map(told); #expect(theirs.count == ours.count)
      for t in theirs { #expect(ours.contains { o in zip(o, t).allSatisfy { a, b in if let x = a.double, let y = b.double { return abs(x - y) < 2e-6 }; return a == b } }, "\(t)") }
    }
    #expect(Set(FirstLight.recordings) == Set(g["recordings"].array.compactMap(\.string)))
  }
  /// Turned by hand: the Mac there at once, never there, with its door shut, and a tap.
  @Test func played() {
    func play(_ home: @escaping (Double) -> FilmHome, skip at: Double? = nil) -> (seconds: Double, lines: Set<String>, words: Set<String>, engine: BodyEngine) {
      let b = BodyEngine(); b.resize(440, 956); b.sit(.now); b.wear(.rest); var t = 0.0, lines = Set<String>(), words = Set<String>(), ended = 0
      let p = FilmPlayer(body: b, sound: nil, asked: false, home: { home(t) }, onView: { v in if let l = v.line, v.said == l.count { lines.insert(l) }; words.insert(v.word) }, onEnd: { ended += 1 })
      while !p.over, t < 40 { t += 1.0 / 30; if let at, t >= at { p.skip() }; b.step(1.0 / 30) }; #expect(ended == 1); #expect(b.lines.allSatisfy { $0.ab.x.isFinite && $0.col.w.isFinite }); return (t, lines, words, b)
    }
    let all = play { _ in .ready }; #expect(abs(all.seconds - (FirstLight.say + 3.72 + 0.5)) < 0.1); #expect(all.lines == ["Welcome back, boss. What are we working on today?"]); #expect(all.words.contains("Dreaming") && !all.words.contains("Looking for home"))
    let p = all.engine.place, now = Altitude.now.at(440, 956); #expect(abs(p.x - now.x) + abs(p.y - now.y) + abs(p.z - now.z) < 0.5); let before = p; all.engine.step(1.0 / 60); let after = all.engine.place; #expect(abs(after.y - before.y) < 0.5)   // nothing jumps where it ends
    let slow = play { $0 > 4 ? .ready : .waiting }; #expect(slow.words.contains("Looking for home") && slow.words.contains("Dreaming")); #expect(slow.seconds > all.seconds + 2.5)
    let never = play { _ in .away }; #expect(never.lines == ["No signal, boss. I’m slower on my own, but I’ve got your day."] && !never.words.contains("Listening")); #expect(never.words.contains("Still looking for home"))
    let shut = play { _ in .shut }; #expect(shut.lines == never.lines && !shut.words.contains("Looking for home") && shut.seconds < 8)
    #expect(play({ _ in .ready }, skip: 2).seconds < 3.1)
  }
  @Test func day() { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(secondsFromGMT: 0)!; #expect(FirstLight.day(Date(timeIntervalSince1970: 0), c) == "1970-01-01") }
}
