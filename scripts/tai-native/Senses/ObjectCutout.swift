// LocAI v6.8.7.3 D7 — the replicator's cut-out plan. Foundation only, so it compiles and runs in a test without Vision.
// Given the foreground-instance label grid of one still (0 = background, n = instance n) and the hands found in that same
// still (bones as line segments, in grid pixels), decide which instance is the object in hand and which pixels of it to
// keep: the instance(s) touching a hand, with the hand itself trimmed away along its bones.
//   · nothing near a hand                    → "no-object-near-hand"
//   · only the hand is left after trimming   → "only-the-hand"
//   · what is left fills the whole view      → "no-clear-object" (it is the desk, not an object)
// The view is never the whole still: `cutoutRegion` is the part around one hand (or the part Ty framed with two hands),
// and Vision separates the foreground inside that part only. Owner Checkpoint B's receipt showed why: on the whole
// still the "object" was 1920 of 1920 pixels wide (everything on the desk that touched either hand).
// `framed`: Ty framed something on the desk with both hands. The object is then the instance with the most pixels in
// the middle of the view; no hand has to touch it.
// First-version honesty: the trim follows the hand's bones with a round brush, so edges around fingers are rough.
import Foundation

struct CutoutSegment { let ax: Double; let ay: Double; let bx: Double; let by: Double }
struct CutoutPlan {
    let instances: [UInt8]
    let keep: [Bool]
    let x: Int; let y: Int; let width: Int; let height: Int
    let keptPixels: Int
    let reason: String?
    var found: Bool { reason == nil }
}

struct CutoutRegion { let x: Int; let y: Int; let width: Int; let height: Int }

/// A box in pixels (top-left origin), widened by `pad` on every side and clamped to the image. Nil when under 16 pixels.
func cutoutRegion(minX: Double, minY: Double, maxX: Double, maxY: Double, pad: Double, imageWidth: Int, imageHeight: Int) -> CutoutRegion? {
    guard imageWidth > 0, imageHeight > 0, maxX >= minX, maxY >= minY else { return nil }
    let x0 = max(0, Int(floor(minX - pad))), y0 = max(0, Int(floor(minY - pad)))
    let x1 = min(imageWidth, Int(ceil(maxX + pad))), y1 = min(imageHeight, Int(ceil(maxY + pad)))
    guard x1 - x0 >= 16, y1 - y0 >= 16 else { return nil }
    return CutoutRegion(x: x0, y: y0, width: x1 - x0, height: y1 - y0)
}

/// Pixels within `radius` of any segment.
func cutoutBrush(width: Int, height: Int, segments: [CutoutSegment], radius: Double) -> [Bool] {
    var mask = [Bool](repeating: false, count: width * height)
    guard width > 0, height > 0, radius > 0 else { return mask }
    let r2 = radius * radius
    for s in segments {
        let minX = max(0, Int(floor(min(s.ax, s.bx) - radius))), maxX = min(width - 1, Int(ceil(max(s.ax, s.bx) + radius)))
        let minY = max(0, Int(floor(min(s.ay, s.by) - radius))), maxY = min(height - 1, Int(ceil(max(s.ay, s.by) + radius)))
        if minX > maxX || minY > maxY { continue }
        let dx = s.bx - s.ax, dy = s.by - s.ay, len2 = dx * dx + dy * dy
        for y in minY...maxY {
            for x in minX...maxX {
                let px = Double(x) - s.ax, py = Double(y) - s.ay
                let t = len2 > 0 ? max(0, min(1, (px * dx + py * dy) / len2)) : 0
                let ex = px - t * dx, ey = py - t * dy
                if ex * ex + ey * ey <= r2 { mask[y * width + x] = true }
            }
        }
    }
    return mask
}

/// `labels` is row-major, `width * height` long. `boneRadius` is the hand's half-thickness in grid pixels.
func planCutout(width: Int, height: Int, labels: [UInt8], hands: [[CutoutSegment]], boneRadius: Double, framed: Bool = false, trimOnly: [CutoutSegment] = []) -> CutoutPlan {
    let empty = CutoutPlan(instances: [], keep: [], x: 0, y: 0, width: 0, height: 0, keptPixels: 0, reason: "no-object-near-hand")
    guard width > 0, height > 0, labels.count == width * height else { return empty }
    let bones = hands.flatMap { $0 }
    guard !bones.isEmpty || framed else { return CutoutPlan(instances: [], keep: [], x: 0, y: 0, width: 0, height: 0, keptPixels: 0, reason: "no-hand") }
    // `trimOnly` (the forearm) is removed like the hand, but touching it does not make something "held".
    let hand = cutoutBrush(width: width, height: height, segments: bones + trimOnly, radius: boneRadius)
    let reach = cutoutBrush(width: width, height: height, segments: bones, radius: boneRadius * 2.2)
    var handArea = 0
    var touching = [Int](repeating: 0, count: 256), total = [Int](repeating: 0, count: 256), central = [Int](repeating: 0, count: 256)
    let midX0 = width / 5, midX1 = width - width / 5, midY0 = height / 5, midY1 = height - height / 5
    for i in 0..<labels.count {
        let l = Int(labels[i])
        if hand[i] { handArea += 1 }
        if l == 0 { continue }
        total[l] += 1
        if hand[i] { continue }
        if reach[i] { touching[l] += 1 }   // just outside the hand: something it is touching
        let x = i % width, y = i / width
        if x >= midX0 && x < midX1 && y >= midY0 && y < midY1 { central[l] += 1 }
    }
    let chosen: [UInt8]
    if framed {
        // The one instance with the most pixels (not hand) in the middle of what Ty framed.
        let best = (1..<256).max { central[$0] < central[$1] } ?? 0
        chosen = best > 0 && central[best] >= max(40, (width * height) / 250) ? [UInt8(best)] : []
    } else {
        let need = max(12, handArea / 40)
        chosen = (1..<256).filter { touching[$0] >= need }.map { UInt8($0) }
    }
    guard !chosen.isEmpty else { return empty }
    let chosenSet = Set(chosen)
    var keep = [Bool](repeating: false, count: labels.count)
    var kept = 0, minX = width, minY = height, maxX = -1, maxY = -1
    for y in 0..<height {
        for x in 0..<width {
            let i = y * width + x
            if chosenSet.contains(labels[i]) && !hand[i] {
                keep[i] = true; kept += 1
                if x < minX { minX = x }; if x > maxX { maxX = x }; if y < minY { minY = y }; if y > maxY { maxY = y }
            }
        }
    }
    let chosenTotal = chosen.reduce(0) { $0 + total[Int($1)] }
    // What is left must be a real object: not a sliver of the hand's own outline.
    if kept < max(40, (width * height) / 250) || kept * 100 < chosenTotal * 15 {
        return CutoutPlan(instances: chosen, keep: keep, x: 0, y: 0, width: 0, height: 0, keptPixels: kept, reason: "only-the-hand")
    }
    // An "object" that reaches every edge of the view is the desk itself (or everything on it): better none than that.
    if (maxX - minX + 1) * 100 >= width * 92 && (maxY - minY + 1) * 100 >= height * 92 {
        return CutoutPlan(instances: chosen, keep: keep, x: 0, y: 0, width: 0, height: 0, keptPixels: kept, reason: "no-clear-object")
    }
    return CutoutPlan(instances: chosen, keep: keep, x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, keptPixels: kept, reason: nil)
}
