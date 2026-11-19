// v6.8.7.3 Desk Lab rework — runs Senses/DeskMemory.swift on saved clips (the generated fixture scenes, or a clip Ty
// recorded) and prints one line per event and a line of numbers, the same lines scripts/tai-native/desk-memory.mjs prints.
// Also prints the agreement of a small label grid with a region, so the mirror test can compare that too.
import Foundation

var out: [String] = []
for path in CommandLine.arguments.dropFirst() {
    guard let data = FileManager.default.contents(atPath: path), let clip = deskDecodeClip(data) else { out.append("BAD \(path)"); continue }
    let name = (path as NSString).lastPathComponent
    out.append("CLIP \(name)")
    // a "sides-" clip is a held object's hands: the sides tracker runs on it (desk-memory.mjs deskSidesLines)
    out.append(contentsOf: name.hasPrefix("sides-") ? deskSidesLines(clip, restArea: 40) : deskReplayLines(clip))
}
// a 40 x 30 crop: instance 1 is a block at (10..<26, 8..<20), instance 2 fills the whole crop's border (the desk)
var labels = [UInt8](repeating: 0, count: 40 * 30)
for y in 0..<30 { for x in 0..<40 { if x == 0 || y == 0 || x == 39 || y == 29 { labels[y * 40 + x] = 2 } else if x >= 10 && x < 26 && y >= 8 && y < 20 { labels[y * 40 + x] = 1 } } }
let hull = deskConvexHull([DeskPoint(x: 8, y: 6), DeskPoint(x: 28, y: 6), DeskPoint(x: 28, y: 22), DeskPoint(x: 8, y: 22), DeskPoint(x: 18, y: 14)])
let a = deskAgreement(labels: labels, width: 40, height: 30, hull: hull)
let shape = deskInstanceShape(labels: labels, width: 40, height: 30, instance: 1)
out.append("A \(a.instance) \(Int((a.inside * 1000).rounded())) \(Int((a.cover * 1000).rounded())) \(a.x0) \(a.y0) \(a.x1) \(a.y1) P \(deskInstanceAt(labels: labels, width: 40, height: 30, px: 28, py: 14, radius: 4)) S \(shape.count) \(shape.hull.count) \(shape.x0) \(shape.y0) \(shape.x1) \(shape.y1)")
let m = deskHomography([DeskPoint(x: 10, y: 90), DeskPoint(x: 90, y: 92), DeskPoint(x: 80, y: 12), DeskPoint(x: 20, y: 10)])!
let p = deskApply(deskInvert3(m)!, 50, 50)
out.append("H \(Int((p.x * 10000).rounded())) \(Int((p.y * 10000).rounded()))")
// More sides (D5): a 60 x 60 crop around a holding hand, half a grid pixel per label pixel, one hand capsule (10,30)–(30,30) r 6.
// Instance 1 is the hand itself; instance 2 is whatever each case puts in it.
let sideZone = [DeskZone(ax: 10, ay: 30, bx: 30, by: 30, r: 6)]
func inSideZone(_ x: Int, _ y: Int) -> Bool {
    let px = Double(x) + 0.5, py = Double(y) + 0.5, t = max(0, min(1, (px - 10) / 20)), ex = px - (10 + t * 20), ey = py - 30
    return ex * ex + ey * ey <= 36
}
// The last number of each case is the hand's own label (0: Apple's mask did not see the hand as a thing).
for (x0, y0, x1, y1, hand) in [(0, 0, 0, 0, 1), (28, 22, 48, 40, 1), (26, 35, 58, 45, 1), (20, 2, 59, 58, 1), (34, 26, 40, 34, 1), (45, 5, 55, 15, 0), (30, 26, 36, 34, 0)] {
    var g = [UInt8](repeating: 0, count: 60 * 60)
    for y in 0..<60 { for x in 0..<60 { if inSideZone(x, y) { g[y * 60 + x] = UInt8(hand) } else if x >= x0 && x < x1 && y >= y0 && y < y1 { g[y * 60 + x] = 2 } } }
    let c = deskSideCut(labels: g, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5)
    out.append("M \(c.found) \(c.count) \(c.instances) \(c.x0) \(c.y0) \(c.x1) \(c.y1) \(c.reason.isEmpty ? "-" : c.reason) \(Int((c.ratio * 100).rounded()))")
}
let back = DeskSides(object: 1, restArea: 40, x: 32, y: 32, tMs: 0)
back.setDown(area: 300); let farBefore = back.ended
back.setDown(area: 50)
out.append("R \(farBefore) \(back.ended)")
// v6.8.8 D0: the same grids measured (deskSideMeasure): the hand taken away by its capsules, then by a person mask that is
// the hand's own area; and one grid where hand, arm and object are one instance reaching all four edges (skipped as the desk).
let personHand = (0..<3600).map { inSideZone($0 % 60, $0 / 60) ? UInt8(1) : UInt8(0) }
func qLine(_ q: DeskSideMeasure) -> String { "Q \(q.instances) \(q.grip) \(q.spanning) \(Int((q.largestHandShare * 100).rounded())) \(Int((q.spanShare * 100).rounded())) \(q.kept) \(q.reason.isEmpty ? "-" : q.reason) \(Int((q.ratio * 100).rounded()))" }
for (x0, y0, x1, y1, hand) in [(0, 0, 0, 0, 1), (28, 22, 48, 40, 1), (26, 35, 58, 45, 1), (20, 2, 59, 58, 1), (34, 26, 40, 34, 1), (45, 5, 55, 15, 0), (30, 26, 36, 34, 0)] {
    var g = [UInt8](repeating: 0, count: 60 * 60)
    for y in 0..<60 { for x in 0..<60 { if inSideZone(x, y) { g[y * 60 + x] = UInt8(hand) } else if x >= x0 && x < x1 && y >= y0 && y < y1 { g[y * 60 + x] = 2 } } }
    out.append(qLine(deskSideMeasure(labels: g, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, handMask: nil)))
    out.append(qLine(deskSideMeasure(labels: g, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, handMask: personHand)))
}
var spans = [UInt8](repeating: 0, count: 60 * 60)
for y in 0..<60 { for x in 0..<60 { if inSideZone(x, y) || (x < 10 && y >= 27 && y < 34) || x >= 30 { spans[y * 60 + x] = 1 } } }
out.append(qLine(deskSideMeasure(labels: spans, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, handMask: nil)))
out.append(qLine(deskSideMeasure(labels: spans, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, handMask: personHand)))
// v6.8.8 D1: the palm at the desk and the lift; then the "too-big" grid cut with the upper limit widened by lift².
let palmsSeen: [(Double, Double, Double, Double)] = [(0, 30, 30, 10), (100, 31, 30, 10.5), (200, 30, 29, 11), (300, 30, 28, 12), (400, 30, 26, 14), (500, 30, 24, 16), (600, 29, 22, 18), (700, 30, 20, 20), (800, 200, 200, 5), (900, 210, 200, 5)]
let seen = palmsSeen.map { DeskPalmSeen(t: $0.0, x: $0.1, y: $0.2, palm: $0.3) }
let restPalm = deskRestPalm(seen, x0: 20, y0: 20, x1: 40, y1: 40)
let fewPalm = deskRestPalm(Array(seen[0..<2]), x0: 20, y0: 20, x1: 40, y1: 40), farPalm = deskRestPalm(Array(seen[8...]), x0: 20, y0: 20, x1: 40, y1: 40)
let lifts = [deskLift(palm: 21, restPalm: restPalm), deskLift(palm: 8, restPalm: restPalm), deskLift(palm: 100, restPalm: restPalm), deskLift(palm: 20, restPalm: 0)]
out.append("L \(Int((restPalm * 100).rounded())) \(Int((fewPalm * 100).rounded())) \(Int((farPalm * 100).rounded())) \(lifts.map { String(Int(($0 * 100).rounded())) }.joined(separator: " "))")
var tooBig = [UInt8](repeating: 0, count: 60 * 60)
for y in 0..<60 { for x in 0..<60 { if inSideZone(x, y) { tooBig[y * 60 + x] = 1 } else if x >= 20 && x < 59 && y >= 2 && y < 58 { tooBig[y * 60 + x] = 2 } } }
for r in [1.0, 2.0, 4.0] {
    let c = deskSideCut(labels: tooBig, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, raised: r)
    out.append("L \(c.found) \(c.reason.isEmpty ? "-" : c.reason) \(Int((c.ratio * 100).rounded()))")
}
let rq = deskSideMeasure(labels: tooBig, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, handMask: nil, raised: 4)
out.append("L \(rq.kept) \(rq.reason.isEmpty ? "-" : rq.reason) \(Int((rq.ratio * 100).rounded()))")
print(out.joined(separator: "\n"))
