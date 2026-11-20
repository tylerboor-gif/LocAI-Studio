// v6.8.7.3 Desk Lab rework — runs Senses/DeskMemory.swift on saved clips (the generated fixture scenes, or a clip Ty
// recorded) and prints one line per event and a line of numbers, the same lines scripts/tai-native/desk-memory.mjs prints.
// Also prints the agreement of a small label grid with a region, so the mirror test can compare that too.
import Foundation

var out: [String] = []
for path in CommandLine.arguments.dropFirst() {
    guard let data = FileManager.default.contents(atPath: path), let clip = deskDecodeClip(data) else { out.append("BAD \(path)"); continue }
    let name = (path as NSString).lastPathComponent
    out.append("CLIP \(name)")
    // a "held-" clip is the hands of a capture from the hand: the tracker runs on it (desk-memory.mjs deskHeldLines); in
    // "held-opens" the hand holds something only until 3 s
    out.append(contentsOf: name.hasPrefix("held-") ? deskHeldLines(clip, holdsUntil: name.hasPrefix("held-opens") ? 3000 : Double.infinity) : deskReplayLines(clip))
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
// v6.8.8 D1R: which of the hands tried is the one holding something (deskHeldPick)
let picks = [deskHeldPick(held: [true, true], palms: [9, 12]), deskHeldPick(held: [false, true], palms: [12, 9]), deskHeldPick(held: [true, false], palms: [9, 12]), deskHeldPick(held: [false, false], palms: [9, 12]), deskHeldPick(held: [], palms: [])]
out.append("K \(picks.map { String($0) }.joined(separator: " "))")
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
// v6.8.8 D1: the palm at the desk and the lift (measured only); then the cut judged against the holding hand's palm.
let palmsSeen: [(Double, Double, Double, Double)] = [(0, 30, 30, 10), (100, 31, 30, 10.5), (200, 30, 29, 11), (300, 30, 28, 12), (400, 30, 26, 14), (500, 30, 24, 16), (600, 29, 22, 18), (700, 30, 20, 20), (800, 200, 200, 5), (900, 210, 200, 5)]
let seen = palmsSeen.map { DeskPalmSeen(t: $0.0, x: $0.1, y: $0.2, palm: $0.3) }
let restPalm = deskRestPalm(seen, x0: 20, y0: 20, x1: 40, y1: 40)
let fewPalm = deskRestPalm(Array(seen[0..<2]), x0: 20, y0: 20, x1: 40, y1: 40), farPalm = deskRestPalm(Array(seen[8...]), x0: 20, y0: 20, x1: 40, y1: 40)
let lifts = [deskLift(palm: 21, restPalm: restPalm), deskLift(palm: 8, restPalm: restPalm), deskLift(palm: 100, restPalm: restPalm), deskLift(palm: 20, restPalm: 0)]
out.append("L \(Int((restPalm * 100).rounded())) \(Int((fewPalm * 100).rounded())) \(Int((farPalm * 100).rounded())) \(lifts.map { String(Int(($0 * 100).rounded())) }.joined(separator: " "))")
func caseGrid(_ x0: Int, _ y0: Int, _ x1: Int, _ y1: Int, _ hand: Int) -> [UInt8] {
    var g = [UInt8](repeating: 0, count: 60 * 60)
    for y in 0..<60 { for x in 0..<60 { if inSideZone(x, y) { g[y * 60 + x] = UInt8(hand) } else if x >= x0 && x < x1 && y >= y0 && y < y1 { g[y * 60 + x] = 2 } } }
    return g
}
let surfaceGrid = [UInt8](repeating: 1, count: 60 * 60)
var fillingGrid = [UInt8](repeating: 0, count: 60 * 60)
for y in 0..<60 { for x in 0..<60 { fillingGrid[y * 60 + x] = inSideZone(x, y) ? 1 : x >= 4 ? 2 : 0 } }
let objectGrid = caseGrid(28, 22, 48, 40, 1), bigGrid = caseGrid(20, 2, 59, 58, 1), smallGrid = caseGrid(30, 26, 36, 34, 0)
let palmCases: [([UInt8], Double, Double)] = [(spans, 10, 80), (spans, 0, 80), (surfaceGrid, 10, 80), (fillingGrid, 10, 80), (objectGrid, 10, 80), (objectGrid, 10, 1), (bigGrid, 10, 80), (bigGrid, 5, 80),
                                              (smallGrid, 2, 80), (smallGrid, 20, 80), (caseGrid(22, 37, 58, 41, 1), 12, 80), (caseGrid(0, 0, 0, 0, 1), 10, 80)]
for (g, palm, rest) in palmCases {
    let c = deskSideCut(labels: g, width: 60, height: 60, zones: sideZone, restArea: rest, gridPerLabel: 0.5, palm: palm)
    out.append("L \(c.found) \(c.instances) \(c.reason.isEmpty ? "-" : c.reason) \(Int((c.ratio * 100).rounded())) \(Int((c.palms * 100).rounded()))")
}
for (g, palm) in [(spans, 10.0), (spans, 0.0), (surfaceGrid, 10.0)] {
    let q = deskSideMeasure(labels: g, width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, handMask: nil, palm: palm)
    out.append("L \(q.kept) \(q.grip) \(q.spanning) \(q.surface) \(q.reason.isEmpty ? "-" : q.reason) \(Int((q.palms * 100).rounded()))")
}
// v6.8.8 D1: the gates a kept view passes beyond the cut (sharpness, difference from the last kept view).
let flatGray = [UInt8](repeating: 120, count: 400), stripes = (0..<400).map { ($0 % 20) % 2 == 1 ? UInt8(140) : UInt8(100) }, allKept = [UInt8](repeating: 1, count: 400)
let halfKept = (0..<400).map { $0 % 20 < 10 ? UInt8(1) : UInt8(0) }, fewKept = (0..<400).map { $0 < 60 ? UInt8(1) : UInt8(0) }
let sharps = [deskSharpness(gray: flatGray, keep: allKept, width: 20, height: 20), deskSharpness(gray: stripes, keep: allKept, width: 20, height: 20), deskSharpness(gray: stripes, keep: halfKept, width: 20, height: 20),
              deskSharpness(gray: stripes, keep: fewKept, width: 20, height: 20), deskSharpness(gray: stripes, keep: allKept, width: 20, height: 19)]
let signA = (0..<256).map { UInt8($0) }, signB = (0..<256).map { UInt8(min(255, $0 + 10)) }, signC = (0..<256).map { UInt8(255 - $0) }
let diffs = [deskViewDifference(signA, signA, aspectA: 1, aspectB: 1), deskViewDifference(signA, signB, aspectA: 1, aspectB: 1), deskViewDifference(signA, signC, aspectA: 1, aspectB: 1),
             deskViewDifference(signA, signA, aspectA: 1, aspectB: 1.3), deskViewDifference(signA, signA, aspectA: 1, aspectB: 1.2), deskViewDifference(signA, [], aspectA: 1, aspectB: 1)]
out.append("G \(sharps.map { String(Int(($0 * 100).rounded())) }.joined(separator: " ")) D \(diffs.map { String(Int(($0 * 1000).rounded())) }.joined(separator: " "))")
// v6.8.8 D1 correction: the forearm is trimmed and holds nothing (the same grid and capsules as the twin's test).
func armZones(_ flag: Bool) -> [DeskZone] { [DeskZone(ax: 30, ay: 30, bx: 44, by: 30, r: 6), DeskZone(ax: 30, ay: 30, bx: -130, by: 30, r: 5, forearm: flag)] }
func inArmHand(_ x: Int, _ y: Int) -> Bool {
    let px = Double(x) + 0.5, py = Double(y) + 0.5, t = max(0, min(1, (px - 30) / 14)), ex = px - (30 + t * 14), ey = py - 30
    return ex * ex + ey * ey <= 36
}
var armGrid = [UInt8](repeating: 0, count: 60 * 60)
for y in 0..<60 { for x in 0..<60 {
    if inArmHand(x, y) || (x < 30 && y >= 22 && y < 36) { armGrid[y * 60 + x] = 1 }
    else if x >= 46 && x < 56 && y >= 24 && y < 36 { armGrid[y * 60 + x] = 2 }
    else if x >= 2 && x < 14 && y >= 36 && y < 44 { armGrid[y * 60 + x] = 3 }
} }
// v6.8.8 D2: given the picture with no hand in it, where nothing lay at the instances (the twin's test says why)
let armNow = armGrid.map { $0 != 0 ? UInt8(200) : UInt8(100) }, armEmpty = [UInt8](repeating: 100, count: 3600)
let armCuts = [deskSideCut(labels: armGrid, width: 60, height: 60, zones: armZones(true), restArea: 80, gridPerLabel: 0.5, palm: 10, gray: armNow, empty: armEmpty),
               deskSideCut(labels: armGrid, width: 60, height: 60, zones: armZones(false), restArea: 80, gridPerLabel: 0.5, palm: 10, gray: armNow, empty: armEmpty),
               deskSideCut(labels: armGrid, width: 60, height: 60, zones: armZones(true), restArea: 80, gridPerLabel: 0.5, palm: 0, gray: armNow, empty: armEmpty)]
for c in armCuts {
    out.append("F \(c.found) \(c.instances) \(c.count) \(c.reason.isEmpty ? "-" : c.reason) \(Int((c.palms * 100).rounded())) \(Int((c.behindShare * 100).rounded())) \(Int((c.handShare * 100).rounded()))")
}
let armQ = deskSideMeasure(labels: armGrid, width: 60, height: 60, zones: armZones(true), restArea: 80, gridPerLabel: 0.5, handMask: nil, palm: 10)
out.append("F \(armQ.kept) \(armQ.grip) \(armQ.reason.isEmpty ? "-" : armQ.reason) \(Int((armQ.palms * 100).rounded()))")
// v6.8.8 D2: the cut keeps what is new at the hand (the same grids as the twin's test): the hand (1), a keyboard band (2)
// as dark with no hand as now, a stick at the fingers (3) not there before.
func nGrid(_ stick: Bool) -> [UInt8] { (0..<3600).map { i -> UInt8 in let x = i % 60, y = i / 60; return inSideZone(x, y) ? 1 : stick && x >= 30 && x < 42 && y >= 26 && y < 34 ? 3 : y >= 38 && y < 50 ? 2 : 0 } }
func nShade(_ stick: Bool, _ now: Bool) -> [UInt8] { (0..<3600).map { i -> UInt8 in let x = i % 60, y = i / 60; return inSideZone(x, y) ? 180 : stick && now && x >= 30 && x < 42 && y >= 26 && y < 34 ? 200 : y >= 38 && y < 50 ? 60 : 100 } }
let nBright = nShade(true, true).map { UInt8(min(255, Int($0) + 30)) }
let nNoise = nShade(true, true).enumerated().map { UInt8(Int($0.element) + ($0.offset % 2 == 1 ? DESK_NEW_TOL : -DESK_NEW_TOL)) }
let newCuts = [deskSideCut(labels: nGrid(true), width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, palm: 10, gray: nShade(true, true), empty: nShade(true, false)),
               deskSideCut(labels: nGrid(false), width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, palm: 10, gray: nShade(false, true), empty: nShade(false, false)),
               deskSideCut(labels: nGrid(true), width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, palm: 10),
               deskSideCut(labels: nGrid(true), width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, palm: 10, gray: nBright, empty: nShade(true, false)),
               deskSideCut(labels: nGrid(true), width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, palm: 10, gray: nNoise, empty: nShade(true, false)),
               deskSideCut(labels: nGrid(true), width: 60, height: 60, zones: sideZone, restArea: 80, gridPerLabel: 0.5, palm: 0, gray: nShade(true, true), empty: nShade(true, false))]
for c in newCuts {
    let shares = c.newShares.map { String(Int(($0 * 100).rounded())) }.joined(separator: ",")
    out.append("N \(c.found) \(c.instances) \(c.count) \(c.reason.isEmpty ? "-" : c.reason) \(c.newPicture) \(c.newTrusted) \(Int((c.newGuard * 100).rounded())) \(shares.isEmpty ? "-" : shares) \(c.newRefused) \(c.newFallback)")
}
print(out.joined(separator: "\n"))
