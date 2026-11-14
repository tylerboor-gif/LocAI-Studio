// v6.8.7.3 Desk Lab rework — runs Senses/DeskMemory.swift on saved clips (the generated fixture scenes, or a clip Ty
// recorded) and prints one line per event and a line of numbers, the same lines scripts/tai-native/desk-memory.mjs prints.
// Also prints the agreement of a small label grid with a region, so the mirror test can compare that too.
import Foundation

var out: [String] = []
for path in CommandLine.arguments.dropFirst() {
    guard let data = FileManager.default.contents(atPath: path), let clip = deskDecodeClip(data) else { out.append("BAD \(path)"); continue }
    out.append("CLIP \((path as NSString).lastPathComponent)")
    out.append(contentsOf: deskReplayLines(clip))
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
print(out.joined(separator: "\n"))
